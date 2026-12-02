import type { Rarity } from '../content'
import { useT } from '../i18n'

/** Chip "Hiếm" / "Rất hiếm" / "Huyền thoại" (Sổ tay, thẻ "Câu được!"). Loài thường không có chip. */
export function RarityBadge({ rarity }: { rarity: Rarity }) {
  const t = useT()
  if (rarity === 'common') return null
  return (
    <span className={`rarity rarity--${rarity}`} data-testid="rarity" data-rarity={rarity}>
      {t(`rarity.${rarity}`)}
    </span>
  )
}
