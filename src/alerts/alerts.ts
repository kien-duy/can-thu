// Báo động lúc cá vờn mồi, lúc cá cắn và lúc kẻ trộm cá mò tới thùng: ba tiếng khác hẳn nhau (tones.ts), phát cả khi đang nhìn game lẫn khi ở
// tab khác. Ở tab/ứng dụng khác thì thêm: đổi tiêu đề tab và thông báo hệ thống nếu người chơi đã cho phép (xin quyền
// sau con cá đầu tiên, không xin lúc mở game). Cửa sổ nổi (game/pip.ts) đang mở thì không gửi thông báo hệ thống.
// Timer nằm trong worker; tin nhắn từ worker tới trang không bị bóp như timer nên thông báo gửi từ trang.
import { t } from '../i18n'
import { showNotice } from '../pwa/register'
import type { AlertKind, FromAlertWorker, ToAlertWorker } from './timer.worker'
import { toneFor } from './tones'

/** Tên game giữ nguyên ở mọi ngôn ngữ. */
const BASE_TITLE = t('brand')

export class Alerts {
  private worker: Worker | undefined
  private audio: AudioContext | undefined
  private pending = 0
  private notify = typeof Notification !== 'undefined' && Notification.permission === 'granted'

  constructor(private readonly locationName: () => string) {
    try {
      this.worker = new Worker(new URL('./timer.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (ev: MessageEvent<FromAlertWorker>) => this.fire(ev.data.kind)
    } catch {
      this.worker = undefined // không có worker: vẫn chơi được khi tab đang mở
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.clearTitle()
    })
  }

  /** Gọi trong một cử chỉ người dùng (click, phím) để trình duyệt cho phép phát âm thanh về sau. */
  unlockAudio() {
    try {
      this.audio ??= new AudioContext()
      void this.audio.resume().catch(() => undefined)
    } catch {
      this.audio = undefined
    }
  }

  private sound = true

  setSound(on: boolean) {
    this.sound = on
  }

  setNotify(on: boolean) {
    this.notify = on
  }

  /** cửa sổ nổi đang mở: người chơi thấy phao ở đó, nên không gửi thông báo hệ thống (khỏi báo hai lần); vẫn phát tiếng */
  private pip = false

  setPip(on: boolean) {
    this.pip = on
  }

  /** báo động của lượt câu (vờn, cắn) và của kẻ trộm cá giữ riêng, gửi gộp cho worker: hẹn cái này không xoá cái kia */
  private bites: { at: number; kind: AlertKind }[] = []
  private thieves: { at: number; kind: AlertKind }[] = []
  /** tên kẻ trộm đang tới (tiêu đề tab, thông báo), store đặt trước khi hẹn */
  private thiefName = ''
  /** gọi mỗi lần worker báo (store dùng để xử lý kẻ trộm ngay cả khi tab ẩn, vòng lặp bị bóp) */
  onFire?: (kind: AlertKind) => void

  schedule(events: { at: number; kind: AlertKind }[]) {
    this.bites = events
    this.post()
  }

  clear() {
    this.bites = []
    this.post()
    this.clearTitle()
  }

  /** Hẹn tiếng còi kẻ trộm cá (đợt kế tiếp); `name` vd. "Mèo hoang". Mảng rỗng = huỷ. */
  scheduleThieves(events: { at: number }[], name = this.thiefName) {
    this.thiefName = name
    this.thieves = events.map((e) => ({ at: e.at, kind: 'thief' as const }))
    this.post()
  }

  private post() {
    const now = Date.now()
    const events = [...this.bites, ...this.thieves].filter((e) => e.at > now)
    this.worker?.postMessage((events.length > 0 ? { type: 'schedule', events } : { type: 'clear' }) satisfies ToAlertWorker)
  }

  private fire(kind: AlertKind) {
    this.play(kind)
    this.onFire?.(kind)
    if (!document.hidden) return
    this.pending++
    if (kind === 'thief') return this.notice(t('alert.tabThief', { who: this.thiefName }), t('alert.thief', { who: this.thiefName }), t('alert.thiefBody'), 'can-thu-thief')
    document.title = kind === 'nibble' ? t('alert.tabNibble', { loc: this.locationName() }) : t('alert.tabBite', { brand: BASE_TITLE })
    if (this.notify && !this.pip && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      // qua service worker nếu có (Chrome Android không cho `new Notification` trong trang), không thì cách cũ
      void showNotice(
        kind === 'nibble' ? t('alert.nibble') : t('alert.bite'),
        {
          body: kind === 'nibble' ? t('alert.nibbleBody', { loc: this.locationName() }) : t('alert.biteBody'),
          tag: 'can-thu-bite',
          silent: true,
          icon: '/icons/icon-192.png',
        },
        () => window.focus(),
      ).catch(() => {
        /* không gửi được thông báo: vẫn còn tiêu đề tab và âm thanh */
      })
    }
  }

  /** Đổi tiêu đề tab và gửi thông báo hệ thống (nếu đã cho phép). */
  private notice(title: string, head: string, body: string, tag: string) {
    document.title = title
    if (!this.notify || this.pip || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    void showNotice(head, { body, tag, silent: true, icon: '/icons/icon-192.png' }, () => window.focus()).catch(() => undefined)
  }

  private clearTitle() {
    this.pending = 0
    document.title = BASE_TITLE
  }

  private out: AudioNode | undefined

  /** Bộ nén trước loa: tiếng báo to mà không rè khi các nốt chồng lên nhau. */
  private output(a: AudioContext): AudioNode {
    if (!this.out) {
      const comp = a.createDynamicsCompressor()
      comp.threshold.value = -10
      comp.knee.value = 6
      comp.ratio.value = 6
      comp.attack.value = 0.002
      comp.release.value = 0.12
      comp.connect(a.destination)
      this.out = comp
    }
    return this.out
  }

  private play(kind: AlertKind) {
    const a = this.audio
    if (!this.sound || !a || a.state !== 'running') return
    const out = this.output(a)
    const t0 = a.currentTime + 0.01
    for (const n of toneFor(kind)) {
      const osc = a.createOscillator()
      const gain = a.createGain()
      osc.type = n.type
      osc.frequency.setValueAtTime(n.freq, t0 + n.at)
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t0 + n.at + n.dur)
      gain.gain.setValueAtTime(0.0001, t0 + n.at)
      gain.gain.exponentialRampToValueAtTime(n.gain, t0 + n.at + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur)
      osc.connect(gain).connect(out)
      osc.start(t0 + n.at)
      osc.stop(t0 + n.at + n.dur + 0.02)
    }
  }
}
