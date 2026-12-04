import { describe, expect, it } from 'vitest'
import {
  CAIMAN_SWIM,
  DRINK_BACK,
  driftLogs,
  FAR_ANIMALS,
  FAR_LEN_MS,
  FAR_SLOT_MS,
  farPose,
  farVisitAt,
  farVisitInSlot,
  farWeights,
  FOREST_BACK,
  LANE_NEAR,
  LOG_SPAN,
  LOG_SPEED,
  logCount,
  river2d,
  swimmingCaimans,
} from './riverLife'

const CORRIDOR_FAR = -16
const hourOf = (ms: number) => Math.floor(ms / 3_600_000) % 24

describe('gỗ trôi', () => {
  it('tất định, mọi làn xa hơn hành lang dây và phao, gần bờ bên kia không quá', () => {
    const a = driftLogs(123.4, 7, true, 1, -34)
    expect(a).toEqual(driftLogs(123.4, 7, true, 1, -34))
    for (let el = 0; el < 600; el += 13)
      for (const l of driftLogs(el, 7, el % 2 > 1, -1, -34)) {
        expect(l.z).toBeLessThanOrEqual(LANE_NEAR)
        expect(l.z).toBeLessThan(CORRIDOR_FAR)
        expect(l.z).toBeGreaterThanOrEqual(-34)
        expect(l.x).toBeGreaterThanOrEqual(LOG_SPAN[0])
        expect(l.x).toBeLessThan(LOG_SPAN[1])
      }
  })

  it('trôi theo chiều dòng chảy; mưa lũ nhiều gỗ hơn, trôi nhanh hơn', () => {
    expect(logCount(true, false)).toBeGreaterThan(logCount(false, false))
    expect(logCount(true, true)).toBeGreaterThan(logCount(false, true))
    expect(logCount(false, true)).toBeLessThanOrEqual(logCount(false, false))
    expect(LOG_SPEED.flood).toBeGreaterThan(LOG_SPEED.normal * 2)
    // khoảng trôi trong 1 s (không qua chỗ vòng lại): cùng chiều dir, lũ xa hơn
    const step = (flood: boolean, dir: 1 | -1) => {
      const a = driftLogs(10, 4, flood, dir, -34)
      const b = driftLogs(11, 4, flood, dir, -34)
      return a.map((l, i) => b[i]!.x - l.x).filter((d) => Math.abs(d) < 5)
    }
    for (const d of step(false, 1)) expect(d).toBeGreaterThan(0)
    for (const d of step(false, -1)) expect(d).toBeLessThan(0)
    const slow = Math.max(...step(false, 1))
    const fast = Math.min(...step(true, 1))
    expect(fast).toBeGreaterThan(slow)
  })

  it('giảm chuyển động: trôi chậm hẳn, không nhấp nhô', () => {
    const a = driftLogs(10, 4, false, 1, -34, true)
    const b = driftLogs(11, 4, false, 1, -34, true)
    for (const [i, l] of a.entries()) {
      expect(l.bob).toBe(0)
      const d = b[i]!.x - l.x
      if (Math.abs(d) < 5) expect(d).toBeLessThan(LOG_SPEED.normal * 0.5)
    }
  })
})

describe('cá sấu bơi ngoài xa', () => {
  it('bơi qua lại giữa hai đầu, lặn ở đầu làn rồi nổi lên bơi ngược lại; làn ngoài hành lang dây', () => {
    let dived = 0
    const dirs = new Set<number>()
    for (let el = 0; el < 400; el += 0.5)
      for (const c of swimmingCaimans(el, 3, -34)) {
        expect(c.z).toBeLessThan(CORRIDOR_FAR)
        expect(c.z).toBeGreaterThanOrEqual(-34)
        expect(c.x).toBeGreaterThanOrEqual(CAIMAN_SWIM.x0 - 1e-9)
        expect(c.x).toBeLessThanOrEqual(CAIMAN_SWIM.x1 + 1e-9)
        if (c.dive > 0.9) dived++
        dirs.add(Math.sign(c.ry))
        // giữa làn thì nổi
        if (Math.abs(c.x) < 10) expect(c.dive).toBe(0)
      }
    expect(dived).toBeGreaterThan(0)
    expect(dirs).toEqual(new Set([1, -1]))
    expect(swimmingCaimans(77, 3, -34)).toEqual(swimmingCaimans(77, 3, -34))
  })

  it('giảm chuyển động: không lặn', () => {
    for (let el = 0; el < 400; el += 1) for (const c of swimmingCaimans(el, 3, -34, true)) expect(c.dive).toBe(0)
  })
})

describe('thú ra bờ bên kia', () => {
  it('tất định theo giờ; vài phút một lần, mỗi khung nhiều nhất một con, nằm gọn trong khung', () => {
    const day = Date.UTC(2026, 11, 4)
    let visits = 0
    const kinds = new Set<string>()
    for (let slot = 0; slot < 400; slot++) {
      const ms = day + slot * FAR_SLOT_MS
      const v = farVisitInSlot(ms + 1000, hourOf)
      expect(v).toEqual(farVisitInSlot(ms + 1000, hourOf))
      if (!v) continue
      visits++
      kinds.add(v.kind)
      expect(v.at).toBeGreaterThanOrEqual(ms)
      expect(v.at + v.untilMs).toBeLessThanOrEqual(ms + FAR_SLOT_MS + 1)
      expect(v.untilMs).toBeGreaterThanOrEqual(FAR_LEN_MS[0])
      expect(v.untilMs).toBeLessThanOrEqual(FAR_LEN_MS[1])
      expect(Math.abs(v.x)).toBeLessThanOrEqual(5)
      expect(farVisitAt(v.at + v.untilMs / 2, hourOf)?.kind).toBe(v.kind)
      expect(farVisitAt(v.at - 1, hourOf)).toBeNull()
      expect(farVisitAt(v.at + v.untilMs, hourOf)).toBeNull()
    }
    // trung bình chừng 4 / 0,6 ≈ 7 phút một con: không dày đặc, không quá hiếm
    expect(visits / 400).toBeGreaterThan(0.4)
    expect(visits / 400).toBeLessThan(0.8)
    // đủ khỉ, hươu, báo đốm (thay cho sư tử) và cả chuột lang nước, heo vòi
    expect([...kinds].sort()).toEqual([...FAR_ANIMALS].sort())
    expect(FAR_ANIMALS).not.toContain('lion' as never)
  })

  it('khỉ chỉ ra ban ngày; đêm báo đốm, heo vòi hay ra hơn', () => {
    for (const h of [0, 2, 4, 19, 22, 23]) expect(farWeights(h).monkey).toBe(0)
    expect(farWeights(10).monkey).toBeGreaterThan(0)
    expect(farWeights(23).jaguar).toBeGreaterThan(farWeights(12).jaguar)
    const day = Date.UTC(2026, 11, 4)
    for (let slot = 0; slot < 2000; slot++) {
      const v = farVisitInSlot(day + slot * FAR_SLOT_MS, hourOf)
      if (v && (hourOf(v.at) < 5 || hourOf(v.at) >= 19)) expect(v.kind).not.toBe('monkey')
    }
  })

  it('ra khỏi bìa rừng, tới mép nước uống, rồi quay vào rừng; hiện dần, mờ dần', () => {
    for (const kind of FAR_ANIMALS)
      for (const side of [1, -1] as const) {
        const v = { kind, x: 1, side }
        const start = farPose(v, 0)
        const mid = farPose(v, 0.55)
        const end = farPose(v, 1)
        expect(start.back).toBeCloseTo(FOREST_BACK)
        expect(end.back).toBeGreaterThan(FOREST_BACK * 0.9)
        expect(mid.back).toBeCloseTo(DRINK_BACK)
        expect(start.alpha).toBe(0)
        expect(end.alpha).toBe(0)
        expect(mid.alpha).toBe(1)
        expect(mid.action).toBe(kind === 'monkey' ? 'look' : 'drink')
        expect(farPose(v, 0.1).action).toBe('walk')
        expect(farPose(v, 0.9).action).toBe('walk')
        // đi ra thì mặt hướng về phía nước (+z), đi vào thì quay lưng
        expect(Math.cos(farPose(v, 0.1).ry)).toBeGreaterThan(0)
        expect(Math.cos(farPose(v, 0.9).ry)).toBeLessThan(0)
      }
  })

  it('giảm chuyển động: đứng yên ở mép nước, chỉ hiện dần, mờ dần', () => {
    const v = { kind: 'deer' as const, x: 2, side: 1 as const }
    for (let p = 0; p <= 1; p += 0.05) {
      const a = farPose(v, p, true)
      expect(a.x).toBe(2)
      expect(a.back).toBe(DRINK_BACK)
      expect(a.action).not.toBe('walk')
    }
  })
})

describe('mặt cắt 2D', () => {
  it('cùng nhịp với 3D: mưa lũ nhiều gỗ, trôi nhanh; cá sấu lặn ở đầu làn', () => {
    const a = river2d(30, false, false)
    const f = river2d(30, true, false)
    expect(f.logs.length).toBeGreaterThan(a.logs.length)
    expect(river2d(30, true, false)).toEqual(f)
    for (const l of [...a.logs, ...f.logs]) {
      expect(l.size).toBeGreaterThan(0.5)
      expect(l.size).toBeLessThanOrEqual(1)
    }
    for (const c of a.caimans) {
      expect(c.u).toBeGreaterThanOrEqual(0)
      expect(c.u).toBeLessThanOrEqual(1)
    }
  })
})
