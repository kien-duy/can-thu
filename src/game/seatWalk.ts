/**
 * Đổi chỗ ngồi trong cảnh 3D (chỉ là hình, không lưu): luật chơi đã đổi chỗ ngay lúc bấm (store.changeSeat); ở đây chỉ
 * nhớ cảnh 3D đang diễn cảnh người chơi ôm đồ đi sang chỗ mới (scene3d/seatWalk.ts, seatWalk3d.tsx).
 *
 * phase: 'idle' = không có gì; 'pending' = vừa đổi chỗ, đang chờ đóng sơ đồ hồ (cảnh còn dựng theo chỗ cũ `from`);
 * 'walking' = đang đi, chặn quăng câu (controls.ts), chạm/bấm/Esc thì bỏ qua (`skip`). Đổi chỗ lần nữa giữa chừng:
 * lần đang đi xong ngay, lần mới chờ từ chỗ vừa tới. Đổi hai lần lúc đang chờ: đi thẳng từ chỗ đầu tới chỗ sau cùng.
 */
import { create } from 'zustand'
import type { SeatKind } from '../ui/scene3d/terrain'

export type SeatWalkPhase = 'idle' | 'pending' | 'walking'

interface SeatWalk {
  phase: SeatWalkPhase
  from: SeatKind | null
  to: SeatKind | null
  /** tăng mỗi lần có lần đi mới */
  seq: number
  /** tăng mỗi lần bấm bỏ qua */
  skipSeq: number
  /** vừa đổi chỗ từ `from` sang `to` (cảnh 3D gọi) */
  request(from: SeatKind, to: SeatKind): void
  /** cảnh 3D bắt đầu diễn */
  begin(): void
  /** chạm, bấm, Esc, nút quăng: tới nơi ngay */
  skip(): void
  /** diễn xong */
  finish(): void
  /** thôi hẳn (rời cảnh 3D, hết ca, đổi hồ) */
  reset(): void
}

export const useSeatWalk = create<SeatWalk>((set, get) => ({
  phase: 'idle',
  from: null,
  to: null,
  seq: 0,
  skipSeq: 0,
  request: (from, to) => {
    const s = get()
    if (s.phase === 'pending') {
      // chưa đi: đi thẳng từ chỗ đầu tới chỗ mới nhất (đổi về đúng chỗ cũ thì thôi)
      if (to === s.from) set({ phase: 'idle', from: null, to: null })
      else set({ to })
      return
    }
    // đang đi (lần đó xong ngay, cảnh 3D thấy seq đổi) hoặc đang rảnh: chờ đóng sơ đồ rồi đi
    set({ phase: 'pending', from: s.phase === 'walking' && s.to ? s.to : from, to, seq: s.seq + 1 })
  },
  begin: () => {
    if (get().phase === 'pending') set({ phase: 'walking' })
  },
  skip: () => {
    const s = get()
    if (s.phase === 'walking') set({ skipSeq: s.skipSeq + 1 })
    else if (s.phase === 'pending') set({ phase: 'idle', from: null, to: null })
  },
  finish: () => {
    if (get().phase !== 'idle') set({ phase: 'idle', from: null, to: null })
  },
  reset: () => {
    if (get().phase !== 'idle') set({ phase: 'idle', from: null, to: null })
  },
}))

/** Lúc này có đang đổi chỗ (chờ hoặc đang đi) không: chặn nút quăng, phím Space. */
export const seatWalkBusy = () => useSeatWalk.getState().phase !== 'idle'
