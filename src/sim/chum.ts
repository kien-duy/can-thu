/**
 * Hai kiểu xả mồi. Toàn hàm thuần, tất định.
 *
 * - Ổ đáy ('bottom'): nắm mồi chìm xuống, tan ra thành thảm mồi dưới đáy. Gom cá ăn đáy, hợp mồi nằm đáy
 *   (mồi cách đáy từ −6 cm trở lên, như layerFactor). Mỗi nắm đậm thêm ít, tan chậm (lâu nhạt).
 * - Cột lửng ('column', "xả cột"): bóp mồi xả vào lưỡi, quăng ra, mồi chạm đáy là kéo cần lên luôn; mồi tơi rã dần
 *   trên đường chìm, để lại một cột sương mù từ mặt xuống đáy. Gom cá tầng giữa, hợp mồi treo lửng, và cá đứng
 *   trong cột hay đớp mồi ngay lúc mồi đang rơi (câu rơi hành trình). Mỗi lần đậm nhiều, nhưng sương tan nhanh.
 *
 * Xả sai kiểu so với tầng mồi đang câu thì cá tụ ở chỗ mồi không tới: chỉ còn một phần nhỏ tác dụng (OFF_LAYER).
 */
import type { Species } from '../content'
import type { Setup } from './setup'

export type ChumMode = 'bottom' | 'column'
export const CHUM_MODES: readonly ChumMode[] = ['bottom', 'column']

export interface ChumSpec {
  /** mỗi lần xả làm ổ đậm thêm ngần này (tối đa 1) */
  perThrow: number
  /** sau ngần này thời gian ổ còn một nửa (ms) */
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

/**
 * Xả sai tầng (ổ đáy mà câu lửng, cột lửng mà mồi nằm đáy): cá tụ ở chỗ mồi không tới, mải ăn ổ mà bỏ qua mồi câu,
 * nên còn chờ lâu hơn cả không xả. Mỗi phần ổ sai tầng trừ đi ngần này phần ổ đúng tầng.
 */
export const OFF_LAYER = -0.6
/** Ổ đậm hết cỡ làm loài hợp ổ (cá đáy với ổ đáy, cá tầng giữa với cột) tụ về nhiều thêm ngần này. */
export const SPECIES_PULL = 0.15
/** Cột đậm hết cỡ, mồi treo lửng: ngần này phần cá tầng giữa đớp ngay lúc mồi rơi tới, không phải chờ. */
export const DROP_BITE_MAX = 0.15
/** Cá đớp mồi rơi: bắt đầu rỉa trong ngần này giây sau khi mồi tới tầng (chưa nhân timeScale). */
export const DROP_BITE_SEC: readonly [number, number] = [0, 2]

export interface ChumLevels {
  bottom: number
  column: number
}
export const NO_CHUM: ChumLevels = { bottom: 0, column: 0 }

/** Ổ nhạt dần theo nửa đời của kiểu xả. */
export function chumDecay(mode: ChumMode, level: number, at: number, t: number): number {
  return level * 0.5 ** (Math.max(0, t - at) / CHUM[mode].halfLifeMs)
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
 * Độ đậm có tác dụng lên thời gian chờ (waitFactor): kiểu hợp tầng mồi tính đủ, kiểu lệch tầng trừ đi (OFF_LAYER).
 * Âm = xả sai làm cá tới chậm hơn không xả. Trong khoảng −0,5..1.
 */
export function chumFit(l: ChumLevels, offsetCm: number): number {
  const [fit, off] = isHanging(offsetCm) ? [l.column, l.bottom] : [l.bottom, l.column]
  return Math.max(-0.5, Math.min(1, Math.min(1, fit) + OFF_LAYER * Math.min(1, off)))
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

/** Xác suất cá đớp mồi đang rơi qua cột sương: chỉ cá tầng giữa, chỉ khi mồi treo lửng (cân nhẹ, mồi rơi chậm). */
export function dropBiteChance(s: Species, l: ChumLevels, offsetCm: number): number {
  if (s.layer === 'bottom' || !isHanging(offsetCm)) return 0
  return DROP_BITE_MAX * Math.min(1, l.column)
}
