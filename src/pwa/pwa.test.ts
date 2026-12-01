import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fovFor } from '../game/camera'
import { precacheList } from './precache'
import { cacheName, staleCaches, strategyFor } from './strategy'

const O = 'https://canthu.example'
const at = (path: string) => new URL(path, O)

describe('service worker: request nào đi đường nào', () => {
  it('không bao giờ đụng tới /api (ghi cá, tài khoản), /healthz, chính sw.js', () => {
    for (const p of ['/api/me', '/api/catches?x=1', '/api', '/healthz', '/sw.js']) {
      expect(strategyFor(at(p), O, 'cors')).toBe('skip')
      expect(strategyFor(at(p), O, 'navigate')).toBe('skip')
    }
    expect(strategyFor(at('/api/catches'), O, 'cors', 'POST')).toBe('skip')
  })

  it('mở trang game (kể cả có ?fast=1, đường lạ do server trả về trang game): mạng trước, mất mạng thì trang đã lưu', () => {
    expect(strategyFor(at('/'), O, 'navigate')).toBe('page')
    expect(strategyFor(at('/?fast=1&seed=3'), O, 'navigate')).toBe('page')
    expect(strategyFor(at('/index.html'), O, 'navigate')).toBe('page')
    expect(strategyFor(at('/so-tay'), O, 'navigate')).toBe('page')
    expect(strategyFor(at('/spike.html'), O, 'navigate')).toBe('skip') // trang đo riêng, không lưu
  })

  it('file build, icon, manifest: cache trước; host khác thì để yên', () => {
    expect(strategyFor(at('/assets/main-abc.js'), O, 'cors')).toBe('asset')
    expect(strategyFor(at('/icons/icon-192.png'), O, 'no-cors')).toBe('asset')
    expect(strategyFor(at('/manifest.webmanifest'), O, 'cors')).toBe('asset')
    expect(strategyFor(at('/models/kenney/tree_oak.glb'), O, 'cors')).toBe('asset') // model 3D: chạy được khi mất mạng
    expect(strategyFor(at('/fish/chep.webp'), O, 'no-cors')).toBe('asset') // ảnh cá thật: thẻ câu được, sổ tay khi mất mạng
    expect(strategyFor(new URL('https://fonts.example/a.css'), O, 'cors')).toBe('skip')
    expect(strategyFor(at('/assets/main-abc.js'), O, 'cors', 'HEAD')).toBe('skip')
  })

  it('cache theo bản build: kích hoạt bản mới thì xoá cache cũ của game, không đụng cache khác', () => {
    expect(cacheName('b2')).toBe('can-thu-b2')
    expect(staleCaches(['can-thu-b1', 'can-thu-b2', 'khac'], 'b2')).toEqual(['can-thu-b1'])
  })
})

describe('danh sách lưu sẵn', () => {
  it('lần theo tên file từ index.html, bỏ trang đo spike và file chỉ nó dùng', () => {
    const files = {
      'index.html': '<script src="/assets/main-1.js"></script><link href="/assets/main-1.css"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icons/favicon.svg">',
      'assets/main-1.js': 'import("./Scene3D-2.js"); new URL("/assets/timer.worker-3.js", import.meta.url)',
      'assets/main-1.css': '',
      'assets/Scene3D-2.js': '',
      'assets/timer.worker-3.js': '',
      'manifest.webmanifest': '{"icons":[{"src":"/icons/icon-512.png"}]}',
      'icons/icon-512.png': '',
      'icons/favicon.svg': '',
      'icons/icon.svg': '', // "icon.svg" nằm trong "favicon.svg" nhưng không phải là nó
      'spike.html': '<script src="/assets/spike-4.js"></script>',
      'assets/spike-4.js': '',
      'sw.js': '',
    }
    expect(precacheList(files)).toEqual([
      '/assets/Scene3D-2.js',
      '/assets/main-1.css',
      '/assets/main-1.js',
      '/assets/timer.worker-3.js',
      '/icons/favicon.svg',
      '/icons/icon-512.png',
      '/index.html',
      '/manifest.webmanifest',
    ])
  })

  it('lần theo cả model 3D (.glb) mà chunk cảnh 3D nhắc tới, không kéo theo file giấy phép', () => {
    const files = {
      'index.html': '<script src="/assets/main-1.js"></script>',
      'assets/main-1.js': 'import("./Scene3D-2.js")',
      'assets/Scene3D-2.js': 'const M={tree_oak:"/models/kenney/tree_oak.glb",buffalo:"/models/quaternius/Bull.glb"}',
      'models/kenney/tree_oak.glb': '',
      'models/kenney/License.txt': '',
      'models/quaternius/Bull.glb': '',
      'models/kenney/rock_old.glb': '', // không ai nhắc: không lưu
    }
    expect(precacheList(files)).toEqual(['/assets/Scene3D-2.js', '/assets/main-1.js', '/index.html', '/models/kenney/tree_oak.glb', '/models/quaternius/Bull.glb'])
  })
})

describe('manifest', () => {
  const m = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/manifest.webmanifest'), 'utf8'))

  it('đủ mục để cài lên màn hình chính, màu lấy từ token', () => {
    expect(m).toMatchObject({ short_name: 'Cần Thủ', display: 'standalone', orientation: 'any', start_url: '/', lang: 'vi', theme_color: '#1d5c73', background_color: '#f6f1e7' })
    expect(m.description).toMatch(/câu/)
    const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`)
    expect(sizes).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']))
    for (const i of m.icons) expect(() => readFileSync(resolve(import.meta.dirname, '../../public', i.src.slice(1)))).not.toThrow()
  })
})

describe('camera 3D khi cầm điện thoại dọc', () => {
  it('màn ngang giữ 50°, dọc mở rộng góc nhìn nhưng không quá 66°', () => {
    expect(fovFor(16 / 9)).toBe(50)
    expect(fovFor(1)).toBe(50)
    expect(fovFor(375 / 812)).toBeGreaterThan(60)
    expect(fovFor(0.2)).toBe(66)
    expect(fovFor(0)).toBe(50)
  })
})
