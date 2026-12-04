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

  it('Sông Amazon (chủ dự án chốt 2026-12-04, mục tiêu đổi cùng ngày, rồi ~1.600 lúc cân bằng lại 6 hồ): vé 0, chi phí nặng', () => {
    const amazon = ECON_SETUPS.find((x) => x.locId === 'song_amazon')!
    const busy = econAverage({ ...amazon, hours: 2, style: 'diligent' }, 30)
    const idle = econAverage({ ...amazon, hours: 2, style: 'idle' }, 40)
    expect(busy.ticketPerHour).toBe(0)
    expect(busy.netPerHour).toBeGreaterThan(1300)
    expect(busy.netPerHour).toBeLessThan(1900)
    // nửa idle vẫn lãi, kém xa người chăm (cố ý: không có tiếng báo lúc cá cắn thật)
    expect(idle.netPerHour).toBeGreaterThan(0)
    expect(idle.netPerHour).toBeLessThan(busy.netPerHour)
    // chi phí của nơi này có thật: mồi sống, sửa cần, buộc lại thẻo, mua lại cần
    expect(busy.baitPerHour).toBeGreaterThan(0)
    expect(busy.repairPerHour).toBeGreaterThan(busy.baitPerHour)
    expect(busy.gearPerHour).toBeGreaterThan(0)
  })

})

/**
 * Cân bằng lại 6 hồ (chủ dự án chốt 2026-12-04: "hồ càng cao càng lãi"; replica/economy.md). Lãi ròng mỗi giờ thật của
 * người chơi chăm, vé 2 giờ, nhắm: Bến sông làng ~550 (rẻ, "gacha", thấp hơn Đồng Xanh một chút), Hồ Đồng Xanh ~600,
 * Hồ núi Mây ~800, Hồ Đầm Sen ~950, Hồ Vực Rồng ~1.200, Sông Amazon ~1.600. Nửa idle ít nhất ~40 % người chăm, trừ
 * Sông Amazon (cố ý không có tiếng báo lúc cá cắn thật): ở đó chỉ cần không lỗ trung bình.
 */
describe('cân bằng 6 hồ (economy.ts, số ca nhỏ)', () => {
  const ORDER = ['ben_song_lang', 'ho_dong_xanh', 'ho_nui_may', 'ho_dam_sen', 'ho_vuc_rong', 'song_amazon'] as const
  const TARGET: Record<(typeof ORDER)[number], number> = { ben_song_lang: 550, ho_dong_xanh: 600, ho_nui_may: 800, ho_dam_sen: 950, ho_vuc_rong: 1200, song_amazon: 1600 }
  const N = 30
  const setupOf = (id: string) => ECON_SETUPS.find((x) => x.locId === id)!
  const busy = Object.fromEntries(ORDER.map((id) => [id, econAverage({ ...setupOf(id), hours: 2, style: 'diligent' }, N).netPerHour]))

  it('mọi hồ đều có trong cấu hình đo', () => {
    expect([...ORDER].sort()).toEqual(LOCATIONS.map((l) => l.id).sort())
  })

  it('người chăm, vé 2 giờ: lãi tăng dần theo hồ, mỗi hồ trong khoảng ±15 % mục tiêu (±10 % với 100 ca)', () => {
    for (let i = 1; i < ORDER.length; i++) expect(busy[ORDER[i]!]!, `${ORDER[i - 1]} < ${ORDER[i]}`).toBeGreaterThan(busy[ORDER[i - 1]!]!)
    for (const id of ORDER) {
      expect(busy[id]!, id).toBeGreaterThan(TARGET[id] * 0.85)
      expect(busy[id]!, id).toBeLessThan(TARGET[id] * 1.15)
    }
  })

  it('nửa idle ít nhất 35 % người chăm ở mọi hồ trừ Sông Amazon; Sông Amazon nửa idle không lỗ trung bình', () => {
    for (const id of ORDER) {
      const idle = econAverage({ ...setupOf(id), hours: 2, style: 'idle' }, id === 'song_amazon' ? 60 : N).netPerHour
      if (id === 'song_amazon') expect(idle, id).toBeGreaterThan(0)
      else expect(idle / busy[id]!, id).toBeGreaterThan(0.35)
    }
  })

  it('cấu hình đo dùng cần hợp hồ (khoảng H của hồ) và không gãy cần ở Hồ Vực Rồng', () => {
    for (const s of ECON_SETUPS) {
      const loc = locOf(s.locId)
      const h = GEAR.rods.find((r) => r.id === (s.rod ?? GEAR.starter.rod))!.ratingH
      if (loc.rodH) expect(h, s.locId).toBeGreaterThanOrEqual(loc.rodH[0])
      if (loc.rodH) expect(h, s.locId).toBeLessThanOrEqual(loc.rodH[1])
    }
    expect(econAverage({ ...setupOf('ho_vuc_rong'), hours: 2, style: 'diligent' }, N).rodBreaksPerHour).toBe(0)
  })
})
