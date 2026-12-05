import { useEffect, useState } from 'react'
import { speciesOf } from '../content'
import { kg, useGame } from '../game/store'
import { catchBaitFor } from '../game/player'
import { estimateLengthCm, lengthLabelCm } from '../game/specimen'
import { nm, num, useLang, useT } from '../i18n'
import { FishArt } from './art/FishArt'
import { ScaleDial, SpecimenRuler } from './art/Specimen'
import { catchRarity, isTrophy } from '../sim/rarity'
import { RarityBadge } from './RarityBadge'

/** Thẻ hiện bao lâu (ms) rồi tự ẩn. */
export const CATCH_CARD_MS = 6000

/**
 * Thẻ "Câu được!" lúc vớt cá lên, kiểu thẻ tiêu bản: nền giấy, ảnh con cá quẫy đuôi trên thước đo, tên Việt và tên
 * khoa học, cân đồng hồ có kim lắc rồi dừng ở cân nặng, chiều dài ước tính (src/game/specimen.ts); nhãn loài mới /
 * kỷ lục / lên cấp, pháo giấy ngắn.
 * Gộp các dòng thông báo cũ ("… vào rọng", "Trang mới trong sổ tay", "kỷ lục mới", "Lên cấp"). Tự ẩn sau vài giây,
 * bấm vào thẻ để đóng sớm; không lấy focus và không phủ nút chính, nên Space / nút chính vẫn quăng câu tiếp được.
 * Quăng câu lần sau thì thẻ ẩn luôn. Nằm trong vùng aria-live: trình đọc màn hình đọc cả thẻ một lần.
 */
export function CatchCard() {
  const card = useGame((s) => s.catchCard)
  const [hidden, setHidden] = useState<number | undefined>()
  const t = useT()
  const lang = useLang()
  const catchToBait = useGame((s) => s.catchToBait)
  // Sông Amazon: con cá nhỏ vừa câu làm mồi sống được (bait.json fromCatch)
  const baitable = useGame((s) => !!s.catchCard?.catchId && !!s.session && !!catchBaitFor(s.session.locationId, s.catchCard.weightG))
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
  const lengthCm = card && sp ? estimateLengthCm(sp.lengthWeight, card.weightG) : 0
  // trắm đen từ 20 kg: tên hạng khủng, bậc huyền thoại (sim/rarity.ts)
  const rarity = card && sp ? catchRarity(sp, card.weightG) : 'common'
  const name = card && sp ? (isTrophy(sp, card.weightG) ? nm(sp.trophy!) : nm(sp)) : ''
  return (
    <div className="art-catch-live" aria-live="polite" aria-atomic="true">
      {show && sp && (
        <section key={card.id} className={`art-catch spec${card.isNew ? ' art-catch--new' : ''}${rarity === 'legendary' ? ' art-catch--legend' : ''}`} aria-label={t('catch.aria')} data-testid="catch-card" data-species={card.speciesId} data-new={card.isNew ? 'yes' : 'no'} data-rarity={rarity} onClick={() => setHidden(card.id)}>
          <span className="art-catch__burst" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ ['--a' as string]: `${(i * 360) / 14}deg`, ['--d' as string]: `${(i % 3) * 0.06}s` }} />
            ))}
          </span>
          <button type="button" className="art-catch__close" aria-label={t('catch.close')} onClick={() => setHidden(card.id)}>
            ×
          </button>
          <p className="art-catch__title">{t('catch.title')}</p>
          <div className="spec__plate">
            <FishArt speciesId={card.speciesId} className="art-catch__fish" label={t('book.fishArt', { name: nm(sp) })} />
            <SpecimenRuler speciesId={card.speciesId} lengthCm={lengthCm} />
          </div>
          <h2 className="art-catch__name">
            {name}
            <RarityBadge rarity={rarity} />
          </h2>
          <p className="spec__sci">{lang === 'vi' ? sp.scientific : (sp.en.scientific ?? sp.scientific)}</p>
          <div className="spec__measure">
            <ScaleDial weightG={card.weightG} />
            <p className="art-catch__weight">
              <span>{t('catch.keepnet', { kg: kg(card.weightG) })}</span>
              <span data-testid="catch-length">{t('catch.length', { n: num(lengthLabelCm(lengthCm)) })}</span>
            </p>
          </div>
          {baitable &&
            (card.baited ? (
              <p className="art-catch__tags" data-testid="catch-baited">
                <span className="art-catch__tag">{t('catch.baited')}</span>
              </p>
            ) : (
              <button
                type="button"
                className="ghost ghost--small"
                data-testid="catch-to-bait"
                title={t('catch.toBaitNote')}
                onClick={(e) => {
                  e.stopPropagation()
                  catchToBait()
                }}
              >
                {t('catch.toBait')}
              </button>
            ))}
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
