/** Định dạng số, xu, kg, giờ theo ngôn ngữ đang dùng (Intl). Tiếng Việt dấu phẩy thập phân, tiếng Anh dấu chấm. */
import { ticketMs } from '../sim/speed'
import { getLang, localeTag, num, t } from './core'

/** "1.234 xu" / "1,234 xu" */
export const xu = (n: number): string => t('fmt.xu', { n: num(n, { max: 0 }) })

/** Cân nặng (g) ra số kg, chưa kèm đơn vị: mặc định 2 chữ số thập phân. */
export const kgNum = (g: number, digits = 2): string => num(g / 1000, { min: digits, max: digits })
/** Cân nặng (g) ra số kg, tối đa `max` chữ số thập phân (bỏ số 0 thừa). */
export const kgShort = (g: number, max = 1): string => num(g / 1000, { max })
/** "1,25 kg" / "1.25 kg" */
export const kg = (g: number, digits = 2): string => t('fmt.kg', { v: kgNum(g, digits) })
/** Độ dài thời gian thật (ms, làm tròn tới phút): "30 phút" / "30 min", "2 tiếng" / "2 hours", "1,5 tiếng". */
export function duration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return t('fmt.minutes', { n: m })
  return t('fmt.hours', { n: Math.round(m / 6) / 10 })
}
/** Vé `hours` giờ kéo dài bao lâu ngoài đời (game nhanh gấp GAME_SPEED, sim/speed.ts): vé 1 giờ = "30 phút". */
export const ticketLength = (hours: number): string => duration(ticketMs(hours))
/** Độ sâu (cm) ra mét, không kèm đơn vị: "1,8" / "1.8". */
export const metres = (cm: number): string => num(cm / 100, { max: 2 })

const dtf = new Map<string, Intl.DateTimeFormat>()
/** Intl.DateTimeFormat theo ngôn ngữ đang dùng, có cache. */
export function dateFmt(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const lang = getLang()
  const k = lang + JSON.stringify(opts)
  let f = dtf.get(k)
  if (!f) dtf.set(k, (f = new Intl.DateTimeFormat(localeTag(lang), opts)))
  return f
}

/** "14:05" theo múi giờ cho trước. */
export const clock = (ms: number, timeZone?: string): string => dateFmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(ms)
/** Ngày giờ ngắn. */
export const dateTime = (ms: number, timeZone?: string): string => dateFmt({ dateStyle: 'short', timeStyle: 'short', timeZone }).format(ms)
/** Ngày ngắn. */
export const shortDate = (ms: number, timeZone?: string): string => dateFmt({ dateStyle: 'short', timeZone }).format(ms)
