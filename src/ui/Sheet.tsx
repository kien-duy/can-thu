import { type KeyboardEvent, type ReactNode, useId, useRef } from 'react'
import { useGame } from '../game/store'
import { useT } from '../i18n'
import { useDialogFocus } from './dialog'

/** Bảng trượt từ phải: dùng chung cho sổ tay, khay chuẩn bị, cửa hàng, tài khoản. */
/** `inert`: đang có hộp thoại nằm trên bảng (vd. hỏi lại trước khi mua, ui/ConfirmPurchase.tsx). */
export function Sheet({ title, aside, children, onClose, inert }: { title: string; aside?: ReactNode; children: ReactNode; onClose?: () => void; inert?: boolean }) {
  const t = useT()
  // đóng bảng trên cùng: bảng này mở chồng lên bảng khác thì về bảng đó
  const close = onClose ?? (() => useGame.getState().closePanel())
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  // tabIndex -1 trên khung: khung cuộn được (overflow auto) thì Firefox tự cho nó một điểm dừng Tab nằm trước tiêu đề, nên
  // Shift+Tab từ tiêu đề dừng ở khung chứ không tới nút trong thông báo như Chrome, Safari. -1: bỏ điểm dừng đó, cuộn bằng
  // phím vẫn được (focus nằm trong khung). Các hộp thoại `.dialog` (cũng cuộn được) làm như vậy.
  return (
    <div className="sheet-backdrop" onClick={close} inert={inert}>
      <aside className="sheet" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={id} onClick={(e) => e.stopPropagation()}>
        <header className="sheet__head">
          <h2 id={id} ref={head} tabIndex={-1}>
            {title}
          </h2>
          {aside && <span className="muted">{aside}</span>}
          <button type="button" className="ghost" data-testid="sheet-close" onClick={close} aria-label={t('sheet.closeX', { title: title.toLowerCase() })}>
            {t('sheet.close')}
          </button>
        </header>
        {children}
      </aside>
    </div>
  )
}

/**
 * Thẻ tab trong bảng (Cửa hàng, Chuẩn bị, Sổ tay...), nội dung tab đang chọn là `children` (nằm trong tabpanel). Như
 * nhóm radio chọn hồ (ui/Shift.tsx): Tab vào tab đang chọn, mũi tên trái/phải đổi tab, Home/End về tab đầu, cuối.
 */
export function Tabs<T extends string>({ value, options, onChange, children }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; children?: ReactNode }) {
  const id = useId()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const tabId = (v: T) => `${id}-tab-${v}`
  const panelId = `${id}-panel`
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = options.length
    const to = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    const j = (to + n) % n
    onChange(options[j]!.id)
    tabs.current[j]?.focus()
  }
  return (
    <>
      <div className="tabs" role="tablist">
        {options.map((o, i) => {
          const on = value === o.id
          return (
            <button
              key={o.id}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={tabId(o.id)}
              data-testid={`tab-${o.id}`}
              aria-selected={on}
              aria-controls={on ? panelId : undefined}
              tabIndex={on ? 0 : -1}
              className={on ? 'is-active' : ''}
              onClick={() => onChange(o.id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(value)} data-testid="tabpanel">
        {children}
      </div>
    </>
  )
}

export { xu } from '../i18n'
