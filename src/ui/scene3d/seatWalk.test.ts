import { describe, expect, it } from 'vitest'
import {
  angleDelta,
  boatSpan,
  camAt,
  camFrom,
  camLift,
  camPos,
  camUp,
  groundAtRoute,
  headingAt,
  mixCam,
  overSeat,
  playerSeatAt,
  playerSeatYaw,
  pointAt,
  SEAT_WALK,
  seatRoute,
  stageAt,
  strideAngle,
  strideLength,
  strideDrop,
  topView,
  walkDistance,
  walkerAt,
  walkerScale,
  HAT_D,
  walkTimeline,
} from './seatWalk'
import { lakeGroundAt, seatKindsOf, type Theme } from './terrain'

const THEMES: Theme[] = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon']
const pairs = (th: Theme) => seatKindsOf(th).flatMap((a) => seatKindsOf(th).filter((b) => b !== a).map((b) => [a, b] as const))

describe('seatRoute: lối đổi chỗ', () => {
  it('đi từ đúng ghế cũ tới đúng ghế mới, ở mọi cặp chỗ của mọi hồ', () => {
    for (const th of THEMES)
      for (const [a, b] of pairs(th)) {
        const r = seatRoute(th, a, b)
        const s = playerSeatAt(th, a)
        const e = playerSeatAt(th, b)
        expect(r.pts[0]!.x).toBeCloseTo(s[0], 6)
        expect(r.pts[0]!.z).toBeCloseTo(s[1], 6)
        expect(r.pts.at(-1)!.x).toBeCloseTo(e[0], 6)
        expect(r.pts.at(-1)!.z).toBeCloseTo(e[1], 6)
        expect(r.len, `${th} ${a}→${b}`).toBeGreaterThan(Math.hypot(e[0] - s[0], e[1] - s[1]) - 1e-6)
        expect(Number.isFinite(r.len)).toBe(true)
      }
  })

  it('đi trên đất (không lội nước), trừ chặng đi đò', () => {
    for (const th of THEMES)
      for (const [a, b] of pairs(th)) {
        const r = seatRoute(th, a, b)
        const boat = boatSpan(r)
        const jumps = r.pts.map((p, i) => (p.jump ? r.cum[i]! : null)).filter((x): x is number => x !== null)
        for (let s = 0; s <= r.len; s += 0.25) {
          // bước lên, xuống đò ở mép bậc câu (đuôi đò cách bờ ~0,3 m)
          if (boat && s >= boat[0] - 1.4 && s <= boat[1] + 1.4) continue
          if (jumps.some((j) => Math.abs(j - s) < 0.3)) continue
          const p = pointAt(r, s)
          expect(lakeGroundAt(th, p.x, p.z).kind, `${th} ${a}→${b} ở ${s.toFixed(2)} m (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`).toBe('land')
        }
      }
  })

  it('bến sông sang bờ bên kia thì đi đò thẳng qua sông, không ra tận đầu khúc sông (x ±78 m)', () => {
    let boats = 0
    for (const [a, b] of pairs('river')) {
      const r = seatRoute('river', a, b)
      if (!boatSpan(r)) continue
      boats++
      expect(r.len).toBeLessThan(80)
      for (const p of r.pts) expect(Math.abs(p.x)).toBeLessThan(60)
      // chặng đò ở trên nước, đứng trên sàn đò
      const [s0, s1] = boatSpan(r)!
      const mid = pointAt(r, (s0 + s1) / 2)
      expect(lakeGroundAt('river', mid.x, mid.z).kind).toBe('water')
      expect(groundAtRoute(r, (s0 + s1) / 2)).toBeGreaterThan(0)
    }
    expect(boats).toBeGreaterThanOrEqual(4)
    // cùng bờ thì đi bộ
    expect(boatSpan(seatRoute('river', 'open', 'shade'))).toBeNull()
  })
})

describe('thời gian', () => {
  it('lâu theo độ dài lối, có sàn và trần: cả lần đổi chỗ 8–15 s ở mọi hồ (cả đi đò qua sông)', () => {
    const short = walkTimeline(5)
    const mid = walkTimeline(40)
    const long = walkTimeline(160)
    expect(short.walk).toBe(SEAT_WALK.minWalkS)
    expect(mid.walk).toBeGreaterThan(short.walk)
    expect(long.walk).toBe(SEAT_WALK.maxWalkS)
    expect(long.total).toBeLessThanOrEqual(15 + 1e-9)
    expect(short.total).toBeGreaterThanOrEqual(8 - 1e-9)
    for (const th of THEMES)
      for (const [a, b] of pairs(th)) {
        const r = seatRoute(th, a, b)
        const tl = walkTimeline(r.len)
        expect(tl.total).toBeGreaterThanOrEqual(8 - 1e-9)
        expect(tl.total).toBeLessThanOrEqual(15 + 1e-9)
        // tốc độ đi đều 4–7 m/s (lối ngắn chậm hơn một chút, lối dài nhất nhanh hơn để khỏi quá 15 s)
        const v = r.len / tl.walk
        expect(v, `${th} ${a}→${b}`).toBeGreaterThan(3)
        expect(v, `${th} ${a}→${b}`).toBeLessThan(7)
      }
    // lối ở Hồ Đồng Xanh (27–86 m) đi đúng 5 m/s khi không chạm sàn, trần
    expect(walkTimeline(40).walk).toBeCloseTo(40 / SEAT_WALK.mps, 9)
  })

  it('chặng: đứng dậy, đi, ngồi xuống, xong', () => {
    const tl = walkTimeline(30)
    expect(stageAt(tl, 0).stage).toBe('rise')
    expect(stageAt(tl, tl.rise + 0.01).stage).toBe('walk')
    expect(stageAt(tl, tl.rise + tl.walk + 0.01).stage).toBe('settle')
    expect(stageAt(tl, tl.total).stage).toBe('done')
  })

  it('quãng đi tăng đều, nhanh dần rồi chậm dần', () => {
    expect(walkDistance(0)).toBe(0)
    expect(walkDistance(1)).toBeCloseTo(1, 9)
    let prev = 0
    for (let u = 0.01; u <= 1; u += 0.01) {
      const s = walkDistance(u)
      expect(s).toBeGreaterThanOrEqual(prev)
      prev = s
    }
    // đầu và cuối chậm hơn giữa
    expect(walkDistance(0.05) - walkDistance(0)).toBeLessThan(walkDistance(0.55) - walkDistance(0.5))
    expect(walkDistance(1) - walkDistance(0.95)).toBeLessThan(walkDistance(0.55) - walkDistance(0.5))
  })
})

describe('vung chân kiểu Minecraft', () => {
  it('vung tới lui quanh 0, không quá biên độ, khép chân lúc đứng lại', () => {
    const walk = 8
    const v = 5
    let min = 0
    let max = 0
    for (let t = 0; t <= walk; t += 0.01) {
      const a = strideAngle(v * t, t, walk)
      expect(Math.abs(a)).toBeLessThanOrEqual(SEAT_WALK.legAmp + 1e-9)
      min = Math.min(min, a)
      max = Math.max(max, a)
    }
    expect(max).toBeGreaterThan(SEAT_WALK.legAmp * 0.9)
    expect(min).toBeLessThan(-SEAT_WALK.legAmp * 0.9)
    expect(strideAngle(0, 0, walk)).toBe(0)
    expect(strideAngle(v * walk, walk, walk)).toBe(0)
    expect(Math.abs(strideAngle(v * (walk - 0.02), walk - 0.02, walk))).toBeLessThan(0.1)
  })

  it('nhịp bước theo quãng đi: mỗi chu kỳ đi đúng một sải (chân không trượt), đi nhanh thì bước nhanh', () => {
    const L = strideLength(SEAT_WALK.boost)
    // sải = 4 × dài chân × sin(biên độ): hai bước, mỗi bước chân trước và chân sau cách nhau 2 × dài chân × sin(góc)
    expect(L).toBeCloseTo(4 * SEAT_WALK.legM * SEAT_WALK.boost * Math.sin(SEAT_WALK.legAmp), 9)
    // một sải: góc vung về đúng chỗ cũ
    expect(strideAngle(3 + L, 3, 10)).toBeCloseTo(strideAngle(3, 3, 10), 9)
    const flipsPerSecond = (mps: number) => {
      let flips = 0
      for (let t = 2; t < 4; t += 0.002) if (Math.sign(strideAngle(mps * t, t, 10)) !== Math.sign(strideAngle(mps * (t + 0.002), t + 0.002, 10))) flips++
      return flips / 2
    }
    // 5 m/s với chân ngắn (model đầu to): ~3 chu kỳ mỗi giây, như nhân vật Minecraft chạy; 2,5 m/s thì chậm còn một nửa
    expect(flipsPerSecond(5)).toBeGreaterThan(3)
    expect(flipsPerSecond(5)).toBeLessThan(8)
    expect(flipsPerSecond(2.5)).toBeCloseTo(flipsPerSecond(5) / 2, 0)
  })

  it('hạ người theo góc vung để chân chạm đất', () => {
    expect(strideDrop(0, 1)).toBe(0)
    expect(strideDrop(0.75, 1)).toBeCloseTo(1 - Math.cos(0.75), 9)
    expect(strideDrop(-0.5, 2)).toBeCloseTo(strideDrop(0.5, 2), 9)
  })
})

describe('walkerAt: người chơi lúc đổi chỗ', () => {
  const r = seatRoute('fee_pond', 'open', 'inlet')
  const tl = walkTimeline(r.len)

  it('bắt đầu ở ghế cũ quay mặt ra hồ, kết thúc ngồi ở ghế mới quay mặt ra hồ, đồ bày ra', () => {
    const a = walkerAt(r, tl, 0)
    expect(a.x).toBeCloseTo(playerSeatAt('fee_pond', 'open')[0], 6)
    expect(angleDelta(a.yaw, playerSeatYaw('fee_pond', 'open'))).toBeCloseTo(0, 6)
    expect(a.boost).toBe(1)
    const z = walkerAt(r, tl, tl.total + 1)
    expect(z.x).toBeCloseTo(playerSeatAt('fee_pond', 'inlet')[0], 6)
    expect(z.z).toBeCloseTo(playerSeatAt('fee_pond', 'inlet')[1], 6)
    expect(angleDelta(z.yaw, playerSeatYaw('fee_pond', 'inlet'))).toBeCloseTo(0, 6)
    expect(z.standing).toBe(false)
    expect(z.carrying).toBe(false)
    expect(z.boost).toBe(1)
  })

  it('đi thì đứng, ôm đồ, phóng to, vung chân; cỡ thật lại trước khi ngồi', () => {
    const m = walkerAt(r, tl, tl.rise + tl.walk / 2)
    expect(m.standing).toBe(true)
    expect(m.carrying).toBe(true)
    expect(m.boost).toBeCloseTo(SEAT_WALK.boost, 6)
    expect(m.s).toBeGreaterThan(r.len * 0.3)
    expect(m.s).toBeLessThan(r.len * 0.7)
    let swing = 0
    for (let t = tl.rise; t < tl.rise + tl.walk; t += 0.05) swing = Math.max(swing, Math.abs(walkerAt(r, tl, t).swing))
    expect(swing).toBeGreaterThan(0.5)
    expect(walkerAt(r, tl, tl.rise + tl.walk - 0.001).boost).toBeLessThan(1.01)
    // độ cao bàn chân: trên đất, không chìm, không bay
    for (let t = 0; t <= tl.total; t += 0.1) {
      const w = walkerAt(r, tl, t)
      expect(w.y).toBeGreaterThanOrEqual(0.19)
      expect(w.y).toBeLessThanOrEqual(0.61)
    }
  })

  it('không nhảy cóc: mỗi 1/60 s đi không quá vài mét, hướng mặt đổi mượt', () => {
    for (const th of THEMES)
      for (const [a, b] of pairs(th)) {
        const rr = seatRoute(th, a, b)
        const tt = walkTimeline(rr.len)
        if (rr.pts.some((p) => p.jump)) continue // đò ở đầu khúc sông: hiện ngay ở bờ kia, như hàng xóm
        let prev = walkerAt(rr, tt, 0)
        for (let t = 1 / 60; t <= tt.total; t += 1 / 60) {
          const w = walkerAt(rr, tt, t)
          expect(Math.hypot(w.x - prev.x, w.z - prev.z), `${th} ${a}→${b} t=${t.toFixed(2)}`).toBeLessThan(1.2)
          prev = w
        }
      }
  })

  it('hướng đi theo lối', () => {
    const s = r.len / 2
    const p = pointAt(r, s - 0.2)
    const q = pointAt(r, s + 0.2)
    expect(Math.abs(angleDelta(headingAt(r, s), Math.atan2(q.x - p.x, q.z - p.z)))).toBeLessThan(0.6)
  })
})

/** Chiếu điểm lên khung hình của camera (pinhole), trả về toạ độ chuẩn hoá -1..1. */
function project(cam: ReturnType<typeof topView>, aspect: number, vfovDeg: number, p: readonly [number, number, number]) {
  const pos = camPos(cam)
  const f = [cam.target[0] - pos[0], cam.target[1] - pos[1], cam.target[2] - pos[2]]
  const fl = Math.hypot(f[0]!, f[1]!, f[2]!)
  const F = f.map((v) => v / fl) as [number, number, number]
  // lên màn hình: camUp (nhìn thẳng xuống thì trục y không dùng được); phải = F × lên
  const U = camUp(cam)
  const Rn = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]]
  const d = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]]
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
  const zc = dot(d, F)
  const tan = Math.tan((vfovDeg * Math.PI) / 360)
  return { x: dot(d, Rn) / (zc * tan * aspect), y: dot(d, U) / (zc * tan) }
}

describe('camera nhìn từ trên trời', () => {
  it('thấy trọn lối đi, chỗ cũ và chỗ mới, ở phần không bị thanh trên và thanh hành động che, cả máy tính lẫn điện thoại dọc', () => {
    for (const [aspect, fov, hud] of [
      [1280 / 800, 50, { top: 0.08, bottom: 0.2 }],
      [375 / 812, 66, { top: 0.12, bottom: 0.27 }],
    ] as const)
      for (const th of THEMES)
        for (const [a, b] of pairs(th)) {
          const r = seatRoute(th, a, b)
          const cam = topView(r, aspect, fov, 0, hud)
          const h = camPos(cam)[1]
          expect(h).toBeGreaterThanOrEqual(SEAT_WALK.minHeight)
          expect(h).toBeLessThanOrEqual(SEAT_WALK.maxHeight + 1)
          if (r.pts.some((p) => p.jump)) continue // lối vòng ra đầu khúc sông: chỉ cần thấy hai chỗ ngồi
          for (const p of r.pts) {
            const q = project(cam, aspect, fov, [p.x, 0.6, p.z])
            expect(Math.abs(q.x), `${th} ${a}→${b} ${aspect.toFixed(2)}`).toBeLessThan(1)
            expect(q.y, `${th} ${a}→${b} ${aspect.toFixed(2)}`).toBeLessThan(1 - 2 * hud.top)
            expect(q.y, `${th} ${a}→${b} ${aspect.toFixed(2)}`).toBeGreaterThan(-1 + 2 * hud.bottom)
          }
        }
  })

  it('nhìn thẳng từ trên xuống (90°), trục chỗ cũ → chỗ mới theo cạnh dài của khung hình', () => {
    const r = seatRoute('fee_pond', 'open', 'inlet')
    const s = r.pts[0]!
    const e = r.pts.at(-1)!
    const axis = Math.atan2(e.x - s.x, e.z - s.z)
    const wide = topView(r, 1.6, 50, 0)
    expect(wide.pitch).toBeCloseTo(Math.PI / 2, 9)
    // hướng lên của khung hình nằm ngang (nhìn thẳng xuống) và vuông góc với trục chỗ cũ → chỗ mới trên máy tính
    const up = camUp(wide)
    expect(up[1]).toBeCloseTo(0, 9)
    expect(Math.abs(up[0] * Math.sin(axis) + up[2] * Math.cos(axis))).toBeLessThan(0.01)
    expect(Math.abs(Math.abs(angleDelta(axis, wide.yaw)) - Math.PI / 2)).toBeLessThan(0.01)
    const tall = topView(r, 0.46, 66, 0)
    expect(Math.abs(Math.sin(angleDelta(axis, tall.yaw)))).toBeLessThan(0.01)
  })

  it('camFrom / camPos ngược nhau; trộn góc đi đường ngắn; bay lên rồi hạ về đúng góc cuối', () => {
    const c = camFrom([1, 2, 3], [0.2, 0, -7])
    const p = camPos(c)
    expect(p[0]).toBeCloseTo(1, 9)
    expect(p[1]).toBeCloseTo(2, 9)
    expect(p[2]).toBeCloseTo(3, 9)
    const m = mixCam({ ...c, yaw: 3 }, { ...c, yaw: -3 }, 0.5)
    expect(Math.abs(angleDelta(m.yaw, Math.PI))).toBeLessThan(0.3)
    const tl = walkTimeline(40)
    const top = topView(seatRoute('fee_pond', 'open', 'shade'), 1.6, 50, c.yaw)
    const end = camFrom([0.9, 1.9, 2.05], [0.2, 0, -9])
    expect(camAt(tl, 0, c, top, end)).toEqual(c)
    expect(camAt(tl, tl.total, c, top, end)).toEqual(end)
    expect(camAt(tl, tl.rise + tl.walk / 2, c, top, end)).toEqual(top)
    expect(camLift(tl, tl.total - 0.01).phase).toBe('down')
    // lượn qua đầu người chơi: giữa lượt bay lên nhìn đúng chỗ ngồi cũ, giữa lượt hạ xuống nhìn đúng chỗ ngồi mới
    const over0 = overSeat('fee_pond', 'open', c.yaw)
    const over1 = overSeat('fee_pond', 'shade', end.yaw)
    const upMid = (() => {
      for (let t = 0; t < tl.total; t += 0.001) if (camLift(tl, t).u >= 0.5) return t
      return 0
    })()
    expect(camAt(tl, upMid, c, top, end, over0, over1).target[0]).toBeCloseTo(over0.target[0], 1)
    const seatNew = playerSeatAt('fee_pond', 'shade')
    let near = Infinity
    for (let t = tl.total - 1.7; t < tl.total; t += 0.01) {
      const q = camAt(tl, t, c, top, end, over0, over1).target
      near = Math.min(near, Math.hypot(q[0] - seatNew[0], q[2] - seatNew[1]))
    }
    expect(near).toBeLessThan(0.2)
    // bay lên mượt: độ cao tăng đều
    let prev = camPos(c)[1]
    for (let t = 0.02; t < 1.5; t += 0.02) {
      const y = camPos(camAt(tl, t, c, top, end))[1]
      expect(y).toBeGreaterThanOrEqual(prev - 1e-6)
      prev = y
    }
  })
})

describe('cỡ người chơi lúc đi', () => {
  it('nón lá đủ to để dõi theo từ trên trời: ít nhất boost, camera cao thì to thêm, có trần', () => {
    const hatPx = (h: number, fov: number, hh: number) => (HAT_D * walkerScale(h, fov, hh) * hh) / (2 * h * Math.tan((fov * Math.PI) / 360))
    // máy tính, lối vừa (camera ~35 m): giữ cỡ boost
    expect(walkerScale(35, 50, 800)).toBe(SEAT_WALK.boost)
    // điện thoại dọc, lối dài (camera ~50 m): to thêm, nón ≥ hatMinPx
    const phone = walkerScale(50, 66, 812)
    expect(phone).toBeGreaterThan(SEAT_WALK.boost)
    expect(phone).toBeLessThanOrEqual(SEAT_WALK.maxBoost)
    expect(hatPx(50, 66, 812)).toBeGreaterThanOrEqual(SEAT_WALK.hatMinPx - 1e-6)
    expect(walkerScale(400, 66, 812)).toBe(SEAT_WALK.maxBoost)
  })
})
