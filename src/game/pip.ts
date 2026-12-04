// Cửa sổ nổi (Document Picture-in-Picture, Chrome/Edge máy tính): một cửa sổ nhỏ nằm trên mọi cửa sổ khác, để người
// chơi đang làm việc ở ứng dụng khác liếc là biết có cá không và bấm Giật ngay ở đó (góp ý chủ dự án 2026-12-04).
// Safari, Firefox, điện thoại không có API này: nút mở bị ẩn, tiếng báo và thông báo hệ thống như cũ.
// Phần trên là hàm thuần (chọn trạng thái hiển thị theo pha) để test ngoài trình duyệt; phần dưới đụng tới DOM.
import type { Phase, WaitStatus } from '../sim/game'

/** Trạng thái hiển thị trong cửa sổ nổi: quyết định dòng chữ, màu nền và nút chính. */
export type PipStatus =
  | 'noShift' // chưa vào ca (đang ở màn chọn chỗ)
  | 'over' // hết ca, đang hiện tờ tổng kết
  | 'noBait' // chờ quăng mà hết mồi
  | 'ready' // chờ quăng
  | 'charging' // đang giữ lấy đà
  | 'sinking' // mồi đang chìm
  | 'quiet' // phao đứng yên
  | 'nibbling' // cá đang vờn mồi (cả lúc phao trả về giữa hai đợt)
  | 'strike' // cửa sổ giật: GIẬT!
  | 'fighting' // đang kéo
  | 'caiman' // mắc phải cá sấu: nút chính thành "Cắt dây"
  | 'landable' // cá đuối, vớt
  | 'result' // hết lượt (câu được, hụt...), chờ "Câu tiếp"

export interface PipInput {
  shiftOn: boolean
  shiftOver: boolean
  phase: Phase
  wait: WaitStatus | undefined
  hasBait: boolean
  /** hồ báo kiểu 'wild' (Sông Amazon): cửa sổ giật hiện như cá đang vờn, không "GIẬT!" (game/hints.ts waitCue) */
  wild?: boolean
  /** đang mắc phải cá sấu (FightState.hookedCaiman) */
  caiman?: boolean
}

export function pipStatus(s: PipInput): PipStatus {
  if (s.shiftOver) return 'over'
  // trận kéo dở dang vẫn kéo tiếp dù ca vừa hết giờ (store đợi xong trận mới tổng kết)
  if (s.phase === 'fighting') return s.caiman ? 'caiman' : 'fighting'
  if (s.phase === 'landable') return 'landable'
  if (!s.shiftOn) return 'noShift'
  switch (s.phase) {
    case 'ready':
      return s.hasBait ? 'ready' : 'noBait'
    case 'charging':
      return 'charging'
    case 'sinking':
      return 'sinking'
    case 'waiting':
      if (s.wait === 'window' && !s.wild) return 'strike'
      if (s.wait === 'nibbling' || s.wait === 'after' || s.wait === 'window') return 'nibbling'
      return 'quiet'
    case 'result':
      return 'result'
  }
}

/** Nền nổi bật cho dòng trạng thái: 'alert' = phải bấm ngay (GIẬT!, vớt), 'warn' = có chuyện (cá vờn, hết mồi). */
export function pipTone(st: PipStatus): 'alert' | 'warn' | 'calm' {
  if (st === 'strike' || st === 'landable' || st === 'caiman') return 'alert'
  if (st === 'nibbling' || st === 'noBait' || st === 'over') return 'warn'
  return 'calm'
}

/** Nút chính có bấm được trong cửa sổ nổi không (chưa vào ca, hết ca thì phải về game). */
export const pipCanAct = (st: PipStatus) => st !== 'noShift' && st !== 'over'

// ---------------------------------------------------------------- trình duyệt

interface DocumentPip {
  requestWindow(opts?: { width?: number; height?: number }): Promise<Window>
  readonly window: Window | null
}

/** Kích thước lúc mở (px CSS); người chơi kéo to nhỏ được, Chrome nhớ cỡ đã kéo cho lần sau. */
export const PIP_SIZE = { width: 320, height: 260 } as const

const api = (): DocumentPip | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { documentPictureInPicture?: DocumentPip }).documentPictureInPicture)

export function pipSupported(): boolean {
  return !!api()
}

let current: Window | null = null
let stopStyles: (() => void) | undefined

export const pipWindow = (): Window | null => (current && !current.closed ? current : null)

/**
 * Chép mọi `<style>` và `<link rel=stylesheet>` của trang sang cửa sổ nổi (Vite dev chèn `<style>`, bản build dùng
 * `<link>`); trang thêm, đổi stylesheet sau đó (HMR, CSS của phần tải lười) thì chép lại.
 */
function syncStyles(target: Document): () => void {
  const copy = () => {
    for (const el of target.head.querySelectorAll('[data-pip-copy]')) el.remove()
    for (const el of document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]')) {
      let node: HTMLElement
      if (el instanceof HTMLLinkElement) {
        const link = target.createElement('link')
        link.rel = 'stylesheet'
        link.href = el.href // đường dẫn tuyệt đối: tài liệu của cửa sổ nổi không có cùng địa chỉ gốc
        if (el.media) link.media = el.media
        node = link
      } else {
        const style = target.createElement('style')
        style.textContent = el.textContent
        if (el.media) style.media = el.media
        node = style
      }
      node.setAttribute('data-pip-copy', '')
      target.head.append(node)
    }
  }
  copy()
  let queued = false
  const mo = new MutationObserver(() => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      copy()
    })
  })
  mo.observe(document.head, { childList: true, subtree: true, characterData: true })
  return () => mo.disconnect()
}

/** Chủ đề sáng/tối, ngôn ngữ, tiêu đề giống trang chính. */
function syncLook(target: Document) {
  const root = document.documentElement
  const theme = root.getAttribute('data-theme')
  if (theme) target.documentElement.setAttribute('data-theme', theme)
  else target.documentElement.removeAttribute('data-theme')
  target.documentElement.lang = root.lang
  target.documentElement.style.colorScheme = getComputedStyle(root).colorScheme || 'light dark'
  target.title = document.title
}

/**
 * Mở cửa sổ nổi. Phải gọi trong một cử chỉ người dùng (bấm nút) hoặc trong action "enterpictureinpicture" của Media
 * Session. Đã mở thì trả về cửa sổ đang có. `onClose` chạy một lần khi cửa sổ bị đóng (người chơi bấm ×, closePip).
 * Trình duyệt không hỗ trợ hay từ chối thì trả về null.
 */
export async function openPip(onClose: () => void): Promise<Window | null> {
  const open = pipWindow()
  if (open) return open
  const pip = api()
  if (!pip) return null
  let win: Window
  try {
    win = await pip.requestWindow({ ...PIP_SIZE })
  } catch {
    return null // không có cử chỉ người dùng, trang trong iframe...
  }
  current = win
  syncLook(win.document)
  stopStyles?.()
  stopStyles = syncStyles(win.document)
  win.addEventListener(
    'pagehide',
    () => {
      if (current !== win) return
      current = null
      stopStyles?.()
      stopStyles = undefined
      onClose()
    },
    { once: true },
  )
  return win
}

export function closePip() {
  pipWindow()?.close()
}

type MediaSessionLoose = { setActionHandler(action: string, handler: (() => void) | null): void }

/**
 * Tự mở cửa sổ nổi khi người chơi đổi tab (Chrome "auto picture-in-picture"): Chrome chỉ gọi action này khi trang đủ
 * điều kiện, nên không hứa gì trong chữ hiển thị. Trình duyệt không biết action này thì setActionHandler ném lỗi: bỏ qua.
 * `handler` null = gỡ.
 */
export function setAutoPip(handler: (() => void) | null) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  try {
    ;(navigator.mediaSession as unknown as MediaSessionLoose).setActionHandler('enterpictureinpicture', handler)
  } catch {
    /* trình duyệt không có action này */
  }
}
