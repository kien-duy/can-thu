import { describe, expect, it } from 'vitest'
import { COSMETICS, LOCATIONS, SPECIES } from '../content'
import { type GameConfig, type GameState, initialState, reduce } from '../sim/game'
import { buyCosmetic, DEFAULT_LOOK, equipCosmetic, grantCosmetic, lookOf, SLOTS, tryOnOf } from './cosmetics'
import { buyGear, newPlayer, parsePlayer, type PlayerState, salePrice, sell, setupFor, soundBottom } from './player'

const loc = LOCATIONS[0]!
const forSale = COSMETICS.filter((c) => c.priceXu !== undefined)

/** Người chơi mặc đủ mọi ô (mỗi ô một món), có cả đồ thưởng. */
function dressed(p: PlayerState): PlayerState {
  let q = { ...p, coins: 100_000 }
  for (const slot of SLOTS) {
    const c = COSMETICS.find((x) => x.slot === slot)!
    q = grantCosmetic(q, c.id)
    const r = equipCosmetic(q, slot, c.id)
    if (!r.ok) throw new Error(r.error)
    q = r.state
  }
  return { ...q, coins: p.coins }
}

/** Một lượt câu trọn vẹn qua đúng reducer của game: quăng, chờ, giật ở cửa sổ, kéo kiểu ghì-thả, vớt. */
function playOneCast(p: PlayerState, seed: number): GameState[] {
  const cfg: GameConfig = { location: loc, species: SPECIES, seed, timeScale: 1 }
  const trace: GameState[] = []
  let t = 1_000_000
  let s = initialState(t)
  const step = (e: Parameters<typeof reduce>[2]) => {
    s = reduce(cfg, s, e)
    trace.push(s)
  }
  step({ type: 'charge', t })
  t += 900
  step({ type: 'release', t, hour: 8, setup: setupFor(p, loc, 27, t) })
  const b = s.bite!
  if (b.empty) return trace
  t = b.strikeOpen + 100
  step({ type: 'tick', t })
  step({ type: 'strike', t })
  for (let i = 0; i < 2400 && (s.phase === 'fighting' || s.phase === 'landable'); i++) {
    if (s.phase === 'landable') {
      step({ type: 'net', t })
      break
    }
    const want = (s.fight?.tension ?? 0) < 0.72
    if (want !== s.reeling) step({ type: 'reel', t, on: want })
    if (s.fight && s.fight.fishDir !== 0 && s.fight.rodSide !== -s.fight.fishDir) step({ type: 'steer', t, side: (-s.fight.fishDir) as -1 | 1 })
    t += 50
    step({ type: 'tick', t })
  }
  return trace
}

describe('đồ trang trí chỉ đổi hình thức', () => {
  it('setupFor (đầu vào duy nhất của sim) y hệt khi mặc đủ đồ trang trí', () => {
    const p = soundBottom(newPlayer(), loc)
    expect(setupFor(dressed(p), loc, 27, 5000)).toEqual(setupFor(p, loc, 27, 5000))
  })
  it('cùng seed, cả lượt câu (cá cắn, trận kéo, kết quả) y hệt có và không có đồ trang trí', () => {
    const p = soundBottom(newPlayer(), loc)
    for (const seed of [3, 11, 42, 97, 1234]) {
      const plain = playOneCast(p, seed)
      const fancy = playOneCast(dressed(p), seed)
      expect(fancy).toEqual(plain)
      expect(plain.length).toBeGreaterThan(2)
    }
  })
  it('giá bán cá không đổi', () => {
    const p = newPlayer()
    const fish = [{ speciesId: 'chep', weightG: 1800 }]
    expect(sell(dressed(p), fish).earned).toBe(sell(p, fish).earned)
    expect(salePrice('chep', 1800)).toBe(sell(p, fish).earned)
  })
})

describe('mua, dùng, bỏ đồ trang trí', () => {
  it('mua: trừ xu, vào túi, dùng luôn; hình đổi theo', () => {
    const c = forSale.find((x) => x.slot === 'float')!
    const r = buyCosmetic(newPlayer(), c.id)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.coins).toBe(500 - c.priceXu!)
    expect(r.state.cosmetics.owned).toContain(c.id)
    expect(lookOf(r.state).floatId).toBe(c.id)
    expect(lookOf(r.state).floatColours).toEqual(c.colours)
    // mua lần nữa thì báo đã có
    expect(buyCosmetic(r.state, c.id)).toEqual({ ok: false, error: 'Đã có rồi.' })
  })
  it('thiếu xu thì không mua được; đồ chỉ mở bằng thành tích thì không bán', () => {
    const c = forSale[0]!
    expect(buyCosmetic({ ...newPlayer(), coins: 0 }, c.id).ok).toBe(false)
    const reward = COSMETICS.find((x) => x.priceXu === undefined)!
    expect(buyCosmetic({ ...newPlayer(), coins: 10_000 }, reward.id)).toEqual({ ok: false, error: 'Món này chỉ mở bằng thành tích.' })
  })
  it('bỏ dùng: về hình mặc định nhưng vẫn còn trong túi; dùng lại được', () => {
    const c = forSale.find((x) => x.slot === 'line')!
    const bought = buyCosmetic(newPlayer(), c.id)
    if (!bought.ok) throw new Error(bought.error)
    const off = equipCosmetic(bought.state, 'line', null)
    if (!off.ok) throw new Error(off.error)
    expect(lookOf(off.state).line2d).toBe(DEFAULT_LOOK.line2d)
    expect(off.state.cosmetics.owned).toContain(c.id)
    const on = equipCosmetic(off.state, 'line', c.id)
    expect(on.ok && lookOf(on.state).line2d).toBe(c.colour)
  })
  it('không dùng được món chưa có, hoặc món sai ô', () => {
    const p = newPlayer()
    const f = COSMETICS.find((x) => x.slot === 'float')!
    expect(equipCosmetic(p, 'float', f.id).ok).toBe(false)
    expect(equipCosmetic(grantCosmetic(p, f.id), 'line', f.id).ok).toBe(false)
  })
  it('người chơi mới: hình mặc định giống hệt trước khi có đồ trang trí', () => {
    const l = lookOf(newPlayer())
    expect(l.floatColours).toEqual(['#C2410C', '#F2C94C', '#C2410C', '#1E2A2F'])
    expect(l.seat).toBeNull()
    expect(l.shade).toBeNull()
    expect(l.floatId).toBe('mac_dinh')
  })
  it('giá đồ trang trí khiêm tốn so với đồ nghề (rẻ hơn món nâng cấp đầu tiên)', () => {
    const firstUpgrade = 800 // cần carbon
    for (const c of forSale) expect(c.priceXu!).toBeLessThanOrEqual(300)
    expect(Math.max(...forSale.map((c) => c.priceXu!))).toBeLessThan(firstUpgrade)
  })
  it('mua đồ trang trí không đụng tới đồ nghề đang lắp', () => {
    const p = buyGear({ ...newPlayer(), coins: 2000 }, 'lines', 'day_15')
    if (!p.ok) throw new Error(p.error)
    const r = buyCosmetic(p.state, forSale[0]!.id)
    expect(r.ok && r.state.equipped).toEqual(p.state.equipped)
    expect(r.ok && r.state.owned).toEqual(p.state.owned)
  })
})

describe('thử đồ trang trí (không mua, không lưu)', () => {
  const float = COSMETICS.find((c) => c.slot === 'float' && c.priceXu !== undefined)!
  const shade = COSMETICS.find((c) => c.slot === 'shade')!

  it('lookOf có món thử: hiện món đó dù chưa có, các ô khác giữ nguyên', () => {
    const p = newPlayer()
    const look = lookOf(p, tryOnOf(float.id))
    expect(look.floatId).toBe(float.id)
    expect(look.floatColours).toEqual(float.colours)
    expect({ ...look, floatId: 'mac_dinh', floatColours: DEFAULT_LOOK.floatColours }).toEqual(lookOf(p))
    expect(lookOf(p, tryOnOf(shade.id)).shade?.id).toBe(shade.id)
  })

  it('thử thắng món đang dùng ở cùng ô; bỏ thử thì về đúng món đang dùng', () => {
    const [a, b] = COSMETICS.filter((c) => c.slot === 'float' && c.priceXu !== undefined)
    const r = buyCosmetic({ ...newPlayer(), coins: 10_000 }, a!.id)
    if (!r.ok) throw new Error(r.error)
    expect(lookOf(r.state, tryOnOf(b!.id)).floatId).toBe(b!.id)
    expect(lookOf(r.state, null).floatId).toBe(a!.id)
  })

  it('món thử không bao giờ vào tiến độ: PlayerState không đổi, bản lưu đọc lại là hình mặc định', () => {
    const p = newPlayer()
    const before = JSON.stringify(p)
    lookOf(p, tryOnOf(float.id))
    expect(JSON.stringify(p)).toBe(before)
    const saved = parsePlayer(JSON.parse(JSON.stringify(p)))
    expect(saved.cosmetics).toEqual({ owned: [], equipped: {} })
    expect(lookOf(saved).floatId).toBe('mac_dinh')
  })

  it('id lạ: không thử gì', () => {
    expect(tryOnOf('khong_co')).toBeNull()
    expect(lookOf(newPlayer(), { slot: 'float', id: shade.id }).floatId).toBe('mac_dinh')
  })
})
