import { useState } from 'react'
import { ACHIEVEMENTS } from '../content'
import * as A from '../game/achievements'
import { cosmeticOf } from '../game/cosmetics'
import { useGame } from '../game/store'
import { nm, useT } from '../i18n'
import { Sheet, Tabs } from './Sheet'

type Tab = 'list' | 'titles'

const cosmeticName = (id: string) => {
  const c = cosmeticOf(id)
  return c ? nm(c) : id
}
const MEDAL_CLASS = ['dong', 'bac', 'vang'] as const

/** Bảng Thành tích: tiến độ từng thành tích theo bậc, và chọn danh hiệu đang dùng. Mở từ Thêm → Thành tích hoặc từ Nhiệm vụ. */
export function AchievementsPanel() {
  const [tab, setTab] = useState<Tab>('list')
  const player = useGame((s) => s.player)
  const handbook = useGame((s) => s.handbook)
  const sightings = useGame((s) => s.sightings)
  const ctx = { handbook, sightings }
  const total = ACHIEVEMENTS.reduce((n, a) => n + a.tiers.length, 0)
  const done = ACHIEVEMENTS.reduce((n, a) => n + Math.min(a.tiers.length, A.tierOf(player, a.id)), 0)
  const t = useT()
  return (
    <Sheet title={t('app.achievements')} aside={<span data-testid="ach-count">{t('ach.count', { n: done, total })}</span>}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'list', label: t('app.achievements') },
          { id: 'titles', label: t('ach.titles') },
        ]}
      >
        {tab === 'list' && (
          <ul className="choice-list" data-testid="ach-list">
            {ACHIEVEMENTS.map((a) => {
              const tier = Math.min(a.tiers.length, A.tierOf(player, a.id))
              const full = tier >= a.tiers.length
              const v = A.metricValue(a, player, ctx)
              const goal = a.tiers[Math.min(tier, a.tiers.length - 1)]!
              const pct = full ? 100 : Math.min(100, (v / goal.n) * 100)
              const reward = full ? null : A.rewardText(goal, cosmeticName)
              return (
                <li key={a.id} className="ach-item" data-testid={`ach-${a.id}`} data-tier={tier}>
                  <div className="ach-item__head">
                    <strong>{nm(a)}</strong>
                    <span className="medals">
                      {a.tiers.map((_, i) => (
                        <span
                          key={i}
                          className={`medal medal--${MEDAL_CLASS[i]}${i < tier ? ' is-on' : ''}`}
                          role="img"
                          aria-label={i < tier ? t('ach.tierOn', { medal: A.medal(i) }) : t('ach.tierOff', { medal: A.medal(i) })}
                          title={t('ach.tier', { medal: A.medal(i) })}
                        />
                      ))}
                    </span>
                  </div>
                  <div className="muted small">
                    {full ? t('ach.full', { n: a.tiers.length, goal: A.goalText(a, a.tiers.length - 1) }) : t('ach.next', { medal: A.medal(tier), goal: A.goalText(a, tier) })}
                  </div>
                  <div className="ach-progress">
                    <span
                      className="ach-bar"
                      role="progressbar"
                      aria-label={t('ach.progress', { name: nm(a) })}
                      aria-valuemin={0}
                      aria-valuemax={goal.n}
                      aria-valuenow={Math.min(v, goal.n)}
                      aria-valuetext={t('ach.of', { v: A.valueText(a, v), goal: A.valueText(a, goal.n) })}
                    >
                      <span className={`ach-bar__fill${full ? ' is-full' : ''}`} style={{ width: `${pct}%` }} />
                    </span>
                    <span className="small muted ach-progress__num">
                      {A.valueText(a, Math.min(v, goal.n))}/{A.valueText(a, goal.n)}
                    </span>
                  </div>
                  {reward && <div className="small ach-reward">{t('ach.reward', { reward })}</div>}
                </li>
              )
            })}
          </ul>
        )}
        {tab === 'titles' && <Titles />}
      </Tabs>
    </Sheet>
  )
}

function Titles() {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const titles = A.allTitles(player)
  const active = A.activeTitle(player) ? player.title : null
  const pick = (id: string | null, name: string) => {
    if (apply((p) => A.setTitle(p, id))) toast(id ? t('ach.titleOn', { name }) : t('ach.titleOff'))
  }
  return (
    <>
      <p className="muted small">{t('ach.titlesNote')}</p>
      <ul className="choice-list" data-testid="title-list">
        <li>
          <button type="button" className={`choice${active === null ? ' is-active' : ''}`} aria-pressed={active === null} data-testid="title-none" onClick={() => pick(null, '')}>
            <strong>{t('ach.noTitleBtn')}</strong>
          </button>
        </li>
        {titles.map((ti) => (
          <li key={ti.id}>
            <button
              type="button"
              className={`choice${active === ti.id ? ' is-active' : ''}`}
              aria-pressed={active === ti.id}
              disabled={!ti.unlocked}
              data-testid={`title-${ti.id}`}
              onClick={() => pick(ti.id, ti.name)}
            >
              <strong>{ti.name}</strong>
              <span className="muted small">
                {ti.unlocked
                  ? t('ach.titleFrom', { ach: nm(ti.achievement), medal: A.medal(ti.tier - 1) })
                  : t('ach.titleLockedAt', { ach: nm(ti.achievement), medal: A.medal(ti.tier - 1), goal: A.goalText(ti.achievement, ti.tier - 1) })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
