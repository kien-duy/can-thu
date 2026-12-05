import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, BAIT, COSMETICS, GEAR, type Rod, rodOf } from '../content'
import { rodTitle } from '../game/lakeFit'
import { medal } from '../game/achievements'
import * as C from '../game/cosmetics'
import * as P from '../game/player'
import { useGame } from '../game/store'
import { setTips } from '../game/tips'
import { nm, t as tr, tc, useT, xu } from '../i18n'
import { BoxShop } from './BoxShop'
import { CoinBadge } from './CoinBadge'
import { ConfirmPurchase, requestPurchase, usePurchaseAsk } from './ConfirmPurchase'
import { AxisStats, GearArt, GearStats, RepairButton, RodDurability } from './gearView'
import { CosmeticArt, IconCheck, IconLock, IngredientArt } from './icons'
import { Chip, ItemRow } from './ItemRow'
import { Sheet, Tabs } from './Sheet'
import { endTryOn, startTryOn, TryOnBar } from './TryOn'

type Tab = 'gear' | 'bait' | 'looks'

export function Shop() {
  // openShop(tab), đường dẫn (#shop/looks) chọn sẵn thẻ; đổi thẻ thì ghi lại vào store (URL theo thẻ, quay về từ bảng
  // chồng lên vẫn đúng thẻ). Đóng hẳn Cửa hàng thì store quên (lần mở sau về thẻ mặc định).
  const tab = useGame((s) => s.shopTab ?? 'gear')
  const setTab = (v: Tab) => useGame.setState({ shopTab: v })
  useEffect(() => {
    // đóng Cửa hàng thì bỏ luôn lần mua đang hỏi dở
    return () => usePurchaseAsk.setState({ ask: null })
  }, [])
  const asking = usePurchaseAsk((s) => s.ask !== null)
  // đang thử đồ trang trí: thanh "Đang thử" thay cho bảng (thấy cảnh); thôi thử thì về đúng dòng món vừa thử
  const tryOn = useGame((s) => s.tryOn)
  const [back, setBack] = useState<string | null>(null)
  useEffect(() => () => endTryOn(), [])
  const player = useGame((s) => s.player)
  const t = useT()
  const repair = (rodId: string) => requestPurchase({ kind: 'repair', id: rodId }, nm(rodOf(rodId)), t('shop.repaired', { rod: nm(rodOf(rodId)) }), <GearArt kind="rods" item={rodOf(rodId)} />)
  const groups = [
    { kind: 'rods' as const, title: t('gear.rods'), items: GEAR.rods },
    { kind: 'lines' as const, title: t('gear.lines'), items: GEAR.lines },
    { kind: 'floats' as const, title: t('gear.floats'), items: GEAR.floats },
    { kind: 'hooks' as const, title: t('gear.hooks'), items: GEAR.hooks },
  ]
  if (tryOn) {
    return (
      <>
        <TryOnBar
          tryOn={tryOn}
          inert={asking}
          onEnd={() => {
            setBack(tryOn.id)
            endTryOn()
          }}
        />
        <ConfirmPurchase />
      </>
    )
  }
  return (
    <>
      <Sheet title={t('app.shop')} aside={<CoinBadge coins={player.coins} testId="shop-coins" />} inert={asking}>
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { id: 'gear', label: t('tray.tabGear') },
            { id: 'bait', label: t('shop.tabBait') },
            { id: 'looks', label: t('shop.tabLooks') },
          ]}
        >
          {tab === 'looks' && <Looks back={back} />}
          {tab === 'gear' &&
            groups.map((g) => (
              <section key={g.kind}>
                <h3>{g.title}</h3>
                <ul className="choice-list ico-list">
                  {g.items.map((i) => {
                    const owned = player.owned[g.kind].includes(i.id)
                    const locked = P.levelOf(player.xp) < i.minLevel
                    const risk = owned ? null : P.shopRisk(player, g.kind, i.id)
                    const riskId = `shop-risk-${i.id}`
                    return (
                      <ItemRow
                        key={i.id}
                        art={<GearArt kind={g.kind} item={i} checked={owned} />}
                        title={g.kind === 'rods' ? rodTitle(i as Rod) : nm(i)}
                        meta={
                          <>
                            <GearStats kind={g.kind} item={i} />
                            {g.kind === 'rods' && owned && <RodDurability player={player} rodId={i.id} />}
                          </>
                        }
                        note={tc(i, 'note')}
                        extra={
                          risk ? (
                            <div className="warn small ico-row__extra" role="note" id={riskId} data-testid={riskId}>
                              {risk}
                            </div>
                          ) : g.kind === 'rods' && P.isFreeRod(i.id) ? (
                            <div className="muted small ico-row__extra">{t('shop.twigFree')}</div>
                          ) : null
                        }
                        action={
                          g.kind === 'rods' && owned && P.repairCost(player, i.id) > 0 ? (
                            <RepairButton player={player} rodId={i.id} onRepair={() => repair(i.id)} />
                          ) : owned ? (
                            <span className="ico-state good">
                              <IconCheck size={16} />
                              {t('shop.owned')}
                            </span>
                          ) : locked ? (
                            <span className="ico-state muted">
                              <IconLock size={16} />
                              {t('hud.level', { n: i.minLevel })}
                            </span>
                          ) : (
                            <button type="button" className="primary" aria-describedby={risk ? riskId : undefined} onClick={() => requestPurchase({ kind: 'gear', gear: g.kind, id: i.id }, g.kind === 'rods' ? rodTitle(i as Rod) : nm(i), t('shop.bought', { what: nm(i).toLowerCase() }), <GearArt kind={g.kind} item={i} />)}>
                              {xu(i.priceXu)}
                            </button>
                          )
                        }
                      />
                    )
                  })}
                </ul>
              </section>
            ))}
          {/* thùng đựng cá: chống kẻ trộm cá (sim/thieves.ts) */}
          {tab === 'gear' && <BoxShop />}
          {tab === 'bait' && (
            <>
              <ul className="choice-list ico-list">
                {BAIT.ingredients.map((i) => (
                  <ItemRow
                    key={i.id}
                    art={<IngredientArt id={i.id} />}
                    title={nm(i)}
                    badge={<Chip tone={(player.stock[i.id] ?? 0) > 0 ? undefined : 'muted'}>{t('shop.stock', { n: player.stock[i.id] ?? 0 })}</Chip>}
                    meta={<AxisStats axes={i.axes} />}
                    note={tc(i, 'note')}
                    action={
                      <button type="button" className="primary" onClick={() => requestPurchase({ kind: 'ingredient', id: i.id }, nm(i), t('shop.bought', { what: t('shop.scoopsOf', { n: i.packScoops, name: nm(i).toLowerCase() }) }), <IngredientArt id={i.id} />)}>
                        +{i.packScoops} · {xu(i.packXu)}
                      </button>
                    }
                  />
                ))}
              </ul>
              <h3>{t('shop.liveHead')}</h3>
              <ul className="choice-list ico-list" data-testid="shop-live">
                {BAIT.liveBaits.map((l) => (
                  <ItemRow
                    key={l.id}
                    testId={`shop-live-${l.id}`}
                    art={<IngredientArt id={l.id} />}
                    title={nm(l)}
                    badge={<Chip tone={(player.liveStock[l.id] ?? 0) > 0 ? undefined : 'muted'}>{t('shop.liveStock', { n: player.liveStock[l.id] ?? 0 })}</Chip>}
                    note={tc(l, 'note')}
                    action={
                      <button type="button" className="primary" data-testid={`buy-live-${l.id}`} onClick={() => requestPurchase({ kind: 'live', id: l.id }, nm(l), t('shop.bought', { what: t('shop.liveBox', { n: l.hooksPerBox, name: nm(l).toLowerCase() }) }), <IngredientArt id={l.id} />)}>
                        +{l.hooksPerBox} · {xu(l.priceXu)}
                      </button>
                    }
                  />
                ))}
              </ul>
            </>
          )}
        </Tabs>
      </Sheet>
      <ConfirmPurchase />
    </>
  )
}

/** Thành tích bậc nào tặng món này (đồ không bán). */
function rewardOf(id: string): string | null {
  for (const a of ACHIEVEMENTS) {
    const i = a.tiers.findIndex((t) => t.cosmetic === id)
    if (i >= 0) return tr('shop.fromAch', { ach: nm(a), medal: medal(i) })
  }
  return null
}

/** Món trả tiền thật chưa có thì chưa bày (chưa có cổng thanh toán, issue #5); đã có (server cấp quyền) thì hiện như món thường. */
const listed = (c: { id: string; premium?: true }, owned: readonly string[]) => !c.premium || owned.includes(c.id)

/** Đồ trang trí: mua bằng xu hoặc mở bằng thành tích; "Dùng" để mặc, món đang dùng có nút "Bỏ" riêng (về hình mặc định). */
function Looks({ back }: { back: string | null }) {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  // đã xem tab Trang trí: đồ đang có thành mốc, tắt chấm "mới" trên nút Cửa hàng (App.tsx)
  const owned = player.cosmetics.owned
  useEffect(() => setTips({ looksSeen: [...owned] }), [owned])
  // vừa thôi thử (bảng mở lại): focus và cuộn tới dòng món vừa thử, không về đầu bảng. Chạy trước useDialogFocus của
  // Sheet (effect con chạy trước cha), nên Sheet thấy focus đã ở trong bảng thì để nguyên
  useEffect(() => {
    if (!back) return
    const el = document.querySelector<HTMLElement>(`[data-testid="cosmetic-${back}"] .ico-row__action button`)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView?.({ block: 'center' })
  }, [back])
  return (
    <>
      <p className="looks-note" data-testid="looks-note">
        <strong>{t('shop.looksOnly')}</strong> {t('shop.looksNote')}
      </p>
      {C.SLOTS.map((slot) => (
        <section key={slot}>
          <h3 className="looks-head">
            {C.slotLabel(slot)}
            {/* đã có bao nhiêu món ở ô này (cả đồ thưởng thành tích) */}
            <span className="muted small" data-testid={`looks-count-${slot}`}>
              {t('shop.ownedCount', { n: COSMETICS.filter((c) => c.slot === slot && owned.includes(c.id)).length, total: COSMETICS.filter((c) => c.slot === slot && listed(c, owned)).length })}
            </span>
          </h3>
          <ul className="choice-list ico-list">
            {COSMETICS.filter((c) => c.slot === slot && listed(c, owned)).map((c) => {
              const owned = player.cosmetics.owned.includes(c.id)
              const on = owned && player.cosmetics.equipped[slot] === c.id
              const from = c.priceXu === undefined ? rewardOf(c.id) : null
              return (
                <ItemRow
                  key={c.id}
                  testId={`cosmetic-${c.id}`}
                  data={{ 'data-owned': owned ? 'yes' : 'no', 'data-equipped': on ? 'yes' : 'no' }}
                  art={<CosmeticArt c={c} checked={on} size={64} />}
                  title={nm(c)}
                  meta={!owned && from ? <span className="small ach-reward">{t('shop.unlockBy', { from })}</span> : owned && !on ? <Chip tone="good">{t('shop.owned')}</Chip> : undefined}
                  note={tc(c, 'note')}
                  action={
                    on ? (
                      // đang dùng: trạng thái (dấu ✓, như thùng ở BoxShop), bỏ dùng là một nút riêng
                      <span className="ico-actions">
                        <span className="ico-state good" data-testid={`cosmetic-on-${c.id}`}>
                          <IconCheck size={16} />
                          {t('shop.inUse')}
                        </span>
                        <button
                          type="button"
                          className="ghost ghost--small"
                          data-testid={`cosmetic-off-${c.id}`}
                          aria-label={t('shop.offLabel', { name: nm(c).toLowerCase() })}
                          onClick={() => {
                            if (apply((p) => C.equipCosmetic(p, slot, null))) toast(t('shop.unequipped', { name: nm(c).toLowerCase() }))
                          }}
                        >
                          {t('shop.off')}
                        </button>
                      </span>
                    ) : owned ? (
                      <button
                        type="button"
                        className="ghost"
                        data-testid={`cosmetic-use-${c.id}`}
                        onClick={() => {
                          if (apply((p) => C.equipCosmetic(p, slot, c.id))) toast(t('shop.equipped', { name: nm(c).toLowerCase() }))
                        }}
                      >
                        {t('shop.use')}
                      </button>
                    ) : (
                      // chưa có: "Thử" (mặc thử trong phiên, không lưu) cạnh nút giá, hoặc khoá nếu chỉ mở bằng thành tích
                      <span className="ico-actions">
                        <button type="button" className="ghost ghost--small" data-testid={`cosmetic-try-${c.id}`} aria-label={t('try.label', { name: nm(c).toLowerCase() })} onClick={() => startTryOn(c)}>
                          {t('try.btn')}
                        </button>
                        {c.priceXu !== undefined ? (
                          <button
                            type="button"
                            className="primary"
                            data-testid={`cosmetic-buy-${c.id}`}
                            onClick={() => requestPurchase({ kind: 'cosmetic', id: c.id }, nm(c), t('shop.boughtUsing', { name: nm(c).toLowerCase() }), <CosmeticArt c={c} />)}
                          >
                            {xu(c.priceXu)}
                          </button>
                        ) : (
                          <span className="ico-state muted small">
                            <IconLock size={16} />
                            {t('shop.locked')}
                          </span>
                        )}
                      </span>
                    )
                  }
                />
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}
