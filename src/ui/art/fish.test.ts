import { describe, expect, it } from 'vitest'
import { SPECIES } from '../../content'
import { drawFish, FISH, shade } from './fish'

describe('hình cá theo tham số', () => {
  it('mỗi loài trong content/species.json có số đo riêng', () => {
    for (const s of SPECIES) expect(FISH[s.id], s.id).toBeDefined()
  })

  it('dáng thân mỗi loài khác nhau (bóng mờ ở sổ tay không trùng nhau)', () => {
    const bodies = SPECIES.map((s) => drawFish(s.id).body)
    expect(new Set(bodies).size).toBe(bodies.length)
  })

  it('hình nằm gọn trong khung 200 × 100 và tất định', () => {
    for (const s of SPECIES) {
      const d = drawFish(s.id)
      expect(drawFish(s.id)).toEqual(d)
      const nums = [d.body, ...d.fins.map((f) => f.points)].join(' ').split(/[ ,]/).map(Number)
      const xs = nums.filter((_, i) => i % 2 === 0)
      const ys = nums.filter((_, i) => i % 2 === 1)
      expect(Math.min(...xs), s.id).toBeGreaterThanOrEqual(0)
      expect(Math.max(...xs), s.id).toBeLessThanOrEqual(200)
      expect(Math.min(...ys), s.id).toBeGreaterThanOrEqual(0)
      expect(Math.max(...ys), s.id).toBeLessThanOrEqual(100)
    }
  })

  it('loài lạ (nội dung thêm sau) vẫn có hình', () => {
    expect(drawFish('ca_moi_them').body.length).toBeGreaterThan(0)
  })

  it('shade trộn màu với trắng hoặc đen', () => {
    expect(shade('#808080', 0)).toBe('#808080')
    expect(shade('#000000', 1)).toBe('#ffffff')
    expect(shade('#ffffff', -1)).toBe('#000000')
  })
})
