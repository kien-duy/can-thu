import { describe, expect, it } from 'vitest'
import { BAIT, GEAR, LOCATIONS } from '../content'
import { bowlCostXu, ECON_SETUPS, econAverage, simulateEconShift } from './economy'
import { newPlayer, START_COINS } from './player'

const locOf = (id: string) => LOCATIONS.find((l) => l.id === id)!

/** Giá vé ba hồ (chủ dự án chốt 2026-12-02: hồ nào cũng mất vé theo giờ, đặt giá theo thu nhập; replica/economy.md). */
describe('giá vé', () => {
  it('địa điểm nào cũng bán vé 1, 2, 4 giờ', () => {
    for (const l of LOCATIONS) expect(l.tickets.map((t) => t.hours), l.id).toEqual([1, 2, 4])
  })

  it('vé dài hơn thì rẻ hơn mỗi giờ, nhưng vẫn đắt hơn vé ngắn', () => {
    for (const l of LOCATIONS) {
      // nơi miễn phí (Sông Amazon, chủ dự án chốt 2026-12-04): mọi vé 0 xu, không có thang giá
      if (l.tickets.every((t) => t.priceXu === 0)) continue
      for (let i = 1; i < l.tickets.length; i++) {
        const a = l.tickets[i - 1]!
        const b = l.tickets[i]!
        expect(b.priceXu, l.id).toBeGreaterThan(a.priceXu)
        expect(b.priceXu / b.hours, l.id).toBeLessThan(a.priceXu / a.hours)
      }
    }
  })

  it('vé hoặc miễn phí cả loạt (Sông Amazon), hoặc mất tiền cả loạt', () => {
    for (const l of LOCATIONS) {
      const free = l.tickets.filter((t) => t.priceXu === 0).length
      expect([0, l.tickets.length], l.id).toContain(free)
    }
    expect(locOf('song_amazon').tickets.map((t) => t.priceXu)).toEqual([0, 0, 0])
  })

  it('giá tròn (bội số của 5)', () => {
    for (const l of LOCATIONS) for (const t of l.tickets) expect(t.priceXu % 5, `${l.id} ${t.hours} h`).toBe(0)
  })

  it('sông rẻ hơn hồ dịch vụ, hồ núi đắt hơn, ở mọi độ dài vé', () => {
    const [pond, river, mountain] = ['ho_dong_xanh', 'ben_song_lang', 'ho_nui_may'].map(locOf)
    for (let i = 0; i < 3; i++) {
      expect(river!.tickets[i]!.priceXu).toBeLessThan(pond!.tickets[i]!.priceXu)
      expect(mountain!.tickets[i]!.priceXu).toBeGreaterThan(pond!.tickets[i]!.priceXu)
    }
  })

  it('người mới (500 xu, chậu mồi trộn sẵn) mua được vé rẻ nhất ở hồ đầu tiên nhiều lần', () => {
    const p = newPlayer()
    const first = LOCATIONS.find((l) => l.minLevel <= 1)!
    expect(p.coins).toBe(START_COINS)
    expect(Math.floor(p.coins / Math.min(...first.tickets.map((t) => t.priceXu)))).toBeGreaterThanOrEqual(10)
    expect(p.owned.rods).toContain(GEAR.starter.freeRod)
  })
})

describe('mô phỏng thu nhập (economy.ts)', () => {
  it('tất định theo seed', () => {
    const c = { ...ECON_SETUPS[0]!, hours: 1, style: 'idle' as const }
    expect(simulateEconShift(c, 4)).toEqual(simulateEconShift(c, 4))
  })

  it('tiền một chậu mồi rô phi bằng tổng giá từng muỗng', () => {
    const r = BAIT.recipes.find((x) => x.id === 'ro_phi')!
    expect(r.scoops).toEqual({ bot_nen: 4, bot_tom: 3, tinh_chua: 1, cam_rang: 1 })
    expect(bowlCostXu('ro_phi')).toBeCloseTo(4 * 1 + (3 * 20) / 6 + 15 / 4 + 0.8, 6)
  })

  it('ca vé 2 giờ (1 giờ thật): người chơi chăm và nửa idle đều lãi ở mọi hồ; chăm lãi hơn', () => {
    // Sông Amazon: nửa idle lãi mỏng, 12 ca thì lệch nhiều, thử riêng ở dưới với nhiều ca hơn
    for (const s of ECON_SETUPS.filter((x) => x.locId !== 'song_amazon')) {
      const busy = econAverage({ ...s, hours: 2, style: 'diligent' }, 12)
      const idle = econAverage({ ...s, hours: 2, style: 'idle' }, 12)
      expect(idle.netPerHour, s.locId).toBeGreaterThan(0)
      expect(busy.netPerHour, s.locId).toBeGreaterThan(idle.netPerHour)
    }
  })

  it('Sông Amazon (chủ dự án chốt 2026-12-04, mục tiêu đổi cùng ngày): người chăm lãi ~1.400 xu mỗi giờ thật, vé 0, chi phí nặng', () => {
    const amazon = ECON_SETUPS.find((x) => x.locId === 'song_amazon')!
    const busy = econAverage({ ...amazon, hours: 2, style: 'diligent' }, 30)
    const idle = econAverage({ ...amazon, hours: 2, style: 'idle' }, 40)
    expect(busy.ticketPerHour).toBe(0)
    expect(busy.netPerHour).toBeGreaterThan(1150)
    expect(busy.netPerHour).toBeLessThan(1700)
    // nửa idle vẫn lãi, kém xa người chăm (mục tiêu ~40 % chưa đạt: TODO.md mục 🙋)
    expect(idle.netPerHour).toBeGreaterThan(0)
    expect(idle.netPerHour).toBeLessThan(busy.netPerHour)
    // chi phí của nơi này có thật: mồi sống, sửa cần, buộc lại thẻo, mua lại cần
    expect(busy.baitPerHour).toBeGreaterThan(0)
    expect(busy.repairPerHour).toBeGreaterThan(busy.baitPerHour)
    expect(busy.gearPerHour).toBeGreaterThan(0)
  })

  it('hồ núi Mây không còn gấp rưỡi hồ dịch vụ với người chơi chăm; sông kém hồ dịch vụ', () => {
    const net = (i: number) => econAverage({ ...ECON_SETUPS[i]!, hours: 2, style: 'diligent' }, 12).netPerHour
    const [pond, river, mountain] = [net(0), net(1), net(2)]
    expect(mountain / pond).toBeLessThan(1.25)
    expect(mountain / pond).toBeGreaterThan(0.9)
    expect(river / pond).toBeLessThan(0.85)
    expect(river / pond).toBeGreaterThan(0.5)
  })
})
