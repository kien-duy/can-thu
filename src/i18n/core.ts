/**
 * Chuỗi hiển thị: `t(key, params)` tra trong từ điển của ngôn ngữ đang dùng (vi.ts là gốc, en.ts phải đủ khoá).
 * - `{ten}` trong chuỗi được thay bằng params.ten; số được định dạng theo ngôn ngữ (1.234 / 1,234).
 * - Khoá số nhiều: giá trị là { one?, other }, chọn theo params.n bằng Intl.PluralRules (tiếng Việt chỉ có 'other').
 * - React: `useT()` trả về `t` và vẽ lại khi đổi ngôn ngữ.
 * Không dùng thư viện: vài chục dòng là đủ, có kiểu chặt (thiếu khoá hoặc thiếu tham số là lỗi typecheck).
 */
import { useSyncExternalStore } from 'react'
import { en } from './en'
import { vi } from './vi'

export type Lang = 'vi' | 'en'
export const LANGS: readonly Lang[] = ['vi', 'en']

export type Plural = { one?: string; other: string }
export type Leaf = string | Plural
export type Key = keyof typeof vi
/** Từ điển của một ngôn ngữ: đủ mọi khoá của vi.ts, cùng dạng (chuỗi hay số nhiều). */
export type Dict = { [K in Key]: (typeof vi)[K] extends string ? string : Plural }

type Src<K extends Key> = (typeof vi)[K] extends { other: infer O } ? O : (typeof vi)[K]
type Names<S> = S extends `${string}{${infer P}}${infer R}` ? P | Names<R> : never
export type ParamName<K extends Key> = Names<Src<K>>
type Value = string | number
export type Params<K extends Key> = [ParamName<K>] extends [never] ? [params?: Record<string, Value>] : [params: Record<ParamName<K>, Value>]

export const DICTS: Record<Lang, Dict> = { vi, en }

let current: Lang = 'vi'
const listeners = new Set<() => void>()

export const getLang = (): Lang => current

/** Đổi ngôn ngữ: cập nhật `<html lang>` và vẽ lại mọi component dùng useT(). */
export function setLang(lang: Lang): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang
  if (lang === current) return
  current = lang
  for (const l of listeners) l()
}

/** Chọn ngôn ngữ theo trình duyệt: `vi`, `vi-VN`... là tiếng Việt, còn lại là tiếng Anh. Không biết thì tiếng Việt. */
export function detectLang(navLang: string | undefined | null): Lang {
  if (!navLang) return 'vi'
  return /^vi\b/i.test(navLang) ? 'vi' : 'en'
}

export const isLang = (v: unknown): v is Lang => v === 'vi' || v === 'en'

export const localeTag = (lang: Lang = current) => (lang === 'vi' ? 'vi-VN' : 'en-GB')

const numFmt = new Map<string, Intl.NumberFormat>()
/** Định dạng số theo ngôn ngữ: vi "1.234,5", en "1,234.5". */
export function num(n: number, opts: { min?: number; max?: number } = {}, lang: Lang = current): string {
  const min = opts.min ?? 0
  const max = Math.max(min, opts.max ?? 2)
  const k = `${lang}:${min}:${max}`
  let f = numFmt.get(k)
  if (!f) numFmt.set(k, (f = new Intl.NumberFormat(localeTag(lang), { minimumFractionDigits: min, maximumFractionDigits: max })))
  return f.format(n)
}

const plurals = new Map<Lang, Intl.PluralRules>()
function pluralOf(lang: Lang, n: number): 'one' | 'other' {
  let p = plurals.get(lang)
  if (!p) plurals.set(lang, (p = new Intl.PluralRules(localeTag(lang))))
  return p.select(n) === 'one' ? 'one' : 'other'
}

/** Thay `{ten}` trong chuỗi. Tham số thiếu thì để nguyên `{ten}` (dễ thấy khi thử). */
export function interpolate(s: string, params: Record<string, Value> | undefined, lang: Lang = current): string {
  if (!params) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = params[k]
    if (v === undefined) return m
    return typeof v === 'number' ? num(v, {}, lang) : v
  })
}

/** Tra chuỗi trong một ngôn ngữ cụ thể (test, hoặc khi cần cả hai). */
export function tIn<K extends Key>(lang: Lang, key: K, ...[params]: Params<K>): string {
  const leaf: Leaf | undefined = (DICTS[lang] as Record<string, Leaf>)[key] ?? (vi as Record<string, Leaf>)[key]
  if (leaf === undefined) return key
  if (typeof leaf === 'string') return interpolate(leaf, params, lang)
  const n = Number((params as Record<string, Value> | undefined)?.n ?? 0)
  const form = pluralOf(lang, n) === 'one' ? (leaf.one ?? leaf.other) : leaf.other
  return interpolate(form, params, lang)
}

export function t<K extends Key>(key: K, ...params: Params<K>): string {
  return tIn(current, key, ...params)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Ngôn ngữ đang dùng; component vẽ lại khi đổi. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang)
}

/** `const t = useT()`: như `t` nhưng component vẽ lại khi đổi ngôn ngữ. */
export function useT(): typeof t {
  useLang()
  return t
}

