// Giữ màn hình sáng trong lúc đang có ca câu (Screen Wake Lock API). Trình duyệt tự nhả khoá khi trang bị ẩn (chuyển
// ứng dụng, khoá máy), nên mỗi lần trang hiện lại thì xin lại nếu vẫn còn cần. Máy không hỗ trợ thì không làm gì.

/** Có nên giữ màn hình sáng lúc này không: bật trong Cài đặt, đang có ca câu, trang đang hiện. Hàm thuần để test. */
export function wantAwake(s: { keepAwake: boolean; shiftOn: boolean; visible: boolean }): boolean {
  return s.keepAwake && s.shiftOn && s.visible
}

type Sentinel = { released: boolean; release(): Promise<void>; addEventListener(type: 'release', fn: () => void): void }
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> }

export function wakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator
}

export class ScreenAwake {
  private sentinel: Sentinel | null = null
  private pending = false
  private want = false

  constructor(private readonly api: WakeLockApi | undefined = wakeLockSupported() ? (navigator as unknown as { wakeLock: WakeLockApi }).wakeLock : undefined) {}

  /** Gọi mỗi khi điều kiện đổi (cài đặt, ca câu, trang ẩn/hiện). */
  set(want: boolean) {
    this.want = want
    if (want) void this.acquire()
    else void this.release()
  }

  get held(): boolean {
    return !!this.sentinel && !this.sentinel.released
  }

  private async acquire() {
    if (!this.api || this.held || this.pending) return
    this.pending = true
    try {
      const s = await this.api.request('screen')
      s.addEventListener('release', () => {
        if (this.sentinel === s) this.sentinel = null
      })
      this.sentinel = s
      if (!this.want) await this.release() // điều kiện đổi trong lúc chờ
    } catch {
      // bị từ chối (trang chưa hiện, chế độ tiết kiệm pin): lần đổi điều kiện sau thử lại
    } finally {
      this.pending = false
    }
  }

  private async release() {
    const s = this.sentinel
    this.sentinel = null
    if (s && !s.released) await s.release().catch(() => undefined)
  }
}
