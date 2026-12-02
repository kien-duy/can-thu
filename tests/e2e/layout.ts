import { expect, type Page } from '@playwright/test'

/**
 * Kiểm bố cục mà kiểm "chữ tràn khỏi hộp" (expectNoOverflow, expectFits) không thấy: nhãn xuống dòng, chữ gãy giữa
 * một từ, và hai phần tử cạnh nhau đè lên nhau. Lỗi gốc: thanh vị mồi ở Chuẩn bị → Mồi dùng cột nhãn 22 px của thanh
 * đo trên HUD, "Thơm ngọt" xuống hai dòng và chữ lấn sang thanh bên cạnh (hộp của nhãn vẫn 22 px, nên đo hộp không thấy).
 *
 * Hộp của một phần tử ở đây = hộp CSS gộp với hộp của chữ bên trong (Range.getClientRects), nên chữ lòi ra ngoài
 * hộp của nó mà đè lên phần tử bên cạnh vẫn bị bắt. Chỉ đo phần tử đang hiện (có kích thước, không ẩn).
 */

export interface LayoutRules {
  /**
   * selector → số dòng tối đa của chữ trong mỗi phần tử khớp (thường là 1: nhãn, chữ trên nút, tên tab).
   * Mặc định cũng bắt chữ gãy giữa từ (một từ nằm trên hai dòng) ở mọi phần tử được đo.
   */
  lines?: Record<string, number>
  /**
   * selector của các khung: trong mỗi khung, các phần tử con trực tiếp (đang hiện) không được đè lên nhau.
   * Dùng cho hàng nhãn + thanh, lưới thẻ, hàng nút. Phần tử con `display: contents` thì xét con của nó.
   */
  apart?: string[]
}

/** Mọi lỗi bố cục theo `rules`, mỗi lỗi một dòng chữ (rỗng = gọn gàng). */
export async function layoutProblems(page: Page, rules: LayoutRules): Promise<string[]> {
  return page.evaluate(
    ({ lines, apart }) => {
      const bad: string[] = []
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0
      }
      const name = (el: Element) => {
        const id = el.getAttribute('data-testid')
        const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''
        const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
        return `${el.tagName.toLowerCase()}${id ? `[data-testid=${id}]` : cls} "${text}"`
      }
      /** Các dòng chữ: gom hộp của từng đoạn chữ theo mép trên (lệch dưới nửa cỡ chữ coi là một dòng). */
      const textRects = (el: Element) => {
        // chỉ các nút chữ (Range trên cả phần tử thì trả cả hộp của phần tử con, vd. nút −/+ cao 44 px); bỏ chữ ẩn
        const out: DOMRect[] = []
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const p = n.parentElement
          if (!n.textContent?.trim() || !p || p.closest('.sr-only, [hidden]') || !shown(p)) continue
          const range = document.createRange()
          range.selectNodeContents(n)
          out.push(...Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5))
        }
        return out
      }
      const lineCount = (el: Element) => {
        const rects = textRects(el)
        const half = parseFloat(getComputedStyle(el).fontSize) / 2
        const tops: number[] = []
        for (const r of rects.sort((a, b) => a.top - b.top)) if (!tops.some((t) => Math.abs(t - r.top) < half)) tops.push(r.top)
        return tops.length
      }
      /** Từ nào nằm trên hai dòng (gãy giữa từ, vd. "Thà/nh tích"): Range của từng từ có hai hộp ở hai mép trên khác nhau. */
      const brokenWords = (el: Element) => {
        const out: string[] = []
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const s = n.textContent ?? ''
          const half = parseFloat(getComputedStyle(n.parentElement!).fontSize) / 2
          for (const m of s.matchAll(/\S{2,}/g)) {
            const r = document.createRange()
            r.setStart(n, m.index)
            r.setEnd(n, m.index + m[0].length)
            const tops = Array.from(r.getClientRects())
              .filter((x) => x.width > 0.5)
              .map((x) => x.top)
            if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > half) out.push(m[0])
          }
        }
        return out
      }
      const where = `${innerWidth}×${innerHeight}`
      for (const [sel, max] of Object.entries(lines)) {
        const els = Array.from(document.querySelectorAll(sel)).filter(shown)
        if (!els.length) bad.push(`không thấy ${sel}`)
        for (const el of els) {
          const n = lineCount(el)
          if (n > max) bad.push(`${name(el)} xuống ${n} dòng (tối đa ${max}) ở ${where}`)
          for (const w of brokenWords(el)) bad.push(`${name(el)} gãy giữa từ "${w}" ở ${where}`)
        }
      }
      /** Hộp CSS gộp với hộp chữ: chữ lòi khỏi hộp mà đè lên phần tử bên cạnh vẫn bị bắt. */
      const extent = (el: Element) => {
        const b = el.getBoundingClientRect()
        let [l, t, r, btm] = [b.left, b.top, b.right, b.bottom]
        for (const x of textRects(el)) {
          l = Math.min(l, x.left)
          t = Math.min(t, x.top)
          r = Math.max(r, x.right)
          btm = Math.max(btm, x.bottom)
        }
        return { l, t, r, b: btm }
      }
      const kids = (el: Element): Element[] =>
        Array.from(el.children).flatMap((c) => (getComputedStyle(c).display === 'contents' ? kids(c) : shown(c) && getComputedStyle(c).position !== 'absolute' ? [c] : []))
      for (const sel of apart) {
        const boxes = Array.from(document.querySelectorAll(sel)).filter((e) => shown(e) || getComputedStyle(e).display === 'contents')
        if (!boxes.length) bad.push(`không thấy ${sel}`)
        for (const box of boxes) {
          const cs = kids(box)
          const ex = cs.map(extent)
          for (let i = 0; i < cs.length; i++)
            for (let j = i + 1; j < cs.length; j++) {
              const a = ex[i]!
              const c = ex[j]!
              const w = Math.min(a.r, c.r) - Math.max(a.l, c.l)
              const h = Math.min(a.b, c.b) - Math.max(a.t, c.t)
              if (w > 1 && h > 1) bad.push(`${name(cs[i]!)} đè lên ${name(cs[j]!)} (${Math.round(w)}×${Math.round(h)} px) trong ${sel} ở ${where}`)
            }
        }
      }
      return bad
    },
    { lines: rules.lines ?? {}, apart: rules.apart ?? [] },
  )
}

export async function expectTidy(page: Page, rules: LayoutRules) {
  expect(await layoutProblems(page, rules), 'bố cục: xuống dòng, gãy chữ hoặc đè nhau').toEqual([])
}
