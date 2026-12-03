/**
 * Hướng dẫn từng bước cho người mới (localStorage `can-thu:tutorial`, riêng máy này).
 *
 * Một máy trạng thái thuần: mỗi bước chỉ sang bước sau khi người chơi thật sự làm việc đó (mua vé, mở Chuẩn bị,
 * dò đáy, xem chậu mồi, quăng, giật, kéo, vớt...). Tiến độ đọc từ trạng thái thật của game (ảnh chụp `Snapshot` lấy
 * từ store, cùng vài sự kiện: vừa trộn chậu, bấm "Tiếp"); không giả kết quả nào. Người mới có sẵn chậu mồi nên bước
 * mồi chỉ là xem chậu đang có (giữ chậu là đi tiếp); chậu hết mồi thì bước đó mới là trộn chậu mới. Lỡ cá (giật sớm, đứt
 * dây...) thì quay về bước quăng kèm một lời giải thích. Người chơi làm trước một bước (quăng luôn chưa dò đáy)
 * thì hướng dẫn đi theo người chơi, cá xong lượt thì quay lại bước còn dở.
 *
 * Phần gợi ý mồi, loài hay gặp cũng là hàm thuần (đọc content/, công thức trong src/sim/setup.ts), để test được.
 */
import { create } from 'zustand'
import { type Axes, type Location, type Seat, type Species, speciesOf } from '../content'
import type { Phase, Result, WaitStatus } from '../sim/game'
import { baitMatch, tempFactor } from '../sim/setup'
import { mainMixSpecies, type Shortfall, shortfallOf, shortfallXu, templateMix, type TemplateMix } from './recipes'

export const STEPS = ['ticket', 'openPrep', 'sound', 'mix', 'closePrep', 'cast', 'wait', 'strike', 'fight', 'land', 'catch', 'handbook', 'done'] as const
export type StepId = (typeof STEPS)[number]

/** Lý do quay về bước quăng: kết quả lượt vừa rồi, hoặc hết mồi. */
export type RetryNote = Result['kind'] | 'noBait'

export interface Tutorial {
  /** 'on' = đang hướng dẫn; 'off' = người chơi tắt (hoặc người đã quen, không tự mở); 'done' = đã đi hết */
  status: 'on' | 'off' | 'done'
  step: StepId
  /** việc đã làm trước khi tới bước của nó (trộn mồi lúc còn ở bước dò đáy...): tới bước đó thì bỏ qua */
  did: { mixed?: boolean }
  /** lời giải thích khi quay về bước quăng (lượt trước lỡ cá vì sao) */
  note?: RetryNote
  /** người chơi quăng luôn khi còn ở bước chuẩn bị này: lượt câu xong thì quay về đây */
  back?: StepId
}

/** Những gì máy trạng thái cần biết về game lúc này (App lấy từ store). */
export interface Snapshot {
  booted: boolean
  inShift: boolean
  shiftOver: boolean
  panel: string | null
  /** đã dò đáy ở hồ đang câu */
  sounded: boolean
  /** còn mồi trong chậu */
  hasBait: boolean
  phase: Phase
  wait?: WaitStatus
  result?: Result['kind']
}

export type TutorialEvent =
  | { type: 'snap'; s: Snapshot }
  /** vừa trộn một chậu mồi mới (bài gợi ý hay tự trộn đều tính) */
  | { type: 'mixed' }
  /** bấm "Tiếp" ở bước chỉ đọc, hoặc "Giữ chậu đang có" ở bước mồi */
  | { type: 'next' }
  | { type: 'quit' }
  /** mở lại từ menu: chạy lại từ đầu (bước đã xong tự bỏ qua theo snapshot kế tiếp) */
  | { type: 'start' }

export const OFF: Tutorial = { status: 'off', step: 'ticket', did: {} }
export const FRESH: Tutorial = { status: 'on', step: 'ticket', did: {} }

/** Các bước tính trong "Bước n/N" (bước cuối là lời chào kết, không đếm). */
export const COUNTED = STEPS.length - 1
export const stepNo = (step: StepId) => STEPS.indexOf(step) + 1

/** Bước chỉ đọc: sang bước sau bằng nút "Tiếp". */
export const INFO_STEPS: readonly StepId[] = ['catch', 'done']
/** Bước bấm "Tiếp" được dù chưa làm: bước mồi (giữ chậu đang có). */
export const SKIPPABLE: readonly StepId[] = ['mix']

const at = (s: StepId) => STEPS.indexOf(s)
/** Các bước trước khi dây xuống nước: người chơi quăng luôn thì đi theo. */
const PREP: readonly StepId[] = ['openPrep', 'sound', 'mix', 'closePrep', 'cast']
const LINE_STEPS: readonly StepId[] = ['wait', 'strike', 'fight', 'land']

function retry(t: Tutorial, note: RetryNote): Tutorial {
  return { ...t, step: t.back ?? 'cast', back: undefined, note }
}

/** Bước theo pha đang câu (dây đã xuống nước), hoặc null nếu pha này không thuộc bước nào. */
function lineStep(s: Snapshot): StepId | null {
  if (s.phase === 'sinking' || s.phase === 'waiting') return s.wait === 'nibbling' || s.wait === 'window' ? 'strike' : 'wait'
  if (s.phase === 'fighting') return 'fight'
  if (s.phase === 'landable') return 'land'
  return null
}

/** Một bước theo snapshot: trả về trạng thái mới (cùng tham chiếu nếu đứng yên). */
function stepOnce(t: Tutorial, s: Snapshot): Tutorial {
  const { step } = t
  // dây đang dưới nước khi còn ở bước chuẩn bị: đi theo người chơi, nhớ bước còn dở để quay lại
  if (PREP.includes(step)) {
    const ls = lineStep(s)
    if (ls) return { ...t, step: ls, note: undefined, back: step === 'cast' ? t.back : (t.back ?? step) }
  }
  switch (step) {
    case 'ticket':
      return s.inShift ? { ...t, step: 'openPrep' } : t
    case 'openPrep':
      return s.panel === 'tray' ? { ...t, step: 'sound' } : t
    case 'sound':
      return s.sounded ? { ...t, step: 'mix' } : t
    case 'mix':
      return t.did.mixed ? { ...t, step: 'closePrep' } : t
    case 'closePrep':
      return s.panel !== 'tray' ? { ...t, step: 'cast' } : t
    case 'cast':
      if (s.phase === 'result' && s.result === 'short_cast' && t.note !== 'short_cast') return { ...t, note: 'short_cast' }
      if (s.phase === 'ready' && !s.hasBait) return { ...t, step: 'mix', note: 'noBait', did: { ...t.did, mixed: false } }
      return t
    case 'wait':
    case 'strike':
    case 'fight':
    case 'land': {
      if (s.phase === 'result') return s.result === 'landed' ? { ...t, step: 'catch', back: undefined, note: undefined } : retry(t, s.result ?? 'nothing')
      // tải lại trang giữa lượt câu: game về pha chờ quăng
      if (s.phase === 'ready' || s.phase === 'charging') return { ...t, step: 'cast' }
      const ls = lineStep(s)
      // chỉ tiến, không lùi (cá rỉa xong đợt này, phao trả về: vẫn ở bước giật); riêng cá đuối mà không vớt kịp,
      // lặn xuống kéo tiếp thì về bước kéo
      if (ls === 'fight' && step === 'land') return { ...t, step: 'fight' }
      return ls && at(ls) > at(step) ? { ...t, step: ls } : t
    }
    case 'catch':
      return s.panel === 'handbook' ? { ...t, step: 'done' } : t
    case 'handbook':
      return s.panel === 'handbook' ? { ...t, step: 'done' } : t
    case 'done':
      return t
  }
}

function onSnap(t: Tutorial, s: Snapshot): Tutorial {
  if (t.status !== 'on' || !s.booted || s.shiftOver) return t
  if (!s.inShift) {
    // hết ca giữa chừng: chưa câu được con nào thì về bước mua vé; đã câu được thì coi như xong
    if (at(t.step) < at('catch')) return t.step === 'ticket' && !t.note && !t.back ? t : { ...t, step: 'ticket', note: undefined, back: undefined }
    return t.step === 'done' ? t : { ...t, step: 'done' }
  }
  let cur = t
  // đi tiếp cho tới khi đứng yên (mỗi bước đã xong theo snapshot thì bỏ qua luôn); giới hạn để không lặp mãi
  for (let i = 0; i < STEPS.length + 2; i++) {
    const next = stepOnce(cur, s)
    if (next === cur || (next.step === cur.step && next.note === cur.note && next.did === cur.did)) return next
    cur = next
  }
  return cur
}

export function reduceTutorial(t: Tutorial, e: TutorialEvent): Tutorial {
  switch (e.type) {
    case 'start':
      return { ...FRESH }
    case 'quit':
      return t.status === 'on' ? { ...t, status: 'off' } : t
    case 'snap':
      return onSnap(t, e.s)
    case 'mixed':
      if (t.status !== 'on' || t.did.mixed) return t
      return { ...t, did: { ...t.did, mixed: true }, note: t.step === 'mix' ? undefined : t.note }
    case 'next':
      if (t.status !== 'on') return t
      switch (t.step) {
        case 'mix':
          return { ...t, step: 'closePrep', note: undefined, did: { ...t.did, mixed: true } }
        case 'catch':
          return { ...t, step: 'handbook' }
        case 'done':
          return { ...t, status: 'done' }
        default:
          return t
      }
  }
}

/** Đang ở bước theo dõi lượt câu (dây dưới nước). */
export const onLine = (t: Tutorial) => LINE_STEPS.includes(t.step)

/** Dấu vết đã chơi của người chơi (sổ tay, bản lưu, máy này): có một dấu là không phải người mới hẳn. */
export interface History {
  /** số cá đã câu được (sổ tay) */
  caught: number
  /** số ca đã vào trên máy này (tips.shifts) */
  shifts: number
  /** đang có ca mở (bản lưu trên server/máy) */
  inShift: boolean
  /** kinh nghiệm, phút đã câu (bản lưu): người chơi ở máy khác đã chơi thì có */
  xp: number
  minutes: number
}

/**
 * Chỉ tự mở cho người mới hẳn: chưa có bản lưu hướng dẫn và chưa có ca nào (chưa câu được con nào, chưa vào ca
 * nào trên máy này, không có ca đang mở, chưa có kinh nghiệm hay phút câu nào). Người đã chơi thì mở lại ở nút ⋯ →
 * Cách chơi → Hướng dẫn từng bước.
 */
export function shouldAutoStart(stored: Tutorial | undefined, h: History): boolean {
  return !stored && h.caught === 0 && h.shifts === 0 && !h.inShift && h.xp === 0 && h.minutes === 0
}

/** Bước đã bỏ (bản lưu cũ đang ở bước đó): đi tiếp ở bước ngay sau. */
const RENAMED: Record<string, StepId> = { gear: 'closePrep', chum: 'cast' }

export function parseTutorial(raw: unknown): Tutorial | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const status = r.status === 'on' || r.status === 'off' || r.status === 'done' ? r.status : undefined
  if (!status) return undefined
  const stepRaw = typeof r.step === 'string' ? (RENAMED[r.step] ?? r.step) : undefined
  const step = (STEPS as readonly string[]).includes(stepRaw as string) ? (stepRaw as StepId) : 'ticket'
  const d = r.did && typeof r.did === 'object' ? (r.did as Record<string, unknown>) : {}
  const did: Tutorial['did'] = {}
  if (d.mixed === true) did.mixed = true
  const backRaw = typeof r.back === 'string' ? (RENAMED[r.back] ?? r.back) : undefined
  const back = (PREP as readonly string[]).includes(backRaw as string) ? (backRaw as StepId) : undefined
  return { status, step, did, ...(back ? { back } : {}) }
}

// ---------------------------------------------------------------- gợi ý theo hồ, nước, mồi

/** Loài nhiều nhất ở hồ (theo trọng số trong content/locations.json). */
export function mainSpecies(loc: Location): Species {
  const top = [...loc.species].sort((a, b) => b.weight - a.weight)[0]!
  return speciesOf(top.id)
}

/** Độ hấp dẫn của mồi với một loài ở hồ này (cùng dạng công thức với speciesWeight, bỏ giờ ăn và tầng nước). */
function pull(loc: Location, bait: Axes, water: number) {
  return loc.species.map((ls) => {
    const s = speciesOf(ls.id)
    const m = baitMatch(s, bait, water)
    return { s, match: m, w: ls.weight * (0.3 + 1.7 * m * m) * tempFactor(s, water) }
  })
}

export interface AutoMixTip {
  /** loài chính của hồ lúc này (loài "Tự động trộn" pha cho khi chưa chọn loài khác) */
  fish: Species
  template: TemplateMix
  /** nguyên liệu kho còn thiếu cho bài; rỗng = bấm "Tự động trộn" là trộn được */
  short: Shortfall[]
  /** tiền mua bù phần thiếu ("Mua bù rồi trộn") */
  xu: number
}

/**
 * Bài cho bước trộn mồi: đúng bài "Tự động trộn" pha (loài chính của hồ, chỗ ngồi, giờ này; nước ở chỗ ngồi), cách dễ
 * nhất cho người mới. Thiếu nguyên liệu thì kèm phần mua bù; không đủ xu mua bù, hay hồ không có loài ăn mồi trộn, thì
 * null (giữ chậu đang có, hoặc tự trộn).
 */
export function autoMixTip(loc: Location, seat: Seat | undefined, hour: number, water: number, stock: Readonly<Record<string, number>>, coins: number): AutoMixTip | null {
  const fish = mainMixSpecies(loc, seat, hour)
  const template = fish && templateMix(fish, water)
  if (!fish || !template) return null
  const short = shortfallOf(stock, template.scoops)
  const xu = shortfallXu(short)
  return xu > coins ? null : { fish, template, short, xu }
}

/** Chậu đang có hợp loài nào nhất ở hồ này hôm nay (loài hay cắn nhất với chậu này) và hợp bao nhiêu, 0..1. */
export function bowlFit(loc: Location, bait: Axes, water: number): { fish: Species; match: number } {
  const fish = likelySpecies(loc, bait, water, 1)[0]!
  return { fish, match: baitMatch(fish, bait, water) }
}

/** Loài hay cắn nhất với chậu mồi này ở hồ này (để nói trước phao của loài đó báo thế nào). */
export function likelySpecies(loc: Location, bait: Axes | null, water: number, n = 2): Species[] {
  if (!bait) return [mainSpecies(loc)]
  return pull(loc, bait, water)
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((r) => r.s)
}

// ---------------------------------------------------------------- lưu trên máy

const KEY = 'can-thu:tutorial'

function load(): Tutorial | undefined {
  try {
    const raw = localStorage.getItem(KEY)
    return parseTutorial(raw ? JSON.parse(raw) : undefined)
  } catch {
    return undefined
  }
}

/** `stored`: có bản lưu chưa (chưa có = chưa từng thấy hướng dẫn; App quyết định có tự mở không). */
export const useTutorial = create<{ t: Tutorial; stored: boolean }>(() => {
  const s = load()
  return { t: s ?? OFF, stored: !!s }
})

function save(t: Tutorial) {
  try {
    const keep: Tutorial = { status: t.status, step: t.step, did: t.did, ...(t.back ? { back: t.back } : {}) }
    localStorage.setItem(KEY, JSON.stringify(keep))
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên */
  }
}

/** Người đã quen (không tự mở): ghi lại để lần sau khỏi xét. */
export function rememberOff() {
  useTutorial.setState({ t: OFF, stored: true })
  save(OFF)
}

export function sendTutorial(e: TutorialEvent) {
  const { t } = useTutorial.getState()
  const next = reduceTutorial(t, e)
  if (next === t) return
  useTutorial.setState({ t: next, stored: true })
  // chỉ ghi khi đổi bước, trạng thái hay việc đã làm (lời giải thích lượt trước không cần nhớ qua lần tải lại)
  if (next.status !== t.status || next.step !== t.step || next.did !== t.did || next.back !== t.back) save(next)
}
