// In bảng thu nhập theo giờ thật của ba hồ (replica/economy.md), đo bằng src/game/economy.ts.
//
//   npm run economy                 100 ca mỗi cấu hình, giá vé đang có trong content/locations.json
//   npm run economy -- --n 40       ít ca hơn cho nhanh
//   npm run economy -- --free       coi như mọi hồ không mất vé (để so trước/sau khi đặt giá)
//   npm run economy -- --slow       như trước khi game chạy nhanh gấp đôi (timeScale 1): để so mô hình với số đo cũ
//   npm run economy -- --mix        bài cố định / "Tự động trộn" (80 %) / tự trộn tay sát nhất: chênh lãi mỗi giờ
//   npm run economy -- --release    bán hay thả lúc hết ca (game/keepnet.ts): kinh nghiệm, "Tự chọn", tỉ giá xu/kinh nghiệm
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
  ho_dam_sen: 'Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột',
  ho_nui_may: 'Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột',
  ho_vuc_rong: 'Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột',
}
const f0 = (x: number) => Math.round(x).toLocaleString('vi-VN')
const f1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('vi-VN')
const pct = (x: number) => `${Math.round(x * 100)} %`

if (args.includes('--mix')) {
  // cùng cấu hình, chỉ đổi cách trộn mồi: bài cố định, "Tự động trộn" (bài mẫu 80 %), tự trộn tay sát nhất (src/game/recipes.ts)
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ. Lãi mỗi giờ thật (xu): bài cố định / Tự động trộn (80 %) / tự trộn sát nhất; chênh = tự trộn − tự động.`)
  console.log('| Cấu hình | Kiểu | bài cố định | Tự động trộn | tự trộn sát nhất | chênh xu/h | chênh % | cá/h tự động → tự trộn |')
  console.log('|---|---|---:|---:|---:|---:|---:|---:|')
  for (const s of ECON_SETUPS) {
    for (const [style, name] of STYLES) {
      const [fixed, auto, best] = (['recipe', 'auto', 'best'] as const).map((mix) => econAverage({ ...s, mix, hours: 2, style, timeScale }, n))
      const gap = best!.netPerHour - auto!.netPerHour
      console.log(
        `| ${LABEL[s.locId] ?? s.locId} | ${name} | ${f0(fixed!.netPerHour)} | ${f0(auto!.netPerHour)} | ${f0(best!.netPerHour)} | ${f0(gap)} | ${pct(gap / auto!.netPerHour)} | ${f1(auto!.fishPerHour)} → ${f1(best!.fishPerHour)} |`,
      )
    }
  }
  process.exit(0)
}

if (args.includes('--release')) {
  // vé 2 giờ, lãi chưa trừ vé, mồi, sửa (những thứ đó như nhau dù bán hay thả)
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ. Mỗi giờ thật. xu/kn = xu bán được cho mỗi điểm kinh nghiệm câu cá.`)
  console.log('| Cấu hình | Kiểu | bán hết xu/h | kn câu/h | xu/kn | thả hết kn/h (cũ → mới) | Tự chọn: xu/h | kn thả/h | thả | lên cấp 4 (giờ): bán hết → Tự chọn |')
  console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|')
  const toLevel4 = (xpPerHour: number) => f1(540 / xpPerHour)
  for (const s of ECON_SETUPS) {
    for (const [style, name] of STYLES) {
      const a = econAverage({ ...s, hours: 2, style, timeScale }, n)
      console.log(
        `| ${LABEL[s.locId] ?? s.locId} | ${name} | ${f0(a.soldPerHour)} | ${f0(a.catchXpPerHour)} | ${f1(a.soldPerHour / a.catchXpPerHour)} | ${f0(a.releaseXpOldPerHour)} → ${f0(a.releaseXpPerHour)} | ${f0(a.autoSoldPerHour)} | ${f0(a.autoXpPerHour)} | ${pct(a.autoReleaseShare)} | ${toLevel4(a.catchXpPerHour)} → ${toLevel4(a.catchXpPerHour + a.autoXpPerHour)} |`,
      )
    }
  }
  process.exit(0)
}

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
