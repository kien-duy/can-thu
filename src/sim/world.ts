import type { Location } from '../content'
import type { Weather, WeatherKind } from '../data/types'
import { between, createRng, weighted } from './rng'

/** Múi giờ của thiết bị: "giờ thật" của game là giờ trên máy người chơi. */
export const DEVICE_TZ: string = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh'
  } catch {
    return 'Asia/Ho_Chi_Minh'
  }
})()

/** Giờ địa phương (0–23) theo múi giờ của người chơi. Đồng hồ game = đồng hồ thật. */
export function localHour(ms: number, timeZone = DEVICE_TZ): number {
  const h = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(ms)
  return Number(h) % 24
}

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Thời tiết của một ngày ở một địa điểm: tất định theo (ngày, địa điểm), ai mở game hôm đó cũng thấy giống nhau. */
export function weatherFor(ms: number, loc: Location, timeZone = DEVICE_TZ): Weather {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone }).format(ms) // yyyy-mm-dd
  const rng = createRng(hashString(`${day}:${loc.id}`))
  const kind = weighted<WeatherKind>(rng, [
    { item: 'sunny', weight: 5 },
    { item: 'cloudy', weight: 3 },
    { item: 'rain', weight: 1.5 },
    { item: 'fog', weight: 0.5 },
  ])
  const tempC = Math.round(between(rng, kind === 'rain' ? 22 : 25, kind === 'sunny' ? 34 : 30))
  const w: Weather = {
    kind,
    tempC,
    windMs: Math.round(between(rng, 0.5, 4.5) * 10) / 10,
    waterTempC: Math.round((tempC - between(rng, 1, 3)) * 10) / 10,
  }
  return loc.flood && isFloodDay(day, loc.id, loc.flood.chance) ? floodOf(w) : w
}

/**
 * Ngày mưa lũ mùa nước (hồ có `flood`): rút từ một dòng số riêng theo (ngày, địa điểm), nên thời tiết của các hồ khác
 * và các ngày không lũ ra y như trước khi có lũ.
 */
export function isFloodDay(day: string, locId: string, chance: number): boolean {
  return createRng(hashString(`${day}:${locId}:flood`))() < chance
}

/** Ngày lũ: trời mưa (cảnh, icon dùng lại mưa), nóng ẩm hơn chút, nước sông đục ngầu. */
function floodOf(w: Weather): Weather {
  const tempC = Math.min(w.tempC, 30)
  return { ...w, kind: 'rain', tempC, waterTempC: Math.round((tempC - 1.5) * 10) / 10, flood: true }
}

/** Đêm theo đồng hồ game (19h–5h), cùng mốc với cảnh 3D và mặt cắt 2D (`skyPhase` ở `src/game/crossSection.ts`). */
export function isNightHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24
  return h < 5 || h >= 19
}

/** Trời nhìn thấy lúc này. Ngày "nắng" thì ban đêm là "trời quang". Chỉ để hiển thị: sim vẫn dùng `Weather.kind`. */
export type SkyLook = WeatherKind | 'clear'

export function skyAt(kind: WeatherKind, hour: number): SkyLook {
  return kind === 'sunny' && isNightHour(hour) ? 'clear' : kind
}

/** Chênh lệch ngày đêm của nhiệt độ không khí (°C): trời nắng chênh nhiều, mưa chênh ít. */
const AIR_SWING_C: Record<WeatherKind, number> = { sunny: 8, cloudy: 5, fog: 5, rain: 3, storm: 4 }
const AIR_LOW_HOUR = 5
const AIR_PEAK_HOUR = 14

/**
 * Nhiệt độ không khí lúc `hour` (0–24, lẻ cũng được), chỉ để hiển thị. `tempC` của ngày là nhiệt độ cao nhất,
 * lúc 14h; thấp nhất lúc 5h sáng (thấp hơn `AIR_SWING_C` độ); giữa hai mốc đi theo nửa chu kỳ cosin.
 * Sim không dùng nhiệt độ không khí (cá cắn theo `waterTempC`), nên hàm này không đổi gì của sim.
 */
export function airTempAt(w: Pick<Weather, 'kind' | 'tempC'>, hour: number): number {
  const h = ((hour % 24) + 24) % 24
  const rising = h >= AIR_LOW_HOUR && h <= AIR_PEAK_HOUR
  const fallLen = 24 - (AIR_PEAK_HOUR - AIR_LOW_HOUR)
  // x: 0 ở lúc mát nhất, 1 ở lúc nóng nhất
  const x = rising ? (h - AIR_LOW_HOUR) / (AIR_PEAK_HOUR - AIR_LOW_HOUR) : 1 - ((h - AIR_PEAK_HOUR + 24) % 24) / fallLen
  const k = (1 - Math.cos(Math.PI * x)) / 2
  return Math.round(w.tempC - AIR_SWING_C[w.kind] * (1 - k))
}
