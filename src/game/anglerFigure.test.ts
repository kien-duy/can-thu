import { describe, expect, it } from 'vitest'
import { anglerFigure, FIGURE, hatApex, joint } from './anglerFigure'
import { anglerPose } from './crossSection'
import type { Phase, Result } from '../sim/game'

/** Người câu 2D: tay luôn nắm cần, khuỷu tay và đầu gối gập đúng chiều, không cao hơn hình người cũ. */
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
const k = 1.3
const hip = { x: 200, y: 300 }

const poses: [string, Phase, boolean, number, Result | undefined, number][] = [
  ['sẵn sàng', 'ready', false, 0, undefined, 0],
  ['dựng cần quăng', 'charging', false, 0, undefined, 0],
  ['chờ phao', 'waiting', false, 0, undefined, 0],
  ['kéo, tay mềm', 'fighting', false, 0.5, undefined, 0],
  ['ghì, dây căng', 'fighting', true, 1, undefined, 0],
  ['ghì nhẹ', 'fighting', true, 0, undefined, 0],
  ['đứt dây, hẫng ra sau', 'result', false, 0, { kind: 'broke', speciesId: 'a', weightG: 1 }, 0],
  ['gãy cần', 'result', false, 0, { kind: 'rod_broke', speciesId: 'a', weightG: 1 }, 0],
  ['giật sớm', 'result', false, 0, { kind: 'too_early', speciesId: 'a' }, 0],
]

describe('người câu 2D', () => {
  it('khớp giữa: đúng độ dài hai đốt, gập lên hoặc xuống theo yêu cầu, không với tới thì duỗi thẳng', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 20, y: 5 }
    for (const up of [true, false]) {
      const j = joint(a, b, 13, 12, up)
      expect(dist(a, j)).toBeCloseTo(13, 5)
      expect(dist(j, b)).toBeCloseTo(12, 5)
      // phía nào của đường a→b: tích có hướng
      const side = (b.x - a.x) * (j.y - a.y) - (b.y - a.y) * (j.x - a.x)
      expect(up ? side < 0 : side > 0).toBe(true)
    }
    // ngược chiều (b ở bên trái a) vẫn đúng phía
    expect(joint(b, a, 13, 12, true).y).toBeLessThan(Math.min(a.y, b.y))
    const far = joint(a, { x: 100, y: 0 }, 13, 12, false)
    expect(far.x).toBeCloseTo(13, 2)
    expect(far.y).toBeCloseTo(0, 1)
  })

  for (const [name, phase, reeling, tension, result, since] of poses) {
    it(`${name}: hai tay trên cần, khuỷu tay gập buông xuống, đúng độ dài tay`, () => {
      const p = anglerPose(phase, reeling, tension, result, since)
      const f = anglerFigure(hip, p.lean, p.rodAngle, p.straining, k)
      const reach = (FIGURE.upperArm + FIGURE.forearm) * k
      // với tới được, còn gập khuỷu tay (không duỗi thẳng như que)
      expect(dist(f.shoulder, f.grip)).toBeLessThan(reach * 0.97)
      expect(dist(f.shoulder, f.front)).toBeLessThan(reach * 0.97)
      for (const [elbow, hand] of [
        [f.elbowRear, f.grip],
        [f.elbowFront, f.front],
      ] as const) {
        expect(dist(f.shoulder, elbow)).toBeCloseTo(FIGURE.upperArm * k, 4)
        expect(dist(elbow, hand)).toBeCloseTo(FIGURE.forearm * k, 4)
        // khuỷu tay ở dưới đường vai → bàn tay
        const side = (hand.x - f.shoulder.x) * (elbow.y - f.shoulder.y) - (hand.y - f.shoulder.y) * (elbow.x - f.shoulder.x)
        expect(side).toBeGreaterThan(0)
      }
      // tay trước nằm trên trục cần (cần đi từ tay sau theo góc rodAngle)
      const a = (p.rodAngle * Math.PI) / 180
      const cross = Math.cos(a) * (f.front.y - f.grip.y) + Math.sin(a) * (f.front.x - f.grip.x)
      expect(Math.abs(cross)).toBeLessThan(1e-6)
      // tay ở trước người (phía hồ), không lùi ra sau lưng
      expect(f.grip.x).toBeGreaterThan(f.shoulder.x)
      // đầu ở trên vai, nón lá không cao hơn hình người cũ (đỉnh nón cũ ~77 đơn vị trên hông)
      expect(f.head.y).toBeLessThan(f.shoulder.y)
      expect(hatApex(f, k).y).toBeGreaterThan(hip.y - 80 * k)
    })
  }

  it('ngồi ghế thấp: đùi gần nằm ngang, cẳng chân thả xuống, bàn chân chạm đất; chân không theo lưng', () => {
    const still = anglerFigure(hip, 0, 28, false, k)
    const back = anglerFigure(hip, 30, 70, true, k)
    for (const leg of [still.near, still.far]) {
      expect(Math.abs(leg.knee.y - leg.hip.y)).toBeLessThan(3 * k)
      expect(leg.knee.x - leg.hip.x).toBeGreaterThan(15 * k)
      expect(leg.ankle.y).toBeGreaterThan(leg.knee.y + 18 * k)
      expect(Math.abs(leg.ankle.x - leg.knee.x)).toBeLessThan(6 * k)
      expect(still.groundY - leg.ankle.y).toBeCloseTo(3 * k, 5)
    }
    expect(back.near).toEqual(still.near)
    // ngồi yên: lưng cúi về phía phao; ghì: ngả ra sau, tay đưa ra xa hơn
    expect(still.torsoDeg).toBeGreaterThan(0)
    expect(back.torsoDeg).toBeLessThan(0)
    expect(back.neck.x).toBeLessThan(still.neck.x)
  })

  it('cầm cành tre một tay: tay bên này nắm ở chỗ cần bắt đầu, tay bên kia đặt trên đùi gần gối; đúng độ dài tay', () => {
    for (const [name, phase, reeling, tension, result, since] of poses) {
      const p = anglerPose(phase, reeling, tension, result, since)
      const two = anglerFigure(hip, p.lean, p.rodAngle, p.straining, k)
      const f = anglerFigure(hip, p.lean, p.rodAngle, p.straining, k, true)
      expect(f.front, name).toEqual(f.grip)
      expect(f.grip, name).toEqual(two.grip)
      expect(two.rear, name).toEqual(two.grip)
      // tay kia: buông xuống trước bụng, về phía gối bên kia (ngồi yên thì đặt hẳn trên đùi, giữa hông và gối)
      expect(f.rear.x).toBeGreaterThan(f.far.hip.x)
      expect(f.rear.x).toBeLessThan(f.far.knee.x + 1e-6)
      expect(f.rear.y).toBeGreaterThan(f.shoulder.y + 8 * k)
      if (!p.straining) expect(f.rear.y).toBeGreaterThan(f.far.knee.y - 8 * k)
      for (const [elbow, hand] of [
        [f.elbowRear, f.rear],
        [f.elbowFront, f.front],
      ] as const) {
        expect(Math.hypot(f.shoulder.x - elbow.x, f.shoulder.y - elbow.y)).toBeCloseTo(FIGURE.upperArm * k, 4)
        expect(Math.hypot(elbow.x - hand.x, elbow.y - hand.y), name).toBeCloseTo(FIGURE.forearm * k, 4)
      }
    }
  })

  it('dựng cần quăng thì hai tay nâng lên, đưa cần qua vai', () => {
    const ready = anglerPose('ready', false, 0, undefined, 0)
    const charging = anglerPose('charging', false, 0, undefined, 0)
    const r = anglerFigure(hip, ready.lean, ready.rodAngle, false, k)
    const c = anglerFigure(hip, charging.lean, charging.rodAngle, false, k)
    expect(c.grip.y).toBeLessThan(r.grip.y - 5 * k)
  })
})
