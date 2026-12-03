import { describe, expect, it } from 'vitest'
import { boxOf, THIEVES } from '../content'
import { createRng } from '../sim/rng'
import { act, chase, spawnWave } from '../sim/thieves'
import { sceneLayout } from './crossSection'
import { box2d, duck2d, thief2d } from './crossSectionThieves'

const FRAMES = [sceneLayout(1280, 800), sceneLayout(375, 812), sceneLayout(360, 640)]

describe('mặt cắt 2D: kẻ trộm cá, vịt', () => {
  it('tới thùng: con vật đứng trên bờ, trong màn hình, bên trái thùng; cò đáp xuống đất', () => {
    for (const l of FRAMES) {
      const b = box2d(l)
      expect(b.x - b.w / 2).toBeGreaterThan(0)
      expect(b.x).toBeLessThan(l.bankX)
      for (const kind of ['meo', 'co', 'gau', 'gau_meo']) {
        const runs = spawnWave(createRng(2), { at: 0, size: 4, n: 0 }, kind, boxOf('thung_xop'), THIEVES.rules, false)
        runs.forEach((r, i) => {
          const p = thief2d(r, i, l, r.arriveAt + 10, false)!
          expect(p.x, `${kind} #${i} ở ${l.w}`).toBeGreaterThan(0)
          expect(p.x).toBeLessThan(b.x + b.w / 2) // màn hẹp: con to đứng đè một phần thùng, không bao giờ qua phía người câu
          expect(p.y).toBeCloseTo(b.y, 3)
          expect(p.flying).toBe(false)
        })
        expect(thief2d(runs[0]!, 0, l, runs[0]!.spawnAt - 1)).toBeNull()
      }
    }
  })

  it('bị đuổi thì chạy đi rồi biến mất; lấy được cá thì ngậm cá', () => {
    const l = FRAMES[0]!
    const [r] = spawnWave(createRng(3), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_xop'), THIEVES.rules, false)
    const fled = chase(r!, r!.arriveAt, THIEVES.rules)
    const mid = thief2d(fled, 0, l, r!.arriveAt + 1000)!
    expect(mid.face).toBe(-1)
    expect(mid.x).toBeLessThan(thief2d(r!, 0, l, r!.arriveAt + 10)!.x)
    expect(thief2d(fled, 0, l, fled.doneAt! + 1)).toBeNull()
    const stole = act(r!, r!.arriveAt, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules)
    expect(thief2d(stole, 0, l, r!.arriveAt + 100)!.dig).toBe(1)
    expect(thief2d(stole, 0, l, r!.arriveAt + 100)!.carry).toBe(false)
    const run = thief2d(stole, 0, l, stole.fleeAt! + 1200)!
    expect(run.carry).toBe(true)
    expect(run.face).toBe(-1)
    expect(run.alpha).toBe(1)
  })

  it('giảm chuyển động: lấy cá xong đứng yên mờ dần, không chạy', () => {
    const l = FRAMES[1]!
    const [r] = spawnWave(createRng(3), { at: 0, size: 1, n: 0 }, 'co', boxOf('thung_xop'), THIEVES.rules, false)
    const s = act(r!, r!.arriveAt, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules, 1, true)
    const a = thief2d(s, 0, l, s.fleeAt! + 10, true)!
    const b = thief2d(s, 0, l, s.doneAt! - 10, true)!
    expect([b.x, b.y]).toEqual([a.x, a.y])
    expect(b.alpha).toBeLessThan(0.1)
    expect(b.carry).toBe(true)
  })

  it('vịt bơi trên mặt nước giữa bờ và mép phải, tránh phao; giảm chuyển động thì không lặn', () => {
    for (const l of FRAMES) {
      const floatX = l.floatX
      for (let t = 0; t < 120_000; t += 1700)
        for (let i = 0; i < 3; i++) {
          const d = duck2d(i, 3, l, t, floatX)
          expect(d.x).toBeGreaterThan(l.bankX)
          expect(d.x).toBeLessThanOrEqual(l.w)
          expect(Math.abs(d.x - floatX)).toBeGreaterThanOrEqual(40 * l.k - 0.01)
          expect(duck2d(i, 3, l, t, floatX, true).dive).toBe(0)
        }
    }
  })
})
