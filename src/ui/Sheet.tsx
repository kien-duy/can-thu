import { type ReactNode, useId, useRef } from 'react'
import { useGame } from '../game/store'
import { useT } from '../i18n'
import { useDialogFocus } from './dialog'

/** Bảng trượt từ phải: dùng chung cho sổ tay, khay chuẩn bị, cửa hàng, tài khoản. */
export function Sheet({ title, aside, children, onClose }: { title: string; aside?: ReactNode; children: ReactNode; onClose?: () => void }) {
  const t = useT()
  const close = onClose ?? (() => useGame.getState().openPanel(null))
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  return (
    <div className="sheet-backdrop" onClick={close}>
      <aside className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}>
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

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" data-testid={`tab-${o.id}`} aria-selected={value === o.id} className={value === o.id ? 'is-active' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export { xu } from '../i18n'
