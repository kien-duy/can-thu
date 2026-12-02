// Báo động lúc cá vờn mồi và lúc cá cắn: hai tiếng khác hẳn nhau (tones.ts), phát cả khi đang nhìn game lẫn khi ở
// tab khác. Ở tab/ứng dụng khác thì thêm: đổi tiêu đề tab và thông báo hệ thống nếu người chơi đã cho phép (xin quyền
// sau con cá đầu tiên, không xin lúc mở game).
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

  schedule(events: { at: number; kind: AlertKind }[]) {
    this.worker?.postMessage({ type: 'schedule', events } satisfies ToAlertWorker)
  }

  clear() {
    this.worker?.postMessage({ type: 'clear' } satisfies ToAlertWorker)
    this.clearTitle()
  }

  private fire(kind: AlertKind) {
    this.play(kind)
    if (!document.hidden) return
    this.pending++
    document.title = kind === 'nibble' ? t('alert.tabNibble', { loc: this.locationName() }) : t('alert.tabBite', { brand: BASE_TITLE })
    if (this.notify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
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
