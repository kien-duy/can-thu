import type { ReactNode } from 'react'
import { IconAlert } from './icons'

/**
 * Thanh đo có icon (sức cá, độ căng dây). tone 'alert' là mức nguy hiểm: ngoài màu đỏ còn đổi icon thành dấu cảnh
 * báo và kẻ sọc phần tô, để người mù màu đỏ-xanh vẫn nhận ra lúc sắp đứt dây. iconSize: cỡ dấu cảnh báo, bằng cỡ icon.
 */
export function Meter({ label, icon, value, tone, iconSize = 18 }: { label: string; icon: ReactNode; value: number; tone: 'leaf' | 'primary' | 'alert'; iconSize?: number }) {
  const danger = tone === 'alert'
  return (
    <div className={danger ? 'meter meter--danger' : 'meter'} title={label} data-danger={danger ? 'on' : undefined}>
      <span className="meter__icon">{danger ? <IconAlert size={iconSize} /> : icon}</span>
      <span className="meter__track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
        <span className={`meter__fill meter__fill--${tone}`} style={{ width: `${Math.min(1, value) * 100}%` }} />
      </span>
    </div>
  )
}
