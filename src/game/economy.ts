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
import { templateBowlVi } from './labels'
import { mainMixSpecies, templateMix } from './recipes'
import { biteMulsOf, dayKey } from './news'
import { catchXp, chumLevels, HOOK_BOWL, isFreeRod, netBaits, netHookId, newPlayer, type PlayerState, repairCost, salePrice, setupFor, snapCost, soundBottom, throwChum, useBait, wearRod } from './player'

export type PlayStyle = 'diligent' | 'idle' | 'idleFast'
/** Cách người chơi trộn mồi: bài cố định trong bait.json, "Tự động trộn" (80 %), tự trộn tay sát nhất (gần 100 %). */
export type EconMix = 'recipe' | 'auto' | 'best'

export interface EconConfig {
  locId: string
  recipeId: string
  /** chậu mồi: bài `recipeId` (mặc định), "Tự động trộn" (bài mẫu 80 %) hay bài tự trộn sát nhất; xem econBowl */
  mix?: EconMix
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
  /** tính tin chợ cá (game/news.ts) của ngày ca câu: giá bán và hệ số cắn. Mặc định không, như trước khi có tin */
  news?: boolean
  /** móc mồi sống (id trong bait.json liveBaits) thay cho viên mồi từ chậu; tiền mồi = giá hộp / số lần móc mỗi hộp */
  live?: string
  /**
   * Móc cá trong rọng làm mồi (Sông Amazon, con tới 2 kg, con nhẹ nhất trước); rọng chưa có con nào thì móc `live`
   * hoặc chậu. Con đem làm mồi không bán: tiền bán của nó tính vào `netBaitXu`, không vào `sold`.
   */
  netBait?: boolean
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
  /** buộc lại thẻo, lưỡi sau mỗi lần mất thẻo (snapCost, hồ có `snapCostXu`) và mua lại cần bị gãy (mọi hồ) */
  gear: number
  /** tiền bán của số cá trong rọng đã đem làm mồi (EconConfig.netBait): đã trừ khỏi `sold` */
  netBaitXu: number
  /** số con cá trong rọng đã đem làm mồi */
  netBaited: number
  /** số lần gãy cần */
  rodBreaks: number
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
function autoSettle(kept: readonly KeptFish[], locId: string, day?: string) {
  const rel = kept.filter((f) => autoFate(f, locId, day) === 'release')
  const sold = kept.filter((f) => autoFate(f, locId, day) === 'sell').reduce((a, f) => a + saleValueAt(f, locId, day), 0)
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

/** Tiền một chậu mồi trộn theo số muỗng (giá mỗi muỗng = giá gói / số muỗng mỗi gói). */
export function scoopsCostXu(scoops: Record<string, number>): number {
  return Object.entries(scoops).reduce((a, [id, n]) => {
    const ing = BAIT.ingredients.find((x) => x.id === id)!
    return a + (ing.packXu / ing.packScoops) * n
  }, 0)
}

/** Tiền một chậu mồi trộn theo bài. */
export const bowlCostXu = (recipeId: string): number => scoopsCostXu(BAIT.recipes.find((x) => x.id === recipeId)!.scoops)

type Bowl = NonNullable<PlayerState['bowl']>

/**
 * Chậu người chơi trộn cả ca. `recipe`: bài cố định `recipeId`. `auto`: "Tự động trộn", bài mẫu (≤ 80 %) cho loài chính
 * của hồ lúc đầu ca, nước hôm đó, chỗ ngồi mặc định. `best`: bài tự trộn sát nhất cho loài đó (≤ 9 muỗng, không trần),
 * tức người chịu tìm hiểu trộn tay. Nước, giờ trong một ca đổi ít nên trộn lại vẫn là bài đó.
 */
export function econBowl(c: Pick<EconConfig, 'locId' | 'recipeId' | 'mix'>, water: number, hour: number): { bowl: Bowl; scoops: Record<string, number> } {
  if (c.mix === 'auto' || c.mix === 'best') {
    const loc = LOCATIONS.find((l) => l.id === c.locId)!
    const fish = mainMixSpecies(loc, undefined, hour)!
    const m = templateMix(fish, water, c.mix === 'best' ? { cap: 1 } : {})!
    return { scoops: m.scoops, bowl: { axes: mixAxes(m.scoops), uses: BAIT.usesPerBowl, label: templateBowlVi(fish) } }
  }
  const recipe = BAIT.recipes.find((x) => x.id === c.recipeId)!
  return { scoops: recipe.scoops, bowl: { axes: mixAxes(recipe.scoops), uses: BAIT.usesPerBowl, label: recipe.nameVi, recipe: recipe.id } }
}

function startPlayer(c: EconConfig, bowl: Bowl): PlayerState {
  const s = GEAR.starter
  const base = newPlayer()
  const rod = c.rod ?? s.rod
  const line = c.line ?? s.line
  const hook = c.hook ?? s.hook
  const p: PlayerState = {
    ...base,
    xp: 1_000_000,
    owned: { rods: [rod, s.freeRod], lines: [line], floats: [s.float], hooks: [hook] },
    equipped: { rod, line, float: s.float, rig: c.rig ?? s.rig, hook },
    bowl,
    ...(c.live ? { liveStock: { [c.live]: 1_000_000 }, hookBait: c.live } : {}),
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
  // ngày ca câu là seed % 60 ngày kể từ 1/11/2026: 60 ca liền nhau đi qua đủ 60 ngày tin chợ cá
  const newsDay = c.news ? dayKey(t0, TZ) : undefined
  const biteMul = biteMulsOf(newsDay)
  const water = weather.waterTempC
  const timeScale = c.timeScale ?? TIME_SCALE
  const shiftMs = ticketMs(c.hours) * (timeScale / TIME_SCALE)
  const end = t0 + shiftMs
  const cfg: GameConfig = { location: loc, species: SPECIES, seed: seed * 131 + 7, timeScale }
  const mix = econBowl(c, water, startHour)
  const rod = rodOf(c.rod ?? GEAR.starter.rod)
  const throwM = chumThrowM(loc.castDistanceM)
  let p = startPlayer(c, mix.bowl)
  let uses = 0
  let fish = 0
  let grams = 0
  let sold = 0
  let bites = 0
  let missed = 0
  let repairs = 0
  let gear = 0
  let rodBreaks = 0
  let hooks = 0
  let netBaitXu = 0
  let netBaited = 0
  const kept: (KeptFish & { at: number; id: string })[] = []
  let t = t0
  const hourAt = (x: number) => (startHour + Math.floor((x - t0) / 3_600_000)) % 24
  const refill = () => {
    if (!p.bowl || p.bowl.uses <= 0) p = { ...p, bowl: mix.bowl }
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
    // móc cá trong rọng: con nhẹ nhất (loài của nó), rọng hết cá nhỏ thì móc mồi thường
    const netNow = c.netBait ? netBaits(kept, loc.id) : []
    const lightest = netNow.map((b) => b.fish[0]!).sort((a, b) => a.weightG - b.weightG)[0]
    const hookBait = lightest ? netHookId(lightest.speciesId) : c.live ?? HOOK_BOWL
    if (p.hookBait !== hookBait) p = { ...p, hookBait }
    s = reduce(cfg, s, { type: 'release', t: rel, hour: hourAt(rel), setup: setupFor(p, loc, water, rel, weather.kind, biteMul, weather.flood, kept) })
    p = takeBait(p, loc.id, kept)
    if (lightest) {
      kept.splice(kept.findIndex((k) => k.id === lightest.id), 1)
      const xu = salePrice(lightest.speciesId, lightest.weightG, loc.saleFactor, newsDay)
      sold -= xu
      netBaitXu += xu
      netBaited++
    } else if (c.live) hooks++
    else uses++
    const bite = s.bite!
    if (bite.empty) {
      // đàn piranha rỉa sạch mồi: lúc đàn tới có tiếng báo (vờn / quẫy nước), người nửa idle quay lại như lúc cá rỉa,
      // thấy lưỡi trống thì móc mồi mới; mồi rã mà không có cá thì không có tiếng nào, lâu mới để ý
      const strip = bite.strip
      const watching = strip && strip.start <= s.cast!.settledAt + st.watchMs
      t = strip
        ? Math.max(strip.end, watching ? strip.end : strip.start + between(rng, st.reactMs[0], st.reactMs[1])) + REBAIT_MS
        : bite.dissolveAt + between(rng, st.noticeEmptyMs[0], st.noticeEmptyMs[1]) + REBAIT_MS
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
    if (s.fight?.hookedCaiman) {
      // mắc phải cá sấu (sim/caiman.ts): người chơi đọc chữ báo rồi bấm "Cắt dây" sau 1–3 s
      t += between(rng, 1_000, 3_000)
      s = reduce(cfg, s, { type: 'tick', t })
      s = reduce(cfg, s, { type: 'cut', t })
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
    if (s.result) gear += snapCost({ ...p, coins: Number.MAX_SAFE_INTEGER }, loc, s.result).paid
    if (s.result?.kind === 'rod_broke') {
      // cần gãy: mua lại đúng cần đó ở mọi hồ (cần tre bẻ ven bờ thì không tốn), mồi, thẻo đi theo cá.
      // Trước 2026-12-04 chỉ tính ở hồ có `snapCostXu` (Sông Amazon), nên Vực Rồng gãy cần mà bảng không trừ tiền
      rodBreaks++
      if (!isFreeRod(p.equipped.rod)) gear += rod.priceXu
      p = { ...p, durability: {} }
    } else if (s.fight) {
      const w = wearRod(p, p.equipped.rod, fightWear(s.fight, loc.wearMul ?? 1) + (s.result?.kind === 'caiman_cut' ? s.result.cutWear : 0))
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
      kept.push({ id: `${seed}-${fish}`, speciesId: f.speciesId, weightG: f.weightG, at: f.caughtAt })
      sold += salePrice(f.speciesId, f.weightG, loc.saleFactor, newsDay)
    } else missed++
    t += REBAIT_MS
  }
  const live = c.live ? BAIT.liveBaits.find((x) => x.id === c.live)! : undefined
  const bait = (uses * scoopsCostXu(mix.scoops)) / BAIT.usesPerBowl + (live ? (hooks * live.priceXu) / live.hooksPerBox : 0)
  // kẻ trộm cá: đo riêng (stolen, stolenXu), không trừ vào các số khác để bảng cũ đo lại vẫn ra như trước
  const th = thiefLosses(kept, loc.id, end, c.style, seed)
  const stolenXu = [...th.gone].reduce((a, i) => a + salePrice(kept[i]!.speciesId, kept[i]!.weightG, loc.saleFactor, newsDay), 0)
  const repair = repairs + repairCost(p, p.equipped.rod)
  return {
    ms: shiftMs,
    fish,
    kg: grams / 1000,
    sold,
    ticket,
    bait,
    repair,
    gear,
    rodBreaks,
    netBaitXu,
    netBaited,
    net: sold - ticket - bait - repair - gear,
    bites,
    missed,
    catchXp: kept.reduce((a, f) => a + catchXp(f.weightG, false), 0),
    releaseXpOld: kept.reduce((a, f) => a + Math.max(1, Math.round(f.weightG / 300)), 0),
    releaseXp: releaseXp(kept, loc.id),
    ...autoSettle(kept, loc.id, newsDay),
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
  gearPerHour: number
  /** số lần gãy cần mỗi giờ thật */
  rodBreaksPerHour: number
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
  /** EconConfig.netBait: số cá trong rọng đem làm mồi và tiền bán bỏ qua, mỗi giờ thật */
  netBaitedPerHour: number
  netBaitXuPerHour: number
}

/** Trung bình qua `n` ca (seed 1..n). */
export function econAverage(c: EconConfig, n = 100): EconAverage {
  const sum = { ms: 0, fish: 0, kg: 0, sold: 0, ticket: 0, bait: 0, repair: 0, gear: 0, rodBreaks: 0, net: 0, bites: 0, missed: 0, catchXp: 0, releaseXpOld: 0, releaseXp: 0, autoSold: 0, autoXp: 0, autoReleased: 0, stolen: 0, stolenXu: 0, thieves: 0, netBaitXu: 0, netBaited: 0 }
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
    gearPerHour: sum.gear / h,
    rodBreaksPerHour: sum.rodBreaks / h,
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
    netBaitedPerHour: sum.netBaited / h,
    netBaitXuPerHour: sum.netBaitXu / h,
  }
}

/**
 * Cấu hình đo chuẩn của mỗi địa điểm (như các bảng trong replica/economy.md): hồ dịch vụ đồ cấp 1, mồi rô phi, xả đáy;
 * sông cấp 2, cám thơm, xả đáy, cần carbon 4m5 (6H, mua được ở cấp 2; trước 2026-12-04 đo bằng cần tre 3H khởi đầu:
 * khi tính tiền cần gãy ở mọi hồ thì cần tre gãy 0,35 lần mỗi giờ vì cá trên 2,25 kg), dây 1.0. Hồ Đầm Sen cấp 3: cần cứng 5m4 (10H), dây 2.5, lưỡi số 8,
 * ngô chua, câu lửng, xả cột. Hồ núi Mây cấp 4: cần cứng 5m4, dây 2.5, ngô chua, câu lửng, lưỡi số 8, xả cột (trước
 * 2026-12-03 đo bằng cần tre, dây 1.0: khi cần có độ H thì cần tre 3H ở hồ cá 2–12 kg mất nhiều cá, không còn là cách
 * người cấp 4 câu). Hồ Vực Rồng: cần khỏe 7m2 (18H, cấp 5), dây 2.5, lưỡi số 8, mồi mè chua, câu lửng, xả cột (trước
 * 2026-12-04 đo bằng cần lực 6m3 15H: cá 15–45 kg vượt sức cần 25 kg nên gãy 0,6 lần mỗi giờ, 2.700 xu/h tiền mua lại
 * cần; với cần 18H thì dây 2.5 đứt trước, không gãy cần). Sông Amazon cấp 8: cần quái vật 50H, dây 6.0, lưỡi số 12, tôm sống (mồi sống: piranha tới rỉa nhiều
 * hơn), không xả mồi; tính cả tiền buộc lại thẻo (snapCostXu) và mua lại cần gãy.
 */
export const ECON_SETUPS: readonly Omit<EconConfig, 'hours' | 'style'>[] = [
  { locId: 'ho_dong_xanh', recipeId: 'ro_phi', chum: 'bottom' },
  { locId: 'ben_song_lang', recipeId: 'cam_thom', chum: 'bottom', rod: 'can_carbon_45' },
  { locId: 'ho_dam_sen', recipeId: 'tram_chua', chum: 'column', rig: 'lung_10', hook: 'luoi_8', rod: 'can_cung_54', line: 'day_25' },
  { locId: 'ho_nui_may', recipeId: 'tram_chua', chum: 'column', rig: 'lung_10', hook: 'luoi_8', rod: 'can_cung_54', line: 'day_25' },
  { locId: 'ho_vuc_rong', recipeId: 'me_toi', chum: 'column', rig: 'lung_10', hook: 'luoi_8', rod: 'can_khoe_72', line: 'day_25' },
  { locId: 'song_amazon', recipeId: 'me_toi', chum: null, hook: 'luoi_12', rod: 'can_quai_vat_30', line: 'day_60', live: 'tom_song' },
]

/**
 * Tin chợ cá làm thu nhập trung bình theo tháng đổi bao nhiêu, tính thẳng từ bảng loài (không mô phỏng ca câu):
 * mỗi loài của hồ góp vào thu nhập theo trọng số loài × cân điển hình × giá; hệ số trung bình của tháng là trung
 * bình hệ số giá theo tin qua mọi ngày trong tháng, có trọng số như trên. Bỏ qua hệ số cắn và "Tự chọn" (đo bằng
 * `npm run economy -- --news`). Trả về hệ số thu nhập (1 = như không có tin) của từng tháng trong năm `year`.
 */
export function newsIncomeByMonth(locId: string, year: number, priceMul: (speciesId: string, day: string) => number): number[] {
  const loc = LOCATIONS.find((l) => l.id === locId)!
  const share = loc.species.map((ls) => {
    const sp = SPECIES.find((x) => x.id === ls.id)!
    return { id: ls.id, w: sp.mustRelease ? 0 : ls.weight * sp.typicalG * sp.priceXuPerKg }
  })
  const total = share.reduce((a, x) => a + x.w, 0)
  const out: number[] = []
  for (let m = 0; m < 12; m++) {
    const days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
    let sum = 0
    for (let d = 1; d <= days; d++) {
      const day = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      sum += share.reduce((a, x) => a + x.w * priceMul(x.id, day), 0) / total
    }
    out.push(sum / days)
  }
  return out
}
