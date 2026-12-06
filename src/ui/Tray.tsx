import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { AXES, BAIT, floatOf, GEAR, hookOf, ingredientOf, lineOf, locationOf, type Recipe, type Rod, rodOf, type Species, speciesOf } from '../content'
import { bowlLabel, CUSTOM_BOWL_VI, templateBowlVi, weatherLabel } from '../game/labels'
import { rodNote, rodTitle } from '../game/lakeFit'
import * as P from '../game/player'
import { lakeTemplates, mixTargets, recipeFit, type Shortfall, shortfallOf, shortfallXu, shouldConfirmMix, TEMPLATE_CAP, templateMix, type TrayRecipe } from '../game/recipes'
import { useGame } from '../game/store'
import { nm, num, tc, useT, xu } from '../i18n'
import { seatOf, seatWaterTempC } from '../sim/seat'
import { baitMatch, baitOffsetCm, mixAxes, signalScale, UNSOUNDED_SHORT_CM } from '../sim/setup'
import { localHour, skyAt, weatherFor } from '../sim/world'
import { GearArt, GearStats, RepairButton, RigArt, RigStats, RodDurability } from './gearView'
import { BowlArt, IngredientArt, IngredientGlyph } from './icons'
import { CoinBadge } from './CoinBadge'
import { ConfirmPurchase, notifyShort, requestPurchase, usePurchaseAsk } from './ConfirmPurchase'
import { Chip, InfoNote, ItemRow } from './ItemRow'
import { Sheet, Tabs } from './Sheet'

type Tab = 'rig' | 'bait' | 'gear'

/**
 * Khay chuẩn bị: cân phao, trộn mồi, đổi đồ. Một chỗ cho mọi việc trước khi quăng. Mở bằng
 * `openTrayWithRecipe(...)` (store) thì vào thẳng tab Mồi, bài đó được chọn sẵn.
 */
export function Tray() {
  const req = useGame((s) => s.trayRecipe)
  // thẻ đang chọn nằm trong store (đường dẫn #tray/bait chọn sẵn; quay về từ Cửa hàng mở chồng vẫn đúng thẻ)
  // (openTrayWithRecipe chọn sẵn tab Mồi, kể cả khi bảng đang mở)
  const tab = useGame((s) => s.trayTab ?? (req ? 'bait' : 'rig'))
  const setTab = (v: Tab) => useGame.setState({ trayTab: v })
  const coins = useGame((s) => s.player.coins)
  // sửa cần đắt thì hỏi lại (ui/ConfirmPurchase.tsx); đóng bảng thì bỏ lần hỏi dở
  const asking = usePurchaseAsk((s) => s.ask !== null)
  useEffect(() => () => usePurchaseAsk.setState({ ask: null }), [])
  const t = useT()
  return (
    <>
    <Sheet title={t('app.prep')} aside={<CoinBadge coins={coins} testId="tray-coins" />} inert={asking}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'rig', label: t('tray.tabRig') },
          { id: 'bait', label: t('tray.tabBait') },
          { id: 'gear', label: t('tray.tabGear') },
        ]}
      >
        {tab === 'rig' && <RigTab />}
        {tab === 'bait' && <BaitTab key={req?.id ?? 0} pick={req?.pick ?? null} />}
        {tab === 'gear' && <GearTab />}
      </Tabs>
    </Sheet>
    <ConfirmPurchase />
    </>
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
      <div className="row" data-testid="depth-row">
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

/** Hồ, chỗ ngồi, giờ, thời tiết và nước ở chỗ ngồi lúc này, như lúc quăng: khẩu vị cá và bài mẫu đổi theo. */
function useWaterNow() {
  const session = useGame((s) => s.session)
  const cfgLoc = useGame((s) => s.cfg.location)
  const seats = useGame((s) => s.player.seats)
  const now = useGame((s) => s.now)
  const loc = session ? locationOf(session.locationId) : cfgLoc
  const seat = seatOf(loc, seats[loc.id])
  const hour = localHour(now)
  const weather = session?.weather ?? weatherFor(now, loc)
  const water = seatWaterTempC(seat, weather.waterTempC, hour, weather.kind)
  return { loc, seat, hour, weather, water }
}

/** Danh sách nguyên liệu thiếu cho bài: "2 Bột tôm, 1 Ngô ủ chua". */
const shortList = (t: ReturnType<typeof useT>, short: readonly Shortfall[]) => short.map((s) => t('bait.scoop', { n: s.short, name: nm(ingredientOf(s.id)) })).join(', ')

/** Các nguyên liệu của một bài, mỗi thứ một chip có hình. */
function ScoopChips({ scoops }: { scoops: Record<string, number> }) {
  const t = useT()
  return (
    <span className="recipe-scoops">
      {Object.entries(scoops).map(([id, n]) => (
        <span key={id} className="ico-chip ico-chip--glyph">
          <IngredientGlyph id={id} />
          {t('bait.scoop', { n, name: nm(ingredientOf(id)) })}
        </span>
      ))}
    </span>
  )
}

/** Trộn chậu mới: `buy` = mua bù phần thiếu trước (player.topUpAndMix). */
type MixReq = { key: string; scoops: Record<string, number>; label: string; buy?: boolean }

function BaitTab({ pick }: { pick: TrayRecipe | null }) {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const [scoops, setScoops] = useState<Record<string, number>>(() => (pick?.kind === 'custom' ? pick.scoops : {}))
  /** đang hỏi lại trước khi trộn (chậu đang dùng còn nhiều): bài nào ('custom' = tự trộn) */
  const [ask, setAsk] = useState<MixReq | null>(null)
  /** loài chọn trong ô "Tự động trộn"; null = loài chính của hồ lúc này */
  const [target, setTarget] = useState<string | null>(null)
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
  const { loc, seat, hour, weather, water } = useWaterNow()
  const c = num(water, { max: 1 })
  const sky = weatherLabel(skyAt(weather.kind, hour)).toLowerCase()
  const best = preview
    ? loc.species
        .map((x) => ({ s: speciesOf(x.id), m: baitMatch(speciesOf(x.id), preview, water) }))
        .sort((a, b) => b.m - a.m)
        .slice(0, 3)
    : []
  const mix = (r: MixReq) => {
    setAsk(null)
    const cost = r.buy ? shortfallXu(shortfallOf(player.stock, r.scoops)) : 0
    if (apply((p) => (r.buy ? P.topUpAndMix(p, r.scoops, r.label) : P.mixBowl(p, r.scoops, r.label)))) {
      toast(cost > 0 ? t('bait.toppedUp', { xu: xu(cost), name: bowlLabel(r.label) }) : t('bait.mixed', { name: bowlLabel(r.label) }))
      if (r.key === 'custom') setScoops({})
    }
  }
  // chậu đang dùng còn nhiều lần móc: hỏi lại trước khi bỏ chậu đó (bấm nhầm một bài là mất chậu)
  const mixOrAsk = (r: MixReq) => {
    // nút mua bù không mờ khi thiếu xu: bấm thì nói thiếu bao nhiêu, kiếm ở đâu (issue #10)
    const need = r.buy ? shortfallXu(shortfallOf(player.stock, r.scoops)) - player.coins : 0
    if (need > 0) return notifyShort(need)
    if (shouldConfirmMix(player.bowl)) setAsk(r)
    else mix(r)
  }
  const confirm = (key: string) =>
    ask?.key === key && player.bowl ? <MixConfirm name={bowlLabel(player.bowl.label)} uses={player.bowl.uses} onMix={() => mix(ask)} onKeep={() => setAsk(null)} /> : null

  // "Tự động trộn": bài mẫu cho loài chính của hồ lúc này, hoặc loài chọn trong ô
  const targets = mixTargets(loc, seat, hour)
  const aim = targets.find((s) => s.id === target) ?? targets[0]
  const auto = aim ? templateMix(aim, water) : null
  const autoShort = auto ? shortfallOf(player.stock, auto.scoops) : []
  const autoXu = shortfallXu(autoShort)
  const autoReq = (buy: boolean): MixReq | null => (auto && aim ? { key: 'auto', scoops: auto.scoops, label: templateBowlVi(aim), buy } : null)
  const templates = lakeTemplates(loc, seat, hour, water)
  const quest = pick?.kind === 'recipe' ? pick.recipe : null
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
      <section className="auto-mix" data-testid="auto-mix-box" data-species={aim?.id}>
        <h3>{t('bait.auto')}</h3>
        {auto && aim ? (
          <>
            <div className="auto-mix__row">
              <label className="auto-mix__pick">
                <span className="muted small">{t('bait.autoFor')}</span>
                <select data-testid="auto-mix-species" value={aim.id} onChange={(e) => setTarget(e.target.value)}>
                  {targets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {nm(s)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="primary" data-testid="auto-mix" disabled={autoShort.length > 0} onClick={() => mixOrAsk(autoReq(false)!)}>
                {t('bait.auto')}
              </button>
            </div>
            <span className="recipe-for small" data-testid="auto-mix-for">
              {t('bait.templateFor', { list: t('bait.forOne', { fish: nm(aim), pct: Math.round(auto.match * 100) }), c, sky })}
            </span>
            <ScoopChips scoops={auto.scoops} />
            {autoShort.length > 0 && (
              <div className="auto-mix__short">
                <span className="warn small" data-testid="auto-mix-short">
                  {t('bait.missing', { list: shortList(t, autoShort) })}
                </span>
                <button type="button" className="primary" data-testid="auto-mix-buy" onClick={() => mixOrAsk(autoReq(true)!)}>
                  {t('bait.autoBuy', { xu: xu(autoXu) })}
                </button>
              </div>
            )}
            {confirm('auto')}
            <p className="muted small">{t('bait.autoNote', { pct: Math.round(TEMPLATE_CAP * 100) })}</p>
          </>
        ) : (
          <p className="muted small">{t('bait.autoNone')}</p>
        )}
      </section>
      {quest && (
        <>
          <h3>{t('bait.questRecipe')}</h3>
          <p className="muted small">{t('bait.questNote', { c })}</p>
          <ul className="choice-list ico-list">
            <QuestRecipeRow recipe={quest} water={water} onMix={() => mixOrAsk({ key: quest.id, scoops: quest.scoops, label: quest.nameVi })} confirm={confirm(quest.id)} />
          </ul>
        </>
      )}
      <h3>{t('bait.recipes')}</h3>
      <p className="muted small">{t('bait.recipesNote', { loc: nm(loc) })}</p>
      <ul className="choice-list ico-list" data-testid="templates">
        {templates.map((row) => {
          if (row.kind === 'live') return <LiveRow key="live" species={row.species} />
          const lead = row.fits[0]!.species
          const key = `tpl-${lead.id}`
          const short = shortfallOf(player.stock, row.template.scoops)
          const cost = shortfallXu(short)
          const req = (buy: boolean): MixReq => ({ key, scoops: row.template.scoops, label: templateBowlVi(lead), buy })
          return (
            <ItemRow
              key={key}
              art={<BowlArt />}
              title={row.fits.map((f) => nm(f.species)).join(', ')}
              meta={
                <>
                  <span className="recipe-for" data-testid={`template-for-${lead.id}`}>
                    {t('bait.templateFor', { list: row.fits.map((f) => t('bait.forOne', { fish: nm(f.species), pct: Math.round(f.match * 100) })).join(', '), c, sky })}
                  </span>
                  <ScoopChips scoops={row.template.scoops} />
                </>
              }
              extra={
                <>
                  {short.length > 0 && (
                    <div className="auto-mix__short">
                      <span className="warn small">{t('bait.missing', { list: shortList(t, short) })}</span>
                      <button type="button" className="ghost ghost--small" data-testid={`template-buy-${lead.id}`} onClick={() => mixOrAsk(req(true))}>
                        {t('bait.autoBuy', { xu: xu(cost) })}
                      </button>
                    </div>
                  )}
                  {confirm(key)}
                </>
              }
              // thiếu nguyên liệu: dòng không bấm trộn được (bấm cả dòng mà tiêu xu thì bất ngờ), chỉ nút mua bù ghi rõ giá
              pick={short.length > 0 ? undefined : { onClick: () => mixOrAsk(req(false)), testId: `template-${lead.id}` }}
              testId={`template-row-${lead.id}`}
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
          <p className="muted">{t('bait.best', { c, list: best.map((b) => `${nm(b.s)} (${Math.round(b.m * 100)}%)`).join(', ') })}</p>
        </>
      )}
      <button type="button" className="primary" data-testid="mix-custom" disabled={total < 3} onClick={() => mixOrAsk({ key: 'custom', scoops, label: CUSTOM_BOWL_VI })}>
        {t('bait.mix', { n: total })}
      </button>
      {confirm('custom')}
    </div>
  )
}

/**
 * Bài cố định của nhiệm vụ "Trộn bài …" (content/bait.json), hiện khi mở Chuẩn bị từ nút "Trộn bài này" ở Nhiệm vụ:
 * danh sách bài mẫu theo hồ không có bài này, mà nhiệm vụ chỉ tính đúng bài này.
 */
function QuestRecipeRow({ recipe, water, onMix, confirm }: { recipe: Recipe; water: number; onMix: () => void; confirm: ReactNode }) {
  const player = useGame((s) => s.player)
  const t = useT()
  const missing = Object.entries(recipe.scoops).filter(([id, n]) => (player.stock[id] ?? 0) < n)
  const fit = recipeFit(recipe, water)
  return (
    <ItemRow
      art={<BowlArt />}
      title={nm(recipe)}
      meta={
        <>
          <span className="recipe-for" data-testid={`recipe-for-${recipe.id}`}>
            {t('bait.for', { list: fit.map((f) => t('bait.forOne', { fish: nm(f.species), pct: Math.round(f.match * 100) })).join(', ') })}
          </span>
          <ScoopChips scoops={recipe.scoops} />
        </>
      }
      extra={
        <>
          {missing.length > 0 && <span className="warn small ico-row__extra">{t('bait.missing', { list: missing.map(([id]) => nm(ingredientOf(id))).join(', ') })}</span>}
          {confirm}
        </>
      }
      pick={{ onClick: onMix, testId: `recipe-${recipe.id}` }}
      testId={`recipe-row-${recipe.id}`}
      data={{ 'data-picked': 'true' }}
    />
  )
}

/** Dòng cá săn mồi trong bài mẫu: không có bài trộn, chỉ ăn mồi sống; nút chọn mồi sống (hết hộp thì sang Cửa hàng). */
function LiveRow({ species }: { species: readonly Species[] }) {
  const player = useGame((s) => s.player)
  const apply = useGame((s) => s.apply)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const locId = useGame((s) => s.session?.locationId ?? s.cfg.location.id)
  const keepnet = useGame((s) => s.keepnet)
  const onHook = P.liveOnHook(player, locId, keepnet)
  // mồi sống còn hộp (dùng được ở hồ này): hộp nhiều lần móc nhất
  const have = [...BAIT.liveBaits].filter((l) => (player.liveStock[l.id] ?? 0) > 0 && P.liveAllowedAt(l, locId)).sort((a, b) => (player.liveStock[b.id] ?? 0) - (player.liveStock[a.id] ?? 0))[0]
  const choose = () => {
    if (!have) return useGame.getState().openShop('bait')
    if (apply((p) => P.chooseHookBait(p, have.id, locId))) toast(t('bait.hookChosen', { name: nm(have).toLowerCase() }))
  }
  return (
    <ItemRow
      art={<BowlArt />}
      title={t('bait.live')}
      meta={
        <span className="recipe-for" data-testid="template-live">
          {species.map((s) => nm(s)).join(', ')}. {t('bait.liveNote')}
        </span>
      }
      action={
        onHook ? undefined : (
          <button type="button" className="ghost ghost--small" data-testid="template-live-pick" onClick={choose}>
            {have ? t('bait.livePick') : t('bait.liveBuy')}
          </button>
        )
      }
      testId="template-row-live"
    />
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
  const locId = useGame((s) => s.session?.locationId ?? s.cfg.location.id)
  const keepnet = useGame((s) => s.keepnet)
  const live = P.liveOnHook(player, locId, keepnet)
  const netFish = P.netBaitOnHook(player, locId, keepnet)
  const cur = netFish ? P.netHookId(netFish.speciesId) : live ? live.id : P.HOOK_BOWL
  // mồi chỉ dùng ở vài hồ (cá mồi sống: Sông Amazon) thì chỉ hiện ở đó
  const here = BAIT.liveBaits.filter((l) => P.liveAllowedAt(l, locId))
  // cá trong rọng làm mồi được (Sông Amazon, con tới 2 kg): mỗi loài một lựa chọn, số con bằng số đang có trong rọng
  const fromNet = P.netBaits(keepnet, locId)
  const opts = [
    { id: P.HOOK_BOWL, name: t('bait.hookBowl'), left: player.bowl?.uses ?? 0 },
    ...here.map((l) => ({ id: l.id, name: nm(l), left: player.liveStock[l.id] ?? 0 })),
    ...fromNet.map((b) => ({ id: P.netHookId(b.speciesId), name: nm(speciesOf(b.speciesId)), left: b.fish.length })),
  ]
  const anyLive = here.some((l) => (player.liveStock[l.id] ?? 0) > 0) || fromNet.length > 0
  const choose = (o: (typeof opts)[number]) => {
    if (o.id !== cur && apply((p) => P.chooseHookBait(p, o.id, locId, keepnet))) toast(t('bait.hookChosen', { name: o.name.toLowerCase() }))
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
  const locId = useGame((s) => s.session?.locationId)
  const t = useT()
  // cần đang lắp không hợp cỡ cá của hồ đang câu: chỉ nhắc, không chặn
  const fitNote = locId ? rodNote(rod, locationOf(locId)) : null
  const repair = (rodId: string) => requestPurchase({ kind: 'repair', id: rodId }, nm(rodOf(rodId)), t('shop.repaired', { rod: nm(rodOf(rodId)) }), <GearArt kind="rods" item={rodOf(rodId)} />)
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
