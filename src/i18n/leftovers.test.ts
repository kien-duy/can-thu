/**
 * Kiểm tra sót chuỗi: chữ có dấu tiếng Việt trong src/ui, src/game (và App, báo động) mà nằm ngoài từ điển,
 * ngoài chú thích và ngoài file test thì gần như chắc là chuỗi hiển thị quên tách ra src/i18n/vi.ts.
 * Chữ Việt cố ý giữ (tên game, tên ngôn ngữ, nhãn song ngữ) ghi trong ALLOW.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const DIRS = ['ui', 'game', 'alerts']
const FILES = ['App.tsx', 'main.tsx']
const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i

/** Chuỗi tiếng Việt được phép nằm trong code: không phải chuỗi cần dịch. */
const ALLOW = [
  'Cần Thủ', // tên game, giữ nguyên ở mọi ngôn ngữ
  'Tiếng Việt', // tên ngôn ngữ viết bằng chính nó
  'Ngôn ngữ / Language', // nhãn song ngữ của mục chọn ngôn ngữ
]

/** Bỏ chú thích (/* … *\/, // …, {/* … *\/} trong JSX) nhưng giữ số dòng. */
export function stripComments(src: string): string {
  const keepLines = (m: string) => m.replace(/[^\n]/g, ' ')
  return src
    .replace(/\/\*[\s\S]*?\*\//g, keepLines)
    .split('\n')
    .map((line) => {
      // `//` mở chú thích khi không nằm trong chuỗi (đủ dùng cho code ở đây: URL trong chuỗi không có dấu)
      let quote: string | null = null
      for (let i = 0; i < line.length; i++) {
        const c = line[i]!
        if (quote) {
          if (c === '\\') i++
          else if (c === quote) quote = null
        } else if (c === "'" || c === '"' || c === '`') quote = c
        else if (c === '/' && line[i + 1] === '/') return line.slice(0, i)
      }
      return line
    })
    .join('\n')
}

export function leftovers(src: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = []
  stripComments(src)
    .split('\n')
    .forEach((raw, i) => {
      let text = raw
      for (const a of ALLOW) text = text.split(a).join('')
      if (VI.test(text)) out.push({ line: i + 1, text: raw.trim() })
    })
  return out
}

function files(): string[] {
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f)
      return statSync(p).isDirectory() ? walk(p) : [p]
    })
  return [...DIRS.flatMap((d) => walk(join(ROOT, d))), ...FILES.map((f) => join(ROOT, f))].filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) && !f.endsWith('.worker.ts'))
}

describe('không sót chuỗi tiếng Việt ngoài từ điển', () => {
  it('bộ lọc bắt được chuỗi, bỏ qua chú thích và chữ được phép', () => {
    expect(leftovers("const a = 'Xin chào'")).toHaveLength(1)
    expect(leftovers('<p>Đóng</p>')).toHaveLength(1)
    expect(leftovers("// chú thích\n/* khối\n chú thích */\nconst b = 'ok' // còn chú thích")).toHaveLength(0)
    expect(leftovers("const brand = 'Cần Thủ'")).toHaveLength(0)
    expect(leftovers("const u = 'https://x.y' // sau URL là chú thích có dấu")).toHaveLength(0)
  })

  it(`src/{${DIRS.join(',')}} và ${FILES.join(', ')} không còn chuỗi hiển thị tiếng Việt`, () => {
    const found = files().flatMap((f) => leftovers(readFileSync(f, 'utf8')).map((l) => `${relative(ROOT, f)}:${l.line}: ${l.text}`))
    expect(found, 'chuyển các chuỗi này vào src/i18n/vi.ts và en.ts').toEqual([])
  })
})
