import { describe, expect, it } from 'vitest'
import { locationOf } from '../content'
import { buyLiveBait, catchBaitFor, catchToBait, chooseHookBait, hasHookBait, HOOK_BOWL, liveOnHook, newPlayer, type Op, type PlayerState, setupFor, useBait } from './player'

const amazon = locationOf('song_amazon')
const pond = locationOf('ho_dong_xanh')
const must = (r: Op): PlayerState => {
  if (!r.ok) throw new Error(r.error)
  return r.state
}
/** player.useBait không phải React hook */
const take = useBait

describe('mồi cá sống chỉ ở Sông Amazon', () => {
  const rich = { ...newPlayer(), coins: 10_000 }
  const stocked = must(buyLiveBait(rich, 'ca_moi'))

  it('mua ở Cửa hàng như mồi sống khác', () => {
    expect(stocked.liveStock.ca_moi).toBeGreaterThan(0)
  })

  it('chọn được ở Sông Amazon, không chọn được ở hồ khác (hay khi không biết hồ)', () => {
    expect(chooseHookBait(stocked, 'ca_moi', 'song_amazon').ok).toBe(true)
    expect(chooseHookBait(stocked, 'ca_moi', 'ho_dong_xanh').ok).toBe(false)
    expect(chooseHookBait(stocked, 'ca_moi').ok).toBe(false)
    // mồi sống khác vẫn chọn được ở mọi hồ như trước
    expect(chooseHookBait(must(buyLiveBait(rich, 'giun')), 'giun').ok).toBe(true)
  })

  it('đã chọn rồi sang hồ khác: lưỡi quay về chậu, không tốn cá mồi; về sông thì móc lại', () => {
    const p = { ...must(chooseHookBait(stocked, 'ca_moi', 'song_amazon')), bowl: { label: 'x', axes: { fishy: 0.5, sweet: 0.5, sour: 0.5, loose: 0.5 }, uses: 3 } } as PlayerState
    expect(liveOnHook(p, 'song_amazon')?.id).toBe('ca_moi')
    expect(liveOnHook(p, 'ho_dong_xanh')).toBeUndefined()
    expect(setupFor(p, pond, 27).live).toBeUndefined()
    expect(setupFor(p, amazon, 28).live?.id).toBe('ca_moi')
    const after = take(p, 'ho_dong_xanh')
    expect(after.liveStock.ca_moi).toBe(p.liveStock.ca_moi)
    expect(after.bowl!.uses).toBe(2)
    expect(after.hookBait).toBe('ca_moi')
    expect(take(p, 'song_amazon').liveStock.ca_moi).toBe(p.liveStock.ca_moi! - 1)
    expect(hasHookBait({ ...p, bowl: null }, 'ho_dong_xanh')).toBe(false)
    expect(hasHookBait({ ...p, bowl: null }, 'song_amazon')).toBe(true)
  })
})

describe('dùng cá vừa câu làm mồi', () => {
  it('cá tới 2 kg ở Sông Amazon làm mồi được; cá to hơn, hay ở hồ khác, thì không', () => {
    expect(catchBaitFor('song_amazon', 400)?.id).toBe('ca_moi')
    expect(catchBaitFor('song_amazon', 2000)?.id).toBe('ca_moi')
    expect(catchBaitFor('song_amazon', 2001)).toBeUndefined()
    expect(catchBaitFor('ho_dong_xanh', 400)).toBeUndefined()
  })

  it('cộng một lần móc và chọn luôn cá mồi; không tốn xu', () => {
    const p = newPlayer()
    const q = must(catchToBait(p, 'song_amazon', 600))
    expect(q.liveStock.ca_moi).toBe(1)
    expect(q.hookBait).toBe('ca_moi')
    expect(q.coins).toBe(p.coins)
    expect(must(catchToBait(q, 'song_amazon', 900)).liveStock.ca_moi).toBe(2)
    expect(catchToBait(p, 'song_amazon', 5000).ok).toBe(false)
    expect(catchToBait(p, 'ho_dong_xanh', 600).ok).toBe(false)
    expect(must(chooseHookBait(q, HOOK_BOWL)).hookBait).toBe(HOOK_BOWL)
  })
})
