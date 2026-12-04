import { describe, expect, it } from 'vitest'
import { sceneLayout, type SceneLayout } from './crossSection'
import { farBankX, lilyPad2d } from './crossSectionVisitors'
import { clouds, crossSectionScenery, FAR_GROUND, FAR_SLOTS, farSlotX, LAYERS, moonAt, rainStreaks, stallX, stars, sunAt } from './crossSectionScenery'

const THEMES = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon'] as const
const FRAMES = [sceneLayout(375, 812), sceneLayout(1280, 800), sceneLayout(812, 375)]
const paints = (theme: (typeof THEMES)[number], f = FRAMES[1]!) => new Set(crossSectionScenery(theme, f, 1).batches.map((b) => b.paint))

/** Mọi số trong chuỗi path (toạ độ x, y xen kẽ không chắc chắn, nên trả về cả dãy). */
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)

describe('cảnh vật mặt cắt 2D (crossSectionScenery)', () => {
  it('tất định: cùng địa điểm, cùng khung thì cùng cảnh', () => {
    for (const theme of THEMES) for (const f of FRAMES) expect(JSON.stringify(crossSectionScenery(theme, f, 1))).toBe(JSON.stringify(crossSectionScenery(theme, f, 1)))
  })

  it('mỗi địa điểm đúng kiểu cảnh 3D: hồ dịch vụ cây tròn, ô dù, nhà ống, cột điện; bến sông tre, dừa, mái đình; hồ núi thông, vách đá, núi', () => {
    const fee = paints('fee_pond')
    for (const p of ['leafA', 'umbrellaA', 'umbrellaB', 'umbrellaC', 'umbrellaD', 'houseA', 'tower', 'wire', 'lily', 'lotus', 'tarp'] as const) expect(fee.has(p), p).toBe(true)
    expect(fee.has('bamboo') || fee.has('pineA') || fee.has('crag')).toBe(false)
    const river = paints('river')
    for (const p of ['bamboo', 'bambooLeafA', 'palmTrunk', 'palmLeaf', 'villageRoof', 'dinhRoof', 'reed', 'tarp'] as const) expect(river.has(p), p).toBe(true)
    expect(river.has('umbrellaA') || river.has('crag') || river.has('tower')).toBe(false)
    const mtn = paints('mountain')
    for (const p of ['pineA', 'crag', 'range1', 'range2', 'range3', 'slope', 'waterfall', 'rock'] as const) expect(mtn.has(p), p).toBe(true)
    expect(mtn.has('umbrellaA') || mtn.has('bamboo') || mtn.has('leafA')).toBe(false)
  })

  it('nhẹ máy: hình cùng màu gộp chung một path, cả cảnh chỉ vài chục path dù khung rộng', () => {
    for (const theme of THEMES)
      for (const f of FRAMES) {
        const s = crossSectionScenery(theme, f, 1)
        expect(s.batches.length, `${theme} ${f.w}`).toBeLessThanOrEqual(80)
        // không có hai batch trùng khoá (gộp đúng)
        const keys = s.batches.map((b) => `${b.layer}|${b.paint}|${b.depth}|${b.stroke ?? ''}|${b.opacity ?? ''}`)
        expect(new Set(keys).size).toBe(keys.length)
      }
    // khung rộng gấp ba thì số path gần như không đổi
    const narrow = crossSectionScenery('fee_pond', FRAMES[0]!, 1).batches.length
    const wide = crossSectionScenery('fee_pond', FRAMES[1]!, 1).batches.length
    expect(wide).toBeLessThanOrEqual(narrow + 4)
  })

  it('lớp xếp từ xa tới gần (núi, nhà → cây → bờ → đồ trên bờ → sát mặt nước)', () => {
    for (const theme of THEMES) {
      const order = crossSectionScenery(theme, FRAMES[1]!, 1).batches.map((b) => LAYERS.indexOf(b.layer))
      expect(order).toEqual([...order].sort((a, b) => a - b))
    }
  })

  it('mọi hình nằm trên mặt nước (chân lau, lá sen chỉ chìm chút ít) và trong bề ngang khung (chừa lề)', () => {
    for (const theme of THEMES)
      for (const f of FRAMES) {
        for (const b of crossSectionScenery(theme, f, 1).batches) {
          const ns = numbers(b.d.replace(/[MLQZl]/g, ' '))
          const ys = ns.filter((_, i) => i % 2 === 1)
          const xs = ns.filter((_, i) => i % 2 === 0)
          expect(Math.max(...ys), `${theme} ${b.paint}`).toBeLessThanOrEqual(f.waterY + 4 * f.k + 0.1)
          expect(Math.min(...ys), `${theme} ${b.paint}`).toBeGreaterThan(-1)
          expect(Math.min(...xs)).toBeGreaterThan(-160 * f.k)
          expect(Math.max(...xs)).toBeLessThan(f.w + 160 * f.k)
        }
      }
  })

  it('đủ năm ô dù ở năm chỗ ngồi của hàng xóm (hồ dịch vụ), mỗi ô một đèn lồng, ở mọi khung; quán có bóng đèn', () => {
    for (const f of FRAMES)
      for (const side of [1, -1, null] as const) {
        const s = crossSectionScenery('fee_pond', f, side)
        const umbrellas = side === null ? s.lights : s.lights.slice(0, -1)
        expect(umbrellas, `${f.w}×${f.h} ${side}`).toHaveLength(FAR_SLOTS.length)
        umbrellas.forEach((l, i) => expect(Math.abs(l.x - farSlotX(f, i))).toBeLessThan(25 * f.k))
        if (side !== null) expect(s.lights.at(-1)!.x).toBeCloseTo(stallX(f, side))
        // khung ngang: quán lọt giữa hai ô dù, không ô nào che quán (nửa mái quán ~23k + bán kính tán ô 19k; đèn lồng
        // treo ở 0,62 bán kính tán về bên phải cán ô)
        if (side !== null && f.w > f.h) for (const l of umbrellas) expect(Math.abs(l.x - 19 * 0.62 * f.k - stallX(f, side)), `${f.w}×${f.h} ${side}`).toBeGreaterThan(42 * f.k)
        expect(s.groundY).toBeCloseTo(f.waterY - FAR_GROUND * f.k)
      }
    expect(crossSectionScenery('mountain', FRAMES[1]!, null).lights).toHaveLength(0)
  })

  it('quán lùi ra sau hàng cây bờ xa (cùng lớp, cùng sương với rặng cây sau), hàng cây trước chừa chỗ cho thấy quán', () => {
    const stallPaints = new Set(['tarp', 'tarpEdge', 'stallPole', 'counter', 'glass', 'table', 'stoolRed', 'stoolBlue'])
    for (const theme of THEMES)
      for (const f of FRAMES) {
        const s = crossSectionScenery(theme, f, 1)
        const parts = s.batches.filter((b) => stallPaints.has(b.paint))
        expect(parts.length).toBeGreaterThanOrEqual(stallPaints.size)
        for (const b of parts) {
          expect(b.layer, `${theme} ${b.paint}`).toBe('back')
          expect(b.depth).toBe(38)
        }
        // gốc quán ngang gốc rặng cây sau, cao hơn mép bờ (nơi ô dù, hàng xóm ngồi)
        const ys = parts.flatMap((b) => numbers(b.d.replace(/[MLQZl]/g, ' ')).filter((_, i) => i % 2 === 1))
        expect(Math.max(...ys)).toBeCloseTo(s.groundY - 1 * f.k, 0)
        // thân cây hàng trước không đứng trước quán
        const sx = stallX(f, 1)
        for (const b of s.batches.filter((b) => b.layer === 'front' && (b.paint === 'trunk' || b.paint === 'bamboo' || b.paint === 'palmTrunk'))) {
          const xs = numbers(b.d.replace(/[MLQZl]/g, ' ')).filter((_, i) => i % 2 === 0)
          for (const x of xs) expect(Math.abs(x - sx), `${theme} ${f.w} ${b.paint}`).toBeGreaterThan(20 * f.k)
        }
      }
  })

  it('biển tên quán: trên mái bạt, cao hơn đỉnh ô dù, rộng chừng mái, nằm trong khung (không dưới khung phao cận cảnh)', () => {
    for (const f of FRAMES)
      for (const side of [1, -1] as const) {
        const s = crossSectionScenery('fee_pond', f, side)
        const sign = s.sign!
        expect(sign.x).toBeCloseTo(stallX(f, side))
        // đỉnh ô dù: gốc ô (mép bờ + 0,5k) cao lên 40k
        expect(sign.y + sign.h).toBeLessThanOrEqual(s.groundY + 0.5 * f.k - 40 * f.k + 0.5)
        expect(sign.y).toBeGreaterThan(0)
        expect(sign.w).toBeGreaterThan(40 * f.k)
        expect(sign.font).toBeGreaterThan(5 * f.k)
        expect(sign.x - sign.w / 2).toBeGreaterThan(f.bankX)
        expect(sign.x + sign.w / 2).toBeLessThan(f.w - (f.w < f.h ? 105 : 160))
      }
    expect(crossSectionScenery('fee_pond', FRAMES[1]!, null).sign).toBeNull()
  })

  it('chừa chỗ cho thú ghé (crossSectionVisitors.ts): khúc bờ xa sát mép trống quán, lá sen của ếch không bị sen, lau đè', () => {
    for (const f of FRAMES) {
      const l = f as SceneLayout
      const x0 = farBankX(l)
      expect(Math.abs(stallX(f, -1) - x0)).toBeGreaterThan(30 * f.k)
      const pad = lilyPad2d(l)
      for (const theme of THEMES)
        for (const b of crossSectionScenery(theme, f, -1).batches.filter((b) => b.paint === 'lily' || b.paint === 'lotus' || b.paint === 'reed')) {
          const xs = numbers(b.d.replace(/[MLQZ]/g, ' ')).filter((_, i) => i % 2 === 0)
          for (const x of xs) expect(x < pad.x - pad.rx || x > pad.x + pad.rx, `${theme} ${b.paint} ${x}`).toBe(true)
        }
    }
  })

  it('quán nằm trên bờ xa, bên phải thì không chui dưới khung phao cận cảnh', () => {
    for (const f of FRAMES) {
      const right = stallX(f, 1)
      const left = stallX(f, -1)
      expect(right).toBeLessThan(f.w - (f.w < f.h ? 105 : 160))
      expect(right).toBeGreaterThan(f.bankX)
      expect(left).toBeGreaterThan(f.bankX)
      expect(left).toBeLessThan(right)
    }
  })

  it('trời: mặt trời mọc trái lặn phải, chiều thấp sát chân trời, đêm không có; trăng, sao, mây, mưa nằm trên mặt nước', () => {
    const f = FRAMES[1]!
    const s8 = sunAt(8, f)!
    const s12 = sunAt(12, f)!
    const s17 = sunAt(17, f)!
    expect(s8.x).toBeLessThan(s12.x)
    expect(s12.x).toBeLessThan(s17.x)
    expect(s12.y).toBeLessThan(s8.y)
    expect(s17.y).toBeGreaterThan(s8.y)
    expect(s17.y).toBeLessThan(f.waterY)
    expect(sunAt(21, f)).toBeNull()
    expect(sunAt(3, f)).toBeNull()
    expect(moonAt(f).y).toBeLessThan(f.waterY)
    for (const y of numbers(stars(f).replace(/[MLZ]/g, ' ')).filter((_, i) => i % 2 === 1)) expect(y).toBeLessThan(f.waterY)
    expect(clouds('fee_pond', f, true).length).toBeGreaterThan(clouds('fee_pond', f, false).length)
    expect(rainStreaks(f, 40).match(/M/g)).toHaveLength(80)
  })
})
