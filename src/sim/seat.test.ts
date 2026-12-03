import { describe, expect, it } from 'vitest'
import { LOCATIONS, type Location, locationOf, SPECIES, speciesOf } from '../content'
import { newPlayer, setupFor, soundBottom } from '../game/player'
import { planSpeciesBite, weightRange } from './bite'
import { createRng } from './rng'
import { seatedLocation, seatOf, seatsOf, seatWaterTempC } from './seat'
import { baitOffsetCm } from './setup'

const pond = locationOf('ho_dong_xanh')
const seat = (loc: Location, id: string) => seatOf(loc, id)

describe('nội dung chỗ ngồi', () => {
  it('mỗi địa điểm có 3–5 chỗ, chỗ đầu tiên không lệch gì so với hồ', () => {
    for (const loc of LOCATIONS) {
      const seats = seatsOf(loc)
      expect(seats.length).toBeGreaterThanOrEqual(3)
      expect(seats.length).toBeLessThanOrEqual(5)
      const first = seats[0]!
      expect(first.bottomDepthCm).toBe(loc.bottomDepthCm)
      expect(first.waitMul).toBe(1)
      expect(first.tilt).toEqual({})
      expect(first.shadeC).toBe(0)
      // luôn còn ít nhất một chỗ trống cho người chơi khi mọi hàng xóm đều đang ngồi
      expect((loc.npcs ?? []).length).toBeLessThan(seats.length)
    }
  })

  it('chỗ ngồi chỉ lệch trọng số loài sẵn có: cùng id, cùng danh sách loài, nên server vẫn nhận cá', () => {
    for (const loc of LOCATIONS)
      for (const s of seatsOf(loc)) {
        const here = seatedLocation(loc, s)
        expect(here.id).toBe(loc.id)
        expect(here.species.map((x) => x.id)).toEqual(loc.species.map((x) => x.id))
        for (const x of here.species) expect(x.weight).toBeGreaterThan(0)
        // độ lệch vừa phải: không chỗ nào nhân trọng số quá 2 lần hay đổi thời gian chờ quá 15 %
        for (const k of Object.values(s.tilt)) expect(k).toBeLessThanOrEqual(2)
        expect(Math.abs(s.waitMul - 1)).toBeLessThanOrEqual(0.15)
      }
  })
})

describe('chỗ ngồi đi qua code dò đáy và cá cắn', () => {
  it('dò đáy ở chỗ sâu ra số khác chỗ nông; mồi vẫn chạm đáy đúng chỗ đã dò', () => {
    const deep = seatedLocation(pond, seat(pond, 'goc_sau'))
    const reeds = seatedLocation(pond, seat(pond, 'bai_lau'))
    const pd = soundBottom(newPlayer(), deep)
    const pr = soundBottom(newPlayer(), reeds)
    expect(pd.depthCm[pond.id]).toBe(230)
    expect(pr.depthCm[pond.id]).toBe(125)
    expect(baitOffsetCm(deep, setupFor(pd, deep, 27))).toBe(0)
    // độ sâu dò ở chỗ nông đem sang chỗ sâu thì mồi treo lửng cách đáy cả mét
    expect(baitOffsetCm(deep, setupFor(pr, deep, 27))).toBe(125 - 230)
  })

  it('chỗ mặc định cho đúng con cá, đúng mốc thời gian như hồ gốc (số đo kinh tế cũ vẫn đúng)', () => {
    for (const loc of LOCATIONS) {
      const here = seatedLocation(loc, seatsOf(loc)[0]!)
      const p = soundBottom(newPlayer(), here)
      for (let i = 0; i < 20; i++) {
        const o = { castAt: 1000, settledAt: 4000, hour: 9, setup: setupFor(p, here, 27) }
        expect(planSpeciesBite(createRng(i), here, SPECIES, o)).toEqual(planSpeciesBite(createRng(i), loc, SPECIES, { ...o, setup: setupFor(p, loc, 27) }))
      }
    }
  })

  it('góc sâu cho nhiều cá to hơn và cá tới chậm hơn bãi lau', () => {
    const run = (id: string) => {
      const here = seatedLocation(pond, seat(pond, id))
      const p = soundBottom(newPlayer(), here)
      let big = 0
      let wait = 0
      const n = 2000
      for (let i = 0; i < n; i++) {
        const b = planSpeciesBite(createRng(i * 13 + 1), here, SPECIES, { castAt: 0, settledAt: 0, hour: 9, setup: setupFor(p, here, 27) })
        if (speciesOf(b.speciesId).typicalG >= 1000) big++
        wait += b.nibbleStart
      }
      return { big: big / n, wait: wait / n }
    }
    const deep = run('goc_sau')
    const reeds = run('bai_lau')
    const open = run('bo_dap')
    expect(deep.big).toBeGreaterThan(open.big)
    expect(open.big).toBeGreaterThan(reeds.big)
    expect(deep.wait).toBeGreaterThan(open.wait)
    expect(reeds.wait).toBeLessThan(open.wait)
  })

  it('bóng cây làm nước mát hơn chỉ lúc trưa nắng hoặc nhiều mây', () => {
    const shade = seat(pond, 'goc_si')
    expect(seatWaterTempC(shade, 30, 12, 'sunny')).toBe(28)
    expect(seatWaterTempC(shade, 30, 13, 'cloudy')).toBe(28)
    expect(seatWaterTempC(shade, 30, 12, 'rain')).toBe(30)
    expect(seatWaterTempC(shade, 30, 8, 'sunny')).toBe(30)
    expect(seatWaterTempC(seat(pond, 'bo_dap'), 30, 12, 'sunny')).toBe(30)
  })

  it('id chỗ ngồi lạ (bản lưu cũ, nội dung đổi) thì về chỗ mặc định', () => {
    expect(seatOf(pond, 'khong_co').id).toBe('bo_dap')
    expect(seatOf(pond, undefined).id).toBe('bo_dap')
  })
})

/**
 * Thước đo nhanh, tất định (không chạy cả ca như script đo kinh tế): tốc độ cá tới ≈ 1 / waitMul, giá trị một con
 * ≈ trung bình (giá × cân thường gặp) theo trọng số loài của chỗ đó. Thu nhập ≈ tích hai số.
 */
function proxy(loc: Location, id: string) {
  const s = seatOf(loc, id)
  const here = seatedLocation(loc, s)
  const total = here.species.reduce((a, x) => a + x.weight, 0)
  // cỡ thường của loài ở chính hồ này (hồ có khoảng cân riêng: Đầm Sen, Vực Rồng)
  const value = here.species.reduce((a, x) => a + x.weight * speciesOf(x.id).priceXuPerKg * weightRange(speciesOf(x.id), x).typical, 0) / total / 1000
  const rate = 1 / s.waitMul
  return { id, rate, value, income: rate * value }
}

describe('không chỗ nào hơn hẳn', () => {
  for (const loc of LOCATIONS) {
    it(`${loc.nameVi}: mỗi chỗ đổi cái này lấy cái kia, thu nhập ước tính trong khoảng ±12 % chỗ mặc định`, () => {
      const all = seatsOf(loc).map((s) => proxy(loc, s.id))
      const base = all[0]!
      for (const a of all) {
        expect(a.income / base.income).toBeGreaterThan(0.88)
        expect(a.income / base.income).toBeLessThan(1.12)
        // "hơn hẳn" = cá tới nhanh nhất VÀ mỗi con đáng giá nhất cùng lúc (trừ chỗ mặc định, vốn đứng giữa)
        const others = all.filter((b) => b !== a)
        const dominates = others.every((b) => a.rate >= b.rate && a.value >= b.value)
        expect(dominates, `${a.id} hơn mọi chỗ khác cả về tốc độ lẫn giá trị`).toBe(false)
      }
    })
  }

  it('chỗ cá to (sâu) thì cá tới chậm; chỗ cá tới nhanh thì cá nhỏ hơn', () => {
    const deep = proxy(pond, 'goc_sau')
    const reeds = proxy(pond, 'bai_lau')
    expect(deep.value).toBeGreaterThan(reeds.value)
    expect(deep.rate).toBeLessThan(reeds.rate)
  })
})
