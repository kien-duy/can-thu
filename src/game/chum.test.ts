import { describe, expect, it } from 'vitest'
import { BAIT, LOCATIONS } from '../content'
import { CHUM, chumHalfLifeMs } from '../sim/chum'
import { addChum, chumLevelsAt, chumSpotLevel, chumSpotsOf } from './chum'
import { chumLevel, chumLevels, newPlayer, parsePlayer, setupFor, throwChum } from './player'

const pond = LOCATIONS.find((l) => l.id === 'ho_dong_xanh')!

describe('ổ mồi trong bản lưu', () => {
  it('bản lưu cũ { level, at } được đọc là ổ đáy', () => {
    const p = parsePlayer({ ...newPlayer(), chum: { [pond.id]: { level: 0.7, at: 1000 } } })
    expect(chumLevels(p, pond.id, 1000)).toEqual({ bottom: 0.7, column: 0 })
    expect(chumLevels(p, pond.id, 1000 + chumHalfLifeMs('bottom')).bottom).toBeCloseTo(0.35)
    expect(chumLevel(p, pond.id, 1000)).toBeCloseTo(0.7)
  })

  it('xả kiểu này không làm mất kiểu kia; mốc at và level gộp đổi mỗi lần xả (cho hình vẽ nhận ra lần xả mới)', () => {
    let c = addChum(undefined, 'bottom', 0)
    c = addChum(c, 'bottom', 0)
    expect(chumLevelsAt(c, 0).bottom).toBeCloseTo(2 * CHUM.bottom.perThrow)
    const before = chumSpotLevel(c, 60_000)
    c = addChum(c, 'column', 60_000)
    expect(c.at).toBe(60_000)
    expect(c.mode).toBe('column')
    expect(c.level).toBeGreaterThan(before)
    const l = chumLevelsAt(c, 60_000)
    expect(l.column).toBeCloseTo(CHUM.column.perThrow)
    expect(l.bottom).toBeCloseTo(2 * CHUM.bottom.perThrow * 0.5 ** (60_000 / chumHalfLifeMs('bottom')))
    // cột tan nhanh hơn ổ đáy
    const later = chumLevelsAt(c, 60_000 + 10 * 60_000)
    expect(later.column / l.column).toBeLessThan(later.bottom / l.bottom)
  })

  it('mỗi kiểu tốn số lần móc riêng; chậu không đủ thì báo lỗi', () => {
    const p = newPlayer()
    const b = throwChum(p, pond.id, 1000, 'bottom')
    const c = throwChum(p, pond.id, 1000, 'column')
    expect(b.ok && b.state.bowl!.uses).toBe(BAIT.usesPerBowl - CHUM.bottom.uses)
    expect(c.ok && c.state.bowl!.uses).toBe(BAIT.usesPerBowl - CHUM.column.uses)
    expect(c.ok && chumLevels(c.state, pond.id, 1000)).toEqual({ bottom: 0, column: CHUM.column.perThrow })
    expect(throwChum({ ...p, bowl: { ...p.bowl!, uses: 1 } }, pond.id, 1000, 'column').ok).toBe(false)
  })

  it('bản lưu mới đọc lại được và setupFor đưa đủ hai mức cho sim', () => {
    const r = throwChum(newPlayer(), pond.id, 5000, 'column')
    if (!r.ok) throw new Error(r.error)
    const back = parsePlayer(JSON.parse(JSON.stringify(r.state)))
    expect(back.chum[pond.id]).toEqual(r.state.chum[pond.id])
    expect(setupFor(back, pond, 27, 5000).chumLevels).toEqual({ bottom: 0, column: CHUM.column.perThrow })
    expect(setupFor(back, pond, 27).chumLevels).toEqual({ bottom: 0, column: 0 })
  })

  it('ghi chỗ ổ từng kiểu (m), xả thêm thì ổ dịch về chỗ mới; bản lưu cũ không có chỗ', () => {
    expect(chumSpotsOf(parsePlayer({ ...newPlayer(), chum: { [pond.id]: { level: 0.7, at: 1000 } } }).chum[pond.id])).toEqual({})
    let c = addChum(undefined, 'bottom', 0, 6)
    expect(chumSpotsOf(c)).toEqual({ bottom: 6 })
    c = addChum(c, 'bottom', 0, 9) // ổ 0,3 ở 6 m + nắm 0,3 ở 9 m
    expect(chumSpotsOf(c).bottom).toBeCloseTo(7.5)
    c = addChum(c, 'column', 0, 8)
    expect(chumSpotsOf(c)).toEqual({ bottom: chumSpotsOf(c).bottom, column: 8 })
    const r = throwChum(newPlayer(), pond.id, 5000, 'column', 8.5)
    if (!r.ok) throw new Error(r.error)
    const back = parsePlayer(JSON.parse(JSON.stringify(r.state)))
    expect(setupFor(back, pond, 27, 5000).chumSpots).toEqual({ column: 8.5 })
  })
})
