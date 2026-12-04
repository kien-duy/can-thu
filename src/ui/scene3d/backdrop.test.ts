import { describe, expect, it } from 'vitest'
import { skyPhase } from '../../game/crossSection'
import { backdropDetail, backdropOf, DOME_R, footprints, inPlay, inPolygon, PLAY, riverReaches, SAFE, sheetHole, skyPalette, WORLD_R } from './backdrop'
import type { Theme } from './layout'
import { groundAt, landOf, outline } from './terrain'

const THEMES: Theme[] = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon']
const QUALITIES = ['low', 'medium', 'high'] as const

describe('phông xa quanh hồ (backdrop.ts)', () => {
  it('khung khu chơi đúng bằng khung bao các mảnh đất của terrain.ts', () => {
    for (const theme of THEMES) {
      const pts = landOf(theme).flatMap(outline)
      expect([Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))], theme).toEqual([PLAY.x0, PLAY.x1, PLAY.z0, PLAY.z1])
    }
  })

  it('tất định: cùng địa điểm, cùng mức đồ hoạ thì cùng phông', () => {
    for (const theme of THEMES) for (const q of QUALITIES) expect(JSON.stringify(backdropOf(theme, q))).toBe(JSON.stringify(backdropOf(theme, q)))
  })

  it('máy yếu ít khối hơn, ít lớp núi hơn, không có mây; máy mạnh nhiều hơn', () => {
    for (const theme of THEMES) {
      const [low, med, high] = QUALITIES.map((q) => backdropOf(theme, q))
      expect(low!.parts.length, theme).toBeLessThan(med!.parts.length)
      expect(med!.parts.length, theme).toBeLessThan(high!.parts.length)
      const ridges = (b: typeof low) => b!.parts.filter((p) => p.k === 'ridge').length
      expect(ridges(low)).toBeLessThan(ridges(high))
      expect(low!.clouds).toEqual([])
      expect(med!.clouds.length).toBeGreaterThan(0)
      expect(high!.clouds.length).toBeGreaterThan(med!.clouds.length)
    }
    expect(backdropDetail('low').ridges).toBeLessThan(backdropDetail('high').ridges)
  })

  it('không khối nào nằm trong khu chơi hay trên mặt hồ, mặt sông (cả vòng chân)', () => {
    for (const theme of THEMES)
      for (const q of QUALITIES) {
        const bd = backdropOf(theme, q)
        for (const f of footprints(bd))
          for (let k = 0; k <= 8; k++) {
            const x = f.x + (k ? Math.cos(k * 0.785) * f.r : 0)
            const z = f.z + (k ? Math.sin(k * 0.785) * f.r : 0)
            expect(inPlay(x, z), `${theme} ${q} ${f.name} (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(false)
            expect(
              bd.water.some((w) => inPolygon(w, x, z)),
              `${theme} ${q} ${f.name} trên sông`,
            ).toBe(false)
          }
      }
  })

  it('sau lưng người câu, phông xa lùi quá chỗ camera xoay xa nhất (không chen giữa camera và người câu)', () => {
    for (const theme of THEMES)
      for (const f of footprints(backdropOf(theme, 'high'))) if (f.x > SAFE.x0 && f.x < SAFE.x1 && f.z > PLAY.z1) expect(f.z - f.r, `${theme} ${f.name}`).toBeGreaterThanOrEqual(SAFE.z1)
  })

  it('mỗi địa điểm đúng kiểu phông', () => {
    const tags = (t: Theme) => new Set(backdropOf(t, 'medium').parts.map((p) => p.tag))
    expect([...tags('fee_pond')]).toEqual(expect.arrayContaining(['tree belt', 'tube house', 'water tower', 'power pole', 'far hills', 'fence', 'hedge', 'motorbike']))
    expect(backdropOf('fee_pond', 'medium').wires.length).toBeGreaterThan(4)
    expect([...tags('river')]).toEqual(expect.arrayContaining(['paddy', 'dike', 'village house', 'bamboo hedge', 'dinh', 'far hills']))
    expect([...tags('mountain')]).toEqual(expect.arrayContaining(['pine slopes', 'slope pines', 'waterfall', 'cloud band', 'range 2', 'range 3']))
    expect(backdropOf('river', 'medium').water.length).toBe(2)
    expect(backdropOf('mountain', 'medium').water).toEqual([])
  })

  it('bến sông: sông chảy tiếp liền với lòng sông ở hai mép khu chơi rồi uốn đi (một bên ra sau, một bên ra trước)', () => {
    const [left, right] = riverReaches('river')
    for (const [reach, x] of [[left!, PLAY.x0], [right!, PLAY.x1]] as const) {
      const mouth = reach.filter((p) => p[0] === x).map((p) => p[1])
      expect(mouth.sort((a, b) => a - b)).toEqual([-28, 1])
      // ngay ngoài mép, giữa lòng sông là nước; trên bờ thì không
      expect(inPolygon(reach, x * 1.05, -13.5)).toBe(true)
      expect(inPolygon(reach, x * 1.05, 5)).toBe(false)
    }
    expect(Math.max(...left!.map((p) => p[1]))).toBeGreaterThan(150) // bên trái uốn ra sau lưng
    expect(Math.min(...right!.map((p) => p[1]))).toBeLessThan(-150) // bên phải uốn về phía trước
    expect(riverReaches('fee_pond')).toEqual([])
  })

  it('mặt đất nối dài phủ kín tới ngoài tầm sương, lỗ của nó nằm gọn trong đĩa; vòm trời trùm hết phông', () => {
    for (const theme of THEMES) {
      for (const [x, z] of sheetHole(theme)) expect(Math.hypot(x, z + 19), theme).toBeLessThan(WORLD_R - 20)
      const bd = backdropOf(theme, 'high')
      for (const p of bd.parts) if (p.k === 'ridge') for (const [x, z, h] of p.top) expect(Math.hypot(x, z, h) + 15, `${theme} ${p.tag}`).toBeLessThan(DOME_R)
      for (const c of bd.clouds) for (const p of c.puffs) expect(Math.hypot(p.x, p.y, p.z) + p.r * p.sx + 15).toBeLessThan(DOME_R)
      for (const q of ['sunny', 'rain', 'fog'] as const) expect(skyPalette(theme, 10, q).fogFar).toBeLessThan(WORLD_R / 1.5)
    }
    // lỗ hồ dịch vụ là đúng khung khu chơi; mọi điểm trong lỗ là đất hoặc nước của khu chơi
    expect(sheetHole('fee_pond')).toEqual([[PLAY.x0, PLAY.z0], [PLAY.x1, PLAY.z0], [PLAY.x1, PLAY.z1], [PLAY.x0, PLAY.z1]])
    expect(groundAt('river', 0, -13).kind).toBe('water')
  })

  it('bảng màu trời theo giờ và thời tiết: chia ngày/hoàng hôn/đêm như mặt cắt 2D, trời xám khi mưa, sương dày khi sương mù', () => {
    for (const h of [3, 6, 10, 17.5, 21]) expect(skyPalette('river', h, 'sunny').phase).toBe(skyPhase(h))
    const day = skyPalette('river', 10, 'sunny')
    const rain = skyPalette('river', 10, 'rain')
    const night = skyPalette('river', 21, 'sunny')
    expect(rain.sunI).toBeLessThan(day.sunI)
    expect(rain.fogFar).toBeLessThan(day.fogFar)
    expect(skyPalette('mountain', 10, 'fog').fogFar).toBeLessThan(rain.fogFar)
    expect(night.sunI).toBeLessThan(0.2)
    expect(rain.glowAmt).toBe(0) // mưa: không thấy mặt trời
    expect(skyPalette('fee_pond', 18, 'sunny').horizon).not.toBe(day.horizon) // hoàng hôn ấm hơn
    // hồ núi sáng sớm có sương như trước (tầm nhìn 45 m)
    expect(skyPalette('mountain', 7.5, 'sunny').fogFar).toBe(45)
  })
})
