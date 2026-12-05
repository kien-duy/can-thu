import { useEffect, useId, useRef } from 'react'
import { type Cosmetic, type CosmeticSlot } from '../content'
import { orbitAllowed } from '../game/camera'
import { useCamView } from '../game/cameraView'
import { cosmeticOf, type TryOn, tryOnOf } from '../game/cosmetics'
import { useGame } from '../game/store'
import { nm, useT, xu } from '../i18n'
import { requestPurchase } from './ConfirmPurchase'
import { useDialogFocus } from './dialog'
import { CosmeticArt, IconLock } from './icons'

/** Ô nhìn thấy trên người câu (áo, đệm, ô): thử thì xoay camera sang góc "Xem người câu". Phao, dây: khung phao. */
const ON_ANGLER: ReadonlySet<CosmeticSlot> = new Set(['outfit', 'seat', 'shade'])

/**
 * Bấm "Thử" ở tab Trang trí: mặc thử món này trong phiên (store `tryOn`, không lưu), ẩn bảng Cửa hàng để thấy cảnh;
 * áo, đệm, ô thì camera quay sang nhìn người câu (chỉ ở cảnh 3D, lúc chưa có cá trên lưỡi).
 */
export function startTryOn(c: Cosmetic): void {
  const t = tryOnOf(c.id)
  if (!t) return
  const g = useGame.getState()
  g.setTryOn(t)
  if (ON_ANGLER.has(c.slot) && g.view === '3d' && g.prefs.scene === '3d' && orbitAllowed(g.game.phase)) useCamView.getState().viewAngler()
}

/** Thôi thử: hình về đúng đồ đang dùng, camera về góc câu. */
export function endTryOn(): void {
  useGame.getState().setTryOn(null)
  useCamView.getState().goBack()
}

/**
 * Thanh "Đang thử" thay cho bảng Cửa hàng khi đang thử đồ: hình to của món, "Bỏ thử", "Mua" (bảng hỏi lại như nút
 * giá). Mua xong (món đã vào túi) thì tự thôi thử và mở lại Cửa hàng. Esc = "Bỏ thử", không đóng Cửa hàng.
 * Phần trang phía sau vẫn `inert` (đang mở bảng Cửa hàng, App.tsx) nên chỉ nhìn, không câu được.
 */
export function TryOnBar({ tryOn, inert, onEnd }: { tryOn: TryOn; inert?: boolean; onEnd: () => void }) {
  const t = useT()
  const c = cosmeticOf(tryOn.id)
  const owned = useGame((s) => s.player.cosmetics.owned.includes(tryOn.id))
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  useEffect(() => {
    if (owned) onEnd()
  }, [owned, onEnd])
  if (!c) return null
  return (
    <section
      className="try-bar card"
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
      data-testid="try-bar"
      data-slot={c.slot}
      inert={inert}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onEnd()
      }}
    >
      <CosmeticArt c={c} size={64} />
      <div className="try-bar__text">
        <h2 id={id} ref={head} tabIndex={-1} className="try-bar__title">
          {t('try.on', { name: nm(c) })}
        </h2>
        <p className="muted small">{t(ON_ANGLER.has(c.slot) ? 'try.lookAngler' : 'try.lookFloat')}</p>
      </div>
      <div className="try-bar__actions">
        <button type="button" className="ghost" data-testid="try-end" onClick={onEnd}>
          {t('try.end')}
        </button>
        {c.priceXu !== undefined ? (
          <button type="button" className="primary" data-testid="try-buy" onClick={() => requestPurchase({ kind: 'cosmetic', id: c.id }, nm(c), t('shop.boughtUsing', { name: nm(c).toLowerCase() }), <CosmeticArt c={c} />)}>
            {t('try.buy', { price: xu(c.priceXu) })}
          </button>
        ) : (
          <span className="ico-state muted small">
            <IconLock size={16} />
            {t('shop.locked')}
          </span>
        )}
      </div>
    </section>
  )
}
