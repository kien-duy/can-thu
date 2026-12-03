/**
 * Mô phỏng một ca câu trọn vẹn để đo thu nhập (replica/economy.md): chạy đúng `reduce` của src/sim/game.ts và các hàm
 * của player.ts, theo giờ thật ở tốc độ game hiện tại (TIME_SCALE, src/sim/speed.ts). Tất định theo seed.
 *
 * Trước đây bảng trong economy.md do một script tạm (không nằm trong repo) đo; mô hình người chơi dưới đây viết lại
 * theo đúng mô tả trong đó, để lần sau đo lại được:
 *   - chăm: ngồi nhìn phao suốt, giật đúng cửa sổ 92 % số lần, quăng lại ngay;
 *   - nửa idle: quăng xong nhìn phao thêm 30 s; sau đó chỉ quay lại khi có báo rỉa, chậm 20–60 s, giật đúng 85 %;
 *     mồi rã mà không có cá thì 0–5 phút sau mới để ý;
 *   - nửa idle nhanh: như trên nhưng quay lại sau 5–25 s.
 * Người chơi đã dò đáy, trộn bài mồi cho loài chính, xả mồi mở ổ đầu ca rồi xả thêm khi ổ nhạt dưới 0,4, quăng trúng ổ.
 * Kéo cá như `fightUntilLandable` (tests/e2e/helpers.ts). Hết vé là hết ca (con đang kéo dở vẫn được kéo nốt), bán cả
 * rọng. Tiền mồi tính theo số lần móc đã dùng; tiền sửa cần là tiền sửa hết chỗ mòn trong ca.
 *
 * Chỉ dùng cho test cân bằng và scripts/economy.ts; game không gọi tới.
 */
import { BAIT, boxOf, GEAR, LOCATIONS, rodOf, SPECIES, THIEVES } from '../content'
import { roundsOf } from '../sim/bite'
import { CHUM, type ChumMode, chumThrowM } from '../sim/chum'
import { CHARGE_FULL_MS, type GameConfig, type GameState, initialState, LEAVE_AFTER_MS, powerForDistance, reduce } from '../sim/game'
import { between, createRng } from '../sim/rng'
import { mixAxes } from '../sim/setup'
import { ticketMs, TIME_SCALE } from '../sim/speed'
import { fightWear } from '../sim/wear'
import { nextWave, pickVictim, spawnWave } from '../sim/thieves'
import { weatherFor } from '../sim/world'
import { autoFate, type KeptFish, mustRelease, releaseXp, saleValueAt } from './keepnet'
import { catchXp, chumLevels, newPlayer, type PlayerState, repairCost, salePrice, setupFor, soundBottom, throwChum, useBait, wearRod } from './player'

export type PlayStyle = 'diligent' | 'idle' | 'idleFast'

export interface EconConfig {
  locId: string
  recipeId: string
  /** null = không xả mồi */
  chum: ChumMode | null
  /** số giờ vé (giờ game) */
  hours: number
  style: PlayStyle
  rig?: string
  hook?: string
  rod?: string
  line?: string
  /** mặc định TIME_SCALE (tốc độ game hiện tại); 1 = như trước khi game chạy nhanh gấp đôi, để so với số đo cũ */
  timeScale?: number
}

export interface EconResult {
  /** độ dài ca, ms thật */
  ms: number
  fish: number
  kg: number
  sold: number
  ticket: number
  bait: number
  repair: number
  net: number
  bites: number
  missed: number
  /** kinh nghiệm câu cá (catchXp, chưa tính thưởng loài mới) */
  catchXp: number
  /** thả cả rọng: kinh nghiệm theo công thức cũ (max(1, gam / 300)) và công thức đang dùng (game/keepnet.ts) */
  releaseXpOld: number
  releaseXp: number
  /** "Tự chọn" (game/keepnet.ts autoFate): xu bán được, kinh nghiệm thả được, số con thả */
  autoSold: number
  autoXp: number
  autoReleased: number
  /** kẻ trộm cá (thieveLosses): số con bị lấy, giá bán của chúng, số con kẻ trộm tới */
  stolen: number
  stolenXu: number
  thieves: number
}

/**
 * Người chơi đuổi kẻ trộm thế nào: chăm thì nhìn cảnh suốt, nghe còi là bấm sau 2–8 s; nửa idle ở tab khác (kẻ trộm
 * đi chậm awayMul lần), nghe còi quay lại chậm như lúc cá rỉa. `miss`: tỉ lệ lần không nghe, không ở đó.
 */
const THIEF_STYLE: Record<PlayStyle, { reactMs: readonly [number, number]; miss: number; away: boolean }> = {
  diligent: { reactMs: [2_000, 8_000], miss: 0.03, away: false },
  idleFast: { reactMs: [5_000, 25_000], miss: 0.1, away: true },
  idle: { reactMs: [20_000, 60_000], miss: 0.2, away: true },
}

/**
 * Kẻ trộm cá trong một ca đã câu xong (sim/thieves.ts, đúng lịch và luật của game, thùng xốp): `fish` là cá vào thùng
 * theo thời điểm. Trả về các con bị lấy (chỉ số trong `fish`) và số kẻ trộm đã tới.
 */
export function thiefLosses(fish: readonly (KeptFish & { at: number })[], locId: string, end: number, style: PlayStyle, seed: number, box = boxOf(undefined)): { gone: Set<number>; thieves: number } {
  const gone = new Set<number>()
  const kind = THIEVES.locations[locId]
  if (!kind || fish.length === 0) return { gone, thieves: 0 }
  const R = THIEVES.rules
  const st = THIEF_STYLE[style]
  const rng = createRng(seed * 104_729 + 3)
  const inBox = (t: number) => fish.flatMap((f, i) => (f.at <= t && !gone.has(i) ? [{ ...f, id: String(i) }] : []))
  let size = 1
  let n = 0
  let thieves = 0
  let wave = nextWave(rng, fish[0]!.at, 1, n, R)
  while (wave.at < end) {
    if (!pickVictim(inBox(wave.at), mustRelease)) {
      wave = nextWave(rng, wave.at, size, ++n, R)
      continue
    }
    let stole = false
    let last = wave.at
    for (const r of spawnWave(rng, wave, kind, box, R, st.away)) {
      if (r.spawnAt >= end) break
      thieves++
      const react = r.spawnAt + between(rng, st.reactMs[0], st.reactMs[1])
      if (rng() >= st.miss && react < r.deadline) {
        last = Math.max(last, react)
        continue
      }
      last = Math.max(last, r.deadline)
      if (r.blocked || r.deadline >= end) continue
      const v = pickVictim(inBox(r.deadline), mustRelease)
      if (v) {
        gone.add(Number(v.id))
        stole = true
      }
    }
    size = stole ? Math.min(R.maxWave, size + 1) : 1
    wave = nextWave(rng, last, size, ++n, R)
  }
  return { gone, thieves }
}

/** Bán hay thả theo "Tự chọn" cho một rọng. */
function autoSettle(kept: readonly KeptFish[], locId: string) {
  const rel = kept.filter((f) => autoFate(f, locId) === 'release')
  const sold = kept.filter((f) => autoFate(f, locId) === 'sell').reduce((a, f) => a + saleValueAt(f, locId), 0)
  return { autoSold: sold, autoXp: releaseXp(rel, locId), autoReleased: rel.length }
}

const STYLE: Record<PlayStyle, { accuracy: number; watchMs: number; reactMs: readonly [number, number]; noticeEmptyMs: readonly [number, number] }> = {
  diligent: { accuracy: 0.92, watchMs: Infinity, reactMs: [0, 0], noticeEmptyMs: [0, 2_000] },
  idle: { accuracy: 0.85, watchMs: 30_000, reactMs: [20_000, 60_000], noticeEmptyMs: [0, 300_000] },
  idleFast: { accuracy: 0.85, watchMs: 30_000, reactMs: [5_000, 25_000], noticeEmptyMs: [0, 300_000] },
}
/** móc mồi, quăng lại / gỡ cá, móc mồi */
const REBAIT_MS = 6_000
const THROW_MS: Record<ChumMode, number> = { bottom: 4_000, column: 8_000 }
const TZ = 'Asia/Ho_Chi_Minh'
/** player.useBait không phải React hook (lint nhầm vì tên bắt đầu bằng "use") */
const takeBait = useBait

/** Tiền một chậu mồi trộn theo bài (giá mỗi muỗng = giá gói / số muỗng mỗi gói). */
export function bowlCostXu(recipeId: string): number {
  const r = BAIT.recipes.find((x) => x.id === recipeId)!
  return Object.entries(r.scoops).reduce((a, [id, n]) => {
    const ing = BAIT.ingredients.find((x) => x.id === id)!
    return a + (ing.packXu / ing.packScoops) * n
  }, 0)
}

function startPlayer(c: EconConfig): PlayerState {
  const s = GEAR.starter
  const base = newPlayer()
  const rod = c.rod ?? s.rod
  const line = c.line ?? s.line
  const hook = c.hook ?? s.hook
  const recipe = BAIT.recipes.find((x) => x.id === c.recipeId)!
  const p: PlayerState = {
    ...base,
    xp: 1_000_000,
    owned: { rods: [rod, s.freeRod], lines: [line], floats: [s.float], hooks: [hook] },
    equipped: { rod, line, float: s.float, rig: c.rig ?? s.rig, hook },
    bowl: { axes: mixAxes(recipe.scoops), uses: BAIT.usesPerBowl, label: recipe.nameVi, recipe: recipe.id },
  }
  return soundBottom(p, LOCATIONS.find((l) => l.id === c.locId)!)
}

export function simulateEconShift(c: EconConfig, seed: number): EconResult {
  const loc = LOCATIONS.find((l) => l.id === c.locId)!
  const ticket = loc.tickets.find((x) => x.hours === c.hours)?.priceXu ?? 0
  const st = STYLE[c.style]
  const rng = createRng(seed * 7919 + 17)
  const day = Date.UTC(2026, 10, 1) + (seed % 60) * 86_400_000
  const startHour = 8 + (seed % 9)
  const t0 = day + (startHour - 7) * 3_600_000 // giờ Việt Nam = UTC+7
  const weather = weatherFor(t0, loc, TZ)
  const water = weather.waterTempC
  const timeScale = c.timeScale ?? TIME_SCALE
  const shiftMs = ticketMs(c.hours) * (timeScale / TIME_SCALE)
  const end = t0 + shiftMs
  const cfg: GameConfig = { location: loc, species: SPECIES, seed: seed * 131 + 7, timeScale }
  const recipe = BAIT.recipes.find((x) => x.id === c.recipeId)!
  const rod = rodOf(c.rod ?? GEAR.starter.rod)
  const throwM = chumThrowM(loc.castDistanceM)
  let p = startPlayer(c)
  let uses = 0
  let fish = 0
  let grams = 0
  let sold = 0
  let bites = 0
  let missed = 0
  let repairs = 0
  const kept: (KeptFish & { at: number })[] = []
  let t = t0
  const hourAt = (x: number) => (startHour + Math.floor((x - t0) / 3_600_000)) % 24
  const refill = () => {
    if (!p.bowl || p.bowl.uses <= 0) p = { ...p, bowl: { axes: mixAxes(recipe.scoops), uses: BAIT.usesPerBowl, label: recipe.nameVi, recipe: recipe.id } }
  }
  const chumOnce = (mode: ChumMode) => {
    if (!p.bowl || p.bowl.uses < CHUM[mode].uses) p = { ...p, bowl: null }
    refill()
    const r = throwChum(p, loc.id, t, mode, throwM)
    if (r.ok) p = r.state
    uses += CHUM[mode].uses
    t += THROW_MS[mode]
  }
  if (c.chum) for (let i = 0; i < (c.chum === 'bottom' ? 3 : 2); i++) chumOnce(c.chum)
  while (t < end) {
    if (c.chum && chumLevels(p, loc.id, t)[c.chum] < 0.4) chumOnce(c.chum)
    refill()
    const power = powerForDistance(loc.castDistanceM, throwM, rod.castBonusM)
    let s: GameState = reduce(cfg, { ...initialState(t), casts: Math.floor(rng() * 1e6) }, { type: 'charge', t })
    const rel = t + Math.max(0.2, power) * CHARGE_FULL_MS
    s = reduce(cfg, s, { type: 'release', t: rel, hour: hourAt(rel), setup: setupFor(p, loc, water, rel, weather.kind) })
    p = takeBait(p)
    uses++
    const bite = s.bite!
    if (bite.empty) {
      t = bite.dissolveAt + between(rng, st.noticeEmptyMs[0], st.noticeEmptyMs[1]) + REBAIT_MS
      continue
    }
    bites++
    const rounds = roundsOf(bite)
    const watching = rounds[0]!.nibbleStart <= s.cast!.settledAt + st.watchMs
    const back = watching ? -Infinity : rounds[0]!.nibbleStart + between(rng, st.reactMs[0], st.reactMs[1])
    const round = rounds.find((r) => r.strikeOpen >= back + 300)
    const lastClose = rounds[rounds.length - 1]!.strikeClose
    if (!round || round.strikeOpen > end) {
      // cá bỏ đi trước khi người chơi quay lại (hoặc hết vé trước lúc cá ăn thật)
      missed++
      t = Math.max(back, lastClose + LEAVE_AFTER_MS) + REBAIT_MS
      continue
    }
    const windowMs = round.strikeClose - round.strikeOpen
    const good = rng() < st.accuracy
    const at = good ? round.strikeOpen + Math.min(300, windowMs / 2) : round.strikeOpen - 400
    s = reduce(cfg, s, { type: 'tick', t: Math.min(at, s.cast!.settledAt) })
    s = reduce(cfg, s, { type: 'tick', t: at })
    s = reduce(cfg, s, { type: 'strike', t: at })
    t = at
    if (s.phase !== 'fighting') {
      missed++
      t += REBAIT_MS
      continue
    }
    for (let i = 0; i < 6000 && s.phase === 'fighting'; i++) {
      const f = s.fight!
      s = reduce(cfg, s, { type: 'steer', t, side: f.fishDir === 0 ? 0 : f.fishDir === 1 ? -1 : 1 })
      s = reduce(cfg, s, { type: 'reel', t, on: f.tension < 0.7 })
      t += 60
      s = reduce(cfg, s, { type: 'tick', t })
      t += 60
      s = reduce(cfg, s, { type: 'tick', t })
    }
    if (s.phase === 'landable') s = reduce(cfg, s, { type: 'net', t: t + 500 })
    if (s.fight) {
      const w = wearRod(p, p.equipped.rod, fightWear(s.fight))
      p = w.state
      // người chơi cẩn thận: game báo cần sắp gãy thì sửa ngay
      if (w.event === 'low') {
        repairs += repairCost(p, p.equipped.rod)
        p = { ...p, durability: {} }
      }
    }
    if (s.result?.kind === 'landed') {
      const f = s.result.fish
      fish++
      grams += f.weightG
      kept.push({ speciesId: f.speciesId, weightG: f.weightG, at: f.caughtAt })
      sold += salePrice(f.speciesId, f.weightG, loc.saleFactor)
    } else missed++
    t += REBAIT_MS
  }
  const bait = (uses * bowlCostXu(c.recipeId)) / BAIT.usesPerBowl
  // kẻ trộm cá: đo riêng (stolen, stolenXu), không trừ vào các số khác để bảng cũ đo lại vẫn ra như trước
  const th = thiefLosses(kept, loc.id, end, c.style, seed)
  const stolenXu = [...th.gone].reduce((a, i) => a + salePrice(kept[i]!.speciesId, kept[i]!.weightG, loc.saleFactor), 0)
  const repair = repairs + repairCost(p, p.equipped.rod)
  return {
    ms: shiftMs,
    fish,
    kg: grams / 1000,
    sold,
    ticket,
    bait,
    repair,
    net: sold - ticket - bait - repair,
    bites,
    missed,
    catchXp: kept.reduce((a, f) => a + catchXp(f.weightG, false), 0),
    releaseXpOld: kept.reduce((a, f) => a + Math.max(1, Math.round(f.weightG / 300)), 0),
    releaseXp: releaseXp(kept, loc.id),
    ...autoSettle(kept, loc.id),
    stolen: th.gone.size,
    stolenXu,
    thieves: th.thieves,
  }
}

export interface EconAverage {
  /** mỗi giờ thật */
  fishPerHour: number
  kgPerHour: number
  soldPerHour: number
  ticketPerHour: number
  baitPerHour: number
  repairPerHour: number
  netPerHour: number
  /** lãi trung bình mỗi ca */
  netPerShift: number
  /** cá trung bình mỗi ca */
  fishPerShift: number
  /** tỉ lệ lượt có cá tới mà không lên bờ */
  missRate: number
  /** tỉ lệ số ca bị lỗ */
  lossShare: number
  /** mỗi giờ thật, xem EconResult */
  catchXpPerHour: number
  releaseXpOldPerHour: number
  releaseXpPerHour: number
  autoSoldPerHour: number
  autoXpPerHour: number
  /** phần số cá "Tự chọn" thả */
  autoReleaseShare: number
  /** kẻ trộm cá mỗi giờ thật: số con tới, số cá bị lấy, xu mất; phần tiền bán bị mất */
  thievesPerHour: number
  stolenPerHour: number
  stolenXuPerHour: number
  stolenShare: number
}

/** Trung bình qua `n` ca (seed 1..n). */
export function econAverage(c: EconConfig, n = 100): EconAverage {
  const sum = { ms: 0, fish: 0, kg: 0, sold: 0, ticket: 0, bait: 0, repair: 0, net: 0, bites: 0, missed: 0, catchXp: 0, releaseXpOld: 0, releaseXp: 0, autoSold: 0, autoXp: 0, autoReleased: 0, stolen: 0, stolenXu: 0, thieves: 0 }
  let losses = 0
  for (let seed = 1; seed <= n; seed++) {
    const r = simulateEconShift(c, seed)
    for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += r[k]
    if (r.net < 0) losses++
  }
  const h = sum.ms / 3_600_000
  return {
    fishPerHour: sum.fish / h,
    kgPerHour: sum.kg / h,
    soldPerHour: sum.sold / h,
    ticketPerHour: sum.ticket / h,
    baitPerHour: sum.bait / h,
    repairPerHour: sum.repair / h,
    netPerHour: sum.net / h,
    netPerShift: sum.net / n,
    fishPerShift: sum.fish / n,
    missRate: sum.bites ? sum.missed / sum.bites : 0,
    lossShare: losses / n,
    catchXpPerHour: sum.catchXp / h,
    releaseXpOldPerHour: sum.releaseXpOld / h,
    releaseXpPerHour: sum.releaseXp / h,
    autoSoldPerHour: sum.autoSold / h,
    autoXpPerHour: sum.autoXp / h,
    autoReleaseShare: sum.fish ? sum.autoReleased / sum.fish : 0,
    thievesPerHour: sum.thieves / h,
    stolenPerHour: sum.stolen / h,
    stolenXuPerHour: sum.stolenXu / h,
    stolenShare: sum.sold ? sum.stolenXu / sum.sold : 0,
  }
}

/**
 * Cấu hình đo chuẩn của mỗi địa điểm (như các bảng trong replica/economy.md): hồ dịch vụ đồ cấp 1, mồi rô phi, xả đáy;
 * sông cấp 2, cám thơm, xả đáy; hồ núi cấp 4, ngô chua, câu lửng, lưỡi số 8, xả cột. Cần tre, dây 1.0 khởi đầu.
 */
export const ECON_SETUPS: readonly Omit<EconConfig, 'hours' | 'style'>[] = [
  { locId: 'ho_dong_xanh', recipeId: 'ro_phi', chum: 'bottom' },
  { locId: 'ben_song_lang', recipeId: 'cam_thom', chum: 'bottom' },
  { locId: 'ho_nui_may', recipeId: 'tram_chua', chum: 'column', rig: 'lung_10', hook: 'luoi_8' },
]
