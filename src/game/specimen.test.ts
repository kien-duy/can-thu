import { describe, expect, it } from 'vitest'
import { SPECIES, speciesOf } from '../content'
import { DIAL_SWEEP_DEG, estimateLengthCm, lengthLabelCm, needleDeg, rulerMarks, scaleCapacityG } from './specimen'

describe('chiều dài ước tính', () => {
  it('đảo ngược đúng W = a·L^b', () => {
    const lw = { a: 0.01778, b: 2.95 }
    const w = lw.a * 50 ** lw.b
    expect(estimateLengthCm(lw, w)).toBeCloseTo(50, 9)
  })

  it('tất định, nặng hơn thì dài hơn, cân nặng 0 hoặc lỗi thì 0', () => {
    for (const s of SPECIES) {
      expect(estimateLengthCm(s.lengthWeight, s.typicalG)).toBe(estimateLengthCm(s.lengthWeight, s.typicalG))
      expect(estimateLengthCm(s.lengthWeight, s.weightG[1])).toBeGreaterThan(estimateLengthCm(s.lengthWeight, s.weightG[0]))
    }
    expect(estimateLengthCm({ a: 0.01, b: 3 }, 0)).toBe(0)
    expect(estimateLengthCm({ a: 0.01, b: 3 }, Number.NaN)).toBe(0)
  })

  it('con cỡ thường gặp của mỗi loài dài hợp lý (8–110 cm; huyền thoại khổng lồ tới 200 cm: hải tượng 45 kg dài ~1,7 m)', () => {
    for (const s of SPECIES) {
      const l = estimateLengthCm(s.lengthWeight, s.typicalG)
      expect(l, s.id).toBeGreaterThan(8)
      expect(l, s.id).toBeLessThan(s.rarity === 'legendary' ? 200 : 110)
    }
  })

  it('vài con số đối chiếu: chép 1,4 kg khoảng 46 cm, mương 60 g khoảng 19 cm, trắm đen 25 kg khoảng 1,2 m', () => {
    expect(lengthLabelCm(estimateLengthCm(speciesOf('chep').lengthWeight, 1400))).toBe(46)
    expect(lengthLabelCm(estimateLengthCm(speciesOf('muong').lengthWeight, 60))).toBe(19)
    expect(lengthLabelCm(estimateLengthCm(speciesOf('tram_den').lengthWeight, 25_000))).toBe(122)
  })

  it('làm tròn tới cm, ít nhất 1', () => {
    expect(lengthLabelCm(41.5)).toBe(42)
    expect(lengthLabelCm(41.49)).toBe(41)
    expect(lengthLabelCm(0.2)).toBe(1)
  })
})

describe('vạch thước', () => {
  const base = { x0: 20, x1: 620, width: 640, minGap: 9, labelGap: 60 }

  it('số 0 ở mõm, vạch đúng chiều dài nằm ở đuôi', () => {
    const marks = rulerMarks({ ...base, lengthCm: 30 })
    expect(marks[0]).toMatchObject({ cm: 0, x: 20, kind: 'major', label: true })
    expect(marks.find((m) => m.cm === 30)?.x).toBeCloseTo(620, 9)
  })

  it('vạch nhỏ không sát nhau quá, số không chồng lên nhau, thước không vượt bề rộng', () => {
    for (const lengthCm of [8, 19, 42, 80, 122, 200]) {
      const marks = rulerMarks({ ...base, lengthCm })
      expect(marks.length).toBeGreaterThan(3)
      for (let i = 1; i < marks.length; i++) expect(marks[i]!.x - marks[i - 1]!.x).toBeGreaterThanOrEqual(base.minGap)
      const labels = marks.filter((m) => m.label)
      for (let i = 1; i < labels.length; i++) expect(labels[i]!.x - labels[i - 1]!.x).toBeGreaterThanOrEqual(base.labelGap)
      expect(labels.every((m) => m.kind === 'major')).toBe(true)
      expect(marks.at(-1)!.x).toBeLessThanOrEqual(base.width)
    }
  })

  it('cá dài thì vạch thưa theo bậc 1, 2, 5, 10 cm', () => {
    const step = (lengthCm: number) => {
      const m = rulerMarks({ ...base, lengthCm })
      return m[1]!.cm - m[0]!.cm
    }
    expect(step(19)).toBe(1)
    expect(step(80)).toBe(2)
    expect(step(122)).toBe(2)
    expect(step(200)).toBe(5)
  })

  it('chiều dài lỗi thì không vẽ vạch', () => {
    expect(rulerMarks({ ...base, lengthCm: 0 })).toEqual([])
  })
})

describe('kim cân', () => {
  it('chọn cân nhỏ nhất còn dư 15%', () => {
    expect(scaleCapacityG(60)).toBe(1000)
    expect(scaleCapacityG(860)).toBe(1000)
    expect(scaleCapacityG(900)).toBe(2000)
    expect(scaleCapacityG(25_000)).toBe(30_000)
    // mọi con cá trong game đều nằm trong mức cân
    for (const s of SPECIES) expect(scaleCapacityG(s.weightG[1])).toBeGreaterThan(s.weightG[1])
  })

  it('kim quay từ −135° (0) tới +135° (đầy mức), không vượt hai đầu', () => {
    expect(needleDeg(0, 2000)).toBe(-DIAL_SWEEP_DEG / 2)
    expect(needleDeg(1000, 2000)).toBe(0)
    expect(needleDeg(2000, 2000)).toBe(DIAL_SWEEP_DEG / 2)
    expect(needleDeg(5000, 2000)).toBe(DIAL_SWEEP_DEG / 2)
    expect(needleDeg(-5, 2000)).toBe(-DIAL_SWEEP_DEG / 2)
  })
})
