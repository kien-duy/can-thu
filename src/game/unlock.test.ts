import { describe, expect, it } from 'vitest'
import { BAIT, COSMETICS, GEAR, LOCATIONS, QUESTS } from '../content'
import { buyCosmetic } from './cosmetics'
import { buyGear, canFishAt, levelOf, newPlayer, parsePlayer, type PlayerState, rodCondition, wearRod } from './player'
import { UNLOCK_COINS, UNLOCK_LEVEL, UNLOCK_STOCK, unlockAll } from './unlock'

/** Một người chơi đã chơi ít nhiều: có thành tích, nhiệm vụ, cần mòn, chỗ ngồi, độ sâu đã dò. */
function played(): PlayerState {
  let p: PlayerState = { ...newPlayer(), coins: 2000, xp: 70 }
  p = wearRod(p, GEAR.starter.rod, 3).state
  return {
    ...p,
    depthCm: { [LOCATIONS[0]!.id]: 120 },
    seats: { [LOCATIONS[0]!.id]: 'x' },
    quests: { date: '2026-12-01', progress: { a: 2 }, claimed: ['a'] },
    ach: { tiers: { tong_ca: 1 }, stats: { ...p.ach.stats, night: 4, bestG: { [LOCATIONS[0]!.id]: 900 } } },
    title: 'mot_danh_hieu',
    cosmetics: { owned: [COSMETICS[0]!.id], equipped: { [COSMETICS[0]!.slot]: COSMETICS[0]!.id } },
  }
}

describe('unlockAll: tài khoản test mở khoá hết', () => {
  it('mở mọi địa điểm, mọi đồ nghề, mọi đồ trang trí, mọi nguyên liệu mồi; 1.000.000 xu', () => {
    const u = unlockAll(newPlayer())
    for (const l of LOCATIONS) expect(canFishAt(u, l), l.id).toBe(true)
    for (const r of GEAR.rods) expect(u.owned.rods, r.id).toContain(r.id)
    for (const x of GEAR.lines) expect(u.owned.lines, x.id).toContain(x.id)
    for (const x of GEAR.floats) expect(u.owned.floats, x.id).toContain(x.id)
    for (const x of GEAR.hooks) expect(u.owned.hooks, x.id).toContain(x.id)
    for (const c of COSMETICS) expect(u.cosmetics.owned, c.id).toContain(c.id)
    for (const i of BAIT.ingredients) expect(u.stock[i.id], i.id).toBeGreaterThanOrEqual(UNLOCK_STOCK)
    expect(u.coins).toBe(UNLOCK_COINS)
    // mua gì cũng không còn bị chặn vì cấp: đồ nghề đã có hết, nên mua lại báo "đã có"
    for (const r of GEAR.rods) expect(buyGear(u, 'rods', r.id)).toMatchObject({ ok: false })
    for (const c of COSMETICS) expect(buyCosmetic(u, c.id)).toMatchObject({ ok: false })
  })

  it('cấp đủ cho mọi mốc minLevel trong content (địa điểm, đồ nghề, nhiệm vụ ngày), không hơn', () => {
    const gates = [...LOCATIONS, ...GEAR.rods, ...GEAR.lines, ...GEAR.floats, ...GEAR.hooks].map((x) => x.minLevel).concat(QUESTS.templates.map((q) => q.minLevel ?? 1))
    const u = unlockAll(newPlayer())
    expect(levelOf(u.xp)).toBe(Math.max(...gates))
    expect(levelOf(u.xp)).toBe(UNLOCK_LEVEL)
    // người đã cao cấp hơn thì giữ xp, người nhiều xu hơn thì giữ xu
    const rich = unlockAll({ ...newPlayer(), xp: 99_999, coins: 5_000_000 })
    expect(rich.xp).toBe(99_999)
    expect(rich.coins).toBe(5_000_000)
  })

  it('mọi cần bền nguyên, lời nhắc lần đầu coi như đã hiện', () => {
    const before = played()
    expect(rodCondition(before, GEAR.starter.rod)).toBeLessThan(1)
    const u = unlockAll(before)
    for (const r of GEAR.rods) expect(rodCondition(u, r.id), r.id).toBe(1)
    expect(u.notifyAsked).toBe(true)
    expect(u.hookTipShown).toBe(true)
  })

  it('giữ nguyên thành tích, danh hiệu, nhiệm vụ, đồ đang lắp, chậu mồi, độ sâu, chỗ ngồi', () => {
    const before = played()
    const u = unlockAll(before)
    expect(u.ach).toEqual(before.ach)
    expect(u.title).toBe(before.title)
    expect(u.quests).toEqual(before.quests)
    expect(u.equipped).toEqual(before.equipped)
    expect(u.cosmetics.equipped).toEqual(before.cosmetics.equipped)
    expect(u.bowl).toEqual(before.bowl)
    expect(u.depthCm).toEqual(before.depthCm)
    expect(u.seats).toEqual(before.seats)
    expect(u.chum).toEqual(before.chum)
    expect(u.snack).toEqual(before.snack)
    // không đụng vào bản gốc
    expect(before.coins).toBe(2000)
  })

  it('client đọc lại y nguyên (parsePlayer không reset hay cắt bớt gì); chạy hai lần như một', () => {
    const u = unlockAll(played())
    const { coins, xp, ...state } = u
    // đúng như client đọc từ server: state jsonb + cột xu, xp (store.boot)
    expect(parsePlayer({ ...JSON.parse(JSON.stringify(state)), coins, xp })).toEqual(u)
    expect(unlockAll(u)).toEqual(u)
    // server giới hạn bản lưu 64 KB (server/game.ts MAX_STATE_BYTES)
    expect(JSON.stringify(state).length).toBeLessThan(64 * 1024)
  })
})
