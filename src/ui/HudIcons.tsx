/** Biểu tượng nhỏ cho thanh hành động và khung phao (SVG vẽ tay, theo màu chữ; luôn aria-hidden, chữ đi kèm nằm ngoài). */
const base = { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false } as const

/** viên mồi */
export const BaitIcon = () => (
  <svg {...base} className="icon">
    <circle cx="8" cy="9" r="5.5" fill="currentColor" opacity="0.85" />
    <circle cx="6" cy="7" r="1.6" fill="var(--surface)" opacity="0.6" />
  </svg>
)

/** lưỡi câu: số lần móc */
export const HookIcon = () => (
  <svg {...base} className="icon">
    <path d="M9 1.5v8.5a3 3 0 1 1-6 0V8.5l2 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="9" cy="1.8" r="1.2" fill="currentColor" />
  </svg>
)

/** ổ mồi xả: vòng nước loang */
export const ChumIcon = () => (
  <svg {...base} className="icon">
    <ellipse cx="8" cy="10" rx="7" ry="3.5" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
    <ellipse cx="8" cy="10" rx="3.8" ry="1.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="6" cy="4" r="1.3" fill="currentColor" />
    <circle cx="9.5" cy="2.8" r="1.1" fill="currentColor" />
    <circle cx="10" cy="6" r="1.2" fill="currentColor" />
  </svg>
)

/** xả đáy: viên mồi rơi xuống, tan thành thảm ở đáy */
export const ChumBottomIcon = () => (
  <svg {...base} className="icon">
    <line x1="1" y1="3" x2="15" y2="3" stroke="currentColor" strokeWidth="1" opacity="0.5" />
    <circle cx="8" cy="7" r="1.4" fill="currentColor" />
    <path d="M2 14.5c1.5-2.6 3.5-3.4 6-3.4s4.5.8 6 3.4z" fill="currentColor" opacity="0.85" />
  </svg>
)

/** xả cột: cột sương mù từ mặt nước xuống đáy */
export const ChumColumnIcon = () => (
  <svg {...base} className="icon">
    <line x1="1" y1="3" x2="15" y2="3" stroke="currentColor" strokeWidth="1" opacity="0.5" />
    <path d="M6 3.5c-1.2 2 1 3-.4 5s1 3.4-.2 6h5.2c-1.2-2.6 1.2-4-.2-6s.8-3-.4-5z" fill="currentColor" opacity="0.7" />
    <line x1="2" y1="15" x2="14" y2="15" stroke="currentColor" strokeWidth="1.2" />
  </svg>
)

/** con cá quay đầu theo hướng chạy (-1 trái, 1 phải, 0 ghì thẳng: quay đầu ra xa) */
export function FishDirIcon({ dir }: { dir: -1 | 0 | 1 }) {
  if (dir === 0)
    return (
      <svg width="40" height="24" viewBox="0 0 40 24" aria-hidden="true" focusable="false" className="icon">
        <ellipse cx="20" cy="10" rx="5" ry="8" fill="currentColor" />
        <path d="M20 17l-5 6h10z" fill="currentColor" />
      </svg>
    )
  return (
    <svg width="56" height="24" viewBox="0 0 56 24" aria-hidden="true" focusable="false" className="icon" style={dir === 1 ? { transform: 'scaleX(-1)' } : undefined}>
      {/* đầu cá bên trái, vạch gió phía đuôi: cá đang lao sang trái */}
      <path d="M3 18l6-6-6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" transform="rotate(180 6 12)" />
      <ellipse cx="22" cy="12" rx="10" ry="5.5" fill="currentColor" />
      <path d="M31 12l7-5v10z" fill="currentColor" />
      <circle cx="17" cy="10.5" r="1.3" fill="var(--surface)" />
      <path d="M42 8h10M44 12h10M42 16h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
    </svg>
  )
}

/** phao chưa quăng: cần và dây buông */
export const RodIcon = () => (
  <svg {...base} className="icon">
    <path d="M2 14L13 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M13 2c1 4 1 7 0 9" fill="none" stroke="currentColor" strokeWidth="0.9" />
    <rect x="12" y="10.5" width="2" height="4" rx="1" fill="currentColor" />
  </svg>
)

/** cá cắn câu, đang kéo */
export const FishOnIcon = () => (
  <svg {...base} className="icon">
    <ellipse cx="7" cy="9" rx="5.5" ry="3.2" fill="currentColor" />
    <path d="M12 9l3.5-3v6z" fill="currentColor" />
    <path d="M4 6.5L3 1" stroke="currentColor" strokeWidth="1" />
  </svg>
)

/** phao (nút mở lại khung phao) */
export const FloatIcon = () => (
  <svg {...base} className="icon">
    <path d="M8 0.5v3" stroke="currentColor" strokeWidth="1" />
    <rect x="6.5" y="3" width="3" height="8" rx="1.2" fill="var(--primary)" />
    <rect x="6" y="10.5" width="4" height="4.5" rx="2" fill="currentColor" />
    <path d="M1 9.5h4M11 9.5h4" stroke="currentColor" strokeWidth="1" opacity="0.6" />
  </svg>
)
