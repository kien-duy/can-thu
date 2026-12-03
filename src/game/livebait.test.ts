import { describe, expect, it } from 'vitest'
import { liveBaitOf, locationOf } from '../content'
import { buyLiveBait, chooseHookBait, hasHookBait, HOOK_BOWL, liveOnHook, newPlayer, parsePlayer, type PlayerState, setupFor, STATE_SCHEMA_VERSION, throwChum, useBait } from './player'

const pond = locationOf('ho_dong_xanh')
const giun = liveBaitOf('giun')!
const must = (r: ReturnType<typeof buyLiveBait>): PlayerState => {
  if (!r.ok) throw new Error(r.error)
  return r.state
}
/** player.useBait không phải React hook */
const take = useBait

describe('mồi sống: mua hộp, chọn mồi móc, mỗi lần quăng một con', () => {
  it('người mới móc mồi từ chậu, chưa có mồi sống', () => {
    const p = newPlayer()
    expect(p.hookBait).toBe(HOOK_BOWL)
    expect(p.liveStock).toEqual({})
    expect(liveOnHook(p)).toBeUndefined()
    expect(setupFor(p, pond, 27).live).toBeUndefined()
  })

  it('mua hộp: trừ xu, cộng số lần móc; thiếu xu thì không mua được', () => {
    const p = must(buyLiveBait(newPlayer(), 'giun'))
    expect(p.coins).toBe(newPlayer().coins - giun.priceXu)
    expect(p.liveStock.giun).toBe(giun.hooksPerBox)
    expect(must(buyLiveBait(p, 'giun')).liveStock.giun).toBe(giun.hooksPerBox * 2)
    expect(buyLiveBait({ ...newPlayer(), coins: giun.priceXu - 1 }, 'giun').ok).toBe(false)
    expect(buyLiveBait(newPlayer(), 'khong_co').ok).toBe(false)
  })

  it('chưa có hộp thì không chọn được; có rồi thì chọn, setup móc mồi sống', () => {
    expect(chooseHookBait(newPlayer(), 'giun').ok).toBe(false)
    const p = must(chooseHookBait(must(buyLiveBait(newPlayer(), 'giun')), 'giun'))
    expect(p.hookBait).toBe('giun')
    expect(liveOnHook(p)?.id).toBe('giun')
    const s = setupFor(p, pond, 27)
    expect(s.live?.id).toBe('giun')
    expect(s.bait).toEqual(giun.axes)
    expect(must(chooseHookBait(p, HOOK_BOWL)).hookBait).toBe(HOOK_BOWL)
  })

  it('mỗi lần quăng móc một con mồi sống, chậu không đổi; hết hộp thì quay về chậu', () => {
    let p = must(chooseHookBait(must(buyLiveBait(newPlayer(), 'giun')), 'giun'))
    const bowl = p.bowl
    p = take(p)
    expect(p.liveStock.giun).toBe(giun.hooksPerBox - 1)
    expect(p.bowl).toBe(bowl)
    for (let i = 1; i < giun.hooksPerBox; i++) p = take(p)
    expect(p.liveStock.giun).toBe(0)
    expect(p.hookBait).toBe(HOOK_BOWL)
    expect(liveOnHook(p)).toBeUndefined()
    // lần sau móc từ chậu như thường
    expect(take(p).bowl!.uses).toBe(bowl!.uses - 1)
  })

  it('có mồi trên lưỡi khi còn mồi sống, dù chậu đã hết; xả mồi vẫn lấy từ chậu', () => {
    const p = must(chooseHookBait(must(buyLiveBait({ ...newPlayer(), bowl: null }, 'giun')), 'giun'))
    expect(hasHookBait(p)).toBe(true)
    expect(hasHookBait({ ...p, hookBait: HOOK_BOWL })).toBe(false)
    expect(throwChum(p, pond.id, 1000).ok).toBe(false)
  })

  it('bản lưu 4 (chưa có mồi sống) nâng lên 5: móc từ chậu, kho mồi sống trống, giữ mọi thứ khác', () => {
    const v4 = { ...newPlayer(), schema: 4, coins: 321 } as Record<string, unknown>
    delete v4.liveStock
    delete v4.hookBait
    const p = parsePlayer(v4)
    expect(STATE_SCHEMA_VERSION).toBe(5)
    expect(p.schema).toBe(5)
    expect(p.hookBait).toBe(HOOK_BOWL)
    expect(p.liveStock).toEqual({})
    expect(p.coins).toBe(321)
    // bản lưu hỏng ở hai trường này: về mặc định, không mất bản lưu
    const bad = parsePlayer({ ...newPlayer(), liveStock: 'x', hookBait: 7 })
    expect(bad.hookBait).toBe(HOOK_BOWL)
    expect(bad.liveStock).toEqual({})
    // mồi sống lạ (nội dung đã bỏ) hay hộp đã hết: móc từ chậu
    expect(liveOnHook({ ...newPlayer(), hookBait: 'khong_co', liveStock: { khong_co: 5 } })).toBeUndefined()
    expect(liveOnHook({ ...newPlayer(), hookBait: 'giun', liveStock: { giun: 0 } })).toBeUndefined()
  })
})
