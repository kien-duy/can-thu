import { describe, expect, it } from 'vitest'
import { BAIT, LOCATIONS } from '../content'
import {
  buyGear,
  buyIngredient,
  buyTicket,
  levelOf,
  levelUnlocks,
  mixBowl,
  newPlayer,
  parsePlayer,
  salePrice,
  sell,
  setRig,
  setupFor,
  soundBottom,
  useBait,
  STATE_SCHEMA_VERSION,
  xpForLevel,
  type PlayerState,
} from './player'

const loc = LOCATIONS[0]!

describe('người chơi mới', () => {
  it('có 500 xu, đồ khởi đầu và một chậu mồi trộn sẵn', () => {
    const p = newPlayer()
    expect(p.coins).toBe(500)
    expect(p.bowl?.uses).toBe(BAIT.usesPerBowl)
    expect(setupFor(p, loc, 27).bait).not.toBeNull()
  })
  it('dữ liệu hỏng thì lấp bằng giá trị mới, không làm vỡ game', () => {
    expect(parsePlayer('rác').coins).toBe(500)
    expect(parsePlayer({ coins: 900 }).coins).toBe(900)
    expect(parsePlayer({ coins: -5 }).coins).toBe(500)
  })
})

describe('cửa hàng', () => {
  it('mua cần: trừ xu, có trong túi, tự lắp vào', () => {
    let p = { ...newPlayer(), coins: 1000, xp: 60 } // cần carbon mở ở cấp 2
    const r = buyGear(p, 'rods', 'can_carbon_45')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    p = r.state
    expect(p.coins).toBe(200)
    expect(p.equipped.rod).toBe('can_carbon_45')
    expect(buyGear(p, 'rods', 'can_carbon_45')).toEqual({ ok: false, error: 'Đã có rồi.' })
  })
  it('không đủ xu thì báo thiếu bao nhiêu', () => {
    expect(buyGear({ ...newPlayer(), xp: 240 }, 'rods', 'can_cung_54')).toEqual({ ok: false, error: 'Thiếu 1.700 xu.' })
  })
  it('mua nguyên liệu cộng muỗng vào kho', () => {
    const r = buyIngredient(newPlayer(), 'bot_tom')
    expect(r.ok && r.state.stock.bot_tom).toBe(12)
  })
})

describe('mồi', () => {
  it('trộn chậu trừ nguyên liệu; thiếu thì báo rõ', () => {
    const p = newPlayer()
    const r = mixBowl(p, { bot_nen: 3, bot_sua_ngo: 3 }, 'thử')
    expect(r.ok && r.state.stock.bot_sua_ngo).toBe(1)
    expect(mixBowl(p, { bot_sua_ngo: 9 }, 'x')).toEqual({ ok: false, error: 'Không đủ Bột sữa ngô (còn 4 muỗng).' })
  })
  it('mỗi lần quăng tốn một viên, hết chậu thì lưỡi không mồi', () => {
    let p: PlayerState = { ...newPlayer(), bowl: { ...newPlayer().bowl!, uses: 1 } }
    p = useBait(p)
    expect(p.bowl).toBeNull()
    expect(setupFor(p, loc, 27).bait).toBeNull()
  })
})

describe('cân phao', () => {
  it('dò đáy đặt độ sâu theo kiểu cân; đổi kiểu cân thì độ sâu dời theo', () => {
    let p = soundBottom(newPlayer(), loc)
    expect(p.depthCm[loc.id]).toBe(loc.bottomDepthCm)
    p = setRig(p, loc, 'lung_10')
    expect(p.depthCm[loc.id]).toBe(loc.bottomDepthCm - 10)
  })
})

describe('ca câu và bán cá', () => {
  it('vé trừ xu; không đủ thì không vào được', () => {
    expect(buyTicket(newPlayer(), loc, 2)).toMatchObject({ ok: true, state: { coins: 460 } }) // vé 2 giờ 40 xu
    expect(buyTicket({ ...newPlayer(), coins: 10 }, loc, 1).ok).toBe(false)
  })
  it('bán cá theo kg', () => {
    expect(salePrice('ro_phi_den', 1000)).toBe(18)
    const r = sell(newPlayer(), [{ speciesId: 'dieu_hong', weightG: 800 }, { speciesId: 'diec', weightG: 250 }])
    // điêu hồng 25 xu/kg × 0,8 kg + diếc 60 xu/kg × 0,25 kg
    expect(r.earned).toBe(20 + 15)
    expect(r.state.coins).toBe(535)
  })
  it('một ca 2 tiếng câu bình thường có lãi (khoảng 8 con rô phi cỡ thường)', () => {
    const fish = Array.from({ length: 8 }, () => ({ speciesId: 'ro_phi_den', weightG: 450 }))
    const r = sell({ ...newPlayer(), coins: 0 }, fish)
    expect(r.earned).toBeGreaterThan(loc.tickets.find((t) => t.hours === 2)!.priceXu * 1.2)
  })
})

describe('cấp độ', () => {
  it('cấp tăng theo căn bậc hai của xp', () => {
    expect(levelOf(0)).toBe(1)
    expect(levelOf(59)).toBe(1)
    expect(levelOf(60)).toBe(2)
    expect(levelOf(xpForLevel(5))).toBe(5)
  })
})

describe('nâng bản lưu cũ (schema 1 → 2: thành tích, danh hiệu, đồ trang trí)', () => {
  /** Bản lưu như trước khi có thành tích: không có trường schema, ach, title, cosmetics (và còn chưa có lưỡi câu). */
  const v1 = {
    coins: 1234,
    xp: 300,
    owned: { rods: ['can_tre_36', 'can_carbon_45'], lines: ['day_10'], floats: ['phao_nano'] },
    equipped: { rod: 'can_carbon_45', line: 'day_10', float: 'phao_nano', rig: 'can4_cau2' },
    depthCm: { ho_dong_xanh: 120 },
    stock: { bot_nen: 4 },
    bowl: null,
    notifyAsked: true,
    chum: {},
    quests: { date: '2026-11-26', progress: { a: 1 }, claimed: [] },
  }
  it('giữ nguyên xu, đồ nghề, nhiệm vụ; thêm phần mới ở giá trị trống, đánh dấu schema mới', () => {
    const p = parsePlayer(v1)
    expect(p.coins).toBe(1234)
    expect(p.owned.rods).toEqual(['can_tre_36', 'can_carbon_45', 'canh_tre'])
    expect(p.equipped.rod).toBe('can_carbon_45')
    expect(p.owned.hooks).toEqual(['luoi_3'])
    expect(p.quests.progress).toEqual({ a: 1 })
    expect(p.schema).toBe(STATE_SCHEMA_VERSION)
    expect(p.ach.tiers).toEqual({})
    expect(p.ach.stats.night).toBe(0)
    expect(p.title).toBeNull()
    expect(p.cosmetics).toEqual({ owned: [], equipped: {} })
  })
  it('phần thành tích hay đồ trang trí hỏng thì chỉ phần đó về trống, không xoá xu và đồ nghề', () => {
    const p = parsePlayer({ ...v1, schema: 2, ach: { tiers: 'rác', stats: { night: -3, rain: 2 } }, title: 42, cosmetics: { owned: 'x', equipped: { hat: 1 } } })
    expect(p.coins).toBe(1234)
    expect(p.owned.rods).toContain('can_carbon_45')
    expect(p.ach.tiers).toEqual({})
    expect(p.ach.stats.night).toBe(0)
    expect(p.ach.stats.rain).toBe(2)
    expect(p.title).toBeNull()
    expect(p.cosmetics.owned).toEqual([])
  })
  it('bản mới đọc lại y nguyên', () => {
    const p = { ...newPlayer(), title: 'tap_su', ach: { tiers: { ca_vao_rong: 1 }, stats: { ...newPlayer().ach.stats, night: 3, bestG: { ho_dong_xanh: 900 } } }, cosmetics: { owned: ['day_do'], equipped: { line: 'day_do' as const } } }
    expect(parsePlayer(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
})

describe('levelUnlocks', () => {
  it('chỉ những gì có minLevel trong (from, to]: lên cấp 2 mở chỗ câu, đồ cấp 2', () => {
    const u = levelUnlocks(1, 2)
    expect(u.length).toBeGreaterThan(0)
    expect(u.some((x) => x.kind === 'location')).toBe(true)
    expect(u.some((x) => x.kind === 'gear')).toBe(true)
    const lv2 = LOCATIONS.filter((l) => l.minLevel === 2).map((l) => l.id)
    expect(u.filter((x) => x.kind === 'location').map((x) => x.id)).toEqual(lv2)
  })
  it('không lên cấp, hay cấp không mở gì: rỗng; lên nhiều cấp một lúc thì gộp', () => {
    expect(levelUnlocks(2, 2)).toEqual([])
    expect(levelUnlocks(50, 51)).toEqual([])
    expect(levelUnlocks(1, 4).length).toBe(levelUnlocks(1, 2).length + levelUnlocks(2, 3).length + levelUnlocks(3, 4).length)
  })
})
