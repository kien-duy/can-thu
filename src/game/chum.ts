/**
 * Ổ mồi xả ở một địa điểm, trong bản lưu người chơi (`PlayerState.chum[locId]`). Hàm thuần.
 *
 * Mỗi kiểu xả (ổ đáy, cột lửng, xem src/sim/chum.ts) có độ đậm và mốc thời gian riêng. Hai trường cũ `level`, `at`
 * vẫn giữ để bản lưu cũ đọc được và để hình vẽ (mặt cắt 2D, cảnh 3D) nhận ra lần xả mới:
 *   - `at`: lúc xả gần nhất (kiểu nào cũng vậy), `mode`: kiểu của lần xả đó;
 *   - `level`: độ đậm gộp hai kiểu (chumTotal) ngay sau lần xả đó.
 * Bản lưu cũ chỉ có `{ level, at }`: coi là ổ đáy (trước đây chỉ có một kiểu, ném nắm mồi xuống đáy).
 */
import { z } from 'zod'
import { CHUM, chumAfterThrow, chumDecay, type ChumLevels, type ChumMode, chumTotal, NO_CHUM } from '../sim/chum'

const Part = z.object({ level: z.number(), at: z.number() })
export const ChumSpotSchema = z.object({
  level: z.number(),
  at: z.number(),
  mode: z.enum(['bottom', 'column']).optional(),
  bottom: Part.optional(),
  column: Part.optional(),
})
export type ChumSpot = z.infer<typeof ChumSpotSchema>

/** Phần của một kiểu xả; bản lưu cũ (không có bottom/column) là ổ đáy. */
function partOf(c: ChumSpot, mode: ChumMode): { level: number; at: number } | undefined {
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

/** Xả một lần kiểu `mode` lúc t: kiểu đó đậm thêm, kiểu kia giữ nguyên (đã phân rã tới t để mốc mới không làm sai). */
export function addChum(c: ChumSpot | undefined, mode: ChumMode, t: number): ChumSpot {
  const now = chumLevelsAt(c, t)
  const next: ChumLevels = { ...now, [mode]: chumAfterThrow(mode, now[mode]) }
  return {
    level: chumTotal(next),
    at: t,
    mode,
    bottom: { level: next.bottom, at: t },
    column: { level: next.column, at: t },
  }
}

/** Số lần móc lấy từ chậu mỗi lần xả kiểu này. */
export const chumUses = (mode: ChumMode) => CHUM[mode].uses
