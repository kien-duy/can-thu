// Plugin Vite cho PWA (chỉ lúc build): điền mã bản build và danh sách file cần lưu sẵn vào sw.js.
// Không dùng vite-plugin-pwa: bản hiện tại chưa ghi hỗ trợ Vite 8, và việc cần làm ở đây chỉ vài chục dòng.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { Plugin } from 'vite'
import { precacheList } from '../src/pwa/precache.ts'

const TEXT = /\.(html|js|css|json|webmanifest|svg|txt)$/

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]))
}

export function pwaPlugin(): Plugin {
  let publicDir = ''
  return {
    name: 'can-thu-pwa',
    apply: 'build',
    enforce: 'post',
    configResolved(c) {
      publicDir = c.publicDir
    },
    // sau plugin HTML của Vite: lúc đó index.html mới có thẻ script, CSS với tên file thật
    generateBundle: {
      order: 'post',
      handler(_opts, bundle) {
        const sw = bundle['sw.js']
        if (!sw || sw.type !== 'chunk') throw new Error('can-thu-pwa: không thấy sw.js trong bản build (xem build.rolldownOptions trong vite.config.ts)')
        if (/(^|[;}\n])\s*(import|export)[\s{*]/.test(sw.code)) throw new Error('can-thu-pwa: sw.js có import/export, service worker kiểu classic không chạy được')
        const text: Record<string, string> = {}
        const bytes: Record<string, Uint8Array | string> = {}
        for (const [name, item] of Object.entries(bundle)) {
          if (name === 'sw.js') continue
          const data = item.type === 'chunk' ? item.code : item.source
          bytes[name] = data
          text[name] = typeof data === 'string' ? data : TEXT.test(name) ? new TextDecoder().decode(data) : ''
        }
        for (const file of publicDir ? walk(publicDir) : []) {
          const name = relative(publicDir, file).split('\\').join('/')
          const data = readFileSync(file)
          bytes[name] = data
          text[name] = TEXT.test(name) ? data.toString('utf8') : ''
        }
        const list = precacheList(text)
        const hash = createHash('sha256')
        for (const url of list) hash.update(url).update(bytes[url.slice(1)] ?? '')
        const build = hash.digest('hex').slice(0, 12)
        const before = sw.code
        sw.code = sw.code.replaceAll('__CAN_THU_BUILD__', build).replace(/(["'`])__CAN_THU_PRECACHE__\1/, () => JSON.stringify(JSON.stringify(list)))
        if (sw.code === before || sw.code.includes('__CAN_THU_')) throw new Error('can-thu-pwa: không thay được chỗ giữ chỗ trong sw.js')
        this.info(`sw.js: bản ${build}, lưu sẵn ${list.length} file`)
      },
    },
  }
}
