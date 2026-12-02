import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, BAIT, COSMETICS, CREATURES, GEAR, LOCATIONS, QUESTS, SPECIES, STALL } from '../content'
import { ApiError } from '../data/api'
import { LocalOnlyError, NeedsServerError } from '../data/types'
import { DEFAULT_PREFS, deviceDefaults, parsePrefs } from '../game/prefs'
import { DICTS, detectLang, duration, errorText, interpolate, kg, type Leaf, nm, num, setLang, t, tc, ticketLength, tIn, xu } from '.'
import { en } from './en'
import { vi } from './vi'

const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const forms = (l: Leaf) => (typeof l === 'string' ? [l] : [l.other, ...(l.one ? [l.one] : [])])

afterEach(() => setLang('vi'))

describe('từ điển vi / en', () => {
  it('cùng một bộ khoá (kiểu Dict bắt lúc typecheck, test này bắt lúc chạy)', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort())
  })

  it('cùng dạng (chuỗi hay số nhiều), không chuỗi rỗng, cùng tham số', () => {
    for (const k of Object.keys(vi) as (keyof typeof vi)[]) {
      const a: Leaf = vi[k]
      const b: Leaf = en[k]
      expect(typeof b, k).toBe(typeof a)
      for (const f of [...forms(a), ...forms(b)]) expect(f.trim().length, k).toBeGreaterThan(0)
      const want = params(forms(a)[0]!)
      // dạng "one" tiếng Anh được bỏ {n} (viết "one", "once"), nhưng không được thêm tham số lạ
      expect(params(forms(b)[0]!), k).toEqual(want)
      for (const f of forms(b)) for (const p of params(f)) expect(want, `${k}: {${p}}`).toContain(p)
    }
  })

  it('khoá số nhiều tiếng Việt chỉ có dạng other; tiếng Anh có cả one và other', () => {
    for (const [k, v] of Object.entries(vi)) {
      if (typeof v === 'string') continue
      expect(Object.keys(v), k).toEqual(['other'])
      expect(Object.keys(en[k as keyof typeof en]).sort(), k).toEqual(['one', 'other'])
    }
  })

  it('không bản dịch nào trông như một khoá thô', () => {
    for (const d of Object.values(DICTS)) for (const v of Object.values(d)) for (const f of forms(v)) expect(f).not.toMatch(/^[a-z]+(\.[a-z0-9_]+)+$/)
  })

  it('tên game giữ nguyên ở cả hai thứ tiếng, có khẩu hiệu tiếng Anh', () => {
    expect(tIn('vi', 'brand')).toBe('Cần Thủ')
    expect(tIn('en', 'brand')).toBe('Cần Thủ')
    expect(tIn('en', 'brand.tagline')).toMatch(/^[A-Z][a-z]/)
  })
})

describe('t(): tham số và số nhiều', () => {
  it('thay tham số; tham số thiếu thì để nguyên để dễ thấy', () => {
    expect(tIn('vi', 'store.locLocked', { loc: 'Hồ núi Mây', n: 4 })).toBe('Hồ núi Mây mở ở cấp 4.')
    expect(tIn('en', 'store.locLocked', { loc: 'Cloud Mountain Lake', n: 4 })).toBe('Cloud Mountain Lake opens at level 4.')
    expect(interpolate('{a} và {b}', { a: 1 })).toBe('1 và {b}')
  })

  it('số trong tham số được định dạng theo ngôn ngữ', () => {
    expect(tIn('vi', 'err.short', { n: 1700 })).toBe('Thiếu 1.700 xu.')
    expect(tIn('en', 'err.short', { n: 1700 })).toBe("You're 1,700 xu short.")
  })

  it('số nhiều tiếng Anh theo Intl.PluralRules; tiếng Việt một dạng', () => {
    expect(tIn('en', 'pick.hours', { n: 1 })).toBe('1 hour')
    expect(tIn('en', 'pick.hours', { n: 2 })).toBe('2 hours')
    expect(tIn('en', 'book.times', { n: 1 })).toBe('once')
    expect(tIn('en', 'book.times', { n: 3 })).toBe('3 times')
    expect(tIn('en', 'fmt.hours', { n: 1 })).toBe('1 hour')
    expect(tIn('en', 'fmt.hours', { n: 1.5 })).toBe('1.5 hours')
    expect(tIn('vi', 'pick.hours', { n: 1 })).toBe('1 tiếng')
    expect(tIn('vi', 'pick.hours', { n: 4 })).toBe('4 tiếng')
  })

  it('vé ghi thời gian thật: game nhanh gấp đôi nên vé 1 giờ = 30 phút', () => {
    expect([1, 2, 4].map(ticketLength)).toEqual(['30 phút', '1 tiếng', '2 tiếng'])
    expect(duration(90 * 60_000)).toBe('1,5 tiếng')
    expect(t('store.shiftPaid', { d: ticketLength(1), loc: 'X' })).toBe('Vào ca 30 phút ở X. Chúc câu tay!')
    setLang('en')
    expect([1, 2, 4].map(ticketLength)).toEqual(['30 min', '1 hour', '2 hours'])
    expect(`${ticketLength(1)} ${t('pick.ticketReal')}`).toBe('30 min (real time)')
    expect(t('store.shiftPaid', { d: ticketLength(4), loc: 'X' })).toBe('2 hours at X. Tight lines!')
  })

  it('đổi ngôn ngữ thì t() đổi theo', () => {
    expect(t('app.shop')).toBe('Cửa hàng')
    setLang('en')
    expect(t('app.shop')).toBe('Shop')
  })
})

describe('định dạng số theo ngôn ngữ', () => {
  it('tiếng Việt dấu phẩy thập phân, dấu chấm nghìn; tiếng Anh ngược lại', () => {
    expect(num(1234.5, { max: 1 }, 'vi')).toBe('1.234,5')
    expect(num(1234.5, { max: 1 }, 'en')).toBe('1,234.5')
    expect(num(0.25, { min: 2, max: 2 }, 'vi')).toBe('0,25')
  })

  it('xu và kg', () => {
    expect(xu(12500)).toBe('12.500 xu')
    expect(kg(1250)).toBe('1,25 kg')
    setLang('en')
    expect(xu(12500)).toBe('12,500 xu')
    expect(kg(1250)).toBe('1.25 kg')
  })
})

describe('nội dung có tiếng Anh cho mọi mục', () => {
  const VI_KEY: Record<string, string> = { name: 'nameVi', text: 'textVi', mood: 'moodVi' }
  /** mọi trường chữ tiếng Việt của một mục phải có bản tiếng Anh cùng số tham số, cùng độ dài mảng */
  const check = (label: string, item: Record<string, unknown> & { en: Record<string, unknown> }) => {
    expect(item.en, label).toBeTruthy()
    for (const [k, v] of Object.entries(item.en)) {
      const viv = item[VI_KEY[k] ?? k]
      if (k === 'scientific') continue
      expect(viv, `${label}.${k}`).toBeDefined()
      if (Array.isArray(v)) {
        expect(v.length, `${label}.${k}`).toBe((viv as unknown[]).length)
        for (const x of v) expect(String(x).trim(), `${label}.${k}`).not.toBe('')
      } else {
        expect(String(v).trim(), `${label}.${k}`).not.toBe('')
        expect(params(String(v)), `${label}.${k}`).toEqual(params(String(viv)))
      }
    }
    // và ngược lại: trường chữ tiếng Việt nào cũng có trong en
    for (const k of ['nameVi', 'textVi', 'moodVi', 'note', 'summary', 'facts', 'depth', 'floatTell', 'tag', 'tips']) {
      if (item[k] === undefined) continue
      const ek = Object.entries(VI_KEY).find(([, v]) => v === k)?.[0] ?? k
      expect(item.en[ek], `${label}: thiếu en.${ek}`).toBeDefined()
    }
  }
  type Item = Record<string, unknown> & { en: Record<string, unknown> }
  const all = (label: string, xs: readonly unknown[]) => xs.forEach((x, i) => check(`${label}[${i}]`, x as Item))

  it('loài, địa điểm, chỗ ngồi, hàng xóm, quán, mồi, đồ nghề, sinh vật, nhiệm vụ, thành tích, danh hiệu, đồ trang trí', () => {
    all('species', SPECIES)
    all('locations', LOCATIONS)
    for (const l of LOCATIONS) {
      all(`${l.id}.seats`, l.seats ?? [])
      all(`${l.id}.npcs`, l.npcs ?? [])
      if (l.stall) check(`${l.id}.stall`, l.stall as unknown as Item)
    }
    check('stall', STALL as unknown as Item)
    all('stall.items', STALL.items)
    all('bait.ingredients', BAIT.ingredients)
    all('bait.recipes', BAIT.recipes)
    all('gear.rigs', GEAR.rigs)
    all('gear.rods', GEAR.rods)
    all('gear.lines', GEAR.lines)
    all('gear.floats', GEAR.floats)
    all('gear.hooks', GEAR.hooks)
    all('creatures', CREATURES)
    all('quests', QUESTS.templates)
    all('achievements', ACHIEVEMENTS)
    for (const a of ACHIEVEMENTS) for (const tier of a.tiers) if (tier.title) check(`${a.id}.title`, tier.title as unknown as Item)
    all('cosmetics', COSMETICS)
  })

  it('mọi object có chữ tiếng Việt trong content/*.json đều có khối en (quét file thô, bắt cả mục schema quên)', () => {
    const dir = join(import.meta.dirname, '../../content')
    const walk = (v: unknown, path: string, out: string[]) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, out))
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>
        if (('nameVi' in o || 'textVi' in o || 'moodVi' in o || 'note' in o || 'summary' in o) && !('en' in o)) out.push(path)
        for (const [k, x] of Object.entries(o)) if (k !== 'en') walk(x, `${path}.${k}`, out)
      }
    }
    const missing: string[] = []
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) walk(JSON.parse(readFileSync(join(dir, f), 'utf8')), f, missing)
    expect(missing).toEqual([])
  })

  it('tc / nm đọc đúng trường theo ngôn ngữ', () => {
    const s = SPECIES.find((x) => x.id === 'chep')!
    expect(nm(s)).toBe('Chép')
    setLang('en')
    expect(nm(s)).toBe('Common carp')
    expect(tc(s, 'facts')).toEqual(s.en.facts)
    expect(tc(STALL, 'tips')).toEqual(STALL.en.tips)
  })
})

describe('ngôn ngữ mặc định', () => {
  it('theo navigator.language: vi* là tiếng Việt, còn lại tiếng Anh; không biết thì tiếng Việt', () => {
    expect(detectLang('vi')).toBe('vi')
    expect(detectLang('vi-VN')).toBe('vi')
    expect(detectLang('en-US')).toBe('en')
    expect(detectLang('fr-FR')).toBe('en')
    expect(detectLang('video')).toBe('en')
    expect(detectLang(undefined)).toBe('vi')
  })

  it('parsePrefs: lựa chọn đã lưu thắng, chưa lưu thì theo máy; bản lưu cũ không có lang vẫn đọc được', () => {
    expect(DEFAULT_PREFS.lang).toBe('vi')
    expect(parsePrefs(undefined, deviceDefaults({ coarse: false, language: 'en-US' })).lang).toBe('en')
    expect(parsePrefs(undefined, deviceDefaults({ coarse: false, language: 'vi-VN' })).lang).toBe('vi')
    expect(parsePrefs({ lang: 'vi' }, deviceDefaults({ coarse: false, language: 'en-GB' })).lang).toBe('vi')
    expect(parsePrefs({ lang: 'en' }, deviceDefaults({ coarse: false, language: 'vi' })).lang).toBe('en')
    expect(parsePrefs({ lang: 'de', quality: 'low' }, deviceDefaults({ coarse: false, language: 'en' }))).toMatchObject({ lang: 'en', quality: 'low' })
    expect(parsePrefs({ quality: 'low' }).lang).toBe('vi')
  })
})

describe('lỗi server dịch theo mã, không dùng câu server gửi', () => {
  it('mã đã biết, mã lạ, lỗi HTTP, mất mạng, lỗi bản trên máy', () => {
    setLang('en')
    expect(errorText(new ApiError(429, 'slow_down', 'Bạn thử quá nhiều lần. Đợi ít phút rồi thử lại.'))).toBe('Too many tries. Wait a few minutes and try again.')
    expect(errorText(new ApiError(418, 'teapot', 'Ấm trà'))).toBe('Something unexpected went wrong. Try again in a few minutes; your fish and progress are still saved on this device. (code teapot)')
    expect(errorText(new SyntaxError('Unexpected token < in JSON at position 0'))).toMatch(/Try again in a few minutes.*\(code SyntaxError\)$/)
    expect(errorText(new DOMException('full', 'QuotaExceededError'))).toMatch(/^The browser's storage is full/)
    expect(errorText(new ApiError(502, 'http_502', 'HTTP 502'))).toBe('The server replied with error 502.')
    expect(errorText(new TypeError('Failed to fetch'))).toBe("Can't reach the server.")
    expect(errorText(new NeedsServerError())).toMatch(/^Leaderboards need the server/)
    expect(errorText(new LocalOnlyError())).toMatch(/^This copy is saving on your device only/)
    setLang('vi')
    expect(errorText(new ApiError(429, 'slow_down', 'x'))).toBe('Bạn thử quá nhiều lần. Đợi ít phút rồi thử lại.')
  })

  it('mọi mã lỗi server trả về (server/app.ts, server/game.ts, server/names.ts) đều có bản dịch', () => {
    const src = ['app.ts', 'game.ts', 'names.ts'].map((f) => readFileSync(join(import.meta.dirname, '../../server', f), 'utf8')).join('\n')
    const codes = new Set([...src.matchAll(/(?:GameError\(|fail\(c, \d+, |return )'([a-z_]+)'/g)].map((m) => m[1]!))
    expect(codes.size).toBeGreaterThan(10)
    for (const c of codes) expect(Object.keys(vi), c).toContain(`apierr.${c}`)
  })
})
