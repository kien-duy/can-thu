import { anglerPreset, fovFor, orbitLook, orbitPosition } from '../game/camera'
import type { WeatherLook } from '../game/crossSection'
import type { Paint } from '../game/crossSectionScenery'
import { skyPalette, type SkyPalette } from './scene3d/backdrop'
import type { Theme } from './scene3d/layout'
import { mixHex, sceneColour, STOOL_RED } from './scene3d/people'
import { stallFor, TARP_COLOUR } from './scene3d/stall'
import { type SeatKind, seatPose, toView } from './scene3d/terrain'

/**
 * Màu cảnh vật của mặt cắt 2D (game/crossSectionScenery.ts) theo địa điểm, giờ và thời tiết. Hàm thuần.
 *
 * Màu gốc chép từ cảnh 3D (mỗi dòng ghi nguồn) và pha như cảnh 3D: trời, sương, ánh nắng lấy thẳng từ `skyPalette`
 * (scene3d/backdrop.ts, cùng bảng màu cảnh 3D dùng); vật xa pha dần vào màu chân trời theo khoảng cách như sương
 * tuyến tính của three (fogNear..fogFar); mọi màu pha nhẹ về tông chung của cảnh như `sceneColour` (scene3d/people.ts).
 * Không sửa gì của cảnh 3D: chỗ nào cảnh 3D để màu trong file dựng hình (có import three) thì chép số sang đây.
 */

/** Màu gốc theo tên. Màu riêng từng địa điểm (lá cây, mặt đất) ở BY_THEME, đè lên bảng chung. */
const BASE: Record<Paint, string> = {
  // backdrop.ts: lớp núi xa (trung bình màu chân và đỉnh), đồi xa, sườn thông, thác, mây vắt núi
  range3: '#919fab',
  range2: '#758a96',
  range1: '#56726a',
  hills2: '#879daa',
  hills: '#6d8872',
  slope: '#41643f',
  slopePine: '#2f5233',
  waterfall: '#e3eef0',
  cloudBand: '#eef2f3',
  // backdrop.ts tubeHouse: tường nhà ống, mái tôn, mái ngói, bồn inox, ban công; tháp nước
  houseA: '#e9d8a6',
  houseB: '#cfe3d0',
  houseC: '#f1c9b8',
  houseD: '#e8e4da',
  houseE: '#bcd3e0',
  roofTin: '#7f97a8',
  roofRed: '#b35a3c',
  roofBlue: '#5f7f8f',
  tank: '#c9ccd0',
  balcony: '#5d6466',
  window: '#5d6466',
  tower: '#a9a59c',
  // backdrop.ts powerLine, backdrop3d.tsx dây điện
  pole: '#8d8a84',
  wire: '#3a3a38',
  // backdrop.ts villageHouse, mái đình, cây đa đầu đình
  villageWall: '#d9cdb5',
  villageRoof: '#a8543a',
  dinhWall: '#c7b28c',
  dinhRoof: '#6f3a2c',
  banyan: '#3f6b3a',
  // backdrop.ts roundTree (tán cây tròn), thân cây kit.tsx woodBark
  leafA: '#4f7d43',
  leafB: '#3f6b3a',
  leafC: '#5b8a48',
  leafD: '#46733d',
  leafE: '#6a9150',
  trunk: '#5b4630',
  // backdrop.ts pine
  pineA: '#2f5233',
  pineB: '#3d6440',
  pineC: '#34573a',
  pineD: '#456b45',
  // backdrop.ts bamboo, palm; Scene3D.tsx khóm tre dự phòng
  bamboo: '#6f8a3a',
  bambooNode: '#4f6428',
  bambooLeafA: '#7fa04a',
  bambooLeafB: '#5f8a3a',
  palmTrunk: '#6b5a40',
  palmLeaf: '#55803a',
  // kit.tsx: rock_tallA, stone
  crag: '#5a5c56',
  rock: '#8a8c86',
  // Scene3D.tsx GROUND (màu đất từng hồ, ở BY_THEME), kit.tsx grass, plant_bush
  ground: '#6f8f4e',
  bankFace: '#3f5a33',
  grass: '#5a8243',
  bush: '#4a7a3e',
  // Scene3D.tsx ô dù: tán, cán, đèn lồng
  umbrellaA: '#2f7a8a',
  umbrellaB: '#c2410c',
  umbrellaC: '#3f6b3a',
  umbrellaD: '#d9a441',
  umbrellaPole: '#444444',
  lantern: '#d23a2a',
  // stall.ts TARP_COLOUR (ở BY_THEME), stall3d.tsx cột, ghế; kit.tsx tủ kính, bàn
  tarp: '#2f6fa8',
  tarpEdge: '#2f6fa8',
  stallPole: '#8a8a84',
  counter: '#4a4038',
  glass: '#b0b8bc',
  table: '#8a6a48',
  stoolRed: STOOL_RED,
  stoolBlue: '#2f6fa8',
  // kit.tsx lily, colorRed (bông sen), plant_flatTall (lau)
  lily: '#4f8a46',
  lotus: '#e89ab0',
  reed: '#8a9a4a',
  // backdrop.ts amazon (vòm rừng, cây vượt tán), terrain THEME amazon (nước nâu đục)
  canopy: '#4a6a50',
  jungleA: '#2f5a34',
  jungleB: '#3a6b3a',
  jungleC: '#28502f',
  vine: '#3f6b2e',
  floodWater: '#7a6440',
  hi: '#ffffff',
  lo: '#000000',
}

/** Scene3D.tsx GROUND (mặt đất), kit.tsx PALETTE (lá, cỏ), stall.ts TARP_COLOUR. */
const BY_THEME: Record<Theme, Partial<Record<Paint, string>>> = {
  fee_pond: { ground: '#6f8f4e', grass: '#5a8243', bush: '#4a7a3e', tarp: TARP_COLOUR.fee_pond },
  river: { ground: '#6b8f45', grass: '#6b8f3a', bush: '#567f38', tarp: TARP_COLOUR.river },
  mountain: { ground: '#3f6b3a', grass: '#4f7444', bush: '#33593a', bankFace: '#2f4a2e', tarp: TARP_COLOUR.mountain },
  lotus: { ground: '#6a9048', grass: '#5f8a40', bush: '#4a7a3e', tarp: TARP_COLOUR.lotus },
  quarry: { ground: '#6f7268', grass: '#5e6e4c', bush: '#4a5a40', bankFace: '#55574f', tarp: TARP_COLOUR.quarry },
  amazon: { ground: '#4f6a34', grass: '#4a7a36', bush: '#2f5a30', bankFace: '#4a3a26', tarp: TARP_COLOUR.amazon },
}

/** Không pha sương, không nhuộm ánh sáng: phủ sáng / tối của khối low-poly. */
const RAW = new Set<Paint>(['hi', 'lo'])
/** Tự sáng ban đêm (đèn, cửa sổ): đêm thì đổi sang màu đèn. */
const GLOW: Partial<Record<Paint, string>> = { window: '#ffd27a', lantern: '#ffb24a' }

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
const rgb = (h: string) => [0, 1, 2].map((i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16))
/** Nhân màu với ánh sáng (màu × màu nắng × cường độ), như vật liệu trong cảnh 3D. */
function lit(c: string, light: string, amt: number) {
  const a = rgb(c)
  const b = rgb(light)
  return `#${a.map((v, i) => hex((v * b[i]! * amt) / 255)).join('')}`
}

export interface SceneryPalette {
  sky: SkyPalette
  night: boolean
  /** trời quang ban đêm: có sao, có trăng */
  clearNight: boolean
  /** mưa, giông: vệt mưa trên trời; số vệt */
  rain: number
  overcast: boolean
  /** màu của một tên ở khoảng cách depth (m) */
  paint: (p: Paint, depth: number) => string
  /** sương ở khoảng cách depth (0..1) */
  fog: (depth: number) => number
}

/** Bảng màu cảnh vật 2D: trời, sương, ánh sáng từ skyPalette của cảnh 3D. */
export function sceneryPalette(theme: Theme, hour: number, weather: WeatherLook): SceneryPalette {
  const sky = skyPalette(theme, hour, weather)
  const night = sky.phase === 'night'
  // ánh sáng: nắng (theo hướng, nên chỉ một phần) cộng ánh sáng trời, như hai đèn của cảnh 3D; đêm thì giữ đủ sáng
  // để còn thấy hình (mặt cắt còn phủ tối thêm cả cảnh lúc đêm)
  const amt = night ? 0.5 : Math.min(0.85, (sky.ambI + sky.sunI * 0.55) * 0.8)
  const light = night ? '#8ea4c8' : mixHex(sky.sunColour, '#ffffff', 0.35)
  const fog = (d: number) => Math.min(0.92, Math.max(0, (d - sky.fogNear) / Math.max(1, sky.fogFar - sky.fogNear)))
  const cache = new Map<string, string>()
  const paint = (p: Paint, depth: number) => {
    const key = `${p}|${depth}`
    const hit = cache.get(key)
    if (hit) return hit
    let c = BY_THEME[theme][p] ?? BASE[p]
    if (!RAW.has(p)) {
      const glow = night ? GLOW[p] : undefined
      c = glow ?? mixHex(lit(sceneColour(c, theme), light, amt), sky.horizon, fog(depth))
    }
    cache.set(key, c)
    return c
  }
  const rain = weather === 'flood' ? 90 : weather === 'storm' ? 70 : weather === 'rain' ? 40 : 0
  return { sky, night, clearNight: night && (weather === 'sunny' || weather === 'cloudy'), rain, overcast: weather !== 'sunny', paint, fog }
}

/**
 * Quán nước của cảnh 3D nằm bên nào khi nhìn ra hồ từ chỗ ngồi này: -1 trái, 1 phải, null nếu địa điểm không có
 * quán hay quán nằm hẳn sau lưng. Quán ngang hàng bên cạnh (bờ bên này, vd. bến sông) cũng tính là bên đó: mặt cắt 2D
 * chỉ có bờ xa nên vẽ quán ở bờ xa cùng bên (game/crossSectionScenery.ts stallX).
 */
export function stallSideFor(theme: Theme, seat: SeatKind = 'open'): -1 | 1 | null {
  const s = stallFor(theme)
  if (!s) return null
  const [x, z] = toView(seatPose(theme, seat), s.cx, s.cz)
  return z < 10 ? (x < 0 ? -1 : 1) : null
}

/**
 * Đỉnh khung trời của mặt cắt ứng với góc ngẩng nào (sin của góc, như `dir.y` trong shader vòm trời 3D): lấy đúng mép
 * trên khung hình 3D ở góc mặc định trên màn ngang (camera "Xem người câu", game/camera.ts), để trời 2D nhạt như 3D:
 * mặt cắt nhìn ngang, chỉ thấy phần trời thấp sát chân trời.
 */
export const SKY_TOP_UP = (() => {
  const aspect = 16 / 10
  const o = anglerPreset(aspect)
  const cam = orbitPosition(o)
  const look = orbitLook(o)
  const down = Math.atan2(cam[1] - look[1], Math.hypot(look[0] - cam[0], look[2] - cam[2]))
  return Math.sin(Math.max(0.02, (fovFor(aspect) / 2) * (Math.PI / 180) - down))
})()

/**
 * Các nấc màu của khung trời 2D, từ đỉnh khung (offset 0) xuống chân trời (offset 1, ngang mặt nước): cùng công thức
 * với vòm trời 3D (scene3d/backdropMesh.ts domeFrag: mix(chân trời, thiên đỉnh, sqrt(smoothstep(0, 0.55, up)))),
 * góc ngẩng giảm đều từ SKY_TOP_UP ở đỉnh khung về 0 ở chân trời.
 */
export function skyStops(zenith: string, horizon: string, topUp = SKY_TOP_UP, n = 6): { offset: number; colour: string }[] {
  return Array.from({ length: n }, (_, i) => {
    const offset = i / (n - 1)
    const up = topUp * (1 - offset)
    const x = Math.min(1, Math.max(0, up / 0.55))
    return { offset, colour: mixHex(horizon, zenith, Math.sqrt(x * x * (3 - 2 * x))) }
  })
}
