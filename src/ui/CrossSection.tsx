import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  AMBIENT_SCALE,
  ambientPose,
  ambientShadows,
  anglerPose,
  biteShadow,
  bottomAt,
  castFlight,
  castFlightMs,
  castReachAt,
  CHUM_CAST,
  CHUM_LOOK,
  chumCarpet,
  chumCast,
  chumColumn,
  chumShown,
  chumThrow,
  facingOf,
  FISH_PATH,
  flee,
  floatRipples,
  glints,
  hookedShadow,
  isTwigRod,
  keepInWater,
  liftPose,
  moodFor,
  weatherLook,
  particleAt,
  particles,
  rainDrops,
  type RippleSource,
  ringsAt,
  sceneLayout,
  type SceneLayout,
  shadowSize,
  type ShadowPose,
  splash,
  surfaceY,
  twigRod,
  type TwigRod,
  xAtMetres,
} from '../game/crossSection'
import { CREATURES, locationOf, type Seat } from '../content'
import { fireflies2d, lilyPad2d, visitor2d, type Visitor2D } from '../game/crossSectionVisitors'
import { whereOf } from '../game/visitorWhere'
import { npcPlaces } from '../game/neighbours'
import { chumSpotsOf } from '../game/chum'
import { chumLevel, chumLevels, setupFor, snackNow } from '../game/player'
import { floatPose } from '../game/pose'
import { SNACK_MS, useGame, worldClock } from '../game/store'
import { lookOf } from '../game/cosmetics'
import { anglerFigure } from '../game/anglerFigure'
import { AnglerBody } from './AnglerBody'
import { CrossSectionScenery } from './CrossSectionScenery'
import { stallSideFor } from './sceneryPalette'
import { DiveSplash, Fireflies2D, LilyPad2D, VisitorShape } from './Visitor2D'
import { CaimanTake2D, Ducks2D, FishBox2D, HookedCaiman2D, Thieves2D } from './Thief2D'
import { caimanTakePose } from '../game/caimanTake'
import { River2D } from './River2D'
import { THIEVES } from '../content'
import { boxIn } from '../game/player'
import { anglerColours } from './anglerColours'
import { nm, useLang } from '../i18n'
import { floatSpotM, type GameState, type Result } from '../sim/game'
import { isSurging } from '../sim/fight'
import { seatOf } from '../sim/seat'
import { CHUM, type ChumMode, chumThrowM } from '../sim/chum'
import { baitOffsetCm } from '../sim/setup'
import { localHour } from '../sim/world'

/**
 * Mặt cắt 2D (Cài đặt → Cảnh → Mặt cắt 2D): nhìn ngang bờ, nước đục, chỉ thấy bóng cá. Vẽ bằng SVG, không WebGL.
 * Chỉ vẽ; mọi phép tính vị trí nằm trong `game/crossSection.ts` (có unit test).
 * Đồng hồ vẽ chạy bằng requestAnimationFrame nên tự dừng khi tab ẩn; sim vẫn chạy ở vòng lặp riêng như cũ.
 */

// lúc có kết quả gần nhất (để diễn cảnh cá sổng, nhấc cá lên); ghi ngoài React để render vẫn thuần
let resultSeen: { result?: Result; at: number } = { at: 0 }
// lúc giật dính (vào trận kéo), để bắn bọt chỗ phao
let strikeAt = 0
// lần xả mồi gần nhất: lúc ném (mốc của ổ mồi tăng lên), kiểu xả và chỗ xả (như store: chỗ phao lần quăng gần nhất)
let chumSeen: { locId?: string; at: number; mode: ChumMode; throwM?: number } = { at: 0, mode: 'bottom' }
useGame.subscribe((s, prev) => {
  if (s.game.result !== resultSeen.result) resultSeen = { result: s.game.result, at: Date.now() }
  if (s.game.phase === 'fighting' && (prev.game.phase === 'waiting' || prev.game.phase === 'sinking')) strikeAt = Date.now()
  const id = s.cfg.location.id
  const c = s.player.chum[id]
  if (c && c.at !== prev.player.chum[id]?.at && c.level > (prev.player.chum[id] ? chumLevel(prev.player, id, c.at) : 0)) {
    chumSeen = { locId: id, at: c.at, mode: c.mode ?? 'bottom', throwM: chumThrowM(s.cfg.location.castDistanceM, floatSpotM(s.game)) }
  }
})

/** Thảm mồi: mép trên theo đáy, kéo xuống dưới đáy `under` cho kín (phần dưới đáy bị lớp đất che). */
const carpetPath = (top: readonly { x: number; y: number }[], under: number) => {
  const a = top[0]!
  const b = top[top.length - 1]!
  return `M${top.map((p) => pt(p.x, p.y)).join(' L')} L${pt(b.x, b.y + under)} L${pt(a.x, a.y + under)} Z`
}

const reducedQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null)

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const q = reducedQuery()
      q?.addEventListener('change', cb)
      return () => q?.removeEventListener('change', cb)
    },
    () => reducedQuery()?.matches ?? false,
  )
}

/** Thời gian vẽ: mỗi khung hình (giảm chuyển động: ~12 hình/giây). rAF không chạy khi tab ẩn, nên cảnh tự dừng. */
function useFrameClock(calm: boolean): number {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    let raf = 0
    let last = 0
    const step = (now: number) => {
      if (!calm || now - last > 80) {
        last = now
        setT(Date.now())
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [calm])
  return t
}

function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 1280, h: 720, clear: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // thẻ trạng thái nằm trên người câu (góc trên trái) thì báo cho bố cục, để ô che không nằm sau thẻ
    const status = document.querySelector('.topbar .status')
    const measure = () => {
      const r = el.getBoundingClientRect()
      const s = status?.getBoundingClientRect()
      const clear = s && s.width > 0 && s.left - r.left < r.width * 0.3 ? Math.round(s.bottom - r.top) : 0
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height), clear })
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (status) ro.observe(status)
    return () => ro.disconnect()
  }, [])
  return { ref, ...size }
}

/** Chỗ người chơi đang ngồi (mặc định khi chưa vào ca). */
function useSeat(): Seat | null {
  return useGame((s) => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]) : null))
}

/** Hàng xóm đang ngồi câu: chấm nhỏ ở bờ xa, theo thứ tự chỗ ngồi. */
function useNeighbours() {
  const session = useGame((s) => s.session)
  const mySeat = useGame((s) => (s.session ? s.player.seats[s.session.locationId] : undefined))
  const cfg = useGame((s) => s.cfg)
  const t5 = useGame((s) => Math.floor(s.now / 5000) * 5000)
  return useMemo(() => {
    if (!session) return []
    const base = locationOf(session.locationId)
    const seats = base.seats ?? []
    return npcPlaces(base, t5, seatOf(base, mySeat).id, worldClock(cfg))
      .filter((p) => p.where.kind === 'seat')
      .map((p) => ({ npc: p.npc, slot: seats.findIndex((s) => s.id === (p.where as { seatId: string }).seatId) }))
  }, [session, mySeat, cfg, t5])
}

function Shadow({ p, k, t, calm, testId }: { p: ShadowPose; k: number; t: number; calm: boolean; testId?: string }) {
  const s = p.size * k
  const wag = calm ? 0 : Math.sin(t / (90 + 140 * (1 - p.beat))) * 4 * p.beat
  // đang quay đầu thì bóng hẹp lại qua 0 rồi nở ra phía kia (không để scale đúng 0: ma trận suy biến)
  const f = facingOf(p)
  const sx = (f < 0 ? -1 : 1) * Math.max(0.02, Math.abs(f)) * s
  return (
    <g data-testid={testId} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${sx.toFixed(3)} ${s.toFixed(3)}) rotate(${wag.toFixed(2)})`} opacity={p.alpha.toFixed(2)}>
      <path d={FISH_PATH} fill="#0b120e" filter="url(#cs-soft)" />
    </g>
  )
}

const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`

/** Cành tre (game/crossSection.ts twigRod): que xanh vàng có mắt, lá thon ở nửa ngọn; gãy thì khúc ngọn rủ xuống. */
function TwigShape({ tw, grip, snapped, k }: { tw: TwigRod; grip: { x: number; y: number }; snapped: boolean; k: number }) {
  const sw = 2.2 * k
  if (snapped)
    return (
      <g data-testid="rod-snapped">
        <path d={`M${pt(grip.x, grip.y)} L${pt(tw.joint.x, tw.joint.y)}`} stroke="#7a8a3a" strokeWidth={sw} strokeLinecap="round" />
        <path d={`M${pt(tw.joint.x, tw.joint.y)} L${pt(tw.brokenTip.x, tw.brokenTip.y)}`} stroke="#8a9a48" strokeWidth={sw * 0.75} strokeLinecap="round" />
        <path d={`M${pt(tw.joint.x, tw.joint.y)} l${pt(4 * k, -5 * k)} M${pt(tw.joint.x, tw.joint.y)} l${pt(6 * k, -1 * k)}`} stroke="#e8e2b0" strokeWidth={1.2 * k} />
      </g>
    )
  return (
    <g data-testid="rod-2d" data-kind="twig">
      <path d={`M${pt(grip.x, grip.y)} Q${pt(tw.ctrl.x, tw.ctrl.y)} ${pt(tw.tip.x, tw.tip.y)}`} stroke="#7a8a3a" strokeWidth={sw} strokeLinecap="round" fill="none" />
      <g stroke="#4f6428" strokeWidth={1.1 * k} strokeLinecap="round">
        {tw.nodes.map((n, i) => {
          const r = rad(n.deg)
          const dx = Math.cos(r) * 1.9 * k
          const dy = -Math.sin(r) * 1.9 * k
          return <line key={i} x1={n.x - dx} y1={n.y - dy} x2={n.x + dx} y2={n.y + dy} />
        })}
      </g>
      {tw.leaves.map((f, i) => (
        <path
          key={i}
          d={`M0 0 Q${pt(f.len * 0.45, -f.len * 0.24)} ${pt(f.len, 0)} Q${pt(f.len * 0.45, f.len * 0.18)} 0 0 Z`}
          transform={`translate(${pt(f.x, f.y)}) rotate(${(-f.deg).toFixed(1)})`}
          fill={i % 2 ? '#5f8a3a' : '#7fa04a'}
          data-testid="twig-leaf"
        />
      ))}
    </g>
  )
}

const rad = (deg: number) => (deg * Math.PI) / 180

export function CrossSection() {
  const phase = useGame((s) => s.game.phase)
  const bite = useGame((s) => s.game.bite)
  const fight = useGame((s) => s.game.fight)
  const cast = useGame((s) => s.game.cast)
  const reeling = useGame((s) => s.game.reeling)
  const result = useGame((s) => s.game.result)
  const seed = useGame((s) => s.cfg.seed)
  const loc = useGame((s) => s.cfg.location)
  const player = useGame((s) => s.player)
  const tryOn = useGame((s) => s.tryOn)
  const visitorState = useGame((s) => s.visitor)
  // kẻ trộm cá, thùng cá, vịt (game/crossSectionThieves.ts)
  const thieves = useGame((s) => s.thieves)
  const fishBox = boxIn(player)
  const ducks = THIEVES.ducks[loc.id] ?? 0
  const hour = useGame((s) => localHour(Math.floor(s.now / 600_000) * 600_000)) // đổi trời mỗi 10 phút, như cảnh 3D
  const weather = useGame((s) => weatherLook(s.session?.weather))
  // Sông Amazon: nước nâu đục phù sa (mưa lũ còn đục hơn)
  const mood = useMemo(() => moodFor(hour, weather, loc.theme === 'amazon'), [hour, weather, loc.theme])
  const calm = useReducedMotion()
  const t = useFrameClock(calm)
  const { ref, w, h, clear } = useBoxSize()
  const seat = useSeat()
  const depthRatio = seat ? seat.bottomDepthCm / locationOf(loc.id).bottomDepthCm : 1
  const l: SceneLayout = useMemo(() => sceneLayout(w, h, { depthRatio, topClear: clear }), [w, h, depthRatio, clear])
  const neighbours = useNeighbours()
  const snack = useGame((s) => snackNow(s.player, Math.floor(s.now / 10_000) * 10_000, SNACK_MS))
  const ambient = useMemo(() => ambientShadows(seed, calm ? 3 : 6), [seed, calm])
  const specks = useMemo(() => particles(seed, calm ? 24 : 48), [seed, calm])
  const setup = useMemo(() => setupFor(player, loc, 27), [loc, player])
  const offsetCm = useMemo(() => baitOffsetCm(loc, setup), [loc, setup])
  // đồ trang trí: chỉ đổi màu, không đổi gì trong sim
  const look = useMemo(() => lookOf(player, tryOn), [player, tryOn])
  // màu người câu: cùng nguồn với nhân vật 3D (áo, nón lá, ghế theo đồ trang trí)
  const colours = useMemo(() => anglerColours(look), [look])
  const { k, waterY } = l
  // quán nước ở bờ xa: cùng bên với quán trong cảnh 3D
  const stallSide = useMemo(() => stallSideFor(loc.theme, seat?.kind ?? 'open'), [loc.theme, seat?.kind])
  // biển tên quán ở bờ xa: tên quán của địa điểm (content/locations.json); useLang để vẽ lại khi đổi ngôn ngữ
  useLang()
  const stallInfo = locationOf(loc.id).stall
  const stallName = stallInfo ? nm(stallInfo) : undefined

  const sinceResult = result && resultSeen.result === result ? Math.max(0, t - resultSeen.at) : 1e9
  const resultAt = t - sinceResult
  const pose = anglerPose(phase, reeling, fight?.tension ?? 0, result, sinceResult)

  // ------------------------------------------------ người câu, cần
  const hip = { x: l.seatX, y: l.seatY }
  const lean = pose.lean + (pose.straining && !calm && (fight?.tension ?? 0) > 0.7 ? Math.sin(t / 45) * 1.2 : 0)
  // cành tre: kiểu riêng (ngắn, cong, không cán, có lá), cầm một tay; các cần khác một kiểu như cũ
  const twig = isTwigRod(cast?.rodId ?? setup.rodId)
  const fig = anglerFigure(hip, lean, pose.rodAngle, pose.straining, k, twig)
  const grip = fig.grip
  const R = 230 * k
  const a = rad(pose.rodAngle)
  const tipA = a - rad(pose.bend * 30)
  const tw = twig ? twigRod(grip, pose.rodAngle, pose.bend, k) : null
  const tip = tw ? tw.tip : { x: grip.x + Math.cos(tipA) * R, y: grip.y - Math.sin(tipA) * R }
  const ctrl = tw ? tw.ctrl : { x: grip.x + Math.cos(a) * R * 0.55, y: grip.y - Math.sin(a) * R * 0.55 }
  const joint = tw ? tw.joint : { x: grip.x + Math.cos(a) * R * 0.55, y: grip.y - Math.sin(a) * R * 0.55 }
  const brokenTip = tw ? tw.brokenTip : { x: joint.x + 22 * k, y: joint.y + R * 0.4 }
  // cán cần lòi ra sau tay nắm một đoạn (về phía bụng)
  const butt = { x: grip.x - Math.cos(a) * 9 * k, y: grip.y + Math.sin(a) * 9 * k }
  const lineFrom = pose.snapped ? brokenTip : tip

  // ------------------------------------------------ phao, mồi
  // chỗ phao rơi theo khoảng cách sim tính từ lực quăng: dMin ở castNearX, dMax + thưởng của cần quăng xa nhất ở castFarX
  const [dMin, dMax] = loc.castDistanceM
  const reach = useMemo(() => castReachAt(l, [dMin, dMax]), [l, dMin, dMax])
  const castX = cast ? xAtMetres(reach, cast.distanceM) : l.floatX
  // ổ mồi xả: mỗi kiểu ở chỗ ổ của nó (sim/chum.ts), nhạt dần theo mức ổ của sim. Lần xả vừa rồi diễn ở chỗ xả:
  // xả đáy ném tay ba viên, xả cột quăng cần; ổ chỉ đậm lên khi mồi tới nơi
  const chumSpot = player.chum[loc.id]
  const chumAt = chumSpot?.at ?? 0
  const spots = chumSpotsOf(chumSpot)
  const midM = (dMin + dMax) / 2
  const seen = chumSeen.locId === loc.id && chumSeen.at === chumAt ? chumSeen : undefined
  const throwMode: ChumMode = seen?.mode ?? chumSpot?.mode ?? 'bottom'
  const throwX = xAtMetres(reach, seen?.throwM ?? spots[throwMode] ?? midM)
  const bedX = xAtMetres(reach, spots.bottom ?? midM)
  const colX = xAtMetres(reach, spots.column ?? midM)
  const chum = chumLevel(player, loc.id, t)
  const levels = chumLevels(player, loc.id, t)
  const sinceChum = t - chumAt
  const shown = (mode: ChumMode, delay: number, ramp: number) =>
    mode === throwMode && seen ? chumShown(levels[mode], levels[mode] - CHUM[mode].perThrow, sinceChum, calm ? 0 : delay, ramp) : levels[mode]
  const bedLevel = shown('bottom', CHUM_LOOK.flightMs + CHUM_LOOK.sinkMs, CHUM_LOOK.crumbMs)
  const colLevel = shown('column', CHUM_CAST.flightMs, CHUM_CAST.sinkMs + CHUM_CAST.trailMs)
  const chumShow = throwMode === 'bottom' && seen ? chumThrow(seed, chumAt, t, grip, throwX, l, calm) : { air: [], balls: [], crumbs: [], ripples: [] }
  const colCast = throwMode === 'column' && seen ? chumCast(seed, chumAt, t, lineFrom, throwX, l, calm) : null
  const carpet = chumCarpet(bedLevel, bedX, l)
  const column = chumColumn(colLevel, colX, l, t, calm)
  const fp = floatPose({ phase, casts: 0, reeling, lastTick: 0, cast, bite } satisfies GameState, t)
  // phao bay từ ngọn cần ra chỗ rơi (giảm chuyển động: hiện luôn ở chỗ rơi), rồi mới bắt đầu chìm chì
  const flightMs = cast && !calm ? castFlightMs(cast) : 0
  const landAt = (cast?.at ?? 0) + flightMs
  const inFlight = phase === 'sinking' && !!cast && t < landAt
  const restBaitY = bottomAt(l, castX) - 5 * k - Math.min(40, Math.max(0, -offsetCm)) * 0.9 * k
  const sinkP = phase === 'sinking' && cast ? Math.min(1, Math.max(0, (t - landAt) / Math.max(1, cast.settledAt - landAt))) : 1
  const bait = { x: castX, y: waterY + (restBaitY - waterY) * (sinkP * sinkP * (3 - 2 * sinkP)) }
  // bóng cá luôn nằm gọn trong nước (không lấn vào vách bờ, đáy); bóng rỉa mồi được chạm sát đáy chỗ mồi nằm
  const inWater = <P extends ShadowPose>(p: P | null): P | null => (p ? { ...p, ...keepInWater(l, p, k, 10) } : null)

  // ------------------------------------------------ bóng cá cắn câu / cá dính câu
  let main: ShadowPose | null = null
  let mainState = 'none'
  let lifted: ReturnType<typeof liftPose> | null = null
  let baitDy = 0
  if ((phase === 'sinking' || phase === 'waiting') && bite) {
    const b = inWater(biteShadow(bite, t, bait, k, calm))
    if (b) {
      main = b
      mainState = b.state
      if (b.state === 'take') baitDy = b.y - bait.y
    }
  } else if ((phase === 'fighting' || phase === 'landable') && fight && cast && bite) {
    main = hookedShadow(fight, cast.distanceM, shadowSize(bite), t, l, reach, calm)
    if (phase === 'landable') main = keepInWater(l, { ...main, y: waterY + 9 * k, beat: 0.2 }, k)
    // mắc phải cá sấu: nó quẫy sát mặt nước (lưng nổi), không lặn sâu như cá
    if (fight.hookedCaiman) main = keepInWater(l, { ...main, y: waterY + 7 * k }, k)
    mainState = 'hooked'
  } else if (phase === 'result' && result && bite) {
    if (result.kind === 'landed' && fight && cast) {
      const from = hookedShadow(fight, cast.distanceM, shadowSize(bite), resultAt, l, reach, calm)
      lifted = liftPose({ x: from.x, y: waterY + 6 * k }, lineFrom, sinceResult, k)
      mainState = 'lifted'
    } else if ((result.kind === 'broke' || result.kind === 'rod_broke' || result.kind === 'escaped') && fight && cast) {
      main = inWater(flee(hookedShadow(fight, cast.distanceM, shadowSize(bite), resultAt, l, reach, calm), sinceResult, k))
      mainState = main ? 'fleeing' : 'none'
    } else if (result.kind === 'too_early' || result.kind === 'too_late' || result.kind === 'nothing' || result.kind === 'gone') {
      const at = biteShadow(bite, resultAt, bait, k, calm)
      if (at && result.kind === 'gone') {
        main = inWater(biteShadow(bite, t, bait, k, calm))
        mainState = main ? 'leave' : 'none'
      } else if (at) {
        main = inWater(flee(at, sinceResult, k))
        mainState = main ? 'fleeing' : 'none'
      }
    }
  }

  // ------------------------------------------------ cá sấu đớp mồi cá sống (Sông Amazon): mõm ở lưỡi câu, tới từ sâu phía xa
  const take = bite ? caimanTakePose(bite.strip, t, calm) : undefined
  const takeX = take ? Math.min(w - 40 * k, bait.x + take.away * 90 * k) : 0
  // không chui qua đáy, không nổi lên khỏi mặt nước
  const takeAt = take ? { x: takeX, y: Math.max(waterY + 14 * k, Math.min(bottomAt(l, takeX) - 12 * k, bait.y - 8 * k + take.depth * 45 * k)) } : null

  // ------------------------------------------------ dây
  let lineState: 'rig' | 'cast' | 'taut' | 'slack' | 'lifted' | 'chum' = 'rig'
  let linePath = ''
  const rigHang = { x: lineFrom.x + 4 * k, y: lineFrom.y + 46 * k }
  // phao nhấp nhô theo sóng, cộng thêm độ lệch nấc từ sim (floatOffset)
  const sy = (x: number) => surfaceY(l, x, t, mood.chop, calm)
  const floatWaterY = sy(castX)
  const landTop = { x: castX, y: floatWaterY - 9 * k + fp.sink * 4 * k }
  const floatTop = inFlight && cast ? castFlight(lineFrom, landTop, (t - cast.at) / Math.max(1, flightMs), k) : landTop
  // trục xoay của phao (chân phao): lúc bay theo phao, lúc nằm thì ở mặt nước
  const floatPivotY = inFlight ? floatTop.y + 9 * k : floatWaterY
  if ((phase === 'sinking' || phase === 'waiting') && fp.visible) {
    lineState = 'cast'
    const mx = (lineFrom.x + floatTop.x) / 2
    const my = Math.max(lineFrom.y, floatTop.y) + (inFlight ? 6 : 26) * k
    linePath = `M${pt(lineFrom.x, lineFrom.y)} Q${pt(mx, my)} ${pt(floatTop.x, floatTop.y)}`
  } else if ((phase === 'fighting' || phase === 'landable') && main) {
    lineState = 'taut'
    const sag = (1 - Math.min(1, fight?.tension ?? 0)) * 60 * k
    linePath = `M${pt(lineFrom.x, lineFrom.y)} Q${pt((lineFrom.x + main.x) / 2, (lineFrom.y + main.y) / 2 + sag)} ${pt(main.x, main.y)}`
  } else if (lifted) {
    lineState = 'lifted'
    linePath = `M${pt(lineFrom.x, lineFrom.y)} L${pt(lifted.x, lifted.y)}`
  } else if (pose.slack) {
    lineState = 'slack'
    linePath = `M${pt(lineFrom.x, lineFrom.y)} Q${pt(lineFrom.x + 50 * k, waterY + 14 * k)} ${pt(lineFrom.x + 150 * k, waterY + 1 * k)} L${pt(lineFrom.x + 260 * k, waterY + 4 * k)}`
  } else if (colCast?.float) {
    // xả cột: dây theo phao bay ra, nằm trên mặt nước, rồi bay về
    lineState = 'chum'
    const f = colCast.float
    linePath = `M${pt(lineFrom.x, lineFrom.y)} Q${pt((lineFrom.x + f.x) / 2, Math.max(lineFrom.y, f.y) + (colCast.stage === 'sink' ? 26 : 6) * k)} ${pt(f.x, f.y)}`
  } else {
    linePath = `M${pt(lineFrom.x, lineFrom.y)} L${pt(rigHang.x, rigHang.y)}`
  }

  const nibbling = mainState === 'nibble' || mainState === 'take'
  const surfacePts = Array.from({ length: 49 }, (_, i) => {
    const x = l.bankX + ((l.w - l.bankX) * i) / 48
    return pt(x, sy(x))
  })
  const surfacePath = `M${surfacePts.join(' L')}`
  // nước thật phủ tới đường sóng: phần trời dưới đường sóng được tô bằng màu nước
  const waterTopPath = `M${pt(l.bankX, waterY + 8 * k)} L${surfacePts.join(' L')} L${pt(w, waterY + 8 * k)} Z`

  // gợn: quanh phao, lúc quăng, lúc giật dính, lúc nhấc cá, hạt mưa
  const sources: RippleSource[] = []
  if ((phase === 'sinking' || phase === 'waiting') && fp.visible) sources.push(...floatRipples(bite, cast?.at, castX, t, flightMs || 150))
  if (strikeAt && t - strikeAt < 2_500) sources.push({ x: castX, at: strikeAt, strength: 3 })
  // cá sấu phập mồi: mặt nước chỗ phao vỡ ra
  if (take && bite?.strip && take.stage !== 'approach') sources.push({ x: castX, at: bite.strip.start, strength: 3.2 })
  if (lifted) sources.push({ x: lifted.x, at: resultAt + 150, strength: 2.6 })
  if (main && mainState === 'hooked' && main.y - waterY < 30 * k) sources.push({ x: main.x, at: Math.floor(t / 700) * 700, strength: 1.2 })
  sources.push(...chumShow.ripples)
  if (colCast) sources.push(...colCast.ripples)
  const rainW = w - l.bankX
  if (mood.rain > 0) for (const d of rainDrops(seed, calm ? Math.ceil(mood.rain / 3) : mood.rain, t)) sources.push({ ...d, x: l.bankX + d.x * rainW })
  const rings = ringsAt(sources, t, k)
  const spray = main && mainState === 'hooked' && fight ? splash(main, isSurging(fight), t, l, seed, calm) : []
  const sparkle = calm ? [] : glints(seed, 18, t)
  const rays = calm || mood.light < 0.2 ? [] : [0.18, 0.37, 0.55, 0.74, 0.9]
  const groundPath = (() => {
    const top = waterY - 34 * k
    const pts = [`M0 ${top.toFixed(1)}`, `L${pt(l.bankX - 46 * k, top)}`, `Q${pt(l.bankX - 18 * k, top + 6 * k)} ${pt(l.bankX, waterY)}`]
    for (let i = 1; i <= 40; i++) {
      const x = l.bankX + ((l.w - l.bankX) * i) / 40
      pts.push(`L${pt(x, bottomAt(l, x))}`)
    }
    pts.push(`L${l.w} ${l.h}`, `L0 ${l.h}`, 'Z')
    return pts.join(' ')
  })()
  // vùng nước (dưới mặt, trên đáy, ngoài mép bờ): lưới an toàn, bóng cá có lệch chút cũng không hiện trong đất
  const waterClipPath = (() => {
    const pts = [`M${pt(l.bankX, waterY - 12 * k)}`, `L${pt(l.bankX, waterY)}`]
    for (let i = 1; i <= 40; i++) {
      const x = l.bankX + ((l.w - l.bankX) * i) / 40
      pts.push(`L${pt(x, bottomAt(l, x))}`)
    }
    pts.push(`L${pt(l.w, waterY - 12 * k)}`, 'Z')
    return pts.join(' ')
  })()
  const tSpeck = calm ? 0 : t

  // ------------------------------------------------ sinh vật ghé qua (chỉ để ngắm; đếm, ghi sổ ở store.tickWildlife)
  const creature = visitorState ? CREATURES.find((c) => c.id === visitorState.creatureId) : undefined
  const visitP = visitorState ? Math.min(1, Math.max(0, (t - visitorState.at) / Math.max(1, visitorState.untilMs))) : 0
  const floating = (phase === 'sinking' || phase === 'waiting') && fp.visible && !inFlight
  const vis: Visitor2D | null = creature
    ? visitor2d(creature.visual, l, visitP, t, { tip: lineFrom, floatX: castX, floatTopY: floatTop.y, floating, surfaceAt: sy }, calm)
    : null
  const visitorAttrs = creature && vis ? { 'data-testid': 'visitor-2d', 'data-creature': creature.id, 'data-stage': vis.stage, 'data-where': whereOf(creature.visual) } : {}
  const farVisitor = creature && vis && (creature.visual === 'buffalo' || creature.visual === 'deer' || creature.visual === 'monkey')
  const nearVisitor = creature && vis && !farVisitor && creature.visual !== 'firefly'
  const pad = creature?.visual === 'frog' ? lilyPad2d(l) : null

  return (
    <div
      ref={ref}
      className="scene cross-section"
      data-testid="cross-section"
      data-shadow={mainState}
      data-line={lineState}
      data-line-colour={look.lineId}
      data-calm={calm ? 'yes' : 'no'}
      data-seat-kind={seat?.kind ?? 'open'}
      data-neighbours={neighbours.length}
    >
      {/* trời, phông xa, bờ xa, hàng xóm: vẽ theo cảnh 3D của từng địa điểm, ở SVG riêng bên dưới (CrossSectionScenery.tsx) */}
      <CrossSectionScenery theme={loc.theme} frame={l} hour={hour} weather={weather} calm={calm} stallSide={stallSide} stallName={stallName} neighbours={neighbours} />
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" style={{ position: 'relative' }}>
        <defs>
          <linearGradient id="cs-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={mood.waterTop} />
            <stop offset="1" stopColor={mood.waterBottom} />
          </linearGradient>
          {/* nước đục: càng sâu càng dày, ra xa phao cũng mù dần */}
          <linearGradient id="cs-murk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a5a3a" stopOpacity="0.05" />
            <stop offset="0.4" stopColor="#3c4a30" stopOpacity="0.55" />
            <stop offset="1" stopColor="#232b1c" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="cs-murk-far" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#323d28" stopOpacity="0" />
            <stop offset="0.55" stopColor="#323d28" stopOpacity="0" />
            <stop offset="1" stopColor="#2a3322" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="cs-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={mood.groundTop} />
            <stop offset="1" stopColor={mood.groundBottom} />
          </linearGradient>
          {/* vệt nắng xuyên xuống nước, tắt dần vào chỗ đục */}
          <linearGradient id="cs-ray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f4f1c8" stopOpacity={0.22 * mood.light} />
            <stop offset="1" stopColor="#f4f1c8" stopOpacity="0" />
          </linearGradient>
          {/* quanh lưỡi câu nước bớt đục một chút: thấy mồi và con cá đang rỉa, không thấy cả hồ */}
          <radialGradient id="cs-clear-g" gradientUnits="userSpaceOnUse" cx={bait.x} cy={bait.y - 10 * k} r={120 * k}>
            <stop offset="0" stopColor="#6a6a6a" />
            <stop offset="0.6" stopColor="#c8c8c8" />
            <stop offset="1" stopColor="#ffffff" />
          </radialGradient>
          <mask id="cs-clear" maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
            <rect x="0" y="0" width={w} height={h} fill="url(#cs-clear-g)" />
          </mask>
          <clipPath id="cs-water-clip" clipPathUnits="userSpaceOnUse">
            <path d={waterClipPath} />
          </clipPath>
          <linearGradient id="cs-chum-col" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b39a68" stopOpacity="0.35" />
            <stop offset="1" stopColor="#8a7448" stopOpacity="1" />
          </linearGradient>
          <filter id="cs-chum" x="-30%" y="-80%" width="160%" height="260%">
            <feGaussianBlur stdDeviation={6 * k} />
          </filter>
          <filter id="cs-soft" x="-40%" y="-80%" width="180%" height="260%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
        </defs>

        {/* thú ghé bờ xa: vẽ trước lớp nước, nên trâu đầm mình chỉ lộ phần trên mặt nước */}
        {farVisitor && creature.visual !== 'firefly' && (
          <g {...visitorAttrs}>
            <VisitorShape visual={creature.visual} v={vis} />
          </g>
        )}

        {/* nước, đáy */}
        <rect x="0" y={waterY} width={w} height={h - waterY} fill="url(#cs-water)" />
        <path d={waterTopPath} fill={mood.waterTop} />
        <path d={groundPath} fill="url(#cs-ground)" data-testid="ground-2d" />
        <g data-testid="light-rays">
          {rays.map((f, i) => {
            const x = l.bankX + (w - l.bankX) * f + Math.sin(t / 2300 + i * 1.7) * 14 * k
            const top = sy(x)
            const len = (h - waterY) * 0.55
            return <path key={i} d={`M${pt(x - 9 * k, top)} L${pt(x + 9 * k, top)} L${pt(x + 9 * k + len * 0.32, top + len)} L${pt(x - 18 * k + len * 0.32, top + len)} Z`} fill="url(#cs-ray)" opacity={(0.6 + 0.4 * Math.sin(t / 1300 + i * 2.1)).toFixed(2)} />
          })}
        </g>

        {/* bóng cá: dưới lớp nước đục, nên càng sâu càng mờ */}
        <g clipPath="url(#cs-water-clip)" data-testid="water-fish">
          <g data-testid="ambient-shadows">
            {ambient.map((s, i) => (
              <Shadow key={i} p={ambientPose(s, t, l, calm, carpet ? { x: bedX, level: bedLevel } : undefined, column ? { x: colX, level: colLevel } : undefined)} k={k * AMBIENT_SCALE} t={t} calm={calm} />
            ))}
          </g>
          {/* mắc phải cá sấu: thấy con cá sấu ở đầu dây thay cho bóng cá */}
          {main && mainState === 'hooked' && fight?.hookedCaiman ? <HookedCaiman2D x={main.x} y={main.y} l={l} t={t} calm={calm} /> : main && <Shadow p={main} k={k} t={t} calm={calm} testId="bite-shadow" />}
          {take && takeAt && <CaimanTake2D x={takeAt.x} y={takeAt.y} pose={take} l={l} calm={calm} />}
        </g>

        <g mask="url(#cs-clear)">
          <rect x="0" y={waterY} width={w} height={h - waterY} fill="url(#cs-murk)" />
          <rect x="0" y={waterY} width={w} height={h - waterY} fill="url(#cs-murk-far)" />
        </g>
        <g fill="#c9c6a2" opacity="0.28">
          {specks.map((p, i) => {
            const q = particleAt(p, tSpeck)
            return <circle key={i} cx={(q.x * w).toFixed(1)} cy={(waterY + 8 * k + q.y * (h - waterY - 8 * k)).toFixed(1)} r={(p.r * k).toFixed(2)} />
          })}
        </g>

        {/* ổ mồi xả: đám đục sát đáy, vụn mồi trôi xuống, nắm mồi đang chìm (trên lớp đục, gọn trong vùng nước) */}
        <g clipPath="url(#cs-water-clip)">
          {carpet && (
            <path
              data-testid="chum-cloud"
              data-level={bedLevel.toFixed(2)}
              data-total={chum.toFixed(2)}
              data-x={bedX.toFixed(1)}
              d={carpetPath(carpet.top, 12 * k)}
              fill="#b0915a"
              opacity={carpet.alpha.toFixed(2)}
              filter="url(#cs-soft)"
            />
          )}
          {column && (
            <g data-testid="chum-column" data-level={colLevel.toFixed(2)} data-x={colX.toFixed(1)} fill="#b39a68">
              <rect x={column.x - column.w / 2} y={column.top} width={column.w} height={column.bottom - column.top} rx={column.w / 2} fill="url(#cs-chum-col)" opacity={column.alpha.toFixed(2)} filter="url(#cs-chum)" />
              {column.puffs.map((d, i) => (
                <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} opacity={d.alpha.toFixed(2)} filter="url(#cs-soft)" />
              ))}
            </g>
          )}
          {colCast && (colCast.trail.length > 0 || colCast.wad) && (
            <g data-testid="chum-falling" data-stage={colCast.stage} fill="#c8a868">
              {colCast.trail.map((d, i) => (
                <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} opacity={d.alpha.toFixed(2)} filter="url(#cs-soft)" />
              ))}
              {colCast.wad && colCast.float && (
                <>
                  <line x1={colCast.float.x} y1={colCast.float.y + 18 * k} x2={colCast.wad.x} y2={colCast.wad.y} stroke="#e6dfc8" strokeWidth={0.8} />
                  <circle cx={colCast.wad.x.toFixed(1)} cy={colCast.wad.y.toFixed(1)} r={colCast.wad.r.toFixed(2)} />
                </>
              )}
            </g>
          )}
          {(chumShow.balls.length > 0 || chumShow.crumbs.length > 0) && (
            <g data-testid="chum-sinking" fill="#c8a868">
              {chumShow.balls.map((d, i) => (
                <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} opacity={d.alpha.toFixed(2)} />
              ))}
              {chumShow.crumbs.map((d, i) => (
                <circle key={`c${i}`} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} opacity={d.alpha.toFixed(2)} />
              ))}
            </g>
          )}
        </g>

        {/* dây dưới phao, chì, lưỡi, mồi: vẽ trên lớp đục cho người chơi luôn thấy */}
        {(phase === 'sinking' || phase === 'waiting') && fp.visible && !inFlight && (
          <g data-testid="rig" opacity="0.92">
            <line x1={castX} y1={waterY + 16 * k + fp.sink * 4 * k} x2={bait.x} y2={bait.y - 24 * k + baitDy} stroke="#e6dfc8" strokeWidth={0.9} />
            <rect x={bait.x - 3 * k} y={bait.y - 28 * k + baitDy} width={6 * k} height={7 * k} rx={1.5 * k} fill="#9aa0a6" />
            <path d={`M${pt(bait.x, bait.y - 21 * k + baitDy)} L${pt(bait.x - 9 * k, bait.y + baitDy)} M${pt(bait.x, bait.y - 21 * k + baitDy)} L${pt(bait.x + 8 * k, bait.y - 6 * k + baitDy)}`} stroke="#e6dfc8" strokeWidth={0.7} fill="none" />
            <circle cx={bait.x - 9 * k} cy={bait.y + baitDy} r={3.6 * k} fill="#e8b86b" />
            <circle cx={bait.x + 8 * k} cy={bait.y - 6 * k + baitDy} r={3.6 * k} fill="#e8b86b" />
          </g>
        )}

        {/* mặt nước: đường sóng, lấp lánh, gợn, bọt */}
        <path d={surfacePath} stroke="#dfe8d8" strokeOpacity={0.4 + 0.3 * mood.light} strokeWidth={1.5} fill="none" data-testid="surface" />
        <g stroke="#fffbe6" strokeWidth={1.4 * k} strokeLinecap="round">
          {sparkle.map((g, i) => {
            const x = l.bankX + (w - l.bankX) * g.x
            const y = sy(x) - 0.6 * k
            return g.alpha > 0.05 ? <line key={i} x1={x - (g.len * k) / 2} x2={x + (g.len * k) / 2} y1={y} y2={y} opacity={(g.alpha * mood.light * 0.9).toFixed(2)} /> : null
          })}
        </g>
        <g data-testid="ripples" data-count={rings.length} fill="none" stroke="#eef3e6">
          {rings.map((r, i) => (
            <ellipse key={i} cx={r.x.toFixed(1)} cy={sy(r.x).toFixed(1)} rx={r.rx.toFixed(1)} ry={r.ry.toFixed(1)} strokeOpacity={r.alpha.toFixed(2)} strokeWidth={1.2} />
          ))}
        </g>
        {spray.length > 0 && (
          <g data-testid="splash" fill="#eef5ec" opacity="0.85">
            {spray.map((d, i) => (
              <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} />
            ))}
          </g>
        )}

        {colCast?.float && (
          <g data-testid="chum-cast-float" data-stage={colCast.stage}>
            {Array.from({ length: 6 }, (_, i) => (
              <rect key={i} x={colCast.float!.x - 1.6 * k} y={colCast.float!.y + i * 4 * k} width={3.2 * k} height={3.6 * k} fill={look.floatColours[i % 2]} />
            ))}
          </g>
        )}
        {chumShow.air.length > 0 && (
          <g data-testid="chum-air" fill="#c8a868">
            {chumShow.air.map((d, i) => (
              <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} />
            ))}
          </g>
        )}

        {/* phao */}
        {(phase === 'sinking' || phase === 'waiting') && fp.visible && (
          <g
            data-testid="float-2d"
            data-alert={nibbling ? 'on' : 'off'}
            data-float-skin={look.floatId}
            data-flying={inFlight ? 'yes' : 'no'}
            data-cast-m={cast ? cast.distanceM.toFixed(2) : undefined}
            data-x={castX.toFixed(1)}
            transform={`rotate(${((fp.tilt * 180) / Math.PI).toFixed(1)} ${floatTop.x.toFixed(1)} ${floatPivotY.toFixed(1)})`}
          >
            {Array.from({ length: 6 }, (_, i) => (
              <rect key={i} x={floatTop.x - 1.6 * k} y={floatTop.y + i * 4 * k} width={3.2 * k} height={3.6 * k} fill={look.floatColours[i % 2]} />
            ))}
            <ellipse cx={floatTop.x} cy={floatTop.y + 30 * k} rx={3.4 * k} ry={8 * k} fill="#e8dcc3" opacity="0.75" />
          </g>
        )}

        {/* cá được nhấc lên: vẫn chỉ là bóng, kết quả mới nói cá gì */}
        {lifted && (
          <g data-testid="lifted-fish" transform={`translate(${pt(lifted.x, lifted.y)}) rotate(${(-90 + lifted.sway * 12).toFixed(1)}) scale(${(k * (bite ? shadowSize(bite) : 1)).toFixed(3)})`}>
            <path d={FISH_PATH} fill="#141c17" />
          </g>
        )}

        {/* nét riêng của chỗ ngồi: lau sậy mọc ven nước, cống nước chảy vào, cọc tre ở chỗ sâu */}
        {seat?.kind === 'reeds' && (
          <g data-testid="seat-reeds" stroke="#9a8a3a" strokeLinecap="round">
            {Array.from({ length: 11 }, (_, i) => {
              const x = l.bankX + (4 + i * 8) * k
              const top = waterY - (28 + ((i * 17) % 23)) * k
              const sway = calm ? 0 : Math.sin(t / 900 + i) * 2 * k
              return (
                <g key={i}>
                  <path d={`M${pt(x, bottomAt(l, x))} Q${pt(x + sway / 2, waterY)} ${pt(x + sway, top)}`} strokeWidth={1.6 * k} fill="none" />
                  <ellipse cx={x + sway} cy={top} rx={1.6 * k} ry={5 * k} fill="#7a5a2e" stroke="none" />
                </g>
              )
            })}
          </g>
        )}
        {seat?.kind === 'inlet' && (
          <g data-testid="seat-inlet">
            <rect x={l.bankX - 44 * k} y={waterY - 30 * k} width={30 * k} height={18 * k} rx={2 * k} fill="#8f949a" />
            <circle cx={l.bankX - 16 * k} cy={waterY - 21 * k} r={7 * k} fill="#3a3f44" />
            <path d={`M${pt(l.bankX - 12 * k, waterY - 20 * k)} Q${pt(l.bankX + 6 * k, waterY - 18 * k)} ${pt(l.bankX + 14 * k, waterY)}`} stroke="#d6ece8" strokeWidth={4 * k} fill="none" opacity={0.75} strokeDasharray={calm ? undefined : `${6 * k} ${4 * k}`} strokeDashoffset={calm ? 0 : -((t / 40) % (10 * k))} />
            <ellipse cx={l.bankX + 16 * k} cy={waterY + 1 * k} rx={14 * k} ry={2.5 * k} fill="#eef5ec" opacity={0.6} />
          </g>
        )}
        {seat?.kind === 'deep' && (
          <g data-testid="seat-deep" fill="#7a6a3a">
            {[0.2, 0.26].map((f, i) => {
              const x = l.bankX + (w - l.bankX) * f
              return <rect key={i} x={x} y={waterY - (22 - i * 8) * k} width={3 * k} height={(40 - i * 8) * k} rx={1 * k} />
            })}
          </g>
        )}

        {/* bờ, ghế, người câu */}
        <g
          data-testid="angler"
          data-straining={pose.straining ? 'yes' : 'no'}
          data-rod={pose.snapped ? 'snapped' : 'ok'}
          data-rod-kind={twig ? 'twig' : 'rod'}
          data-lean={Math.round(pose.lean)}
          data-outfit={look.outfitId}
          data-seat={look.seat?.id ?? 'none'}
          data-shade={look.shade?.id ?? 'none'}
        >
          {/* chỗ có bóng cây: gốc cây sau lưng, tán vươn ra mặt nước */}
          {seat?.kind === 'shade' && (
            <g data-testid="seat-tree">
              <path d={`M${pt(hip.x - 52 * k, waterY - 34 * k)} Q${pt(hip.x - 50 * k, waterY - 120 * k)} ${pt(hip.x - 18 * k, waterY - 170 * k)}`} stroke="#5b4630" strokeWidth={10 * k} fill="none" strokeLinecap="round" />
              <circle cx={hip.x - 22 * k} cy={waterY - 176 * k} r={40 * k} fill="#3f6b3a" />
              <circle cx={hip.x + 26 * k} cy={waterY - 168 * k} r={34 * k} fill="#4f7d43" />
              <circle cx={hip.x + 64 * k} cy={waterY - 152 * k} r={24 * k} fill="#5a8a4a" />
            </g>
          )}
          {/* ô che (đồ trang trí): cắm sau ghế, vẽ trước để nằm sau người câu */}
          {look.shade && (
            <g data-testid="shade">
              <line x1={hip.x - 30 * k} y1={waterY - 34 * k} x2={hip.x - 12 * k} y2={hip.y - 96 * k} stroke="#4a4038" strokeWidth={2.2 * k} strokeLinecap="round" />
              <path
                d={`M${pt(hip.x - 66 * k, hip.y - 78 * k)} Q${pt(hip.x - 12 * k, hip.y - 128 * k)} ${pt(hip.x + 42 * k, hip.y - 78 * k)} Z`}
                fill={look.shade.colour}
              />
              <path
                d={`M${pt(hip.x - 12 * k, hip.y - 103 * k)} L${pt(hip.x - 40 * k, hip.y - 78 * k)} M${pt(hip.x - 12 * k, hip.y - 103 * k)} L${pt(hip.x + 16 * k, hip.y - 78 * k)}`}
                stroke={look.shade.stripe}
                strokeWidth={3 * k}
                opacity={0.8}
              />
            </g>
          )}
          <path d={`M0 ${(waterY - 34 * k).toFixed(1)} L${pt(l.bankX - 46 * k, waterY - 34 * k)}`} stroke="#5f7d3e" strokeWidth={5 * k} />
          {/* món mua ở quán nước: để dưới đất cạnh ghế (chỉ để ngắm) */}
          {snack && (
            <g data-testid="snack-2d" data-snack={snack.id} transform={`translate(${pt(hip.x - 30 * k, waterY - 34 * k)}) scale(${k.toFixed(3)})`}>
              {snack.icon === 'glass' && <path d="M-4 -12 L4 -12 L3 0 L-3 0 Z" fill={snack.colour} stroke="#f4f1e6" strokeWidth={0.8} />}
              {snack.icon === 'cup' && (
                <g>
                  <path d="M-4 -10 L4 -10 L3.4 0 L-3.4 0 Z" fill="#f4f1e6" />
                  <rect x={-3.6} y={-9} width={7.2} height={4} fill={snack.colour} />
                </g>
              )}
              {snack.icon === 'corn' && <ellipse cx={0} cy={-4} rx={7} ry={3} fill={snack.colour} stroke="#7a9a3a" strokeWidth={1.2} />}
              {snack.icon === 'bread' && <rect x={-8} y={-6} width={16} height={6} rx={3} fill={snack.colour} />}
            </g>
          )}
          <AnglerBody
            f={fig}
            k={k}
            c={colours}
            cushion={look.seat}
            rod={
              tw ? (
                <TwigShape tw={tw} grip={grip} snapped={pose.snapped} k={k} />
              ) : pose.snapped ? (
                <g data-testid="rod-snapped">
                  <line x1={butt.x} y1={butt.y} x2={joint.x} y2={joint.y} stroke="#7a5a2e" strokeWidth={3.2 * k} strokeLinecap="round" />
                  <line x1={joint.x} y1={joint.y} x2={brokenTip.x} y2={brokenTip.y} stroke="#8a6a3a" strokeWidth={2 * k} strokeLinecap="round" />
                  <path d={`M${pt(joint.x, joint.y)} l${pt(5 * k, -6 * k)} M${pt(joint.x, joint.y)} l${pt(7 * k, -1 * k)} M${pt(joint.x, joint.y)} l${pt(2 * k, -8 * k)}`} stroke="#f3e2b5" strokeWidth={1.4 * k} />
                </g>
              ) : (
                <path d={`M${pt(butt.x, butt.y)} L${pt(grip.x, grip.y)} Q${pt(ctrl.x, ctrl.y)} ${pt(tip.x, tip.y)}`} stroke="#7a5a2e" strokeWidth={2.6 * k} strokeLinecap="round" strokeLinejoin="round" fill="none" data-testid="rod-2d" />
              )
            }
          />
        </g>

        {/* thùng cá sau lưng người câu và kẻ trộm cá đang tới, đang tha cá */}
        <FishBox2D l={l} locked={fishBox.resists.length > 0} lidded={fishBox.openSec > 0} />
        {thieves.length > 0 && <Thieves2D runs={thieves} l={l} t={t} calm={calm} />}
        {/* Sông Amazon: gỗ trôi, cá sấu bơi qua lại */}
        {loc.theme === 'amazon' && <River2D l={l} t={t} flood={weather === 'flood'} calm={calm} surfaceAt={sy} />}
        {/* vịt bơi trên mặt hồ (ban ngày) */}
        {hour >= 5 && hour < 19 && <Ducks2D n={Math.min(3, ducks)} l={l} t={t} floatX={castX} surfaceAt={sy} calm={calm} />}

        {/* sinh vật ghé gần: bướm quanh ngọn cần, chuồn chuồn, bói cá quanh phao, cò lội nước nông, ếch trên lá sen, vịt */}
        {pad && <LilyPad2D x={pad.x} y={sy(pad.x) + 1 * k} rx={pad.rx} k={k} alpha={Math.min(1, visitP / 0.06, (1 - visitP) / 0.06)} />}
        {nearVisitor && creature.visual !== 'firefly' && (
          <g {...visitorAttrs}>
            <VisitorShape visual={creature.visual} v={vis} />
            {vis.splash > 0 && <DiveSplash x={vis.x} y={sy(vis.x)} k={k} u={vis.splash} />}
          </g>
        )}

        {mood.dim > 0 && <rect x="0" y="0" width={w} height={h} fill="#0b1620" opacity={mood.dim} />}

        {/* đom đóm: vẽ trên lớp tối của đêm cho sáng rõ */}
        {creature?.visual === 'firefly' && (
          <g {...visitorAttrs}>
            <Fireflies2D dots={fireflies2d(l, visitP, t, calm ? 8 : 16, calm)} k={k} />
          </g>
        )}

        {/* dây câu */}
        <path d={linePath} stroke={look.line2d} strokeWidth={Math.max(1, 1.1 * k)} fill="none" strokeLinecap="round" opacity={lineState === 'slack' ? 0.75 : 0.95} />
        {lineState === 'rig' && phase !== 'result' && (
          <g>
            <rect x={rigHang.x - 1.5 * k} y={rigHang.y - 22 * k} width={3 * k} height={14 * k} fill="#c2410c" />
            <circle cx={rigHang.x} cy={rigHang.y + 2 * k} r={3.4 * k} fill="#e8b86b" />
          </g>
        )}
      </svg>
    </div>
  )
}
