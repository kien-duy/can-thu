// Lịch báo động của một lần quăng: hàm thuần (không đụng DOM, không Web Audio), store gọi rồi gửi cho alerts.ts.
//
// - hồ thường ('normal'): mỗi đợt rỉa một tiếng "lóc tóc" lúc cá bắt đầu vờn (nibble) và chuông lúc cửa sổ giật mở
//   (window): người đang làm việc lỡ đợt trước vẫn được gọi về.
// - hồ báo kiểu 'wild' (Sông Amazon, chủ dự án chốt 2026-12-04): chỉ tiếng vây cá quẫy nước (splash) lúc cá bắt đầu vờn
//   và lúc đàn piranha tới rỉa; lúc cá cắn không có gì cả (không tiếng, không đổi tiêu đề tab, không thông báo hệ
//   thống). Người chơi phải tự nhìn phao.
import type { Location } from '../content'
import { roundsOf, type SpeciesBitePlan } from '../sim/bite'
import type { AlertKind } from './timer.worker'

export type AlertStyle = NonNullable<Location['alertStyle']>

export function biteAlerts(plan: Pick<SpeciesBitePlan, 'castAt' | 'rounds' | 'nibbleStart' | 'strikeOpen' | 'strikeClose' | 'strip' | 'empty'>, style: AlertStyle = 'normal'): { at: number; kind: AlertKind }[] {
  // lượt mà mồi rã (hoặc bị rỉa sạch) trước khi cá tới: không có đợt rỉa thật nào để báo
  const rounds = plan.empty ? [] : roundsOf(plan)
  const swarm = plan.strip ? [{ at: plan.strip.start, kind: (style === 'wild' ? 'splash' : 'nibble') as AlertKind }] : []
  const events =
    style === 'wild'
      ? rounds.map((r) => ({ at: r.nibbleStart, kind: 'splash' as const }))
      : rounds.flatMap((r) => [
          { at: r.nibbleStart, kind: 'nibble' as const },
          { at: r.strikeOpen, kind: 'window' as const },
        ])
  return [...swarm, ...events].sort((a, b) => a.at - b.at)
}
