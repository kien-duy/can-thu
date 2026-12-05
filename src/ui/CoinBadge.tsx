import { num, xu } from '../i18n'
import { IconCoin } from './icons'

/**
 * Số dư xu, cùng một kiểu ở mọi chỗ: hình đồng xu + số + "xu" (số thẳng cột). Bảng có chi xu (Cửa hàng, Chuẩn bị,
 * quán nước, màn chọn hồ, tổng kết ca) dùng bản đầy đủ; HUD dùng bản gọn: hình + số, chữ "xu" chỉ cho trình đọc màn
 * hình. `testId` gắn vào chỗ có chữ "N xu" đầy đủ (bản gọn: phần chữ ẩn).
 *
 * Chỉ dành cho xu trong game. Giá tiền thật (nếu sau này có) không dùng component này: luôn ghi "đ" và kiểu khác hẳn,
 * để không ai nhìn nhầm hai thứ.
 */
export function CoinBadge({ coins, compact, testId, label }: { coins: number; compact?: boolean; testId?: string; label?: string }) {
  if (compact) {
    return (
      <span className="coin-badge coin-badge--compact">
        <IconCoin size={16} />
        <span aria-hidden="true">{num(coins, { max: 0 })}</span>
        <span className="sr-only" data-testid={testId}>
          {xu(coins)}
        </span>
      </span>
    )
  }
  return (
    <span className="coin-badge">
      <IconCoin size={18} />
      {label && <span className="coin-badge__label">{label}</span>}
      <strong className="coin-badge__n" data-testid={testId}>
        {xu(coins)}
      </strong>
    </span>
  )
}
