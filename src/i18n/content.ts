/**
 * Chữ trong nội dung game (content/*.json). Mỗi mục có chữ tiếng Việt ở trường gốc (`nameVi`, `note`...) và một khối
 * `en` song song cùng tên trường bỏ hậu tố Vi (`nameVi` → `en.name`, `textVi` → `en.text`, `moodVi` → `en.mood`).
 * Schema zod bắt buộc có khối `en` (src/content/index.ts), nên thiếu bản dịch là lỗi lúc nạp nội dung.
 */
import { getLang } from './core'

const VI_FIELD: Record<string, string> = { name: 'nameVi', text: 'textVi', mood: 'moodVi' }

type HasEn = { en: object }

/** Chữ của một trường nội dung theo ngôn ngữ đang dùng: `tc(species, 'summary')`. */
export function tc<T extends HasEn, K extends keyof T['en'] & string>(item: T, key: K): T['en'][K] {
  if (getLang() === 'en') return (item.en as T['en'])[key]
  return (item as unknown as Record<string, T['en'][K]>)[VI_FIELD[key] ?? key]!
}

/** Tên của một mục nội dung (loài, hồ, chỗ ngồi, đồ nghề...). */
export const nm = (item: { nameVi: string; en: { name: string } }): string => (getLang() === 'en' ? item.en.name : item.nameVi)
