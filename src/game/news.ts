/**
 * Tin chợ cá mỗi ngày ("Báo Chợ Cá"): 1–3 tin, rút tất định theo ngày như nhiệm vụ ngày (game/quests.ts), nên máy
 * khách và server ra cùng một bộ. Mỗi tin làm giá một loài (hay một nhóm loài thường gặp) lên hoặc xuống ở mọi hồ,
 * có tin làm loài đó cắn nhiều hơn chút. Mẫu tin: content/news.json.
 *
 * Ngày của giá: giá bán một con theo tin của ngày BẮT ĐẦU ca (`dayKey(session.startedAt)`), không theo lúc bán. Ca
 * qua nửa đêm vẫn giữ giá của hôm mở ca, để giá trên bảng "Hết ca" khớp với tờ báo người chơi đọc lúc vào ca, và
 * server (chỉ biết giờ mở ca) tính được cùng số. Ngoài ca (bảng "Giá cá ở đây", tờ báo ở màn chọn chỗ): ngày hôm nay.
 * Ngày tính theo giờ của máy người chơi, như nhiệm vụ ngày. Server không biết múi giờ của máy, nên lấy hệ số cao nhất
 * trong các ngày có thể ứng với giờ mở ca ở mọi múi giờ (`maxPriceMulAt`): người chơi thật không bao giờ bị chặn xu.
 *
 * Hàm thuần, chỉ đọc content/. src/sim không đọc ngày: hệ số cắn đi vào Setup.biteMul (game/player.ts setupFor).
 */
import { NEWS, type NewsTemplate } from '../content'
import { createRng } from '../sim/rng'

export type NewsItem = NewsTemplate

/** Ngày lịch "YYYY-MM-DD" của thời điểm `ms`, theo giờ máy (hoặc múi giờ `timeZone`). Giống dayKey của nhiệm vụ ngày. */
export function dayKey(ms: number, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', timeZone ? { timeZone } : undefined).format(ms)
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const monthOf = (day: string) => Number(day.slice(5, 7))

const cache = new Map<string, NewsItem[]>()

/**
 * Tin của ngày `day` ("YYYY-MM-DD"): perDay[0]..perDay[1] tin, bốc không lặp trong các mẫu hợp tháng. Hai tin trong
 * một ngày không đụng cùng một loài, nên hệ số không chồng nhau.
 */
export function newsFor(day: string): NewsItem[] {
  const hit = cache.get(day)
  if (hit) return hit
  const rng = createRng(hash(`news:${day}`))
  const [lo, hi] = NEWS.perDay
  const n = lo + Math.floor(rng() * (hi - lo + 1))
  const month = monthOf(day)
  const pool = NEWS.templates.filter((t) => !t.months || t.months.includes(month))
  const taken = new Set<string>()
  const picked: NewsItem[] = []
  while (picked.length < n && pool.length > 0) {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0]!
    if (t.species.some((s) => taken.has(s))) continue
    for (const s of t.species) taken.add(s)
    picked.push(t)
  }
  if (cache.size > 400) cache.clear()
  cache.set(day, picked)
  return picked
}

/** Hệ số giá bán của loài trong ngày `day` theo tin (1 = không có tin, hoặc không biết ngày). */
export function priceMulOf(speciesId: string, day?: string): number {
  if (!day) return 1
  return newsFor(day).find((t) => t.species.includes(speciesId))?.priceMul ?? 1
}

/** Hệ số cắn theo tin trong ngày `day`: chỉ các loài có tin kèm biteMul. Đưa vào Setup.biteMul. */
export function biteMulsOf(day?: string): Record<string, number> {
  const out: Record<string, number> = {}
  if (!day) return out
  for (const t of newsFor(day)) if (t.biteMul) for (const s of t.species) out[s] = t.biteMul
  return out
}

/** Mọi ngày lịch mà thời điểm `ms` có thể rơi vào, ở các múi giờ UTC−12 tới UTC+14 (thường hai ngày). */
export function dayKeysAt(ms: number): string[] {
  const out = new Set<string>()
  for (let h = -12; h <= 14; h++) out.add(new Date(ms + h * 3_600_000).toISOString().slice(0, 10))
  return [...out]
}

/** Hệ số giá cao nhất của loài ở các ngày có thể ứng với `ms` (server dùng cho trần xu mỗi ca, xem server/game.ts). */
export function maxPriceMulAt(speciesId: string, ms: number): number {
  return Math.max(...dayKeysAt(ms).map((d) => priceMulOf(speciesId, d)))
}

/** Số báo: số 1 ra ngày 3/8/2026, mỗi ngày một số. */
const FIRST_ISSUE = Date.UTC(2026, 7, 3)
const utcOf = (day: string) => Date.UTC(Number(day.slice(0, 4)), monthOf(day) - 1, Number(day.slice(8, 10)))
export function issueNo(day: string): number {
  return Math.round((utcOf(day) - FIRST_ISSUE) / 86_400_000) + 1
}

/** Thứ trong tuần của ngày (0 = Chủ nhật), không phụ thuộc múi giờ của máy. */
export function weekdayOf(day: string): number {
  return new Date(utcOf(day)).getUTCDay()
}
