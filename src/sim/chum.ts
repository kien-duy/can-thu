/**
 * Hai kiểu xả mồi. Toàn hàm thuần, tất định.
 *
 * - Ổ đáy ('bottom'): nắm mồi chìm xuống, tan ra thành thảm mồi dưới đáy. Gom cá ăn đáy, hợp mồi nằm đáy
 *   (mồi cách đáy từ −6 cm trở lên, như layerFactor). Mỗi nắm đậm thêm ít, tan chậm (lâu nhạt).
 * - Cột lửng ('column', "xả cột"): bóp mồi xả vào lưỡi, quăng ra, mồi chạm đáy là kéo cần lên luôn; mồi tơi rã dần
 *   trên đường chìm, để lại một cột sương mù từ mặt xuống đáy. Gom cá tầng giữa, hợp mồi treo lửng, và cá đứng
 *   trong cột hay đớp mồi ngay lúc mồi đang rơi (câu rơi hành trình). Mỗi lần đậm nhiều, nhưng sương tan nhanh.
 *
 * Xả sai kiểu so với tầng mồi đang câu thì cá tụ ở chỗ mồi không tới: chỉ phí mấy lần móc, như không xả.
 *
 * Ổ nằm ở một chỗ (khoảng cách từ bờ, m): xả đáy ném tay ra chỗ phao (chưa quăng thì giữa tầm quăng), xả cột quăng
 * cần tới đúng tầm quăng lúc đó. Lần quăng sau rơi càng gần ổ thì hưởng càng trọn (chumReach).
 */
import type { Species } from '../content'
import type { Setup } from './setup'
import { TIME_SCALE } from './speed'

export type ChumMode = 'bottom' | 'column'
export const CHUM_MODES: readonly ChumMode[] = ['bottom', 'column']

export interface ChumSpec {
  /** mỗi lần xả làm ổ đậm thêm ngần này (tối đa 1) */
  perThrow: number
  /** sau ngần này thời gian ổ còn một nửa (ms giờ game; ms thật xem chumHalfLifeMs) */
  halfLifeMs: number
  /** số lần móc lấy từ chậu mồi trộn mỗi lần xả */
  uses: number
}

export const CHUM: Record<ChumMode, ChumSpec> = {
  // ba viên to ném tay: ổ lên chậm, tan chậm
  bottom: { perThrow: 0.3, halfLifeMs: 15 * 60_000, uses: 3 },
  // một nắm bóp vào lưỡi: ít mồi hơn mà đậm ngay cả cột nước, nhưng sương tan nhanh
  column: { perThrow: 0.5, halfLifeMs: 5 * 60_000, uses: 2 },
}

/** Phao rơi trong ngần này mét quanh ổ thì hưởng trọn ổ. */
export const CHUM_REACH_FULL_M = 1
/** Lệch ổ từ ngần này mét trở ra thì như không có ổ; ở giữa giảm mượt (smoothstep). */
export const CHUM_REACH_ZERO_M = 4
/** Ổ đậm hết cỡ làm loài hợp ổ (cá đáy với ổ đáy, cá tầng giữa với cột) tụ về nhiều thêm ngần này. */
export const SPECIES_PULL = 0.15
/**
 * Cột đậm hết cỡ, mồi treo lửng: loài ưa mồi rơi nhất (`dropFeeder` = 1: mè, tra) đớp ngay lúc mồi rơi tới ngần này
 * phần số lượt, không phải chờ. Loài khác nhân theo `dropFeeder` của loài (content/species.json).
 */
export const DROP_BITE_MAX = 0.18
/** Cá đớp mồi rơi: bắt đầu rỉa trong ngần này giây sau khi mồi tới tầng (giờ game, chưa nhân timeScale). */
export const DROP_BITE_SEC: readonly [number, number] = [0, 2]

export interface ChumLevels {
  bottom: number
  column: number
}
export const NO_CHUM: ChumLevels = { bottom: 0, column: 0 }

/**
 * Nửa đời của kiểu xả tính bằng ms thật: game nhanh gấp GAME_SPEED (sim/speed.ts) nên ổ cũng tan nhanh gấp ngần ấy.
 * `timeScale` như cfg.timeScale của sim (1 = tính theo giờ game, như mô phỏng cân bằng chumShift.ts).
 */
export const chumHalfLifeMs = (mode: ChumMode, timeScale = TIME_SCALE): number => CHUM[mode].halfLifeMs * timeScale

/** Ổ nhạt dần theo nửa đời của kiểu xả (`at`, `t`: giờ thật, trừ khi `timeScale` = 1). */
export function chumDecay(mode: ChumMode, level: number, at: number, t: number, timeScale = TIME_SCALE): number {
  return level * 0.5 ** (Math.max(0, t - at) / chumHalfLifeMs(mode, timeScale))
}

/** Độ đậm sau một lần xả kiểu `mode` lúc ổ đang đậm `now`. */
export function chumAfterThrow(mode: ChumMode, now: number): number {
  return Math.min(1, now + CHUM[mode].perThrow)
}

/** Gộp hai kiểu thành một số (0..1), cho chỗ chỉ cần biết "có ổ không" (gợi ý, hình vẽ). */
export function chumTotal(l: ChumLevels): number {
  return Math.min(1, l.bottom + l.column)
}

/** Mồi treo lửng (cùng ngưỡng với layerFactor). */
export const isHanging = (offsetCm: number) => offsetCm < -6

/** Mức ổ của Setup; bản cũ chỉ có `chum` (một số) thì coi là ổ đáy. */
export function chumLevelsOf(setup: Setup): ChumLevels {
  return setup.chumLevels ?? { bottom: setup.chum ?? 0, column: 0 }
}

/**
 * Độ đậm có tác dụng lên thời gian chờ (waitFactor): chỉ kiểu hợp tầng mồi. Kiểu lệch tầng không giúp mà cũng không
 * hại (như không xả). Trong khoảng 0..1.
 */
export function chumFit(l: ChumLevels, offsetCm: number): number {
  return Math.max(0, Math.min(1, isHanging(offsetCm) ? l.column : l.bottom))
}

/** Kiểu xả hợp tầng mồi đang câu. */
export const fitChumMode = (offsetCm: number): ChumMode => (isHanging(offsetCm) ? 'column' : 'bottom')

/** Chỗ từng ổ (m từ bờ); thiếu = không biết chỗ (bản lưu cũ), coi như phao luôn trúng ổ. */
export type ChumSpots = Partial<Record<ChumMode, number>>

/** Phần ổ hưởng được khi phao rơi lệch ổ `offM` mét (0..1): trong 1 m là trọn, giảm mượt về 0 ở 4 m. */
export function chumReach(offM: number): number {
  const u = Math.min(1, Math.max(0, (Math.abs(offM) - CHUM_REACH_FULL_M) / (CHUM_REACH_ZERO_M - CHUM_REACH_FULL_M)))
  return 1 - u * u * (3 - 2 * u)
}

/**
 * Báo "trúng ổ" khi còn hưởng ít nhất ngần này phần ổ. Chỉ là ngưỡng hiển thị (chip "Trúng ổ", đoạn ổ trên thanh lực),
 * không đổi cân bằng: dưới ngưỡng thì số mét báo lệch là chỗ đã thiệt thật.
 */
export const CHUM_HIT_REACH = 0.9

/**
 * Lệch ổ tới ngần này mét (hai phía) thì chumReach còn đúng `reach` (mặc định CHUM_HIT_REACH, ra ~1,59 m). Ngược của
 * smoothstep trong chumReach: u = 1/2 − sin(asin(1 − 2y)/3) với y = 1 − reach.
 */
export function chumReachRadiusM(reach = CHUM_HIT_REACH): number {
  if (reach >= 1) return CHUM_REACH_FULL_M
  if (reach <= 0) return CHUM_REACH_ZERO_M
  const u = 0.5 - Math.sin(Math.asin(1 - 2 * (1 - reach)) / 3)
  return CHUM_REACH_FULL_M + u * (CHUM_REACH_ZERO_M - CHUM_REACH_FULL_M)
}

/** Phao rơi lệch ổ `offM` mét thì có tính là "trúng ổ" không (cùng một ngưỡng cho chip và đoạn ổ trên thanh lực). */
export const chumHit = (offM: number) => Math.abs(offM) <= chumReachRadiusM()

/** Mức ổ hưởng được ở chỗ phao rơi `distanceM`: mỗi kiểu nhân với chumReach theo khoảng lệch tới ổ của kiểu đó. */
export function chumAtCast(l: ChumLevels, spots: ChumSpots | undefined, distanceM: number): ChumLevels {
  const at = (mode: ChumMode) => (spots?.[mode] === undefined ? l[mode] : l[mode] * chumReach(distanceM - spots[mode]))
  return { bottom: at('bottom'), column: at('column') }
}

/**
 * Chỗ ổ của lần xả mới (m): ném tay ra chỗ phao đang nằm, hoặc quăng cần tới tầm quăng lần trước (`floatM`, cả hai
 * kiểu đều là chỗ phao rơi lần gần nhất); chưa quăng lần nào thì giữa tầm quăng của hồ (tầm ném tay).
 */
export function chumThrowM(castDistanceM: readonly [number, number], floatM?: number): number {
  return floatM ?? (castDistanceM[0] + castDistanceM[1]) / 2
}

/**
 * Chỗ ổ sau khi xả thêm ở `throwM`: ổ cũ (còn đậm `level`, ở `atM`) và nắm mới (`add`) gộp lại, chỗ ổ dịch về
 * chỗ mới theo tỉ lệ độ đậm. Ổ cũ đã tan hết hay chưa biết chỗ thì ổ ở chỗ mới.
 */
export function chumSpotAfterThrow(level: number, atM: number | undefined, add: number, throwM: number): number {
  if (atM === undefined || level <= 0) return throwM
  return (atM * level + throwM * add) / (level + add)
}

/**
 * Ổ nào để chỉ cho người chơi (vạch trên thanh lực, "trúng ổ"/"lệch ổ"): kiểu hợp tầng mồi nếu còn đậm, không thì
 * kiểu kia; ổ nhạt dưới `min` hoặc chưa biết chỗ thì bỏ qua.
 */
export function chumTarget(l: ChumLevels, spots: ChumSpots | undefined, offsetCm: number, min = 0.05): { mode: ChumMode; atM: number } | null {
  const fit = fitChumMode(offsetCm)
  for (const mode of [fit, fit === 'bottom' ? 'column' : 'bottom'] as const) {
    const atM = spots?.[mode]
    if (atM !== undefined && l[mode] >= min) return { mode, atM }
  }
  return null
}

/**
 * Ổ gom loài nào về: ổ đáy gom cá đáy, cột lửng gom cá tầng giữa. Chỉ tính khi mồi câu nằm đúng tầng của ổ:
 * cá đáy rúc ăn thảm mồi thì không ngoi lên mồi treo, cá tầng giữa đứng trong cột thì không xuống tận đáy.
 */
export function chumSpeciesFactor(s: Species, l: ChumLevels, offsetCm: number): number {
  const hanging = isHanging(offsetCm)
  const level = s.layer === 'bottom' ? (hanging ? 0 : l.bottom) : hanging ? l.column : 0
  return 1 + SPECIES_PULL * Math.min(1, level)
}

/**
 * Xác suất cá đớp mồi đang rơi qua cột sương: chỉ cá tầng giữa, chỉ khi mồi treo lửng (cân nhẹ, mồi rơi chậm), tỉ lệ
 * với độ ưa mồi rơi của loài (`dropFeeder`) và độ đậm của cột.
 */
export function dropBiteChance(s: Species, l: ChumLevels, offsetCm: number): number {
  if (s.layer === 'bottom' || !isHanging(offsetCm)) return 0
  return DROP_BITE_MAX * s.dropFeeder * Math.min(1, l.column)
}
