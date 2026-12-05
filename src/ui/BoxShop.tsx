import { THIEVES, thiefKindOf } from '../content'
import * as P from '../game/player'
import { useGame } from '../game/store'
import { nm, num, tc, useT, xu } from '../i18n'
import { BoxArt, IconCheck, IconLock } from './icons'
import { requestPurchase } from './ConfirmPurchase'
import { Chip, ItemRow } from './ItemRow'

/**
 * Cửa hàng → Đồ nghề → Thùng đựng cá (kẻ trộm cá, sim/thieves.ts): thùng xốp có sẵn, thùng có nắp (kẻ trộm mở lâu
 * hơn), thùng khoá (mèo, cò không mở được). Mua là dùng luôn; bấm "Dùng" để đổi lại thùng đã có.
 */
export function BoxShop() {
  const t = useT()
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const using = P.boxIn(player).id
  return (
    <section data-testid="shop-boxes">
      <h3>{t('shop.boxes')}</h3>
      <ul className="choice-list ico-list">
        {THIEVES.boxes.map((b) => {
          const owned = player.box.owned.includes(b.id)
          const on = using === b.id
          const locked = P.levelOf(player.xp) < b.minLevel
          const resists = b.resists.map((k) => thiefKindOf(k)).flatMap((k) => (k ? [nm(k).toLowerCase()] : []))
          return (
            <ItemRow
              key={b.id}
              testId={`box-${b.id}`}
              data={{ 'data-owned': owned ? 'yes' : 'no', 'data-equipped': on ? 'yes' : 'no' }}
              art={<BoxArt box={b} checked={on} />}
              title={nm(b)}
              meta={
                <>
                  <Chip>{b.openSec > 0 ? t('shop.boxOpen', { s: num(b.openSec) }) : t('shop.boxPlain')}</Chip>
                  {resists.length > 0 && <Chip tone="good">{t('shop.boxResists', { who: resists.join(', ') })}</Chip>}
                </>
              }
              note={tc(b, 'note')}
              action={
                owned ? (
                  on ? (
                    <span className="ico-state good">
                      <IconCheck size={16} />
                      {t('shop.inUse')}
                    </span>
                  ) : (
                    <button type="button" className="ghost" data-testid={`box-use-${b.id}`} onClick={() => apply((p) => P.equipBox(p, b.id)) && toast(t('shop.equipped', { name: nm(b).toLowerCase() }))}>
                      {t('shop.use')}
                    </button>
                  )
                ) : locked ? (
                  <span className="ico-state muted">
                    <IconLock size={16} />
                    {t('hud.level', { n: b.minLevel })}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    data-testid={`box-buy-${b.id}`}
                    disabled={player.coins < b.priceXu}
                    onClick={() => requestPurchase({ kind: 'box', id: b.id }, nm(b), t('shop.boughtUsing', { name: nm(b).toLowerCase() }), <BoxArt box={b} />)}
                  >
                    {xu(b.priceXu)}
                  </button>
                )
              }
            />
          )
        })}
      </ul>
    </section>
  )
}
