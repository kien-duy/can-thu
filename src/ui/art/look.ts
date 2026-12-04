import type { WeatherLook } from '../../game/crossSection'
import { skyPhase } from '../../game/crossSection'
import { skyAt } from '../../sim/world'

/**
 * Ảnh bìa chỗ câu vẽ theo giờ và thời tiết của hồ, cùng nguồn với thanh trạng thái (`skyAt`, mốc ngày/chiều/đêm
 * như cảnh 3D và mặt cắt 2D). Hàm thuần: chỉ chọn trạng thái và bảng màu, phần vẽ ở `LocationArt.tsx`.
 */
export type ArtTime = 'day' | 'dusk' | 'night'
export type ArtWeather = 'fair' | 'cloudy' | 'rain' | 'fog'

/** Một kênh màu sau lọc: `slope * c + intercept` (feComponentTransfer kiểu linear). */
export type Channel = readonly [slope: number, intercept: number]
/** Bộ lọc phủ lên phong cảnh (không phủ trời): giảm bão hoà rồi chỉnh từng kênh. `null`: giữ nguyên màu gốc. */
export type Grade = { sat: number; r: Channel; g: Channel; b: Channel } | null

export interface ArtLook {
  time: ArtTime
  weather: ArtWeather
  /** Thứ treo trên trời: mặt trời cao, mặt trời thấp sát chân trời, trăng, hoặc không thấy gì (mây che). */
  orb: 'sun' | 'low-sun' | 'moon' | 'none'
  stars: boolean
  /** Số vệt mưa (0: không mưa). Giông thì dày hơn. */
  rain: number
  /** Đèn ở chòi, thuyền, nhà ven sông: chỉ thắp khi trời tối. */
  lamps: boolean
  /** Màu mây; `null`: không vẽ mây. */
  cloud: { top: string; base: string } | null
  /** Màu trời (trên, sát chân trời); `null`: dùng màu trời riêng của từng cảnh (ban ngày nắng). */
  sky: readonly [string, string] | null
  grade: Grade
}

const WEATHER: Record<ReturnType<typeof skyAt>, ArtWeather> = {
  sunny: 'fair',
  clear: 'fair',
  cloudy: 'cloudy',
  rain: 'rain',
  storm: 'rain',
  fog: 'fog',
}

export function artLook(hour: number, kind: WeatherLook): ArtLook {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  const time = skyPhase(h)
  const weather = WEATHER[skyAt(kind === 'flood' ? 'rain' : kind, h)]
  const fair = weather === 'fair'
  const night = time === 'night'
  // mưa lũ (Sông Amazon): mưa nặng hạt, dày nhất
  const rain = weather === 'rain' ? (kind === 'flood' ? 34 : kind === 'storm' ? 26 : 16) : 0
  return {
    time,
    weather,
    orb: !fair ? (night && weather === 'cloudy' ? 'moon' : 'none') : night ? 'moon' : time === 'dusk' ? 'low-sun' : 'sun',
    stars: night && fair,
    rain,
    lamps: night || (time === 'dusk' && !fair),
    cloud: cloudOf(time, weather),
    sky: skyOf(time, weather),
    grade: gradeOf(time, weather),
  }
}

function cloudOf(time: ArtTime, weather: ArtWeather): ArtLook['cloud'] {
  if (weather === 'fog') return null
  if (time === 'night') return weather === 'fair' ? null : { top: '#3a454d', base: '#2a333a' }
  if (weather === 'fair') return time === 'dusk' ? { top: '#f9dcc4', base: '#eab79a' } : { top: '#ffffff', base: '#e7eef2' }
  if (weather === 'rain') return { top: '#9aa4a9', base: '#7f8a90' }
  return time === 'dusk' ? { top: '#b7b0a8', base: '#9b958f' } : { top: '#d5dadc', base: '#b8c0c4' }
}

function skyOf(time: ArtTime, weather: ArtWeather): ArtLook['sky'] {
  if (time === 'night') return weather === 'fair' ? ['#0b1620', '#24384a'] : ['#141c22', '#2c353b']
  if (weather === 'fog') return time === 'dusk' ? ['#a9a8a3', '#d3cfc4'] : ['#c4c9c6', '#e4e5de']
  if (time === 'dusk') return weather === 'fair' ? ['#d9865c', '#f6d29a'] : ['#8a8f96', '#b9b5a8']
  if (weather === 'rain') return ['#8e9aa0', '#c1c6c2']
  if (weather === 'cloudy') return ['#a9b4b8', '#d4d7cf']
  return null
}

function gradeOf(time: ArtTime, weather: ArtWeather): Grade {
  const fair = weather === 'fair'
  if (time === 'night') return fair ? { sat: 0.5, r: [0.3, 0], g: [0.36, 0.01], b: [0.52, 0.05] } : { sat: 0.4, r: [0.25, 0], g: [0.28, 0], b: [0.34, 0.02] }
  if (time === 'dusk') return fair ? { sat: 0.95, r: [1, 0.06], g: [0.84, 0.02], b: [0.66, 0] } : { sat: 0.55, r: [0.8, 0.02], g: [0.77, 0.02], b: [0.77, 0.02] }
  if (weather === 'fog') return { sat: 0.45, r: [0.7, 0.24], g: [0.7, 0.25], b: [0.7, 0.25] }
  if (weather === 'rain') return { sat: 0.55, r: [0.78, 0], g: [0.82, 0], b: [0.88, 0.01] }
  if (weather === 'cloudy') return { sat: 0.72, r: [0.9, 0], g: [0.92, 0], b: [0.95, 0.01] }
  return null
}
