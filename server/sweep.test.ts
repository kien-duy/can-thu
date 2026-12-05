import { randomUUID } from 'node:crypto'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSession, LAST_SEEN_EVERY_MS, userForToken } from './auth/session'
import { memoryDb, type DB } from './db/client'
import { authSessions, catches, entitlements, fishingSessions, orders, playerState, users, wildlifeSightings } from './db/schema'
import { newPlayer } from '../src/game/player'
import { GUEST_BATCH, GUEST_IDLE_MS, GUEST_MAX_BATCHES, startSweeper, sweep, sweepGuests, sweepIntervalFromEnv } from './sweep'

let db: DB
let close: () => Promise<void>
const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-11-27T02:00:00Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms)

beforeAll(async () => {
  ;({ db, close } = await memoryDb())
})
afterAll(() => close())

type Extra = {
  fish?: boolean
  sighting?: boolean
  /** ghi đè dòng player_state; null = không có dòng (chưa lưu lần nào) */
  progress?: Partial<typeof playerState.$inferInsert> | null
  sessionExpires?: Date
}

/** Một người chơi kèm dữ liệu phụ thuộc: phiên, tiến độ, một ca câu; tuỳ chọn một con cá, một lần gặp sinh vật. */
async function player(over: Partial<typeof users.$inferInsert>, { fish = false, sighting = false, progress = {}, sessionExpires = new Date(NOW.getTime() + 100 * DAY) }: Extra = {}) {
  const [u] = await db.insert(users).values(over).returning()
  const id = u!.id
  await db.insert(authSessions).values({ id: randomUUID(), userId: id, expiresAt: sessionExpires })
  if (progress) await db.insert(playerState).values({ userId: id, ...progress })
  const sessionId = randomUUID()
  const startedAt = ago(40 * DAY)
  await db.insert(fishingSessions).values({ id: sessionId, userId: id, locationId: 'song_que', kind: 'free', startedAt, endedAt: startedAt })
  if (sighting) {
    await db
      .insert(wildlifeSightings)
      .values({ userId: id, creatureId: 'co_trang', firstLocation: 'song_que', firstSeenAt: startedAt, lastSeenAt: startedAt })
  }
  if (fish) {
    await db.insert(catches).values({
      id: randomUUID(),
      userId: id,
      sessionId,
      speciesId: 'ro_phi_den',
      locationId: 'song_que',
      weightG: 500,
      caughtAt: startedAt,
      localHour: 9,
      weatherKind: 'sunny',
    })
  }
  return id
}

const exists = async (id: string) => (await db.select({ id: users.id }).from(users).where(eq(users.id, id))).length === 1
const old = ago(GUEST_IDLE_MS + DAY)
/** Bản lưu đúng như người mới mở game (client đã gửi lên một lần). */
const startState = () => {
  const { coins, xp, ...state } = newPlayer()
  return { coins, xp, state }
}

describe('dọn DB', () => {
  it('chỉ xoá khách trắng: giữ khách có cá, có sinh vật, có xu, xp, đồ mua, món server cấp, đơn mua, tài khoản Google và khách mới', async () => {
    const blank = await player({ lastSeenAt: old })
    const blankSaved = await player({ lastSeenAt: old }, { progress: startState() })
    const blankNoState = await player({ lastSeenAt: old }, { progress: null })
    const withFish = await player({ lastSeenAt: old }, { fish: true })
    const withSighting = await player({ lastSeenAt: old }, { sighting: true })
    const moreCoins = await player({ lastSeenAt: old }, { progress: { coins: 560 } })
    const fewerCoins = await player({ lastSeenAt: old }, { progress: { coins: 440 } }) // mua vé, mồi, đồ
    const withXp = await player({ lastSeenAt: old }, { progress: { xp: 12 } })
    // mua cần rồi được thưởng nhiệm vụ đúng bằng tiền cần: xu về lại 500 nhưng túi đồ đã khác
    const s = startState()
    const boughtGear = await player({ lastSeenAt: old }, { progress: { ...s, state: { ...s.state, owned: { ...s.state.owned, rods: [...s.state.owned.rods, 'can_carbon_45'] } } } })
    const boughtCosmetic = await player({ lastSeenAt: old }, { progress: { ...s, state: { ...s.state, cosmetics: { owned: ['phao_la_ma'], equipped: {} } } } })
    const googleUser = await player({ lastSeenAt: old, isGuest: false, googleSub: randomUUID(), email: `a${randomUUID()}@x.vn` })
    // món server cấp (cấp tay, trả tiền thật) hay chỉ có một đơn mua: không phải khách trắng dù bản lưu như người mới
    const entitled = await player({ lastSeenAt: old }, { progress: startState() })
    await db.insert(entitlements).values({ userId: entitled, sku: 'phao_la_ma', source: 'admin' })
    const ordered = await player({ lastSeenAt: old }, { progress: startState() })
    await db.insert(orders).values({ userId: ordered, sku: 'phao_la_ma', amountVnd: 10_000 })
    const fresh = await player({ lastSeenAt: ago(GUEST_IDLE_MS - DAY) })

    const r = await sweep(db, NOW)
    expect(r.guests).toBe(3)
    for (const id of [blank, blankSaved, blankNoState]) expect(await exists(id)).toBe(false)
    for (const id of [withFish, withSighting, moreCoins, fewerCoins, withXp, boughtGear, boughtCosmetic, googleUser, entitled, ordered, fresh]) expect(await exists(id)).toBe(true)

    // dữ liệu phụ thuộc của khách bị xoá đi theo, của người còn lại thì giữ nguyên
    for (const t of [authSessions, playerState, fishingSessions, wildlifeSightings] as const) {
      const rows = await db.select({ userId: t.userId }).from(t).where(eq(t.userId, blank))
      expect(rows).toHaveLength(0)
    }
    const kept = await db.select({ userId: playerState.userId }).from(playerState).where(inArray(playerState.userId, [withFish, fresh]))
    expect(kept).toHaveLength(2)
    expect(await db.select().from(catches).where(eq(catches.userId, withFish))).toHaveLength(1)
    expect(await db.select().from(wildlifeSightings).where(eq(wildlifeSightings.userId, withSighting))).toHaveLength(1)

    // không còn dòng mồ côi ở bảng nào
    const orphans = await db.execute(sql`
      select (select count(*) from auth_sessions s where not exists (select 1 from users u where u.id = s.user_id))
           + (select count(*) from player_state p where not exists (select 1 from users u where u.id = p.user_id))
           + (select count(*) from fishing_sessions f where not exists (select 1 from users u where u.id = f.user_id))
           + (select count(*) from wildlife_sightings w where not exists (select 1 from users u where u.id = w.user_id))
           + (select count(*) from catches c where not exists (select 1 from fishing_sessions f where f.id = c.session_id)) as n`)
    const rows = (orphans as unknown as { rows: { n: number | string }[] }).rows
    expect(Number(rows[0]!.n)).toBe(0)
  })

  it('xoá theo lô, dừng ở giới hạn mỗi lượt, lượt sau xoá tiếp', async () => {
    await sweep(db, NOW) // dọn sạch khách trắng của các test trước
    const ids: string[] = []
    for (let i = 0; i < 7; i++) {
      const [u] = await db.insert(users).values({ lastSeenAt: old }).returning()
      await db.insert(playerState).values({ userId: u!.id })
      ids.push(u!.id)
    }
    const keep = await player({ lastSeenAt: old }, { fish: true })
    const remaining = async () => (await db.select({ id: users.id }).from(users).where(inArray(users.id, ids))).length

    // lô 2, tối đa 3 lô: xoá 6, còn 1
    expect(await sweepGuests(db, NOW, { batch: 2, maxBatches: 3 })).toBe(6)
    expect(await remaining()).toBe(1)
    // lượt sau: lô đầu chỉ có 1 (< 2) nên dừng ngay
    expect((await sweep(db, NOW, { batch: 2, maxBatches: 3 })).guests).toBe(1)
    expect(await remaining()).toBe(0)
    expect(await sweepGuests(db, NOW, { batch: 2, maxBatches: 3 })).toBe(0)
    expect(await exists(keep)).toBe(true)
    // mặc định: lô 500, tối đa 20 lô mỗi lượt
    expect([GUEST_BATCH, GUEST_MAX_BATCHES]).toEqual([500, 20])
  })

  it('xoá phiên hết hạn, giữ phiên còn hạn', async () => {
    const id = await player({}, { sessionExpires: ago(1000) })
    await db.insert(authSessions).values({ id: 'con-han-' + randomUUID(), userId: id, expiresAt: new Date(NOW.getTime() + DAY) })
    const r = await sweep(db, NOW)
    expect(r.sessions).toBe(1)
    const left = await db.select().from(authSessions).where(eq(authSessions.userId, id))
    expect(left).toHaveLength(1)
    expect(left[0]!.id.startsWith('con-han-')).toBe(true)
    expect(await exists(id)).toBe(true) // khách mới: chỉ mất phiên hết hạn
  })

  it('dùng phiên thì cập nhật lần cuối mở game, nhưng không ở mọi request', async () => {
    const [u] = await db.insert(users).values({ lastSeenAt: new Date(Date.now() - 40 * DAY) }).returning()
    const token = await createSession(db, u!.id)
    const seen = async () => (await db.select().from(users).where(eq(users.id, u!.id)))[0]!.lastSeenAt.getTime()

    await userForToken(db, token)
    const first = await seen()
    expect(Date.now() - first).toBeLessThan(60_000)

    // mốc còn mới: không ghi lại
    await db.update(users).set({ lastSeenAt: new Date(Date.now() - LAST_SEEN_EVERY_MS / 2) }).where(eq(users.id, u!.id))
    const half = await seen()
    await userForToken(db, token)
    expect(await seen()).toBe(half)

    // khách vừa mở game thì lượt dọn không đụng tới
    await sweep(db)
    expect(await exists(u!.id)).toBe(true)
  })

  it('đọc SWEEP_INTERVAL_MIN và tắt được', () => {
    expect(sweepIntervalFromEnv(undefined)).toBe(360)
    expect(sweepIntervalFromEnv('')).toBe(360)
    expect(sweepIntervalFromEnv('30')).toBe(30)
    expect(sweepIntervalFromEnv('0')).toBe(0)
    expect(sweepIntervalFromEnv('abc')).toBe(0)
    let called = false
    const stop = startSweeper(async () => {
      called = true
      return db
    }, 0, 0)
    stop()
    expect(called).toBe(false)
  })

  it('lượt dọn định kỳ chạy sau độ trễ và ghi log', async () => {
    const lines: string[] = []
    const stop = startSweeper(async () => db, 360, 0, (m) => lines.push(m))
    await new Promise((r) => setTimeout(r, 200))
    stop()
    expect(lines.some((l) => l.includes('khách bỏ hoang'))).toBe(true)
  })
})
