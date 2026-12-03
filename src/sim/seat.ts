/**
 * Chỗ ngồi quanh hồ. Hàm thuần: ngồi chỗ nào thì sim thấy một "hồ" hơi khác (đáy sâu nông, cá tới nhanh chậm,
 * trọng số loài lệch nhẹ), còn lại giữ nguyên. Cùng id địa điểm, cùng danh sách loài: server vẫn nhận cá như cũ.
 *
 *   hồ ──(chỗ ngồi)──▶ hồ nhìn từ chỗ ngồi ──▶ planSpeciesBite, soundBottom, mặt cắt 2D (độ sâu)
 *
 * Chỗ đầu tiên trong danh sách là chỗ mặc định, không lệch gì: số đo kinh tế cũ vẫn đúng ở chỗ đó.
 */
import type { Location, Seat } from '../content'

/** Hồ không khai báo chỗ ngồi: một chỗ duy nhất, đúng số của hồ. */
function soleSeat(loc: Location): Seat {
  return { id: 'mac_dinh', nameVi: 'Bờ hồ', kind: 'open', note: loc.summary, bottomDepthCm: loc.bottomDepthCm, waitMul: 1, shadeC: 0, tilt: {}, en: { name: 'Lakeside', note: loc.en.summary } }
}

export function seatsOf(loc: Location): readonly Seat[] {
  return loc.seats && loc.seats.length > 0 ? loc.seats : [soleSeat(loc)]
}

/** Chỗ ngồi theo id; không có (bản lưu cũ, id lạ) thì chỗ mặc định. */
export function seatOf(loc: Location, seatId: string | undefined): Seat {
  const all = seatsOf(loc)
  return all.find((s) => s.id === seatId) ?? all[0]!
}

/** Hồ nhìn từ một chỗ ngồi: đáy, thời gian chờ, trọng số loài đã lệch theo chỗ đó. */
export function seatedLocation(loc: Location, seat: Seat): Location {
  return {
    ...loc,
    bottomDepthCm: seat.bottomDepthCm,
    waitSec: [loc.waitSec[0] * seat.waitMul, loc.waitSec[1] * seat.waitMul],
    // giữ khoảng cân riêng của hồ (hồ cá nhỏ, hồ cá khủng): chỗ ngồi chỉ đổi trọng số
    species: loc.species.map((s) => ({ ...s, weight: s.weight * (seat.tilt[s.id] ?? 1) })),
  }
}

/** Giờ nắng gắt mà bóng cây có tác dụng. */
export const SHADE_HOURS = [10, 11, 12, 13, 14, 15] as const

/** Nhiệt độ nước ở chỗ ngồi: dưới bóng cây, trưa nắng (hoặc nhiều mây) thì mát hơn. */
export function seatWaterTempC(seat: Seat, waterTempC: number, hour: number, weather: string): number {
  if (!seat.shadeC) return waterTempC
  const sunny = weather === 'sunny' || weather === 'cloudy'
  if (!sunny || !(SHADE_HOURS as readonly number[]).includes(hour)) return waterTempC
  return Math.round((waterTempC - seat.shadeC) * 10) / 10
}
