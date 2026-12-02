/**
 * Lỗi từ server và từ kho dữ liệu, viết cho người đọc. Server trả mã lỗi (`error.code`); client tự dịch mã,
 * không hiện câu tiếng Việt server gửi kèm. Mã lạ thì nói chung chung, bảo thử lại sau, kèm mã nhỏ ở cuối để dễ báo lỗi.
 */
import { DICTS, getLang, t } from './core'

const tAny = t as (key: string) => string

/** Lấy mã lỗi của một lỗi bất kỳ (ApiError, NeedsServerError, LocalOnlyError, lỗi mạng của fetch). */
export function errorCode(e: unknown): string | undefined {
  if (e && typeof e === 'object' && 'code' in e && typeof (e as { code: unknown }).code === 'string') return (e as { code: string }).code
  // fetch() mất mạng: TypeError "Failed to fetch" / "Load failed" / "NetworkError..."
  if (e instanceof TypeError) return 'network'
  // localStorage đầy (bản lưu, hàng đợi gửi server)
  if (typeof DOMException !== 'undefined' && e instanceof DOMException && e.name === 'QuotaExceededError') return 'storage_full'
  return undefined
}

/** Câu báo lỗi theo ngôn ngữ đang dùng. */
export function errorText(e: unknown): string {
  const code = errorCode(e)
  if (code) {
    const key = `apierr.${code}`
    if (key in DICTS[getLang()]) return tAny(key)
    const http = /^http_(\d+)$/.exec(code)
    if (http) return t('apierr.http', { status: http[1]! })
    return t('apierr.unknown', { code })
  }
  // lỗi không có mã: chỉ ghi tên lỗi (vd. SyntaxError), không dán cả câu tiếng Anh của trình duyệt vào thông báo
  const name = e instanceof Error ? e.name : String(e)
  return t('apierr.unknown', { code: name.slice(0, 40) })
}
