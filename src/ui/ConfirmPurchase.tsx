import { type ReactNode, useId, useRef } from 'react'
import { create } from 'zustand'
import { buyWithReceipt, needsConfirm, priceOf, type Purchase, type Receipt, shortOf, undoPurchase } from '../game/purchase'
import { useGame } from '../game/store'
import { t as tr, useT, xu } from '../i18n'
import { CoinBadge } from './CoinBadge'
import { useDialogFocus } from './dialog'

/** Lần mua đang chờ người chơi xác nhận (bảng ConfirmPurchase). */
interface Ask {
  item: Purchase
  /** tên món, viết như trong danh sách */
  name: string
  /** câu thông báo khi mua xong */
  done: string
  art?: ReactNode
  /** sửa cần: tiêu đề "Sửa ...?" và nút "Sửa" thay cho "Mua" */
  repair?: boolean
}

export const usePurchaseAsk = create<{ ask: Ask | null }>(() => ({
  ask: null,
}))

/**
 * Mua thật và báo bằng thông báo; `undoable`: thông báo có nút "Hoàn tác" (trả lại đúng như cũ, game/purchase.ts).
 * Trả về true nếu đã mua.
 */
export function commitPurchase(item: Purchase, done: string, undoable: boolean): boolean {
  const st = useGame.getState()
  let receipt: Receipt | undefined
  const ok = st.apply((p) => {
    const r = buyWithReceipt(p, item, Date.now())
    if (r.ok) receipt = r.receipt
    return r
  })
  if (!ok || !receipt) return false
  const rc = receipt
  let used = false
  const undo = () => {
    if (used) return
    used = true
    const g = useGame.getState()
    if (g.apply((p) => undoPurchase(p, rc, Date.now()))) g.toast(tr('shop.undone', { xu: xu(rc.price) }))
  }
  st.toast(done, 'ok', undoable ? { action: { label: tr('shop.undo'), run: undo } } : undefined)
  return true
}

/**
 * Thiếu xu: nói thiếu bao nhiêu và kiếm ở đâu (bán cá cuối ca, nhiệm vụ), kèm nút mở Nhiệm vụ. Nút mua không bị làm
 * mờ khi thiếu xu (issue #10): bấm vào là ra lời này.
 */
export function notifyShort(n: number): void {
  const g = useGame.getState()
  g.toast(`${tr('err.short', { n })} ${tr('buy.earnHint')}`, 'error', { action: { label: tr('buy.toQuests'), run: () => g.openPanel('quests') } })
}

/**
 * Bấm nút giá ở Cửa hàng: thiếu xu thì nói thiếu bao nhiêu (notifyShort); món từ ngưỡng (game/purchase.ts CONFIRM_MIN_XU) trở lên thì mở bảng hỏi lại; món rẻ thì
 * mua ngay, thông báo có nút "Hoàn tác".
 */
export function requestPurchase(item: Purchase, name: string, done: string, art?: ReactNode): void {
  const g = useGame.getState()
  // chưa tải được tiến độ thật (mất mạng lúc mở game): báo ngay, không mở bảng hỏi rồi mới báo (store.apply cũng chặn)
  if (g.playerSource === 'none') return void g.toast(tr('store.notLoadedBuy'), 'error')
  const p = g.player
  const price = priceOf(p, item)
  const short = shortOf(p, price)
  if (short > 0) return notifyShort(short)
  if (needsConfirm(price)) usePurchaseAsk.setState({ ask: { item, name, done, art, repair: item.kind === 'repair' } })
  else commitPurchase(item, done, true)
}

/**
 * Bảng hỏi lại trước khi mua: món, giá, số dư trước → sau, "Mua" / "Thôi". Nằm trên bảng Cửa hàng (bảng đó bị
 * `inert` khi đang hỏi, xem Shop.tsx); focus như mọi hộp thoại (ui/dialog.ts). Esc, chạm ra ngoài = "Thôi", không
 * đóng luôn Cửa hàng.
 */
export function ConfirmPurchase() {
  const ask = usePurchaseAsk((s) => s.ask)
  return ask ? <ConfirmBox ask={ask} /> : null
}

function ConfirmBox({ ask }: { ask: Ask }) {
  const t = useT()
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  const player = useGame((s) => s.player)
  const price = priceOf(player, ask.item)
  const close = () => {
    usePurchaseAsk.setState({ ask: null })
    // nút giá vừa bấm đã đổi thành "Đã có": focus về tiêu đề Cửa hàng thay vì rơi về <body>
    setTimeout(() => {
      const now = document.activeElement
      if (!now || now === document.body) document.querySelector<HTMLElement>('.sheet h2')?.focus({ preventScroll: true })
    })
  }
  const yes = () => {
    commitPurchase(ask.item, ask.done, false)
    close()
  }
  return (
    <div className="overlay confirm-buy__backdrop" onClick={close}>
      <section
        className="dialog confirm-buy"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={id}
        data-testid="confirm-buy"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          // chỉ đóng bảng hỏi, không để phím Esc đóng luôn Cửa hàng (ui/controls.ts nghe ở window)
          e.stopPropagation()
          close()
        }}
      >
        <h2 id={id} ref={head} tabIndex={-1}>
          {t(ask.repair ? 'buy.repairTitle' : 'buy.title', { name: ask.name })}
        </h2>
        {ask.art && <div className="confirm-buy__art">{ask.art}</div>}
        <dl className="confirm-buy__rows">
          <dt>{t('buy.price')}</dt>
          <dd>
            <CoinBadge coins={price} testId="confirm-price" />
          </dd>
          <dt>{t('buy.balance')}</dt>
          <dd>
            <span className="sr-only">{t('buy.balanceAria', { from: xu(player.coins), to: xu(player.coins - price) })}</span>
            <span aria-hidden="true" className="confirm-buy__flow">
              <CoinBadge coins={player.coins} />
              <span className="confirm-buy__arrow">→</span>
              <CoinBadge coins={player.coins - price} testId="confirm-after" />
            </span>
          </dd>
        </dl>
        <div className="confirm-buy__actions">
          <button type="button" className="primary" data-testid="confirm-buy-yes" onClick={yes}>
            {t(ask.repair ? 'buy.repairYes' : 'buy.yes')}
          </button>
          <button type="button" className="ghost" data-testid="confirm-buy-no" onClick={close}>
            {t('buy.no')}
          </button>
        </div>
      </section>
    </div>
  )
}
