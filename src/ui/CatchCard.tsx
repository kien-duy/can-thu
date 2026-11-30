import { useEffect, useState } from 'react'
import { speciesOf } from '../content'
import { kg, useGame } from '../game/store'
import { nm, useT } from '../i18n'
import { FishArt } from './art/FishArt'

/** Thẻ hiện bao lâu (ms) rồi tự ẩn. */
export const CATCH_CARD_MS = 6000

/**
 * Thẻ "Câu được!" lúc vớt cá lên: hình con cá, tên loài, cân nặng, nhãn loài mới / kỷ lục / lên cấp, pháo giấy ngắn.
 * Gộp các dòng thông báo cũ ("… vào rọng", "Trang mới trong sổ tay", "kỷ lục mới", "Lên cấp"). Tự ẩn sau vài giây,
 * bấm vào thẻ để đóng sớm; không lấy focus và không phủ nút chính, nên Space / nút chính vẫn quăng câu tiếp được.
 * Quăng câu lần sau thì thẻ ẩn luôn. Nằm trong vùng aria-live: trình đọc màn hình đọc cả thẻ một lần.
 */
export function CatchCard() {
  const card = useGame((s) => s.catchCard)
  const [hidden, setHidden] = useState<number | undefined>()
  const t = useT()
  useEffect(() => {
    if (!card) return
    const id = card.id
    const timer = setTimeout(() => setHidden(id), CATCH_CARD_MS)
    return () => clearTimeout(timer)
  }, [card])
  // quăng câu lần sau thì thẻ ẩn luôn
  useEffect(
    () =>
      useGame.subscribe((s, p) => {
        const c = s.game.phase
        if (c !== p.game.phase && (c === 'charging' || c === 'sinking') && s.catchCard) setHidden(s.catchCard.id)
      }),
    [],
  )
  const show = card && hidden !== card.id
  const sp = card ? speciesOf(card.speciesId) : undefined
  return (
    <div className="art-catch-live" aria-live="polite" aria-atomic="true">
      {show && sp && (
        <section key={card.id} className={`art-catch${card.isNew ? ' art-catch--new' : ''}`} aria-label={t('catch.aria')} data-testid="catch-card" data-species={card.speciesId} data-new={card.isNew ? 'yes' : 'no'} onClick={() => setHidden(card.id)}>
          <span className="art-catch__burst" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ ['--a' as string]: `${(i * 360) / 14}deg`, ['--d' as string]: `${(i % 3) * 0.06}s` }} />
            ))}
          </span>
          <button type="button" className="art-catch__close" aria-label={t('catch.close')} onClick={() => setHidden(card.id)}>
            ×
          </button>
          <p className="art-catch__title">{t('catch.title')}</p>
          <FishArt speciesId={card.speciesId} className="art-catch__fish" label={t('book.fishArt', { name: nm(sp) })} />
          <h2 className="art-catch__name">{nm(sp)}</h2>
          <p className="art-catch__weight">{t('catch.keepnet', { kg: kg(card.weightG) })}</p>
          {(card.isNew || card.isRecord || card.levelUp) && (
            <p className="art-catch__tags">
              {card.isNew && (
                <span className="art-catch__tag art-catch__tag--new" data-testid="catch-new">
                  {t('catch.new')} <small>{t('catch.newPage')}</small>
                </span>
              )}
              {card.isRecord && <span className="art-catch__tag">{t('catch.record')}</span>}
              {card.levelUp && <span className="art-catch__tag">{t('catch.level', { n: card.levelUp })}</span>}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
