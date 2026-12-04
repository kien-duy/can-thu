/**
 * Cần có hợp cỡ cá không: độ H của cần (content/gear.json `ratingH`) so với cân nặng con cá. Hàm thuần, tất định.
 *
 * Trận kéo (fight.ts) tính sức cá theo cỡ con cá so với cỡ thường của loài, không theo cân nặng thật, nên sức chịu của
 * cần không phân biệt được cá 15 kg với cá 40 kg. rodFit đưa cân nặng thật vào, theo hướng dẫn của chủ dự án:
 * dưới 5H cho cá dưới 3 kg, 5–10H cho cá 3–15 kg, 12–25H cho cá 15–45 kg, 25–50H cho cá Amazon tới 150 kg.
 *
 *   cá nặng hơn sức cần (rodMaxG): cần yếu. Sức chịu của cần trong trận kéo nhân strengthMul (< 1): dây căng nhanh hơn,
 *     quá tải thì cần gãy trước thẻo, cần mòn nhanh hơn (wear.ts tính theo sức cần). Thêm nữa, mỗi nhịp cá vùng chạy có
 *     snapChance cần gãy hoặc thẻo đứt, dù người kéo khéo tới đâu: nặng gấp rưỡi sức cần thì mất chừng 1/3 số cá,
 *     gấp đôi chừng một nửa, gấp ba gần hết.
 *   cá nhẹ hơn rodMinG: cần quá cứng. Phao báo nhỏ đi (signalMul < 1, áp lên cả cú rỉa lẫn cú ăn thật), và nhịp vùng
 *     đầu tiên của trận kéo có tearChance cá rách mép tuột lưỡi.
 * Không bao giờ chặn: chỉ là hệ quả mềm.
 */

/**
 * Cá nặng tối đa (g) mà cần nH kéo thoải mái: 750 g mỗi H tới 4H, rồi thêm 2 kg mỗi H tới 25H (45 kg), rồi thêm 4,2 kg
 * mỗi H (cần sông lớn cho cá Amazon, chủ dự án chốt 2026-12-04): 35H 87 kg, 50H 150 kg.
 */
export const BIG_RIVER_H = 25
export const BIG_RIVER_G_PER_H = 4200
export function rodMaxG(ratingH: number): number {
  if (ratingH <= 4) return 750 * ratingH
  if (ratingH <= BIG_RIVER_H) return 3000 + 2000 * (ratingH - 4)
  return 3000 + 2000 * (BIG_RIVER_H - 4) + BIG_RIVER_G_PER_H * (ratingH - BIG_RIVER_H)
}

/** Cá nhẹ hơn ngần này (g) thì cần nH quá cứng: bằng 1/ROD_STIFF_RATIO sức cần. */
export const ROD_STIFF_RATIO = 10
export const rodMinG = (ratingH: number) => rodMaxG(ratingH) / ROD_STIFF_RATIO

/** Cần yếu: sức chịu nhân (sức cần ÷ cân cá) ^ WEAK_EXP, sàn WEAK_FLOOR; mỗi nhịp vùng gãy / đứt với cơ hội WEAK_SNAP × (cân ÷ sức − 1), trần WEAK_SNAP_MAX. */
export const WEAK_EXP = 0.5
export const WEAK_FLOOR = 0.4
export const WEAK_SNAP = 0.12
export const WEAK_SNAP_MAX = 0.35
/** Cần quá cứng, cá nhẹ hơn rodMinG từ 4 lần trở lên: phao báo nhỏ đi STIFF_SIGNAL, tuột lưỡi STIFF_TEAR. */
export const STIFF_SIGNAL = 0.35
export const STIFF_TEAR = 0.15

export type RodVerdict = 'weak' | 'ok' | 'stiff'

export interface RodFit {
  verdict: RodVerdict
  /** nhân sức chịu của cần trong trận kéo (1 = vừa sức) */
  strengthMul: number
  /** nhân độ to của phao (1 = bình thường) */
  signalMul: number
  /** cơ hội cá tuột lưỡi ở nhịp vùng đầu tiên (0 = không) */
  tearChance: number
  /** cơ hội gãy cần / đứt thẻo ở mỗi nhịp vùng (0 = không) */
  snapChance: number
}

export const ROD_FITS: RodFit = { verdict: 'ok', strengthMul: 1, signalMul: 1, tearChance: 0, snapChance: 0 }

export function rodFit(ratingH: number, weightG: number): RodFit {
  const max = rodMaxG(ratingH)
  if (weightG > max) {
    const over = weightG / max
    return { verdict: 'weak', strengthMul: Math.max(WEAK_FLOOR, over ** -WEAK_EXP), signalMul: 1, tearChance: 0, snapChance: Math.min(WEAK_SNAP_MAX, WEAK_SNAP * (over - 1)) }
  }
  const min = rodMinG(ratingH)
  if (weightG < min) {
    const s = Math.min(1, Math.log(min / weightG) / Math.log(4))
    return { verdict: 'stiff', strengthMul: 1, signalMul: 1 - STIFF_SIGNAL * s, tearChance: STIFF_TEAR * s, snapChance: 0 }
  }
  return ROD_FITS
}

/** Cần nH có nằm trong khoảng H nên dùng của hồ không (hồ không ghi = cần nào cũng hợp). */
export function rodSuits(ratingH: number, rodH: readonly [number, number] | undefined): 'ok' | 'weak' | 'stiff' {
  if (!rodH) return 'ok'
  if (ratingH < rodH[0]) return 'weak'
  if (ratingH > rodH[1]) return 'stiff'
  return 'ok'
}
