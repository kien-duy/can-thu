/** Sông Amazon ở tầng game: chữ, nút, cửa sổ nổi, tiền buộc lại thẻo, thành tích, giá vé (chủ dự án chốt 2026-12-04). */
import { afterEach, describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, locationOf, SPECIES } from '../content'
import { setLang } from '../i18n'
import { newCaiman } from '../sim/caiman'
import { initFight } from '../sim/fight'
import { type GameState, initialState, type Result } from '../sim/game'
import { evaluate, noteCaimanCut } from './achievements'
import { actionFor, announceFor } from './hints'
import { weatherNow } from './labels'
import { pipStatus, pipTone } from './pip'
import { buyTicket, newPlayer, snapCost } from './player'
import { countResult, emptyStats } from './shiftStats'

afterEach(() => setLang('vi'))

const amazon = locationOf('song_amazon')
const pond = locationOf('ho_dong_xanh')
const ctx = { hasBait: true, sounded: true }

/** Đang chờ, cá đang ở cửa sổ giật (t = 14,5 s). */
const waiting: GameState = {
  ...initialState(0),
  phase: 'waiting',
  cast: { at: 0, settledAt: 2000, distanceM: 10, power: 0.5, strength: 1 },
  bite: { castAt: 0, nibbleStart: 10_000, strikeOpen: 14_000, strikeClose: 15_000, speciesId: 'hoang_de', weightG: 3000, dissolveAt: 60_000 } as GameState['bite'],
}

describe('không có "Giờ!" ở hồ báo kiểu wild', () => {
  it('nút chính, lời gợi ý và cửa sổ nổi: cửa sổ giật trông như cá đang vờn', () => {
    const normal = actionFor(waiting, 14_500, ctx)
    expect(normal.urgent).toBe(true)
    const wild = actionFor(waiting, 14_500, { ...ctx, wild: true })
    expect(wild.urgent).toBeFalsy()
    expect(wild.hint).toBe(actionFor(waiting, 11_000, { ...ctx, wild: true }).hint)
    expect(wild.label).not.toMatch(/Giờ|GIẬT/)
    expect(pipStatus({ shiftOn: true, shiftOver: false, phase: 'waiting', wait: 'window', hasBait: true })).toBe('strike')
    expect(pipStatus({ shiftOn: true, shiftOver: false, phase: 'waiting', wait: 'window', hasBait: true, wild: true })).toBe('nibbling')
  })
})

describe('mắc phải cá sấu: chữ và nút', () => {
  const caiman: GameState = { ...initialState(0), phase: 'fighting', fight: initFight(SPECIES.find((s) => s.id === 'hoang_de')!, 3000, 10, 1, 7, 2.55, 2.8, undefined, 0, 0, { caiman: newCaiman(amazon.caiman!) }) }

  it('nút chính thành "Cắt dây", có chữ báo; cửa sổ nổi báo đỏ', () => {
    const a = actionFor(caiman, 100, ctx)
    expect(a.cut).toBe(true)
    expect(a.label).toBe('Cắt dây')
    expect(a.short).toBe('Mắc phải cá sấu! Cắt dây đi')
    expect(announceFor(caiman, 100, ctx, '')).toMatch(/cá sấu/)
    const st = pipStatus({ shiftOn: true, shiftOver: false, phase: 'fighting', wait: undefined, hasBait: true, caiman: true })
    expect(st).toBe('caiman')
    expect(pipTone(st)).toBe('alert')
    setLang('en')
    expect(actionFor(caiman, 100, ctx).label).toBe('Cut line')
  })

  it('kết quả: "Cắt dây thoát nạn cá sấu"; ghì gãy cần thì có lời riêng', () => {
    const done = (r: Result): GameState => ({ ...initialState(0), phase: 'result', result: r })
    expect(actionFor(done({ kind: 'caiman_cut', cutWear: 60 }), 0, ctx).hint).toMatch(/^Cắt dây thoát nạn cá sấu/)
    expect(actionFor(done({ kind: 'rod_broke', speciesId: 'hoang_de', weightG: 3000, caiman: true }), 0, ctx).hint).toMatch(/cá sấu/)
    expect(actionFor(done({ kind: 'broke', speciesId: 'hoang_de', weightG: 3000, caiman: true }), 0, ctx).hint).toMatch(/cá sấu/)
  })

  it('không phải con cá: không tính lượt cắn; thành tích "Thoát nạn cá sấu" lần đầu cắt dây', () => {
    expect(countResult(emptyStats(), { kind: 'caiman_cut', cutWear: 60 })).toEqual(emptyStats())
    const ach = ACHIEVEMENTS.find((a) => a.metric === 'caiman')!
    expect(ach.nameVi).toBe('Thoát nạn cá sấu')
    const ids = (p: ReturnType<typeof newPlayer>) => evaluate(p, { handbook: [], sightings: [] }).unlocked.map((u) => u.achievement.id)
    expect(ids(newPlayer())).not.toContain(ach.id)
    expect(ids(noteCaimanCut(newPlayer()))).toContain(ach.id)
  })
})

describe('tiền buộc lại thẻo, lưỡi (snapCostXu)', () => {
  const p = { ...newPlayer(), coins: 1000 }
  const cost = amazon.snapCostXu!

  it('mất thẻo thì trả: đứt thẻo, gãy cần, cá to cắt thẻo, cắt dây thoát cá sấu', () => {
    for (const r of [
      { kind: 'broke', speciesId: 'hoang_de', weightG: 3000 },
      { kind: 'rod_broke', speciesId: 'hoang_de', weightG: 3000 },
      { kind: 'robbed', speciesId: 'piranha', by: 'hai_tuong', cut: true, weightG: 500 },
      { kind: 'caiman_cut', cutWear: 60 },
    ] as Result[]) {
      const x = snapCost(p, amazon, r)
      expect(x.paid, r.kind).toBe(cost)
      expect(x.state.coins).toBe(1000 - cost)
    }
  })

  it('còn thẻo, hoặc hồ không có snapCostXu: không tốn; thiếu xu thì trả hết số đang có', () => {
    expect(snapCost(p, amazon, { kind: 'robbed', speciesId: 'piranha', by: 'hai_tuong', cut: false, weightG: 500 }).paid).toBe(0)
    expect(snapCost(p, amazon, { kind: 'escaped', speciesId: 'hoang_de' }).paid).toBe(0)
    expect(snapCost(p, pond, { kind: 'broke', speciesId: 'diec', weightG: 300 }).paid).toBe(0)
    const poor = snapCost({ ...p, coins: 7 }, amazon, { kind: 'broke', speciesId: 'hoang_de', weightG: 3000 })
    expect(poor.paid).toBe(7)
    expect(poor.state.coins).toBe(0)
  })
})

describe('vé miễn phí, ngày lũ', () => {
  it('mua vé Sông Amazon không trừ xu (cả khi không có xu nào)', () => {
    const broke = { ...newPlayer(), coins: 0 }
    for (const t of amazon.tickets) {
      const r = buyTicket(broke, amazon, t.hours)
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.state.coins).toBe(0)
    }
  })

  it('thẻ trạng thái, tin thời tiết: ngày lũ ghi "Mưa lũ"', () => {
    expect(weatherNow({ kind: 'rain', tempC: 28, flood: true }, 10).sky).toBe('Mưa lũ')
    expect(weatherNow({ kind: 'rain', tempC: 28 }, 10).sky).not.toBe('Mưa lũ')
    setLang('en')
    expect(weatherNow({ kind: 'rain', tempC: 28, flood: true }, 10).sky).toBe('Flood rain')
  })
})
