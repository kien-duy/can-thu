import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COSMETICS, GEAR } from '../src/content'
import { parsePlayer } from '../src/game/player'
import { UNLOCK_COINS } from '../src/game/unlock'
import { createApp } from './app'
import { memoryDb, type DB } from './db/client'
import { users } from './db/schema'
import { playerBody } from './game'
import { browserFor } from './testing'
import { applyUnlock, describePlan, findUser, planUnlock, recentPlayers } from './unlock'

let db: DB
let close: () => Promise<void>
const NOW = Date.parse('2026-12-02T02:00:00Z')

beforeAll(async () => {
  ;({ db, close } = await memoryDb())
})
afterAll(() => close())

const app = () => createApp({ db: async () => db, now: () => NOW })
const weather = { kind: 'sunny' as const, tempC: 28, windMs: 1, waterTempC: 27 }

/** Một khách mở game, câu một con, gặp một sinh vật, lưu tiến độ một lần. */
async function guestWithHistory() {
  const b = browserFor(app())
  const acc = (await b.req('POST', '/session')).json as { displayName: string }
  const sessionId = randomUUID()
  const startedAt = NOW - 30 * 60_000
  await b.req('POST', '/sessions', { id: sessionId, locationId: 'ho_dong_xanh', kind: 'paid_shift', ticketCoins: 60, startedAt, plannedEndAt: startedAt + 3_600_000, weather })
  const fish = { id: randomUUID(), sessionId, speciesId: 'ro_phi_den', locationId: 'ho_dong_xanh', weightG: 600, caughtAt: NOW - 60_000, localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' }
  expect((await b.req('POST', '/catches', fish)).status).toBe(200)
  await b.req('POST', '/sightings', { creatureId: 'buom_vang', locationId: 'ho_dong_xanh', seenAt: NOW - 1000 })
  const p = parsePlayer({ coins: 440, xp: 6 })
  const { coins, xp, ...state } = { ...p, ach: { ...p.ach, tiers: { tong_ca: 1 } } }
  expect((await b.req('PUT', '/player', { expectedVersion: 0, coins, xp, state })).json.version).toBe(1)
  return { b, name: acc.displayName }
}

describe('npm run unlock (server/unlock.ts)', () => {
  it('tìm theo id, email (không phân biệt hoa thường), tên hiện; không có thì liệt kê người gần nhất', async () => {
    const b = browserFor(app())
    const acc = (await b.req('POST', '/session')).json as { displayName: string }
    const [u] = await db.select().from(users).where(eq(users.displayName, acc.displayName))
    await db.update(users).set({ email: 'test.unlock@example.com' }).where(eq(users.id, u!.id))
    expect((await findUser(db, u!.id))?.id).toBe(u!.id)
    expect((await findUser(db, u!.id.toUpperCase()))?.id).toBe(u!.id)
    expect((await findUser(db, 'Test.Unlock@Example.com'))?.id).toBe(u!.id)
    expect((await findUser(db, `  ${acc.displayName.toUpperCase()} `))?.id).toBe(u!.id)
    expect(await findUser(db, 'khong.co@example.com')).toBeUndefined()
    expect(await findUser(db, randomUUID())).toBeUndefined()
    const recent = await recentPlayers(db)
    expect(recent.map((r) => r.id)).toContain(u!.id)
    expect(recent.length).toBeLessThanOrEqual(10)
  })

  it('mở khoá đúng một người; sổ tay, cá, sinh vật, thành tích giữ nguyên; client đang mở bản cũ không ghi đè được', async () => {
    const { b, name } = await guestWithHistory()
    const other = browserFor(app())
    await other.req('POST', '/session')
    const otherBefore = (await other.req('GET', '/player')).json

    const handbook = (await b.req('GET', '/handbook')).json
    const catches = (await b.req('GET', '/catches')).json
    const sightings = (await b.req('GET', '/sightings')).json
    const stale = (await b.req('GET', '/player')).json as { version: number; coins: number; xp: number; state: object }

    const user = (await findUser(db, name))!
    expect((await recentPlayers(db)).find((r) => r.id === user.id)?.catches).toBe(1)
    const plan = await planUnlock(db, user)
    expect(plan.version).toBe(1)
    expect(describePlan(plan, true).join('\n')).toMatch(/Ẩn tôi khỏi bảng xếp hạng/)
    expect(await applyUnlock(db, plan, true)).toBe(2)

    const after = (await b.req('GET', '/player')).json as { version: number; coins: number; xp: number; state: object }
    expect(after.version).toBe(2)
    expect(after.coins).toBe(UNLOCK_COINS)
    // client đọc như store.boot: hợp lệ, không bị reset về người mới
    const p = parsePlayer({ ...after.state, coins: after.coins, xp: after.xp })
    expect(p.owned.rods).toEqual(expect.arrayContaining(GEAR.rods.map((r) => r.id)))
    expect(p.cosmetics.owned).toEqual(expect.arrayContaining(COSMETICS.map((c) => c.id)))
    expect(p.ach.tiers).toEqual({ tong_ca: 1 })
    expect(() => playerBody.parse({ expectedVersion: 2, ...after })).not.toThrow()

    expect((await b.req('GET', '/handbook')).json).toEqual(handbook)
    expect((await b.req('GET', '/catches')).json).toEqual(catches)
    expect((await b.req('GET', '/sightings')).json).toEqual(sightings)
    expect((await b.req('GET', '/account')).json).toMatchObject({ hideFromBoards: true })
    // người khác không đổi
    expect((await other.req('GET', '/player')).json).toEqual(otherBefore)

    // tab còn mở với bản cũ (version 1) lưu lên: server từ chối (-1), client tải lại bản mở khoá (store.saveOnce)
    const { version: _v, ...old } = stale
    void _v
    expect((await b.req('PUT', '/player', { expectedVersion: stale.version, ...old })).json.version).toBe(-1)
    expect((await b.req('GET', '/player')).json).toMatchObject({ version: 2, coins: UNLOCK_COINS })

    // cùng kế hoạch chạy lại sau khi bản lưu đã đổi: không ghi gì
    expect(await applyUnlock(db, plan, true)).toBe(-1)
  })

  it('người chưa có dòng player_state: tạo bản mới rồi mở khoá', async () => {
    const [u] = await db.insert(users).values({}).returning()
    const plan = await planUnlock(db, u!)
    expect(plan.version).toBe(0)
    expect(await applyUnlock(db, plan, false)).toBe(1)
    const [again] = await db.select().from(users).where(eq(users.id, u!.id))
    expect(again!.hideFromBoards).toBe(false)
  })
})
