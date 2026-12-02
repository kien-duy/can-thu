/**
 * Trạng thái camera xoay quanh người câu (không lưu: mở lại game luôn về góc mặc định).
 * mode: 'default' = camera theo góc ngồi câu hay góc rộng như trước; 'orbit' = đang xoay, hoặc ở góc "Xem người câu";
 * 'returning' = đang lượn về góc mặc định. Cảnh 3D (CameraRig) đọc `request` để biết vừa có yêu cầu gì; seq tăng mỗi lần.
 */
import { create } from 'zustand'

export type CamMode = 'default' | 'orbit' | 'returning'
export interface CamRequest {
  kind: 'angler' | 'return' | 'snap'
  seq: number
}

interface CamView {
  mode: CamMode
  request: CamRequest | null
  /** cảnh 3D đang vẽ thân người chơi (để e2e và nút biết) */
  anglerVisible: boolean
  /** ghế của người chơi đang hiện và nằm trong khung hình (e2e: thấy rõ người câu ngồi ghế) */
  anglerStool: boolean
  /** góc "Xem người câu" */
  viewAngler(): void
  /** lượn về góc mặc định */
  goBack(): void
  /** về ngay góc mặc định, không lượn (bắt đầu trận kéo, rời cảnh 3D) */
  snapBack(): void
  setMode(mode: CamMode): void
  setAnglerVisible(v: boolean): void
  setAnglerStool(v: boolean): void
}

export const useCamView = create<CamView>((set, get) => {
  const ask = (kind: CamRequest['kind']) => ({ kind, seq: (get().request?.seq ?? 0) + 1 })
  return {
    mode: 'default',
    request: null,
    anglerVisible: false,
    anglerStool: false,
    viewAngler: () => set({ mode: 'orbit', request: ask('angler') }),
    goBack: () => {
      if (get().mode === 'default') return
      // giảm chuyển động: về thẳng ngay lúc bấm, không qua "returning" chờ khung hình 3D kế tiếp mới nhảy
      if (prefersReducedMotion()) set({ mode: 'default', request: ask('snap') })
      else set({ mode: 'returning', request: ask('return') })
    },
    snapBack: () => {
      if (get().mode === 'default') return
      set({ mode: 'default', request: ask('snap') })
    },
    setMode: (mode) => {
      if (get().mode !== mode) set({ mode })
    },
    setAnglerVisible: (v) => {
      if (get().anglerVisible !== v) set({ anglerVisible: v })
    },
    setAnglerStool: (v) => {
      if (get().anglerStool !== v) set({ anglerStool: v })
    },
  }
})

/** Người chơi đặt "giảm chuyển động" trong hệ điều hành: camera nhảy thẳng tới chỗ mới, không lượn. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
