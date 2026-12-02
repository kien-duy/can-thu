// In bảng thu nhập theo giờ thật của ba hồ (replica/economy.md), đo bằng src/game/economy.ts.
//
//   npm run economy                 100 ca mỗi cấu hình, giá vé đang có trong content/locations.json
//   npm run economy -- --n 40       ít ca hơn cho nhanh
//   npm run economy -- --free       coi như mọi hồ không mất vé (để so trước/sau khi đặt giá)
//   npm run economy -- --slow       như trước khi game chạy nhanh gấp đôi (timeScale 1): để so mô hình với số đo cũ
import { LOCATIONS } from '../src/content'
import { ECON_SETUPS, econAverage, type PlayStyle } from '../src/game/economy'

const args = process.argv.slice(2)
const n = Number(args[args.indexOf('--n') + 1]) || 100
const free = args.includes('--free')
const timeScale = args.includes('--slow') ? 1 : undefined
if (free) for (const l of LOCATIONS) for (const t of l.tickets) (t as { priceXu: number }).priceXu = 0

const STYLES: [PlayStyle, string][] = [
  ['diligent', 'chăm'],
  ['idleFast', 'nửa idle nhanh'],
  ['idle', 'nửa idle'],
]
const LABEL: Record<string, string> = {
  ho_dong_xanh: 'Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy',
  ben_song_lang: 'Bến sông làng, cấp 2, cám thơm, xả đáy',
  ho_nui_may: 'Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột',
}
const f0 = (x: number) => Math.round(x).toLocaleString('vi-VN')
const f1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('vi-VN')
const pct = (x: number) => `${Math.round(x * 100)} %`

console.log(`${n} ca mỗi cấu hình${free ? ', không tính vé' : ''}${timeScale ? ', tốc độ cũ (timeScale 1)' : ''}. Số liệu mỗi giờ thật.`)
console.log('| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | **lãi/h** | lãi/ca | lỡ | lỗ |')
console.log('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const s of ECON_SETUPS) {
  const loc = LOCATIONS.find((l) => l.id === s.locId)!
  const hours = loc.tickets.length ? loc.tickets.map((t) => t.hours) : [1, 2, 4]
  for (const h of hours) {
    for (const [style, name] of STYLES) {
      const a = econAverage({ ...s, hours: h, style, timeScale }, n)
      const price = loc.tickets.find((t) => t.hours === h)?.priceXu ?? 0
      console.log(
        `| ${LABEL[s.locId] ?? s.locId} | ${h} h (${price} xu) | ${name} | ${f1(a.fishPerShift)} | ${f1(a.fishPerHour)} | ${f1(a.kgPerHour)} | ${f0(a.soldPerHour)} | ${f0(a.ticketPerHour)} | ${f0(a.baitPerHour)} | ${f0(a.repairPerHour)} | **${f0(a.netPerHour)}** | ${f0(a.netPerShift)} | ${pct(a.missRate)} | ${pct(a.lossShare)} |`,
      )
    }
  }
}
