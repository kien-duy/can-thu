import { describe, expect, it } from 'vitest'
import { GEAR, LOCATIONS, rodOf, SPECIES } from '../content'
import { type GameConfig, type GameState, initialState, reduce } from '../sim/game'
import { fightWear, LOW_DURABILITY, REPAIR_SHARE } from '../sim/wear'
import { buyGear, isFreeRod, newPlayer, parsePlayer, type PlayerState, repairCost, repairRod, rodCondition, rodDurability, salePrice, setupFor, soundBottom, wearRod } from './player'

const pond = LOCATIONS[0]!
const FREE = GEAR.starter.freeRod

/**
 * Một lượt câu của người chơi chăm ở Hồ Đồng Xanh, như `fightUntilLandable` (tests/e2e/helpers.ts):
 * giật đúng cửa sổ đợt đầu, cứ 100 ms nhìn dây một lần, ghì khi độ căng dưới 0,7, dòng cần ngược hướng cá chạy.
 * Trả về trạng thái lúc kết thúc (null nếu lượt đó không có cá).
 */
function playCast(p: PlayerState, seed: number): GameState | null {
  const cfg: GameConfig = { location: pond, species: SPECIES, seed, timeScale: 1 }
  const t0 = 1_000_000
  let s = initialState(t0)
  s = reduce(cfg, s, { type: 'charge', t: t0 })
  s = reduce(cfg, s, { type: 'release', t: t0 + 900, hour: 9, setup: setupFor(p, pond, 27) })
  if (!s.bite || s.bite.empty) return null
  let t = s.bite.strikeOpen + 100
  s = reduce(cfg, { ...s, phase: 'waiting' }, { type: 'strike', t })
  if (s.phase !== 'fighting') return null
  for (let i = 0; i < 3000 && s.phase === 'fighting'; i++) {
    const f = s.fight!
    s = reduce(cfg, s, { type: 'steer', t, side: f.fishDir === 0 ? 0 : f.fishDir === 1 ? -1 : 1 })
    s = reduce(cfg, s, { type: 'reel', t, on: f.tension < 0.7 })
    t += 50
    s = reduce(cfg, s, { type: 'tick', t })
    t += 50
    s = reduce(cfg, s, { type: 'tick', t })
  }
  if (s.phase === 'landable') s = reduce(cfg, s, { type: 'net', t })
  return s
}

interface DayLog {
  fights: number
  landed: number
  earned: number
  repairs: number
  repairXu: number
  /** số trận mỗi cần đã dùng tới lúc gãy (mòn hết) */
  wornAfter: Record<string, number[]>
  /** cần đang lắp không dùng được (không có trong túi hoặc hết độ bền) lúc quăng */
  stuck: number
  lowWarnings: number
}

/** Nhiều lượt câu liên tiếp, cần mòn sau mỗi trận; repairEvery = sửa sau mỗi ngần ấy trận (cuối ca), 0 = không bao giờ sửa. */
function playDay(start: PlayerState, casts: number, repairEvery: number, seed0 = 1): { p: PlayerState; log: DayLog } {
  let p = soundBottom(start, pond)
  const log: DayLog = { fights: 0, landed: 0, earned: 0, repairs: 0, repairXu: 0, wornAfter: {}, stuck: 0, lowWarnings: 0 }
  const since: Record<string, number> = {}
  for (let i = 0; i < casts; i++) {
    const rod = p.equipped.rod
    if (!p.owned.rods.includes(rod) || rodDurability(p, rod) <= 0) log.stuck++
    const s = playCast(p, seed0 + i * 31)
    if (!s?.fight) continue
    log.fights++
    since[rod] = (since[rod] ?? 0) + 1
    if (s.result?.kind === 'landed') {
      log.landed++
      log.earned += salePrice(s.result.fish.speciesId, s.result.fish.weightG)
    }
    const r = wearRod(p, rod, fightWear(s.fight))
    p = r.state
    if (r.event === 'low') log.lowWarnings++
    if (r.event === 'worn' || r.event === 'twig') {
      ;(log.wornAfter[rod] ??= []).push(since[rod]!)
      since[rod] = 0
    }
    if (repairEvery > 0 && log.fights % repairEvery === 0) {
      const cost = repairCost(p, p.equipped.rod)
      if (cost > 0) {
        const op = repairRod(p, p.equipped.rod)
        if (op.ok) {
          p = op.state
          log.repairs++
          log.repairXu += cost
        }
      }
    }
  }
  return { p, log }
}

describe('độ bền cần: một ngày câu đầu game (Hồ Đồng Xanh, người chơi chăm, đồ khởi đầu)', () => {
  // khoảng 2 ca 2 giờ: ~40 trận kéo mỗi giờ (replica/economy.md)
  const day = playDay(newPlayer(), 170, 40)

  it('đủ số trận để đo, phần lớn vớt được', () => {
    expect(day.log.fights).toBeGreaterThan(140)
    expect(day.log.landed / day.log.fights).toBeGreaterThan(0.8)
  })
  it('sửa cuối mỗi ca: cần tre không bao giờ gãy, người chơi không bao giờ kẹt', () => {
    expect(day.log.stuck).toBe(0)
    expect(day.log.wornAfter).toEqual({})
    expect(day.p.owned.rods).toContain(GEAR.starter.rod)
  })
  it('tiền sửa đáng kể nhưng không nặng: 3–15 % tiền bán cá', () => {
    const share = day.log.repairXu / day.log.earned
    expect(share).toBeGreaterThan(0.03)
    expect(share).toBeLessThan(0.15)
  })
  it('một ca 2 giờ mòn cần tre rõ rệt (còn 25–80 %), sửa một lần rẻ hơn hẳn mua cần mới', () => {
    const shift = playDay(newPlayer(), 85, 0)
    const left = rodCondition(shift.p, GEAR.starter.rod)
    expect(left).toBeGreaterThan(0.25)
    expect(left).toBeLessThan(0.8)
    expect(repairCost(shift.p, GEAR.starter.rod)).toBeLessThan(rodOf(GEAR.starter.rod).priceXu / 2)
  })
})

describe('không sửa: cần mòn hết thì gãy, rơi về cành tre, không bao giờ kẹt', () => {
  const lazy = playDay(newPlayer(), 220, 0)
  it('cần tre gãy sau khoảng 2–4 giờ chơi chăm (80–170 trận), có báo sắp gãy trước đó', () => {
    const n = lazy.log.wornAfter[GEAR.starter.rod]
    expect(n).toHaveLength(1)
    expect(n![0]).toBeGreaterThanOrEqual(80)
    expect(n![0]).toBeLessThanOrEqual(170)
    expect(lazy.log.lowWarnings).toBeGreaterThanOrEqual(1)
  })
  it('sau đó dùng cành tre: gãy sau vài con (trung bình 4–8 trận, con to thì 1–2), được bẻ cành mới miễn phí', () => {
    const twig = lazy.log.wornAfter[FREE] ?? []
    expect(twig.length).toBeGreaterThanOrEqual(2)
    for (const n of twig) {
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(10)
    }
    const avg = twig.reduce((a, b) => a + b, 0) / twig.length
    expect(avg).toBeGreaterThanOrEqual(4)
    expect(avg).toBeLessThanOrEqual(8)
    expect(lazy.p.owned.rods).toEqual([FREE])
    expect(lazy.p.equipped.rod).toBe(FREE)
  })
  it('không lượt nào quăng bằng cần đã gãy hay hết độ bền', () => {
    expect(lazy.log.stuck).toBe(0)
  })
  it('cành tre vẫn câu được cá để kiếm xu mua cần mới', () => {
    const twigOnly: PlayerState = { ...newPlayer(), owned: { ...newPlayer().owned, rods: [FREE] }, equipped: { ...newPlayer().equipped, rod: FREE } }
    const d = playDay(twigOnly, 60, 0, 7)
    expect(d.log.landed).toBeGreaterThan(d.log.fights * 0.5)
    // mua lại cần tre (200 xu) mất chưa tới 1 giờ (≈ 40 lượt) chơi chăm bằng cành tre
    expect(d.log.earned).toBeGreaterThan(rodOf(GEAR.starter.rod).priceXu)
  })
})

describe('sửa cần', () => {
  const worn = (rodId: string, left: number, coins = 1000): PlayerState => {
    const p = newPlayer()
    const rods = p.owned.rods.includes(rodId) ? p.owned.rods : [...p.owned.rods, rodId]
    return { ...p, coins, owned: { ...p.owned, rods }, equipped: { ...p.equipped, rod: rodId }, durability: { [rodId]: left } }
  }
  it('giá tỉ lệ với phần đã mòn và giá cần; sửa từ gần 0 tốn REPAIR_SHARE giá cần mới', () => {
    const half = repairCost(worn('can_carbon_45', 200), 'can_carbon_45')
    const almost = repairCost(worn('can_carbon_45', 1), 'can_carbon_45')
    expect(half).toBe(Math.ceil(800 * REPAIR_SHARE * 0.5))
    expect(almost).toBe(Math.ceil((800 * REPAIR_SHARE * 399) / 400))
    expect(repairCost(worn('can_cung_54', 500), 'can_cung_54')).toBe(Math.ceil(2200 * REPAIR_SHARE * 0.5))
  })
  it('sửa: trừ xu, bền lại như mới', () => {
    const p = worn('can_tre_36', 40)
    const r = repairRod(p, 'can_tre_36')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.coins).toBe(p.coins - repairCost(p, 'can_tre_36'))
    expect(rodCondition(r.state, 'can_tre_36')).toBe(1)
  })
  it('không đủ xu, cần còn nguyên, cành tre, cần không có: không sửa được', () => {
    expect(repairRod(worn('can_tre_36', 40, 5), 'can_tre_36').ok).toBe(false)
    expect(repairRod(newPlayer(), 'can_tre_36').ok).toBe(false)
    expect(repairRod(worn(FREE, 2), FREE).ok).toBe(false)
    expect(repairCost(worn(FREE, 2), FREE)).toBe(0)
    expect(repairRod(newPlayer(), 'can_cung_54').ok).toBe(false)
  })
  it('mòn hết (0) là gãy: bỏ khỏi túi, không sửa được nữa, phải mua cây mới (bền nguyên)', () => {
    const p = { ...worn('can_carbon_45', 0.5), xp: 1000 }
    const r = wearRod(p, 'can_carbon_45', 3)
    expect(r.event).toBe('worn')
    expect(r.state.owned.rods).not.toContain('can_carbon_45')
    expect(r.state.equipped.rod).toBe(GEAR.starter.rod)
    expect(repairRod(r.state, 'can_carbon_45').ok).toBe(false)
    const bought = buyGear(r.state, 'rods', 'can_carbon_45')
    expect(bought.ok).toBe(true)
    if (bought.ok) expect(rodCondition(bought.state, 'can_carbon_45')).toBe(1)
  })
  it('báo "sắp gãy" đúng một lần, lúc vừa tụt dưới ngưỡng', () => {
    const max = rodOf('can_tre_36').durability
    const above = worn('can_tre_36', max * LOW_DURABILITY + 1)
    const r1 = wearRod(above, 'can_tre_36', 2)
    expect(r1.event).toBe('low')
    expect(wearRod(r1.state, 'can_tre_36', 2).event).toBe('ok')
  })
  it('cành tre mòn hết thì bẻ cành mới, vẫn lắp, bền nguyên', () => {
    const r = wearRod(worn(FREE, 1), FREE, 5)
    expect(r.event).toBe('twig')
    expect(r.state.equipped.rod).toBe(FREE)
    expect(rodCondition(r.state, FREE)).toBe(1)
    expect(isFreeRod(FREE)).toBe(true)
  })
})

describe('người mới và bản lưu cũ', () => {
  it('người mới: được tặng cần tre (đang lắp, bền nguyên) và có sẵn cành tre', () => {
    const p = newPlayer()
    expect(p.owned.rods).toEqual([GEAR.starter.rod, FREE])
    expect(p.equipped.rod).toBe(GEAR.starter.rod)
    expect(p.equipped).not.toHaveProperty('freeRod')
    expect(rodCondition(p, GEAR.starter.rod)).toBe(1)
  })
  it('bản lưu cũ (schema 3): mọi cần còn nguyên, thêm cành tre, cần đang lắp giữ nguyên', () => {
    const old = { ...newPlayer(), schema: 3, owned: { ...newPlayer().owned, rods: ['can_tre_36', 'can_cung_54'] }, equipped: { ...newPlayer().equipped, rod: 'can_cung_54' } } as Record<string, unknown>
    delete old.durability
    const p = parsePlayer(old)
    expect(p.owned.rods).toEqual(['can_tre_36', 'can_cung_54', FREE])
    expect(p.equipped.rod).toBe('can_cung_54')
    expect(p.durability).toEqual({})
    expect(rodCondition(p, 'can_cung_54')).toBe(1)
    expect(rodCondition(p, 'can_tre_36')).toBe(1)
  })
  it('độ bền hỏng trong bản lưu thì về "còn nguyên", không làm mất cả bản lưu', () => {
    const p = parsePlayer({ ...newPlayer(), coins: 321, durability: 'x' })
    expect(p.coins).toBe(321)
    expect(p.durability).toEqual({})
  })
})
