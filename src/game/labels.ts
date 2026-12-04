/** Nhãn hiển thị cho giờ, buổi, thời tiết, chỗ ngồi: theo ngôn ngữ đang dùng (sim chỉ giữ phần tính toán). */
import { BAIT, type Seat, SPECIES, type Species } from '../content'
import type { Weather } from '../data/types'
import { clock, dateTime, metres, nm, num, t, tIn } from '../i18n'
import { airTempAt, DEVICE_TZ, type SkyLook, skyAt } from '../sim/world'

export const clockLabel = (ms: number, timeZone = DEVICE_TZ): string => clock(ms, timeZone)
export const dateTimeLabel = (ms: number, timeZone = DEVICE_TZ): string => dateTime(ms, timeZone)

export function dayPart(hour: number): string {
  if (hour < 5) return t('day.night')
  if (hour < 8) return t('day.dawn')
  if (hour < 11) return t('day.morning')
  if (hour < 14) return t('day.noon')
  if (hour < 17) return t('day.afternoon')
  if (hour < 19) return t('day.dusk')
  return t('day.evening')
}

export function weatherLabel(kind: SkyLook): string {
  switch (kind) {
    case 'clear':
      return t('weather.clear')
    case 'sunny':
      return t('weather.sunny')
    case 'cloudy':
      return t('weather.cloudy')
    case 'rain':
      return t('weather.rain')
    case 'storm':
      return t('weather.storm')
    case 'fog':
      return t('weather.fog')
  }
}

/** Trời và nhiệt độ không khí đúng với giờ đang xem (ngày nắng thì đêm là "trời quang", đêm mát hơn trưa). */
export function weatherNow(w: Pick<Weather, 'kind' | 'tempC' | 'flood'>, hour: number): { sky: string; air: string } {
  // ngày lũ (Sông Amazon, Weather.flood): mưa cả ngày, ghi rõ "Mưa lũ" thay cho "Mưa"
  return { sky: w.flood ? t('weather.flood') : weatherLabel(skyAt(w.kind, hour)), air: num(airTempAt(w, hour), { max: 1 }) }
}

/** Mô tả ngắn tác dụng của chỗ ngồi, cho sơ đồ hồ. */
export function seatSummary(seat: Seat): string {
  const parts = [t('seat.depth', { m: metres(seat.bottomDepthCm) })]
  if (seat.waitMul < 0.99) parts.push(seat.waitMul < 0.95 ? t('seat.faster') : t('seat.bitFaster'))
  else if (seat.waitMul > 1.01) parts.push(seat.waitMul > 1.08 ? t('seat.slower') : t('seat.bitSlower'))
  if (seat.shadeC) parts.push(t('seat.shade', { c: num(seat.shadeC, { max: 1 }) }))
  return parts.join(' · ')
}

/** Tên chậu tự trộn lưu trong bản lưu (luôn tiếng Việt, để bản lưu không đổi theo ngôn ngữ). */
export const CUSTOM_BOWL_VI = tIn('vi', 'bowl.custom')

/** Tên chậu trộn theo bài mẫu ("Tự động trộn", game/recipes.ts templateMix), lưu tiếng Việt như CUSTOM_BOWL_VI. */
export const templateBowlVi = (s: Species): string => tIn('vi', 'bowl.template', { fish: s.nameVi })

/** Tên chậu mồi: bản lưu giữ tên bài tiếng Việt; bài có trong content thì hiện theo ngôn ngữ đang dùng. */
export function bowlLabel(label: string): string {
  const r = BAIT.recipes.find((x) => x.nameVi === label || x.en.name === label)
  if (r) return nm(r)
  if (label === CUSTOM_BOWL_VI) return t('bowl.custom')
  const s = SPECIES.find((x) => templateBowlVi(x) === label)
  if (s) return t('bowl.template', { fish: nm(s) })
  return label
}
