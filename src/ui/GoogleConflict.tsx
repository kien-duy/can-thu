import { useId, useRef, useState } from 'react'
import type { GooglePending, SaveSummary } from '../data'
import { levelOf } from '../game/player'
import { useGame } from '../game/store'
import { useT, xu } from '../i18n'
import { CoinBadge } from './CoinBadge'
import { useDialogFocus } from './dialog'

/**
 * Đăng nhập Google mà Google đó đã có bản lưu, trong khi khách trên máy này cũng đã có tiến độ (?google=conflict):
 * hỏi giữ bản nào, kèm cấp và xu của cả hai. Server chưa xoá gì cho tới khi chọn "Dùng bản Google" (server/app.ts).
 * Esc, chạm ra ngoài = "Giữ bản khách" (lựa chọn không mất gì). Nằm trên mọi bảng; phần sau bị `inert` (App.tsx).
 */
export function GoogleConflict() {
  const ask = useGame((s) => s.googleConflict)
  return ask ? <ConflictBox ask={ask} /> : null
}

function ConflictBox({ ask }: { ask: GooglePending }) {
  const t = useT()
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  const [busy, setBusy] = useState<'google' | 'guest' | null>(null)
  const pending = useRef(false)
  const choose = (c: 'google' | 'guest') => {
    if (pending.current) return
    pending.current = true
    setBusy(c)
    void useGame
      .getState()
      .resolveGoogle(c)
      .finally(() => {
        pending.current = false
        setBusy(null)
      })
  }
  const row = (label: string, s: SaveSummary, testId: string) => (
    <>
      <dt>{label}</dt>
      <dd data-testid={testId}>
        <span className="sr-only">{t('gconf.save', { n: levelOf(s.xp), xu: xu(s.coins) })}</span>
        <span aria-hidden="true">
          {t('hud.level', { n: levelOf(s.xp) })} · <CoinBadge coins={s.coins} />
        </span>
      </dd>
    </>
  )
  return (
    <div className="overlay confirm-buy__backdrop google-conflict" onClick={() => choose('guest')}>
      <section
        className="dialog confirm-buy"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={id}
        aria-describedby={`${id}-warn`}
        data-testid="google-conflict"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          // chỉ trả lời hộp này, không để Esc đóng luôn màn chọn hồ hay bảng phía sau
          e.stopPropagation()
          e.preventDefault()
          choose('guest')
        }}
      >
        <h2 id={id} ref={head} tabIndex={-1}>
          {t('gconf.title')}
        </h2>
        <p className="small">{t('gconf.body')}</p>
        <dl className="confirm-buy__rows">
          {row(t('gconf.guest'), ask.guest, 'gconf-guest-save')}
          {row(ask.google.email ? t('gconf.googleOf', { email: ask.google.email }) : t('gconf.google'), ask.google, 'gconf-google-save')}
        </dl>
        <p className="warn small" id={`${id}-warn`}>
          {t('gconf.warn')}
        </p>
        <div className="confirm-buy__actions">
          <button type="button" className="danger" data-testid="gconf-google" disabled={busy === 'guest'} aria-busy={busy === 'google' || undefined} onClick={() => choose('google')}>
            {busy === 'google' ? t('acc.working') : t('gconf.useGoogle')}
          </button>
          <button type="button" className="primary" data-testid="gconf-guest" disabled={busy === 'google'} aria-busy={busy === 'guest' || undefined} onClick={() => choose('guest')}>
            {busy === 'guest' ? t('acc.working') : t('gconf.keepGuest')}
          </button>
        </div>
      </section>
    </div>
  )
}
