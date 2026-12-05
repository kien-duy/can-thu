import { speciesOf } from '../content'
import { nm, t } from '../i18n'
import { LANDABLE_STAMINA } from '../sim/fight'
import { type GameState, waitStatus } from '../sim/game'
import type { FightStyle } from './prefs'

export interface HintContext {
  hasBait: boolean
  sounded: boolean
  /** kiểu kéo cá đang chọn trong Cài đặt (mặc định: phím) */
  fightStyle?: FightStyle
  /** máy cảm ứng, không chuột, không phím (điện thoại, máy tính bảng): lời gợi ý chỉ nói tới ngón tay và nút trên màn hình */
  touch?: boolean
  /**
   * trận kéo còn hiện lời hướng dẫn bằng chữ không (mặc định có). Đã quen (sau vài trận đầu, `showFightText`) thì
   * chỉ còn tín hiệu hình: nút ◀/▶ cần bấm sáng lên; riêng lời cảnh báo dây sắp đứt vẫn hiện chữ.
   */
  fightText?: boolean
  /**
   * hồ báo kiểu 'wild' (Location.alertStyle, Sông Amazon): lúc cửa sổ giật không có "Giờ!", nút chính không sáng gấp,
   * người chơi tự đọc phao (waitCue)
   */
  wild?: boolean
}

/** Nút hành động chính và dòng gợi ý theo tình huống (giọng văn: thong thả, rành nghề, gần gũi). */
export interface ActionHint {
  /** không hiện ô chữ trên nút chính (vẫn dùng `hint` cho trình đọc màn hình): những lúc không có gì phải làm ngay (mồi
   *  sẵn, đang lấy đà, mồi đang chìm, đang chờ, cá đang vờn, phao trả về), để màn hình thoáng và người chơi nhìn phao
   *  với nút chính (góp ý người chơi và chủ dự án 2026-12-03). Vẫn hiện: hết mồi, chưa dò đáy, "Giờ!", kéo cá, vớt */
  quiet?: boolean
  label: string
  /** câu đầy đủ: trình đọc màn hình đọc câu này (ngoài trận kéo) */
  hint: string
  /** chữ ngắn hiện trong bong bóng (có hình đi kèm nói thay phần còn lại); không có thì hiện `hint` */
  short?: string
  /** bong bóng có mũi tên chỉ lên nút Chuẩn bị (nút đó cũng có chấm sáng) */
  point?: 'prep'
  /** 'hold' = giữ rồi thả; 'tap' = bấm */
  mode: 'hold' | 'tap' | 'none'
  /** mắc phải cá sấu (sim/caiman.ts): nút chính nhường chỗ cho nút "Cắt dây" */
  cut?: boolean
  urgent?: boolean
}

export function actionFor(s: GameState, now: number, ctx: HintContext = { hasBait: true, sounded: true }): ActionHint {
  switch (s.phase) {
    case 'ready':
      if (!ctx.hasBait) return { label: t('act.holdCast'), hint: t('hint.noBait'), short: t('hint.noBaitShort'), point: 'prep', mode: 'hold' }
      if (!ctx.sounded) return { label: t('act.holdCast'), hint: t('hint.notSounded'), short: t('hint.notSoundedShort'), point: 'prep', mode: 'hold' }
      return { label: t('act.holdCast'), hint: t('hint.ready'), short: t('hint.readyShort'), mode: 'hold', quiet: true }
    case 'charging':
      return { label: t('act.releaseCast'), hint: t('hint.charging'), mode: 'hold', quiet: true }
    case 'sinking':
      return { label: t('act.lift'), hint: t('hint.sinking'), short: t('hint.sinkingShort'), mode: 'tap', quiet: true }
    case 'waiting': {
      const w = waitCue(waitStatus(s, now), ctx.wild)
      if (w === 'nibbling') return { label: t('act.strike'), hint: t('hint.nibbling'), mode: 'tap', quiet: true }
      if (w === 'window') return { label: t('act.strike'), hint: t('hint.window'), mode: 'tap', urgent: true }
      if (w === 'after') return { label: t('act.strike'), hint: t('hint.after'), mode: 'tap', quiet: true }
      return { label: t('act.strike'), hint: t('hint.waiting'), short: t('hint.waitingShort'), mode: 'tap', quiet: true }
    }
    case 'fighting':
      if (s.fight?.hookedCaiman) return { label: t('act.cut'), hint: t('hint.caiman'), short: t('hint.caimanShort'), mode: 'tap', urgent: true, cut: true }
      return {
        label: s.reeling ? t('act.reeling') : t('act.holdReel'),
        hint: fightHint(s, ctx.fightStyle ?? 'keys', ctx.touch ?? false, ctx.fightText ?? true),
        mode: 'hold',
        urgent: (s.fight?.tension ?? 0) > 0.8,
      }
    case 'landable':
      return { label: t('act.land'), hint: t('hint.landable'), short: t('hint.landableShort'), mode: 'tap', urgent: true }
    case 'result':
      return { label: t('act.again'), hint: resultText(s), short: s.result?.kind === 'bait_gone' ? t('res.baitGoneShort') : s.result?.kind === 'stripped' ? t(s.result.by === 'caiman' ? 'res.caimanBaitShort' : 'res.strippedShort') : undefined, mode: 'tap' }
  }
}

/**
 * Trạng thái phao mà chữ và màu trên màn hình được phép nói ra. Hồ báo kiểu 'wild' (Sông Amazon): cửa sổ giật trông như
 * cá đang vờn (không "Giờ!", không "GIẬT!", nút không sáng gấp); người chơi tự nhìn phao chìm mà giật. Sim vẫn chấm
 * cú giật theo cửa sổ thật.
 */
export function waitCue<W extends string | undefined>(w: W, wild = false): W | 'nibbling' {
  return wild && w === 'window' ? 'nibbling' : w
}

/** Lời đọc khi dây sắp đứt (theo ngôn ngữ đang dùng). */
export const announceTight = () => t('say.tight')
const announceDir = (d: -1 | 0 | 1) => (d === -1 ? t('say.left') : d === 1 ? t('say.right') : t('say.straight'))

/**
 * Lời đọc cho trình đọc màn hình (vùng aria-live riêng). Lời gợi ý trên màn hình đổi liên tục trong trận kéo;
 * lời đọc chỉ đổi khi có chuyện: cá đổi hướng, cá đuối, dây sắp đứt, có kết quả. Ngoài trận kéo thì đọc đúng
 * lời gợi ý (vốn chỉ đổi theo pha). `prev` là lời vừa đọc: dây căng thì giữ lời cảnh báo tới khi căng dưới 0.6,
 * để độ căng lượn quanh ngưỡng không làm đọc đi đọc lại.
 */
export function announceFor(s: GameState, now: number, ctx: HintContext | undefined, prev: string): string {
  if (s.phase !== 'fighting') return actionFor(s, now, ctx).hint
  const f = s.fight
  if (!f) return prev
  if (f.hookedCaiman) return t('hint.caiman')
  const tight = announceTight()
  if (f.tension > 0.8 || (prev === tight && f.tension > 0.6)) return tight
  if (f.stamina <= LANDABLE_STAMINA) return t('say.tired')
  return announceDir(f.fishDir)
}

/**
 * Lời gợi ý trên màn hình có trùng lời đọc không (ngoài trận kéo announceFor đọc đúng lời gợi ý). Trùng thì bản
 * trên màn hình đặt aria-hidden, để trình đọc màn hình không gặp cùng một câu hai lần.
 */
export const hintIsAnnounced = (s: GameState) => s.phase !== 'fighting'

/**
 * Nút dòng cần nên sáng lên (tín hiệu hình trong trận kéo): cá chạy một bên mà cần chưa dòng ngược lại thì là nút
 * phía ngược hướng cá chạy; cần đã dòng đúng, cá ghì thẳng hay dây sắp đứt (lúc đó phải thả tay) thì không nút nào.
 */
export function steerCue(s: GameState): -1 | 0 | 1 {
  const f = s.fight
  if (s.phase !== 'fighting' || !f || f.tension > 0.8 || f.fishDir === 0) return 0
  const want = f.fishDir === -1 ? 1 : -1
  return f.rodSide === want ? 0 : want
}

function fightHint(s: GameState, style: FightStyle, touch: boolean, text: boolean): string {
  const f = s.fight
  if ((f?.tension ?? 0) > 0.8) return t('say.tight')
  // đã quen: chỉ còn tín hiệu hình (nút cần bấm sáng lên, hình cá chạy), không có chữ
  if (!text) return ''
  const drag = style === 'drag'
  // máy cảm ứng không có phím A/D: chỉ nhắc nút ◀ ▶ trên màn hình
  const right = drag ? t('fight.dragRight') : touch ? t('fight.touchRight') : t('fight.keyRight')
  const left = drag ? t('fight.dragLeft') : touch ? t('fight.touchLeft') : t('fight.keyLeft')
  if (f?.fishDir === -1) return f.rodSide === 1 ? t('fight.good') : t('fight.runLeft', { how: right })
  if (f?.fishDir === 1) return f.rodSide === -1 ? t('fight.good') : t('fight.runRight', { how: left })
  if (drag) return touch ? t('fight.dragTouch') : t('fight.dragMouse')
  return t('fight.keys')
}

function resultText(s: GameState): string {
  const r = s.result
  if (!r) return ''
  const name = 'speciesId' in r ? nm(speciesOf(r.speciesId)).toLowerCase() : ''
  switch (r.kind) {
    case 'landed':
      return t('res.landed', { name: nm(speciesOf(r.fish.speciesId)) })
    case 'short_cast':
      return t('res.short')
    case 'nothing':
      return t('res.nothing')
    case 'too_early':
      return t('res.early', { name })
    case 'too_late':
      return t('res.late', { name })
    case 'bait_gone':
      return t('res.baitGone')
    case 'stripped':
      return t(r.by === 'caiman' ? 'res.caimanBait' : 'res.stripped')
    case 'robbed':
      return t(r.cut ? 'res.robbedCut' : 'res.robbedHead', { by: nm(speciesOf(r.by)).toLowerCase(), name })
    case 'gone':
      return t('res.gone', { name: capital(name) })
    case 'broke':
      return t(r.caiman ? 'res.caimanBroke' : 'res.broke')
    case 'rod_broke':
      return t(r.caiman ? 'res.caimanRodBroke' : 'res.rodBroke')
    case 'caiman_cut':
      return t('res.caimanCut')
    case 'escaped':
      if (r.reason === 'unhooked') return t('res.unhooked')
      if (r.reason === 'stiff') return t('res.stiff')
      if (r.reason === 'thrown') return t('res.thrown')
      return t('res.escaped')
  }
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
