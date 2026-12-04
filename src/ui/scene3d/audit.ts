/**
 * Bài kiểm tra dựng cảnh 3D: gom mọi thứ được đặt vào cảnh (model cây cỏ đá, đồ dựng bằng khối, người chơi,
 * hàng xóm, lối đi, đường đi của thú ghé qua) thành một danh sách vật có vị trí, bán kính chân và chỗ được đặt,
 * rồi hỏi terrain.ts dưới chân mỗi vật là đất hay nước.
 *
 * Bắt được các lỗi kiểu "cây mọc giữa hồ", "vật lơ lửng hay lún xuống đất", "hai thân cây đâm vào nhau",
 * "đá nằm trong ghế", "lấn vào chỗ dây và phao", "hàng xóm đi xuyên gốc cây". Dùng ở scene-audit.test.ts
 * và lớp gỡ lỗi ?debug=scene (scene3d/debug.tsx). Hàm thuần. Lời báo lỗi viết tiếng Anh như các log khác cho dev
 * (không phải chuỗi hiển thị cho người chơi, không qua i18n).
 */
import { CREATURES, LOCATIONS } from '../../content'
import type { Quality } from '../../game/prefs'
import { backdropOf, footprints, inPlay, inPolygon } from './backdrop'
import { allSeatModels, BAIT_BUCKET, BRIDGE, CORRIDOR, CULVERT, footprint, ICE_BOX, isRock, type PlaceClass, type Placement, sceneryModels, seatToLake, solidRadius, STAKE_H, STAKE_Y, STAKES, type Theme, umbrellasOf } from './layout'
import { NPC_STOOL, PLAYER_FEET, PLAYER_STOOL, PLAYER_STOOL_LEGS } from './people'
import { STALL_STOOL_R, stallFor } from './stall'
import { FAR_BANK_Y, groundAt, lakeGroundAt, lakeSurfaceAt, NEAR_BANK_Y, type SeatKind, seatKindsOf, seatPose, shoreDistance, toLake, toView, visitorAnchor, WATER_Y } from './terrain'
import { isWalker, visitorPose, WALKER_RULES } from './visitors'
import { npcSeatSpot, walkLines } from './walkways'

export const THEMES: readonly Theme[] = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon']
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high']

/** Sai số độ cao cho phép (m): lệch hơn là thấy lơ lửng hay lún. */
export const Y_TOL = 0.05
/** Vật "mép nước" (lau, cỏ ven bờ, đá bờ) cách mép nước không quá chừng này (m), bên nào cũng được. */
export const EDGE_REACH = 6
/** Vật dưới nước: chân không cao hơn mặt nước quá chừng này (lá sen nổi), không sâu quá WATER_DEEPEST. */
const WATER_LIFT = 0.08
const WATER_DEEPEST = -1.5
/** Bàn chân, chân ghế người chơi cách mép nước ít nhất chừng này (m): không trông như sắp bước xuống hồ. */
export const PLAYER_INLAND = 0.3
/** Người đi trên lối: bán kính thân (m). */
const PERSON_R = 0.3

/**
 * Một vật trong cảnh để kiểm. r: bán kính chân (m), lấy mẫu tâm và 8 điểm trên vòng này; solid: bán kính phần
 * cứng (thân cây, đá, người, ghế) để xét đâm vào nhau, 0 = mềm (cỏ, sen, lau) không xét; embed: được lún sâu
 * chừng này (đá vùi một phần); reach: thay EDGE_REACH; noY: không xét độ cao (sàn cầu, ếch đang nhảy);
 * walker: điểm trên lối đi của người (xét không đi xuyên vật cứng); person: thân người (lối đi không xét va);
 * block: vật mềm nhưng người không đi xuyên qua được (bụi cây); inland: trên bờ và cách mép nước ít nhất chừng này (m);
 * distant: khối của phông xa (scene3d/backdrop.ts, cls 'any'): phải nằm ngoài khu chơi, không trên mặt hồ hay sông.
 */
export type AuditItem = {
  name: string
  x: number
  y: number
  z: number
  r: number
  cls: PlaceClass
  solid?: number
  embed?: number
  reach?: number
  noY?: boolean
  walker?: boolean
  person?: boolean
  block?: number
  inland?: number
  distant?: boolean
}

export type Violation = { item: AuditItem; rule: 'land' | 'water' | 'edge' | 'height' | 'corridor' | 'overlap' | 'path' | 'inland' | 'distant'; message: string }

// ---------------------------------------------------------------- model → chỗ được đặt (bán kính chân: footprint trong layout.ts)

const MODEL_CLASS: Record<Placement['m'], PlaceClass> = {
  tree_default: 'land',
  tree_oak: 'land',
  tree_fat: 'land',
  tree_palmTall: 'land',
  tree_palmBend: 'land',
  tree_pineRoundA: 'land',
  tree_pineTallA: 'land',
  crops_bambooStageA: 'land',
  crops_bambooStageB: 'land',
  plant_bush: 'land',
  plant_bushLarge: 'land',
  grass: 'land',
  grass_large: 'land',
  plant_flatTall: 'edge',
  lily_large: 'water',
  lily_small: 'water',
  rock_largeA: 'land',
  rock_smallA: 'land',
  rock_tallA: 'land',
  stone_largeB: 'edge',
  log: 'land',
  stump_old: 'land',
}

function fromPlacement(p: Placement, i: number, where: string): AuditItem {
  const r = footprint(p)
  // dãy vách đá hồ núi cố ý chen chúc nhau làm phông nền: chỉ xét đứng trên đất, không xét đâm nhau (solidRadius = 0)
  const backdrop = p.tag === 'cliff'
  return {
    name: `${p.m} (${where}${p.tag ? `: ${p.tag}` : ''} #${i})`,
    x: p.x,
    y: p.y,
    z: p.z,
    r,
    cls: p.cls ?? MODEL_CLASS[p.m],
    solid: solidRadius(p),
    // bụi cây không cứng nhưng người không đi xuyên qua
    block: p.m === 'plant_bush' || p.m === 'plant_bushLarge' ? r * 0.7 : undefined,
    embed: backdrop ? 0.5 : isRock(p.m) ? 0.25 : 0,
  }
}

// ---------------------------------------------------------------- mọi vật trong cảnh

/** Sinh vật có chân hay bơi ghé địa điểm có theme này. */
function walkersOf(theme: Theme) {
  const locs = new Set(LOCATIONS.filter((l) => l.theme === theme).map((l) => l.id))
  return [...new Set(CREATURES.filter((c) => c.locations.some((l) => locs.has(l))).map((c) => c.visual))].filter(isWalker)
}

/**
 * Mọi vật đặt trong cảnh của một địa điểm, ở một chỗ ngồi, một mức đồ hoạ, trong hệ nhìn của chỗ ngồi đó (terrain.ts):
 * cảnh vật quanh hồ, đồ của mọi chỗ ngồi, quán, hàng xóm ở các chỗ khác, lối đi, thú ghé qua (đặt trong hệ hồ) được
 * đổi sang hệ nhìn; người chơi, ghế, thùng đá ở chỗ đang ngồi.
 */
export function sceneItems(theme: Theme, seat: SeatKind, quality: Quality): AuditItem[] {
  const lake: AuditItem[] = []
  sceneryModels(theme, quality).forEach((p, i) => lake.push(fromPlacement(p, i, 'scenery')))
  allSeatModels(theme).forEach((p, i) => lake.push(fromPlacement(p, i, 'seat')))
  const kinds = seatKindsOf(theme)
  const local = (k: SeatKind, it: AuditItem) => lake.push({ ...seatToLake(theme, k, { ...it, ry: 0 }), name: `${it.name} @${k}` })

  // đồ dựng bằng khối
  umbrellasOf(theme).forEach((u, i) => lake.push({ name: `umbrella #${i}`, x: u.x, y: FAR_BANK_Y, z: u.z, r: 0.12, cls: 'land', solid: 0.12 }))
  if (theme === 'river') {
    for (let i = 0; i < BRIDGE.planks; i++) {
      const z = BRIDGE.z - i * BRIDGE.step
      // tấm đầu phải gác lên bờ, các tấm sau trên nước; sàn cầu cao hơn mặt nước nên không xét độ cao
      local('open', { name: `bamboo bridge plank #${i}`, x: BRIDGE.x, y: BRIDGE.y, z, r: BRIDGE.d / 2, cls: i === 0 ? 'edge' : 'water', reach: i === 0 ? 0.5 : undefined, noY: true })
    }
  }
  if (kinds.includes('inlet')) {
    // ống cống chui ra từ bờ: tâm sát mép nước, phần dưới ống vùi trong đất
    local('inlet', { name: 'culvert', x: CULVERT.x, y: CULVERT.y - CULVERT.r, z: CULVERT.z, r: CULVERT.r, cls: 'edge', reach: CULVERT.len / 2, embed: CULVERT.r * 1.4, solid: CULVERT.r })
    local('inlet', { name: 'culvert foam', x: CULVERT.x + CULVERT.foamX, y: CULVERT.y - 0.2, z: CULVERT.z, r: CULVERT.foamR * 0.8, cls: 'water' })
  }
  if (kinds.includes('deep')) STAKES.forEach(([x, z], i) => local('deep', { name: `bamboo stake #${i}`, x, y: STAKE_Y - STAKE_H / 2, z, r: 0.06, cls: 'water', solid: 0.06 }))

  // quán nước (scene3d/stall.ts): cột, quầy, xô đá, bàn, ghế, chỗ khách ngồi
  const stall = stallFor(theme)
  if (stall) {
    stall.poles.forEach(([x, z], i) => lake.push({ name: `stall pole #${i}`, x, y: stall.y, z, r: 0.05, cls: 'land', solid: 0.05 }))
    stall.props.forEach((p, i) => {
      const name = `stall ${p.tag ?? p.m} #${i}`
      // đồ để trên quầy, trên bàn: không đứng trên đất, chỉ cần nằm trong quán
      if (p.tag === 'on counter' || p.tag === 'on table') return lake.push({ name, x: p.x, y: p.y, z: p.z, r: 0.05, cls: 'land', noY: true })
      const [w, , d] = typeof p.size === 'number' ? [p.size * 0.75, 0, p.size * 0.75] : p.size
      lake.push({ name, x: p.x, y: p.y, z: p.z, r: Math.hypot(w, d) / 2, cls: 'land', solid: Math.min(w, d) / 2 })
    })
    const stools: [number, number][] = [...stall.seats.map((s) => [s.stool[0], s.stool[1]] as [number, number]), [stall.stack.x, stall.stack.z]]
    stools.forEach(([x, z], i) => lake.push({ name: `stall stool #${i}`, x, y: stall.y, z, r: STALL_STOOL_R * 0.8, cls: 'land', solid: STALL_STOOL_R, person: true }))
    stall.seats.forEach((s, i) => lake.push({ name: `stall customer #${i}`, x: s.heel[0], y: stall.y, z: s.heel[1], r: 0.12, cls: 'land', solid: 0.3, person: true }))
  }

  // hàng xóm ở các chỗ ngồi khác: chỗ ngồi (gót chân), ghế sau lưng
  for (const k of kinds) {
    if (k === seat) continue
    const { at: [x, z], ry } = npcSeatSpot(theme, k)
    const y = lakeSurfaceAt(theme, x, z)
    lake.push({ name: `neighbour seat @${k}`, x, y, z, r: 0.12, cls: 'land', solid: 0.3, person: true })
    lake.push({ name: `neighbour stool @${k}`, x: x + Math.sin(ry) * NPC_STOOL[0], y, z: z + Math.cos(ry) * NPC_STOOL[0], r: NPC_STOOL[1], cls: 'land', solid: NPC_STOOL[1], person: true })
  }
  // lối đi quanh hồ và các chặng rẽ vào chỗ ngồi, ghế quán, chỗ khuất (trừ chặng vào chỗ người chơi đang ngồi)
  const mine = npcSeatSpot(theme, seat).at
  for (const l of walkLines(theme)) {
    const end = l.pts.at(-1)!
    if (!l.closed && Math.hypot(end[0] - mine[0], end[1] - mine[1]) < 1e-3) continue
    const n = l.pts.length
    for (let i = 0; i < (l.closed ? n : n - 1); i++) {
      const a = l.pts[i]!
      const b = l.pts[(i + 1) % n]!
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5))
      for (let k = 0; k < steps; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / steps
        const z = a[1] + ((b[1] - a[1]) * k) / steps
        lake.push({ name: `neighbour ${l.name} (${x.toFixed(1)}, ${z.toFixed(1)})`, x, y: lakeSurfaceAt(theme, x, z), z, r: 0.12, cls: 'land', walker: true })
      }
    }
  }

  // phông xa: nhà, cây, núi, ruộng, dây điện ở ngoài khu chơi (không xét độ cao, xét không nằm trên nước)
  for (const p of footprints(backdropOf(theme, quality))) lake.push({ name: `backdrop ${p.name}`, x: p.x, y: 0, z: p.z, r: p.r, cls: 'any', distant: true })

  const pose = seatPose(theme, seat)
  const out: AuditItem[] = lake.map((it) => {
    const [x, z] = toView(pose, it.x, it.z)
    return { ...it, x, z }
  })

  const anchor = visitorAnchor(theme, seat)
  // thú ghé qua (hệ nhìn, trâu nai khỉ neo vào mép bờ bên kia trước mặt): lấy mẫu dọc đường đi
  for (const w of walkersOf(theme)) {
    const rule = WALKER_RULES[w]
    for (let k = 0; k <= 20; k++) {
      const p = k / 20
      const pose = visitorPose(w, p, anchor)
      const still = pose.action !== 'Walk' && rule.still
      out.push({ name: `visiting ${w} (p=${p.toFixed(2)}, ${pose.action})`, x: pose.x, y: pose.y, z: pose.z, r: rule.r, cls: still ? still.cls : rule.cls, reach: still ? still.reach : rule.reach, noY: rule.airborne })
    }
  }

  // người chơi, ghế, thùng đá
  // bàn chân (gót, mũi chân hai bên) và bốn chân ghế: trên bờ, lùi khỏi mép nước PLAYER_INLAND
  PLAYER_FEET.forEach(([x, z], i) => out.push({ name: `player ${i % 2 ? 'toe' : 'heel'} ${i < 2 ? 'R' : 'L'}`, x, y: NEAR_BANK_Y, z, r: 0.04, cls: 'land', person: true, inland: PLAYER_INLAND }))
  PLAYER_STOOL_LEGS.forEach(([x, z], i) => out.push({ name: `player stool leg #${i}`, x, y: NEAR_BANK_Y, z, r: 0.03, cls: 'land', person: true, inland: PLAYER_INLAND }))
  out.push({ name: 'player stool', x: PLAYER_STOOL[0], y: NEAR_BANK_Y, z: PLAYER_STOOL[1], r: PLAYER_STOOL[2], cls: 'land', solid: PLAYER_STOOL[2] })
  out.push({ name: 'ice box', x: ICE_BOX.x, y: NEAR_BANK_Y, z: ICE_BOX.z, r: ICE_BOX.d / 2, cls: 'land', solid: ICE_BOX.w / 2 })
  out.push({ name: 'bait bucket', x: BAIT_BUCKET.x, y: NEAR_BANK_Y, z: BAIT_BUCKET.z, r: BAIT_BUCKET.r, cls: 'land', solid: BAIT_BUCKET.r, inland: PLAYER_INLAND })

  return out
}

// ---------------------------------------------------------------- kiểm

const f = (n: number) => n.toFixed(2)
const at = (x: number, z: number) => `(${f(x)}, ${f(z)})`

function ring(it: AuditItem): [number, number][] {
  const pts: [number, number][] = [[it.x, it.z]]
  for (let k = 0; k < 8; k++) pts.push([it.x + Math.cos((k / 8) * Math.PI * 2) * it.r, it.z + Math.sin((k / 8) * Math.PI * 2) * it.r])
  return pts
}

function heightProblem(it: AuditItem, ground: number, embed: number) {
  if (it.noY) return null
  if (it.y > ground + Y_TOL) return `floats ${f(it.y - ground)} m above the ground (y=${f(it.y)}, ground ${f(ground)})`
  if (it.y < ground - embed - Y_TOL) return `sunk ${f(ground - it.y)} m into the ground (y=${f(it.y)}, ground ${f(ground)}${embed ? `, may sink ${f(embed)}` : ''})`
  return null
}
function waterHeightProblem(it: AuditItem) {
  if (it.noY) return null
  if (it.y > WATER_Y + WATER_LIFT) return `floats ${f(it.y - WATER_Y)} m above the water (y=${f(it.y)})`
  if (it.y < WATER_DEEPEST) return `sunk too deep (y=${f(it.y)})`
  return null
}

/** Kiểm từng vật: đúng chỗ (đất, nước, mép nước), đúng độ cao, không lấn hành lang dây và phao, không đâm nhau. */
export function auditItems(theme: Theme, seat: SeatKind, items: AuditItem[]): Violation[] {
  const v: Violation[] = []
  const bad = (item: AuditItem, rule: Violation['rule'], why: string) => v.push({ item, rule, message: `${item.name} at ${at(item.x, item.z)}: ${why}` })
  const reaches = backdropOf(theme, 'high').water
  for (const it of items) {
    if (it.distant) {
      // phông xa: cả vòng chân ngoài khu chơi (sau bờ xa, ngoài hai bên, sau lưng), không trên mặt hồ, không trên sông chảy tiếp
      for (const [vx, vz] of ring(it)) {
        const [x, z] = toLake(seatPose(theme, seat), vx, vz)
        const lake = inPlay(x, z) && lakeGroundAt(theme, x, z).kind === 'water'
        if (lake || reaches.some((r) => inPolygon(r, x, z))) {
          bad(it, 'distant', `distant scenery must not stand on the ${lake ? 'lake' : 'river'} water, but ${at(x, z)} is water`)
          break
        }
        if (inPlay(x, z)) {
          bad(it, 'distant', `distant scenery must stay outside the playable area (beyond the far bank, the side banks or behind the angler), but ${at(x, z)} is inside it`)
          break
        }
      }
    }
    if (it.cls === 'any') continue
    const pts = ring(it)
    const grounds = pts.map(([x, z]) => groundAt(theme, x, z, seat))
    const centre = grounds[0]!
    if (it.cls === 'land') {
      const wet = pts.find((_, k) => grounds[k]!.kind === 'water')
      if (wet) bad(it, 'land', `needs land under its whole footprint (radius ${f(it.r)}), but ${at(...wet)} is water`)
      else {
        const ys = grounds.map((g) => (g.kind === 'land' ? g.y : 0))
        const g0 = ys[0]!
        const step = ys.findIndex((y) => Math.abs(y - g0) > Y_TOL)
        if (step > 0 && !it.walker) bad(it, 'height', `straddles a step in the ground: ${f(g0)} at the centre, ${f(ys[step]!)} at ${at(...pts[step]!)}`)
        const h = heightProblem(it, g0, it.embed ?? 0)
        if (h) bad(it, 'height', h)
      }
    } else if (it.cls === 'water') {
      const dry = pts.find((_, k) => grounds[k]!.kind === 'land')
      if (dry) bad(it, 'water', `must be in the water, but ${at(...dry)} is land (${(groundAt(theme, dry[0], dry[1], seat) as { id: string }).id})`)
      else {
        const h = waterHeightProblem(it)
        if (h) bad(it, 'height', h)
      }
    } else if (it.cls === 'edge') {
      const reach = it.reach ?? EDGE_REACH
      const d = shoreDistance(theme, it.x, it.z, seat, reach + 1)
      if (d > reach) bad(it, 'edge', `must be at the shoreline (≤ ${f(reach)} m) but is ${d > reach + 0.99 ? `over ${f(reach + 1)}` : f(d)} m from it (${centre.kind === 'land' ? 'on land' : 'in the water'})`)
      const h = centre.kind === 'land' ? heightProblem(it, centre.y, it.embed ?? 0) : waterHeightProblem(it)
      if (h) bad(it, 'height', h)
    }
    if (it.inland !== undefined && centre.kind === 'land') {
      const d = shoreDistance(theme, it.x, it.z, seat, it.inland + 1)
      if (d < it.inland) bad(it, 'inland', `must stay ≥ ${f(it.inland)} m from the water's edge, but is ${f(d)} m from it`)
    }
    // hành lang dây và phao: vòng chân không chạm hình chữ nhật hành lang
    if (!it.walker && !it.person) {
      const cx = Math.max(CORRIDOR.x - CORRIDOR.half, Math.min(CORRIDOR.x + CORRIDOR.half, it.x))
      const cz = Math.max(CORRIDOR.zFar, Math.min(CORRIDOR.zNear, it.z))
      if (Math.hypot(it.x - cx, it.z - cz) < it.r) bad(it, 'corridor', `intrudes into the line and float corridor (x ${f(CORRIDOR.x - CORRIDOR.half)}..${f(CORRIDOR.x + CORRIDOR.half)}, z ${CORRIDOR.zFar}..${CORRIDOR.zNear})`)
    }
  }
  // vật cứng đâm vào nhau
  const solids = items.filter((it) => (it.solid ?? 0) > 0)
  for (let i = 0; i < solids.length; i++)
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i]!
      const b = solids[j]!
      if (a.person && b.person) continue // người và ghế của chính họ
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d < a.solid! + b.solid! - 0.02) bad(a, 'overlap', `overlaps ${b.name} at ${at(b.x, b.z)} (${f(d)} m apart, needs ≥ ${f(a.solid! + b.solid!)})`)
    }
  // lối đi của hàng xóm không xuyên qua vật cứng, bụi cây
  const blockers = items.filter((it) => !it.person && Math.max(it.solid ?? 0, it.block ?? 0) > 0)
  for (const w of items.filter((it) => it.walker))
    for (const s of blockers) {
      const d = Math.hypot(w.x - s.x, w.z - s.z)
      if (d < Math.max(s.solid ?? 0, s.block ?? 0) + PERSON_R) bad(w, 'path', `a walking neighbour passes through ${s.name} at ${at(s.x, s.z)} (${f(d)} m)`)
    }
  return v
}

/** Hành lang dây và phao không có đất (doi đất, bờ) lấn vào. */
export function corridorLand(theme: Theme, seat: SeatKind): string[] {
  const out: string[] = []
  for (let z = CORRIDOR.zFar; z <= CORRIDOR.zNear; z += 0.25)
    for (let x = CORRIDOR.x - CORRIDOR.half; x <= CORRIDOR.x + CORRIDOR.half; x += 0.2) {
      const g = groundAt(theme, x, z, seat)
      if (g.kind === 'land') out.push(`land "${g.id}" intrudes into the line and float corridor at ${at(x, z)}`)
    }
  return out
}

/** Toàn bộ bài kiểm tra một cảnh. */
export function auditScene(theme: Theme, seat: SeatKind, quality: Quality) {
  const items = sceneItems(theme, seat, quality)
  return { items, violations: auditItems(theme, seat, items), corridor: corridorLand(theme, seat) }
}
