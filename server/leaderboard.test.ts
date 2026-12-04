import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Account, Leaderboard } from '../src/data/types'
import { BOARD_CACHE_MS, createApp } from './app'
import { memoryDb, type DB } from './db/client'
import { weekStartVN } from './leaderboard'
import { cleanName, guestName, nameKey, nameProblem } from './names'
import { browserFor, fakeGoogle, fishAt, shiftAt } from './testing'

// Thứ Sáu 2026-11-27 09:00 giờ Việt Nam
const NOW = Date.parse('2026-11-27T02:00:00Z')
const MIN = 60_000

let db: DB
let close: () => Promise<void>
let clock = NOW
beforeEach(async () => {
  ;({ db, close } = await memoryDb())
  clock = NOW
})
afterEach(() => close())

/** Một server dùng chung (chung bộ nhớ đệm bảng xếp hạng), đồng hồ chỉnh được. */
const google = fakeGoogle()
const server = () => createApp({ db: async () => db, now: () => clock, google: google.options })

/** Một người chơi mới (khách), đã mở ca ở `locationId` từ 30 phút trước. */
async function player(app: ReturnType<typeof server>, locationId = 'ho_dong_xanh', startedAt = clock - 30 * MIN) {
  const b = browserFor(app)
  const acc = (await b.req('POST', '/session')).json as unknown as Account
  const s = shiftAt(startedAt, locationId)
  expect((await b.req('POST', '/sessions', s)).status).toBe(200)
  const fish = async (over: Parameters<typeof fishAt>[2] & { caughtAt?: number } = {}) => {
    const r = await b.req('POST', '/catches', fishAt(s.id, over.caughtAt ?? clock - MIN, { locationId, ...over }))
    expect(r.status, JSON.stringify(r.json)).toBe(200)
  }
  const board = async (q: string) => (await b.req('GET', `/leaderboard?${q}`)).json as unknown as Leaderboard
  return { b, acc, s, fish, board }
}

describe('bảng xếp hạng', () => {
  it('cá to nhất: xếp theo cân nặng, bằng cân thì cùng hạng và ai câu trước đứng trước; không có email', async () => {
    const app = server()
    const a = await player(app)
    const b = await player(app)
    const c = await player(app)
    await b.fish({ weightG: 800, caughtAt: clock - 5 * MIN })
    await a.fish({ weightG: 800, caughtAt: clock - 10 * MIN })
    await c.fish({ weightG: 500 })
    await a.fish({ weightG: 300, caughtAt: clock - 2 * MIN }) // con nhỏ hơn không kéo hạng xuống
    expect(await google.signIn(a.b, { sub: 'google-a', email: 'a@vi.vn' })).toBe('linked')

    const board = await c.board('board=biggest&species=ro_phi_den&period=all')
    expect(board.rows.map((r) => [r.rank, r.name, r.value, r.me])).toEqual([
      [1, a.acc.displayName, 800, false],
      [1, b.acc.displayName, 800, false],
      [3, c.acc.displayName, 500, true],
    ])
    expect(board.me).toMatchObject({ rank: 3, value: 500, me: true })
    expect(board.total).toBe(3)
    expect(JSON.stringify(board)).not.toContain('@')
    expect(JSON.stringify(board)).not.toMatch(/user_?id/i)

    // không chọn loài: con nặng nhất bất kỳ, kèm loài
    await c.fish({ speciesId: 'chep', weightG: 2000, caughtAt: clock })
    const any = await c.board('board=biggest')
    expect(any.rows[0]).toMatchObject({ name: c.acc.displayName, value: 2000, speciesId: 'chep' })
  })

  it('tổng kg tuần này và số loài, lọc theo địa điểm', async () => {
    const app = server()
    const a = await player(app)
    const b = await player(app, 'ben_song_lang')
    await a.fish({ weightG: 600, caughtAt: clock - 20 * MIN })
    await a.fish({ weightG: 700, caughtAt: clock - 10 * MIN })
    await a.fish({ speciesId: 'chep', weightG: 1000 })
    await b.fish({ speciesId: 'chep', weightG: 3000, caughtAt: clock - 20 * MIN })
    await b.fish({ speciesId: 'troi', weightG: 500, caughtAt: clock - 10 * MIN })
    await b.fish({ speciesId: 'diec', weightG: 200 })

    const kg = await a.board('board=weight&period=week')
    expect(kg.rows.map((r) => r.value)).toEqual([3700, 2300])
    const kgHo = await a.board('board=weight&period=week&location=ho_dong_xanh')
    expect(kgHo.rows.map((r) => r.value)).toEqual([2300])
    const sp = await a.board('board=species')
    expect(sp.rows.map((r) => [r.name, r.value])).toEqual([
      [b.acc.displayName, 3],
      [a.acc.displayName, 2],
    ])
    expect((await a.b.req('GET', '/leaderboard?board=weight&location=mat_trang')).status).toBe(400)
  })

  it('mốc tuần theo giờ Việt Nam: thứ Hai 00:00 Asia/Ho_Chi_Minh (17:00 UTC Chủ nhật)', async () => {
    expect(weekStartVN(NOW)).toBe(Date.parse('2026-11-22T17:00:00Z'))
    expect(weekStartVN(Date.parse('2026-11-29T16:59:59Z'))).toBe(Date.parse('2026-11-22T17:00:00Z')) // CN 23:59 VN
    expect(weekStartVN(Date.parse('2026-11-29T17:00:00Z'))).toBe(Date.parse('2026-11-29T17:00:00Z')) // T2 00:00 VN
    expect(weekStartVN(Date.parse('2026-11-23T03:00:00Z'))).toBe(Date.parse('2026-11-22T17:00:00Z'))

    // thứ Hai 01:00 giờ VN: con cá lúc 23:30 tối Chủ nhật thuộc tuần trước
    clock = Date.parse('2026-11-22T18:00:00Z')
    const app = server()
    const a = await player(app, 'ho_dong_xanh', Date.parse('2026-11-22T16:00:00Z'))
    await a.fish({ weightG: 900, caughtAt: Date.parse('2026-11-22T16:30:00Z') })
    await a.fish({ weightG: 400, caughtAt: Date.parse('2026-11-22T17:30:00Z') })
    expect((await a.board('board=weight&period=week')).rows[0]?.value).toBe(400)
    expect((await a.board('board=weight&period=all')).rows[0]?.value).toBe(1300)
    expect((await a.board('board=biggest&period=week')).rows[0]?.value).toBe(400)
    expect((await a.board('board=biggest&period=all')).rows[0]?.value).toBe(900)
  })

  it('hạng của mình khi ở ngoài top 20', async () => {
    const app = server()
    const ps = []
    for (let i = 0; i < 22; i++) {
      const p = await player(app)
      await p.fish({ weightG: 200 + i * 10 })
      ps.push(p)
    }
    const last = ps[0]!
    const board = await last.board('board=biggest&species=ro_phi_den')
    expect(board.rows).toHaveLength(20)
    expect(board.rows.some((r) => r.me)).toBe(false)
    expect(board.rows[0]).toMatchObject({ rank: 1, value: 410 })
    expect(board.me).toMatchObject({ rank: 22, value: 200, me: true, name: last.acc.displayName })
    expect(board.total).toBe(22)
    // người trong top thấy hàng mình được đánh dấu
    const top = await ps[21]!.board('board=biggest&species=ro_phi_den')
    expect(top.rows[0]?.me).toBe(true)
  })

  it('cá đáng ngờ vẫn vào sổ tay nhưng không lên bảng', async () => {
    const app = server()
    const a = await player(app)
    const cheat = await player(app)
    await a.fish({ weightG: 700 })
    // hai con lên bờ cách nhau 1 giây: nhanh hơn mọi trận kéo trong sim
    await cheat.fish({ weightG: 1400, caughtAt: clock - 3 * MIN })
    await cheat.fish({ weightG: 1500, caughtAt: clock - 3 * MIN + 1000 })
    // mới mở ca 1 giây đã lên cá
    const late = await player(app, 'ho_dong_xanh', clock - 2 * MIN)
    await late.fish({ weightG: 1450, caughtAt: clock - 2 * MIN + 1000 })
    const board = await a.board('board=biggest&species=ro_phi_den')
    // con 1400 g lên đúng nhịp nên vẫn được tính; con 1500 g và con của `late` thì không
    expect(board.rows.map((r) => r.value)).toEqual([1400, 700])
    const hb = (await cheat.b.req('GET', '/handbook')).json as unknown as { recordWeightG: number }[]
    expect(hb[0]?.recordWeightG).toBe(1500)
    expect((await late.board('board=biggest')).me).toBeNull()
  })

  it('cá gửi lệch thứ tự (hàng đợi offline): con tới quá sát con đã ghi sau nó bị gắn cờ', async () => {
    const app = server()
    const a = await player(app)
    await a.fish({ weightG: 500, caughtAt: clock - 5 * MIN })
    await a.fish({ weightG: 1200, caughtAt: clock - 5 * MIN - 500 }) // nửa giây trước con đã ghi
    expect((await a.board('board=biggest&species=ro_phi_den')).me?.value).toBe(500)
  })

  it('tổng cân một ca vượt trần thì các con vượt bị gắn cờ', async () => {
    const app = server()
    const a = await player(app, 'ho_nui_may', clock - 16 * MIN)
    for (let i = 0; i < 14; i++) await a.fish({ speciesId: 'tram_den', weightG: 35_000, caughtAt: clock - 14 * MIN + (i * MIN) / 2 })
    // mỗi nửa phút một con từ phút thứ 2 của ca (sàn 300 kg, game x2: 1.200 kg mỗi giờ thật, 20 kg mỗi phút): con thứ k
    // lúc trần 330 + 10k kg; con thứ 13 tổng 455 kg (trần 460) còn lọt, con thứ 14 (tổng 490 kg, trần 470) bị gắn cờ
    expect((await a.board('board=weight&period=week')).me?.value).toBe(455_000)
  })

  it('chỗ ngồi: đúng thì nhận, không gửi cũng nhận, chỗ lạ thì gắn cờ', async () => {
    const app = server()
    const a = await player(app)
    await a.fish({ weightG: 500, seatId: 'goc_si', caughtAt: clock - 20 * MIN })
    await a.fish({ weightG: 600, caughtAt: clock - 10 * MIN })
    await a.fish({ weightG: 900, seatId: 'ghe_vua' })
    expect((await a.board('board=biggest&species=ro_phi_den')).me?.value).toBe(600)
    const rows = await db.execute(sql`select seat_id, suspect from catches order by weight_g`)
    expect((rows as unknown as { rows: unknown[] }).rows).toEqual([
      { seat_id: 'goc_si', suspect: null },
      { seat_id: null, suspect: null },
      { seat_id: 'ghe_vua', suspect: 'unknown_seat' },
    ])
  })

  it('thời điểm câu phải nằm trong ca của chính mình', async () => {
    const app = server()
    const a = await player(app, 'ben_song_lang', clock - 60 * MIN)
    // ca tự do còn mở: nhận
    await a.fish({ speciesId: 'diec', weightG: 200, caughtAt: clock - 30 * MIN })
    await a.b.req('POST', `/sessions/${a.s.id}/end`, { endedAt: clock - 20 * MIN, outcome: 'sold', earnedCoins: 10 })
    // sau khi ca đóng quá 10 phút: từ chối
    const r = await a.b.req('POST', '/catches', fishAt(a.s.id, clock - 5 * MIN, { speciesId: 'diec', weightG: 200, locationId: 'ben_song_lang' }))
    expect(r.json.error?.code).toBe('catch_outside_session')
  })

  it('bảng được giữ trong bộ nhớ ~30 giây, hàng của mình luôn mới', async () => {
    const app = server()
    const a = await player(app)
    const b = await player(app)
    await a.fish({ weightG: 700 })
    const first = await b.board('board=biggest&species=ro_phi_den')
    expect(first.rows).toHaveLength(1)
    await b.fish({ weightG: 900 })
    const cached = await b.board('board=biggest&species=ro_phi_den')
    expect(cached.rows).toHaveLength(1)
    expect(cached.updatedAt).toBe(first.updatedAt)
    expect(cached.me).toMatchObject({ rank: 1, value: 900 })
    clock += BOARD_CACHE_MS + 1
    const later = await b.board('board=biggest&species=ro_phi_den')
    expect(later.rows.map((r) => r.value)).toEqual([900, 700])
  })
})

describe('tên hiện và quyền riêng tư', () => {
  it('kiểm tra tên: độ dài, ký tự, từ tục (bỏ dấu, số thay chữ), không chặn nhầm tên thường', () => {
    expect(nameProblem('ab')).toBe('name_length')
    expect(nameProblem('a'.repeat(25))).toBe('name_length')
    expect(nameProblem('  Cá   Rô  ')).toBeNull()
    expect(cleanName('  Cá   Rô  ')).toBe('Cá Rô')
    expect(nameProblem('ca@vi.vn')).toBe('name_chars')
    expect(nameProblem('1234')).toBe('name_chars')
    expect(nameProblem('<b>xin</b>')).toBe('name_chars')
    for (const bad of ['Fuck', 'f.u.c.k you', 'sh1t lord', 'Đ.ị.t mẹ', 'đụ má mày', 'Con Cặc', 'cái lồn', 'VCL', 'óc chó', 'n1gger', 'Admin', 'fuuuuck'])
      expect(nameProblem(bad), bad).toBe('name_blocked')
    for (const ok of ['Cá Lớn', 'Buổi sáng', 'Các cụ', 'Du lịch câu', 'Đeo kính', 'Điểm 10', 'Cần thủ 4551', 'Cần thủ 7175', 'Ông Tư', 'Assia', 'Chú Ba Đồng Tháp'])
      expect(nameProblem(ok), ok).toBeNull()
    expect(nameKey('Cần  Thủ')).toBe(nameKey('cần thủ'))
    expect(nameKey('Cá')).not.toBe(nameKey('Ca'))
    expect(guestName(0, () => 0.5)).toMatch(/^Cần thủ \d{4}$/)
    expect(guestName(5, () => 0.5)).toMatch(/^Cần thủ \d{6}$/)
  })

  it('khách có tên tự động; tạo tài khoản giữ tên; đổi tên không trùng (không phân biệt hoa thường)', async () => {
    const app = server()
    const a = await player(app)
    expect(a.acc.displayName).toMatch(/^Cần thủ \d{4}$/)
    expect(await google.signIn(a.b, { sub: 'google-ten', email: 'ten@vi.vn' })).toBe('linked')
    const reg = (await a.b.req('GET', '/account')).json as unknown as Account
    expect(reg.displayName).toBe(a.acc.displayName)

    const r1 = await a.b.req('PATCH', '/profile', { displayName: '  Cá   Rô Đồng ' })
    expect(r1.json).toMatchObject({ displayName: 'Cá Rô Đồng', hideFromBoards: false })
    const b = await player(app)
    expect((await b.b.req('PATCH', '/profile', { displayName: 'cá rô đồng' })).json.error?.code).toBe('name_taken')
    expect((await b.b.req('PATCH', '/profile', { displayName: 'Đụ má' })).json.error?.code).toBe('name_blocked')
    expect((await b.b.req('PATCH', '/profile', { displayName: 'xy' })).json.error?.code).toBe('name_length')
    expect((await b.b.req('PATCH', '/profile', {})).status).toBe(400)
    // đổi lại đúng tên mình (khác hoa thường) thì được
    expect((await a.b.req('PATCH', '/profile', { displayName: 'CÁ RÔ ĐỒNG' })).json.displayName).toBe('CÁ RÔ ĐỒNG')
    // bảng hiện tên mới ngay (bộ nhớ đệm bị xoá khi đổi tên)
    await a.fish({ weightG: 650 })
    await b.board('board=biggest')
    await a.b.req('PATCH', '/profile', { displayName: 'Lão Ngư' })
    expect((await b.board('board=biggest')).rows[0]?.name).toBe('Lão Ngư')
  })

  it('đổi tên quá 5 lần mỗi giờ thì bị chặn', async () => {
    const app = server()
    const a = await player(app)
    for (let i = 0; i < 5; i++) expect((await a.b.req('PATCH', '/profile', { displayName: `Tên số ${i}` })).status).toBe(200)
    expect((await a.b.req('PATCH', '/profile', { displayName: 'Tên số 9' })).json.error?.code).toBe('rename_slow_down')
    // bật tắt ẩn thì không tính vào lần đổi tên
    expect((await a.b.req('PATCH', '/profile', { hideFromBoards: true })).status).toBe(200)
    clock += 61 * MIN
    expect((await a.b.req('PATCH', '/profile', { displayName: 'Tên số 9' })).status).toBe(200)
  })

  it('"Ẩn tôi khỏi bảng xếp hạng": biến khỏi bảng ngay, bỏ ẩn thì hiện lại', async () => {
    const app = server()
    const a = await player(app)
    const b = await player(app)
    await a.fish({ weightG: 700 })
    await b.fish({ weightG: 600 })
    expect((await b.board('board=biggest')).rows).toHaveLength(2)
    await a.b.req('PATCH', '/profile', { hideFromBoards: true })
    const seen = await b.board('board=biggest')
    expect(seen.rows.map((r) => r.name)).toEqual([b.acc.displayName])
    expect(seen.rows[0]?.rank).toBe(1)
    const own = await a.board('board=biggest')
    expect(own).toMatchObject({ hidden: true, me: null })
    expect(own.rows.some((r) => r.me)).toBe(false)
    await a.b.req('PATCH', '/profile', { hideFromBoards: false })
    expect((await b.board('board=biggest')).rows).toHaveLength(2)
  })

  it('xoá tài khoản: biến khỏi bảng ngay', async () => {
    const app = server()
    const a = await player(app)
    const b = await player(app)
    await a.fish({ weightG: 700 })
    await b.fish({ weightG: 600 })
    expect((await b.board('board=weight&period=week')).rows).toHaveLength(2)
    expect((await a.b.req('DELETE', '/account')).status).toBe(200)
    expect((await b.board('board=weight&period=week')).rows.map((r) => r.name)).toEqual([b.acc.displayName])
  })
})
