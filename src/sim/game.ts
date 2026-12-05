/**
 * Máy trạng thái của một ô câu. Hàm thuần: (state, event) -> state. Không đọc đồng hồ, không đụng DOM.
 *
 *   ready ─giữ─▶ charging ─thả─▶ sinking ─▶ waiting ─giật đúng─▶ fighting ⇄ landable ─vớt─▶ result(landed)
 *                                              └─giật sai / cá bỏ đi──────────▶ result(missed)
 *   (chờ: cá rỉa từng đợt; lỡ cửa sổ giật thì cá rỉa lại đợt sau, hết đợt mới bỏ đi. Xem bite.ts)
 *                                                      fighting ─đứt / gãy cần / sổng─▶ result(lost)
 */
import { type Location, type Species, speciesOf } from '../content'
import { judgeStrike, lastRound, onBeatAt, planSpeciesBite, roundAt, type SpeciesBitePlan } from './bite'
import { advanceFight, brokenPart, type FightState, initFight, outcomeOf, STEP_MS } from './fight'
import { createRng } from './rng'
import { chumAtCast, chumLevelsOf, chumTarget } from './chum'
import { baitOffsetCm, type Setup } from './setup'
import { ROD_FITS, rodFit } from './rodFit'
import { stripping } from './piranha'
import { newCaiman, rollCaiman } from './caiman'
import { planAmbush } from './predation'

export const CHARGE_FULL_MS = 1200
export const MIN_POWER = 0.15
export const SINK_MS = 3000
/** Cá bỏ đi sau khi cửa sổ giật của đợt rỉa cuối đóng bao lâu. */
export const LEAVE_AFTER_MS = 3500
/** Máy lag (khung hình thưa) thì trận kéo vẫn tiến, nhưng không quá ngần này mỗi nhịp. */
export const MAX_FIGHT_TICK_MS = 1000
/** Cá đuối nổi đầu cạnh bờ chờ vớt ngần này; quá thì cá hồi sức, lặn xuống kéo tiếp. */
export const LANDABLE_GRACE_MS = 5000

export interface GameConfig {
  location: Location
  species: readonly Species[]
  seed: number
  timeScale: number
}

export interface LandedFish {
  speciesId: string
  weightG: number
  caughtAt: number
  distanceM: number
}

export type Result =
  | { kind: 'landed'; fish: LandedFish }
  | { kind: 'short_cast' }
  | { kind: 'nothing' }
  | { kind: 'too_early'; speciesId: string }
  | { kind: 'too_late'; speciesId: string }
  | { kind: 'gone'; speciesId: string }
  | { kind: 'bait_gone' }
  /** đàn piranha rỉa sạch mồi trên lưỡi (sim/piranha.ts): nhấc cần thấy lưỡi trống */
  | { kind: 'stripped'; by?: 'caiman' }
  /** con săn mồi to (`by`) đớp mất con cá đang kéo (sim/predation.ts); cut = thẻo bị cắt đứt, không thì còn cái đầu */
  | { kind: 'robbed'; speciesId: string; by: string; cut: boolean; weightG: number }
  /** caiman: mắc phải cá sấu (sim/caiman.ts) rồi ghì quá lâu hoặc để nó lôi hết dây */
  | { kind: 'broke'; speciesId: string; weightG: number; caiman?: true }
  | { kind: 'rod_broke'; speciesId: string; weightG: number; rodId?: string; caiman?: true }
  /** mắc phải cá sấu, cắt dây thoát nạn: mất thẻo, lưỡi, mồi; cần mòn thêm (sim/caiman.ts) */
  | { kind: 'caiman_cut'; cutWear: number }
  /** reason 'unhooked' = tuột lưỡi vì lưỡi nhỏ so với cá; 'stiff' = cần quá cứng, cá nhỏ rách mép tuột lưỡi; 'thrown' = cá nhảy văng lưỡi */
  | { kind: 'escaped'; speciesId: string; reason?: 'unhooked' | 'stiff' | 'thrown' }

export type Phase = 'ready' | 'charging' | 'sinking' | 'waiting' | 'fighting' | 'landable' | 'result'

export interface GameState {
  phase: Phase
  casts: number
  chargeStartedAt?: number
  /** chumOffM: phao rơi lệch ổ đang chỉ cho người chơi (chumTarget) bao nhiêu mét, dương = xa hơn ổ; không có ổ thì thiếu */
  cast?: { at: number; settledAt: number; distanceM: number; power: number; chumOffM?: number; strength: number; rodStrength?: number; lineStrength?: number; rodId?: string; ratingH?: number; hookMaxG?: number; flood?: boolean }
  bite?: SpeciesBitePlan
  fight?: FightState
  reeling: boolean
  result?: Result
  lastTick: number
  landableSince?: number
  /** chỗ phao lần quăng gần nhất (m từ bờ), giữ lại sau 'reset' ("Câu tiếp") để xả mồi giữa hai lần quăng vẫn ra đó */
  lastCastM?: number
}

export type GameEvent =
  | { type: 'charge'; t: number }
  | { type: 'release'; t: number; hour: number; setup?: Setup }
  /** paused: tab đang ẩn. Trận kéo đứng yên (không ai cầm cần), các mốc theo giờ vẫn chạy. */
  | { type: 'tick'; t: number; paused?: boolean }
  | { type: 'strike'; t: number }
  | { type: 'reel'; t: number; on: boolean }
  /** dòng cá: nghiêng cần sang trái (-1), phải (1), hoặc giữ thẳng (0) */
  | { type: 'steer'; t: number; side: -1 | 0 | 1 }
  | { type: 'net'; t: number }
  /** cắt dây (chỉ có tác dụng khi đang mắc phải cá sấu) */
  | { type: 'cut'; t: number }
  | { type: 'reset'; t: number }

export function initialState(t: number): GameState {
  return { phase: 'ready', casts: 0, reeling: false, lastTick: t }
}

/** Phao rơi cách bờ bao xa với lực `power` (0..1), tầm quăng của hồ và thưởng tầm của cần. */
export function castDistance(range: readonly [number, number], power: number, bonusM = 0): number {
  return range[0] + (range[1] - range[0]) * power + bonusM * power
}

/** Ngược của castDistance: lực cần để phao rơi ở `distanceM` (0..1, ngoài tầm thì kẹp lại). */
export function powerForDistance(range: readonly [number, number], distanceM: number, bonusM = 0): number {
  return Math.min(1, Math.max(0, (distanceM - range[0]) / Math.max(0.01, range[1] - range[0] + bonusM)))
}

export function chargePower(startedAt: number, t: number): number {
  return Math.min(1, Math.max(0, (t - startedAt) / CHARGE_FULL_MS))
}

export function reduce(cfg: GameConfig, s: GameState, e: GameEvent): GameState {
  switch (e.type) {
    case 'charge':
      if (s.phase !== 'ready' && s.phase !== 'result') return s
      return { ...s, phase: 'charging', chargeStartedAt: e.t, result: undefined, bite: undefined, fight: undefined }

    case 'release': {
      if (s.phase !== 'charging' || s.chargeStartedAt === undefined) return s
      const power = chargePower(s.chargeStartedAt, e.t)
      if (power < MIN_POWER) return { ...s, phase: 'result', result: { kind: 'short_cast' }, chargeStartedAt: undefined }
      const distanceM = castDistance(cfg.location.castDistanceM, power, e.setup?.castBonusM ?? 0)
      const settledAt = e.t + SINK_MS * Math.min(1, cfg.timeScale * 4)
      const rng = createRng(cfg.seed + s.casts * 7919)
      // ổ mồi chỉ hưởng trọn khi phao rơi gần ổ (sim/chum.ts chumAtCast)
      const setup = e.setup?.chumSpots ? { ...e.setup, chumLevels: chumAtCast(chumLevelsOf(e.setup), e.setup.chumSpots, distanceM) } : e.setup
      const bite = planSpeciesBite(rng, cfg.location, cfg.species, {
        castAt: e.t,
        settledAt,
        hour: e.hour,
        timeScale: cfg.timeScale,
        setup,
      })
      const target = e.setup?.chumSpots ? chumTarget(chumLevelsOf(e.setup), e.setup.chumSpots, baitOffsetCm(cfg.location, e.setup)) : null
      return {
        ...s,
        phase: 'sinking',
        casts: s.casts + 1,
        chargeStartedAt: undefined,
        cast: { at: e.t, settledAt, distanceM, power, ...(target ? { chumOffM: distanceM - target.atM } : {}), strength: e.setup?.strength ?? 1, rodStrength: e.setup?.rodStrength ?? 1, lineStrength: e.setup?.lineStrength ?? 1, rodId: e.setup?.rodId, ...(e.setup?.ratingH ? { ratingH: e.setup.ratingH } : {}), hookMaxG: e.setup?.hook?.bestForG[1], ...(e.setup?.flood ? { flood: true } : {}) },
        bite,
        lastTick: e.t,
      }
    }

    case 'tick':
      return tick(cfg, s, e.t, e.paused ?? false)

    case 'strike': {
      if (s.phase !== 'waiting' && s.phase !== 'sinking') return s
      const bite = s.bite!
      // đàn piranha đang rỉa (sim/piranha.ts): giật trúng thì dính một con piranha, không thì cả đàn chạy
      const swarm = stripping(bite.strip, e.t) ? bite.strip! : undefined
      const r = swarm ? (swarm.hookable ? 'hooked' : 'too_early') : judgeStrike(bite, e.t)
      if (r === 'hooked') {
        const speciesId = swarm ? swarm.speciesId : bite.speciesId
        const weightG = swarm ? swarm.weightG : bite.weightG
        const sp = speciesOf(speciesId)
        const c = s.cast!
        // cần hợp cỡ cá không (sim/rodFit.ts): cần yếu thì sức chịu của cần giảm, cần quá cứng thì dễ tuột cá nhỏ
        const fit = c.ratingH ? rodFit(c.ratingH, weightG) : ROD_FITS
        const rodStrength = (c.rodStrength ?? 1) * fit.strengthMul
        const lineStrength = c.lineStrength ?? 1
        const strength = fit.strengthMul === 1 ? c.strength : rodStrength * lineStrength
        const seed = cfg.seed ^ (s.casts * 104729)
        // hồ có cá săn mồi to (Sông Amazon): con nhỏ đang kéo có thể bị đớp (sim/predation.ts)
        const ambush = cfg.location.predation
          ? planAmbush(cfg.location, cfg.species, { preyG: weightG, seed, rodStrength: c.rodStrength ?? 1, lineStrength, ratingH: c.ratingH, hookMaxG: c.hookMaxG, leaderWearMul: cfg.location.leaderWearMul, flood: c.flood })
          : undefined
        // mắc phải cá sấu (sim/caiman.ts): thay cho con cá, không có con săn mồi nào đớp nữa
        const caiman = !swarm && cfg.location.caiman && rollCaiman(cfg.location, seed) ? newCaiman(cfg.location.caiman) : undefined
        const extras = { ...(cfg.location.leaderWearMul ? { leaderWearMul: cfg.location.leaderWearMul } : {}), ...(ambush && !caiman ? { ambush } : {}), ...(caiman ? { caiman } : {}) }
        return {
          ...s,
          phase: 'fighting',
          fight: initFight(sp, weightG, c.distanceM, seed, strength, rodStrength, lineStrength, c.hookMaxG, fit.tearChance, fit.snapChance, extras),
          reeling: false,
          lastTick: e.t,
        }
      }
      // cá sấu đang lôi mồi cá sống: giật cũng hụt, mồi mất
      if (swarm?.by === 'caiman') return { ...s, phase: 'result', result: { kind: 'stripped', by: 'caiman' } }
      if (swarm) return { ...s, phase: 'result', result: { kind: 'too_early', speciesId: swarm.speciesId } }
      const result: Result =
        r === 'nothing' ? { kind: 'nothing' } : { kind: r, speciesId: bite.speciesId }
      return { ...s, phase: 'result', result }
    }

    case 'reel':
      return { ...s, reeling: e.on }

    case 'steer':
      if ((s.phase !== 'fighting' && s.phase !== 'landable') || !s.fight || s.fight.rodSide === e.side) return s
      return { ...s, fight: { ...s.fight, rodSide: e.side } }

    case 'net': {
      if (s.phase !== 'landable' || !s.fight) return s
      const f = s.fight
      return {
        ...s,
        phase: 'result',
        reeling: false,
        result: {
          kind: 'landed',
          fish: { speciesId: f.speciesId, weightG: f.weightG, caughtAt: e.t, distanceM: s.cast!.distanceM },
        },
      }
    }

    case 'cut': {
      if (s.phase !== 'fighting' || !s.fight?.hookedCaiman) return s
      return { ...s, phase: 'result', reeling: false, result: { kind: 'caiman_cut', cutWear: s.fight.hookedCaiman.cutWear }, lastTick: e.t }
    }

    case 'reset':
      if (s.phase !== 'result') return s
      return { ...s, phase: 'ready', result: undefined, bite: undefined, fight: undefined, cast: undefined, lastCastM: s.cast?.distanceM ?? s.lastCastM }
  }
}

/** Chỗ phao lần quăng gần nhất (đang nằm trên nước, vừa nhấc lên, hay đã "Câu tiếp"); chưa quăng lần nào thì thiếu. */
export function floatSpotM(s: GameState): number | undefined {
  return s.cast?.distanceM ?? s.lastCastM
}

function tick(_cfg: GameConfig, s: GameState, t: number, paused: boolean): GameState {
  if (s.phase === 'sinking' && t >= s.cast!.settledAt) s = { ...s, phase: 'waiting' }
  if (s.phase === 'waiting' && s.bite!.empty && t > s.bite!.dissolveAt) {
    const strip = s.bite!.strip
    return { ...s, phase: 'result', result: strip?.cleaned ? (strip.by ? { kind: 'stripped', by: strip.by } : { kind: 'stripped' }) : { kind: 'bait_gone' }, lastTick: t }
  }
  if (s.phase === 'waiting' && !s.bite!.empty && t > lastRound(s.bite!).strikeClose + LEAVE_AFTER_MS) {
    return { ...s, phase: 'result', result: { kind: 'gone', speciesId: s.bite!.speciesId }, lastTick: t }
  }
  if ((s.phase === 'fighting' || s.phase === 'landable') && s.fight) {
    if (paused) return { ...s, reeling: false, fight: s.fight.rodSide === 0 ? s.fight : { ...s.fight, rodSide: 0 }, lastTick: t, landableSince: s.landableSince === undefined ? undefined : t }
    if (s.phase === 'landable') {
      if (t - (s.landableSince ?? t) <= LANDABLE_GRACE_MS) return { ...s, lastTick: t }
      // cá hồi sức, lặn xuống: kéo tiếp
      return { ...s, phase: 'fighting', landableSince: undefined, fight: { ...s.fight, stamina: 0.45, distanceM: 4 }, lastTick: t }
    }
    const raw = Math.max(0, t - s.lastTick)
    const dt = Math.min(MAX_FIGHT_TICK_MS, raw)
    const consumed = Math.floor(dt / STEP_MS) * STEP_MS
    // Phần lẻ chưa đủ một bước (khung hình 16–20 ms) được giữ lại cho nhịp sau, không bị bỏ mất.
    const nextTick = raw > MAX_FIGHT_TICK_MS ? t : s.lastTick + consumed
    if (consumed === 0) return s
    const fight = advanceFight(s.fight, consumed, s.reeling)
    const o = outcomeOf(fight)
    if (o === 'broke') {
      const result: Result =
        brokenPart(fight) === 'rod'
          ? { kind: 'rod_broke', speciesId: fight.speciesId, weightG: fight.weightG, rodId: s.cast?.rodId, ...(fight.hookedCaiman ? { caiman: true as const } : {}) }
          : { kind: 'broke', speciesId: fight.speciesId, weightG: fight.weightG, ...(fight.hookedCaiman ? { caiman: true as const } : {}) }
      return { ...s, fight, phase: 'result', result, lastTick: nextTick }
    }
    if (o === 'robbed') {
      const rb = fight.robbed!
      return { ...s, fight, phase: 'result', result: { kind: 'robbed', speciesId: rb.preyId, by: rb.by, cut: rb.cut, weightG: fight.weightG }, lastTick: nextTick }
    }
    if (o === 'escaped') return { ...s, fight, phase: 'result', result: { kind: 'escaped', speciesId: fight.speciesId, ...(fight.unhooked ? { reason: fight.unhooked === 'stiff' ? ('stiff' as const) : fight.unhooked === 'thrown' ? ('thrown' as const) : ('unhooked' as const) } : {}) }, lastTick: nextTick }
    if (o === 'landable') return { ...s, fight, phase: 'landable', landableSince: t, reeling: false, lastTick: nextTick }
    return { ...s, fight, phase: 'fighting', lastTick: nextTick }
  }
  return { ...s, lastTick: t }
}

/** Trạng thái phao trong lúc chờ, để hiển thị và gợi ý. */
export type WaitStatus = 'settling' | 'quiet' | 'nibbling' | 'window' | 'after'

export function waitStatus(s: GameState, t: number): WaitStatus | undefined {
  if (s.phase === 'sinking') return 'settling'
  if (s.phase !== 'waiting' || !s.bite) return undefined
  // đàn piranha đang rỉa: phao giật lắt nhắt như cá vờn (giật lúc này có khi dính piranha, không phải cá thật)
  if (stripping(s.bite.strip, t)) return 'nibbling'
  if (s.bite.empty || t < s.bite.nibbleStart) return 'quiet'
  // 'after' = cá vừa nhả mồi: giữa hai đợt rỉa, hoặc sau đợt cuối trước khi cá bỏ đi
  const r = roundAt(s.bite, t)
  if (t < r.strikeOpen) return 'nibbling'
  // cá ăn theo nhịp: phao đang nhún giữa hai lần khựng thì chưa phải lúc giật
  if (t <= r.strikeClose) return onBeatAt(s.bite, r, t) ? 'window' : 'nibbling'
  return 'after'
}
