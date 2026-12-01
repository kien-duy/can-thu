import { type ReactNode, useId, useState } from 'react'
import { useT } from '../i18n'
import { IconInfo } from './icons'

/**
 * Một dòng món đồ (cửa hàng, khay chuẩn bị): hình bên trái, tên và chỉ số ngắn ở giữa, nút ⓘ mở lời giải thích dài,
 * nút hành động bên phải. Có `pick` thì phần hình + tên là nút chọn (bấm để lắp, `aria-pressed`).
 * Lời giải thích luôn nằm trong DOM (ẩn khi đóng) và gắn vào nút bằng `aria-describedby`, nên trình đọc màn hình vẫn nghe đủ.
 */
export function ItemRow({
  art,
  title,
  badge,
  meta,
  note,
  extra,
  action,
  pick,
  testId,
  data,
}: {
  art: ReactNode
  title: ReactNode
  /** nhãn nhỏ ngay sau tên (vd. còn bao nhiêu muỗng) */
  badge?: ReactNode
  meta?: ReactNode
  note?: string
  extra?: ReactNode
  action?: ReactNode
  pick?: { pressed?: boolean; onClick: () => void; testId?: string }
  testId?: string
  data?: Record<`data-${string}`, string>
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const noteId = useId()
  const head = (
    <>
      {art}
      <span className="ico-row__text">
        <span className="ico-row__head">
          <strong className="ico-row__title">{title}</strong>
          {badge}
        </span>
        {meta && <span className="ico-row__meta">{meta}</span>}
      </span>
    </>
  )
  return (
    <li className={`ico-row${pick?.pressed ? ' is-active' : ''}`} data-testid={testId} {...data}>
      <div className="ico-row__main">
        {pick ? (
          <button type="button" className="ico-row__pick" aria-pressed={pick.pressed} aria-describedby={note ? noteId : undefined} data-testid={pick.testId} onClick={pick.onClick}>
            {head}
          </button>
        ) : (
          <div className="ico-row__pick ico-row__pick--static">{head}</div>
        )}
        {note && (
          <button type="button" className="ico-info" aria-label={t('item.info')} aria-expanded={open} aria-controls={noteId} title={t('item.info')} onClick={() => setOpen((o) => !o)}>
            <IconInfo size={18} />
          </button>
        )}
        {action && <div className="ico-row__action">{action}</div>}
      </div>
      {extra}
      {note && (
        <p id={noteId} className="ico-row__note muted small" hidden={!open}>
          {note}
        </p>
      )}
    </li>
  )
}

/**
 * Chỉ số dạng thanh ngắn (sức chịu, độ nhạy...): `value` trên `max`. Thanh chỉ để nhìn; trình đọc màn hình nghe
 * chữ ẩn "nhãn: text" (thanh có thể nằm trong nút chọn, nên không dùng role meter làm rối tên nút).
 */
export function Stat({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const pct = Math.max(0.08, Math.min(1, value / max)) * 100
  return (
    <span className="ico-stat" title={`${label}: ${text}`}>
      <span className="ico-stat__label" aria-hidden="true">
        {label}
      </span>
      <span className="ico-stat__track" aria-hidden="true">
        <span className="ico-stat__fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="sr-only">{`${label}: ${text}`}</span>
    </span>
  )
}

/** Nút ⓘ đứng riêng (bảng tự trộn mồi): bấm thì hiện lời giải thích ngay bên dưới. */
export function InfoNote({ note, label, testId }: { note: string; label?: string; testId?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button type="button" className="ico-info" aria-label={label ?? t('item.info')} aria-expanded={open} aria-controls={id} title={label ?? t('item.info')} data-testid={testId} onClick={() => setOpen((o) => !o)}>
        <IconInfo size={18} />
      </button>
      <p id={id} className="ico-row__note muted small" hidden={!open}>
        {note}
      </p>
    </>
  )
}

/** Nhãn nhỏ dạng viên (cấp yêu cầu, còn bao nhiêu muỗng, quăng xa +1,5 m...). */
export const Chip = ({ children, tone }: { children: ReactNode; tone?: 'good' | 'muted' }) => <span className={`ico-chip${tone ? ` ico-chip--${tone}` : ''}`}>{children}</span>
