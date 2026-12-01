/**
 * Ổ mồi xả ở một địa điểm, trong bản lưu người chơi (`PlayerState.chum[locId]`). Hàm thuần.
 *
 * Mỗi kiểu xả (ổ đáy, cột lửng, xem src/sim/chum.ts) có độ đậm và mốc thời gian riêng. Hai trường cũ `level`, `at`
 * vẫn giữ để bản lưu cũ đọc được và để hình vẽ (mặt cắt 2D, cảnh 3D) nhận ra lần xả mới:
 *   - `at`: lúc xả gần nhất (kiểu nào cũng vậy), `mode`: kiểu của lần xả đó;
 *   - `level`: độ đậm gộp hai kiểu (chumTotal) ngay sau lần xả đó.
 * Bản lưu cũ chỉ có `{ level, at }`: coi là ổ đáy (trước đây chỉ có một kiểu, ném nắm mồi xuống đáy).
 * Mỗi kiểu còn có `atM`: chỗ ổ, mét tính từ bờ (sim/chum.ts chumSpotAfterThrow). Bản lưu cũ không có: chưa biết chỗ.
 */
import { z } from 'zod'
import { CHUM, chumAfterThrow, chumDecay, type ChumLevels, type ChumMode, chumSpotAfterThrow, type ChumSpots, chumTotal, NO_CHUM } from '../sim/chum'

const Part = z.object({ level: z.number(), at: z.number(), atM: z.number().optional() })
export const ChumSpotSchema = z.object({
  level: z.number(),
  at: z.number(),
  mode: z.enum(['bottom', 'column']).optional(),
  bottom: Part.optional(),
  column: Part.optional(),
})
export type ChumSpot = z.infer<typeof ChumSpotSchema>

/** Phần của một kiểu xả; bản lưu cũ (không có bottom/column) là ổ đáy. */
function partOf(c: ChumSpot, mode: ChumMode): { level: number; at: number; atM?: number } | undefined {
  if (!c.bottom && !c.column) return mode === 'bottom' ? { level: c.level, at: c.at } : undefined
  return c[mode]
}

/** Độ đậm từng kiểu tại t (đã phân rã). */
export function chumLevelsAt(c: ChumSpot | undefined, t: number): ChumLevels {
  if (!c) return NO_CHUM
  const at = (mode: ChumMode) => {
    const p = partOf(c, mode)
    return p ? chumDecay(mode, p.level, p.at, t) : 0
  }
  return { bottom: at('bottom'), column: at('column') }
}

/** Độ đậm gộp tại t (0..1), như số `chumLevel` cũ. */
export function chumSpotLevel(c: ChumSpot | undefined, t: number): number {
  return chumTotal(chumLevelsAt(c, t))
}

/** Chỗ từng ổ (m từ bờ); kiểu chưa xả hay bản lưu cũ thì thiếu. */
export function chumSpotsOf(c: ChumSpot | undefined): ChumSpots {
  const out: ChumSpots = {}
  for (const mode of ['bottom', 'column'] as const) {
    const m = c && partOf(c, mode)?.atM
    if (m !== undefined) out[mode] = m
  }
  return out
}

/**
 * Xả một lần kiểu `mode` lúc t ở chỗ `throwM` (m từ bờ): kiểu đó đậm thêm và chỗ ổ dịch về chỗ mới, kiểu kia giữ
 * nguyên (đã phân rã tới t để mốc mới không làm sai). Không có `throwM` thì không ghi chỗ (như bản lưu cũ).
 */
export function addChum(c: ChumSpot | undefined, mode: ChumMode, t: number, throwM?: number): ChumSpot {
  const now = chumLevelsAt(c, t)
  const next: ChumLevels = { ...now, [mode]: chumAfterThrow(mode, now[mode]) }
  const spots = chumSpotsOf(c)
  if (throwM !== undefined) spots[mode] = chumSpotAfterThrow(now[mode], spots[mode], CHUM[mode].perThrow, throwM)
  const part = (m: ChumMode) => ({ level: next[m], at: t, ...(spots[m] !== undefined ? { atM: spots[m] } : {}) })
  return { level: chumTotal(next), at: t, mode, bottom: part('bottom'), column: part('column') }
}

/** Số lần móc lấy từ chậu mỗi lần xả kiểu này. */
export const chumUses = (mode: ChumMode) => CHUM[mode].uses
