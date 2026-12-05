import { useState } from 'react'
import { CREATURES, LOCATIONS, locationOf, SPECIES, speciesOf } from '../content'
import { kg, useGame } from '../game/store'
import { bowlLabel, dateTimeLabel as date, weatherLabel } from '../game/labels'
import { kgShort, nm, num, tc, useLang, useT } from '../i18n'
import { skyAt } from '../sim/world'
import { estimateLengthCm, lengthLabelCm } from '../game/specimen'
import { FishArt } from './art/FishArt'
import { SpecimenRuler } from './art/Specimen'
import { RarityBadge } from './RarityBadge'
import { RhythmLab } from './RhythmLab'
import { Sheet, Tabs } from './Sheet'

type Tab = 'species' | 'journal' | 'rhythm' | 'creatures'

export function Handbook() {
  const entries = useGame((s) => s.handbook)
  const [tab, setTab] = useState<Tab>('species')
  const caught = new Map(entries.map((e) => [e.speciesId, e]))
  const t = useT()
  return (
    <Sheet title={t('app.handbook')} aside={t('book.count', { n: caught.size, total: SPECIES.length })}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'species', label: t('book.tabSpecies') },
          { id: 'journal', label: t('book.tabJournal') },
          { id: 'rhythm', label: t('book.tabRhythm') },
          { id: 'creatures', label: t('book.tabCreatures') },
        ]}
      >
        {tab === 'species' && <SpeciesList caught={caught} />}
        {tab === 'journal' && <Journal />}
        {tab === 'rhythm' && <RhythmLab unlocked={new Set(caught.keys())} />}
        {tab === 'creatures' && <Creatures />}
      </Tabs>
    </Sheet>
  )
}

function SpeciesList({ caught }: { caught: Map<string, ReturnType<typeof useGame.getState>['handbook'][number]> }) {
  const t = useT()
  const lang = useLang()
  return (
    <ul className="species-list">
      {SPECIES.map((s) => {
        const e = caught.get(s.id)
        const recordCm = e ? estimateLengthCm(s.lengthWeight, e.recordWeightG) : 0
        const where = LOCATIONS.filter((l) => l.species.some((x) => x.id === s.id)).map((l) => nm(l))
        return (
          <li key={s.id} className={`species art-species${e ? '' : ' species--unknown'}`} data-testid={`species-${s.id}`} data-caught={e ? 'yes' : 'no'}>
            {/* thẻ tiêu bản: loài đã câu có ảnh trên thước đo theo con kỷ lục; loài chưa câu chỉ có bóng mờ */}
            <div className="art-species__pic spec">
              {e ? (
                <>
                  <FishArt speciesId={s.id} label={t('book.fishArt', { name: nm(s) })} />
                  <SpecimenRuler speciesId={s.id} lengthCm={recordCm} compact />
                </>
              ) : (
                <FishArt speciesId={s.id} silhouette label={t('book.shadowArt')} />
              )}
            </div>
            <h3>
              {e ? nm(s) : t('book.unknown')}{' '}
              {e && lang !== 'vi' && (
                <span className="species__vi" lang="vi" data-testid={`species-vi-${s.id}`}>
                  {s.nameVi}
                </span>
              )}{' '}
              {e && <em className="muted">{lang === 'vi' ? s.scientific : (s.en.scientific ?? s.scientific)}</em>} <RarityBadge rarity={s.rarity} />
            </h3>
            {e ? (
              <>
                <dl className="stats">
                  <div>
                    <dt>{t('book.caught')}</dt>
                    <dd>{t('book.times', { n: e.totalCaught })}</dd>
                  </div>
                  <div>
                    <dt>{t('book.record')}</dt>
                    <dd>{kg(e.recordWeightG)}&nbsp;kg</dd>
                  </div>
                  <div>
                    <dt>{t('book.length')}</dt>
                    <dd>{t('book.aboutCm', { n: num(lengthLabelCm(recordCm)) })}</dd>
                  </div>
                  <div>
                    <dt>{t('book.first')}</dt>
                    <dd>{date(e.firstCaughtAt)}</dd>
                  </div>
                  <div>
                    <dt>{t('book.favHour')}</dt>
                    <dd>{t('book.hour', { h: e.favouriteHour })}</dd>
                  </div>
                  <div>
                    <dt>{t('book.where')}</dt>
                    <dd>{e.locations.map((l) => nm(locationOf(l))).join(', ')}</dd>
                  </div>
                </dl>
                <p>{tc(s, 'summary')}</p>
                <ul className="facts">
                  {tc(s, 'facts').map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <p>
                  <strong>{t('book.depth')}</strong> {tc(s, 'depth')} <strong>{t('book.water')}</strong> {num(s.waterTempC[0])}–{num(s.waterTempC[1])}°C
                </p>
                <p>
                  <strong>{t('book.tell')}</strong> {tc(s, 'floatTell')}
                </p>
                {s.trophy && (
                  <p className="small" data-testid={`trophy-${s.id}`}>
                    <RarityBadge rarity="legendary" /> {t('book.trophy', { name: nm(s.trophy), kg: kgShort(s.trophy.minG, 0) })}{' '}
                    {e.recordWeightG >= s.trophy.minG ? t('book.trophyDone') : t('book.hint', { hint: tc(s.trophy.hunt, 'hint') })}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="muted">{t('book.foundAt', { list: where.join(', ') })}</p>
                {/* huyền thoại chưa câu: gợi ý điều kiện để săn */}
                {s.hunt && (
                  <p className="muted small" data-testid={`hint-${s.id}`}>
                    {t('book.hint', { hint: tc(s.hunt, 'hint') })}
                  </p>
                )}
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Journal() {
  const journal = useGame((s) => s.journal)
  const t = useT()
  if (journal.length === 0) return <p className="muted">{t('book.emptyJournal')}</p>
  return (
    <table className="table" data-testid="journal">
      <thead>
        <tr>
          <th>{t('book.when')}</th>
          <th>{t('book.fish')}</th>
          <th>{t('book.conditions')}</th>
        </tr>
      </thead>
      <tbody>
        {journal.map((c) => (
          <tr key={c.id}>
            <td>{date(c.caughtAt)}</td>
            <td>
              <strong>{nm(speciesOf(c.speciesId))}</strong> {kg(c.weightG)}&nbsp;kg
              <div className="muted small">{nm(locationOf(c.locationId))}</div>
            </td>
            <td className="small">
              {weatherLabel(skyAt(c.weatherKind, c.localHour))}
              {c.waterTempC !== undefined && t('book.waterAt', { c: num(c.waterTempC, { max: 1 }) })}
              {typeof c.bait.label === 'string' && <div className="muted">{t('book.bait', { name: bowlLabel(c.bait.label) })}</div>}
              {c.depthCm !== undefined && <div className="muted">{t('book.floatAt', { cm: c.depthCm })}</div>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Creatures() {
  const sightings = useGame((s) => s.sightings)
  const seen = new Map(sightings.map((x) => [x.creatureId, x]))
  const t = useT()
  return (
    <>
      <p className="muted">{t('book.creaturesIntro', { n: seen.size, total: CREATURES.length })}</p>
      <ul className="species-list" data-testid="creatures">
        {CREATURES.map((c) => {
          const x = seen.get(c.id)
          return (
            <li key={c.id} className={`species${x ? '' : ' species--unknown'}`} data-seen={x ? 'yes' : 'no'}>
              <h3>{x ? nm(c) : t('book.notSeen')}</h3>
              {x ? (
                <>
                  <p>{tc(c, 'note')}</p>
                  <p className="muted small">{t('book.seen', { loc: nm(locationOf(x.firstLocation)), at: date(x.firstSeenAt), n: x.timesSeen })}</p>
                </>
              ) : (
                <p className="muted">{t('book.visits', { list: c.locations.map((l) => nm(locationOf(l))).join(', ') })}</p>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
