import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { aggregateHandbook, type CatchRecord } from '../src/data/types'
import { createApp } from './app'
import { memoryDb, type DB } from './db/client'
import { catches, fishingSessions } from './db/schema'
import { speciesOf } from '../src/content'
import { maxPriceMulAt, priceMulOf } from '../src/game/news'
import { browserFor, fakeGoogle } from './testing'

let db: DB
let close: () => Promise<void>
const NOW = Date.parse('2026-11-27T02:00:00Z')

beforeAll(async () => {
  ;({ db, close } = await memoryDb())
})
afterAll(() => close())

const browser = (app = createApp({ db: async () => db, now: () => NOW })) => browserFor(app)

const weather = { kind: 'sunny' as const, tempC: 28, windMs: 1, waterTempC: 27 }
const shift = (id = randomUUID(), startedAt = NOW - 10 * 60_000) => ({
  id,
  locationId: 'ho_dong_xanh',
  kind: 'paid_shift',
  ticketCoins: 60,
  startedAt,
  plannedEndAt: startedAt + 3_600_000,
  weather,
})
const fish = (sessionId: string, over: Partial<CatchRecord> = {}): CatchRecord => ({
  id: randomUUID(),
  sessionId,
  speciesId: 'ro_phi_den',
  locationId: 'ho_dong_xanh',
  weightG: 600,
  caughtAt: NOW - 60_000,
  localHour: 9,
  weatherKind: 'sunny',
  bait: {},
  rig: {},
  fate: 'kept',
  ...over,
})

describe('phiên và tài khoản', () => {
  it('lần đầu mở game tạo khách, lần sau giữ đúng người đó', async () => {
    const b = browser()
    const first = await b.req('POST', '/session')
    expect(first.json).toMatchObject({ mode: 'guest', providers: [] })
    expect(b.cookie()).toMatch(/^can_thu_session_/)
    const c1 = b.cookie()
    await b.req('POST', '/session')
    expect(b.cookie()).toBe(c1)
    expect((await b.req('GET', '/player')).json).toMatchObject({ version: 0, coins: 500 })
  })

  it('cookie chỉ có cờ Secure khi request là HTTPS (WebKit bỏ cookie Secure trên http://localhost)', async () => {
    const app = createApp({ db: async () => db })
    const post = (url: string, headers: Record<string, string> = {}) =>
      app.request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' })
    expect((await post('http://localhost/api/session')).headers.get('set-cookie')).not.toMatch(/Secure/)
    expect((await post('https://cau.vn/api/session')).headers.get('set-cookie')).toMatch(/Secure/)
    expect((await post('http://10.0.0.5/api/session', { 'x-forwarded-proto': 'https' })).headers.get('set-cookie')).toMatch(/Secure/)
  })

  it('chưa có phiên thì không đọc được gì', async () => {
    expect((await browser().req('GET', '/handbook')).status).toBe(401)
  })

  it('lệnh ghi không phải JSON bị chặn (CSRF)', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const app = createApp({ db: async () => db })
    const res = await app.request('/api/auth/logout', { method: 'POST', headers: { cookie: b.cookie(), 'content-type': 'text/plain' }, body: '' })
    expect(res.status).toBe(415)
  })

  it('không còn đăng ký, đăng nhập bằng email + mật khẩu', async () => {
    const b = browser()
    await b.req('POST', '/session')
    expect((await b.req('POST', '/account/register', { email: 'ca@vi.vn', password: 'mat-khau-dai' })).status).toBe(404)
    expect((await b.req('POST', '/auth/login', { email: 'ca@vi.vn', password: 'mat-khau-dai' })).status).toBe(404)
  })

  it('khách liên kết Google: giữ nguyên cá đã câu; máy khác đăng nhập Google thấy cùng sổ tay', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options, publicUrl: 'https://cau.vn' })
    const a = browser(app)
    const guest = (await a.req('POST', '/session')).json
    const s = shift()
    expect((await a.req('POST', '/sessions', s)).status).toBe(200)
    expect((await a.req('POST', '/catches', fish(s.id))).status).toBe(200)
    const sub = randomUUID()
    expect(await g.signIn(a, { sub, email: 'Ca@Vi.vn' })).toBe('linked')
    // máy chủ token được gọi đúng địa chỉ, đúng redirect_uri
    expect(g.calls.at(-1)?.url).toBe('https://oauth2.googleapis.com/token')
    expect(g.calls.at(-1)?.body.get('redirect_uri')).toBe('https://cau.vn/api/auth/google/callback')
    const acc = (await a.req('GET', '/account')).json
    expect(acc).toMatchObject({ mode: 'linked', email: 'ca@vi.vn', providers: ['google'], displayName: guest.displayName })
    expect((await a.req('GET', '/handbook')).json).toHaveLength(1)

    // máy khác: đang là khách mới (chưa câu gì), đăng nhập Google thì sang tài khoản cũ, khách kia bị bỏ
    const b = browser(app)
    await b.req('POST', '/session')
    const strayGuest = b.cookie()
    expect(await g.signIn(b, { sub })).toBe('signed_in')
    expect(b.cookie()).not.toBe(strayGuest)
    const hb = (await b.req('GET', '/handbook')).json as unknown as { speciesId: string; totalCaught: number }[]
    expect(hb).toEqual([expect.objectContaining({ speciesId: 'ro_phi_den', totalCaught: 1 })])

    // chưa có phiên nào (trình duyệt mới tinh) cũng đăng nhập được
    const c = browser(app)
    expect(await g.signIn(c, { sub })).toBe('signed_in')
    expect((await c.req('GET', '/account')).json).toMatchObject({ mode: 'linked', providers: ['google'] })
  })

  it('khách đã có tiến độ đăng nhập vào Google có sẵn: không xoá gì, hỏi; "Giữ bản khách" thì khách nguyên vẹn, không liên kết', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options, publicUrl: 'https://cau.vn' })
    // tài khoản Google có sẵn (máy khác): 900 xu, 40 xp
    const sub = randomUUID()
    const home = browser(app)
    expect(await g.signIn(home, { sub, email: 'nha@vi.vn' })).toBe('signed_in')
    expect((await home.req('PUT', '/player', { expectedVersion: 0, coins: 900, xp: 40, state: {} })).json).toEqual({ version: 1 })

    // máy này: khách đã câu được một con
    const a = browser(app)
    const guest = (await a.req('POST', '/session')).json
    const s = shift()
    await a.req('POST', '/sessions', s)
    await a.req('POST', '/catches', fish(s.id))
    expect((await a.req('PUT', '/player', { expectedVersion: 0, coins: 320, xp: 0, state: {} })).json).toEqual({ version: 1 })
    const guestCookie = a.cookie()
    expect(await g.signIn(a, { sub })).toBe('conflict')
    // phiên vẫn là khách, chưa có gì bị xoá
    expect(a.cookie()).toBe(guestCookie)
    expect((await a.req('GET', '/account')).json).toMatchObject({ mode: 'guest', displayName: guest.displayName })
    expect((await a.req('GET', '/auth/google/pending')).json).toEqual({
      guest: { coins: 320, xp: 0, displayName: guest.displayName },
      google: { coins: 900, xp: 40, displayName: expect.any(String), email: 'nha@vi.vn' },
    })
    // trình duyệt khác không xem được lời chờ của máy này
    const stranger = browser(app)
    await stranger.req('POST', '/session')
    expect((await stranger.req('GET', '/auth/google/pending')).status).toBe(404)

    expect((await a.req('POST', '/auth/google/pending', { choice: 'guest' })).json).toMatchObject({ mode: 'guest' })
    expect(a.cookie()).toBe(guestCookie)
    expect((await a.req('GET', '/handbook')).json).toHaveLength(1)
    expect((await a.req('GET', '/player')).json).toMatchObject({ coins: 320 })
    expect((await a.req('GET', '/auth/google/pending')).status).toBe(404)
    // chọn rồi thì lời chờ hết hiệu lực: không chuyển được nữa
    expect((await a.req('POST', '/auth/google/pending', { choice: 'google' })).status).toBe(410)
    expect((await a.req('GET', '/account')).json).toMatchObject({ mode: 'guest' })
  })

  it('"Dùng bản Google" sau khi hỏi: sang tài khoản Google, khách trên máy này bị xoá', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options })
    const sub = randomUUID()
    const home = browser(app)
    await g.signIn(home, { sub })
    await home.req('PUT', '/player', { expectedVersion: 0, coins: 777, xp: 10, state: {} })

    const a = browser(app)
    await a.req('POST', '/session')
    await a.req('PUT', '/player', { expectedVersion: 0, coins: 500, xp: 25, state: {} }) // có kinh nghiệm, chưa câu cá
    const guestCookie = a.cookie()
    expect(await g.signIn(a, { sub })).toBe('conflict')
    expect((await a.req('POST', '/auth/google/pending', { choice: 'google' })).json).toMatchObject({ mode: 'linked', providers: ['google'] })
    expect(a.cookie()).not.toBe(guestCookie)
    expect((await a.req('GET', '/player')).json).toMatchObject({ coins: 777, xp: 10 })
    // phiên khách cũ không còn dùng được (khách đã bị xoá)
    const old = await app.request('/api/account', { headers: { cookie: guestCookie } })
    expect(old.status).toBe(401)
  })

  it('Google mới chưa có ai: tạo tài khoản; email trùng người khác thì không lưu email', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options })
    const a = browser(app)
    expect(await g.signIn(a, { sub: randomUUID(), email: 'trung@vi.vn' })).toBe('signed_in')
    expect((await a.req('GET', '/account')).json).toMatchObject({ mode: 'linked', email: 'trung@vi.vn', providers: ['google'] })
    expect((await a.req('GET', '/player')).json).toMatchObject({ coins: 500 })

    // đang ở tài khoản Google này mà chọn một Google khác: sang tài khoản mới, tài khoản cũ vẫn còn
    const other = randomUUID()
    expect(await g.signIn(a, { sub: other, email: 'trung@vi.vn' })).toBe('signed_in')
    const acc = (await a.req('GET', '/account')).json
    expect(acc).toMatchObject({ mode: 'linked', providers: ['google'] })
    expect(acc.email).toBeUndefined()
    const c = browser(app)
    expect(await g.signIn(c, { sub: other })).toBe('signed_in')
    expect((await c.req('GET', '/account')).json.email).toBeUndefined()
  })

  it('Google trả về sai: mã không đổi được, aud lạ, thiếu sub thì không làm gì', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options, publicUrl: 'https://cau.vn' })
    const a = browser(app)
    await a.req('POST', '/session')
    expect(await g.signIn(a, { sub: randomUUID(), aud: 'client-khac' })).toBe('failed')
    expect(await g.signIn(a, { sub: '' })).toBe('failed')
    // mã giả (máy chủ token từ chối)
    const start = await a.req('GET', '/auth/google')
    const state = new URL(start.location!).searchParams.get('state')!
    expect((await a.req('GET', `/auth/google/callback?code=ma-gia&state=${state}`)).location).toBe('https://cau.vn/?google=failed')
    expect((await a.req('GET', '/account')).json).toMatchObject({ mode: 'guest', providers: [] })
  })

  it('quay về đúng bảng sau Google (returnTo trong danh sách đường); đường lạ thì về trang game, không chuyển ra trang khác', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options, publicUrl: 'https://cau.vn' })
    const a = browser(app)
    await a.req('POST', '/session')
    const via = async (returnTo: string, end: (state: string) => string) => {
      const start = await a.req('GET', `/auth/google?returnTo=${encodeURIComponent(returnTo)}`)
      const state = new URL(start.location!).searchParams.get('state')!
      // state gửi Google không mang đường quay về (chỉ nằm trong cookie httpOnly của server)
      expect(state).not.toContain('.')
      return (await a.req('GET', `/auth/google/callback?${end(state)}`)).location
    }
    const code = (claims: { sub: string }) => {
      const c = randomUUID()
      g.codes.set(c, { aud: 'test-client', email_verified: true, ...claims })
      return c
    }
    const sub = randomUUID()
    expect(await via('shop/looks', (st) => `code=${code({ sub })}&state=${st}`)).toBe('https://cau.vn/?google=linked#shop/looks')
    // huỷ ở trang Google, state sai: vẫn về đúng bảng
    expect(await via('#account', () => 'error=access_denied')).toBe('https://cau.vn/?google=cancelled#account')
    expect(await via('tray/bait', () => `code=${code({ sub })}&state=sai`)).toBe('https://cau.vn/?google=expired#tray/bait')
    expect(await via('checkout/ord_1', () => 'error=x')).toBe('https://cau.vn/?google=failed#checkout/ord_1')
    for (const bad of ['//evil.com', 'https://evil.com', 'shop/../x', 'shop?x', 'nope', '@evil.com', 'shop/looks/x'])
      expect(await via(bad, () => 'error=access_denied'), bad).toBe('https://cau.vn/?google=cancelled')
    // không có returnTo: như cũ
    expect(await g.signIn(a, { sub })).toBe('signed_in')
  })

  it('đăng xuất rồi mở lại game là khách mới; xoá tài khoản thì Google đó thành tài khoản mới trống', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options })
    const a = browser(app)
    await a.req('POST', '/session')
    const s = shift()
    await a.req('POST', '/sessions', s)
    await a.req('POST', '/catches', fish(s.id))
    const sub = randomUUID()
    expect(await g.signIn(a, { sub })).toBe('linked')
    await a.req('POST', '/auth/logout')
    expect(a.cookie()).toBe('')
    expect((await a.req('GET', '/account')).status).toBe(401)
    expect((await a.req('POST', '/session')).json.mode).toBe('guest')
    expect((await a.req('GET', '/handbook')).json).toHaveLength(0)
    expect(await g.signIn(a, { sub })).toBe('signed_in')
    expect((await a.req('GET', '/handbook')).json).toHaveLength(1)
    expect((await a.req('DELETE', '/account')).status).toBe(200)
    expect(a.cookie()).toBe('')
    expect(await g.signIn(a, { sub })).toBe('signed_in')
    expect((await a.req('GET', '/handbook')).json).toHaveLength(0)
  })

  it('Google chỉ bật khi có OAuth client', async () => {
    expect((await browser().req('GET', '/auth/config')).json).toEqual({ google: false })
    const app = createApp({ db: async () => db, google: { clientId: 'id', clientSecret: 's' }, publicUrl: 'https://cau.vn' })
    const res = await app.request('/api/auth/google')
    expect(res.status).toBe(302)
    const to = new URL(res.headers.get('location')!)
    expect(to.host).toBe('accounts.google.com')
    expect(to.searchParams.get('redirect_uri')).toBe('https://cau.vn/api/auth/google/callback')
    // quay về mà state không khớp thì không làm gì
    const back = await app.request('/api/auth/google/callback?code=x&state=khac')
    expect(back.headers.get('location')).toBe('https://cau.vn/?google=expired')
  })

  it('Google: huỷ ở trang Google là "cancelled", Google báo lỗi khác là "failed", state lệch là "expired"', async () => {
    const g = fakeGoogle()
    const app = createApp({ db: async () => db, now: () => NOW, google: g.options, publicUrl: 'https://cau.vn' })
    const a = browser(app)
    await a.req('POST', '/session')
    const state = async () => new URL((await a.req('GET', '/auth/google')).location!).searchParams.get('state')!
    expect((await a.req('GET', `/auth/google/callback?error=access_denied&state=${await state()}`)).location).toBe('https://cau.vn/?google=cancelled')
    expect((await a.req('GET', `/auth/google/callback?error=server_error&state=${await state()}`)).location).toBe('https://cau.vn/?google=failed')
    await state()
    expect((await a.req('GET', '/auth/google/callback?code=x&state=khac')).location).toBe('https://cau.vn/?google=expired')
    expect((await a.req('GET', '/account')).json).toMatchObject({ mode: 'guest', providers: [] })
  })
})

describe('kiểm tra giới hạn khi ghi cá', () => {
  async function fresh() {
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    return { b, s }
  }

  it('gửi lại cùng id không đếm hai lần (hàng đợi offline gửi lại an toàn)', async () => {
    const { b, s } = await fresh()
    const c = fish(s.id)
    await b.req('POST', '/catches', c)
    expect((await b.req('POST', '/catches', c)).status).toBe(200)
    expect((await b.req('GET', '/catches?limit=10')).json).toHaveLength(1)
  })

  it.each([
    ['cân nặng ngoài giới hạn của loài', { weightG: 99_000 }, 'weight_out_of_range'],
    ['loài không có ở hồ này', { speciesId: 'ca_hoi_khong_co' }, 'unknown_species'],
    ['câu trước khi mở ca', { caughtAt: NOW - 60 * 60_000 }, 'catch_outside_session'],
    ['thời điểm ở tương lai', { caughtAt: NOW + 10 * 60_000 }, 'catch_outside_session'],
  ])('%s thì từ chối', async (_name, over, code) => {
    const { b, s } = await fresh()
    expect((await b.req('POST', '/catches', fish(s.id, over as Partial<CatchRecord>))).json.error?.code).toBe(code)
  })

  it('không quá 6 con mỗi phút', async () => {
    const { b, s } = await fresh()
    for (let i = 0; i < 6; i++) expect((await b.req('POST', '/catches', fish(s.id, { caughtAt: NOW - 30_000 + i }))).status).toBe(200)
    expect((await b.req('POST', '/catches', fish(s.id, { caughtAt: NOW - 30_000 + 9 }))).json.error?.code).toBe('too_many_catches')
  })

  it('không ghi được cá vào ca của người khác', async () => {
    const { s } = await fresh()
    const other = browser()
    await other.req('POST', '/session')
    expect((await other.req('POST', '/catches', fish(s.id))).status).toBe(404)
  })

  it('sổ tay trên server khớp với cách tính ở client', async () => {
    const { b, s } = await fresh()
    const cs = [
      fish(s.id, { weightG: 400, caughtAt: NOW - 50_000, localHour: 7 }),
      fish(s.id, { weightG: 900, caughtAt: NOW - 40_000, localHour: 17 }),
      fish(s.id, { weightG: 300, caughtAt: NOW - 30_000, localHour: 7 }),
      fish(s.id, { speciesId: 'chep', weightG: 2000, caughtAt: NOW - 20_000, localHour: 5 }),
    ]
    for (const c of cs) await b.req('POST', '/catches', c)
    const server = (await b.req('GET', '/handbook')).json as unknown as ReturnType<typeof aggregateHandbook>
    const byId = (xs: typeof server) => [...xs].sort((x, y) => x.speciesId.localeCompare(y.speciesId))
    expect(byId(server)).toEqual(byId(aggregateHandbook(cs)))
  })
})

describe('ca câu và tiến độ', () => {
  it('mở ca mới tự đóng ca cũ; đóng ca rồi thì không còn ca mở; kết quả ca không bị ghi lại lần hai', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const a = shift()
    const c = shift()
    await b.req('POST', '/sessions', a)
    await b.req('POST', '/sessions', c)
    expect(((await b.req('GET', '/sessions/open')).json as { id: string }).id).toBe(c.id)
    await b.req('POST', `/sessions/${c.id}/end`, { endedAt: NOW, outcome: 'sold', earnedCoins: 120 })
    expect((await b.req('POST', `/sessions/${c.id}/end`, { endedAt: NOW, outcome: 'released', earnedCoins: 9999 })).status).toBe(200)
    expect((await b.req('GET', '/sessions/open')).json).toBeNull()
  })

  it('ca có vé dài quá 8 tiếng thì từ chối', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const s = { ...shift(), plannedEndAt: NOW + 9 * 3_600_000 }
    expect((await b.req('POST', '/sessions', s)).json.error?.code).toBe('bad_shift_length')
  })

  it.each(['ben_song_lang', 'ho_nui_may', 'ho_dong_xanh'])('%s: ca không vé thì từ chối, ca có vé thì nhận', async (locationId) => {
    const b = browser()
    await b.req('POST', '/session')
    const { plannedEndAt: _end, ...rest } = shift()
    void _end
    const free = { ...rest, locationId, kind: 'free', ticketCoins: 0 }
    expect((await b.req('POST', '/sessions', free)).json.error?.code).toBe('ticket_required')
    expect((await b.req('GET', '/sessions/open')).json).toBeNull()
    const paid = { ...shift(), locationId, ticketCoins: 25 }
    expect((await b.req('POST', '/sessions', paid)).status).toBe(200)
    expect(((await b.req('GET', '/sessions/open')).json as { id: string; kind: string }).kind).toBe('paid_shift')
  })

  it('ca tự do ở sông mở từ trước khi sông bán vé: vẫn ghi cá và về được, ca sau phải có vé', async () => {
    const b = browser()
    await b.req('POST', '/session')
    // tìm người chơi qua một ca có vé đã đóng
    const first = shift(randomUUID(), NOW - 3 * 3_600_000)
    await b.req('POST', '/sessions', first)
    await b.req('POST', `/sessions/${first.id}/end`, { endedAt: NOW - 2 * 3_600_000, outcome: 'abandoned', earnedCoins: 0 })
    const [{ userId } = { userId: '' }] = await db.select({ userId: fishingSessions.userId }).from(fishingSessions).where(eq(fishingSessions.id, first.id))
    const legacy = randomUUID()
    // ca 'free' không có giờ hết vé, như bản lưu cũ (thêm thẳng vào cơ sở dữ liệu: server mới không mở ca như vậy nữa)
    await db.insert(fishingSessions).values({ id: legacy, userId, locationId: 'ben_song_lang', kind: 'free', startedAt: new Date(NOW - 90 * 60_000), weather })
    expect(((await b.req('GET', '/sessions/open')).json as { id: string }).id).toBe(legacy)
    const c = fish(legacy, { speciesId: 'muong', locationId: 'ben_song_lang', weightG: 60, caughtAt: NOW - 60_000 })
    expect((await b.req('POST', '/catches', c)).status).toBe(200)
    expect((await b.req('POST', `/sessions/${legacy}/end`, { endedAt: NOW, outcome: 'sold', earnedCoins: 1 })).status).toBe(200)
    expect((await b.req('GET', '/sessions/open')).json).toBeNull()
    expect(((await b.req('GET', '/catches?limit=10')).json as unknown as { id: string }[]).map((x) => x.id)).toContain(c.id)
    const { plannedEndAt: _end, ...rest } = shift()
    void _end
    expect((await b.req('POST', '/sessions', { ...rest, locationId: 'ben_song_lang', kind: 'free', ticketCoins: 0 })).json.error?.code).toBe('ticket_required')
  })

  it('lưu tiến độ theo version: máy khác đã lưu bản mới hơn thì trả -1', async () => {
    const b = browser()
    await b.req('POST', '/session')
    expect((await b.req('PUT', '/player', { expectedVersion: 0, coins: 10, xp: 1, state: { a: 1 } })).json.version).toBe(1)
    expect((await b.req('PUT', '/player', { expectedVersion: 0, coins: 99, xp: 1, state: {} })).json.version).toBe(-1)
    expect((await b.req('GET', '/player')).json).toMatchObject({ version: 1, coins: 10, state: { a: 1 } })
  })

  it('sinh vật đã gặp: đếm số lần, giữ nơi gặp đầu tiên', async () => {
    const b = browser()
    await b.req('POST', '/session')
    await b.req('POST', '/sightings', { creatureId: 'buom_vang', locationId: 'ho_dong_xanh', seenAt: NOW - 1000 })
    await b.req('POST', '/sightings', { creatureId: 'buom_vang', locationId: 'ben_song_lang', seenAt: NOW })
    expect((await b.req('GET', '/sightings')).json).toEqual([
      { creatureId: 'buom_vang', firstLocation: 'ho_dong_xanh', firstSeenAt: NOW - 1000, lastSeenAt: NOW, timesSeen: 2 },
    ])
    expect((await b.req('POST', '/sightings', { creatureId: 'rong', locationId: 'ho_dong_xanh', seenAt: NOW })).status).toBe(400)
  })
})

describe('hết ca: bán con này, thả con kia', () => {
  const ended = async (id: string) => (await db.select().from(fishingSessions).where(eq(fishingSessions.id, id)))[0]!
  const fateOf = async (id: string) => (await db.select({ fate: catches.fate }).from(catches).where(eq(catches.id, id)))[0]?.fate
  /** loài Sách Đỏ giả: chưa loài thật nào có cờ mustRelease trong nhánh này, nên bật tạm cho chép */
  const redBook = () => ((speciesOf('chep') as { mustRelease?: boolean }).mustRelease = true)
  afterEach(() => {
    delete (speciesOf('chep') as { mustRelease?: boolean }).mustRelease
  })

  it('ca vừa bán vừa thả: ghi đúng số phận từng con, kết quả "mixed", tiền bán của phần đã bán', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    const sold = fish(s.id, { weightG: 1000, caughtAt: NOW - 5 * 60_000 }) // rô phi 18 xu/kg
    const kept = fish(s.id, { speciesId: 'dieu_hong', weightG: 800, caughtAt: NOW - 3 * 60_000 })
    for (const c of [sold, kept]) expect((await b.req('POST', '/catches', c)).status).toBe(200)
    expect((await b.req('PATCH', `/catches/${sold.id}`, { fate: 'sold' })).status).toBe(200)
    expect((await b.req('PATCH', `/catches/${kept.id}`, { fate: 'released' })).status).toBe(200)
    expect((await b.req('POST', `/sessions/${s.id}/end`, { endedAt: NOW, outcome: 'mixed', earnedCoins: 18 })).status).toBe(200)
    expect(await fateOf(sold.id)).toBe('sold')
    expect(await fateOf(kept.id)).toBe('released')
    expect(await ended(s.id)).toMatchObject({ outcome: 'mixed', earnedCoins: 18 })
  })

  it('tiền bán ghi lại không vượt giá trị những con đã bán (con thả không được tính)', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    const a = fish(s.id, { weightG: 1000, caughtAt: NOW - 5 * 60_000 })
    const c = fish(s.id, { speciesId: 'dieu_hong', weightG: 800, caughtAt: NOW - 3 * 60_000 })
    for (const x of [a, c]) await b.req('POST', '/catches', x)
    await b.req('PATCH', `/catches/${a.id}`, { fate: 'sold' })
    await b.req('PATCH', `/catches/${c.id}`, { fate: 'released' })
    // client khai cả tiền con đã thả (18 + 20 xu)
    expect((await b.req('POST', `/sessions/${s.id}/end`, { endedAt: NOW, outcome: 'mixed', earnedCoins: 38 })).status).toBe(200)
    expect((await ended(s.id)).earnedCoins).toBe(18)
  })

  it('cá bị kẻ trộm lấy: ghi "stolen", không bán lại được, không tính tiền; sổ tay vẫn đếm', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    const gone = fish(s.id, { weightG: 1000, caughtAt: NOW - 5 * 60_000 })
    await b.req('POST', '/catches', gone)
    expect((await b.req('PATCH', `/catches/${gone.id}`, { fate: 'stolen' })).status).toBe(200)
    expect((await b.req('PATCH', `/catches/${gone.id}`, { fate: 'sold' })).status).toBe(200)
    expect(await fateOf(gone.id)).toBe('stolen')
    await b.req('POST', `/sessions/${s.id}/end`, { endedAt: NOW, outcome: 'sold', earnedCoins: 18 })
    expect((await ended(s.id)).earnedCoins).toBe(0)
    const hb = (await b.req('GET', '/handbook')).json as unknown as { speciesId: string; totalCaught: number }[]
    expect(hb.find((h) => h.speciesId === 'ro_phi_den')?.totalCaught).toBe(1)
  })

  it('loài Sách Đỏ: xin bán thì ghi là thả (không trả lỗi, để hàng đợi offline không kẹt), không tính tiền', async () => {
    redBook()
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    const red = fish(s.id, { speciesId: 'chep', weightG: 2000, caughtAt: NOW - 5 * 60_000 })
    const ro = fish(s.id, { weightG: 1000, caughtAt: NOW - 3 * 60_000 })
    // gửi thẳng fate 'sold' lúc ghi cá cũng không được
    const direct = fish(s.id, { speciesId: 'chep', weightG: 1500, caughtAt: NOW - 60_000, fate: 'sold' })
    for (const x of [red, ro, direct]) expect((await b.req('POST', '/catches', x)).status).toBe(200)
    expect(await fateOf(direct.id)).toBe('released')
    expect((await b.req('PATCH', `/catches/${red.id}`, { fate: 'sold' })).status).toBe(200)
    await b.req('PATCH', `/catches/${ro.id}`, { fate: 'sold' })
    expect(await fateOf(red.id)).toBe('released')
    expect(await fateOf(ro.id)).toBe('sold')
    // client cũ tính cả tiền con chép (60 xu): server chỉ ghi phần rô phi
    await b.req('POST', `/sessions/${s.id}/end`, { endedAt: NOW, outcome: 'sold', earnedCoins: 78 })
    expect((await ended(s.id)).earnedCoins).toBe(18)
  })

  it('loài thường vẫn bán được như trước', async () => {
    const b = browser()
    await b.req('POST', '/session')
    const s = shift()
    await b.req('POST', '/sessions', s)
    const c = fish(s.id, { speciesId: 'chep', weightG: 2000, caughtAt: NOW - 60_000 })
    await b.req('POST', '/catches', c)
    await b.req('PATCH', `/catches/${c.id}`, { fate: 'sold' })
    await b.req('POST', `/sessions/${s.id}/end`, { endedAt: NOW, outcome: 'sold', earnedCoins: 60 })
    expect(await fateOf(c.id)).toBe('sold')
    expect((await ended(s.id)).earnedCoins).toBe(60)
  })
})

describe('hết ca: giá theo tin chợ cá', () => {
  const ended = async (id: string) => (await db.select().from(fishingSessions).where(eq(fishingSessions.id, id)))[0]!
  /** 12:00 UTC ngày đầu tiên của tháng 3/2027 mà chép có tin lên giá ở cả hai ngày có thể (theo múi giờ) */
  const boostedNoon = () => {
    for (let t = Date.UTC(2027, 2, 1, 12); ; t += 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10)
      if (priceMulOf('chep', d) > 1) return t
    }
  }

  it('trần xu mỗi ca nhân hệ số tin của ngày mở ca: người chơi bán đúng giá đã lên không bị chặn, khai quá thì vẫn chặn', async () => {
    const started = boostedNoon()
    const mul = maxPriceMulAt('chep', started)
    expect(mul).toBeGreaterThan(1)
    const b = browser(createApp({ db: async () => db, now: () => started + 60 * 60_000 }))
    await b.req('POST', '/session')
    const s = shift(randomUUID(), started)
    expect((await b.req('POST', '/sessions', s)).status).toBe(200)
    const c = fish(s.id, { speciesId: 'chep', weightG: 2000, caughtAt: started + 5 * 60_000 })
    expect((await b.req('POST', '/catches', c)).status).toBe(200)
    await b.req('PATCH', `/catches/${c.id}`, { fate: 'sold' })
    // máy khách ở Việt Nam (UTC+7): 12:00 UTC là 19:00 cùng ngày, giá theo tin hôm đó
    const honest = Math.round(30 * 2 * priceMulOf('chep', new Date(started).toISOString().slice(0, 10)))
    expect(honest).toBeGreaterThan(60)
    await b.req('POST', `/sessions/${s.id}/end`, { endedAt: started + 30 * 60_000, outcome: 'sold', earnedCoins: honest })
    expect((await ended(s.id)).earnedCoins).toBe(honest)

    const s2 = shift(randomUUID(), started + 40 * 60_000)
    await b.req('POST', '/sessions', s2)
    const c2 = fish(s2.id, { speciesId: 'chep', weightG: 2000, caughtAt: started + 45 * 60_000 })
    await b.req('POST', '/catches', c2)
    await b.req('PATCH', `/catches/${c2.id}`, { fate: 'sold' })
    await b.req('POST', `/sessions/${s2.id}/end`, { endedAt: started + 50 * 60_000, outcome: 'sold', earnedCoins: 9999 })
    expect((await ended(s2.id)).earnedCoins).toBe(Math.round(30 * 2 * maxPriceMulAt('chep', started + 40 * 60_000)))
  })
})

describe('cấu hình từ biến môi trường', () => {
  it('cắt khoảng trắng và xuống dòng ở client Google và PUBLIC_URL; giá trị trống coi như không đặt', async () => {
    const { optionsFromEnv } = await import('./app')
    const keys = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'PUBLIC_URL'] as const
    const saved = keys.map((k) => process.env[k])
    try {
      process.env.GOOGLE_CLIENT_ID = 'id.apps.googleusercontent.com\n\n'
      process.env.GOOGLE_CLIENT_SECRET = ' secret\r\n'
      process.env.PUBLIC_URL = 'https://x.run.app/\n'
      const o = optionsFromEnv(async () => db)
      expect(o.google).toEqual({ clientId: 'id.apps.googleusercontent.com', clientSecret: 'secret' })
      expect(o.publicUrl).toBe('https://x.run.app/')
      process.env.GOOGLE_CLIENT_SECRET = '\n'
      process.env.PUBLIC_URL = ''
      const off = optionsFromEnv(async () => db)
      expect(off.google).toBeUndefined()
      expect(off.publicUrl).toBeUndefined()
    } finally {
      keys.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i])))
    }
  })
})
