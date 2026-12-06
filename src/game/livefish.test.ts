import { describe, expect, it } from 'vitest'
import { locationOf } from '../content'
import { buyLiveBait, catchBaitFor, chooseHookBait, hasHookBait, HOOK_BOWL, liveOnHook, netBaitOnHook, netBaits, type NetFish, netHookId, newPlayer, type Op, type PlayerState, setupFor, useBait } from './player'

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
  it('cá tới 5 kg ở Sông Amazon làm mồi được; cá to hơn, hay ở hồ khác, thì không', () => {
    expect(catchBaitFor('song_amazon', 400)?.id).toBe('ca_moi')
    expect(catchBaitFor('song_amazon', 5000)?.id).toBe('ca_moi')
    expect(catchBaitFor('song_amazon', 5001)).toBeUndefined()
    expect(catchBaitFor('ho_dong_xanh', 400)).toBeUndefined()
  })

})

describe('cá trong rọng làm mồi sống (Sông Amazon)', () => {
  const f = (id: string, speciesId: string, weightG: number): NetFish => ({ id, speciesId, weightG })
  const net = [f('a', 'piranha', 900), f('b', 'piranha', 300), f('c', 'surubim', 1500), f('d', 'piranha', 600), f('e', 'surubim', 250), f('big', 'piranha', 6000)]

  it('mỗi loài một dòng, số con bằng số cá làm mồi được trong rọng; con nhẹ trước; cá trên 5 kg không tính', () => {
    const rows = netBaits(net, 'song_amazon')
    expect(rows.map((r) => r.speciesId)).toEqual(['surubim', 'piranha'])
    expect(rows[0]!.fish.map((x) => x.id)).toEqual(['e', 'c'])
    expect(rows[1]!.fish.map((x) => x.id)).toEqual(['b', 'd', 'a'])
    expect(netBaits(net, 'ho_dong_xanh')).toEqual([])
    expect(netBaits(net, undefined)).toEqual([])
  })

  it('chọn loài trong rọng: móc con nhẹ nhất, như cá mồi sống; không tốn hộp, không tốn xu', () => {
    const p = newPlayer()
    expect(chooseHookBait(p, netHookId('piranha'), 'song_amazon', []).ok).toBe(false)
    expect(chooseHookBait(p, netHookId('piranha'), 'ho_dong_xanh', net).ok).toBe(false)
    const q = must(chooseHookBait(p, netHookId('piranha'), 'song_amazon', net))
    expect(q.hookBait).toBe('net:piranha')
    expect(netBaitOnHook(q, 'song_amazon', net)?.id).toBe('b')
    expect(liveOnHook(q, 'song_amazon', net)?.id).toBe('ca_moi')
    expect(setupFor(q, amazon, 28, 0, undefined, undefined, undefined, net).live?.id).toBe('ca_moi')
    expect(hasHookBait({ ...q, bowl: null }, 'song_amazon', net)).toBe(true)
    const after = take(q, 'song_amazon', net)
    expect(after.liveStock).toEqual(q.liveStock)
    expect(after.coins).toBe(q.coins)
    expect(after.hookBait).toBe('net:piranha')
  })

  it('móc con cuối của loài thì lưỡi quay về chậu; rọng hết loài đó thì không còn mồi cá', () => {
    const q = must(chooseHookBait(newPlayer(), netHookId('surubim'), 'song_amazon', net))
    const one = [f('e', 'surubim', 250)]
    expect(take(q, 'song_amazon', one).hookBait).toBe(HOOK_BOWL)
    expect(liveOnHook(q, 'song_amazon', [])).toBeUndefined()
    expect(hasHookBait({ ...q, bowl: null }, 'song_amazon', [])).toBe(false)
    // sang hồ khác: không móc cá trong rọng
    expect(liveOnHook(q, 'ho_dong_xanh', net)).toBeUndefined()
  })
})
