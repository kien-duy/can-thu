/**
 * Danh sách file service worker cần lưu sẵn: bắt đầu từ index.html, lần theo mọi tên file build được nhắc tới
 * trong nội dung (thẻ script, CSS, import động của cảnh 3D, worker báo động...). Trang đo spike.html và file
 * chỉ nó dùng không bị kéo theo. Hàm thuần: plugin scripts/pwa-plugin.ts đưa nội dung bundle vào.
 */
export function precacheList(files: Record<string, string>, entry = 'index.html', skip: string[] = ['sw.js']): string[] {
  const names = Object.keys(files).filter((f) => !skip.includes(f))
  const base = (f: string) => f.slice(f.lastIndexOf('/') + 1)
  // tên file phải đứng riêng: "icon.svg" không được khớp vào giữa "favicon.svg"
  const mentions = (text: string, name: string) => {
    for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) if (i === 0 || !/[\w.-]/.test(text[i - 1]!)) return true
    return false
  }
  const seen = new Set<string>([entry])
  const queue = [entry]
  while (queue.length) {
    const text = files[queue.shift()!] ?? ''
    for (const f of names) {
      if (!seen.has(f) && mentions(text, base(f))) {
        seen.add(f)
        queue.push(f)
      }
    }
  }
  return [...seen].sort().map((f) => `/${f}`)
}
