import { useState } from 'react'
import { AXES, BAIT, floatOf, GEAR, hookOf, ingredientOf, lineOf, locationOf, rodOf, speciesOf } from '../content'
import { bowlLabel, CUSTOM_BOWL_VI } from '../game/labels'
import * as P from '../game/player'
import { useGame } from '../game/store'
import { nm, num, tc, useT } from '../i18n'
import { seatOf, seatWaterTempC } from '../sim/seat'
import { baitMatch, baitOffsetCm, mixAxes, signalScale, UNSOUNDED_SHORT_CM } from '../sim/setup'
import { localHour } from '../sim/world'
import { GearArt, GearStats, RepairButton, RigArt, RigStats, RodDurability } from './gearView'
import { BowlArt, IngredientArt, IngredientGlyph } from './icons'
import { Chip, InfoNote, ItemRow } from './ItemRow'
import { Sheet, Tabs } from './Sheet'

type Tab = 'rig' | 'bait' | 'gear'

/** Khay chuẩn bị: cân phao, trộn mồi, đổi đồ. Một chỗ cho mọi việc trước khi quăng. */
export function Tray() {
  const [tab, setTab] = useState<Tab>('rig')
  const t = useT()
  return (
    <Sheet title={t('app.prep')}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'rig', label: t('tray.tabRig') },
          { id: 'bait', label: t('tray.tabBait') },
          { id: 'gear', label: t('tray.tabGear') },
        ]}
      />
      {tab === 'rig' && <RigTab />}
      {tab === 'bait' && <BaitTab />}
      {tab === 'gear' && <GearTab />}
    </Sheet>
  )
}

function RigTab() {
  const player = useGame((s) => s.player)
  const loc = useGame((s) => s.cfg.location)
  const water = useGame((s) => s.session?.weather.waterTempC ?? 27)
  const apply = useGame((s) => s.apply)
  const t = useT()
  const setup = P.setupFor(player, loc, water)
  const depth = player.depthCm[loc.id]
  const off = baitOffsetCm(loc, setup)
  const scale = signalScale(loc, setup)
  const where =
    depth === undefined
      ? t('rig.unsounded', { cm: UNSOUNDED_SHORT_CM })
      : off < -6
        ? t('rig.suspended', { cm: -off })
        : off > 6
          ? t('rig.slack', { cm: off })
          : t('rig.touching')
  return (
    <div className="stack">
      <p className="muted">{t('rig.intro')}</p>
      <div className="card-row">
        <div>
          <div className="muted small">{t('rig.depth')}</div>
          <strong data-testid="depth">{depth === undefined ? t('rig.notSounded') : t('rig.cm', { cm: depth })}</strong>
        </div>
        <div>
          <div className="muted small">{t('rig.signal')}</div>
          <strong>{Math.round(scale * 100)}%</strong>
        </div>
      </div>
      <p>{where}</p>
      <div className="row">
        <button type="button" className="primary" data-testid="sound-bottom" onClick={() => apply((p) => P.soundBottom(p, loc))}>
          {t('rig.sound')}
        </button>
        <button type="button" className="ghost" onClick={() => apply((p) => P.nudgeDepth(p, loc, -5))} disabled={depth === undefined}>
          {t('rig.up')}
        </button>
        <button type="button" className="ghost" onClick={() => apply((p) => P.nudgeDepth(p, loc, 5))} disabled={depth === undefined}>
          {t('rig.down')}
        </button>
      </div>
      <h3>{t('rig.rigs')}</h3>
      <ul className="choice-list ico-list">
        {GEAR.rigs.map((r) => {
          const on = player.equipped.rig === r.id
          return (
            <ItemRow
              key={r.id}
              art={<RigArt rig={r} checked={on} />}
              title={nm(r)}
              meta={
                <>
                  <Chip>{tc(r, 'tag')}</Chip>
                  <RigStats rig={r} />
                </>
              }
              note={tc(r, 'note')}
              pick={{ pressed: on, onClick: () => apply((p) => P.setRig(p, loc, r.id)) }}
            />
          )
        })}
      </ul>
    </div>
  )
}

function Axes({ axes }: { axes: Record<(typeof AXES)[number], number> }) {
  const t = useT()
  return (
    <div className="axes">
      {AXES.map((a) => (
        <div key={a} className="meter">
          <span>{t(`axis.${a}`)}</span>
          <span className="meter__track">
            <span className="meter__fill meter__fill--primary" style={{ width: `${axes[a] * 100}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}

function BaitTab() {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const [scoops, setScoops] = useState<Record<string, number>>({})
  const total = Object.values(scoops).reduce((a, b) => a + b, 0)
  const preview = total > 0 ? mixAxes(scoops) : null
  const loc = useGame((s) => s.cfg.location)
  // nước ở chỗ đang ngồi lúc này, giống lúc quăng: khẩu vị cá đổi theo nhiệt độ nước
  const water = useGame((s) =>
    s.session ? seatWaterTempC(seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]), s.session.weather.waterTempC, localHour(s.now), s.session.weather.kind) : 27,
  )
  const best = preview
    ? loc.species
        .map((x) => ({ s: speciesOf(x.id), m: baitMatch(speciesOf(x.id), preview, water) }))
        .sort((a, b) => b.m - a.m)
        .slice(0, 3)
    : []
  const mix = (sc: Record<string, number>, label: string) => {
    if (apply((p) => P.mixBowl(p, sc, label))) {
      toast(t('bait.mixed', { name: bowlLabel(label) }))
      setScoops({})
    }
  }
  return (
    <div className="stack">
      <section className="card-row">
        <div>
          <div className="muted small">{t('bait.current')}</div>
          <strong data-testid="bowl">{player.bowl ? t('bait.bowl', { name: bowlLabel(player.bowl.label), n: player.bowl.uses }) : t('hud.noBait')}</strong>
        </div>
      </section>
      {player.bowl && <Axes axes={player.bowl.axes} />}
      <h3>{t('bait.recipes')}</h3>
      <ul className="choice-list ico-list">
        {BAIT.recipes.map((r) => {
          const missing = Object.entries(r.scoops).filter(([id, n]) => (player.stock[id] ?? 0) < n)
          return (
            <ItemRow
              key={r.id}
              art={<BowlArt />}
              title={nm(r)}
              meta={
                <>
                  {Object.entries(r.scoops).map(([id, n]) => (
                    <span key={id} className="ico-chip ico-chip--glyph" title={nm(ingredientOf(id))}>
                      <IngredientGlyph id={id} />
                      <span className="sr-only">{nm(ingredientOf(id))}</span> {n}
                    </span>
                  ))}
                </>
              }
              extra={missing.length > 0 && <span className="warn small ico-row__extra">{t('bait.missing', { list: missing.map(([id]) => nm(ingredientOf(id))).join(', ') })}</span>}
              pick={{ onClick: () => mix(r.scoops, r.nameVi), testId: `recipe-${r.id}` }}
            />
          )
        })}
      </ul>
      <h3>{t('bait.custom')}</h3>
      <table className="table ico-table">
        <thead>
          <tr>
            <th>{t('bait.ingredient')}</th>
            <th>{t('bait.have')}</th>
            <th>{t('bait.add')}</th>
          </tr>
        </thead>
        <tbody>
          {BAIT.ingredients.map((i) => (
            <tr key={i.id}>
              <td>
                <div className="ico-cell">
                  <IngredientArt id={i.id} size={34} />
                  <strong>{nm(i)}</strong>
                  <InfoNote note={tc(i, 'note')} />
                </div>
              </td>
              <td>{player.stock[i.id] ?? 0}</td>
              <td>
                <div className="stepper">
                  <button type="button" aria-label={t('bait.less', { name: nm(i) })} onClick={() => setScoops((s) => ({ ...s, [i.id]: Math.max(0, (s[i.id] ?? 0) - 1) }))}>
                    −
                  </button>
                  <span>{scoops[i.id] ?? 0}</span>
                  <button type="button" aria-label={t('bait.more', { name: nm(i) })} onClick={() => setScoops((s) => ({ ...s, [i.id]: Math.min(player.stock[i.id] ?? 0, (s[i.id] ?? 0) + 1) }))}>
                    +
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {preview && (
        <>
          <Axes axes={preview} />
          <p className="muted">{t('bait.best', { c: num(water, { max: 1 }), list: best.map((b) => `${nm(b.s)} (${Math.round(b.m * 100)}%)`).join(', ') })}</p>
        </>
      )}
      <button type="button" className="primary" disabled={total < 3} onClick={() => mix(scoops, CUSTOM_BOWL_VI)}>
        {t('bait.mix', { n: total })}
      </button>
    </div>
  )
}

function GearTab() {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const rod = rodOf(player.equipped.rod)
  const line = lineOf(player.equipped.line)
  const fl = floatOf(player.equipped.float)
  const hook = hookOf(player.equipped.hook)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const repair = (rodId: string) => {
    if (apply((p) => P.repairRod(p, rodId))) toast(t('shop.repaired', { rod: nm(rodOf(rodId)) }))
  }
  const groups = [
    { kind: 'rods' as const, title: t('gear.rods'), items: GEAR.rods, cur: rod.id },
    { kind: 'lines' as const, title: t('gear.lines'), items: GEAR.lines, cur: line.id },
    { kind: 'floats' as const, title: t('gear.floats'), items: GEAR.floats, cur: fl.id },
    { kind: 'hooks' as const, title: t('gear.hooks'), items: GEAR.hooks, cur: hook.id },
  ]
  return (
    <div className="stack">
      <p className="muted">
        {t('gear.strength1')} <strong>{num(Math.round(rod.strength * line.strength * 100))}%</strong> {t('gear.strength2')}
      </p>
      {line.strength > rod.strength && (
        <p className="muted" role="note" data-testid="rod-risk">
          {t('gear.risk')}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.kind}>
          <h3>{g.title}</h3>
          <ul className="choice-list ico-list">
            {g.items
              .filter((i) => player.owned[g.kind].includes(i.id))
              .map((i) => (
                <ItemRow
                  key={i.id}
                  art={<GearArt kind={g.kind} item={i} checked={g.cur === i.id} />}
                  title={nm(i)}
                  meta={
                    <>
                      <GearStats kind={g.kind} item={i} />
                      {g.kind === 'rods' && <RodDurability player={player} rodId={i.id} />}
                    </>
                  }
                  note={tc(i, 'note')}
                  pick={{ pressed: g.cur === i.id, onClick: () => apply((p) => P.equip(p, g.kind, i.id)) }}
                  action={g.kind === 'rods' ? <RepairButton player={player} rodId={i.id} onRepair={() => repair(i.id)} /> : undefined}
                />
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
