// Sinh icon PWA từ SVG viết tay (theo logo brief trong replica/brand.md): phao đài cam đứng trên mặt nước lúc chiều tà.
// Chạy: `npm run icons` (dùng Chromium của Playwright để đổi SVG sang PNG). Kết quả nằm trong public/icons/, có commit.
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const OUT = resolve(import.meta.dirname, '../public/icons')

/** Tranh chính, khung 512×512, tràn viền (không trong suốt). `scale` < 1 thu nội dung vào giữa cho icon maskable. */
function art(scale = 1): string {
  const t = `translate(256 256) scale(${scale}) translate(-256 -256)`
  // phao: ngọn nổi trên mặt nước chia nấc cam / vàng / cam / than, thân chìm mờ dưới nước
  const bands = ['#F07A3E', '#F2C94C', '#F07A3E', '#1E2A2F', '#F07A3E', '#F2C94C']
  const segH = 30
  const tipTop = 300 - bands.length * segH
  const seg = bands.map((c, i) => `<rect x="290" y="${tipTop + i * segH}" width="20" height="${segH}" fill="${c}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#173f52"/>
      <stop offset="0.55" stop-color="#2b6f86"/>
      <stop offset="1" stop-color="#e59a62"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1d5c73"/>
      <stop offset="1" stop-color="#0f3442"/>
    </linearGradient>
    <clipPath id="above"><rect x="-400" y="-400" width="1312" height="700"/></clipPath>
  </defs>
  <g transform="${t}">
    <rect x="-400" y="-400" width="1312" height="700" fill="url(#sky)"/>
    <rect x="-400" y="300" width="1312" height="612" fill="url(#water)"/>
    <circle cx="140" cy="300" r="62" fill="#f6c38a" clip-path="url(#above)"/>
    <rect x="92" y="316" width="96" height="6" rx="3" fill="#f6c38a" opacity="0.5"/>
    <rect x="108" y="332" width="64" height="5" rx="2.5" fill="#f6c38a" opacity="0.32"/>
    <rect x="124" y="347" width="32" height="4" rx="2" fill="#f6c38a" opacity="0.2"/>
    <path d="M300 300 L300 455" stroke="#f6f1e7" stroke-opacity="0.25" stroke-width="3"/>
    <path d="M300 306 C318 330 318 380 300 420 C282 380 282 330 300 306 Z" fill="#f6f1e7" opacity="0.22"/>
    <path d="M560 -40 Q350 30 301 ${tipTop - 2}" fill="none" stroke="#f6f1e7" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
    <rect x="290" y="${tipTop}" width="20" height="${bands.length * segH}" rx="4" fill="#1E2A2F"/>
    ${seg}
    <rect x="290" y="${tipTop}" width="20" height="${bands.length * segH}" rx="4" fill="none" stroke="#0f1a1f" stroke-opacity="0.35" stroke-width="2"/>
    <rect x="-400" y="298" width="1312" height="4" fill="#f6f1e7" opacity="0.7"/>
    <g fill="none" stroke="#f6f1e7">
      <ellipse cx="300" cy="302" rx="58" ry="11" stroke-width="3" opacity="0.55"/>
      <ellipse cx="300" cy="303" rx="104" ry="19" stroke-width="2.5" opacity="0.3"/>
    </g>
  </g>
</svg>`
}

/** Favicon 16–32 px: chỉ một vạch phao cam trên nền xanh nước (theo brief). */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#1d5c73"/>
  <rect x="13" y="4" width="6" height="7" fill="#F07A3E"/>
  <rect x="13" y="11" width="6" height="5" fill="#F2C94C"/>
  <rect x="13" y="16" width="6" height="5" fill="#F07A3E"/>
  <rect x="3" y="20" width="26" height="2" rx="1" fill="#f6f1e7" opacity="0.85"/>
  <rect x="14.5" y="22" width="3" height="6" fill="#f6f1e7" opacity="0.3"/>
</svg>
`

async function main() {
  await mkdir(OUT, { recursive: true })
  await writeFile(resolve(OUT, 'favicon.svg'), FAVICON)
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const shots: [string, number, string][] = [
    ['icon-192.png', 192, art()],
    ['icon-512.png', 512, art()],
    ['icon-maskable-512.png', 512, art(0.8)], // vùng an toàn của icon maskable: hình tròn 80% ở giữa
    ['apple-touch-icon.png', 180, art()],
  ]
  for (const [name, size, svg] of shots) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
    await page.screenshot({ path: resolve(OUT, name), omitBackground: false })
    console.log(`> ${name}`)
  }
  await browser.close()
}

await main()
