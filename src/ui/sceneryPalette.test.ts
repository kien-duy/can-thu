import { describe, expect, it } from 'vitest'
import { skyPalette } from './scene3d/backdrop'
import { stallFor, TARP_COLOUR } from './scene3d/stall'
import { seatKindsOf, seatPose, toView } from './scene3d/terrain'
import { sceneryPalette, stallSideFor } from './sceneryPalette'

const lum = (h: string) => [0, 1, 2].reduce((s, i) => s + parseInt(h.slice(1 + i * 2, 3 + i * 2), 16), 0) / 3
const dist = (a: string, b: string) => [0, 1, 2].reduce((s, i) => s + Math.abs(parseInt(a.slice(1 + i * 2, 3 + i * 2), 16) - parseInt(b.slice(1 + i * 2, 3 + i * 2), 16)), 0)

describe('màu cảnh vật mặt cắt 2D (sceneryPalette)', () => {
  it('trời lấy thẳng bảng màu của cảnh 3D (skyPalette) theo giờ và thời tiết', () => {
    for (const theme of ['fee_pond', 'river', 'mountain'] as const)
      for (const [h, w] of [[8, 'sunny'], [17, 'sunny'], [21, 'sunny'], [10, 'rain'], [10, 'fog']] as const) expect(sceneryPalette(theme, h, w).sky).toEqual(skyPalette(theme, h, w))
  })

  it('xa thì nhạt dần vào màu chân trời; sương mù thì nhạt hơn hẳn ngày quang', () => {
    const p = sceneryPalette('fee_pond', 10, 'sunny')
    expect(dist(p.paint('leafB', 300), p.sky.horizon)).toBeLessThan(dist(p.paint('leafB', 34), p.sky.horizon))
    const fog = sceneryPalette('fee_pond', 10, 'fog')
    expect(fog.fog(34)).toBeGreaterThan(p.fog(34) + 0.3)
    expect(dist(fog.paint('leafB', 34), fog.sky.horizon)).toBeLessThan(dist(p.paint('leafB', 34), p.sky.horizon))
  })

  it('đêm tối hơn ngày, nhưng đèn lồng và cửa sổ sáng lên', () => {
    const day = sceneryPalette('fee_pond', 10, 'sunny')
    const night = sceneryPalette('fee_pond', 21, 'sunny')
    expect(lum(night.paint('leafA', 34))).toBeLessThan(lum(day.paint('leafA', 34)) * 0.6)
    expect(lum(night.paint('window', 85))).toBeGreaterThan(lum(day.paint('window', 85)))
    expect(lum(night.paint('lantern', 30))).toBeGreaterThan(150)
    expect(night.clearNight).toBe(true)
    expect(sceneryPalette('fee_pond', 21, 'rain').clearNight).toBe(false)
  })

  it('mưa có vệt mưa, giông nhiều hơn; trời xám có mây dày', () => {
    expect(sceneryPalette('river', 10, 'sunny').rain).toBe(0)
    expect(sceneryPalette('river', 10, 'storm').rain).toBeGreaterThan(sceneryPalette('river', 10, 'rain').rain)
    expect(sceneryPalette('river', 10, 'cloudy').overcast).toBe(true)
  })

  it('quán 2D cùng bên với quán 3D khi nhìn ra hồ từ chỗ ngồi', () => {
    for (const theme of ['fee_pond', 'river', 'mountain'] as const)
      for (const kind of seatKindsOf(theme)) {
        const side = stallSideFor(theme, kind)
        const s = stallFor(theme)
        if (!s) expect(side).toBeNull()
        else {
          const [x, z] = toView(seatPose(theme, kind), s.cx, s.cz)
          expect(side, `${theme} ${kind}`).toBe(z < 10 ? (x < 0 ? -1 : 1) : null)
        }
      }
  })

  it('màu bạt quán theo từng địa điểm như quán 3D', () => {
    const near = (theme: 'fee_pond' | 'river' | 'mountain') => dist(sceneryPalette(theme, 12, 'sunny').paint('tarp', 30), TARP_COLOUR[theme])
    for (const t of ['fee_pond', 'river', 'mountain'] as const) expect(near(t), t).toBeLessThan(90)
  })
})
