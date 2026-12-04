/**
 * Bộ icon giao diện: vẽ tay bằng SVG, lưới 24×24, nét 1,75 bo tròn, màu theo `currentColor` (đổi màu bằng CSS `color`).
 * Mặc định là hình trang trí (`aria-hidden`); nút chỉ có icon thì tự đặt `aria-label` trên nút.
 * Không dùng thư viện icon: mỗi hình vài nét, đủ cho game và không vướng bản quyền.
 */
import type { ReactNode, SVGProps } from 'react'

type Props = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number }

function Svg({ size = 20, className, children, ...rest }: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`ico${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {children}
    </svg>
  )
}

/** Chuẩn bị: hộp đồ câu có quai. */
export const IconPrep = (p: Props) => (
  <Svg {...p}>
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M3 12h18M10 12v2h4v-2" />
  </Svg>
)

/** Sổ tay: cuốn sổ mở. */
export const IconBook = (p: Props) => (
  <Svg {...p}>
    <path d="M12 6.5C10.3 5 7.6 4.5 4 5v13c3.6-.5 6.3 0 8 1.5 1.7-1.5 4.4-2 8-1.5V5c-3.6-.5-6.3 0-8 1.5Z" />
    <path d="M12 6.5v13" />
  </Svg>
)

/** Báo Chợ Cá: tờ báo gấp, cột chữ và ô ảnh. */
export const IconNews = (p: Props) => (
  <Svg {...p}>
    <path d="M5 5h12v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1Z" />
    <path d="M17 9h2.5a.5.5 0 0 1 .5.5V18a2 2 0 0 1-4 0" />
    <path d="M8 9h5M8 13h5M8 16h3" />
  </Svg>
)

/** Nhiệm vụ: bảng kẹp giấy có dấu tick. */
export const IconQuest = (p: Props) => (
  <Svg {...p}>
    <rect x="5" y="4.5" width="14" height="16" rx="2" />
    <path d="M9 4.5V3.5h6v1M9 4.5v1.5h6V4.5" />
    <path d="m8.5 13 2.3 2.3L15.5 10.5" />
  </Svg>
)

/** Cửa hàng: quầy có mái hiên. */
export const IconShop = (p: Props) => (
  <Svg {...p}>
    <path d="M4 9.5 5.5 4h13L20 9.5" />
    <path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0Z" />
    <path d="M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20" />
  </Svg>
)

/** Thêm: ba chấm. */
export const IconMore = (p: Props) => (
  <Svg {...p}>
    <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </Svg>
)

/** Sơ đồ hồ: bản đồ gấp có ghim. */
export const IconMap = (p: Props) => (
  <Svg {...p}>
    <path d="m3.5 6.5 5-2 7 2 5-2v13l-5 2-7-2-5 2Z" />
    <path d="M8.5 4.5v13M15.5 6.5v5" />
    <path d="M15.5 20s-2.5-2.6-2.5-4.3a2.5 2.5 0 0 1 5 0c0 1.7-2.5 4.3-2.5 4.3Z" />
  </Svg>
)

/** Chế độ văn phòng: màn hình máy tính. */
export const IconOffice = (p: Props) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
    <path d="M9 20h6M12 16.5V20" />
  </Svg>
)

/** Mặt cắt 2D: mặt nước gợn trên lòng hồ. */
export const IconSection = (p: Props) => (
  <Svg {...p}>
    <path d="M3 8c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0" />
    <path d="M3 11.5c3 0 4 7.5 9 7.5s6-7.5 9-7.5" />
    <path d="M12 8v6.5" strokeDasharray="1.5 2" />
  </Svg>
)

/** Cảnh 3D: khối lập phương. */
export const IconCube = (p: Props) => (
  <Svg {...p}>
    <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
  </Svg>
)

/** Góc ngồi câu: ghế đẩu. */
export const IconSeat = (p: Props) => (
  <Svg {...p}>
    <path d="M5 9.5h14" />
    <path d="M6 9.5c0-1.5 1-2.5 2.5-2.5h7C17 7 18 8 18 9.5" />
    <path d="m7.5 9.5-2 10M16.5 9.5l2 10M8.6 14.5h6.8" />
  </Svg>
)

/** Góc rộng: khung ảnh phong cảnh. */
export const IconWide = (p: Props) => (
  <Svg {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2" />
    <path d="m2.5 16 5-5 4 4 3-3 7 7" />
    <circle cx="16.5" cy="9" r="1.5" />
  </Svg>
)

/** Xem người câu: người và mũi tên vòng quanh. */
export const IconOrbit = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="2" />
    <path d="M9 15.5c0-1.9 1.3-3.5 3-3.5s3 1.6 3 3.5" />
    <path d="M19.5 13.5c-.6 3.7-3.8 6.5-7.5 6.5-2.6 0-4.9-1.3-6.3-3.3" />
    <path d="M4.5 10.5c.6-3.7 3.8-6.5 7.5-6.5 2.6 0 4.9 1.3 6.3 3.3" />
    <path d="M18.5 3.8v3.7h-3.7M5.5 20.2v-3.7h3.7" />
  </Svg>
)

/** Kết thúc ca, về: cửa có mũi tên ra. */
export const IconExit = (p: Props) => (
  <Svg {...p}>
    <path d="M13.5 4H6a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 6 20h7.5" />
    <path d="M10 12h10M16.5 8.5 20 12l-3.5 3.5" />
  </Svg>
)

/** Thành tích: cúp. */
export const IconTrophy = (p: Props) => (
  <Svg {...p}>
    <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0Z" />
    <path d="M7.5 6H4.5c0 2.5 1.2 4 3.3 4.3M16.5 6h3c0 2.5-1.2 4-3.3 4.3" />
    <path d="M12 13.5V17M8.5 20h7M9.5 20c0-1.7 1-3 2.5-3s2.5 1.3 2.5 3" />
  </Svg>
)

/** Bảng xếp hạng: bục ba bậc. */
export const IconPodium = (p: Props) => (
  <Svg {...p}>
    <path d="M9 20V9h6v11M3.5 20v-7H9M15 20v-5h5.5v5M2.5 20h19" />
    <path d="m12 3.5.8 1.6 1.7.2-1.3 1.2.4 1.7-1.6-.9-1.6.9.4-1.7-1.3-1.2 1.7-.2Z" />
  </Svg>
)

/** Cài đặt: thanh trượt chỉnh. */
export const IconSliders = (p: Props) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h3.5M11.5 12H20" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9.5" cy="12" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
)

/** Tài khoản: người. */
export const IconUser = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c0-3.6 3.1-6.5 7-6.5s7 2.9 7 6.5" />
  </Svg>
)

/** Giải thích thêm: chữ i trong vòng tròn. */
export const IconInfo = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5.5" />
    <circle cx="12" cy="7.8" r=".6" fill="currentColor" />
  </Svg>
)

/** Đã có, đang lắp, xong. */
export const IconCheck = (p: Props) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
)

/** Chưa mở khoá. */
export const IconLock = (p: Props) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
  </Svg>
)

/** Phần thưởng: quà. */
export const IconGift = (p: Props) => (
  <Svg {...p}>
    <rect x="4" y="9" width="16" height="11" rx="1.5" />
    <path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.5C6.5 9 9.5 9 12 9Zm0 0c1.5-3.5 5.5-4 5.5-1.5C17.5 9 14.5 9 12 9Z" />
  </Svg>
)

/* ---- thẻ trạng thái, trận kéo, thông báo ---- */

/** Giờ: mặt đồng hồ. */
export const IconClock = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
)

/** Thời gian ca còn lại: đồng hồ cát. */
export const IconHourglass = (p: Props) => (
  <Svg {...p}>
    <path d="M6.5 3.5h11M6.5 20.5h11" />
    <path d="M7.5 3.5c0 4 4.5 5.5 4.5 8.5s-4.5 4.5-4.5 8.5M16.5 3.5c0 4-4.5 5.5-4.5 8.5s4.5 4.5 4.5 8.5" />
    <path d="M10 18.5h4" />
  </Svg>
)

/** Rọng: con cá trong lưới. */
export const IconKeepnet = (p: Props) => (
  <Svg {...p}>
    <path d="M4 6.5h16l-2 12.5a1.5 1.5 0 0 1-1.5 1.3h-9A1.5 1.5 0 0 1 6 19Z" />
    <path d="M9 6.5 10 20M15 6.5 14 20M5 12h14" strokeOpacity=".45" />
    <path d="M8.5 3.5c1.6-1.3 4-1.3 5.6 0l1.4-1v3l-1.4-1c-1.6 1.3-4 1.3-5.6 0Z" />
  </Svg>
)

/** Xu: đồng xu có lỗ vuông. */
export const IconCoin = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <rect x="10" y="10" width="4" height="4" rx=".5" />
  </Svg>
)

/** Cấp: ngôi sao. */
export const IconLevel = (p: Props) => (
  <Svg {...p}>
    <path d="m12 3.5 2.5 5.2 5.6.8-4 4 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-4 5.7-.8Z" />
  </Svg>
)

/** Trời nắng. */
export const IconSun = (p: Props) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
  </Svg>
)

/** Trời quang ban đêm: trăng khuyết. */
export const IconMoon = (p: Props) => (
  <Svg {...p}>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
  </Svg>
)

/** Nhiều mây. */
export const IconCloud = (p: Props) => (
  <Svg {...p}>
    <path d="M7 18.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.2A3.4 3.4 0 0 1 17 18.5Z" />
  </Svg>
)

/** Mưa. */
export const IconRain = (p: Props) => (
  <Svg {...p}>
    <path d="M7 14.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.2A3.4 3.4 0 0 1 17 14.5Z" />
    <path d="m8.5 17.5-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5" />
  </Svg>
)

/** Giông: mây và tia sét. */
export const IconStorm = (p: Props) => (
  <Svg {...p}>
    <path d="M7 14.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.2A3.4 3.4 0 0 1 17 14.5" />
    <path d="m12.5 12-2.5 4.5h3.5L11 21" />
  </Svg>
)

/** Sương mù: các vệt ngang. */
export const IconFog = (p: Props) => (
  <Svg {...p}>
    <path d="M4 8h12M7 12h13M4 16h11M9 20h8" />
  </Svg>
)

/** Chưa lưu được: mây gạch chéo. */
export const IconCloudOff = (p: Props) => (
  <Svg {...p}>
    <path d="M9.5 6.3a5.5 5.5 0 0 1 7.7 5.4 3.4 3.4 0 0 1 1.9 5.6M15.5 18.5H7a4 4 0 0 1-1.3-7.8" />
    <path d="m3.5 3.5 17 17" />
  </Svg>
)

/** Sức cá: con cá. */
export const IconFish = (p: Props) => (
  <Svg {...p}>
    <path d="M3 12c2.5-4 6-5.5 9.5-5.5S18 9 19 12c-1 3-3 5.5-6.5 5.5S5.5 16 3 12Z" />
    <path d="M19 12 22 8.5v7Z" />
    <circle cx="8" cy="11" r=".8" fill="currentColor" />
  </Svg>
)

/** Độ căng dây: sợi dây căng giữa ngọn cần và lưỡi. */
export const IconLineTension = (p: Props) => (
  <Svg {...p}>
    <path d="M3 4.5 9 9" />
    <path d="M9 9c3 2 5 2 7.5 5.5" />
    <path d="M16.5 14.5v3.2a2 2 0 1 1-4 0" />
    <path d="M18 5.5v3M16.5 7h3" strokeOpacity=".55" />
  </Svg>
)

/** Cách bờ: mũi tên đôi tới mép bờ. */
export const IconDistance = (p: Props) => (
  <Svg {...p}>
    <path d="M20.5 5v14" />
    <path d="M3.5 12h14M6.5 9 3.5 12l3 3M14.5 9l3 3-3 3" />
  </Svg>
)

/** Sinh vật ghé bờ: dấu chân. */
export const IconCreature = (p: Props) => (
  <Svg {...p}>
    <path d="M12 12.5c-2.8 0-5 2.6-5 4.6 0 1.8 1.6 2.6 3 2.2 1.3-.4 2.7-.4 4 0 1.4.4 3-.4 3-2.2 0-2-2.2-4.6-5-4.6Z" />
    <ellipse cx="6" cy="9.5" rx="1.6" ry="2" />
    <ellipse cx="9.8" cy="6" rx="1.6" ry="2.1" />
    <ellipse cx="14.2" cy="6" rx="1.6" ry="2.1" />
    <ellipse cx="18" cy="9.5" rx="1.6" ry="2" />
  </Svg>
)

/** Hàng xóm nói: mặt người đội nón. */
export const IconFace = (p: Props) => (
  <Svg {...p}>
    <path d="M3 10.5h18L12 4Z" />
    <path d="M6.5 10.5a5.5 5.5 0 1 0 11 0" />
    <path d="M10 15.5c1.2.8 2.8.8 4 0" />
  </Svg>
)

/** Lỗi, cảnh báo: dấu chấm than trong tam giác. */
export const IconAlert = (p: Props) => (
  <Svg {...p}>
    <path d="M10.3 4.5a2 2 0 0 1 3.4 0l7 12A2 2 0 0 1 19 19.5H5a2 2 0 0 1-1.7-3Z" />
    <path d="M12 9.5v4" />
    <circle cx="12" cy="16.5" r=".6" fill="currentColor" />
  </Svg>
)

/** Chỉ lên nút ở thanh trên. */
export const IconArrowUp = (p: Props) => (
  <Svg {...p}>
    <path d="M12 19.5V5M6.5 10.5 12 5l5.5 5.5" />
  </Svg>
)

/** Cửa sổ nổi: màn hình lớn có một khung nhỏ nổi ở góc dưới phải. */
export const IconPip = (p: Props) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <rect x="12" y="11.5" width="7" height="5.5" rx="1" fill="currentColor" fillOpacity="0.25" />
  </Svg>
)

/** Về game: mũi tên ra khỏi khung, chỉ về cửa sổ chính. */
export const IconBack = (p: Props) => (
  <Svg {...p}>
    <path d="M14 5h5v5M19 5l-8 8" />
    <path d="M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" />
  </Svg>
)
