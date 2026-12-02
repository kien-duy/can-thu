/**
 * Mô phỏng một ca câu của người chơi chăm, để đo tác dụng của mồi xả (chỉ dùng trong test cân bằng, chum.test.ts).
 * Tất định theo seed. Người chơi: đã dò đáy, ngồi nhìn phao, giật đúng đợt rỉa đầu; kéo cá mất 15 s + 20 s mỗi kg;
 * móc mồi, quăng lại mất 6 s. Xả mồi đầu ca rồi xả thêm khi ổ nhạt dưới `topUpBelow`; quăng lệch ổ `missM` mét.
 */
import { BAIT, floatOf, LOCATIONS, lineOf, rigOf, SPECIES } from '../content'
import { planSpeciesBite } from './bite'
import { type ChumLevels, type ChumMode, CHUM, chumAfterThrow, chumAtCast, chumDecay, NO_CHUM } from './chum'
import { SINK_MS } from './game'
import { createRng } from './rng'
import { mixAxes, type Setup } from './setup'

export interface ShiftConfig {
  locId: string
  recipeId: string
  rigId: string
  /** mồi cách đáy (cm, âm = treo lửng) */
  offsetCm: number
  /** null = không xả */
  mode: ChumMode | null
  /** phao rơi lệch ổ ngần này mét (mặc định 0: lần nào cũng quăng trúng ổ) */
  missM?: number
}

export interface ShiftResult {
  fish: number
  /** số lần móc tốn cho xả mồi */
  chumUses: number
  casts: number
}

const SHIFT_MS = 2 * 3_600_000
const THROW_MS: Record<ChumMode, number> = { bottom: 4_000, column: SINK_MS + 5_000 }

export function simulateShift(c: ShiftConfig, seed: number, opts: { startThrows?: number; topUpBelow?: number } = {}): ShiftResult {
  const loc = LOCATIONS.find((l) => l.id === c.locId)!
  const recipe = BAIT.recipes.find((r) => r.id === c.recipeId)!
  const rng = createRng(seed)
  const hour = 8 + (seed % 9)
  const base: Setup = {
    bait: mixAxes(recipe.scoops),
    rig: rigOf(c.rigId),
    float: floatOf('phao_nano'),
    line: lineOf('day_10'),
    depthCm: loc.bottomDepthCm + c.offsetCm,
    waterTempC: 28,
    strength: 1,
    castBonusM: 0,
  }
  let levels: ChumLevels = NO_CHUM
  let levelsAt = 0
  const now = (t: number): ChumLevels => ({
    // cả ca tính theo giờ game (planSpeciesBite dưới đây cũng timeScale 1), để số đo cân bằng không đổi theo GAME_SPEED
    bottom: chumDecay('bottom', levels.bottom, levelsAt, t, 1),
    column: chumDecay('column', levels.column, levelsAt, t, 1),
  })
  let t = 0
  let fish = 0
  let chumUses = 0
  let casts = 0
  const throwOnce = (mode: ChumMode) => {
    const l = now(t)
    levels = { ...l, [mode]: chumAfterThrow(mode, l[mode]) }
    levelsAt = t
    chumUses += CHUM[mode].uses
    t += THROW_MS[mode]
  }
  if (c.mode) for (let i = 0; i < (opts.startThrows ?? (c.mode === 'bottom' ? 3 : 2)); i++) throwOnce(c.mode)
  while (t < SHIFT_MS) {
    if (c.mode && now(t)[c.mode] < (opts.topUpBelow ?? 0.4)) throwOnce(c.mode)
    const settledAt = t + SINK_MS
    const plan = planSpeciesBite(rng, loc, SPECIES, { castAt: t, settledAt, hour, setup: { ...base, chumLevels: chumAtCast(now(t), { bottom: 0, column: 0 }, c.missM ?? 0) } })
    casts++
    if (plan.empty) {
      t = plan.dissolveAt + 6_000
      continue
    }
    t = plan.strikeOpen + 300
    if (t > SHIFT_MS) break
    fish++
    t += 15_000 + (plan.weightG / 1000) * 20_000 + 6_000
  }
  return { fish, chumUses, casts }
}

/** Trung bình cá/giờ và lần móc xả/giờ qua `n` ca (seed 1..n). */
export function shiftAverage(c: ShiftConfig, n = 60): { fishPerHour: number; chumUsesPerHour: number } {
  let fish = 0
  let uses = 0
  for (let s = 1; s <= n; s++) {
    const r = simulateShift(c, s)
    fish += r.fish
    uses += r.chumUses
  }
  return { fishPerHour: fish / n / 2, chumUsesPerHour: uses / n / 2 }
}
