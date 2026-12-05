/**
 * Cảnh cá sấu đớp mồi cá sống (Sông Amazon; sim/caiman.ts planBaitTake cho Strip `by: 'caiman'`): dáng cá sấu theo thời
 * gian, dùng chung cho mặt cắt 2D (Thief2D.tsx CaimanTake2D) và cảnh 3D (scene3d/thieves3d.tsx CaimanTake3D). Hàm
 * thuần, chỉ đọc mốc thời gian của strip.
 *
 *   start − approachMs ── lao tới (từ sâu, phía xa, há mõm) ──▶ start ── đớp, lắc đầu, lôi phao chìm ──▶ end
 *   end ── lặn đi, ngậm con cá mồi ──▶ end + diveMs: hết
 *
 * Giảm chuyển động: không có đoạn lao tới, không lắc đầu; hiện ngay chỗ mồi lúc đớp rồi chìm dần.
 */
import type { Strip } from '../sim/piranha'

export const TAKE_LOOK = { approachMs: 900, diveMs: 1300 } as const

export type TakeStage = 'approach' | 'grab' | 'dive'

export interface TakePose {
  stage: TakeStage
  /** 0 = ngay chỗ mồi, sát mặt nước; 1 = sâu hẳn (chìm khuất) */
  depth: number
  /** lệch khỏi chỗ mồi về phía xa người câu, 0..1 (lúc lao tới từ xa, lúc lặn đi) */
  away: number
  /** độ há mõm 0..1 */
  jaw: number
  /** lắc đầu −1..1 */
  shake: number
  /** đang ngậm con cá mồi */
  carry: boolean
}

const ease = (u: number) => u * u * (3 - 2 * u)
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))

/** Dáng cá sấu lúc t (ms, cùng đồng hồ với strip); ngoài cảnh, hoặc strip không phải cá sấu, thì undefined. */
export function caimanTakePose(strip: Strip | undefined, t: number, calm = false): TakePose | undefined {
  if (!strip || strip.by !== 'caiman') return undefined
  const from = strip.start - (calm ? 0 : TAKE_LOOK.approachMs)
  if (t < from || t > strip.end + TAKE_LOOK.diveMs) return undefined
  if (t < strip.start) {
    const u = ease(clamp01((t - from) / TAKE_LOOK.approachMs))
    // há mõm dần khi tới gần
    return { stage: 'approach', depth: 1 - u, away: 1 - u, jaw: clamp01((u - 0.5) / 0.5), shake: 0, carry: false }
  }
  if (t <= strip.end) {
    const v = clamp01((t - strip.start) / Math.max(1, strip.end - strip.start))
    // phập mõm trong 1/4 đầu, rồi ngậm chặt lắc đầu giằng mồi
    const snapped = v >= 0.25
    return { stage: 'grab', depth: 0, away: 0, jaw: snapped ? 0 : 1 - v / 0.25, shake: calm ? 0 : Math.sin(v * Math.PI * 6), carry: snapped }
  }
  const w = clamp01((t - strip.end) / TAKE_LOOK.diveMs)
  return { stage: 'dive', depth: ease(w), away: calm ? 0 : 0.6 * ease(w), jaw: 0, shake: 0, carry: true }
}
