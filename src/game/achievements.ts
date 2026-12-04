/**
 * Thành tích có bậc (đồng, bạc, vàng), danh hiệu. Toàn hàm thuần.
 *
 * Chỉ số của mỗi thành tích lấy từ ba nguồn: sổ tay (server tổng hợp từ cá đã ghi), sổ sinh vật, và bộ đếm nhỏ
 * `player.ach.stats` cho những gì không suy ra được (câu đêm, mưa, đợt rỉa, giờ ngồi câu...). `evaluate` chỉ mở
 * thêm bậc, không bao giờ hạ bậc, gọi lại bao nhiêu lần cũng vậy: gọi xong mà không có gì mới thì trả lại đúng
 * object cũ.
 */
import { type Achievement, ACHIEVEMENTS, type AchievementMetric, GEAR, SPECIES } from '../content'
import type { HandbookEntry, Sighting, WeatherKind } from '../data/types'
import { interpolate, kgShort, nm, num, t as tr, tc } from '../i18n'
import { grantCosmetic } from './cosmetics'
import { levelOf, type Op, type PlayerState } from './player'

/** Tên bậc theo ngôn ngữ đang dùng: 0 = đồng, 1 = bạc, 2 = vàng. */
export const medal = (i: number): string => (i <= 0 ? tr('medal.bronze') : i === 1 ? tr('medal.silver') : tr('medal.gold'))

export interface AchContext {
  handbook: readonly HandbookEntry[]
  sightings: readonly Sighting[]
}

export interface Unlock {
  achievement: Achievement
  /** bậc vừa mở, tính từ 1 */
  tier: number
  title?: { id: string; nameVi: string; en: { name: string } }
  cosmetic?: string
}

/** Giờ đêm: như cảnh 3D (trời tối từ 19 giờ tới trước 5 giờ). */
export const isNightHour = (h: number) => h < 5 || h >= 19

const achById = new Map(ACHIEVEMENTS.map((a) => [a.id, a]))
export const achievementOf = (id: string) => achById.get(id)

/** Giá trị hiện tại của chỉ số (cùng đơn vị với mốc `n`). */
export function metricValue(a: Achievement, p: PlayerState, ctx: AchContext): number {
  const st = p.ach.stats
  const m: AchievementMetric = a.metric
  switch (m) {
    case 'catches':
      return ctx.handbook.reduce((n, h) => n + h.totalCaught, 0)
    case 'species':
      return ctx.handbook.length
    case 'species_catches':
      return ctx.handbook.find((h) => h.speciesId === a.param)?.totalCaught ?? 0
    case 'best_at': {
      // bản lưu cũ chưa có bộ đếm: lấy kỷ lục của loài chỉ từng câu ở đúng địa điểm này (sổ tay không chia theo nơi)
      const fromBook = ctx.handbook.filter((h) => h.locations.length === 1 && h.locations[0] === a.param).reduce((g, h) => Math.max(g, h.recordWeightG), 0)
      return Math.max(st.bestG[a.param!] ?? 0, fromBook)
    }
    case 'night':
      return st.night
    case 'rain':
      return st.rain
    case 'flood':
      return st.flood
    case 'caiman':
      return st.caiman
    case 'sightings':
      return ctx.sightings.length
    case 'starter_best':
      return st.starterBestG
    case 'minutes':
      return st.minutes
    case 'xu_earned':
      return st.xuEarned
    case 'late_round':
      return st.lateRound
    case 'view_2d':
      return st.view2d
    case 'profit_shifts':
      return st.profitShifts
    case 'quests':
      return st.quests
    case 'released':
      return st.released
    case 'level':
      return levelOf(p.xp)
    case 'locations':
      return new Set(ctx.handbook.flatMap((h) => h.locations)).size
    case 'rarity_species':
      // số loài đã câu thuộc bậc hiếm này (param = 'rare' | 'very_rare' | 'legendary')
      return ctx.handbook.filter((h) => SPECIES.some((s) => s.id === h.speciesId && s.rarity === a.param)).length
    case 'species_record':
      return ctx.handbook.find((h) => h.speciesId === a.param)?.recordWeightG ?? 0
  }
}

export const tierOf = (p: PlayerState, id: string) => p.ach.tiers[id] ?? 0

/**
 * Chấm lại mọi thành tích. Bậc mới mở thì ghi vào tiến độ, tặng đồ trang trí (nếu có).
 * Không có gì mới: trả lại đúng `p` (cùng object), để store khỏi lưu.
 */
export function evaluate(p: PlayerState, ctx: AchContext): { state: PlayerState; unlocked: Unlock[] } {
  const unlocked: Unlock[] = []
  let tiers = p.ach.tiers
  let next = p
  for (const a of ACHIEVEMENTS) {
    const have = tiers[a.id] ?? 0
    if (have >= a.tiers.length) continue
    const v = metricValue(a, p, ctx)
    let reach = have
    while (reach < a.tiers.length && v >= a.tiers[reach]!.n) reach++
    if (reach === have) continue
    for (let i = have; i < reach; i++) {
      const t = a.tiers[i]!
      unlocked.push({ achievement: a, tier: i + 1, title: t.title, cosmetic: t.cosmetic })
      if (t.cosmetic) next = grantCosmetic(next, t.cosmetic)
    }
    tiers = { ...tiers, [a.id]: reach }
  }
  if (unlocked.length === 0) return { state: p, unlocked }
  return { state: { ...next, ach: { ...next.ach, tiers } }, unlocked }
}

// ---------------------------------------------------------------- ghi bộ đếm

export interface CatchFacts {
  locationId: string
  weightG: number
  localHour: number
  weatherKind: WeatherKind
  /** ngày mưa lũ (Weather.flood) */
  flood?: boolean
  rodId: string
  /** đợt rỉa lúc móc được, tính từ 0 */
  round: number
  /** vớt trong cảnh mặt cắt 2D */
  view2d: boolean
}

/** Một con cá lên bờ: cập nhật bộ đếm (số cá, số loài thì sổ tay đã lo). */
export function noteCatch(p: PlayerState, c: CatchFacts): PlayerState {
  const st = p.ach.stats
  const starter = c.rodId === GEAR.starter.rod
  return {
    ...p,
    ach: {
      ...p.ach,
      stats: {
        ...st,
        night: st.night + (isNightHour(c.localHour) ? 1 : 0),
        rain: st.rain + (c.weatherKind === 'rain' || c.weatherKind === 'storm' ? 1 : 0),
        flood: st.flood + (c.flood ? 1 : 0),
        lateRound: st.lateRound + (c.round > 0 ? 1 : 0),
        view2d: st.view2d + (c.view2d ? 1 : 0),
        starterBestG: starter ? Math.max(st.starterBestG, c.weightG) : st.starterBestG,
        bestG: { ...st.bestG, [c.locationId]: Math.max(st.bestG[c.locationId] ?? 0, c.weightG) },
      },
    },
  }
}

/** Cắt dây thoát nạn cá sấu (sim/caiman.ts): không phải con cá, chỉ đếm cho thành tích. */
export function noteCaimanCut(p: PlayerState): PlayerState {
  const st = p.ach.stats
  return { ...p, ach: { ...p.ach, stats: { ...st, caiman: st.caiman + 1 } } }
}

/** Một ca câu tối đa 8 giờ: ca tự do để quên qua đêm không được tính cả đêm. */
export const MAX_SHIFT_MINUTES = 8 * 60

/** Kết thúc ca: cộng phút ngồi câu, xu bán cá, cá thả, ca có lãi. */
export function noteShift(p: PlayerState, s: { minutes: number; earned: number; released: number; profit: boolean }): PlayerState {
  const st = p.ach.stats
  return {
    ...p,
    ach: {
      ...p.ach,
      stats: {
        ...st,
        minutes: st.minutes + Math.max(0, Math.min(MAX_SHIFT_MINUTES, Math.round(s.minutes))),
        xuEarned: st.xuEarned + Math.max(0, Math.round(s.earned)),
        released: st.released + Math.max(0, s.released),
        profitShifts: st.profitShifts + (s.profit ? 1 : 0),
      },
    },
  }
}

export function noteQuestClaimed(p: PlayerState): PlayerState {
  return { ...p, ach: { ...p.ach, stats: { ...p.ach.stats, quests: p.ach.stats.quests + 1 } } }
}

// ---------------------------------------------------------------- danh hiệu

export interface TitleInfo {
  id: string
  /** tên theo ngôn ngữ đang dùng */
  name: string
  achievement: Achievement
  tier: number
  unlocked: boolean
}

/** Mọi danh hiệu trong content, kèm đã mở hay chưa. */
export function allTitles(p: PlayerState): TitleInfo[] {
  return ACHIEVEMENTS.flatMap((a) =>
    a.tiers.flatMap((t, i) => (t.title ? [{ id: t.title.id, name: nm(t.title), achievement: a, tier: i + 1, unlocked: tierOf(p, a.id) > i }] : [])),
  )
}

/** Danh hiệu đang dùng (chỉ khi đã mở thật), để hiện ở thẻ trạng thái và Tài khoản. */
export function activeTitle(p: PlayerState): string | null {
  if (!p.title) return null
  return allTitles(p).find((t) => t.id === p.title && t.unlocked)?.name ?? null
}

export function setTitle(p: PlayerState, id: string | null): Op {
  if (id === null) return { ok: true, state: { ...p, title: null } }
  const t = allTitles(p).find((x) => x.id === id)
  if (!t) return { ok: false, error: tr('ach.noTitle') }
  if (!t.unlocked) return { ok: false, error: tr('ach.titleLocked', { ach: nm(t.achievement), medal: medal(t.tier - 1) }) }
  return { ok: true, state: { ...p, title: id } }
}

// ---------------------------------------------------------------- chữ

const kgText = (g: number) => kgShort(g, 1)

/** Mô tả mốc của một bậc (0 = bậc đầu), thay {n}, {kg}, {h}. */
export function goalText(a: Achievement, tierIndex: number): string {
  const n = a.tiers[Math.min(tierIndex, a.tiers.length - 1)]!.n
  return interpolate(tc(a, 'text'), { n: num(n), kg: kgText(n), h: num(n / 60, { max: 1 }) })
}

/** Giá trị chỉ số viết cho người đọc (cùng đơn vị với mốc). */
export function valueText(a: Achievement, v: number): string {
  if (a.metric === 'best_at' || a.metric === 'starter_best' || a.metric === 'species_record') return tr('fmt.kg', { v: kgText(v) })
  if (a.metric === 'minutes') return tr('ach.hours', { h: num(v / 60, { max: 1 }) })
  return num(v)
}

/** Phần thưởng của một bậc, viết cho người đọc; không có gì thì null. */
export function rewardText(t: Achievement['tiers'][number], cosmeticName: (id: string) => string): string | null {
  const parts = [t.title ? tr('ach.rewardTitle', { name: nm(t.title) }) : null, t.cosmetic ? tr('ach.rewardCosmetic', { name: cosmeticName(t.cosmetic) }) : null].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

/** Một dòng báo cho các bậc vừa mở (gộp lại để không đẩy mất thông báo con cá). */
/** Bản ngắn cho thông báo trên màn hình (đã có hình cúp nói thay "Thành tích mới"): chỉ tên và bậc. */
export function unlockShort(us: readonly Unlock[]): string {
  return us.map((u) => tr('ach.item', { name: nm(u.achievement), medal: medal(u.tier - 1) })).join(', ')
}

export function unlockText(us: readonly Unlock[], cosmeticName: (id: string) => string): string {
  const items = us.map((u) => tr('ach.item', { name: nm(u.achievement), medal: medal(u.tier - 1) }))
  const gifts = us.flatMap((u) => [u.title ? tr('ach.rewardTitle', { name: nm(u.title) }) : null, u.cosmetic ? tr('ach.quoted', { name: cosmeticName(u.cosmetic) }) : null]).filter(Boolean)
  const head = tr('ach.unlocked', { items: items.join(', ') })
  return gifts.length ? `${head} ${tr('ach.gifts', { gifts: gifts.join(', ') })}` : head
}

