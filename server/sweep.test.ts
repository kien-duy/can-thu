import { randomUUID } from 'node:crypto'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSession, LAST_SEEN_EVERY_MS, userForToken } from './auth/session'
import { memoryDb, type DB } from './db/client'
import { authSessions, catches, fishingSessions, playerState, users, wildlifeSightings } from './db/schema'
import { GUEST_IDLE_MS, startSweeper, sweep, sweepIntervalFromEnv } from './sweep'

let db: DB
let close: () => Promise<void>
const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-11-27T02:00:00Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms)

beforeAll(async () => {
  ;({ db, close } = await memoryDb())
})
afterAll(() => close())

/** Một người chơi đủ bộ dữ liệu phụ thuộc: phiên, tiến độ, một ca câu, một lần gặp sinh vật; tuỳ chọn một con cá. */
async function player(over: Partial<typeof users.$inferInsert>, { fish = false, sessionExpires = new Date(NOW.getTime() + 100 * DAY) } = {}) {
  const [u] = await db.insert(users).values(over).returning()
  const id = u!.id
  await db.insert(authSessions).values({ id: randomUUID(), userId: id, expiresAt: sessionExpires })
  await db.insert(playerState).values({ userId: id })
  const sessionId = randomUUID()
  const startedAt = ago(40 * DAY)
  await db.insert(fishingSessions).values({ id: sessionId, userId: id, locationId: 'song_que', kind: 'free', startedAt, endedAt: startedAt })
  await db
    .insert(wildlifeSightings)
    .values({ userId: id, creatureId: 'co_trang', firstLocation: 'song_que', firstSeenAt: startedAt, lastSeenAt: startedAt })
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

describe('dọn DB', () => {
  it('xoá khách bỏ hoang, giữ khách có cá, tài khoản đã liên kết và khách mới', async () => {
    const old = ago(GUEST_IDLE_MS + DAY)
    const abandoned = await player({ lastSeenAt: old })
    const withFish = await player({ lastSeenAt: old }, { fish: true })
    const emailUser = await player({ lastSeenAt: old, isGuest: false, email: `a${randomUUID()}@x.vn`, passwordHash: 'h' })
    const googleUser = await player({ lastSeenAt: old, isGuest: false, googleSub: randomUUID() })
    const fresh = await player({ lastSeenAt: ago(GUEST_IDLE_MS - DAY) })

    const r = await sweep(db, NOW)
    expect(r.guests).toBe(1)
    expect(await exists(abandoned)).toBe(false)
    for (const id of [withFish, emailUser, googleUser, fresh]) expect(await exists(id)).toBe(true)

    // dữ liệu phụ thuộc của khách bị xoá đi theo, của người còn lại thì giữ nguyên
    for (const t of [authSessions, playerState, fishingSessions, wildlifeSightings] as const) {
      const rows = await db.select({ userId: t.userId }).from(t).where(eq(t.userId, abandoned))
      expect(rows).toHaveLength(0)
    }
    const kept = await db.select({ userId: playerState.userId }).from(playerState).where(inArray(playerState.userId, [withFish, fresh]))
    expect(kept).toHaveLength(2)
    expect(await db.select().from(catches).where(eq(catches.userId, withFish))).toHaveLength(1)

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
