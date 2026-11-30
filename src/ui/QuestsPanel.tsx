import { canClaim } from '../game/quests'
import { dayKey, useGame } from '../game/store'
import { useT, xu } from '../i18n'
import { IconCheck, IconGift } from './icons'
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
          return (
            <li key={q.id} className={`shop-item quest${ready ? ' quest--ready' : ''}${claimed ? ' quest--claimed' : ''}`} data-testid={`quest-${q.templateId}`}>
              <div className="shop-item__body">
                <strong>{q.text}</strong>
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
