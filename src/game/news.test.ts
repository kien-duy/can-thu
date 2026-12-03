import { describe, expect, it } from 'vitest'
import { LOCATIONS, NEWS, SPECIES, speciesOf } from '../content'
import { speciesWeight } from '../sim/setup'
import { ECON_SETUPS, newsIncomeByMonth, simulateEconShift } from './economy'
import { autoFate, pickAll, priceList, salePrice, saleValueAt, settle } from './keepnet'
import { biteMulsOf, dayKey, dayKeysAt, issueNo, maxPriceMulAt, newsFor, priceMulOf, weekdayOf } from './news'
import { newPlayer, setupFor } from './player'

/** Mọi ngày của năm `y`, "YYYY-MM-DD". */
function daysOf(y: number): string[] {
  const out: string[] = []
  for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}
const YEAR = daysOf(2027)
/** ngày đầu tiên của 2027 có tin làm giá loài này đổi theo hướng `dir` */
const dayWith = (speciesId: string, dir: 'up' | 'down') => YEAR.find((d) => (dir === 'up' ? priceMulOf(speciesId, d) > 1 : priceMulOf(speciesId, d) < 1))!

describe('tin chợ cá mỗi ngày (newsFor)', () => {
  it('tất định theo ngày: gọi lại, hay tính lại từ đầu, ra cùng bộ tin', () => {
    for (const d of YEAR.slice(0, 40)) expect(newsFor(d).map((t) => t.id)).toEqual(newsFor(d).map((t) => t.id))
    expect(newsFor('2026-12-03')).toBe(newsFor('2026-12-03'))
  })

  it('mỗi ngày 1–3 tin, không trùng mẫu, hai tin không đụng cùng một loài', () => {
    const counts = new Set<number>()
    for (const d of YEAR) {
      const items = newsFor(d)
      counts.add(items.length)
      expect(items.length, d).toBeGreaterThanOrEqual(1)
      expect(items.length, d).toBeLessThanOrEqual(3)
      expect(new Set(items.map((t) => t.id)).size).toBe(items.length)
      const sp = items.flatMap((t) => t.species)
      expect(new Set(sp).size, d).toBe(sp.length)
    }
    // cả ba cỡ đều có ngày ra
    expect([...counts].sort()).toEqual([1, 2, 3])
  })

  it('chỉ loài thường gặp, hệ số giá −30 %..+50 %, hệ số cắn 1..1,2', () => {
    for (const d of YEAR) {
      for (const t of newsFor(d)) {
        for (const s of t.species) {
          expect(speciesOf(s).rarity, `${t.id} ${s}`).toBe('common')
          expect(speciesOf(s).mustRelease).toBeFalsy()
        }
        expect(t.priceMul).toBeGreaterThanOrEqual(0.7)
        expect(t.priceMul).toBeLessThanOrEqual(1.5)
        if (t.biteMul !== undefined) expect(t.biteMul).toBeGreaterThanOrEqual(1)
        if (t.biteMul !== undefined) expect(t.biteMul).toBeLessThanOrEqual(1.2)
      }
    }
    expect(NEWS.templates.length).toBeGreaterThanOrEqual(15)
    expect(NEWS.templates.length).toBeLessThanOrEqual(25)
  })

  it('tin theo mùa chỉ ra đúng tháng; mẫu nào cũng có ngày ra trong năm', () => {
    const seen = new Set<string>()
    for (const d of YEAR) {
      for (const t of newsFor(d)) {
        seen.add(t.id)
        if (t.months) expect(t.months, `${t.id} ${d}`).toContain(Number(d.slice(5, 7)))
      }
    }
    expect([...seen].sort()).toEqual(NEWS.templates.map((t) => t.id).sort())
  })

  it('có cả tin lên giá và tin xuống giá, mẫu nào cũng có chữ tiếng Anh', () => {
    expect(NEWS.templates.some((t) => t.priceMul > 1)).toBe(true)
    expect(NEWS.templates.some((t) => t.priceMul < 1)).toBe(true)
    for (const t of NEWS.templates) expect(t.en.headline && t.en.body && t.headline && t.body).toBeTruthy()
  })

  it('không biết ngày thì không có tin: hệ số 1, không hệ số cắn', () => {
    expect(priceMulOf('chep')).toBe(1)
    expect(biteMulsOf()).toEqual({})
    expect(biteMulsOf(undefined)).toEqual({})
  })
})

describe('giá bán theo tin', () => {
  it('salePrice, saleValueAt, priceList cùng nhân hệ số tin của ngày', () => {
    const up = dayWith('chep', 'up')
    const down = dayWith('ro_phi_den', 'down')
    const mul = priceMulOf('chep', up)
    expect(salePrice('chep', 2000, 1, up)).toBe(Math.round(30 * 2 * mul))
    expect(salePrice('chep', 2000, 1)).toBe(60)
    expect(saleValueAt({ speciesId: 'chep', weightG: 2000 }, 'ben_song_lang', up)).toBe(Math.round(30 * 2 * 0.85 * mul))
    expect(saleValueAt({ speciesId: 'ro_phi_den', weightG: 1000 }, 'ho_dong_xanh', down)).toBe(Math.round(18 * priceMulOf('ro_phi_den', down)))
    for (const loc of LOCATIONS) {
      for (const day of [up, down]) {
        for (const r of priceList(loc.id, day)) {
          expect(r.newsMul).toBe(priceMulOf(r.speciesId, day))
          if (r.xuPerKg !== null) expect(r.xuPerKg).toBe(saleValueAt({ speciesId: r.speciesId, weightG: 1000 }, loc.id, day))
        }
      }
    }
  })

  it('"Hết ca": settle và "Tự chọn" dùng giá theo tin', () => {
    const up = dayWith('chep', 'up')
    const fish = [{ id: 'a', speciesId: 'chep', weightG: 1500 }, { id: 'b', speciesId: 'ro_phi_den', weightG: 400 }]
    const fates = pickAll(fish, 'sell', 'ho_dong_xanh', up)
    const r = settle(fish, fates, 'ho_dong_xanh', up)
    expect(r.earned).toBe(fish.reduce((a, f) => a + saleValueAt(f, 'ho_dong_xanh', up), 0))
    expect(r.earned).toBeGreaterThan(settle(fish, fates, 'ho_dong_xanh').earned)
    // mè trắng khủng 4 kg ở hồ dịch vụ: giá thường thì thả lợi hơn (52 xu < 64 kinh nghiệm quy ra xu); có tin lên giá thì bán
    const me = { speciesId: 'me_trang', weightG: 4000 }
    expect(autoFate(me, 'ho_dong_xanh')).toBe('release')
    expect(autoFate(me, 'ho_dong_xanh', dayWith('me_trang', 'up'))).toBe('sell')
  })

  it('ngày của giá là ngày mở ca: ca qua nửa đêm vẫn dùng tin hôm mở ca', () => {
    // dayKey theo giờ máy; 23:30 hôm trước và 00:30 hôm sau là hai ngày khác nhau
    const late = new Date(2027, 2, 9, 23, 30).getTime()
    const after = late + 3_600_000
    expect(dayKey(late)).toBe('2027-03-09')
    expect(dayKey(after)).toBe('2027-03-10')
    expect(dayKey(Date.UTC(2027, 2, 9, 17, 30), 'Asia/Ho_Chi_Minh')).toBe('2027-03-10')
  })
})

describe('hệ số cắn theo tin', () => {
  it('biteMul đi vào Setup qua setupFor và nhân trọng số của đúng loài trong speciesWeight', () => {
    const beo = YEAR.find((d) => biteMulsOf(d).chep)!
    expect(beo).toBeDefined()
    const bite = biteMulsOf(beo)
    expect(bite.chep).toBeGreaterThan(1)
    const loc = LOCATIONS.find((l) => l.id === 'ho_dong_xanh')!
    const p = newPlayer()
    const plain = setupFor(p, loc, 26)
    const boosted = setupFor(p, loc, 26, 0, undefined, bite)
    expect(plain.biteMul).toBeUndefined()
    expect(setupFor(p, loc, 26, 0, undefined, {}).biteMul).toBeUndefined()
    const chep = speciesOf('chep')
    const ro = speciesOf('ro_phi_den')
    expect(speciesWeight(chep, 1, 1, loc, boosted)).toBeCloseTo(speciesWeight(chep, 1, 1, loc, plain) * bite.chep!, 10)
    expect(speciesWeight(ro, 1, 1, loc, boosted)).toBe(speciesWeight(ro, 1, 1, loc, plain))
  })
})

describe('server: hệ số cao nhất quanh giờ mở ca', () => {
  it('dayKeysAt phủ mọi múi giờ UTC−12..UTC+14 (hai hoặc ba ngày), có ngày theo giờ máy', () => {
    const t = Date.UTC(2027, 4, 5, 3, 0)
    const keys = dayKeysAt(t)
    expect(keys).toContain('2027-05-05')
    expect(keys).toContain('2027-05-04')
    expect(keys).toContain(dayKey(t))
    expect(keys).toContain(dayKey(t, 'Asia/Ho_Chi_Minh'))
    expect(keys).toContain(dayKey(t, 'Pacific/Kiritimati'))
    expect(keys).toContain(dayKey(t, 'Etc/GMT+12'))
  })

  it('maxPriceMulAt không bao giờ thấp hơn hệ số ở múi giờ nào', () => {
    for (let i = 0; i < 200; i++) {
      const t = Date.UTC(2027, 0, 1) + i * 37 * 3_600_000
      for (const s of ['chep', 'ro_phi_den', 'diec', 'lang']) {
        for (const tz of ['Asia/Ho_Chi_Minh', 'UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
          expect(maxPriceMulAt(s, t)).toBeGreaterThanOrEqual(priceMulOf(s, dayKey(t, tz)))
        }
      }
    }
  })
})

describe('số báo, ngày', () => {
  it('số 1 ra 3/8/2026; 3/12/2026 là số 123, thứ Năm', () => {
    expect(issueNo('2026-08-03')).toBe(1)
    expect(issueNo('2026-12-03')).toBe(123)
    expect(issueNo('2027-08-03')).toBe(366)
    expect(weekdayOf('2026-12-03')).toBe(4)
    expect(weekdayOf('2026-12-06')).toBe(0)
  })
})

describe('cân bằng: thu nhập trung bình theo tháng đổi dưới 5 %', () => {
  it('tính thẳng từ bảng loài: mọi tháng của 2026 và 2027, ở mọi hồ', () => {
    for (const loc of LOCATIONS) {
      for (const y of [2026, 2027]) {
        const ms = newsIncomeByMonth(loc.id, y, priceMulOf)
        for (const [i, x] of ms.entries()) expect(Math.abs(x - 1), `${loc.id} ${y}-${i + 1}`).toBeLessThan(0.05)
      }
    }
  })

  it('mô phỏng ca câu qua 30 ngày liền (người chơi chăm, vé 2 giờ, bán hết): có tin so với không tin', () => {
    for (const s of ECON_SETUPS) {
      let off = 0
      let on = 0
      for (let seed = 1; seed <= 30; seed++) {
        off += simulateEconShift({ ...s, hours: 2, style: 'diligent' }, seed).sold
        on += simulateEconShift({ ...s, hours: 2, style: 'diligent', news: true }, seed).sold
      }
      expect(Math.abs(on / off - 1), s.locId).toBeLessThan(0.05)
    }
  }, 60_000) // mô phỏng nhiều ca; chạy chung cả bộ test trên máy bận có lúc quá 5 s

  it('mẫu tin chỉ trỏ tới loài có trong content', () => {
    const ids = new Set(SPECIES.map((s) => s.id))
    for (const t of NEWS.templates) for (const s of t.species) expect(ids.has(s), `${t.id} ${s}`).toBe(true)
  })
})
