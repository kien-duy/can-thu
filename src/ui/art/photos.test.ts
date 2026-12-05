import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SPECIES } from '../../content'
import { FISH } from './fish'
import { FISH_PHOTOS, FISH_SPAN, fishSpan } from './photos'

const PUBLIC = resolve(import.meta.dirname, '../../../public')

/**
 * Loài mới (cá hiếm, rất hiếm, huyền thoại; chủ dự án chốt 2026-12-02) chưa có ảnh: chủ dự án tạo ảnh bằng Gemini theo
 * replica/gemini-prompts-new-species.md. Trong lúc chờ, FishArt vẽ hình SVG theo tham số (fish.ts). Có ảnh rồi thì
 * thêm vào FISH_PHOTOS, ASSETS.md và bỏ khỏi danh sách này. Trắm đen khủng dùng chung ảnh trắm đen.
 * Tám loài Sông Amazon (2026-12-04) đã có ảnh. Bốn loài thêm 2026-12-05 (jaú, dourada, surubim, rô sông Nile) chờ ảnh.
 */
const PENDING_PHOTOS: string[] = ['jau', 'dourada', 'surubim', 'ro_song_nile']

describe('ảnh cá thật', () => {
  it('mọi loài có ảnh (trừ loài đang chờ ảnh), mọi ảnh trên đĩa đều được khai báo (không chở file thừa)', () => {
    expect(Object.keys(FISH_PHOTOS).sort()).toEqual(SPECIES.map((s) => s.id).filter((id) => !PENDING_PHOTOS.includes(id)).sort())
    // loài chờ ảnh phải có thật, chưa khai báo ảnh, và có số đo hình SVG riêng để vẽ thay
    for (const id of PENDING_PHOTOS) {
      expect(SPECIES.some((s) => s.id === id), id).toBe(true)
      expect(FISH_PHOTOS[id], id).toBeUndefined()
      expect(FISH[id], id).toBeDefined()
    }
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

  it('tổng dung lượng nhỏ (dưới 1,3 MB: service worker lưu sẵn cả bộ; 800 KB tới 2026-12-03, 1 MB với 31 ảnh, 1,3 MB khi có 39 ảnh 2026-12-04)', () => {
    const total = Object.values(FISH_PHOTOS).reduce((s, u) => s + statSync(join(PUBLIC, u)).size, 0)
    expect(total).toBeLessThan(1.3 * 1024 * 1024)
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
