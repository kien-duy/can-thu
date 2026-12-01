import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SPECIES } from '../../content'
import { FISH_PHOTOS, FISH_SPAN, fishSpan } from './photos'

const PUBLIC = resolve(import.meta.dirname, '../../../public')

describe('ảnh cá thật', () => {
  it('mọi loài có ảnh, mọi ảnh trên đĩa đều được khai báo (không chở file thừa)', () => {
    expect(Object.keys(FISH_PHOTOS).sort()).toEqual(SPECIES.map((s) => s.id).sort())
    const onDisk = readdirSync(join(PUBLIC, 'fish')).filter((f) => f.endsWith('.webp'))
    expect(onDisk.map((f) => `/fish/${f}`).sort()).toEqual(Object.values(FISH_PHOTOS).sort())
  })

  it('ảnh là WebP khung 2:1 (như hình SVG cũ) và mỗi file có một dòng nguồn trong ASSETS.md', () => {
    const assets = readFileSync(resolve(PUBLIC, '../ASSETS.md'), 'utf8')
    for (const url of Object.values(FISH_PHOTOS)) {
      const buf = readFileSync(join(PUBLIC, url))
      expect(buf.subarray(0, 4).toString('ascii'), url).toBe('RIFF')
      expect(buf.subarray(8, 12).toString('ascii'), url).toBe('WEBP')
      // VP8X (ảnh có alpha): rộng và cao 24 bit, cộng 1, ở byte 24..29
      expect(buf.subarray(12, 16).toString('ascii'), url).toBe('VP8X')
      const w = buf.readUIntLE(24, 3) + 1
      const h = buf.readUIntLE(27, 3) + 1
      expect(w, url).toBe(h * 2)
      expect(assets, url).toContain(`public${url}`)
    }
  })

  it('tổng dung lượng nhỏ (dưới 800 KB: service worker lưu sẵn cả bộ)', () => {
    const total = Object.values(FISH_PHOTOS).reduce((s, u) => s + statSync(join(PUBLIC, u)).size, 0)
    expect(total).toBeLessThan(800 * 1024)
  })

  it('mõm và đuôi (cho thước thẻ tiêu bản) nằm trong ảnh, chỉ khai báo cho loài có ảnh', () => {
    for (const id of Object.keys(FISH_SPAN)) expect(FISH_PHOTOS[id], id).toBeDefined()
    for (const s of SPECIES) {
      const { x0, x1 } = fishSpan(s.id)
      expect(x0, s.id).toBeGreaterThanOrEqual(0)
      expect(x1, s.id).toBeLessThanOrEqual(1)
      expect(x1 - x0, s.id).toBeGreaterThan(0.7)
    }
  })
})
