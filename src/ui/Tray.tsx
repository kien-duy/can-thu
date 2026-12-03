import { useEffect, useId, useRef, useState } from 'react'
import { AXES, BAIT, floatOf, GEAR, hookOf, ingredientOf, lineOf, locationOf, type Rod, rodOf, speciesOf } from '../content'
import { bowlLabel, CUSTOM_BOWL_VI } from '../game/labels'
import { rodNote, rodTitle } from '../game/lakeFit'
import * as P from '../game/player'
import { recipeFit, shouldConfirmMix, type TrayRecipe } from '../game/recipes'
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

/**
 * Khay chuẩn bị: cân phao, trộn mồi, đổi đồ. Một chỗ cho mọi việc trước khi quăng. Mở bằng
 * `openTrayWithRecipe(...)` (store) thì vào thẳng tab Mồi, bài đó được chọn sẵn.
 */
export function Tray() {
  const req = useGame((s) => s.trayRecipe)
  const [tab, setTab] = useState<Tab>(req ? 'bait' : 'rig')
  // bảng đang mở mà có yêu cầu chọn bài mới: sang tab Mồi (đổi state theo store ngay lúc vẽ, không đợi effect)
  const [seen, setSeen] = useState(req?.id)
  if (req && req.id !== seen) {
    setSeen(req.id)
    setTab('bait')
  }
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
      {tab === 'bait' && <BaitTab key={req?.id ?? 0} pick={req?.pick ?? null} />}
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
          <div className="muted small ico-cell rig-label">
            <span className="rig-label__text">{t('rig.signal')}</span>
            <InfoNote note={t('rig.signalNote')} label={t('rig.signalInfo')} testId="info-signal" />
          </div>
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
      <div className="ico-cell rig-head">
        <h3>{t('rig.rigs')}</h3>
        <InfoNote note={t('rig.marksNote')} label={t('rig.marksInfo')} testId="info-marks" />
      </div>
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

function BaitTab({ pick }: { pick: TrayRecipe | null }) {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const [scoops, setScoops] = useState<Record<string, number>>(() => (pick?.kind === 'custom' ? pick.scoops : {}))
  /** đang hỏi lại trước khi trộn (chậu đang dùng còn nhiều): bài nào ('custom' = tự trộn) */
  const [ask, setAsk] = useState<{ key: string; scoops: Record<string, number>; label: string } | null>(null)
  const picked = pick?.kind === 'recipe' ? pick.recipe.id : pick?.kind === 'custom' ? 'custom' : undefined
  // mở từ chỗ khác với một bài chọn sẵn: cuộn tới dòng bài đó (hoặc phần tự trộn) và đưa focus vào
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!picked) return
    const el = listRef.current?.querySelector<HTMLElement>(picked === 'custom' ? '[data-testid=mix-custom]' : `[data-testid=recipe-${picked}]`)
    el?.scrollIntoView({ block: 'center' })
    el?.focus({ preventScroll: true })
  }, [picked])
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
    setAsk(null)
    if (apply((p) => P.mixBowl(p, sc, label))) {
      toast(t('bait.mixed', { name: bowlLabel(label) }))
      setScoops({})
    }
  }
  // chậu đang dùng còn nhiều lần móc: hỏi lại trước khi bỏ chậu đó (bấm nhầm một bài là mất chậu)
  const mixOrAsk = (key: string, sc: Record<string, number>, label: string) => {
    if (shouldConfirmMix(player.bowl)) setAsk({ key, scoops: sc, label })
    else mix(sc, label)
  }
  const confirm = (key: string) =>
    ask?.key === key && player.bowl ? <MixConfirm name={bowlLabel(player.bowl.label)} uses={player.bowl.uses} onMix={() => mix(ask.scoops, ask.label)} onKeep={() => setAsk(null)} /> : null
  return (
    <div className="stack" ref={listRef}>
      <section className="card-row">
        <div>
          <div className="muted small">{t('bait.current')}</div>
          <strong data-testid="bowl">{player.bowl ? t('bait.bowl', { name: bowlLabel(player.bowl.label), n: player.bowl.uses }) : t('hud.noBait')}</strong>
        </div>
      </section>
      {player.bowl && <Axes axes={player.bowl.axes} />}
      <HookBaitPick />
      <h3>{t('bait.recipes')}</h3>
      <p className="muted small">{t('bait.recipesNote', { c: num(water, { max: 1 }) })}</p>
      <ul className="choice-list ico-list">
        {BAIT.recipes.map((r) => {
          const missing = Object.entries(r.scoops).filter(([id, n]) => (player.stock[id] ?? 0) < n)
          const fit = recipeFit(r, water)
          return (
            <ItemRow
              key={r.id}
              art={<BowlArt />}
              title={nm(r)}
              meta={
                <>
                  <span className="recipe-for" data-testid={`recipe-for-${r.id}`}>
                    {t('bait.for', { list: fit.map((f) => t('bait.forOne', { fish: nm(f.species), pct: Math.round(f.match * 100) })).join(', ') })}
                  </span>
                  <span className="recipe-scoops">
                    {Object.entries(r.scoops).map(([id, n]) => (
                      <span key={id} className="ico-chip ico-chip--glyph">
                        <IngredientGlyph id={id} />
                        {t('bait.scoop', { n, name: nm(ingredientOf(id)) })}
                      </span>
                    ))}
                  </span>
                </>
              }
              extra={
                <>
                  {missing.length > 0 && <span className="warn small ico-row__extra">{t('bait.missing', { list: missing.map(([id]) => nm(ingredientOf(id))).join(', ') })}</span>}
                  {confirm(r.id)}
                </>
              }
              pick={{ onClick: () => mixOrAsk(r.id, r.scoops, r.nameVi), testId: `recipe-${r.id}` }}
              testId={`recipe-row-${r.id}`}
              data={picked === r.id ? { 'data-picked': 'true' } : undefined}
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
      <button type="button" className="primary" data-testid="mix-custom" disabled={total < 3} onClick={() => mixOrAsk('custom', scoops, CUSTOM_BOWL_VI)}>
        {t('bait.mix', { n: total })}
      </button>
      {confirm('custom')}
    </div>
  )
}

/**
 * Mồi móc: chậu đang trộn hoặc một mồi sống còn trong hộp (giun, tôm...). Mồi sống hết hộp thì không chọn được;
 * chưa có hộp nào thì có lối sang Cửa hàng.
 */
function HookBaitPick() {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const id = useId()
  const live = P.liveOnHook(player)
  const cur = live ? live.id : P.HOOK_BOWL
  const opts = [
    { id: P.HOOK_BOWL, name: t('bait.hookBowl'), left: player.bowl?.uses ?? 0 },
    ...BAIT.liveBaits.map((l) => ({ id: l.id, name: nm(l), left: player.liveStock[l.id] ?? 0 })),
  ]
  const anyLive = BAIT.liveBaits.some((l) => (player.liveStock[l.id] ?? 0) > 0)
  const choose = (o: (typeof opts)[number]) => {
    if (o.id !== cur && apply((p) => P.chooseHookBait(p, o.id))) toast(t('bait.hookChosen', { name: o.name.toLowerCase() }))
  }
  return (
    <section className="hook-bait" data-testid="hook-bait" data-current={cur}>
      <h3 id={id}>{t('bait.hook')}</h3>
      <div className="hook-bait__opts" role="group" aria-labelledby={id}>
        {opts.map((o) => {
          const on = o.id === cur
          return (
            <button
              key={o.id}
              type="button"
              className={`hook-bait__opt${on ? ' is-active' : ''}`}
              aria-pressed={on}
              disabled={o.id !== P.HOOK_BOWL && o.left <= 0}
              data-testid={`hook-${o.id}`}
              onClick={() => choose(o)}
            >
              <span className="hook-bait__name">{o.name}</span>
              <span className="hook-bait__left">{t('bait.hookLeft', { n: o.left })}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small">
        {t('bait.hookNote')}
        {!anyLive && (
          <>
            {' '}
            <button type="button" className="link" data-testid="hook-buy" onClick={() => useGame.getState().openShop('bait')}>
              {t('bait.hookBuy')}
            </button>
          </>
        )}
      </p>
    </section>
  )
}

/** Hộp hỏi lại nhỏ ngay dưới chỗ vừa bấm: trộn chậu mới thì bỏ chậu đang dùng (còn `uses` lần móc). */
function MixConfirm({ name, uses, onMix, onKeep }: { name: string; uses: number; onMix: () => void; onKeep: () => void }) {
  const t = useT()
  const yes = useRef<HTMLButtonElement>(null)
  useEffect(() => yes.current?.focus(), [])
  return (
    <div className="mix-confirm" role="alertdialog" aria-labelledby="mix-confirm-q" data-testid="mix-confirm">
      <p id="mix-confirm-q" className="small">
        {t('bait.confirm', { name, n: uses })}
      </p>
      <div className="row">
        <button ref={yes} type="button" className="primary" data-testid="mix-confirm-yes" onClick={onMix}>
          {t('bait.confirmMix')}
        </button>
        <button type="button" className="ghost" data-testid="mix-confirm-keep" onClick={onKeep}>
          {t('bait.confirmKeep')}
        </button>
      </div>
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
  const locId = useGame((s) => s.session?.locationId)
  const t = useT()
  // cần đang lắp không hợp cỡ cá của hồ đang câu: chỉ nhắc, không chặn
  const fitNote = locId ? rodNote(rod, locationOf(locId)) : null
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
      {fitNote && (
        <p className="warn small" role="note" data-testid="rod-fit-note">
          {fitNote}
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
                  title={g.kind === 'rods' ? rodTitle(i as Rod) : nm(i)}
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
