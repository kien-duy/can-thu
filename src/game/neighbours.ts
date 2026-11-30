/**
 * Hàng xóm câu quanh hồ. Toàn hàm thuần, tất định theo (địa điểm, thời gian): ai mở game cùng lúc cũng thấy
 * cùng người ngồi cùng chỗ. Chỉ để ngắm và trò chuyện: không ảnh hưởng gì tới sim, không ghi lên server.
 *
 *   thời gian ──▶ ca ngồi của từng người (đổi chỗ sau mỗi NPC_SLOT_MS) ──▶ ai ngồi đâu, chỗ nào đang có người
 *            ──▶ cá họ câu được (mỗi NPC_CATCH_MS một cơ hội)        ──▶ bảng cá to hôm nay ở quán nước
 *            ──▶ lời nói chuyện (tối đa một lần mỗi CHAT_GAP_MS)       ──▶ bong bóng lời thoại, không đọc qua aria-live
 *
 * Lời gợi ý lấy từ số liệu thật của sim: loài đang trong giờ ăn và bài mồi hợp, độ sâu chỗ người chơi ngồi,
 * dây khoẻ hơn cần, nước nóng quá khẩu vị loài chính, ổ mồi đã nhạt.
 */
import { BAIT, type Location, lineOf, type Npc, rodOf, type Seat, type Species, SPECIES, STALL } from '../content'
import { hourFactor, sampleWeight } from '../sim/bite'
import { createRng, weighted } from '../sim/rng'
import { seatedLocation, seatsOf } from '../sim/seat'
import { kgNum, metres, nm, num, t, tc } from '../i18n'
import type { PlayerState } from './player'

/** Mỗi người ngồi một chỗ chừng ngần này rồi mới đứng dậy (đi uống nước, đổi chỗ, về). */
export const NPC_SLOT_MS = 25 * 60_000
/** Mỗi người cứ ngần này lại có một cơ hội lên cá. */
export const NPC_CATCH_MS = 7 * 60_000
export const NPC_CATCH_CHANCE = 0.45
/** Lời nói chuyện tự phát: tối đa một lần trong mỗi khoảng này, rơi vào khoảng giữa (20–80 %) của nó. */
export const CHAT_GAP_MS = 4 * 60_000
/** Giờ hàng xóm ra hồ (giờ địa phương). Ngoài giờ này ai cũng về nhà. */
export const NPC_HOURS: readonly [number, number] = [5, 21]

export type NpcWhere = { kind: 'seat'; seatId: string } | { kind: 'stall' } | { kind: 'away' }

export interface NpcPlace {
  npc: Npc
  where: NpcWhere
  /** lúc người này đứng dậy (hết ca ngồi hiện tại) */
  until: number
}

export interface WorldClock {
  /** giờ địa phương tại một thời điểm (truyền vào để hàm vẫn thuần, test không phụ thuộc múi giờ) */
  hourAt: (t: number) => number
  /** thu nhỏ thời gian (chế độ nhanh ?fast=1), 1 = thật */
  scale?: number
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const inHours = (h: number) => h >= NPC_HOURS[0] && h < NPC_HOURS[1]

/**
 * Ai đang ngồi đâu lúc t. Người chơi ngồi chỗ nào thì không ai ngồi chỗ đó; hai người không ngồi chung một chỗ
 * (người sau dịch sang chỗ trống kế tiếp, hết chỗ thì ra quán ngồi). Thỉnh thoảng có người ra quán nước, đi vắng.
 */
export function npcPlaces(loc: Location, t: number, playerSeatId: string | null, clock: WorldClock): NpcPlace[] {
  const slot = NPC_SLOT_MS * (clock.scale ?? 1)
  const seats = seatsOf(loc)
  const taken = new Set<string>(playerSeatId ? [playerSeatId] : [])
  const home = !inHours(clock.hourAt(t))
  return (loc.npcs ?? []).map((npc) => {
    // lệch pha từng người, để không ai cũng đứng dậy cùng một lúc
    const phase = ((hash(npc.id) % 1000) / 1000) * slot
    const n = Math.floor((t + phase) / slot)
    const until = (n + 1) * slot - phase
    if (home) return { npc, where: { kind: 'away' as const }, until }
    const rng = createRng(hash(`${loc.id}:${npc.id}:${n}`))
    const r = rng()
    if (r < 0.12) return { npc, where: { kind: 'stall' as const }, until }
    if (r < 0.2) return { npc, where: { kind: 'away' as const }, until }
    const start = Math.floor(rng() * seats.length)
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[(start + i) % seats.length]!
      if (taken.has(seat.id)) continue
      taken.add(seat.id)
      return { npc, where: { kind: 'seat' as const, seatId: seat.id }, until }
    }
    return { npc, where: { kind: 'stall' as const }, until }
  })
}

/** Chỗ này đang có ai ngồi không (để chặn người chơi ngồi vào). */
export function seatTakenBy(places: readonly NpcPlace[], seatId: string): NpcPlace | undefined {
  return places.find((p) => p.where.kind === 'seat' && p.where.seatId === seatId)
}

export interface NpcCatch {
  npcId: string
  nameVi: string
  /** tên theo ngôn ngữ đang dùng (lúc tính) */
  name: string
  speciesId: string
  weightG: number
  at: number
}

const speciesById = new Map(SPECIES.map((s) => [s.id, s]))

/**
 * Cá hàng xóm câu được trong [from, to). Loài theo trọng số của chỗ họ ngồi và giờ ăn, cân nặng rút như cá thật
 * (sampleWeight), nên toàn loài có ở hồ và cân trong khoảng của loài. Không phụ thuộc người chơi ngồi đâu,
 * để bảng cá trong ngày không đổi khi người chơi dời chỗ.
 */
export function npcCatchesBetween(loc: Location, from: number, to: number, clock: WorldClock): NpcCatch[] {
  const bucket = NPC_CATCH_MS * (clock.scale ?? 1)
  const out: NpcCatch[] = []
  if (!(to > from)) return out
  const seats = seatsOf(loc)
  for (let b = Math.floor(from / bucket); b <= Math.floor(to / bucket); b++) {
    for (const npc of loc.npcs ?? []) {
      const rng = createRng(hash(`${loc.id}:${npc.id}:c${b}`))
      if (rng() >= NPC_CATCH_CHANCE) continue
      const at = Math.round((b + 0.1 + rng() * 0.8) * bucket)
      if (at < from || at >= to) continue
      const place = npcPlaces(loc, at, null, clock).find((p) => p.npc.id === npc.id)
      if (place?.where.kind !== 'seat') continue
      const seatId = place.where.seatId
      const seat = seats.find((s) => s.id === seatId)!
      const hour = clock.hourAt(at)
      const sp = weighted(
        rng,
        seatedLocation(loc, seat).species.map((x) => {
          const s = speciesById.get(x.id)!
          return { item: s, weight: x.weight * hourFactor(s, hour) }
        }),
      )
      out.push({ npcId: npc.id, nameVi: npc.nameVi, name: nm(npc), speciesId: sp.id, weightG: sampleWeight(rng, sp), at })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

// ---------------------------------------------------------------- lời nói chuyện

export interface ChatEvent {
  /** số thứ tự khoảng CHAT_GAP_MS chứa lời này */
  bucket: number
  at: number
  kind: 'catch' | 'chat'
  npcId: string
  seed: number
}

/** Lời tự phát trong khoảng thứ `bucket` (hoặc null: khoảng đó mọi người im lặng câu). Tối đa một lời mỗi khoảng. */
export function chatEventIn(loc: Location, bucket: number, clock: WorldClock): ChatEvent | null {
  const npcs = loc.npcs ?? []
  if (npcs.length === 0) return null
  const gap = CHAT_GAP_MS * (clock.scale ?? 1)
  const rng = createRng(hash(`${loc.id}:chat:${bucket}`))
  if (rng() < 0.3) return null
  const at = Math.round((bucket + 0.2 + 0.6 * rng()) * gap)
  const kind = rng() < 0.4 ? 'catch' : 'chat'
  const npc = npcs[Math.floor(rng() * npcs.length)]!
  return { bucket, at, kind, npcId: npc.id, seed: Math.floor(rng() * 2 ** 31) }
}

export const chatBucketAt = (t: number, clock: WorldClock) => Math.floor(t / (CHAT_GAP_MS * (clock.scale ?? 1)))

export type HintKind = 'bait' | 'soon' | 'gear' | 'depth' | 'heat' | 'chum' | 'shade' | 'flavour'

export interface ChatContext {
  /** hồ nhìn từ chỗ người chơi ngồi (đã lệch theo chỗ ngồi) */
  loc: Location
  seat: Seat
  hour: number
  waterTempC: number
  player: PlayerState
  /** độ đậm ổ mồi ở chỗ người chơi, 0..1 */
  chum: number
  /** lời vừa nói trước đó, để không nhắc lại một ý liền hai lần */
  lastKind?: HintKind
}

export interface ChatLine {
  kind: HintKind
  text: string
}

/** Chuyện phiếm theo kiểu hồ: bốn câu mỗi kiểu, trong từ điển (`chat.<kiểu>.<0-3>`). */
const FLAVOUR_N = [0, 1, 2, 3] as const
const flavour = (kind: Location['kind']): string[] => FLAVOUR_N.map((i) => t(`chat.${kind}.${i}`))

function recipeFor(s: Species) {
  return BAIT.recipes.find((r) => r.for.includes(s.id))
}

/**
 * Một lời nói chuyện. Ưu tiên lời có ích lúc đó (dây khoẻ hơn cần, chưa dò đáy, nước nóng...), xen lời chuyện phiếm.
 * Không lặp lại ý vừa nói.
 */
export function npcLine(ctx: ChatContext, seed: number): ChatLine {
  const rng = createRng(seed)
  const { loc, seat, hour, player } = ctx
  const here = loc.species.map((x) => ({ s: speciesById.get(x.id)!, w: x.weight }))
  const cands: { item: ChatLine; weight: number }[] = []
  const add = (kind: HintKind, text: string, weight: number) => {
    if (kind !== ctx.lastKind) cands.push({ item: { kind, text }, weight })
  }
  // loài đang trong giờ ăn, có bài mồi hợp
  const active = here.filter((x) => x.s.activeHours.includes(hour) && recipeFor(x.s))
  if (active.length > 0) {
    const pick = weighted(rng, active.map((x) => ({ item: x.s, weight: x.w })))
    add('bait', t('chat.baitNow', { fish: nm(pick).toLowerCase(), recipe: nm(recipeFor(pick)!) }), 3)
  } else {
    const main = [...here].sort((a, b) => b.w - a.w)[0]!.s
    const r = recipeFor(main)
    if (r) add('bait', t('chat.baitToday', { fish: nm(main).toLowerCase(), recipe: nm(r) }), 2)
  }
  // loài sắp vào giờ ăn
  for (let d = 1; d <= 3; d++) {
    const h = (hour + d) % 24
    const soon = here.filter((x) => x.s.activeHours.includes(h) && !x.s.activeHours.includes(hour))
    if (soon.length > 0) {
      const s = [...soon].sort((a, b) => b.w - a.w)[0]!.s
      add('soon', t('chat.soon', { h, fish: nm(s).toLowerCase() }), 1.5)
      break
    }
  }
  const line = lineOf(player.equipped.line)
  const rod = rodOf(player.equipped.rod)
  if (line.strength > rod.strength) add('gear', t('chat.gear', { line: nm(line).toLowerCase(), rod: nm(rod).toLowerCase() }), 6)
  if (player.depthCm[loc.id] === undefined) add('depth', t('chat.depth', { seat: nm(seat).toLowerCase(), m: metres(seat.bottomDepthCm) }), 4)
  const main = [...here].sort((a, b) => b.w - a.w)[0]!.s
  if (ctx.waterTempC > main.waterTempC[1]) {
    add(seat.shadeC ? 'shade' : 'heat', seat.shadeC ? t('chat.shade', { fish: nm(main).toLowerCase() }) : t('chat.heat', { c: num(ctx.waterTempC, { max: 1 }), fish: nm(main).toLowerCase() }), 3)
  }
  if (ctx.chum < 0.1) add('chum', t('chat.chum'), 2)
  const chatter = flavour(loc.kind)
  for (const text of chatter) add('flavour', text, 0.5)
  if (cands.length === 0) return { kind: 'flavour', text: chatter[0]! }
  return weighted(rng, cands)
}

const kgText = (g: number) => kgNum(g, 1)

export function catchLine(c: NpcCatch): string {
  const s = speciesById.get(c.speciesId)!
  const p = { fish: nm(s).toLowerCase(), kg: kgText(c.weightG) }
  return c.weightG >= 2000 ? t('chat.bigCatch', p) : t('chat.catch', p)
}

// ---------------------------------------------------------------- quán nước

export interface BoardRow {
  who: string
  /** true = của người chơi */
  mine: boolean
  speciesId: string
  weightG: number
  at: number
}

/** Bảng cá to hôm nay ở quán: cá hàng xóm và cá của người chơi, nặng nhất trước. Chỉ trên máy, không phải bảng xếp hạng. */
export function todayBoard(npc: readonly NpcCatch[], mine: readonly { speciesId: string; weightG: number; caughtAt: number }[], limit = 8): BoardRow[] {
  return [
    ...npc.map((c) => ({ who: c.name, mine: false, speciesId: c.speciesId, weightG: c.weightG, at: c.at })),
    ...mine.map((c) => ({ who: t('board.you'), mine: true, speciesId: c.speciesId, weightG: c.weightG, at: c.caughtAt })),
  ]
    .sort((a, b) => b.weightG - a.weightG || a.at - b.at)
    .slice(0, limit)
}

/** Mẹo của chủ quán: lời trong stall.json, xen một lời gợi ý tính từ sim. */
export function stallTip(ctx: ChatContext, seed: number): string {
  const rng = createRng(seed)
  const tips = tc(STALL, 'tips')
  if (rng() < 0.5) return tips[Math.floor(rng() * tips.length)]!
  return npcLine(ctx, seed).text
}
