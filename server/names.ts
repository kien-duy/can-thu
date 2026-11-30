// Tên hiện trên bảng xếp hạng: kiểm tra độ dài, ký tự, từ tục, và khoá so trùng.
// Cố ý đơn giản: một danh sách chặn nhỏ tiếng Việt và tiếng Anh, so sau khi bỏ dấu và đổi số giống chữ (0→o, 1→i...).
// Không bắt được hết, nhưng chặn được những tên thô lộ liễu nhất. Người chơi khác báo thì xử lý tay.

export const NAME_MIN = 3
export const NAME_MAX = 24

/** Chữ (mọi ngôn ngữ, kể cả dấu tiếng Việt), số, khoảng trắng, gạch dưới, gạch ngang, chấm. */
const ALLOWED = /^[\p{L}\p{M}\p{N} _.-]+$/u

/**
 * Từ chặn khi đứng thành một từ riêng (sau khi bỏ dấu). Tiếng Việt bỏ dấu trùng nhiều từ thường
 * ("lon", "du", "cac"...) nên chỉ chặn khi cả từ khớp, hoặc khi viết liền thành cụm rõ nghĩa ở danh sách dưới.
 */
const BLOCKED_WORDS = [
  // tiếng Việt
  // (không chặn "lon", "buoi", "cac", "du", "deo", "diem" đứng riêng: bỏ dấu thì trùng "lớn", "buổi", "các", "du", "đeo", "điểm")
  'loz', 'cak', 'dit', 'djt', 'dm', 'dmm', 'dcm', 'dkm', 'vcl', 'vkl', 'vl', 'clm', 'cmm', 'cl',
  // tiếng Anh
  'ass', 'fag', 'fags', 'tits', 'nig', 'kkk', 'nazi', 'rape', 'sex',
]

/** Chặn khi xuất hiện ở bất kỳ đâu trong tên đã bỏ dấu và bỏ khoảng trắng. */
// (không có "ngulon", "oclon": trùng "Ngư lớn", "Ốc lớn")
const BLOCKED_ANYWHERE = [
  // tiếng Việt, viết liền
  'ditme', 'ditmay', 'ditcon', 'dumay', 'duma', 'dume', 'concac', 'cailon', 'occho', 'thangcho', 'dimemay', 'dmmay', 'vailon', 'vailoz',
  // tiếng Anh
  'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard', 'asshole', 'bastard', 'penis', 'vagina', 'porn', 'hitler', 'rapist', 'motherf',
  // giả làm người quản lý game
  'admin', 'moderator', 'quantri', 'canthuofficial',
]

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' }

/**
 * Bỏ dấu tiếng Việt (kể cả đ), chữ thường; trong từ có chữ thì đổi số và ký hiệu giống chữ ("fu0k" → "fuok").
 * Từ chỉ toàn số ("4551" trong "Cần thủ 4551") để nguyên, không thì tên tự động có khi bị chặn nhầm.
 */
export function foldName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .split(/([ _.-]+)/)
    .map((w) => (/[a-z]/.test(w) ? w.replace(/[0-9@$!]/g, (c) => LEET[c] ?? c) : w))
    .join('')
}

/** Gọn tên người chơi gõ: chuẩn Unicode NFC, bỏ khoảng trắng đầu cuối, gộp khoảng trắng giữa. */
export function cleanName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ')
}

/** Khoá so trùng: không phân biệt hoa thường ("Cần Thủ" trùng "cần thủ"), giữ dấu ("Cá" khác "Ca"). */
export function nameKey(name: string): string {
  return cleanName(name).toLocaleLowerCase('vi')
}

export type NameProblem = 'name_length' | 'name_chars' | 'name_blocked'

/** null = dùng được (chưa xét trùng tên, việc đó cần DB). */
export function nameProblem(raw: string): NameProblem | null {
  const name = cleanName(raw)
  const len = [...name].length
  if (len < NAME_MIN || len > NAME_MAX) return 'name_length'
  if (!ALLOWED.test(name) || !/\p{L}/u.test(name)) return 'name_chars'
  const folded = foldName(name)
  const words = folded.split(/[^a-z]+/).filter(Boolean)
  if (words.some((w) => BLOCKED_WORDS.includes(w))) return 'name_blocked'
  const compact = words.join('')
  // chữ lặp ("fuuuck") gộp lại một chữ trước khi so
  const squeezed = compact.replace(/(.)\1+/g, '$1')
  if (BLOCKED_ANYWHERE.some((b) => compact.includes(b) || squeezed.includes(b.replace(/(.)\1+/g, '$1')))) return 'name_blocked'
  return null
}

/** Tên tự động cho khách: "Cần thủ 4821". Trùng thì gọi lại (số ngẫu nhiên khác), lần thứ 4 trở đi thêm chữ số. */
export function guestName(attempt = 0, rand: () => number = Math.random): string {
  const digits = attempt < 4 ? 4 : 6
  const n = Math.floor(10 ** (digits - 1) + rand() * 9 * 10 ** (digits - 1))
  return `Cần thủ ${n}`
}
