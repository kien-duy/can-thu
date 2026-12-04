/** Cài đặt riêng máy này (localStorage `can-thu:prefs`). Hàm thuần để test được ngoài trình duyệt. */
import { detectLang, type Lang, LANGS, t } from '../i18n'

export type Quality = 'low' | 'medium' | 'high'

/** Kiểu kéo cá: 'keys' = giữ nút/Space để ghì, A/D để dòng; 'drag' = giữ chuột/ngón tay để ghì, rê ngang để dòng. */
export type FightStyle = 'keys' | 'drag'

/** Cảnh câu khi không ở chế độ văn phòng: '3d' = cảnh WebGL; '2d' = mặt cắt nhìn ngang bờ, vẽ bằng SVG, không tải 3D. */
export type SceneKind = '3d' | '2d'

export interface Prefs {
  quality: Quality
  floatSize: 's' | 'm' | 'l'
  sound: boolean
  /** góc rộng: camera lùi xa nhìn toàn cảnh hồ */
  wide: boolean
  xray: boolean
  fightStyle: FightStyle
  scene: SceneKind
  /** ngôn ngữ giao diện; chưa lưu thì theo navigator.language (vi* → vi, còn lại → en) */
  lang: Lang
  /** giữ màn hình sáng trong lúc đang có ca câu (Screen Wake Lock); mặc định bật trên điện thoại */
  keepAwake: boolean
  /** tự mở cửa sổ nổi (game/pip.ts) khi đổi sang tab khác, nếu trình duyệt cho; chỉ có trên Chrome/Edge máy tính */
  pipAuto: boolean
}

export const DEFAULT_PREFS: Prefs = { quality: 'medium', floatSize: 'm', sound: true, wide: false, xray: false, fightStyle: 'keys', scene: '3d', lang: 'vi', keepAwake: false, pipAuto: true }

const pick = <T>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback)

/** Những gì biết về máy lúc mở game, để chọn mặc định hợp máy. Thiếu thông tin nào thì coi như không biết. */
export interface DeviceInfo {
  /** `(pointer: coarse)`: màn hình cảm ứng là cách trỏ chính (điện thoại, máy tính bảng) */
  coarse: boolean
  /** navigator.hardwareConcurrency */
  cores?: number
  /** navigator.deviceMemory (GB, chỉ Chrome Android có) */
  memoryGb?: number
  /** navigator.language: chọn ngôn ngữ mặc định */
  language?: string
}

/** Máy cảm ứng yếu: ít nhân hoặc ít RAM. Dùng để mặc định mặt cắt 2D thay cho cảnh 3D. */
export function isWeakTouchDevice(d: DeviceInfo): boolean {
  if (!d.coarse) return false
  return (d.cores !== undefined && d.cores <= 4) || (d.memoryGb !== undefined && d.memoryGb <= 3)
}

/**
 * Mặc định theo máy, chỉ dùng cho mục người chơi chưa từng lưu (lựa chọn đã lưu luôn thắng):
 * - máy cảm ứng: kéo cá bằng cách rê ngón tay (không có phím Space, A/D);
 * - máy cảm ứng yếu: mặt cắt 2D và đồ hoạ thấp (nhẹ máy, đỡ nóng, đỡ tốn pin).
 */
export function deviceDefaults(d: DeviceInfo): Prefs {
  const p: Prefs = { ...DEFAULT_PREFS, lang: detectLang(d.language) }
  if (d.coarse) {
    p.fightStyle = 'drag'
    p.keepAwake = true // điện thoại: màn hình tự tắt sau 30 s – 1 phút, lỡ cá cắn
  }
  if (isWeakTouchDevice(d)) {
    p.scene = '2d'
    p.quality = 'low'
  }
  return p
}

/** Lời giải thích mặc định theo máy, hiện trong Cài đặt. Máy không cảm ứng thì không có gì để giải thích. */
export function deviceNote(d: DeviceInfo): string | null {
  if (!d.coarse) return null
  const parts = [t('device.touch')]
  if (isWeakTouchDevice(d)) {
    const spec = [d.cores !== undefined && d.cores <= 4 ? t('device.cores', { n: d.cores }) : null, d.memoryGb !== undefined && d.memoryGb <= 3 ? t('device.ram', { n: d.memoryGb }) : null].filter(Boolean).join(', ')
    parts.push(t('device.weak', { spec }))
  }
  parts.push(t('device.kept'))
  return parts.join(' ')
}

/** Đọc thông tin máy trong trình duyệt (ngoài trình duyệt, ví dụ trong unit test, trả về máy để bàn). */
export function readDevice(): DeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return { coarse: false }
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    coarse,
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
    language: nav.language,
  }
}

/**
 * Đọc bản lưu: thiếu hoặc sai giá trị nào thì lấy mặc định của giá trị đó (bản lưu cũ chưa có kiểu kéo cá, chưa có mặt cắt 2D).
 * `defaults`: mặc định theo máy (deviceDefaults); bỏ trống là mặc định chung.
 */
export function parsePrefs(raw: unknown, defaults: Prefs = DEFAULT_PREFS): Prefs {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const d = defaults
  return {
    quality: pick(r.quality, ['low', 'medium', 'high'] as const, d.quality),
    floatSize: pick(r.floatSize, ['s', 'm', 'l'] as const, d.floatSize),
    sound: pick(r.sound, [true, false], d.sound),
    wide: pick(r.wide, [true, false], d.wide),
    xray: pick(r.xray, [true, false], d.xray),
    fightStyle: pick(r.fightStyle, ['keys', 'drag'] as const, d.fightStyle),
    scene: pick(r.scene, ['3d', '2d'] as const, d.scene),
    lang: pick(r.lang, LANGS, d.lang),
    keepAwake: pick(r.keepAwake, [true, false], d.keepAwake),
    pipAuto: pick(r.pipAuto, [true, false], d.pipAuto),
  }
}
