import { canClaim } from '../game/quests'
import { dayKey, useGame } from '../game/store'
import { useT, xu } from '../i18n'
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
          return (
            <li key={q.id} className="shop-item" data-testid={`quest-${q.templateId}`}>
              <div>
                <strong>{q.text}</strong>
                <div className="muted small">
                  {t('quest.progress', { done, target: q.target, xu: xu(q.rewardXu), xp: q.rewardXp })}
                </div>
              </div>
              {claimed ? (
                <span className="good">{t('quest.claimed')}</span>
              ) : (
                <button type="button" className="primary" disabled={!canClaim(st, q)} onClick={() => claim(q)}>
                  {t('quest.claim')}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="sheet-foot">
        <span className="muted small">{t('quest.toAch')}</span>
        <button type="button" className="ghost" data-testid="quests-to-achievements" onClick={() => useGame.getState().openPanel('achievements')}>
          {t('quest.seeAch')}
        </button>
      </div>
    </Sheet>
  )
}

/** Selector: số nhiệm vụ hôm nay đã xong mà chưa nhận thưởng (để hiện chấm trên nút). */
export function claimableCount(s: ReturnType<typeof useGame.getState>): number {
  if (s.player.quests.date !== dayKey(s.now)) return 0
  return s.questsNow().filter((q) => canClaim(s.player.quests, q)).length
}
