import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from 'react'
import { type Location, locationOf, type Seat, speciesOf, STALL } from '../content'
import * as N from '../game/neighbours'
import * as P from '../game/player'
import { kg, mapTime, SNACK_MS, useGame, worldClock } from '../game/store'
import { clockLabel, seatSummary } from '../game/labels'
import { metres, nm, t as tr, tc, useT, xu } from '../i18n'
import { seatOf, seatsOf } from '../sim/seat'
import { localHour } from '../sim/world'
import { mapArt, seatMapPoint, shoreClamp, stallMapPoint } from './scene3d/lakeMap'
import { highland } from './scene3d/terrain'
import { CoinBadge } from './CoinBadge'
import { notifyShort } from './ConfirmPurchase'
import { Sheet } from './Sheet'

/**
 * Sơ đồ hồ (Thêm → Sơ đồ hồ): chỗ ngồi, hàng xóm, quán nước và người chơi, vẽ từ đúng hình hồ của cảnh 3D
 * (scene3d/lakeMap.ts, scene3d/terrain.ts): mép nước, bậc câu, lối đi, cây, chỗ ngồi đều ở chỗ thật của chúng. Bấm một điểm trên bờ là đi dạo tới đó;
 * bấm chỗ ngồi để xem và đổi chỗ; bấm quán nước để ghé quán. Đi dạo, đổi chỗ cần nhấc cần lên trước.
 * Đóng sơ đồ mà chưa ngồi chỗ mới thì quay về chỗ cũ.
 */

type Pt = { x: number; y: number }
type Focus = { kind: 'seat'; id: string } | { kind: 'stall' } | { kind: 'walk' } | null

export { shoreClamp } from './scene3d/lakeMap'

/** Tên gọi ngắn trên ghim (Chú Tư → Tư, Cô Hạnh → Hạnh). */
const initials = (name: string) => name.split(' ').at(-1)!.slice(0, 5)

export function LakeMap() {
  const session = useGame((s) => s.session)
  const player = useGame((s) => s.player)
  const phase = useGame((s) => s.game.phase)
  const cfg = useGame((s) => s.cfg)
  const at = useGame((s) => mapTime(s.now))
  const t = useT()
  const chatLog = useGame((s) => s.chatLog)
  const base = locationOf(session?.locationId ?? cfg.location.id)
  const seats = seatsOf(base)
  const mySeat = seatOf(base, player.seats[base.id])
  const clock = worldClock(cfg)
  const places = useMemo(() => N.npcPlaces(base, at, mySeat.id, clock), [base, at, mySeat.id, clock.scale]) // eslint-disable-line react-hooks/exhaustive-deps
  const [walk, setWalk] = useState<Pt | null>(null)
  const [focus, setFocus] = useState<Focus>(null)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const out = P.lineOut(phase)
  const mapOf = (s: Seat) => seatMapPoint(base.theme, s.kind)
  const me: Pt = walk ?? mapOf(mySeat)
  const moveTo = (p: Pt, f: Focus) => {
    setConfirm(false)
    setFocus(f)
    if (out) return setNote(t('map.lineOutWalk'))
    setNote('')
    setWalk(p)
  }
  const onMap = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return
    const r = e.currentTarget.getBoundingClientRect()
    const p = shoreClamp(base.theme, { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 70 })
    moveTo(p, { kind: 'walk' })
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // bàn phím: mũi tên đi dạo từng bước quanh bờ
    const d = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]
    if (!d || e.target !== e.currentTarget) return
    e.preventDefault()
    moveTo(shoreClamp(base.theme, { x: me.x + d[0]!, y: me.y + d[1]! }), { kind: 'walk' })
  }
  const stallAt = base.stall ? stallMapPoint(base.theme) : null
  return (
    <Sheet title={t('map.title')} aside={nm(base)}>
      <p className="muted small map-help">{base.stall ? t('map.helpStall', { stall: nm(base.stall) }) : t('map.help')}</p>
      <div
        className={`lake-map lake-map--${base.theme}`}
        data-testid="lake-map"
        data-walking={walk ? 'yes' : 'no'}
        role="application"
        aria-label={t('map.aria', { loc: nm(base) })}
        tabIndex={0}
        onClick={onMap}
        onKeyDown={onKey}
      >
        <MapArt loc={base} />
        {stallAt &&
          places
          .filter((p) => p.where.kind === 'stall')
          .map((p, i) => (
            <span key={p.npc.id} className="map-npc" style={{ left: `${stallAt!.x - 7 - i * 4}%`, top: `${((stallAt!.y + 1) / 70) * 100}%`, background: p.npc.shirt }} aria-hidden="true" />
          ))}
        {seats.map((s) => {
          const who = N.seatTakenBy(places, s.id)
          const mine = s.id === mySeat.id
          const at = mapOf(s)
          return (
            <button
              key={s.id}
              type="button"
              className={`map-pin map-pin--seat${at.y > 54 ? ' map-pin--up' : ''}${mine ? ' is-mine' : ''}${who ? ' is-taken' : ''}${focus?.kind === 'seat' && focus.id === s.id ? ' is-focus' : ''}`}
              style={{ left: `${at.x}%`, top: `${(at.y / 70) * 100}%`, ...(who ? { ['--npc' as string]: who.npc.shirt } : {}) }}
              data-testid={`seat-${s.id}`}
              data-taken={who ? who.npc.id : mine ? 'me' : 'free'}
              aria-label={`${nm(s)}: ${mine ? t('map.youSit') : who ? t('map.whoSits', { who: nm(who.npc) }) : t('map.free')}`}
              onClick={() => moveTo({ x: at.x, y: at.y + 0.01 }, { kind: 'seat', id: s.id })}
            >
              {who ? initials(nm(who.npc)) : mine ? '' : <SeatIcon kind={s.kind} />}
              <span className="map-pin__label">{nm(s)}</span>
            </button>
          )
        })}
        {stallAt && (
          <button
            type="button"
            className={`map-pin map-pin--stall${stallAt.y > 54 ? ' map-pin--up' : ''}${focus?.kind === 'stall' ? ' is-focus' : ''}`}
            style={{ left: `${stallAt.x}%`, top: `${(stallAt.y / 70) * 100}%` }}
            data-testid="stall"
            aria-label={t('map.visitStall', { stall: nm(base.stall!) })}
            onClick={() => moveTo(stallAt, { kind: 'stall' })}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M3 10 L12 4 L21 10 Z" fill="#c2410c" />
              <rect x="5" y="10" width="14" height="9" fill="#efe3c0" />
              <rect x="10" y="13" width="4" height="6" fill="#7a5a2e" />
            </svg>
            <span className="map-pin__label">{nm(base.stall!)}</span>
          </button>
        )}
        <span className="map-me" style={{ left: `${me.x}%`, top: `${(me.y / 70) * 100}%` }} data-testid="map-me" aria-hidden="true">
          {t('board.you')}
        </span>
      </div>
      {note && (
        <p className="warn small" role="note" data-testid="map-note">
          {note}
        </p>
      )}
      {focus?.kind === 'seat' && (
        <SeatCard
          loc={base}
          seat={seats.find((s) => s.id === focus.id)!}
          mine={focus.id === mySeat.id}
          who={N.seatTakenBy(places, focus.id)}
          out={out}
          confirm={confirm}
          setConfirm={setConfirm}
          onSat={() => {
            setWalk(null)
            setFocus(null)
          }}
        />
      )}
      {focus?.kind === 'stall' && !out && <StallPanel loc={base} places={places} />}
      {(focus === null || focus.kind === 'walk') && (
        <section className="stack">
          <p data-testid="map-where">
            {walk ? `${t('map.walking')} ` : ''}
            {t('map.yourSeat')} <strong>{nm(mySeat)}</strong> <span className="muted small">({seatSummary(mySeat)})</span>
          </p>
          <SeatList seats={seats} places={places} mySeat={mySeat.id} onPick={(s) => moveTo({ x: mapOf(s).x, y: mapOf(s).y + 0.01 }, { kind: 'seat', id: s.id })} />
        </section>
      )}
      <Neighbours places={places} seats={seats} log={chatLog} />
      <TimeNote at={at} />
    </Sheet>
  )
}

function TimeNote({ at }: { at: number }) {
  const t = useT()
  return <p className="muted small">{t('map.time', { time: clockLabel(at) })}</p>
}

function SeatList({ seats, places, mySeat, onPick }: { seats: readonly Seat[]; places: readonly N.NpcPlace[]; mySeat: string; onPick: (s: Seat) => void }) {
  return (
    <ul className="choice-list seat-list">
      {seats.map((s) => {
        const who = N.seatTakenBy(places, s.id)
        return (
          <li key={s.id}>
            <button type="button" className="choice seat-row" onClick={() => onPick(s)} data-testid={`seat-row-${s.id}`}>
              <strong>{nm(s)}</strong>
              <span className="muted small">{s.id === mySeat ? tr('map.youSitCap') : who ? tr('map.whoUntil', { who: nm(who.npc), time: clockLabel(who.until) }) : tr('map.freeCap')}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function SeatCard({
  loc,
  seat,
  mine,
  who,
  out,
  confirm,
  setConfirm,
  onSat,
}: {
  loc: Location
  seat: Seat
  mine: boolean
  who?: N.NpcPlace
  out: boolean
  confirm: boolean
  setConfirm: (v: boolean) => void
  onSat: () => void
}) {
  const sounded = useGame((s) => s.player.depthCm[loc.id] !== undefined)
  const chum = useGame((s) => P.chumLevel(s.player, loc.id, Math.floor(s.now / 5000) * 5000))
  const t = useT()
  const lean = Object.entries(seat.tilt)
    .filter(([, k]) => k >= 1.15)
    .map(([id]) => nm(speciesOf(id)).toLowerCase())
  return (
    <section className="card-row seat-card" data-testid="seat-card">
      <div className="stack">
        <h3>{nm(seat)}</h3>
        <p className="small">{tc(seat, 'note')}</p>
        <p className="muted small">
          {seatSummary(seat)}
          {lean.length > 0 && ` · ${t('map.often', { list: lean.join(', ') })}`}
        </p>
        {mine ? (
          <p className="muted">{t('err.sameSeat')}</p>
        ) : who ? (
          <p>
            {t('map.takenUntil', { who: nm(who.npc), time: clockLabel(who.until) })} <AskButton npcId={who.npc.id} name={nm(who.npc)} />
          </p>
        ) : out ? (
          <p className="warn small">{t('err.lineOut')}</p>
        ) : confirm ? (
          <div className="stack">
            <p className="warn small" role="note" data-testid="seat-warn">
              {t('map.moveWarn', { chum: chum > 0.05 ? t('map.chumMade') : t('map.chumAny'), depth: sounded ? t('map.depthSounded') : t('map.depthFloat'), m: metres(seat.bottomDepthCm) })}
            </p>
            <div className="row">
              <button
                type="button"
                className="primary"
                data-testid="seat-confirm"
                onClick={() => {
                  if (useGame.getState().changeSeat(seat.id)) onSat()
                }}
              >
                {t('map.moveHere')}
              </button>
              <button type="button" className="ghost" onClick={() => setConfirm(false)}>
                {t('acc.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="primary" data-testid="seat-sit" onClick={() => setConfirm(true)}>
            {t('map.sitHere')}
          </button>
        )}
      </div>
    </section>
  )
}

function AskButton({ npcId, name, label }: { npcId: string; name: string; label?: string }) {
  const t = useT()
  return (
    <button type="button" className="ghost ghost--small" data-testid={`ask-${npcId}`} aria-label={t('map.askWho', { who: name || label || '' }).trim()} onClick={() => useGame.getState().askNpc(npcId)}>
      {name ? t('map.askWho', { who: name }) : t('map.ask')}
    </button>
  )
}

function Neighbours({ places, seats, log }: { places: readonly N.NpcPlace[]; seats: readonly Seat[]; log: readonly { id: number; who: string; text: string; at: number }[] }) {
  const t = useT()
  if (places.length === 0) return null
  const seatName = (p: N.NpcPlace) => {
    const s = seats.find((x) => x.id === (p.where as { seatId: string }).seatId)
    return s ? nm(s) : ''
  }
  const where = (p: N.NpcPlace) => (p.where.kind === 'seat' ? t('map.sitsAt', { seat: seatName(p) }) : p.where.kind === 'stall' ? t('map.atStall') : t('map.away'))
  return (
    <section>
      <h3>{t('map.neighbours')}</h3>
      <ul className="neighbour-list">
        {places.map((p) => (
          <li key={p.npc.id} data-testid={`npc-${p.npc.id}`} data-where={p.where.kind}>
            <span className="npc-dot" style={{ background: p.npc.shirt }} aria-hidden="true" />
            <span>
              <strong>{nm(p.npc)}</strong> <span className="muted small">{where(p)} · {tc(p.npc, 'note')}</span>
            </span>
            {p.where.kind !== 'away' && <AskButton npcId={p.npc.id} name="" label={nm(p.npc)} />}
          </li>
        ))}
      </ul>
      {log.length > 0 && (
        <>
          <h3>{t('map.recent')}</h3>
          <ul className="chat-log" data-testid="chat-log">
            {[...log].reverse().map((m) => (
              <li key={m.id}>
                <span className="muted small">{clockLabel(m.at)}</span> <strong>{m.who}:</strong> {m.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function StallPanel({ loc, places }: { loc: Location; places: readonly N.NpcPlace[] }) {
  const coins = useGame((s) => s.player.coins)
  const player = useGame((s) => s.player)
  const cfg = useGame((s) => s.cfg)
  const keepnet = useGame((s) => s.keepnet)
  const journal = useGame((s) => s.journal)
  const minute = useGame((s) => Math.floor(s.now / 60_000) * 60_000)
  const snack = P.snackNow(player, minute, SNACK_MS)
  const [tipSeed, setTipSeed] = useState(1)
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    void useGame.getState().refreshJournal()
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [])
  const board = useMemo(() => {
    const clock = worldClock(cfg)
    const day = new Date(minute)
    day.setHours(0, 0, 0, 0)
    const from = Math.max(day.getTime(), minute - 16 * 3_600_000 * (clock.scale ?? 1))
    const mine = new Map([...journal, ...keepnet].filter((c) => c.locationId === loc.id && c.caughtAt >= day.getTime()).map((c) => [c.id, c]))
    return N.todayBoard(N.npcCatchesBetween(loc, from, minute, clock), [...mine.values()])
  }, [cfg, minute, journal, keepnet, loc])
  const tip = useMemo(() => {
    const st = useGame.getState()
    if (!st.session) return tc(STALL, 'tips')[0]!
    const seat = seatOf(loc, st.player.seats[loc.id])
    return N.stallTip({ loc: st.cfg.location, seat, hour: localHour(minute), waterTempC: st.session.weather.waterTempC, player: st.player, chum: P.chumLevel(st.player, loc.id, minute) }, tipSeed * 7919 + minute)
  }, [loc, minute, tipSeed])
  const sitting = places.filter((p) => p.where.kind === 'stall')
  return (
    <section className="stall" data-testid="stall-panel" ref={ref}>
      <div className="stall__head">
        <h3>{loc.stall ? nm(loc.stall) : t('map.stall')}</h3>
        <CoinBadge coins={coins} testId="stall-coins" />
      </div>
      <p className="muted small">{tc(STALL, 'note')}</p>
      {snack && (
        <p className="looks-note" data-testid="snack-now">
          {t('map.snackNow', { item: nm(snack).toLowerCase() })}
        </p>
      )}
      <ul className="choice-list">
        {STALL.items.map((i) => (
          <li key={i.id} className="shop-item">
            <span className="snack-icon" style={{ background: i.colour }} aria-hidden="true" />
            <div className="shop-item__body">
              <strong>{nm(i)}</strong>
            </div>
            <button type="button" className="primary" data-testid={`buy-${i.id}`} onClick={() => (coins < i.priceXu ? notifyShort(i.priceXu - coins) : useGame.getState().buySnack(i.id))}>
              {xu(i.priceXu)}
            </button>
          </li>
        ))}
      </ul>
      {sitting.length > 0 && (
        <p>
          {t('map.drinking', { who: sitting.map((p) => nm(p.npc)).join(', ') })}{' '}
          {sitting.map((p) => (
            <AskButton key={p.npc.id} npcId={p.npc.id} name={nm(p.npc)} />
          ))}
        </p>
      )}
      <h3>{t('map.tipTitle')}</h3>
      <p data-testid="stall-tip">{tip}</p>
      <button type="button" className="ghost" onClick={() => setTipSeed((x) => x + 1)}>
        {t('map.anotherTip')}
      </button>
      <h3>{t('map.boardTitle')}</h3>
      <p className="muted small">{t('map.boardNote', { loc: nm(loc) })}</p>
      {board.length === 0 ? (
        <p className="muted">{t('map.boardEmpty')}</p>
      ) : (
        <ol className="board" data-testid="stall-board">
          {board.map((r, i) => (
            <li key={`${r.who}-${r.at}-${i}`} className={r.mine ? 'is-mine' : ''}>
              <span>{nm(speciesOf(r.speciesId))}</span>
              <strong>{kg(r.weightG)}&nbsp;kg</strong>
              <span className="muted small">
                {r.who} · {clockLabel(r.at)}
              </span>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className="ghost ghost--small stall__to-board" data-testid="stall-to-leaderboard" onClick={() => useGame.getState().openPanel('leaderboard', 'push')}>
        {t('map.realBoard')}
      </button>
    </section>
  )
}

function SeatIcon({ kind }: { kind: Seat['kind'] }) {
  const paths: Record<Seat['kind'], string> = {
    open: 'M5 14 H19 M7 14 V19 M17 14 V19 M8 14 V8 H16 V14',
    inlet: 'M3 9 H13 V15 H3 M13 12 C16 12 17 16 21 16',
    shade: 'M12 21 V12 M5 12 C5 5 19 5 19 12 Z',
    deep: 'M4 8 C8 6 16 6 20 8 M6 13 C9 11 15 11 18 13 M9 18 C11 17 13 17 15 18',
    reeds: 'M7 20 V8 M12 20 V5 M17 20 V9 M7 8 l-2 -3 M12 5 l2 -3 M17 9 l2 -2',
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={paths[kind]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const LAND_COLOUR: Record<string, string> = { grass: '#9bbd72', rock: '#8c9684', paved: '#c9c0a6' }
const STEP_COLOUR: Record<string, string> = { grass: '#b5cf8a', rock: '#a3ab98', paved: '#d8d0b6' }
const TREE_COLOUR = { pine: '#3f6b3a', bamboo: '#6e9a3e', palm: '#5d8a3a', round: '#4f7d43' } as const

/**
 * Hình hồ nhìn từ trên xuống (scene3d/lakeMap.ts): nền nước, các mảnh đất (bờ quanh hồ, bậc câu), mép nước, lối đi
 * quanh hồ (nét đứt), chỗ nước sâu, dòng nước chảy vào, sen, lau, đá, cây đúng chỗ của chúng trong cảnh 3D.
 */
function MapArt({ loc }: { loc: Location }) {
  const a = mapArt(loc.theme)
  const mountain = highland(loc.theme)
  return (
    <svg className="lake-map__art" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="map-water" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor={mountain ? '#2f6f86' : '#4f9aa0'} />
          <stop offset="1" stopColor={mountain ? '#1d4f66' : '#2f7380'} />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="100" height="70" fill={LAND_COLOUR.grass} />
      <path d={a.water} fill="url(#map-water)" />
      {a.deep && <ellipse cx={a.deep.x} cy={a.deep.y} rx={a.deep.rx} ry={a.deep.ry} transform={`rotate(${a.deep.rot} ${a.deep.x} ${a.deep.y})`} fill="#14455a" opacity="0.55" />}
      {a.lilies.map((l, i) => (
        <circle key={`l${i}`} cx={l.x} cy={l.y} r={l.r} fill="#5f9a55" />
      ))}
      {a.lands.map((l, i) => (
        <path key={`g${i}`} d={l.d} fill={l.step ? STEP_COLOUR[l.surface] : LAND_COLOUR[l.surface]} />
      ))}
      {a.shore.map((d, i) => (
        <path key={`s${i}`} d={d} fill="none" stroke="#dfeee8" strokeWidth="0.45" strokeLinejoin="round" opacity="0.8" />
      ))}
      {a.inflow && <path d={a.inflow} stroke="#4f9aa0" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      {a.lanes.map((d, i) => (
        <path key={`p${i}`} d={d} fill="none" stroke="#e3d3a4" strokeWidth="1.1" strokeDasharray="1.8 1.3" strokeLinejoin="round" />
      ))}
      {a.flow.map((f, i) => (
        <path key={`f${i}`} d={`M${f.x - 3} ${f.y} l6 0 l-2 -1.5 M${f.x + 3} ${f.y} l-2 1.5`} stroke="#dfeee8" strokeWidth="0.5" opacity="0.7" fill="none" />
      ))}
      <g stroke="#c9b25a" strokeWidth="0.35">
        {a.reeds.map((r, i) => (
          <path key={`r${i}`} d={`M${r.x} ${r.y + 0.9} l${((i % 3) - 1) * 0.3} -1.8`} />
        ))}
      </g>
      {a.rocks.map((r, i) => (
        <circle key={`k${i}`} cx={r.x} cy={r.y} r={r.r} fill="#6f7568" />
      ))}
      {a.trees.map((t, i) => (
        <circle key={`t${i}`} cx={t.x} cy={t.y} r={t.r} fill={TREE_COLOUR[t.kind]} opacity="0.92" />
      ))}
    </svg>
  )
}
