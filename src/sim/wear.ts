/**
 * Độ mòn cần câu sau mỗi trận kéo. Hàm thuần, tất định: chỉ đọc sổ ghi trong FightState (fight.ts).
 *
 * Đơn vị là "điểm bền": một trận kéo cá cỡ thường ở hồ dịch vụ (~0,6 kg) bằng cần tre, kéo đúng bài, mòn chừng 1 điểm.
 * Độ bền tối đa của từng cần nằm trong content/gear.json (`durability`): cành tre 8, cần tre 150, carbon 400, cần cứng 1000.
 *
 *   mòn = WEAR_BASE                                   mỗi trận một ít, dù cá nhỏ
 *       + WEAR_PER_SIZE × cân cá ÷ (WEAR_REF_G × sức cần)   cá to so với cần thì cần oằn nhiều (có trần)
 *       + WEAR_PER_STRAIN_S × số giây dây căng ≥ 0,85
 *       + WEAR_PER_OVER_S × số giây quá tải (độ căng ≥ 1)
 *       + WEAR_NEAR_BREAK nếu có lần quá tải liên tục ≥ NEAR_BREAK_MS (suýt gãy: cần nứt)
 */
import type { FightState } from './fight'

export const WEAR_BASE = 0.5
export const WEAR_PER_SIZE = 0.5
/** cá cỡ này (g) trên cần sức 1 thì phần "cá to" mòn đúng WEAR_PER_SIZE */
export const WEAR_REF_G = 600
/** phần "cá to" tối đa ngần này lần WEAR_PER_SIZE (cá 2,4 kg trở lên trên cần tre) */
export const WEAR_SIZE_CAP = 4
export const WEAR_PER_STRAIN_S = 0.5
export const WEAR_PER_OVER_S = 10
/** quá tải liên tục ngần này (ms) là suýt gãy; OVERLOAD_MS (400 ms) là gãy hẳn */
export const NEAR_BREAK_MS = 250
export const WEAR_NEAR_BREAK = 5

/** Còn dưới ngần này phần độ bền thì báo "cần sắp gãy, nên sửa". */
export const LOW_DURABILITY = 0.25
/** Sửa hết chỗ mòn từ gần 0 tốn ngần này phần giá cần mới (sửa từng phần thì tính theo phần đã mòn). */
export const REPAIR_SHARE = 0.4

export type WearInput = Pick<FightState, 'weightG' | 'rodStrength' | 'strainMs' | 'overTotalMs' | 'maxOverloadMs'>

/** Số điểm bền cần mất sau một trận kéo (làm tròn 0,1). `mul`: hồ mòn cần nhanh hơn (Location.wearMul, Sông Amazon). */
export function fightWear(f: WearInput, mul = 1): number {
  const size = Math.min(WEAR_SIZE_CAP, f.weightG / (WEAR_REF_G * Math.max(0.1, f.rodStrength)))
  const strain = ((f.strainMs ?? 0) / 1000) * WEAR_PER_STRAIN_S
  const over = ((f.overTotalMs ?? 0) / 1000) * WEAR_PER_OVER_S
  const near = (f.maxOverloadMs ?? 0) >= NEAR_BREAK_MS ? WEAR_NEAR_BREAK : 0
  return Math.round((WEAR_BASE + WEAR_PER_SIZE * size + strain + over + near) * mul * 10) / 10
}

/** Độ bền còn lại sau khi mòn (không âm, làm tròn 0,1 để bản lưu gọn). */
export function wearDown(current: number, wear: number): number {
  return Math.max(0, Math.round((current - wear) * 10) / 10)
}

/**
 * Giá sửa cho đầy lại: tỉ lệ với phần đã mòn và giá cần mới. Cần miễn phí (giá 0) không sửa được.
 * Còn mòn chút nào là tốn ít nhất 1 xu.
 */
export function repairCost(priceXu: number, max: number, current: number): number {
  const missing = Math.max(0, max - current)
  if (priceXu <= 0 || missing <= 0) return 0
  return Math.max(1, Math.ceil((priceXu * REPAIR_SHARE * missing) / max))
}
