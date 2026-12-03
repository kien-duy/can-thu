import { afterEach, describe, expect, it } from 'vitest'
import { LOCATIONS, speciesOf } from '../content'
import { ECON_SETUPS, econAverage } from './economy'
import { autoFate, fateOf, isRare, isTrophy, mustRelease, pickAll, priceList, RED_BOOK_RELEASE_XP, RELEASE, releaseXp, releaseXpOf, saleValueAt, settle, XP_TO_XU, xpToXuAt } from './keepnet'
import { newPlayer, sell } from './player'

const POND = 'ho_dong_xanh'
const RIVER = 'ben_song_lang'
let n = 0
const fish = (speciesId: string, weightG: number) => ({ id: `f${++n}`, speciesId, weightG })

/**
 * Loài Sách Đỏ giả cho test: chưa loài thật nào có cờ mustRelease trong nhánh này, nên bật tạm cờ cho chép
 * (có ở cả ba hồ, giá 30 xu/kg) rồi trả lại sau mỗi test.
 */
const RED = 'chep'
function redBook() {
  ;(speciesOf(RED) as { mustRelease?: boolean }).mustRelease = true
}
afterEach(() => {
  delete (speciesOf(RED) as { mustRelease?: boolean }).mustRelease
})

describe('kinh nghiệm khi thả', () => {
  it('gốc: một điểm mỗi 250 g, ít nhất 1 (trước đây mỗi 300 g)', () => {
    expect(releaseXpOf({ speciesId: 'ro_phi_den', weightG: 500 }, POND)).toBe(2)
    expect(releaseXpOf({ speciesId: 'ro_phi_den', weightG: 120 }, POND)).toBe(1)
    expect(releaseXpOf({ speciesId: 'dieu_hong', weightG: 600 }, POND)).toBe(2)
  })

  it('loài hiếm ở hồ (dưới 6 % trọng số loài) được gấp đôi; cùng loài ở hồ nó không hiếm thì không', () => {
    // trắm cỏ: 0,25 / 16 ở Bến sông làng (1,5 %), 1,5 / 11,3 ở hồ núi (13 %)
    expect(isRare('tram_co', RIVER)).toBe(true)
    expect(isRare('tram_co', 'ho_nui_may')).toBe(false)
    expect(isRare('ro_phi_den', POND)).toBe(false)
    expect(releaseXpOf({ speciesId: 'tram_co', weightG: 2500 }, RIVER)).toBe(20)
    expect(releaseXpOf({ speciesId: 'tram_co', weightG: 2500 }, 'ho_nui_may')).toBe(10)
  })

  it('cá khủng (từ nửa cân lớn nhất của loài) được gấp đôi; hiếm và khủng thì gấp bốn', () => {
    expect(isTrophy('ro_phi_den', 749)).toBe(false)
    expect(isTrophy('ro_phi_den', 750)).toBe(true)
    expect(releaseXpOf({ speciesId: 'ro_phi_den', weightG: 1000 }, POND)).toBe(8)
    // trắm cỏ ở sông tối đa 15 kg: từ 7,5 kg là khủng ở đó; ở Hồ Vực Rồng (tối đa 40 kg) thì phải từ 20 kg
    expect(releaseXpOf({ speciesId: 'tram_co', weightG: 8000 }, RIVER)).toBe(32 * 2 * 2)
    expect(isTrophy('tram_co', 8000, RIVER)).toBe(true)
    expect(isTrophy('tram_co', 18000, 'ho_vuc_rong')).toBe(false)
    expect(isTrophy('chep', 1600, POND)).toBe(true)
    expect(RELEASE.rareMul * RELEASE.trophyMul).toBe(4)
  })

  it('cộng cả rọng', () => {
    expect(releaseXp([fish('ro_phi_den', 500), fish('tram_co', 2500)], RIVER)).toBe(22)
  })
})

describe('Tự chọn', () => {
  it('tỉ giá theo hồ: mặc định 2 xu mỗi điểm', () => {
    expect(xpToXuAt(POND)).toBe(2)
    expect(xpToXuAt('ho_moi_chua_do')).toBe(2)
    for (const l of LOCATIONS) expect(XP_TO_XU[l.id], l.id).toBeGreaterThan(0)
  })

  it('cá thường thì bán; loài rẻ mà hiếm thì thả; cá con ở sông thì thả', () => {
    expect(autoFate(fish('ro_phi_den', 450), POND)).toBe('sell') // 8 xu so với 2 xp ≈ 4 xu
    expect(autoFate(fish('tram_co', 8000), RIVER)).toBe('release') // hiếm và khủng ở sông: 190 xu so với 128 xp ≈ 320 xu
    expect(autoFate(fish('muong', 60), RIVER)).toBe('release') // 1 xu so với 1 xp ≈ 2,5 xu
    expect(autoFate(fish('chay_mat_do', 400), RIVER)).toBe('sell') // 12 xu so với 2 xp ≈ 5 xu
    expect(autoFate(fish('muong', 180), RIVER)).toBe('release') // cá khủng (từ 100 g): 3 xu so với 2 xp ≈ 5 xu
  })

  it('bằng nhau thì bán', () => {
    // tìm một con mà tiền bán đúng bằng kinh nghiệm × tỉ giá
    let tie: { speciesId: string; weightG: number } | undefined
    for (const s of LOCATIONS.find((l) => l.id === POND)!.species) {
      for (let w = speciesOf(s.id).weightG[0]; w <= speciesOf(s.id).weightG[1] && !tie; w += 10) {
        const f = { speciesId: s.id, weightG: w }
        if (saleValueAt(f, POND) === releaseXpOf(f, POND) * xpToXuAt(POND)) tie = f
      }
    }
    expect(tie).toBeDefined()
    expect(autoFate(tie!, POND)).toBe('sell')
    // nhỉnh hơn một chút về phía kinh nghiệm thì thả
    expect(saleValueAt(tie!, POND) < (releaseXpOf(tie!, POND) + 1) * xpToXuAt(POND)).toBe(true)
  })

  it('tỉ giá khớp xu bán được mỗi điểm kinh nghiệm câu cá ở từng hồ (npm run economy -- --release), lệch dưới 20 %', () => {
    for (const s of ECON_SETUPS) {
      const a = econAverage({ ...s, hours: 2, style: 'diligent' }, 12)
      const measured = a.soldPerHour / a.catchXpPerHour
      expect(Math.abs(measured / xpToXuAt(s.locId) - 1), `${s.locId}: đo ${measured.toFixed(2)}`).toBeLessThan(0.2)
    }
  })

  it('"Tự chọn" chỉ thả phần nhỏ ở hồ dịch vụ và hồ núi, không làm mất quá 15 % tiền bán', () => {
    for (const s of ECON_SETUPS) {
      const a = econAverage({ ...s, hours: 2, style: 'diligent' }, 12)
      expect(a.autoSoldPerHour / a.soldPerHour, s.locId).toBeGreaterThan(0.85)
      // đổi lại được ít nhất ngần ấy kinh nghiệm (theo tỉ giá của hồ)
      expect(a.autoXpPerHour * xpToXuAt(s.locId), s.locId).toBeGreaterThanOrEqual(a.soldPerHour - a.autoSoldPerHour)
    }
  })
})

describe('bán và thả từng con', () => {
  it('rọng vừa bán vừa thả: xu chỉ từ con bán, kinh nghiệm chỉ từ con thả', () => {
    const a = fish('ro_phi_den', 500)
    const b = fish('dieu_hong', 800)
    const c = fish('tre', 800)
    const r = settle([a, b, c], { [a.id]: 'sell', [b.id]: 'release', [c.id]: 'release' }, POND)
    expect(r.sold.map((f) => f.id)).toEqual([a.id])
    expect(r.released.map((f) => f.id)).toEqual([b.id, c.id])
    expect(r.earned).toBe(9) // 18 xu/kg × 0,5 kg
    expect(r.xp).toBe(3 * 2 + 3 * 2 * 2) // điêu hồng 800 g là cá khủng (từ 750 g); trê 800 g hiếm ở hồ dịch vụ và khủng
  })

  it('con không có lựa chọn thì bán (như trước); hệ số giá của hồ được tính', () => {
    const a = fish('chep', 2000)
    expect(settle([a], {}, RIVER)).toMatchObject({ earned: 51, xp: 0 }) // 30 × 2 × 0,85
  })

  it('bán hết, thả hết, tự chọn cho cả rọng', () => {
    const k = [fish('ro_phi_den', 450), fish('tram_co', 8000)]
    expect(Object.values(pickAll(k, 'sell', RIVER))).toEqual(['sell', 'sell'])
    expect(Object.values(pickAll(k, 'release', RIVER))).toEqual(['release', 'release'])
    expect(Object.values(pickAll(k, 'auto', RIVER))).toEqual(['sell', 'release'])
  })
})

describe('loài Sách Đỏ (mustRelease)', () => {
  it('loài không có cờ thì vẫn bán được', () => {
    expect(mustRelease(RED)).toBe(false)
    expect(mustRelease('khong_co_loai_nay')).toBe(false)
  })

  it('luôn thả: lựa chọn "bán", "Bán hết", "Tự chọn" đều thành thả; không có xu', () => {
    redBook()
    const red = fish(RED, 5000)
    const other = fish('ro_phi_den', 450)
    expect(fateOf(red, 'sell')).toBe('release')
    expect(autoFate(red, POND)).toBe('release')
    expect(pickAll([red, other], 'sell', POND)).toEqual({ [red.id]: 'release', [other.id]: 'sell' })
    expect(saleValueAt(red, POND)).toBe(0)
    const r = settle([red, other], { [red.id]: 'sell', [other.id]: 'sell' }, POND)
    expect(r.released).toEqual([red])
    expect(r.earned).toBe(8)
    // 5 kg: 20 điểm gốc, × 2 vì Sách Đỏ tính là hiếm, × 2 vì cá khủng (chép ở hồ này lớn nhất 3 kg), + thưởng Sách Đỏ
    expect(r.xp).toBe(80 + RED_BOOK_RELEASE_XP)
  })

  it('player.sell (đường bán thẳng) cũng không trả xu cho loài Sách Đỏ', () => {
    redBook()
    expect(sell(newPlayer(), [{ speciesId: RED, weightG: 2000 }, { speciesId: 'ro_phi_den', weightG: 1000 }]).earned).toBe(18)
  })
})


describe('bảng giá cá ở màn chọn chỗ câu (priceList)', () => {
  it('mỗi hồ đủ loài, giá và kinh nghiệm khớp đúng lúc bán, lúc thả một con 1 kg', () => {
    for (const loc of LOCATIONS) {
      const rows = priceList(loc.id)
      expect(rows.map((r) => r.speciesId).sort()).toEqual(loc.species.map((s) => s.id).sort())
      for (const r of rows) {
        const fish = { speciesId: r.speciesId, weightG: 1000 }
        if (r.xuPerKg === null) {
          expect(mustRelease(r.speciesId)).toBe(true)
          expect(r.bonusXp).toBe(RED_BOOK_RELEASE_XP)
        } else {
          expect(Math.abs(r.xuPerKg - saleValueAt(fish, loc.id))).toBeLessThanOrEqual(1)
          expect(r.bonusXp).toBe(0)
        }
        if (!isTrophy(r.speciesId, 1000)) expect(r.xpPerKg + r.bonusXp).toBe(releaseXpOf(fish, loc.id))
      }
    }
  })

  it('loài nhiều đứng trước, hồ không có thì rỗng', () => {
    const loc = LOCATIONS[0]!
    const w = priceList(loc.id).map((r) => loc.species.find((s) => s.id === r.speciesId)!.weight)
    expect(w).toEqual([...w].sort((a, b) => b - a))
    expect(priceList('khong_co')).toEqual([])
  })
})
