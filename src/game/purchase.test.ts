import { describe, expect, it } from 'vitest'
import { BAIT, COSMETICS, GEAR, THIEVES } from '../content'
import { equipCosmetic } from './cosmetics'
import { HOOK_BOWL, newPlayer, type PlayerState, useBait, wearRod } from './player'
import { buyWithReceipt, CONFIRM_MIN_XU, needsConfirm, priceOf, type Purchase, type Receipt, shortOf, undoPurchase, UNDO_MS } from './purchase'

const T0 = 1_000_000
const rich = (): PlayerState => ({ ...newPlayer(), coins: 10_000, xp: 1_000_000 })

function bought(p: PlayerState, item: Purchase): { state: PlayerState; receipt: Receipt } {
  const r = buyWithReceipt(p, item, T0)
  if (!r.ok) throw new Error(r.error)
  return r
}
function undone(p: PlayerState, r: Receipt, now = T0 + 1000): PlayerState {
  const u = undoPurchase(p, r, now)
  if (!u.ok) throw new Error(u.error)
  return u.state
}

describe('ngưỡng hỏi lại', () => {
  it('từ CONFIRM_MIN_XU trở lên thì hỏi, dưới thì mua ngay', () => {
    expect(needsConfirm(CONFIRM_MIN_XU)).toBe(true)
    expect(needsConfirm(CONFIRM_MIN_XU - 1)).toBe(false)
  })
  it('đồ đắt (ô, cần, dây, thùng, xô cá mồi) phải hỏi; gói nguyên liệu, hộp mồi sống rẻ thì không', () => {
    expect(needsConfirm(priceOf(newPlayer(), { kind: 'cosmetic', id: 'o_xanh' }))).toBe(true)
    expect(needsConfirm(priceOf(newPlayer(), { kind: 'gear', gear: 'lines', id: 'day_15' }))).toBe(true)
    expect(needsConfirm(priceOf(newPlayer(), { kind: 'box', id: 'thung_nap' }))).toBe(true)
    for (const i of BAIT.ingredients) expect(needsConfirm(priceOf(newPlayer(), { kind: 'ingredient', id: i.id }))).toBe(false)
    // xô cá mồi (Sông Amazon) 205 xu từ 2026-12-06: qua ngưỡng nên hỏi như đồ đắt
    for (const l of BAIT.liveBaits) expect(needsConfirm(priceOf(newPlayer(), { kind: 'live', id: l.id }))).toBe(l.id === 'ca_moi')
  })
  it('shortOf: số xu còn thiếu', () => {
    expect(shortOf({ ...newPlayer(), coins: 30 }, 100)).toBe(70)
    expect(shortOf({ ...newPlayer(), coins: 300 }, 100)).toBe(0)
  })
})

describe('hoàn tác trả lại đúng như cũ', () => {
  const cases: [string, Purchase][] = [
    ['lưỡi', { kind: 'gear', gear: 'hooks', id: 'luoi_1' }],
    ['cần', { kind: 'gear', gear: 'rods', id: GEAR.rods.find((r) => r.priceXu > 0 && r.id !== newPlayer().equipped.rod)!.id }],
    ['dây', { kind: 'gear', gear: 'lines', id: GEAR.lines.find((r) => r.priceXu > 0)!.id }],
    ['nguyên liệu', { kind: 'ingredient', id: BAIT.ingredients[0]!.id }],
    ['mồi sống', { kind: 'live', id: BAIT.liveBaits[0]!.id }],
    ['thùng', { kind: 'box', id: THIEVES.boxes.find((b) => b.priceXu > 0)!.id }],
    ['đồ trang trí', { kind: 'cosmetic', id: COSMETICS.find((c) => c.priceXu !== undefined)!.id }],
    ['đồ trang trí rẻ', { kind: 'cosmetic', id: 'day_do' }],
  ]
  for (const [name, item] of cases) {
    it(`${name}: mua rồi hoàn tác thì về y hệt trước khi mua`, () => {
      const p = rich()
      const { state, receipt } = bought(p, item)
      expect(state.coins).toBe(p.coins - priceOf(p, item))
      expect(receipt.price).toBe(priceOf(p, item))
      expect(undone(state, receipt)).toEqual(p)
    })
  }

  it('đồ trang trí: lắp lại món đang dùng trước đó', () => {
    const [a, b] = COSMETICS.filter((c) => c.slot === 'float' && c.priceXu !== undefined)
    let p = bought(rich(), { kind: 'cosmetic', id: a!.id }).state
    const r = bought(p, { kind: 'cosmetic', id: b!.id })
    expect(r.state.cosmetics.equipped.float).toBe(b!.id)
    p = undone(r.state, r.receipt)
    expect(p.cosmetics.equipped.float).toBe(a!.id)
    expect(p.cosmetics.owned).toEqual([a!.id])
  })

  it('đồ trang trí đã đổi sang món khác sau khi mua: hoàn tác không đụng tới ô đó', () => {
    const [a, b] = COSMETICS.filter((c) => c.slot === 'float' && c.priceXu !== undefined)
    const p0 = bought(rich(), { kind: 'cosmetic', id: a!.id }).state
    const r = bought(p0, { kind: 'cosmetic', id: b!.id })
    const back = equipCosmetic(r.state, 'float', a!.id)
    if (!back.ok) throw new Error(back.error)
    const p = undone(back.state, r.receipt)
    expect(p.cosmetics.equipped.float).toBe(a!.id)
    expect(p.cosmetics.owned).not.toContain(b!.id)
  })

  it('mồi sống đang móc mà hoàn tác hết hộp: quay về móc mồi từ chậu', () => {
    const id = BAIT.liveBaits[0]!.id
    const r = bought(rich(), { kind: 'live', id })
    const p = undone({ ...r.state, hookBait: id }, r.receipt)
    expect(p.hookBait).toBe(HOOK_BOWL)
  })
})

describe('sửa cần', () => {
  const rod = 'can_tre_36'
  const worn = (): PlayerState => wearRod(rich(), rod, 30).state
  it('sửa rồi hoàn tác: về đúng độ bền cũ, trả đủ xu', () => {
    const p = worn()
    const price = priceOf(p, { kind: 'repair', id: rod })
    expect(price).toBeGreaterThan(0)
    const r = bought(p, { kind: 'repair', id: rod })
    expect(r.state.coins).toBe(p.coins - price)
    expect(undone(r.state, r.receipt)).toEqual(p)
  })
  it('sửa xong đã câu tiếp (mòn lại) thì không hoàn tác', () => {
    const r = bought(worn(), { kind: 'repair', id: rod })
    expect(undoPurchase(wearRod(r.state, rod, 1).state, r.receipt, T0 + 1000).ok).toBe(false)
  })
})

describe('không hoàn tác khi không trả lại được đúng như cũ', () => {
  it('quá UNDO_MS', () => {
    const r = bought(rich(), { kind: 'ingredient', id: BAIT.ingredients[0]!.id })
    expect(undoPurchase(r.state, r.receipt, T0 + UNDO_MS + 1).ok).toBe(false)
  })
  it('hoàn tác hai lần cùng một biên nhận: lần hai không trả xu nữa', () => {
    const r = bought(rich(), { kind: 'gear', gear: 'hooks', id: 'luoi_1' })
    const p = undone(r.state, r.receipt)
    expect(undoPurchase(p, r.receipt, T0 + 2000).ok).toBe(false)
  })
  it('cần đã mòn (đã câu)', () => {
    const id = GEAR.rods.find((x) => x.priceXu > 0 && x.id !== newPlayer().equipped.rod)!.id
    const r = bought(rich(), { kind: 'gear', gear: 'rods', id })
    const worn = wearRod(r.state, id, 1).state
    expect(undoPurchase(worn, r.receipt, T0 + 1000).ok).toBe(false)
  })
  it('nguyên liệu đã trộn bớt (kho ít hơn số vừa mua)', () => {
    const id = BAIT.ingredients[0]!.id
    const r = bought({ ...rich(), stock: {} }, { kind: 'ingredient', id })
    const used = { ...r.state, stock: { [id]: (r.state.stock[id] ?? 0) - 1 } }
    expect(undoPurchase(used, r.receipt, T0 + 1000).ok).toBe(false)
  })
  it('mồi sống đã móc bớt', () => {
    const id = BAIT.liveBaits[0]!.id
    const r = bought(rich(), { kind: 'live', id })
    const used = useBait({ ...r.state, hookBait: id })
    expect(undoPurchase(used, r.receipt, T0 + 1000).ok).toBe(false)
  })
})
