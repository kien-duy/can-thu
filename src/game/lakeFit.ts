/**
 * Hồ hợp cỡ cá nào, cần nào: chữ cho màn chọn hồ ("Cá 3–15 kg · cần 5–10H") và lời nhắc khi cần đang lắp không hợp hồ.
 * Chỉ gợi ý, không bao giờ chặn (chủ dự án chốt 2026-12-03). Số liệu đọc từ content/locations.json (`rodH`, khoảng cân
 * riêng của hồ) và sim/rodFit.ts.
 */
import { type Location, type Rod, speciesOf } from '../content'
import { nm, num, t } from '../i18n'
import { weightRange } from '../sim/bite'
import { rodSuits } from '../sim/rodFit'

/** Khoảng cân (g) của cá thường gặp ở hồ: nhỏ nhất của mọi loài thường, lớn nhất của cỡ thường (chưa tính con khủng). */
export function lakeSizeG(loc: Location): { lo: number; hi: number } {
  // hồ ghi sẵn khoảng cân (Sông Amazon: có piranha nhỏ lẫn quái vật 150 kg, tính theo cỡ cá thường thì sai lệch)
  if (loc.fishRangeG) return { lo: loc.fishRangeG[0], hi: loc.fishRangeG[1] }
  const common = loc.species.filter((e) => speciesOf(e.id).rarity === 'common')
  const ranges = (common.length ? common : loc.species).map((e) => weightRange(speciesOf(e.id), e))
  return { lo: Math.min(...ranges.map((r) => r.min)), hi: Math.max(...ranges.map((r) => r.max)) }
}

const kgRound = (g: number) => num(Math.round(g / 1000))

/** "Cá 3–15 kg", "Cá dưới 3 kg"; hồ không ghi cần nên dùng (sông) là hồ đủ cỡ: "Cá đủ cỡ, hiếm khi rất to". */
export function lakeFishText(loc: Location): string {
  if (!loc.rodH) return t('pick.fishAny')
  const { lo, hi } = lakeSizeG(loc)
  return lo < 1000 ? t('pick.fishUnder', { kg: kgRound(hi) }) : t('pick.fishRange', { lo: kgRound(lo), hi: kgRound(hi) })
}

/** "cần 5–10H", "cần dưới 5H", "cần nào cũng được". */
export function lakeRodText(loc: Location): string {
  const r = loc.rodH
  if (!r) return t('pick.rodAny')
  return r[0] <= 1 ? t('pick.rodUnder', { n: r[1] + 1 }) : t('pick.rodRange', { lo: r[0], hi: r[1] })
}

/** "Cá 3–15 kg · cần 5–10H" */
export const lakeFitText = (loc: Location): string => t('pick.fit', { fish: lakeFishText(loc), rod: lakeRodText(loc) })

/** Tên cần kèm độ H: "Cần tre 3m6 · 3H". */
export const rodTitle = (rod: Rod): string => t('gear.rodTitle', { name: nm(rod), h: rod.ratingH })

/**
 * Lời nhắc ngắn khi cần đang lắp không hợp hồ: yếu (cá ở đây to quá, dễ gãy cần, đứt thẻo) hay cứng (cá nhỏ, phao báo
 * yếu, dễ tuột cá). Hợp thì null.
 */
export function rodNote(rod: Rod, loc: Location): string | null {
  const v = rodSuits(rod.ratingH, loc.rodH)
  if (v === 'ok') return null
  return t(v === 'weak' ? 'gear.rodWeak' : 'gear.rodStiff', { h: rod.ratingH, loc: nm(loc), rod: lakeRodText(loc) })
}
