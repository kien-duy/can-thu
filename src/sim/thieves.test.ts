import { describe, expect, it } from 'vitest'
import { boxOf, THIEVES } from '../content'
import { createRng } from './rng'
import { act, boxEffect, CALM_FLEE_MS, CALM_GRAB_MS, CALM_HOLD_CAP_MS, chase, GRAB_MS, HOLD_CAP_MS, nextSize, nextToChase, nextWave, pickVictim, slowDown, spawnWave, thiefOnStage, thiefPhase, type ThiefRun } from './thieves'

const R = THIEVES.rules
const MIN = 60_000

describe('lịch kẻ trộm', () => {
  it('tất định: cùng seed cùng lịch', () => {
    const a = nextWave(createRng(7), 0, 1, 0, R)
    const b = nextWave(createRng(7), 0, 1, 0, R)
    expect(a).toEqual(b)
    expect(nextWave(createRng(8), 0, 1, 0, R).at).not.toBe(a.at)
  })

  it('đợt thường cách 20–40 phút thật, đợt leo thang cách 3–6 phút', () => {
    for (let s = 1; s <= 500; s++) {
      const w = nextWave(createRng(s), 1000, 1, 0, R)
      expect(w.at - 1000).toBeGreaterThanOrEqual(R.firstGapMin[0] * MIN)
      expect(w.at - 1000).toBeLessThanOrEqual(R.firstGapMin[1] * MIN)
      const e = nextWave(createRng(s), 1000, 3, 2, R)
      expect(e.at - 1000).toBeGreaterThanOrEqual(R.escalateGapMin[0] * MIN)
      expect(e.at - 1000).toBeLessThanOrEqual(R.escalateGapMin[1] * MIN)
    }
    expect(R.firstGapMin).toEqual([20, 40])
    expect(R.escalateGapMin).toEqual([3, 6])
  })

  it('đợt không đông quá maxWave', () => {
    expect(nextWave(createRng(1), 0, 99, 0, R).size).toBe(R.maxWave)
  })

  it('các con trong đợt hiện ra lần lượt, đi 20–40 s, tab ẩn thì gấp awayMul', () => {
    const box = boxOf('thung_xop')
    const runs = spawnWave(createRng(3), { at: 0, size: 3, n: 1 }, 'meo', box, R, false)
    expect(runs.map((r) => r.id)).toEqual(['1-0', '1-1', '1-2'])
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i]!
      const walk = r.arriveAt - r.spawnAt
      expect(walk).toBeGreaterThanOrEqual(R.approachSec[0] * 1000)
      expect(walk).toBeLessThanOrEqual(R.approachSec[1] * 1000)
      expect(r.deadline).toBe(r.arriveAt) // thùng xốp: tới là lấy
      if (i > 0) expect(r.spawnAt - runs[i - 1]!.spawnAt).toBeGreaterThanOrEqual(R.staggerSec[0] * 1000)
    }
    const away = spawnWave(createRng(3), { at: 0, size: 3, n: 1 }, 'meo', box, R, true)
    expect(away[0]!.arriveAt - away[0]!.spawnAt).toBeCloseTo((runs[0]!.arriveAt - runs[0]!.spawnAt) * R.awayMul, 6)
  })

  it('đang tới mà người chơi thôi nhìn: phần còn lại dài gấp awayMul, chỉ một lần', () => {
    const [r] = spawnWave(createRng(4), { at: 0, size: 1, n: 0 }, 'gau', boxOf('thung_nap'), R, false)
    const t = (r!.arriveAt - r!.spawnAt) / 2
    const s = slowDown(r!, t, R)
    expect(s.arriveAt - t).toBeCloseTo((r!.arriveAt - t) * R.awayMul, 6)
    expect(s.deadline - s.arriveAt).toBeCloseTo((r!.deadline - r!.arriveAt) * R.awayMul, 6)
    expect(slowDown(s, t + 1000, R)).toBe(s)
  })
})

describe('thùng cá', () => {
  it('thùng có nắp: thêm thời gian mở; thùng khoá chặn mèo và cò, gấu và gấu mèo vẫn mở được (chậm)', () => {
    expect(boxEffect(boxOf('thung_xop'), 'meo')).toEqual({ blocked: false, openMs: 0 })
    expect(boxEffect(boxOf('thung_nap'), 'meo')).toEqual({ blocked: false, openMs: 15_000 })
    const lock = boxOf('thung_khoa')
    expect(boxEffect(lock, 'meo').blocked).toBe(true)
    expect(boxEffect(lock, 'co').blocked).toBe(true)
    expect(boxEffect(lock, 'gau')).toEqual({ blocked: false, openMs: 30_000 })
    expect(boxEffect(lock, 'gau_meo')).toEqual({ blocked: false, openMs: 30_000 })
  })

  it('thùng tốt hơn cho nhiều thời gian đuổi hơn', () => {
    const win = (id: string) => {
      const [r] = spawnWave(createRng(9), { at: 0, size: 1, n: 0 }, 'gau', boxOf(id), R, false)
      return r!.deadline - r!.spawnAt
    }
    expect(win('thung_nap')).toBeGreaterThan(win('thung_xop'))
    expect(win('thung_khoa')).toBeGreaterThan(win('thung_nap'))
  })

  it('thùng khoá: mèo tới hạn thì chịu thua, không lấy được gì', () => {
    const [r] = spawnWave(createRng(1), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_khoa'), R, false)
    const done = act(r!, r!.deadline, { id: 'a', speciesId: 'ro_phi', weightG: 300 }, R)
    expect(done.state).toBe('failed')
    expect(done.fish).toBeUndefined()
  })
})

describe('đuổi, trộm, leo thang', () => {
  const runs = () => spawnWave(createRng(5), { at: 0, size: 3, n: 2 }, 'meo', boxOf('thung_xop'), R, false)

  it('mỗi lần bấm đuổi con gần lấy cá nhất (đã hiện ra)', () => {
    const rs = runs()
    expect(nextToChase(rs, -1)).toBeUndefined()
    const first = nextToChase(rs, rs[2]!.spawnAt)!
    expect(first.deadline).toBe(Math.min(...rs.map((r) => r.deadline)))
    const c = chase(first, 10, R)
    expect(c.state).toBe('fleeing')
    expect(chase(c, 11, R)).toBe(c)
  })

  it('con nhẹ nhất bị lấy, không bao giờ lấy cá Sách Đỏ', () => {
    const fish = [
      { id: 'a', speciesId: 'chep', weightG: 1200 },
      { id: 'b', speciesId: 'anh_vu', weightG: 150 },
      { id: 'c', speciesId: 'ro_phi', weightG: 300 },
      { id: 'd', speciesId: 'diec', weightG: 300 },
    ]
    expect(pickVictim(fish, (s) => s === 'anh_vu')?.id).toBe('c')
    expect(pickVictim([fish[1]!], (s) => s === 'anh_vu')).toBeUndefined()
    expect(pickVictim([], () => false)).toBeUndefined()
  })

  it('trộm được thì đợt sau thêm một con (tới maxWave); đuổi hết thì về 1', () => {
    const rs = runs()
    const stole: ThiefRun[] = [act(rs[0]!, rs[0]!.deadline, { id: 'x', speciesId: 'ro_phi', weightG: 200 }, R), chase(rs[1]!, 1, R), chase(rs[2]!, 1, R)]
    expect(stole[0]!.state).toBe('stealing')
    expect(nextSize(stole, 3, R)).toBe(4)
    expect(nextSize(stole, R.maxWave, R)).toBe(R.maxWave)
    expect(nextSize(rs.map((r) => chase(r, 1, R)), 3, R)).toBe(1)
    // chỉ gặp thùng khoá (failed) cũng tính là không trộm được
    expect(nextSize([act(rs[0]!, 1, undefined, R)], 2, R)).toBe(1)
  })
})

describe('chạy đi sau khi lấy cá, bị đuổi (để thấy được trên màn)', () => {
  const one = () => spawnWave(createRng(6), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_xop'), R, false)[0]!
  const fish = { id: 'x', speciesId: 'diec', weightG: 240 }

  it('lấy cá: cúi vào thùng GRAB_MS, rồi chạy đi mang cá 2–2,5 s, rồi khuất; không thu nhỏ ở ?fast=1', () => {
    const r = one()
    const t0 = r.deadline
    for (const scale of [1, 1 / 3]) {
      const s = act(r, t0, fish, R, scale)
      expect(s.state).toBe('stealing')
      expect(s.fish).toEqual(fish)
      expect(s.fleeAt).toBe(t0 + GRAB_MS)
      const flee = s.doneAt! - s.fleeAt!
      expect(flee).toBeGreaterThanOrEqual(2000)
      expect(flee).toBeLessThanOrEqual(2500)
      expect(thiefPhase(s, t0 + GRAB_MS / 2).phase).toBe('grab')
      expect(thiefPhase(s, t0 + GRAB_MS + 10).phase).toBe('fleeing')
      expect(thiefPhase(s, s.doneAt! - 10).phase).toBe('fleeing')
      expect(thiefPhase(s, s.doneAt!).phase).toBe('gone')
      expect(thiefPhase(s, (s.fleeAt! + s.doneAt!) / 2).u).toBeCloseTo(0.5, 6)
    }
    expect(thiefPhase(r, t0).phase).toBe('coming')
  })

  it('bị đuổi: chạy ngay, 2–2,5 s; giảm chuyển động thì ngắn hơn', () => {
    const r = one()
    const c = chase(r, 100, R)
    expect(c.fleeAt).toBe(100)
    expect(thiefPhase(c, 101).phase).toBe('fleeing')
    expect(c.doneAt! - 100).toBeGreaterThanOrEqual(2000)
    expect(c.doneAt! - 100).toBeLessThanOrEqual(2500)
    const calm = chase(r, 100, R, true)
    expect(calm.doneAt! - 100).toBe(CALM_FLEE_MS)
    const s = act(r, r.deadline, fish, R, 1, true)
    expect(s.fleeAt! - r.deadline).toBe(CALM_GRAB_MS)
    expect(s.doneAt! - s.actedAt!).toBeLessThan(act(r, r.deadline, fish, R).doneAt! - r.deadline)
  })

  it('thùng khoá (chịu thua): vẫn như trước, cào thùng rồi bỏ đi trong grabSec', () => {
    const [r] = spawnWave(createRng(1), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_khoa'), R, false)
    const f = act(r!, r!.deadline, fish, R)
    expect(f.doneAt! - f.actedAt!).toBe(R.grabSec * 1000)
    expect(thiefPhase(f, f.actedAt! + 100).phase).toBe('grab')
    expect(thiefPhase(f, f.doneAt! - 100).phase).toBe('fleeing')
  })

  it('còn trên sân khấu: đang tới (đã hiện ra), đang cúi, đang chạy; khuất hết thì thôi', () => {
    const r = one()
    expect(thiefOnStage([r], r.spawnAt - 1)).toBe(false)
    expect(thiefOnStage([r], r.spawnAt)).toBe(true)
    const s = act(r, r.deadline, fish, R)
    expect(thiefOnStage([s], r.deadline + 10)).toBe(true)
    expect(thiefOnStage([s], s.doneAt! - 10)).toBe(true)
    expect(thiefOnStage([s], s.doneAt!)).toBe(false)
    expect(thiefOnStage([], 0)).toBe(false)
  })

  it('đợt đông: mỗi con chạy riêng, giữ tới con cuối; quá HOLD_CAP_MS sau lúc con cuối bắt đầu chạy thì thôi', () => {
    const rs = spawnWave(createRng(5), { at: 0, size: 3, n: 2 }, 'meo', boxOf('thung_xop'), R, false)
    const t = rs[2]!.spawnAt + 1
    const a = chase(rs[0]!, t, R)
    // con 0 đã chạy khuất nhưng còn con đang tới: vẫn giữ
    expect(thiefOnStage([a, rs[1]!, rs[2]!], a.doneAt! + 1)).toBe(true)
    const b = chase(rs[1]!, t + 1500, R)
    const c = act(rs[2]!, t + 2000, fish, R)
    const all = [a, b, c]
    expect(thiefOnStage(all, a.doneAt! + 1)).toBe(true) // b, c còn đang chạy
    expect(thiefOnStage(all, Math.max(b.doneAt!, c.doneAt!))).toBe(false)
    // đuôi dài (dữ liệu lạ): không giữ quá HOLD_CAP_MS sau lúc con cuối bắt đầu chạy
    const long = { ...b, doneAt: b.fleeAt! + 10_000 }
    expect(thiefOnStage([long], b.fleeAt! + HOLD_CAP_MS - 1)).toBe(true)
    expect(thiefOnStage([long], b.fleeAt! + HOLD_CAP_MS)).toBe(false)
    expect(thiefOnStage([long], b.fleeAt! + CALM_HOLD_CAP_MS, true)).toBe(false)
  })
})
