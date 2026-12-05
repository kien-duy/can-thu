// In bảng thu nhập theo giờ thật của mọi hồ (replica/economy.md), đo bằng src/game/economy.ts.
//
//   npm run economy                 100 ca mỗi cấu hình, giá vé đang có trong content/locations.json
//   npm run economy -- --n 40       ít ca hơn cho nhanh
//   npm run economy -- --free       coi như mọi hồ không mất vé (để so trước/sau khi đặt giá)
//   npm run economy -- --slow       như trước khi game chạy nhanh gấp đôi (timeScale 1): để so mô hình với số đo cũ
//   npm run economy -- --mix        bài cố định / "Tự động trộn" (80 %) / tự trộn tay sát nhất: chênh lãi mỗi giờ
//   npm run economy -- --release    bán hay thả lúc hết ca (game/keepnet.ts): kinh nghiệm, "Tự chọn", tỉ giá xu/kinh nghiệm
//   npm run economy -- --only song_amazon   chỉ đo một nơi
//   npm run economy -- --only song_amazon --live ca_moi   Sông Amazon móc cá mồi sống thay tôm sống
//   npm run economy -- --news       tin chợ cá (game/news.ts): thu nhập có tin so với không tin, theo tháng 11 và 12/2026
//                                   (mô phỏng ca câu), và hệ số theo từng tháng của 2027 tính thẳng từ bảng loài
import { LOCATIONS } from '../src/content'
import { ECON_SETUPS, econAverage, newsIncomeByMonth, type PlayStyle, simulateEconShift } from '../src/game/economy'
import { xpToXuAt } from '../src/game/keepnet'
import { priceMulOf } from '../src/game/news'

const args = process.argv.slice(2)
const n = Number(args[args.indexOf('--n') + 1]) || 100
const free = args.includes('--free')
const timeScale = args.includes('--slow') ? 1 : undefined
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined
// --live ca_moi: thay mồi sống của các cấu hình có mồi sống (Sông Amazon) bằng mồi khác, để so trước/sau
const liveArg = args.includes('--live') ? args[args.indexOf('--live') + 1] : undefined
const SETUPS = (only ? ECON_SETUPS.filter((s) => s.locId === only) : ECON_SETUPS).map((s) => (liveArg && s.live ? { ...s, live: liveArg } : s))
if (free) for (const l of LOCATIONS) for (const t of l.tickets) (t as { priceXu: number }).priceXu = 0

const STYLES: [PlayStyle, string][] = [
  ['diligent', 'chăm'],
  ['idleFast', 'nửa idle nhanh'],
  ['idle', 'nửa idle'],
]
const LABEL: Record<string, string> = {
  ho_dong_xanh: 'Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy',
  ben_song_lang: 'Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy',
  ho_dam_sen: 'Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột',
  ho_nui_may: 'Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột',
  ho_vuc_rong: 'Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột',
  song_amazon: 'Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả',
}
const f0 = (x: number) => Math.round(x).toLocaleString('vi-VN')
const f1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('vi-VN')
const pct = (x: number) => `${Math.round(x * 100)} %`

if (args.includes('--mix')) {
  // cùng cấu hình, chỉ đổi cách trộn mồi: bài cố định, "Tự động trộn" (bài mẫu 80 %), tự trộn tay sát nhất (src/game/recipes.ts)
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ. Lãi mỗi giờ thật (xu): bài cố định / Tự động trộn (80 %) / tự trộn sát nhất; chênh = tự trộn − tự động.`)
  console.log('| Cấu hình | Kiểu | bài cố định | Tự động trộn | tự trộn sát nhất | chênh xu/h | chênh % | cá/h tự động → tự trộn |')
  console.log('|---|---|---:|---:|---:|---:|---:|---:|')
  for (const s of SETUPS) {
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

if (args.includes('--news')) {
  // cùng seed có tin và không tin: chênh lệch chỉ do tin. seed % 60 là ngày (từ 1/11/2026), nên seed 1..30 ≈ tháng 11
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ. Tổng xu bán được (bán hết, và theo Tự chọn), không tin → có tin.`)
  console.log('| Cấu hình | Kiểu | tháng 11, bán hết | tháng 12, bán hết | cả hai tháng, bán hết | cả hai tháng, Tự chọn: xu | Tự chọn: xu + kinh nghiệm quy ra xu |')
  console.log('|---|---|---:|---:|---:|---:|---:|')
  const diff = (a: number, b: number) => `${f0(a)} → ${f0(b)} (${b >= a ? '+' : ''}${f1(((b - a) / a) * 100)} %)`
  for (const s of SETUPS) {
    for (const [style, name] of STYLES) {
      const by = { 11: [0, 0], 12: [0, 0] } as Record<number, [number, number]>
      let auto0 = 0
      let auto1 = 0
      let val0 = 0
      let val1 = 0
      const rate = xpToXuAt(s.locId)
      for (let seed = 1; seed <= n; seed++) {
        const off = simulateEconShift({ ...s, hours: 2, style, timeScale }, seed)
        const on = simulateEconShift({ ...s, hours: 2, style, timeScale, news: true }, seed)
        const m = seed % 60 < 30 ? 11 : 12
        by[m]![0] += off.sold
        by[m]![1] += on.sold
        auto0 += off.autoSold
        auto1 += on.autoSold
        val0 += off.autoSold + off.autoXp * rate
        val1 += on.autoSold + on.autoXp * rate
      }
      console.log(`| ${LABEL[s.locId] ?? s.locId} | ${name} | ${diff(...by[11]!)} | ${diff(...by[12]!)} | ${diff(by[11]![0] + by[12]![0], by[11]![1] + by[12]![1])} | ${diff(auto0, auto1)} | ${diff(val0, val1)} |`)
    }
  }
  console.log('\nHệ số thu nhập theo tháng của 2027, tính thẳng từ bảng loài (trọng số loài × cân điển hình × giá):')
  console.log('| Hồ | ' + Array.from({ length: 12 }, (_, i) => `T${i + 1}`).join(' | ') + ' |')
  console.log('|---|' + '---:|'.repeat(12))
  for (const s of SETUPS) {
    const ms = newsIncomeByMonth(s.locId, 2027, priceMulOf)
    console.log(`| ${s.locId} | ${ms.map((x) => `${x >= 1 ? '+' : ''}${f1((x - 1) * 100)} %`).join(' | ')} |`)
  }
  process.exit(0)
}

if (args.includes('--release')) {
  // vé 2 giờ, lãi chưa trừ vé, mồi, sửa (những thứ đó như nhau dù bán hay thả)
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ. Mỗi giờ thật. xu/kn = xu bán được cho mỗi điểm kinh nghiệm câu cá.`)
  console.log('| Cấu hình | Kiểu | bán hết xu/h | kn câu/h | xu/kn | thả hết kn/h (cũ → mới) | Tự chọn: xu/h | kn thả/h | thả | lên cấp 4 (giờ): bán hết → Tự chọn |')
  console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|')
  const toLevel4 = (xpPerHour: number) => f1(540 / xpPerHour)
  for (const s of SETUPS) {
    for (const [style, name] of STYLES) {
      const a = econAverage({ ...s, hours: 2, style, timeScale }, n)
      console.log(
        `| ${LABEL[s.locId] ?? s.locId} | ${name} | ${f0(a.soldPerHour)} | ${f0(a.catchXpPerHour)} | ${f1(a.soldPerHour / a.catchXpPerHour)} | ${f0(a.releaseXpOldPerHour)} → ${f0(a.releaseXpPerHour)} | ${f0(a.autoSoldPerHour)} | ${f0(a.autoXpPerHour)} | ${pct(a.autoReleaseShare)} | ${toLevel4(a.catchXpPerHour)} → ${toLevel4(a.catchXpPerHour + a.autoXpPerHour)} |`,
      )
    }
  }
  process.exit(0)
}

if (args.includes('--thieves')) {
  // kẻ trộm cá (src/sim/thieves.ts), thùng xốp: con tới mỗi giờ, cá bị lấy mỗi giờ, xu mất, phần tiền bán bị mất
  console.log(`${n} ca mỗi cấu hình, vé 2 giờ, thùng xốp. Mỗi giờ thật.`)
  console.log('| Cấu hình | Kiểu | bán/h | kẻ trộm/h | cá mất/h | xu mất/h | phần tiền bán mất |')
  console.log('|---|---|---:|---:|---:|---:|---:|')
  for (const s of SETUPS) {
    for (const [style, name] of STYLES) {
      const a = econAverage({ ...s, hours: 2, style, timeScale }, n)
      console.log(`| ${LABEL[s.locId] ?? s.locId} | ${name} | ${f0(a.soldPerHour)} | ${f1(a.thievesPerHour)} | ${f1(a.stolenPerHour)} | ${f1(a.stolenXuPerHour)} | ${pct(a.stolenShare)} |`)
    }
  }
  process.exit(0)
}

console.log(`${n} ca mỗi cấu hình${free ? ', không tính vé' : ''}${timeScale ? ', tốc độ cũ (timeScale 1)' : ''}. Số liệu mỗi giờ thật.`)
console.log('| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | thẻo, cần/h | **lãi/h** | lãi/ca | lỡ | lỗ |')
console.log('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const s of SETUPS) {
  const loc = LOCATIONS.find((l) => l.id === s.locId)!
  const hours = loc.tickets.length ? loc.tickets.map((t) => t.hours) : [1, 2, 4]
  for (const h of hours) {
    for (const [style, name] of STYLES) {
      const a = econAverage({ ...s, hours: h, style, timeScale }, n)
      const price = loc.tickets.find((t) => t.hours === h)?.priceXu ?? 0
      console.log(
        `| ${LABEL[s.locId] ?? s.locId} | ${h} h (${price} xu) | ${name} | ${f1(a.fishPerShift)} | ${f1(a.fishPerHour)} | ${f1(a.kgPerHour)} | ${f0(a.soldPerHour)} | ${f0(a.ticketPerHour)} | ${f0(a.baitPerHour)} | ${f0(a.repairPerHour)} | ${f0(a.gearPerHour)} | **${f0(a.netPerHour)}** | ${f0(a.netPerShift)} | ${pct(a.missRate)} | ${pct(a.lossShare)} |`,
      )
    }
  }
}
