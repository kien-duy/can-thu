import { ingredientOf, locationOf, speciesOf } from '../content'
import { bowlRecipeId, canClaim, type Quest, recipeMissing, recipeOf } from '../game/quests'
import { dayKey, useGame } from '../game/store'
import { nm, useT, xu } from '../i18n'
import { FishArt } from './art/FishArt'
import { IconCheck, IconGift, IngredientArt } from './icons'
import { InfoNote } from './ItemRow'
import { Sheet } from './Sheet'

export function QuestsPanel() {
  const player = useGame((s) => s.player)
  const quests = useGame.getState().questsNow()
  const claim = useGame((s) => s.claimQuest)
  const today = useGame((s) => dayKey(s.now))
  const st = player.quests.date === today ? player.quests : { date: today, progress: {}, claimed: [] }
  const t = useT()
  return (
    <Sheet title={t('app.quests')} aside={t('quest.reset')}>
      <ul className="choice-list">
        {quests.map((q) => {
          const done = Math.min(q.target, st.progress[q.id] ?? 0)
          const claimed = st.claimed.includes(q.id)
          const ready = !claimed && canClaim(st, q)
          const recipe = q.kind === 'catch_recipe' && q.recipe && q.species && q.location
          return (
            <li
              key={q.id}
              className={`shop-item quest${recipe ? ' quest--recipe' : ''}${ready ? ' quest--ready' : ''}${claimed ? ' quest--claimed' : ''}`}
              data-testid={`quest-${q.templateId}`}
            >
              <div className="shop-item__body">
                {recipe && <span className="ico-chip quest__tag">{t('quest.recipeTag')}</span>}
                <strong>{q.text}</strong>
                {recipe && <RecipeDetail q={q} />}
                <div className="ach-progress quest__progress">
                  <span
                    className="ach-bar"
                    role="progressbar"
                    aria-label={t('quest.progressOf', { name: q.text })}
                    aria-valuemin={0}
                    aria-valuemax={q.target}
                    aria-valuenow={done}
                    aria-valuetext={t('quest.of', { done, target: q.target })}
                  >
                    <span className={`ach-bar__fill${done >= q.target ? ' is-full' : ''}`} style={{ width: `${(done / q.target) * 100}%` }} />
                  </span>
                  <span className="small muted ach-progress__num" aria-hidden="true">
                    {done}/{q.target}
                  </span>
                </div>
                <div className="small quest__reward">
                  <IconGift size={14} />
                  {t('quest.reward', { xu: xu(q.rewardXu), xp: q.rewardXp })}
                </div>
                {recipe && !ready && !claimed && <RecipeAction q={q} />}
              </div>
              {claimed ? (
                <span className="ico-state good">
                  <IconCheck size={16} />
                  {t('quest.claimed')}
                </span>
              ) : (
                <button type="button" className={ready ? 'primary quest__claim' : 'quest__claim quest__claim--off'} disabled={!ready} onClick={() => claim(q)}>
                  {t('quest.claim')}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="sheet-foot">
        <span className="muted small">{t('quest.toAch')}</span>
        <button type="button" className="ghost" data-testid="quests-to-achievements" onClick={() => useGame.getState().openPanel('achievements', 'push')}>
          {t('quest.seeAch')}
        </button>
      </div>
    </Sheet>
  )
}

/** Nhiệm vụ bài mồi: hình cá, hồ, nguyên liệu kèm số muỗng (tỉ lệ của bài). */
function RecipeDetail({ q }: { q: Quest }) {
  const t = useT()
  const bowl = useGame((s) => s.player.bowl)
  const r = recipeOf(q.recipe!)
  const sp = speciesOf(q.species!)
  const parts = Object.entries(r.scoops)
  const ratio = parts.map(([id, n]) => `${n} ${nm(ingredientOf(id)).toLowerCase()}`).join(' : ')
  const on = bowl !== null && bowl.uses > 0 && bowlRecipeId(bowl) === r.id
  return (
    <div className="quest__recipe">
      <div className="quest__target">
        <FishArt speciesId={sp.id} className="quest__fish" label={t('quest.fishArt', { name: nm(sp) })} />
        <span className="small muted">{t('quest.at', { place: nm(locationOf(q.location!)) })}</span>
        <InfoNote note={t('quest.recipeRule')} />
      </div>
      <div className="quest__ratio" role="group" aria-label={t('quest.ratio', { list: ratio })} data-testid={`quest-ratio-${q.templateId}`}>
        {parts.map(([id, n], i) => (
          <span key={id} className="quest__part" aria-hidden="true">
            <IngredientArt id={id} size={30} />
            <span className="quest__part-text">
              <strong>{n}</strong> <span className="small">{nm(ingredientOf(id))}</span>
              {i < parts.length - 1 && <span className="quest__sep">:</span>}
            </span>
          </span>
        ))}
      </div>
      {on && (
        <span className="ico-chip ico-chip--good quest__bowl" data-testid="quest-bowl-on">
          <IconCheck size={14} />
          {t('quest.bowlOn')}
        </span>
      )}
    </div>
  )
}

/** Nút "Trộn bài này" (mở khay Chuẩn bị ở tab Mồi), hoặc thiếu gì và nút sang Cửa hàng mua nguyên liệu. */
function RecipeAction({ q }: { q: Quest }) {
  const t = useT()
  const stock = useGame((s) => s.player.stock)
  const r = recipeOf(q.recipe!)
  const missing = recipeMissing(stock, r.id)
  if (missing.length > 0) {
    return (
      <div className="quest__actions">
        <span className="warn small" data-testid="quest-missing">
          {t('quest.short', { list: missing.map((m) => t('quest.shortItem', { n: m.short, name: nm(ingredientOf(m.id)).toLowerCase() })).join(', ') })}
        </span>
        <button type="button" className="ghost" data-testid="quest-to-shop" onClick={() => useGame.getState().openShop('bait')}>
          {t('quest.toShop')}
        </button>
      </div>
    )
  }
  return (
    <div className="quest__actions">
      <button type="button" className="ghost" data-testid="quest-mix" onClick={() => useGame.getState().requestRecipe(r.id)}>
        {t('quest.mix')}
      </button>
    </div>
  )
}

/** Selector: số nhiệm vụ hôm nay đã xong mà chưa nhận thưởng (để hiện chấm trên nút). */
export function claimableCount(s: ReturnType<typeof useGame.getState>): number {
  if (s.player.quests.date !== dayKey(s.now)) return 0
  return s.questsNow().filter((q) => canClaim(s.player.quests, q)).length
}
