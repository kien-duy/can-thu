import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, COSMETICS } from '../content'
import type { HandbookEntry, Sighting } from '../data/types'
import { type AchContext, activeTitle, allTitles, evaluate, isNightHour, metricValue, noteCatch, noteQuestClaimed, noteShift, setTitle, tierOf, unlockText } from './achievements'
import { newPlayer, parsePlayer, type PlayerState } from './player'

const none: AchContext = { handbook: [], sightings: [] }
const entry = (speciesId: string, totalCaught: number, recordWeightG = 500, locations = ['ho_dong_xanh']): HandbookEntry => ({
  speciesId,
  totalCaught,
  recordWeightG,
  firstCaughtAt: 1,
  lastCaughtAt: 2,
  locations,
  favouriteHour: 9,
})
const seen = (creatureId: string): Sighting => ({ creatureId, firstLocation: 'ho_dong_xanh', firstSeenAt: 1, lastSeenAt: 1, timesSeen: 1 })
const ach = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!
const fish = { locationId: 'ho_dong_xanh', weightG: 600, localHour: 10, weatherKind: 'sunny' as const, rodId: 'can_tre_36', round: 0, view2d: false }

describe('nội dung thành tích', () => {
  // Sông Amazon (2026-12-04) thêm năm thành tích (hải tượng, piraíba, kỷ lục Amazon, mùa lũ, thoát cá sấu)
  it('khoảng 15–36 thành tích, mốc tăng dần, có danh hiệu và đồ thưởng', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(15)
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(36)
    expect(allTitles(newPlayer()).length).toBeGreaterThanOrEqual(10)
    const rewards = new Set(ACHIEVEMENTS.flatMap((a) => a.tiers.flatMap((t) => (t.cosmetic ? [t.cosmetic] : []))))
    for (const c of COSMETICS.filter((x) => x.priceXu === undefined)) expect(rewards.has(c.id)).toBe(true)
  })
})

describe('chấm thành tích', () => {
  it('người chơi mới chưa có gì; chấm lại trả đúng object cũ', () => {
    const p = newPlayer()
    const r = evaluate(p, none)
    expect(r.unlocked).toEqual([])
    expect(r.state).toBe(p)
  })
  it('con cá đầu tiên mở bậc đồng "Đầy rọng" và danh hiệu Cần thủ tập sự', () => {
    const r = evaluate(newPlayer(), { handbook: [entry('ro_phi_den', 1)], sightings: [] })
    expect(r.unlocked.map((u) => [u.achievement.id, u.tier])).toContainEqual(['ca_vao_rong', 1])
    expect(tierOf(r.state, 'ca_vao_rong')).toBe(1)
    expect(r.unlocked.find((u) => u.achievement.id === 'ca_vao_rong')?.title?.nameVi).toBe('Cần thủ tập sự')
    expect(unlockText(r.unlocked, (id) => id)).toContain('Đầy rọng (bậc đồng)')
  })
  it('idempotent: chấm lần hai không mở lại, không đổi gì', () => {
    const ctx = { handbook: [entry('ro_phi_den', 12)], sightings: [] }
    const once = evaluate(newPlayer(), ctx)
    const twice = evaluate(once.state, ctx)
    expect(twice.unlocked).toEqual([])
    expect(twice.state).toBe(once.state)
  })
  it('nhảy cóc nhiều bậc một lúc: mở đủ từng bậc, theo thứ tự', () => {
    const r = evaluate(newPlayer(), { handbook: [entry('ro_phi_den', 120)], sightings: [] })
    const ro = r.unlocked.filter((u) => u.achievement.id === 'sat_thu_ro_phi').map((u) => u.tier)
    expect(ro).toEqual([1, 2])
    expect(tierOf(r.state, 'sat_thu_ro_phi')).toBe(2)
  })
  it('không bao giờ hạ bậc (sổ tay tạm thời trống, ví dụ mất mạng lúc tải)', () => {
    const up = evaluate(newPlayer(), { handbook: [entry('ro_phi_den', 60)], sightings: [] }).state
    expect(tierOf(up, 'ca_vao_rong')).toBe(2)
    const r = evaluate(up, none)
    expect(r.state).toBe(up)
    expect(tierOf(r.state, 'ca_vao_rong')).toBe(2)
  })
  it('bậc tặng đồ trang trí: cho vào túi, không tự mặc', () => {
    const r = evaluate(newPlayer(), { handbook: [entry('ro_phi_den', 50)], sightings: [] })
    expect(r.state.cosmetics.owned).toContain('non_la_vang')
    expect(r.state.cosmetics.equipped.outfit).toBeUndefined()
  })
  it('đã đủ bậc thì thôi không chấm', () => {
    const maxed: PlayerState = { ...newPlayer(), ach: { ...newPlayer().ach, tiers: Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a.tiers.length])) } }
    const r = evaluate(maxed, { handbook: [entry('ro_phi_den', 10_000)], sightings: [] })
    expect(r.unlocked).toEqual([])
  })
})

describe('chỉ số', () => {
  it('số loài, số địa điểm, sinh vật, cấp lấy từ sổ tay, sổ sinh vật và xp', () => {
    const ctx = { handbook: [entry('ro_phi_den', 3), entry('diec', 1, 200, ['ho_dong_xanh', 'ben_song_lang']), entry('chep', 2)], sightings: [seen('nai'), seen('khi'), seen('trau')] }
    const p = { ...newPlayer(), xp: 240 } // cấp 3
    expect(metricValue(ach('ca_vao_rong'), p, ctx)).toBe(6)
    expect(metricValue(ach('so_tay'), p, ctx)).toBe(3)
    expect(metricValue(ach('dan_phuot'), p, ctx)).toBe(2)
    expect(metricValue(ach('ban_muong_thu'), p, ctx)).toBe(3)
    expect(metricValue(ach('len_cap'), p, ctx)).toBe(3)
    const r = evaluate(p, ctx)
    for (const id of ['so_tay', 'dan_phuot', 'ban_muong_thu', 'len_cap']) expect(tierOf(r.state, id)).toBe(1)
  })
  it('câu đêm, câu mưa, đợt rỉa sau, mặt cắt 2D, cần tre, kỷ lục theo địa điểm', () => {
    let p = newPlayer()
    p = noteCatch(p, { ...fish, localHour: 21 })
    p = noteCatch(p, { ...fish, weatherKind: 'rain', weightG: 1200 })
    p = noteCatch(p, { ...fish, round: 2, view2d: true })
    p = noteCatch(p, { ...fish, rodId: 'can_carbon_45', weightG: 3500 })
    p = noteCatch(p, { ...fish, locationId: 'ben_song_lang', weightG: 700 })
    const s = p.ach.stats
    expect([s.night, s.rain, s.lateRound, s.view2d]).toEqual([1, 1, 1, 1])
    expect(s.starterBestG).toBe(1200) // con 3,5 kg câu bằng cần carbon không tính
    expect(s.bestG).toEqual({ ho_dong_xanh: 3500, ben_song_lang: 700 })
    const r = evaluate(p, none)
    for (const id of ['cu_dem', 'doi_mua', 'kien_nhan', 'mat_cat', 'tay_tre', 'ky_luc_song']) expect(tierOf(r.state, id)).toBe(1)
    expect(tierOf(r.state, 'ky_luc_dong_xanh')).toBe(3) // Hồ Đồng Xanh nay chỉ có cá dưới 3 kg: bậc vàng 2,8 kg
    expect(isNightHour(4) && isNightHour(19) && !isNightHour(5) && !isNightHour(18)).toBe(true)
  })
  it('bản lưu cũ chưa có bộ đếm kỷ lục: lấy kỷ lục của loài chỉ câu ở một nơi', () => {
    const ctx = { handbook: [entry('tram_den', 1, 9000, ['ho_nui_may']), entry('chep', 1, 20_000, ['ho_dong_xanh', 'ho_nui_may'])], sightings: [] }
    expect(metricValue(ach('ky_luc_nui'), newPlayer(), ctx)).toBe(9000)
  })
  it('kết thúc ca: cộng phút (tối đa 8 giờ một ca), xu bán, cá thả, ca có lãi; nhiệm vụ đã nhận', () => {
    let p = noteShift(newPlayer(), { minutes: 75, earned: 1200, released: 0, profit: true })
    p = noteShift(p, { minutes: 3 * 24 * 60, earned: 0, released: 6, profit: false }) // ca tự do để quên ba ngày
    p = noteQuestClaimed(noteQuestClaimed(noteQuestClaimed(p)))
    expect(p.ach.stats).toMatchObject({ minutes: 75 + 480, xuEarned: 1200, released: 6, profitShifts: 1, quests: 3 })
    const r = evaluate(p, none)
    for (const id of ['ngoi_ben_ho', 'tien_ca', 'tha_ca', 'ca_co_lai', 'sieng_nang']) expect(tierOf(r.state, id)).toBe(1)
  })
})

describe('danh hiệu', () => {
  it('chỉ chọn được danh hiệu đã mở; hiện ở thẻ trạng thái', () => {
    const p = newPlayer()
    expect(setTitle(p, 'tap_su').ok).toBe(false)
    expect(setTitle(p, 'khong_co').ok).toBe(false)
    const up = evaluate(p, { handbook: [entry('ro_phi_den', 1)], sightings: [] }).state
    const r = setTitle(up, 'tap_su')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(activeTitle(r.state)).toBe('Cần thủ tập sự')
    const off = setTitle(r.state, null)
    expect(off.ok && activeTitle(off.state)).toBeNull()
  })
  it('bản lưu có danh hiệu chưa mở (sửa tay) thì không hiện', () => {
    expect(activeTitle({ ...newPlayer(), title: 'dai_gia' })).toBeNull()
  })
})

describe('bản lưu', () => {
  it('nhỏ: mở hết mọi bậc, có hết đồ trang trí vẫn dưới 4 KB (server cho 64 KB)', () => {
    let p = newPlayer()
    p = { ...p, ach: { tiers: Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a.tiers.length])), stats: { ...p.ach.stats, minutes: 999_999, bestG: { ho_dong_xanh: 12000, ben_song_lang: 8000, ho_nui_may: 25000 } } } }
    p = { ...p, title: 'lao_luyen', cosmetics: { owned: COSMETICS.map((c) => c.id), equipped: { float: 'phao_tim_chieu', line: 'day_do', outfit: 'ao_ran_ri', seat: 'dem_xanh', shade: 'o_cam' } } }
    const { coins: _c, xp: _x, ...state } = p
    void _c
    void _x
    expect(JSON.stringify(state).length).toBeLessThan(4096)
    // lưu rồi đọc lại: không mất gì
    expect(parsePlayer(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
})
