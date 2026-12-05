// API của Cần Thủ (Hono). Chạy được trên Node (server/index.ts, Vite dev) và sau này trên Cloudflare Workers.
// Client không bao giờ chạm DB: mọi đường dưới /api đều lọc theo người đang đăng nhập (cookie phiên).
import { randomBytes } from 'node:crypto'
import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { z } from 'zod'
import type { Account, GooglePending, SaveSummary } from '../src/data/types'
import { safeReturnTo } from '../src/game/route'
import { createSession, deleteSession, peekSession, SESSION_LIFETIME_MS, sessionCookie, userForToken } from './auth/session'
import type { DB } from './db/client'
import { users, type User } from './db/schema'
import * as E from './entitlements'
import * as G from './game'
import * as L from './leaderboard'
import { cleanName, guestName, nameKey, nameProblem } from './names'

export interface AppOptions {
  db: () => Promise<DB>
  /**
   * Đăng nhập Google, cách đăng nhập duy nhất ngoài khách. Có OAuth client (Google Cloud, loại "Web application")
   * thì mới bật. `fetch` chỉ để test thay máy chủ token của Google (server/testing.ts), không gọi mạng.
   */
  google?: { clientId: string; clientSecret: string; fetch?: typeof fetch }
  /** Địa chỉ công khai của site, khi request đi qua proxy và không mang đúng host. */
  publicUrl?: string
  /** Ép bật/tắt cờ Secure của cookie. Bỏ trống: bật khi request là HTTPS. */
  secureCookies?: boolean
  now?: () => number
}

type Env = { Variables: { db: DB } }

const MESSAGES: Record<string, string> = {
  invalid: 'Dữ liệu gửi lên không hợp lệ.',
  not_signed_in: 'Chưa có phiên chơi. Tải lại trang.',
  slow_down: 'Bạn thử quá nhiều lần. Đợi ít phút rồi thử lại.',
  csrf: 'Yêu cầu bị chặn.',
  name_length: 'Tên cần từ 3 đến 24 ký tự.',
  name_chars: 'Tên chỉ gồm chữ, số, khoảng trắng và dấu _ - . (phải có ít nhất một chữ).',
  name_blocked: 'Tên này không dùng được. Chọn tên khác nhé.',
  name_taken: 'Tên này đã có người dùng. Thử thêm một chữ hay một con số.',
  no_pending: 'Lần đăng nhập Google này đã hết hạn. Đăng nhập lại nhé.',
  rename_slow_down: 'Bạn đổi tên nhiều quá. Đợi một lúc rồi đổi tiếp.',
}

/** Bảng xếp hạng được giữ trong bộ nhớ chừng này (ms); đổi tên, ẩn khỏi bảng, xoá tài khoản thì xoá ngay. */
export const BOARD_CACHE_MS = 30_000
/** Đổi tên: tối đa 5 lần mỗi giờ mỗi người. */
const RENAME_MAX = 5
const RENAME_WINDOW_MS = 60 * 60_000

const profileBody = z
  .object({ displayName: z.string().max(100).optional(), hideFromBoards: z.boolean().optional() })
  .refine((p) => p.displayName !== undefined || p.hideFromBoards !== undefined)

/** Giới hạn số lần thử trong một khoảng thời gian, giữ trong bộ nhớ. Một tiến độ server là đủ. */
function limiter() {
  const hits = new Map<string, { count: number; reset: number }>()
  return (key: string, max: number, windowMs: number, now: number) => {
    const h = hits.get(key)
    if (!h || h.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs })
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k)
      return false
    }
    h.count++
    return h.count > max
  }
}

export function toAccount(u: User): Account {
  return {
    mode: u.isGuest ? 'guest' : 'linked',
    email: u.email ?? undefined,
    providers: u.googleSub ? ['google'] : [],
    displayName: u.displayName ?? undefined,
    hideFromBoards: u.hideFromBoards,
  }
}

/** Khách (hay tài khoản cũ) chưa có tên hiện thì đặt tên tự động "Cần thủ 4821"; trùng thì thử số khác. */
async function ensureDisplayName(db: DB, u: User): Promise<User> {
  if (u.displayName) return u
  for (let attempt = 0; attempt < 8; attempt++) {
    const name = guestName(attempt)
    if (nameProblem(name)) continue
    try {
      const [row] = await db
        .update(users)
        .set({ displayName: name, nameKey: nameKey(name) })
        .where(and(eq(users.id, u.id), isNull(users.displayName)))
        .returning()
      if (row) return row
      const [again] = await db.select().from(users).where(eq(users.id, u.id))
      return again ?? u // người khác (tab khác) vừa đặt tên trước
    } catch {
      /* trùng tên (chỉ mục users_name_key): thử số khác */
    }
  }
  return u
}

export function createApp(opts: AppOptions) {
  const now = opts.now ?? Date.now
  const limited = limiter()
  const app = new Hono<Env>().basePath('/api')
  const boards = new Map<string, { rows: L.RankedRow[]; at: number }>()

  const fail = (c: Context, status: number, code: string) =>
    c.json({ error: { code, message: MESSAGES[code] ?? code } }, status as 400)

  app.use('*', async (c, next) => {
    // Chống CSRF: mọi lệnh ghi phải là JSON. Trang web khác không gửi được JSON tới đây mà không qua
    // preflight CORS, và server không bao giờ trả lời CORS.
    const m = c.req.method
    if (m !== 'GET' && m !== 'HEAD' && !c.req.header('content-type')?.startsWith('application/json')) return fail(c, 415, 'csrf')
    c.set('db', await opts.db())
    c.header('Cache-Control', 'no-store')
    await next()
  })

  app.onError((e, c) => {
    if (e instanceof G.GameError) return fail(c, e.status, e.code)
    if (e instanceof z.ZodError || e instanceof SyntaxError) return fail(c, 400, 'invalid')
    console.error(e)
    return fail(c, 500, 'server_error')
  })

  // Cookie Secure chỉ khi trang thật sự đi qua HTTPS (trực tiếp hoặc sau proxy). Gắn Secure trên
  // http://localhost thì WebKit trên Linux bỏ cookie, mất phiên (CI từng hỏng vì vậy).
  const isSecure = (c: Context) =>
    opts.secureCookies ?? (new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https')

  const setSession = (c: Context, token: string) =>
    setCookie(c, sessionCookie(), token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isSecure(c),
      path: '/',
      maxAge: SESSION_LIFETIME_MS / 1000,
    })

  const currentUser = (c: Context<Env>) => userForToken(c.var.db, getCookie(c, sessionCookie()))

  async function requireUser(c: Context<Env>): Promise<User> {
    const u = await currentUser(c)
    if (!u) throw new G.GameError('not_signed_in', 401)
    return u
  }

  /**
   * Chuyển cookie sang người dùng khác. Khách cũ không còn đường quay lại nên bị xoá: chỉ gọi khi khách chưa có gì
   * (G.hasProgress), hoặc người chơi đã chọn "Dùng bản Google" trong hộp hỏi (POST /auth/google/pending).
   */
  async function switchTo(c: Context<Env>, from: User | null, to: User) {
    const db = c.var.db
    await deleteSession(db, getCookie(c, sessionCookie()))
    if (from && from.id !== to.id && from.isGuest) {
      // món khách đã trả tiền thật (nếu có) đi theo sang tài khoản kia, không mất cùng khách
      await E.moveOwnership(db, from.id, to.id)
      await db.delete(users).where(eq(users.id, from.id))
    }
    setSession(c, await createSession(db, to.id))
  }

  const body = async <T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> => schema.parse(await c.req.json())

  // ---------------------------------------------------------------- phiên, tài khoản

  /** Mở game: trả về người chơi hiện tại, chưa có thì tạo khách mới. */
  app.post('/session', async (c) => {
    const db = c.var.db
    let u = await currentUser(c)
    if (!u) {
      if (limited(`guest:${clientIp(c)}`, 60, 10 * 60_000, now())) return fail(c, 429, 'slow_down')
      ;[u] = await db.insert(users).values({}).returning()
      setSession(c, await createSession(db, u!.id))
    }
    await G.ensurePlayer(db, u!.id)
    return c.json(toAccount(await ensureDisplayName(db, u!)))
  })

  app.get('/account', async (c) => c.json(toAccount(await requireUser(c))))

  app.get('/auth/config', (c) => c.json({ google: !!opts.google }))

  app.post('/auth/logout', async (c) => {
    await deleteSession(c.var.db, getCookie(c, sessionCookie()))
    deleteCookie(c, sessionCookie(), { path: '/' })
    return c.json({ ok: true })
  })

  app.delete('/account', async (c) => {
    const u = await requireUser(c)
    // xoá dây chuyền mọi bảng có user_id, kể cả quyền sở hữu (entitlements); riêng đơn mua bằng tiền thật (orders) ở
    // lại với user_id = null để đối chiếu kế toán (server/db/schema.ts)
    await c.var.db.delete(users).where(eq(users.id, u.id))
    boards.clear() // biến khỏi bảng xếp hạng ngay, không đợi hết hạn bộ nhớ đệm
    deleteCookie(c, sessionCookie(), { path: '/' })
    return c.json({ ok: true })
  })

  // ---------------------------------------------------------------- Google (chỉ khi có OAuth client)

  const STATE_COOKIE = 'can_thu_google_state'
  /**
   * Google đã có tài khoản mà khách trên máy này đã có tiến độ: chưa chuyển, chưa xoá gì. Cookie này giữ một phiên
   * ngắn hạn (PENDING_MS) của tài khoản Google; phiên khách vẫn nguyên. Người chơi chọn trong hộp hỏi: "Dùng bản
   * Google" thì mới xoá khách và chuyển sang phiên Google; "Giữ bản khách" thì bỏ phiên chờ, khách giữ nguyên, không
   * liên kết. Để quá hạn thì như chọn giữ khách.
   */
  const PENDING_COOKIE = 'can_thu_google_pending'
  const PENDING_MS = 10 * 60_000
  const clearPending = async (c: Context<Env>) => {
    await deleteSession(c.var.db, getCookie(c, PENDING_COOKIE))
    deleteCookie(c, PENDING_COOKIE, { path: '/api/auth/google' })
  }
  const summary = async (db: DB, u: User): Promise<SaveSummary> => {
    const p = await G.loadPlayer(db, u.id)
    return { coins: p?.coins ?? 0, xp: p?.xp ?? 0, displayName: u.displayName ?? undefined, email: u.email ?? undefined }
  }
  const origin = (c: Context) => opts.publicUrl?.replace(/\/$/, '') ?? new URL(c.req.url).origin
  const callbackUrl = (c: Context) => `${origin(c)}/api/auth/google/callback`

  app.get('/auth/google', async (c) => {
    if (!opts.google) return fail(c, 404, 'google_off')
    const state = randomBytes(16).toString('base64url')
    // chỗ quay về sau khi đăng nhập (đường tới bảng, src/game/route.ts): chỉ nhận đường trong danh sách, cất chung cookie
    // state (httpOnly, 10 phút, chỉ server đọc); lúc quay về kiểm lại lần nữa
    const returnTo = safeReturnTo(c.req.query('returnTo'))
    setCookie(c, STATE_COOKIE, returnTo ? `${state}.${returnTo}` : state, { httpOnly: true, sameSite: 'Lax', secure: isSecure(c), path: '/api/auth/google', maxAge: 600 })
    const q = new URLSearchParams({
      client_id: opts.google.clientId,
      redirect_uri: callbackUrl(c),
      response_type: 'code',
      scope: 'openid email',
      state,
      prompt: 'select_account',
    })
    return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`)
  })

  app.get('/auth/google/callback', async (c) => {
    /**
     * Kết quả gửi về trang game (src/game/store.ts boot): linked, signed_in; conflict = Google đã có tài khoản mà khách
     * đã có tiến độ, chờ người chơi chọn (PENDING_COOKIE); cancelled = người chơi bấm huỷ ở trang
     * Google (không phải lỗi); expired = state không khớp hay đã hết hạn (để quá 10 phút, mở ở tab khác), bấm lại là
     * được; failed = Google trả lỗi, đổi mã không được; off = server chưa bật Google.
     */
    const saved = getCookie(c, STATE_COOKIE)
    deleteCookie(c, STATE_COOKIE, { path: '/api/auth/google' })
    // "<state>.<đường quay về>" (state là base64url, không có dấu chấm); đường lạ thì về trang game không bảng
    const dot = saved?.indexOf('.') ?? -1
    const state = saved && dot >= 0 ? saved.slice(0, dot) : saved
    const returnTo = saved && dot >= 0 ? safeReturnTo(saved.slice(dot + 1)) : null
    const back = (result: 'linked' | 'signed_in' | 'conflict' | 'cancelled' | 'expired' | 'failed' | 'off') => c.redirect(`${origin(c)}/?google=${result}${returnTo ? `#${returnTo}` : ''}`)
    if (!opts.google) return back('off')
    const err = c.req.query('error')
    if (err) return back(err === 'access_denied' ? 'cancelled' : 'failed')
    const code = c.req.query('code')
    if (!code) return back('failed')
    if (!state || c.req.query('state') !== state) return back('expired')
    const res = await (opts.google.fetch ?? fetch)('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: opts.google.clientId,
        client_secret: opts.google.clientSecret,
        redirect_uri: callbackUrl(c),
        grant_type: 'authorization_code',
      }),
    }).catch(() => null)
    if (!res?.ok) return back('failed')
    const { id_token } = (await res.json()) as { id_token?: string }
    // id_token nhận thẳng từ Google qua TLS (không qua trình duyệt) nên đọc payload là đủ tin cậy.
    const claims = id_token ? (JSON.parse(Buffer.from(id_token.split('.')[1] ?? '', 'base64url').toString()) as { sub?: string; email?: string; email_verified?: boolean; aud?: string }) : {}
    if (!claims.sub || claims.aud !== opts.google.clientId) return back('failed')
    const db = c.var.db
    const me = await currentUser(c)
    const [owner] = await db.select().from(users).where(eq(users.googleSub, claims.sub))
    if (owner) {
      if (me && owner.id === me.id) return back('signed_in')
      if (me?.isGuest && (await G.hasProgress(db, me.id))) {
        // không bao giờ xoá khách trong im lặng: giữ phiên Google chờ, trang game hỏi người chơi
        await clearPending(c)
        setCookie(c, PENDING_COOKIE, await createSession(db, owner.id, PENDING_MS), {
          httpOnly: true,
          sameSite: 'Lax',
          secure: isSecure(c),
          path: '/api/auth/google',
          maxAge: PENDING_MS / 1000,
        })
        return back('conflict')
      }
      await switchTo(c, me, owner)
      return back('signed_in')
    }
    const email = claims.email_verified ? claims.email?.toLowerCase() : undefined
    // email chỉ để hiện trong bảng Tài khoản; đã có người khác giữ email này thì bỏ qua (chỉ mục users_email_lower)
    const [emailOwner] = email
      ? await db
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
      : []
    const keptEmail = emailOwner ? null : email
    if (me?.isGuest) {
      // khách liên kết Google: thành tài khoản chính thức, id giữ nguyên nên mọi thứ đã câu ở lại
      await db
        .update(users)
        .set({ googleSub: claims.sub, isGuest: false, email: keptEmail })
        .where(and(eq(users.id, me.id), isNull(users.googleSub)))
      return back('linked')
    }
    // chưa có phiên, hoặc đang ở một tài khoản Google khác: Google này chưa có ai thì tạo tài khoản mới
    const [u] = await db.insert(users).values({ isGuest: false, googleSub: claims.sub, email: keptEmail }).returning()
    await G.ensurePlayer(db, u!.id)
    await ensureDisplayName(db, u!)
    await switchTo(c, me, u!)
    return back('signed_in')
  })

  /** Hai bản để người chơi chọn (hộp hỏi sau ?google=conflict). Không có lời chuyển nào đang chờ: 404 no_pending. */
  app.get('/auth/google/pending', async (c) => {
    const db = c.var.db
    const me = await requireUser(c)
    const owner = await peekSession(db, getCookie(c, PENDING_COOKIE))
    if (!owner || owner.id === me.id) return fail(c, 404, 'no_pending')
    const out: GooglePending = { guest: await summary(db, me), google: await summary(db, owner) }
    return c.json(out)
  })

  /** Người chơi chọn: 'google' = bỏ khách trên máy này (xoá hẳn), sang tài khoản Google; 'guest' = giữ khách, không liên kết. */
  app.post('/auth/google/pending', async (c) => {
    const { choice } = await body(c, z.object({ choice: z.enum(['google', 'guest']) }))
    const db = c.var.db
    const me = await requireUser(c)
    if (choice === 'guest') {
      await clearPending(c)
      return c.json(toAccount(me))
    }
    const owner = await peekSession(db, getCookie(c, PENDING_COOKIE))
    if (!owner || owner.id === me.id) {
      await clearPending(c)
      return fail(c, 410, 'no_pending')
    }
    await clearPending(c)
    await switchTo(c, me, owner)
    return c.json(toAccount(owner))
  })

  // ---------------------------------------------------------------- game

  app.get('/player', async (c) => c.json(await G.loadPlayer(c.var.db, (await requireUser(c)).id)))
  app.put('/player', async (c) => {
    const u = await requireUser(c)
    const p = await body(c, G.playerBody)
    // món trả tiền thật chỉ giữ khi server đã cấp quyền: sửa bản lưu ở client không tự có được
    const state = await E.stripUnowned(c.var.db, u.id, p.state)
    return c.json({ version: await G.savePlayer(c.var.db, u.id, { ...p, state }) })
  })

  /** Quyền sở hữu server cấp (món trả tiền thật, cấp tay khi hỗ trợ). Client coi món premium là có chỉ khi nằm ở đây. */
  app.get('/entitlements', async (c) => c.json(await E.listEntitlements(c.var.db, (await requireUser(c)).id)))

  app.get('/sessions/open', async (c) => c.json(await G.openSession(c.var.db, (await requireUser(c)).id)))
  app.post('/sessions', async (c) => {
    const u = await requireUser(c)
    await G.startSession(c.var.db, u.id, await body(c, G.sessionBody), now())
    return c.json({ ok: true })
  })
  app.post('/sessions/:id/end', async (c) => {
    const u = await requireUser(c)
    await G.endSession(c.var.db, u.id, z.string().uuid().parse(c.req.param('id')), await body(c, G.endSessionBody), now())
    return c.json({ ok: true })
  })

  app.get('/catches', async (c) => {
    const u = await requireUser(c)
    return c.json(await G.recentCatches(c.var.db, u.id, Number(c.req.query('limit') ?? 50) || 50))
  })
  app.post('/catches', async (c) => {
    const u = await requireUser(c)
    await G.recordCatch(c.var.db, u.id, await body(c, G.catchBody), now())
    return c.json({ ok: true })
  })
  app.patch('/catches/:id', async (c) => {
    const u = await requireUser(c)
    await G.setCatchFate(c.var.db, u.id, z.string().uuid().parse(c.req.param('id')), (await body(c, G.fateBody)).fate)
    return c.json({ ok: true })
  })

  app.get('/handbook', async (c) => c.json(await G.handbook(c.var.db, (await requireUser(c)).id)))

  app.get('/sightings', async (c) => c.json(await G.sightings(c.var.db, (await requireUser(c)).id)))
  app.post('/sightings', async (c) => {
    const u = await requireUser(c)
    await G.recordSighting(c.var.db, u.id, await body(c, G.sightingBody), now())
    return c.json({ ok: true })
  })

  // ---------------------------------------------------------------- tên hiện, bảng xếp hạng

  /** Đổi tên hiện và/hoặc bật tắt "Ẩn tôi khỏi bảng xếp hạng". Không bao giờ nhận hay trả email ở đây. */
  app.patch('/profile', async (c) => {
    const p = await body(c, profileBody)
    const db = c.var.db
    const u = await requireUser(c)
    const set: Partial<Pick<User, 'displayName' | 'nameKey' | 'hideFromBoards'>> = {}
    if (p.displayName !== undefined) {
      const name = cleanName(p.displayName)
      const problem = nameProblem(name)
      if (problem) return fail(c, 400, problem)
      if (name !== u.displayName) {
        if (limited(`rename:${u.id}`, RENAME_MAX, RENAME_WINDOW_MS, now())) return fail(c, 429, 'rename_slow_down')
        const key = nameKey(name)
        const [taken] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.nameKey, key), ne(users.id, u.id)))
        if (taken) return fail(c, 409, 'name_taken')
        set.displayName = name
        set.nameKey = key
      }
    }
    if (p.hideFromBoards !== undefined) {
      if (limited(`hide:${u.id}`, 30, 10 * 60_000, now())) return fail(c, 429, 'slow_down')
      set.hideFromBoards = p.hideFromBoards
    }
    if (Object.keys(set).length === 0) return c.json(toAccount(u))
    let updated: User | undefined
    try {
      ;[updated] = await db.update(users).set(set).where(eq(users.id, u.id)).returning()
    } catch {
      return fail(c, 409, 'name_taken') // hai người cùng lúc lấy một tên: chỉ mục duy nhất chặn người sau
    }
    boards.clear()
    return c.json(toAccount(updated!))
  })

  /**
   * GET /api/leaderboard?board=biggest|weight|species&period=all|week&location=…&species=…
   * Top 20 giữ trong bộ nhớ BOARD_CACHE_MS; hàng của mình (cả khi ngoài top) luôn đọc mới.
   */
  app.get('/leaderboard', async (c) => {
    const q = L.leaderboardQuery.parse(c.req.query())
    const db = c.var.db
    const u = await currentUser(c)
    const key = `${q.board}|${q.period}|${q.location ?? ''}|${q.species ?? ''}`
    const t = now()
    const hit = boards.get(key)
    // bảng theo tuần sang tuần mới thì tính lại dù còn hạn
    const fresh = hit && t - hit.at < BOARD_CACHE_MS && L.weekStartVN(hit.at) === L.weekStartVN(t) ? hit : undefined
    const { result, top } = await L.leaderboard(db, q, t, u ? { id: u.id, hidden: u.hideFromBoards } : null, fresh)
    if (!fresh) {
      if (boards.size > 2000) boards.clear()
      boards.set(key, top)
    }
    return c.json(result)
  })

  app.notFound((c) => fail(c, 404, 'not_found'))
  return app
}

function clientIp(c: Context): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

/** Cấu hình lấy từ biến môi trường (xem .env.example). */
export function optionsFromEnv(db: () => Promise<DB>): AppOptions {
  // Cắt khoảng trắng và xuống dòng: secret dán vào bằng `gcloud secrets create --data-file=-` rồi Enter sẽ dính
  // "\n" ở cuối, và Google từ chối client_id có ký tự thừa.
  const env = (name: string) => process.env[name]?.trim() || undefined
  const clientId = env('GOOGLE_CLIENT_ID')
  const clientSecret = env('GOOGLE_CLIENT_SECRET')
  return {
    db,
    google: clientId && clientSecret ? { clientId, clientSecret } : undefined,
    publicUrl: env('PUBLIC_URL'),
  }
}
