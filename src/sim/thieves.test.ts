import { describe, expect, it } from 'vitest'
import { boxOf, THIEVES } from '../content'
import { createRng } from './rng'
import { act, boxEffect, chase, nextSize, nextToChase, nextWave, pickVictim, slowDown, spawnWave, type ThiefRun } from './thieves'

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
