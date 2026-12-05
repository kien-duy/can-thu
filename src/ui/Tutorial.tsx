import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ingredientOf, LOCATIONS } from '../content'
import { hasHookBait, soundBottom } from '../game/player'
import { readDevice } from '../game/prefs'
import { useGame } from '../game/store'
import { useTips } from '../game/tips'
import { autoMixTip, COUNTED, likelySpecies, mainSpecies, type Snapshot, type StepId, rememberOff, sendTutorial, shouldAutoStart, stepNo, useTutorial } from '../game/tutorial'
import { bowlLabel } from '../game/labels'
import { type Key, nm, num, t as tr, tc, ticketLength, useT, xu } from '../i18n'
import { waitStatus } from '../sim/game'
import { seatOf, seatWaterTempC } from '../sim/seat'
import { localHour, weatherFor } from '../sim/world'
import '../styles/tutorial.css'

/**
 * Hướng dẫn từng bước (máy trạng thái ở src/game/tutorial.ts): vòng sáng quanh đúng nút cần bấm (tìm theo
 * data-testid) và một thẻ ngắn nói làm gì, vì sao. Thẻ không chặn game: chỉ các nút trên thẻ nhận chuột/chạm, phần
 * còn lại để xuyên qua (rê kéo cá, bấm nút chính vẫn được dù thẻ nằm đè). Trình đọc màn hình nghe mỗi bước qua một
 * vùng aria-live (đặt trong bảng hay màn chọn chỗ đang mở nếu có, vì chúng là hộp thoại aria-modal). Esc khi không có bảng nào mở:
 * tắt hướng dẫn.
 */

const TOUCH = readDevice().coarse

/** Một chỗ để chỉ: nút đầu tiên đang hiện trong danh sách testid; `how` = lời dặn thêm khi phải chỉ nút dự phòng. */
interface Target {
  ids: string[]
  how?: string
}

interface View {
  title: string
  lines: string[]
  targets: Target[]
  /** nút trên thẻ */
  actions: ('next' | 'sound' | 'finish' | 'help')[]
  /** bước lúc dây dưới nước: tránh che khung phao và nút chính */
  line?: boolean
  /** chỗ nên để hở nếu được (bộ chọn CSS): cả vùng chứa chỗ được chỉ, chữ người chơi cần đọc cùng lúc */
  avoid?: string[]
}

const goTray = (): Target => ({ ids: ['open-tray'], how: tr('tut.goTray') })
const tab = (id: 'rig' | 'bait' | 'gear', name: Extract<Key, `tray.tab${string}`>): Target => ({ ids: [`tab-${id}`], how: tr('tut.goTab', { tab: tr(name) }) })

function useCtx() {
  const tut = useTutorial((s) => s.t)
  const session = useGame((s) => s.session)
  const loc = useGame((s) => s.cfg.location)
  const player = useGame((s) => s.player)
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const minute = useGame((s) => Math.floor(s.now / 60_000))
  const phase = useGame((s) => s.game.phase)
  // nước ở chỗ đang ngồi lúc này (giống khay Chuẩn bị); chưa vào ca thì nước hôm nay ở hồ đầu tiên
  const t = minute * 60_000
  const hour = localHour(t)
  const here = session ? loc : LOCATIONS[0]!
  const seat = seatOf(here, player.seats[here.id])
  const water = session ? seatWaterTempC(seat, session.weather.waterTempC, hour, session.weather.kind) : weatherFor(t, LOCATIONS[0]!).waterTempC
  return { tut, session, loc: here, seat, hour, player, fightStyle, water, phase }
}

function viewFor(step: StepId, c: ReturnType<typeof useCtx>): View {
  const { loc, player, water, tut } = c
  const fish = mainSpecies(loc)
  const note = tut.note ? tr(`tut.note.${tut.note}`) : null
  const withNote = (lines: string[]) => (note ? [note, ...lines] : lines)
  switch (step) {
    case 'ticket': {
      const first = LOCATIONS[0]!
      const tk = first.tickets[0]
      return {
        title: tr('tut.ticket.title'),
        lines: [tr('tut.ticket.why'), tk ? tr('tut.ticket.body', { loc: nm(first), d: ticketLength(tk.hours), price: xu(tk.priceXu) }) : tr('tut.ticket.free', { loc: nm(first) })],
        targets: [{ ids: tk ? [`ticket-${tk.hours}`] : ['go-free'] }, { ids: [`loc-${first.id}`], how: tr('tut.ticket.pickLoc', { loc: nm(first) }) }],
        actions: [],
        // mô tả hồ nằm dưới nút vé: thẻ được đè lên đó, khỏi cuộn màn chọn chỗ mất cả tiêu đề, thẻ hồ trên điện thoại thấp
        avoid: ['.loc-row', '.ticket-row'],
      }
    }
    case 'sound': {
      // dò ngay trên thẻ (khỏi mở Chuẩn bị, lật tab); bảng Chuẩn bị đang mở ở tab Cần thì vòng chỉ nút thật trong đó
      const bowl = player.bowl && player.bowl.uses > 0 ? player.bowl : null
      return {
        title: tr('tut.sound.title'),
        lines: withNote([
          tr('tut.sound.body'),
          tr(fish.layer === 'bottom' ? 'tut.sound.whyBottom' : 'tut.sound.whyMid', { fish: nm(fish) }),
          ...(bowl ? [tr('tut.sound.bowl', { name: bowlLabel(bowl.label), n: bowl.uses })] : []),
        ]),
        targets: [{ ids: ['sound-bottom'] }],
        actions: ['sound'],
        avoid: ['[data-testid="depth-row"]', '.choice-list > li:first-child'],
      }
    }
    case 'mix': {
      // chỉ tới đây khi chậu hết mồi: cách dễ nhất là "Tự động trộn" (bài mẫu cho loài chính), thiếu nguyên liệu thì
      // "Mua bù rồi trộn"
      const tip = autoMixTip(loc, c.seat, c.hour, water, player.stock, player.coins)
      if (!tip) return { title: tr('tut.mix.title'), lines: withNote([tr('tut.mix.none')]), targets: [tab('bait', 'tray.tabBait'), goTray()], actions: [] }
      const list = Object.entries(tip.template.scoops)
        .map(([id, n]) => `${num(n)} ${nm(ingredientOf(id))}`)
        .join(' + ')
      const body = { c: num(water, { max: 1 }), fish: nm(tip.fish), list }
      return {
        title: tr('tut.mix.title'),
        lines: withNote([
          tip.short.length ? tr('tut.mix.bodyBuy', { ...body, xu: xu(tip.xu) }) : tr('tut.mix.body', body),
          tr('tut.mix.why', { fish: nm(tip.fish), pct: Math.round(tip.template.match * 100) }),
        ]),
        targets: [{ ids: [tip.short.length ? 'auto-mix-buy' : 'auto-mix'] }, tab('bait', 'tray.tabBait'), goTray()],
        actions: [],
      }
    }
    case 'cast': {
      const again = c.phase === 'result'
      return {
        title: tr('tut.cast.title'),
        lines: withNote([again ? tr('tut.cast.again') : tr(TOUCH ? 'tut.cast.bodyTouch' : 'tut.cast.body'), tr('tut.cast.why')]),
        targets: [{ ids: ['primary'] }],
        actions: [],
        line: true,
      }
    }
    case 'bite': {
      // đợi cá và giật là một bước: phao đứng yên là đợi, phao báo thật là giật
      const bait = player.bowl?.axes ?? null
      const sp = likelySpecies(loc, bait, water, 1)[0]!
      return {
        title: tr('tut.bite.title'),
        lines: [tr(TOUCH ? 'tut.bite.bodyTouch' : 'tut.bite.body'), tr('tut.bite.tell', { fish: nm(sp), tell: tc(sp, 'floatTell') })],
        targets: [{ ids: ['float-view', 'float-slot'] }],
        actions: [],
        line: true,
      }
    }
    case 'fight': {
      const how = c.fightStyle === 'drag' ? 'tut.fight.drag' : TOUCH ? 'tut.fight.touch' : 'tut.fight.keys'
      return { title: tr('tut.fight.title'), lines: [tr(how), tr('tut.fight.why')], targets: [{ ids: ['fight'] }, { ids: ['primary'] }], actions: [], line: true }
    }
    case 'land':
      return { title: tr('tut.land.title'), lines: [tr('tut.land.body')], targets: [{ ids: ['primary'] }], actions: [], line: true }
    case 'catch':
      return { title: tr('tut.catch.title'), lines: [tr('tut.catch.body'), tr('tut.catch.why')], targets: [{ ids: ['catch-card'] }, { ids: ['hud-keepnet'] }], actions: ['next'] }
    case 'done':
      return { title: tr('tut.done.title'), lines: [tr('tut.done.body'), tr('tut.done.shop')], targets: [], actions: ['finish', 'help'] }
  }
}

/** Phần tử đang hiện của một testid (bỏ qua phần tử ẩn, vd. nằm trong menu đang đóng). */
function visibleEl(id: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && el.getClientRects().length > 0) return el
  }
  return null
}

/**
 * Hộp thoại đang ở trên cùng (bảng trượt, màn chọn vé, hỏi lại trước khi mua, thanh thử đồ...): hộp aria-modal đang
 * hiện, không nằm dưới một lớp `inert` (bảng bị hộp hỏi lại phủ lên thì bị inert), lấy cái sau cùng trong trang.
 */
function topModal(): HTMLElement | null {
  let top: HTMLElement | null = null
  for (const el of document.querySelectorAll<HTMLElement>('[aria-modal="true"]')) {
    if (el.getClientRects().length === 0 || el.closest('[inert]')) continue
    top = el
  }
  return top
}

function resolve(targets: Target[]): { el: HTMLElement; id: string; how?: string } | null {
  for (const tg of targets) {
    for (const id of tg.ids) {
      const el = visibleEl(id)
      if (el) return { el, id, how: tg.how }
    }
  }
  return null
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}
const boxOf = (r: DOMRect): Box => ({ x: r.left, y: r.top, w: r.width, h: r.height })
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/**
 * Chỗ đặt thẻ: thử dưới, trên, trái, phải chỗ được chỉ, rồi sát dưới thanh trên, sát trên thanh hành động; chọn chỗ
 * che ít nhất những thứ cần nhìn (chỗ được chỉ, nút chính, khung phao lúc đang câu).
 */
type Arrow = { side: 'top' | 'bottom' | 'left' | 'right'; at: number }
interface Pos {
  x: number
  y: number
  w: number
  arrow?: Arrow
  /** phần diện tích che những thứ cần để hở (đã nhân độ quan trọng): 0 = không che gì */
  score: number
}

/** Mũi nhọn trên mép thẻ chỉ về phía chỗ được chỉ (thẻ nằm hẳn một phía của chỗ đó thì mới có). */
function arrowFor(card: Box, target: Box | null): Arrow | undefined {
  if (!target) return undefined
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  const cx = clamp(target.x + target.w / 2 - card.x, 22, card.w - 22)
  const cy = clamp(target.y + target.h / 2 - card.y, 22, card.h - 22)
  if (card.y >= target.y + target.h - 2) return { side: 'top', at: cx }
  if (card.y + card.h <= target.y + 2) return { side: 'bottom', at: cx }
  if (card.x >= target.x + target.w - 2) return { side: 'left', at: cy }
  if (card.x + card.w <= target.x + 2) return { side: 'right', at: cy }
  return undefined
}

/** `keep`: thứ cần để hở; `w` = độ quan trọng (chỗ được chỉ, nút chính nặng hơn vùng chứa xung quanh). */
function place(target: Box | null, card: { w: number; h: number }, keep: { box: Box; w: number }[], vw: number, vh: number): Pos {
  const m = vw < 600 ? 12 : 16
  const gap = 12
  const full = Math.min(360, vw - 2 * m)
  const clampX = (x: number, w: number) => Math.max(m, Math.min(vw - m - w, x))
  const clampY = (y: number, h: number) => Math.max(m, Math.min(vh - m - h, y))
  const hudBottom = Number.parseFloat(getComputedStyle(document.querySelector('[data-testid=app]') ?? document.body).getPropertyValue('--hud-bottom')) || 96
  const actionTop = document.querySelector('.action')?.getBoundingClientRect().top ?? vh
  const cands: { x: number; y: number; w: number }[] = []
  if (target) {
    const cx = target.x + target.w / 2
    cands.push({ x: clampX(cx - full / 2, full), y: target.y + target.h + gap, w: full })
    cands.push({ x: clampX(cx - full / 2, full), y: target.y - gap - card.h, w: full })
    const leftW = Math.min(360, target.x - gap - m)
    if (leftW >= 220) cands.push({ x: target.x - gap - leftW, y: clampY(target.y, card.h), w: leftW })
    const rightW = Math.min(360, vw - m - (target.x + target.w + gap))
    if (rightW >= 220) cands.push({ x: target.x + target.w + gap, y: clampY(target.y, card.h), w: rightW })
  }
  cands.push({ x: clampX(vw / 2 - full / 2, full), y: hudBottom + 8, w: full })
  cands.push({ x: clampX(vw / 2 - full / 2, full), y: actionTop - gap - card.h, w: full })
  // không chỗ nào trên hở hẳn (điện thoại, chỗ được chỉ nằm giữa một vùng lớn): dò dọc màn tìm khe che ít nhất
  for (let y = m; y + card.h <= vh - m; y += 8) cands.push({ x: clampX(vw / 2 - full / 2, full), y, w: full })
  let best: Pos = { ...cands[0]!, score: Infinity }
  let bestScore = Infinity
  for (const c of cands) {
    // thẻ hẹp hơn thì cao hơn: ước theo tỉ lệ bề rộng
    const h = card.h * (card.w / c.w)
    const out = c.y < m || c.y + h > vh - m ? 1e7 : 0
    const box = { x: c.x, y: clampY(c.y, h), w: c.w, h }
    const score = out + keep.reduce((a, k) => a + k.w * overlap(box, k.box), 0)
    if (score < bestScore) {
      best = { ...c, y: box.y, arrow: arrowFor(box, target), score }
      bestScore = score
    }
  }
  return best
}

/** Khung cuộn gần nhất chứa phần tử (màn chọn vé, bảng trượt), nếu còn cuộn được. */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p
  }
  return null
}

/**
 * Không chỗ nào đặt thẻ mà hở được hết (điện thoại, chỗ được chỉ nằm giữa một khung dài): thử cuộn khung chứa chỗ được
 * chỉ lên/xuống, lấy độ cuộn ít nhất mà thẻ che ít nhất (chỗ được chỉ vẫn nằm trọn trong khung). 0 = khỏi cuộn.
 */
function roomByScroll(sc: HTMLElement, target: Box, card: { w: number; h: number }, keep: { box: Box; w: number; el?: Element }[], now: number, vw: number, vh: number): number {
  const frame = sc.getBoundingClientRect()
  const lo = -sc.scrollTop
  const hi = sc.scrollHeight - sc.clientHeight - sc.scrollTop
  const shifts: number[] = []
  for (let d = 16; d <= Math.max(-lo, hi); d += 16) shifts.push(d, -d)
  let best = 0
  let bestScore = now
  for (const dy of shifts) {
    if (dy < lo || dy > hi) continue
    const t = { ...target, y: target.y - dy }
    if (t.y < frame.top || t.y + t.h > frame.bottom) continue
    const moved = keep.map((k) => (k.el && sc.contains(k.el) ? { box: { ...k.box, y: k.box.y - dy }, w: k.w } : k))
    const p = place(t, card, moved, vw, vh)
    if (p.score < bestScore) {
      best = dy
      bestScore = p.score
      if (p.score === 0) break
    }
  }
  return best
}

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Tutorial() {
  const t = useT()
  const booted = useGame((s) => s.booted)
  const shiftOver = useGame((s) => s.shiftOver)
  const panel = useGame((s) => s.panel)
  const c = useCtx()
  const { tut } = c
  const on = tut.status === 'on' && booted && !shiftOver

  // người mới hẳn (chưa có bản lưu hướng dẫn, chưa có ca nào): tự mở sau khi tải xong; người đã chơi thì không
  useEffect(() => {
    if (!booted) return
    const st = useTutorial.getState()
    if (st.stored) return
    const g = useGame.getState()
    const history = {
      caught: g.handbook.reduce((a, h) => a + h.totalCaught, 0),
      shifts: useTips.getState().shifts,
      inShift: !!g.session,
      xp: g.player.xp,
      minutes: g.player.ach.stats.minutes,
    }
    if (shouldAutoStart(undefined, history)) sendTutorial({ type: 'start' })
    else rememberOff()
  }, [booted])

  // tiến độ đọc từ store: mỗi lần store đổi thì chụp trạng thái; vừa trộn chậu thì báo riêng
  useEffect(() => {
    const send = () => {
      const s = useGame.getState()
      sendTutorial({ type: 'snap', s: snapOf(s) })
    }
    send()
    const unsub = useGame.subscribe((s) => {
      if (useTutorial.getState().t.status !== 'on') return
      sendTutorial({ type: 'snap', s: snapOf(s) })
    })
    // mở lại từ menu: chụp ngay, khỏi đợi store đổi
    const unsubT = useTutorial.subscribe((s, p) => {
      if (s.t.status === 'on' && p.t.status !== 'on') send()
    })
    return () => {
      unsub()
      unsubT()
    }
  }, [])

  // Esc khi không có bảng nào mở (Esc trong bảng chỉ đóng bảng như cũ, ở tờ "Hết ca" là câu tiếp): tắt hướng dẫn
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useTutorial.getState().t.status !== 'on' || useGame.getState().panel !== null || useGame.getState().shiftOver) return
      if (document.querySelector('details.more[open]')) return
      quit()
    }
    addEventListener('keydown', down, true)
    return () => removeEventListener('keydown', down, true)
  }, [])

  if (!on) return null
  return <Coach key={tut.step} step={tut.step} view={viewFor(tut.step, c)} panelOpen={panel !== null} t={t} />
}

function quit() {
  sendTutorial({ type: 'quit' })
  useGame.getState().toast(tr('tut.quitToast'))
}

function snapOf(s: ReturnType<typeof useGame.getState>): Snapshot {
  return {
    booted: s.booted,
    inShift: !!s.session,
    shiftOver: s.shiftOver,
    panel: s.panel,
    sounded: s.player.depthCm[s.cfg.location.id] !== undefined,
    hasBait: hasHookBait(s.player),
    phase: s.game.phase,
    wait: waitStatus(s.game, s.now),
    result: s.game.result?.kind,
  }
}

/** lần đầu hiện thẻ trong lần mở trang này (để chỉ lấy focus khi vừa bắt đầu, không lấy giữa lúc đang câu) */
let shownOnce = false

function Coach({ step, view, panelOpen, t }: { step: StepId; view: View; panelOpen: boolean; t: ReturnType<typeof useT> }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [ring, setRing] = useState<Box | null>(null)
  const [how, setHow] = useState<string | undefined>()
  const [targetId, setTargetId] = useState<string | undefined>()
  const [pos, setPos] = useState<Pos | null>(null)
  const [sheet, setSheet] = useState<Element | null>(null)
  // chỗ được chỉ đang nằm dưới bảng hay hộp thoại: thẻ thu gọn cũng nằm dưới bảng, khỏi đè lên hàng trong bảng
  const [under, setUnder] = useState(false)
  const lastEl = useRef<HTMLElement | null>(null)
  const roomFor = useRef<HTMLElement | null>(null)
  // thẻ vẽ lại theo store (phút, pha, túi đồ); việc đo chỉ chạy lại khi đổi chỗ được chỉ
  const viewRef = useRef(view)
  useLayoutEffect(() => {
    viewRef.current = view
  })
  const targetKey = view.targets.map((x) => x.ids.join('|')).join(',')

  // theo dõi chỗ được chỉ (bảng cuộn, khung đổi cỡ, nút hiện ra / mất đi) và đặt lại thẻ
  useLayoutEffect(() => {
    const measure = () => {
      const view = viewRef.current
      const found = resolve(view.targets)
      // chỗ được chỉ nằm dưới một bảng hay hộp thoại đang mở: không vẽ vòng lên thứ trên bảng; chỉ nút Đóng của bảng
      // (nếu có), không thì thôi vòng
      const modal = topModal()
      let r = found
      let covered = false
      if (found && modal && !modal.contains(found.el)) {
        covered = true
        const close = modal.querySelector<HTMLElement>('[data-testid="sheet-close"]')
        r = close && close.getClientRects().length > 0 ? { el: close, id: 'sheet-close', how: tr('tut.closeSheet') } : null
      }
      setUnder(covered)
      const vw = innerWidth
      const vh = innerHeight
      if (r && r.el !== lastEl.current) {
        lastEl.current = r.el
        const b = r.el.getBoundingClientRect()
        if (b.top < 0 || b.bottom > vh) r.el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
      }
      const tb = r ? boxOf(r.el.getBoundingClientRect()) : null
      setRing((old) => (tb && old && Math.abs(old.x - tb.x) + Math.abs(old.y - tb.y) + Math.abs(old.w - tb.w) + Math.abs(old.h - tb.h) < 1 ? old : tb))
      setHow(r?.how)
      setTargetId(r?.id)
      // bảng đang mở, hoặc màn chọn chỗ (cũng là hộp thoại aria-modal)
      setSheet(modal ?? document.querySelector('.sheet') ?? document.querySelector('.overlay [role=dialog]'))
      const card = cardRef.current
      if (!card) return
      const keep: { box: Box; w: number; el?: Element }[] = []
      if (tb && r) keep.push({ box: tb, w: 4, el: r.el })
      // vùng chứa chỗ được chỉ (cả danh sách thẻ hồ, cả nhóm nút dò đáy...) và chữ cần đọc cùng lúc
      for (const sel of view.avoid ?? []) {
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          if (el.getClientRects().length > 0) keep.push({ box: boxOf(el.getBoundingClientRect()), w: 1, el })
        }
      }
      if (!panelOpen) {
        // nút chính nằm dưới màn chọn chỗ (hộp thoại đang mở) thì chẳng bấm được: thẻ đè lên cũng được
        const primary = visibleEl('primary')
        if (primary && (!modal || modal.contains(primary))) keep.push({ box: boxOf(primary.getBoundingClientRect()), w: 4 })
        if (view.line) {
          const fl = visibleEl('float-view') ?? visibleEl('float-slot')
          if (fl) keep.push({ box: boxOf(fl.getBoundingClientRect()), w: 4 })
        }
      }
      const size = { w: card.offsetWidth, h: card.offsetHeight }
      const next = place(tb, size, keep, vw, vh)
      // thẻ vẫn che thứ cần xem: cuộn khung chứa chỗ được chỉ một lần mỗi chỗ (không giành cuộn với người chơi)
      if (r && tb && next.score > 0 && roomFor.current !== r.el) {
        roomFor.current = r.el
        const sc = scrollerOf(r.el)
        const dy = sc ? roomByScroll(sc, tb, size, keep, next.score, vw, vh) : 0
        if (sc && dy !== 0) sc.scrollBy({ top: dy, behavior: reducedMotion() ? 'auto' : 'smooth' })
      }
      setPos((old) => (old && Math.abs(old.x - next.x) + Math.abs(old.y - next.y) + Math.abs(old.w - next.w) < 2 && old.arrow?.side === next.arrow?.side && Math.abs((old.arrow?.at ?? 0) - (next.arrow?.at ?? 0)) < 2 ? old : next))
    }
    measure()
    const timer = setInterval(measure, 250)
    addEventListener('resize', measure)
    addEventListener('scroll', measure, true)
    return () => {
      clearInterval(timer)
      removeEventListener('resize', measure)
      removeEventListener('scroll', measure, true)
    }
  }, [targetKey, panelOpen, collapsed])

  // vừa bắt đầu (tự mở lúc vào game, hoặc mở lại từ menu) và bước cuối: đưa focus vào thẻ
  useEffect(() => {
    if (!shownOnce || step === 'done') cardRef.current?.focus({ preventScroll: true })
    shownOnce = true
  }, [step])

  const n = stepNo(step)
  const counted = step !== 'done'
  const say = `${counted ? `${t('tut.stepOf', { n, total: COUNTED })}. ` : ''}${view.title}. ${[how, ...view.lines].filter(Boolean).join(' ')}`
  const live = (
    <p className="sr-only" aria-live="polite" data-testid="coach-say">
      {say}
    </p>
  )
  // bước không có nút nào khác: "Tắt hướng dẫn" lên dòng "Bước n/7", thẻ thấp hơn một hàng nút (màn điện thoại thấp)
  const quitInHead = step !== 'done' && view.actions.length === 0
  const quitBtn = (
    <button type="button" className="link coach__quit" data-testid="coach-quit" onClick={quit}>
      {t('tut.quit')}
    </button>
  )
  const style: CSSProperties = pos ? { left: pos.x, top: pos.y, width: pos.w } : { visibility: 'hidden', left: 0, top: 0 }
  return (
    <>
      {sheet ? createPortal(live, sheet) : live}
      {ring && !collapsed && <div className="coach-ring" data-testid="coach-ring" aria-hidden="true" style={{ left: ring.x - 5, top: ring.y - 5, width: ring.w + 10, height: ring.h + 10 }} />}
      {collapsed ? (
        <button type="button" className={`coach-pill${under ? ' coach-pill--under' : ''}`} data-testid="coach-expand" onClick={() => setCollapsed(false)}>
          {t('tut.expand', { n })}
        </button>
      ) : (
        <div ref={cardRef} className={`coach card${view.line ? ' coach--line' : ''}`} role="region" aria-label={t('tut.aria')} tabIndex={-1} data-testid="coach" data-step={step} data-target={targetId ?? ''} style={style}>
          {pos?.arrow && <span className={`coach__arrow coach__arrow--${pos.arrow.side}`} aria-hidden="true" style={{ [pos.arrow.side === 'top' || pos.arrow.side === 'bottom' ? 'left' : 'top']: pos.arrow.at }} />}
          <div className="coach__head">
            {counted && <span className="coach__count small">{t('tut.stepOf', { n, total: COUNTED })}</span>}
            {quitInHead && quitBtn}
            <button type="button" className="ghost coach__x" aria-label={t('tut.collapse')} title={t('tut.collapse')} onClick={() => setCollapsed(true)}>
              <span aria-hidden="true">–</span>
            </button>
          </div>
          <strong className="coach__title">{view.title}</strong>
          {how && <p className="coach__how">{how}</p>}
          {view.lines.map((l, i) => (
            <p key={i} className={i === 0 && !how ? 'coach__lead' : 'coach__more'}>
              {l}
            </p>
          ))}
          {!quitInHead && (
            <div className="coach__actions">
              {view.actions.includes('next') && (
                <button type="button" className="primary" data-testid="coach-next" onClick={() => sendTutorial({ type: 'next' })}>
                  {t('tut.next')}
                </button>
              )}
              {view.actions.includes('finish') && (
                <button type="button" className="primary" data-testid="coach-next" onClick={() => sendTutorial({ type: 'next' })}>
                  {t('tut.finish')}
                </button>
              )}
              {view.actions.includes('help') && (
                <button
                  type="button"
                  className="ghost"
                  data-testid="coach-help"
                  onClick={() => {
                    sendTutorial({ type: 'next' })
                    useGame.getState().openPanel('help')
                  }}
                >
                  {t('tut.openHelp')}
                </button>
              )}
              {view.actions.includes('sound') && (
                <button
                  type="button"
                  className="primary"
                  data-testid="coach-sound"
                  onClick={() => {
                    const g = useGame.getState()
                    g.apply((p) => soundBottom(p, g.cfg.location))
                  }}
                >
                  {t('rig.sound')}
                </button>
              )}
              {step !== 'done' && quitBtn}
            </div>
          )}
        </div>
      )}
    </>
  )
}
