import { describe, expect, it } from 'vitest'
import { bottomAt, sceneLayout, type SceneLayout } from './crossSection'
import { type Anchors2D, ENTER_END, FAR_SLOTS, farBankX, fireflies2d, LEAVE_START, lilyPad2d, skyBand, stageOf, visitor2d, type Visual } from './crossSectionVisitors'
import { WHERE_OF } from './visitorWhere'

const VISUALS: Visual[] = ['butterfly', 'dragonfly', 'firefly', 'bird', 'kingfisher', 'duck', 'buffalo', 'deer', 'monkey', 'frog']
const SIZES = [
  [375, 812],
  [1280, 800],
  [768, 1024],
  [812, 375],
] as const

/** Ngọn cần, phao như mặt cắt đang vẽ lúc chờ cá (phao nằm giữa tầm quăng). */
function anchors(l: SceneLayout, floating = true): Anchors2D {
  const floatX = Math.round((l.castNearX + l.castFarX) / 2)
  return { tip: { x: floatX + 4 * l.k, y: l.waterY - 150 * l.k }, floatX, floatTopY: l.waterY - 9 * l.k, floating, surfaceAt: (x) => l.waterY + Math.sin(x / 40) * l.k }
}
/** Khung phao cận cảnh sát mép phải (px). */
const panelLeft = (l: SceneLayout) => l.w - (l.w < l.h ? 85 : 145)

const STAY = Array.from({ length: 11 }, (_, i) => 0.3 + i * 0.045)
const CLOCK = [0, 450, 1234, 2900, 5100, 8800, 13_370]

describe('sinh vật ghé qua trong mặt cắt 2D', () => {
  it('giai đoạn: vào 25% đầu, ở lại tới 80%, ra 20% cuối', () => {
    expect(stageOf(0)).toBe('enter')
    expect(stageOf(ENTER_END + 0.01)).toBe('stay')
    expect(stageOf(LEAVE_START - 0.01)).toBe('stay')
    expect(stageOf(0.95)).toBe('leave')
  })

  for (const [w, h] of SIZES)
    for (const visual of VISUALS)
      it(`${visual} ${w}×${h}: lúc ở lại nằm trong cảnh, không sau khung phao, không dưới đáy`, () => {
        const l = sceneLayout(w, h)
        const a = anchors(l)
        const band = skyBand(l)
        for (const calm of [false, true])
          for (const p of STAY)
            for (const t of CLOCK) {
              const v = visitor2d(visual, l, p, t, a, calm)
              const at = `p=${p.toFixed(2)} t=${t} calm=${calm} → (${v.x.toFixed(1)}, ${v.y.toFixed(1)})`
              expect(v.stage, at).toBe('stay')
              expect(v.x, at).toBeGreaterThan(0)
              expect(v.x, at).toBeLessThan(panelLeft(l))
              expect(v.y, at).toBeGreaterThanOrEqual(band.top - 1)
              if (visual === 'bird') expect(v.y, at).toBeLessThanOrEqual(bottomAt(l, v.x) + 0.5)
              else if (visual === 'kingfisher') expect(v.y, at).toBeLessThan(l.waterY + 16 * l.k)
              else expect(v.y, at).toBeLessThanOrEqual(l.waterY + 6 * l.k)
              expect(v.alpha, at).toBeGreaterThan(0.9)
            }
      })

  it('đi vào từ ngoài, đi ra ngoài; giảm chuyển động thì hiện dần tại chỗ, không bay vào', () => {
    const l = sceneLayout(375, 812)
    const a = anchors(l)
    for (const visual of ['butterfly', 'dragonfly', 'bird', 'kingfisher', 'duck', 'frog'] as const) {
      const stay = visitor2d(visual, l, 0.5, 0, a)
      for (const p of [0, 1]) {
        const e = visitor2d(visual, l, p, 0, a)
        expect(Math.hypot(e.x - stay.x, e.y - stay.y), `${visual} p=${p}`).toBeGreaterThan(30 * l.k)
      }
      const calmIn = visitor2d(visual, l, 0.02, 0, a, true)
      const calmStay = visitor2d(visual, l, 0.5, 0, a, true)
      expect(Math.hypot(calmIn.x - calmStay.x, calmIn.y - calmStay.y), `${visual} calm`).toBeLessThan(25 * l.k)
      expect(calmIn.alpha, `${visual} calm`).toBeLessThan(0.5)
    }
  })

  it('tất định: cùng đầu vào, cùng tư thế', () => {
    const l = sceneLayout(1280, 800)
    for (const visual of VISUALS) expect(visitor2d(visual, l, 0.41, 777, anchors(l))).toEqual(visitor2d(visual, l, 0.41, 777, anchors(l)))
  })

  it('chuồn chuồn đậu lên đầu phao giữa lượt; chưa quăng thì đảo trên mặt nước', () => {
    const l = sceneLayout(375, 812)
    const a = anchors(l)
    const v = visitor2d('dragonfly', l, 0.5, 0, a)
    expect(v.x).toBe(a.floatX)
    expect(v.y).toBeCloseTo(a.floatTopY - 2 * l.k)
    expect(v.flap).toBe(0)
    const free = visitor2d('dragonfly', l, 0.5, 0, anchors(l, false))
    expect(free.y).toBeLessThan(l.waterY)
  })

  it('bói cá lao xuống dưới mặt nước rồi vọt lên, có tia nước lúc chạm nước', () => {
    const l = sceneLayout(1280, 800)
    const ys = Array.from({ length: 35 }, (_, i) => visitor2d('kingfisher', l, 0.45 + i * 0.005, 0, anchors(l)))
    expect(Math.min(...ys.map((v) => v.y))).toBeLessThan(l.waterY)
    expect(Math.max(...ys.map((v) => v.splash))).toBeGreaterThan(0.8)
    expect(ys.some((v) => v.tilt > 45)).toBe(true)
  })

  it('cò lội chỗ nước nông: chân chạm đáy, ngập chừng 10–20 đơn vị, cánh xếp, có lúc cúi mổ', () => {
    for (const [w, h] of SIZES) {
      const l = sceneLayout(w, h)
      const v = visitor2d('bird', l, 0.5, 0, anchors(l))
      expect(v.y).toBeCloseTo(bottomAt(l, v.x))
      const depth = (v.y - l.waterY) / l.k
      expect(depth).toBeGreaterThan(10)
      expect(depth).toBeLessThan(20)
      expect(v.flap).toBe(0)
      expect(Math.max(...CLOCK.concat([1350, 1400, 1450]).map((t) => visitor2d('bird', l, 0.5, t, anchors(l)).dip))).toBeGreaterThan(0.5)
    }
  })

  it('ếch ngồi trên lá sen trên mặt nước, nhảy từ bờ ra và nhảy về bờ', () => {
    const l = sceneLayout(375, 812)
    const a = anchors(l)
    const pad = lilyPad2d(l)
    const sit = visitor2d('frog', l, 0.4, 0, a)
    expect(sit.x).toBe(pad.x)
    expect(Math.abs(sit.y - a.surfaceAt(pad.x))).toBeLessThan(3 * l.k)
    expect(pad.x).toBeGreaterThan(l.bankX)
    expect(pad.x + pad.rx).toBeLessThan(l.castNearX) // không chắn chỗ phao rơi
    expect(visitor2d('frog', l, 0, 0, a).x).toBeLessThan(l.bankX)
    expect(visitor2d('frog', l, 1, 0, a).x).toBeLessThan(l.bankX)
  })

  it('vịt nổi trên mặt nước, giữa mép bờ và chỗ phao rơi gần nhất', () => {
    const l = sceneLayout(375, 812)
    const a = anchors(l)
    const v = visitor2d('duck', l, 0.5, 0, a)
    expect(v.y).toBe(a.surfaceAt(v.x))
    expect(v.x).toBeGreaterThan(l.bankX)
    expect(v.x).toBeLessThan(l.castNearX)
  })

  it('trâu, nai, khỉ ở bờ xa: ngoài tầm quăng, không đè chỗ ngồi của hàng xóm', () => {
    for (const [w, h] of SIZES) {
      const l = sceneLayout(w, h)
      const x = farBankX(l)
      expect(x < l.castNearX - 10 * l.k || x > l.castFarX + 10 * l.k, `${w}×${h} x=${x}`).toBe(true)
      for (const u of FAR_SLOTS) expect(Math.abs(x - (l.bankX + (w - l.bankX) * u)), `${w}×${h} slot ${u}`).toBeGreaterThan(10 * l.k)
      for (const visual of ['buffalo', 'deer', 'monkey'] as const) {
        const v = visitor2d(visual, l, 0.5, 0, anchors(l))
        expect(v.x).toBe(x)
        expect(Math.abs(v.y - l.waterY)).toBeLessThan(5 * l.k)
      }
    }
  })

  it('đom đóm lập loè trên mặt nước gần bờ, hiện dần lúc tới', () => {
    for (const [w, h] of SIZES) {
      const l = sceneLayout(w, h)
      const band = skyBand(l)
      for (const t of CLOCK)
        for (const d of fireflies2d(l, 0.5, t, 16)) {
          expect(d.y).toBeLessThan(l.waterY)
          expect(d.y).toBeGreaterThan(band.top)
          expect(d.x).toBeGreaterThan(0)
          expect(d.x).toBeLessThan(panelLeft(l))
        }
      expect(Math.max(...fireflies2d(l, 0.01, 0, 16).map((d) => d.glow))).toBeLessThan(0.1)
    }
  })

  it('mọi kiểu sinh vật đều có chỗ để nói "nhìn vào đâu"', () => {
    for (const v of VISUALS) expect(WHERE_OF[v]).toBeTruthy()
  })
})
