import { describe, expect, it } from 'vitest'
import { BAIT, GEAR, LOCATIONS, locationOf, speciesOf } from '../content'
import { seatedLocation, seatOf, seatsOf } from '../sim/seat'
import * as N from './neighbours'
import { newPlayer, type PlayerState, soundBottom } from './player'

const pond = locationOf('ho_dong_xanh')
/** Giờ địa phương giả: 1 giờ thật = 1 giờ đồng hồ, bắt đầu 0 h lúc t = 0 (không phụ thuộc múi giờ máy chạy test). */
const clock: N.WorldClock = { hourAt: (t) => Math.floor(t / 3_600_000) % 24 }
const H = 3_600_000
const DAY_START = 1_000 * 24 * H

describe('hàng xóm ngồi đâu', () => {
  it('tất định: cùng địa điểm, cùng lúc, cùng chỗ người chơi thì cùng kết quả', () => {
    const t = DAY_START + 9.3 * H
    expect(N.npcPlaces(pond, t, 'bo_dap', clock)).toEqual(N.npcPlaces(pond, t, 'bo_dap', clock))
  })

  it('không ai ngồi chỗ người chơi, không hai người chung một chỗ', () => {
    for (const loc of LOCATIONS)
      for (const mine of seatsOf(loc))
        for (let t = DAY_START + 5 * H; t < DAY_START + 21 * H; t += 60_000) {
          const seated = N.npcPlaces(loc, t, mine.id, clock).flatMap((p) => (p.where.kind === 'seat' ? [p.where.seatId] : []))
          expect(seated).not.toContain(mine.id)
          expect(new Set(seated).size).toBe(seated.length)
        }
  })

  it('chỗ ngồi xoay vòng theo giờ thật: người chơi có lúc muốn chỗ nào đó thì phải đợi hàng xóm đứng dậy', () => {
    const seen = new Map<string, Set<string>>()
    let takenThenFree = 0
    let prev: N.NpcPlace[] = []
    for (let t = DAY_START + 6 * H; t < DAY_START + 20 * H; t += 5 * 60_000) {
      const now = N.npcPlaces(pond, t, 'bo_dap', clock)
      for (const p of now) {
        if (p.where.kind === 'seat') (seen.get(p.npc.id) ?? seen.set(p.npc.id, new Set()).get(p.npc.id)!).add(p.where.seatId)
        expect(p.until).toBeGreaterThan(t)
        expect(p.until - t).toBeLessThanOrEqual(N.NPC_SLOT_MS)
      }
      for (const s of seatsOf(pond)) if (N.seatTakenBy(prev, s.id) && !N.seatTakenBy(now, s.id)) takenThenFree++
      prev = now
    }
    for (const npc of pond.npcs!) expect(seen.get(npc.id)!.size).toBeGreaterThan(1)
    expect(takenThenFree).toBeGreaterThan(3)
  })

  it('ban đêm mọi người về nhà; thỉnh thoảng có người ra quán nước', () => {
    expect(N.npcPlaces(pond, DAY_START + 2 * H, 'bo_dap', clock).every((p) => p.where.kind === 'away')).toBe(true)
    let stall = 0
    for (let t = DAY_START + 6 * H; t < DAY_START + 20 * H; t += N.NPC_SLOT_MS) stall += N.npcPlaces(pond, t, 'bo_dap', clock).filter((p) => p.where.kind === 'stall').length
    expect(stall).toBeGreaterThan(0)
  })
})

/** Nơi có người câu cạnh (Sông Amazon không có ai, chủ dự án chốt 2026-12-04). */
const PEOPLED = LOCATIONS.filter((l) => (l.npcs?.length ?? 0) > 0)

describe('nơi không người (Sông Amazon)', () => {
  const wild = LOCATIONS.find((l) => l.id === 'song_amazon')!
  it('không hàng xóm, không quán nước, không lời nói chuyện, không cá hàng xóm câu', () => {
    expect(wild.npcs).toEqual([])
    expect(PEOPLED.length).toBe(LOCATIONS.length - 1)
    for (let t = DAY_START + 6 * H; t < DAY_START + 20 * H; t += N.NPC_SLOT_MS) expect(N.npcPlaces(wild, t, 'ben_go', clock)).toEqual([])
    const from = N.chatBucketAt(DAY_START, clock)
    for (let b = from; b < from + 200; b++) expect(N.chatEventIn(wild, b, clock)).toBeFalsy()
    expect(N.npcCatchesBetween(wild, DAY_START + 6 * H, DAY_START + 14 * H, clock)).toEqual([])
  })
})

describe('lời nói chuyện tự phát: không bao giờ dồn dập', () => {
  it('tối đa một lời mỗi CHAT_GAP_MS, hai lời liền nhau cách ít nhất 40 % khoảng đó', () => {
    for (const loc of PEOPLED) {
      const from = N.chatBucketAt(DAY_START, clock)
      const to = N.chatBucketAt(DAY_START + 24 * H, clock)
      const events = []
      for (let b = from; b < to; b++) {
        const e = N.chatEventIn(loc, b, clock)
        if (e) events.push(e)
      }
      expect(events.length).toBeLessThanOrEqual(to - from)
      expect(events.length).toBeGreaterThan((to - from) / 3) // vẫn có chuyện để nói
      for (let i = 1; i < events.length; i++) expect(events[i]!.at - events[i - 1]!.at).toBeGreaterThanOrEqual(0.4 * N.CHAT_GAP_MS)
      for (const e of events) expect(N.chatBucketAt(e.at, clock)).toBe(e.bucket)
    }
  })

  it('tất định theo khoảng; chế độ nhanh thu nhỏ khoảng cách theo timeScale', () => {
    expect(N.chatEventIn(pond, 123, clock)).toEqual(N.chatEventIn(pond, 123, clock))
    const fast = { ...clock, scale: 0.08 }
    const e = N.chatEventIn(pond, 50, fast)
    if (e) expect(N.chatBucketAt(e.at, fast)).toBe(50)
  })
})

describe('cá hàng xóm câu được', () => {
  it('toàn loài có ở hồ, cân trong khoảng của loài, tất định', () => {
    for (const loc of PEOPLED) {
      const from = DAY_START + 6 * H
      const list = N.npcCatchesBetween(loc, from, from + 8 * H, clock)
      expect(list.length).toBeGreaterThan(10)
      expect(list).toEqual(N.npcCatchesBetween(loc, from, from + 8 * H, clock))
      const here = new Set(loc.species.map((s) => s.id))
      for (const c of list) {
        expect(here.has(c.speciesId)).toBe(true)
        const [lo, hi] = speciesOf(c.speciesId).weightG
        expect(c.weightG).toBeGreaterThanOrEqual(lo)
        expect(c.weightG).toBeLessThanOrEqual(hi)
        expect(c.at).toBeGreaterThanOrEqual(from)
      }
    }
  })

  it('bảng cá to hôm nay: nặng nhất trước, có cả cá của người chơi', () => {
    const npc = N.npcCatchesBetween(pond, DAY_START + 6 * H, DAY_START + 9 * H, clock)
    const board = N.todayBoard(npc, [{ speciesId: 'tram_co', weightG: 9000, caughtAt: DAY_START + 8 * H }], 5)
    expect(board[0]).toMatchObject({ who: 'Bạn', mine: true, weightG: 9000 })
    expect(board.length).toBe(5)
    for (let i = 1; i < board.length; i++) expect(board[i - 1]!.weightG).toBeGreaterThanOrEqual(board[i]!.weightG)
  })
})

describe('lời gợi ý lấy từ sim', () => {
  const ctx = (p: PlayerState, over: Partial<N.ChatContext> = {}): N.ChatContext => {
    const seat = seatOf(pond, p.seats[pond.id])
    return { loc: seatedLocation(pond, seat), seat, hour: 7, waterTempC: 27, player: p, chum: 0.5, ...over }
  }
  const kinds = (c: N.ChatContext) => new Set(Array.from({ length: 300 }, (_, i) => N.npcLine(c, i).kind))

  it('dây khoẻ hơn cần thì có người nhắc, và lời nhắc nhắc đúng tên đồ', () => {
    const strong = [...GEAR.lines].sort((a, b) => b.strength - a.strength)[0]!
    const p = soundBottom({ ...newPlayer(), equipped: { ...newPlayer().equipped, line: strong.id } }, pond)
    const lines = Array.from({ length: 300 }, (_, i) => N.npcLine(ctx(p), i)).filter((l) => l.kind === 'gear')
    expect(lines.length).toBeGreaterThan(0)
    expect(lines[0]!.text).toContain(strong.nameVi.toLowerCase())
    expect(kinds(ctx(soundBottom(newPlayer(), pond)))).not.toContain('gear')
  })

  it('chưa dò đáy thì nhắc độ sâu đúng chỗ đang ngồi; dò rồi thì thôi', () => {
    const p = { ...newPlayer(), seats: { [pond.id]: 'goc_sau' } }
    const depth = Array.from({ length: 300 }, (_, i) => N.npcLine(ctx(p), i)).find((l) => l.kind === 'depth')
    expect(depth?.text).toContain('2,3 m')
    expect(kinds(ctx(soundBottom(p, seatedLocation(pond, seatOf(pond, 'goc_sau')))))).not.toContain('depth')
  })

  it('mồi gợi ý là bài mồi thật cho loài đang trong giờ ăn', () => {
    const p = soundBottom(newPlayer(), pond)
    const bait = Array.from({ length: 300 }, (_, i) => N.npcLine(ctx(p, { hour: 7 }), i)).filter((l) => l.kind === 'bait')
    expect(bait.length).toBeGreaterThan(0)
    for (const l of bait) expect(BAIT.recipes.some((r) => l.text.includes(r.nameVi))).toBe(true)
  })

  it('không nhắc lại ý vừa nói', () => {
    const p = soundBottom(newPlayer(), pond)
    for (let i = 0; i < 200; i++) expect(N.npcLine(ctx(p, { lastKind: 'bait' }), i).kind).not.toBe('bait')
  })
})
