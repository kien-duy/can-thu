/**
 * Đếm lượt cá cắn trong một ca, để bảng hết ca nói đúng chuyện: "cá không ăn" chỉ khi thật sự không con nào cắn,
 * còn có cá cắn mà lỡ thì nói lỡ kiểu gì và mẹo cho kiểu lỡ hay gặp nhất. Hàm thuần, không đổi gì của sim.
 */
import type { Result } from '../sim/game'

export interface ShiftStats {
  /** lượt có cá thật sự ăn mồi (một lần quăng tính một lượt, dù cá rỉa lại mấy đợt) */
  bites: number
  /** giật dính, vào trận kéo */
  hooked: number
  /** vớt được lên bờ */
  landed: number
  /** giật lúc cá mới rỉa thử */
  early: number
  /** giật khi cá đã nhả mồi */
  late: number
  /** cá rỉa rồi ăn hết mồi bỏ đi mà không giật */
  ignored: number
}

export const emptyStats = (): ShiftStats => ({ bites: 0, hooked: 0, landed: 0, early: 0, late: 0, ignored: 0 })

export const missedOf = (s: ShiftStats): number => s.early + s.late + s.ignored

/** Cộng kết quả của một lần quăng. Quăng hỏng, giật khi không có cá, mồi rã mà không con nào tới: không phải lượt cắn. */
export function countResult(s: ShiftStats, r: Result): ShiftStats {
  switch (r.kind) {
    case 'landed':
      return { ...s, bites: s.bites + 1, hooked: s.hooked + 1, landed: s.landed + 1 }
    case 'broke':
    case 'rod_broke':
    case 'escaped':
    case 'robbed':
      return { ...s, bites: s.bites + 1, hooked: s.hooked + 1 }
    case 'too_early':
      return { ...s, bites: s.bites + 1, early: s.early + 1 }
    case 'too_late':
      return { ...s, bites: s.bites + 1, late: s.late + 1 }
    case 'gone':
      return { ...s, bites: s.bites + 1, ignored: s.ignored + 1 }
    case 'short_cast':
    case 'nothing':
    case 'bait_gone':
    case 'stripped':
    case 'caiman_cut': // cá sấu không phải con cá: không tính lượt cắn
      return s
  }
}

/**
 * Lời tổng kết hết ca: khoá chữ i18n và tham số.
 * - không lượt cắn nào: 'sum.blank' (cá không ăn)
 * - có lượt lỡ: nói số lượt và mẹo theo kiểu lỡ nhiều nhất (hoà thì ưu tiên không giật > giật sớm > giật muộn)
 * - không lỡ mà rọng rỗng: cá cắn câu rồi thoát hết trong trận kéo
 * - còn lại (có cá, không lỡ lượt nào): không cần lời nào thêm
 */
export type Verdict = { key: 'sum.blank' } | { key: 'sum.missIgnored' | 'sum.missEarly' | 'sum.missLate'; n: number } | { key: 'sum.lostFight'; n: number }

export function shiftVerdict(s: ShiftStats, kept: number): Verdict | undefined {
  if (s.bites === 0) return kept > 0 ? undefined : { key: 'sum.blank' }
  const missed = missedOf(s)
  if (missed > 0) {
    const top = Math.max(s.ignored, s.early, s.late)
    const key = s.ignored === top ? 'sum.missIgnored' : s.early === top ? 'sum.missEarly' : 'sum.missLate'
    return { key, n: missed }
  }
  if (kept === 0 && s.hooked > s.landed) return { key: 'sum.lostFight', n: s.hooked - s.landed }
  return undefined
}

/** Đọc số liệu đã lưu (localStorage) của đúng ca này; bản lưu hỏng hoặc của ca khác thì coi như chưa có. */
export function parseStats(raw: string | null, sessionId: string): ShiftStats | undefined {
  if (!raw) return undefined
  try {
    const o = JSON.parse(raw) as Partial<ShiftStats> & { sessionId?: unknown }
    if (o.sessionId !== sessionId) return undefined
    const base = emptyStats()
    for (const k of Object.keys(base) as (keyof ShiftStats)[]) {
      const v = o[k]
      base[k] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0
    }
    return base
  } catch {
    return undefined
  }
}
