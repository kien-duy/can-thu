/**
 * Kẻ trộm cá và vịt trong cảnh 3D (thieves.ts): mèo, gấu, gấu mèo luôn đi trên đất; cò đáp ở mép nước cạnh thùng;
 * vịt luôn bơi trên nước, không vào hành lang dây và phao; lúc tới thùng thì con vật và thùng nằm trong khung hình góc
 * "có kẻ trộm" (THIEF_EYE), trên thanh hành động, cả màn ngang lẫn điện thoại dọc.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { fovFor } from '../../game/camera'
import { createRng } from '../../sim/rng'
import { act, chase, spawnWave } from '../../sim/thieves'
import type { WaitStatus } from '../../sim/game'
import { fishLook } from './fish'
import { boxOf, THIEVES } from '../../content'
import { CORRIDOR, ICE_BOX } from './layout'
import { groundAt, seatKindsOf, type Theme, WATER_Y } from './terrain'
import { boxSpot, carryLook, DUCK_DIVE_S, duckAt, duckSpots, pathOnLand, THIEF_EYE, THIEF_LOOK_AT, THIEF_LOOKS, thiefCamera, thiefPose, thiefStart } from './thieves'

const THEMES: Theme[] = ['fee_pond', 'river', 'mountain']

describe('đường đi của kẻ trộm', () => {
  for (const theme of THEMES)
    for (const seat of seatKindsOf(theme))
      it(`${theme}/${seat}: thú đi trên đất từ chỗ xuất hiện tới cạnh thùng`, () => {
        for (const kind of THIEF_LOOKS) {
          if (kind === 'co' || kind === 'ca_sau') continue // cò bay tới; cá sấu bò từ dưới nước lên (thử riêng ở dưới)
          for (let i = 0; i < 4; i++) {
            const s = thiefStart(kind, theme, seat, i)
            expect(pathOnLand(theme, seat, [s[0], s[2]], boxSpot(kind, i)), `${kind} #${i} từ ${s.join(',')}`).toBe(true)
          }
        }
      })

  it('cạnh thùng, không chạm thùng', () => {
    for (const kind of THIEF_LOOKS) {
      const [x] = boxSpot(kind, 0)
      expect(x).toBeGreaterThan(ICE_BOX.x + ICE_BOX.w / 2)
    }
  })

  it('đi tới, cào thùng, bị đuổi thì chạy về và biến mất; lấy cá thì ngậm cá', () => {
    const [r] = spawnWave(createRng(1), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_nap'), THIEVES.rules, false)
    const run = r!
    expect(thiefPose(run, -1, 0, 'fee_pond', 'open')).toBeNull()
    expect(thiefPose(run, (run.spawnAt + run.arriveAt) / 2, 0, 'fee_pond', 'open')?.action).toBe('walk')
    expect(thiefPose(run, run.arriveAt + 10, 0, 'fee_pond', 'open')?.action).toBe('fiddle')
    const fled = chase(run, run.arriveAt, THIEVES.rules)
    expect(thiefPose(fled, run.arriveAt + 1000, 0, 'fee_pond', 'open')?.action).toBe('run')
    expect(thiefPose(fled, fled.doneAt! + 1, 0, 'fee_pond', 'open')).toBeNull()
    const stole = act(run, run.deadline, { id: 'a', speciesId: 'diec', weightG: 200 }, THIEVES.rules)
    expect(thiefPose(stole, run.deadline + 300, 0, 'fee_pond', 'open')?.action).toBe('grab')
    expect(thiefPose(stole, run.deadline + 300, 0, 'fee_pond', 'open')?.carry).toBe(false)
    expect(thiefPose(stole, run.deadline + 2000, 0, 'fee_pond', 'open')?.carry).toBe(true)
    expect(thiefPose(stole, stole.doneAt!, 0, 'fee_pond', 'open')).toBeNull()
  })

  for (const theme of THEMES)
    it(`${theme}: lấy cá rồi chạy (bay) xa khỏi thùng, mờ dần ở cuối; thú vẫn trên đất`, () => {
      for (const seat of seatKindsOf(theme))
        for (const kind of THIEF_LOOKS) {
          const [r] = spawnWave(createRng(2), { at: 0, size: 1, n: 0 }, kind, boxOf('thung_xop'), THIEVES.rules, false)
          const s = act(r!, r!.deadline, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules)
          const at = thiefPose(s, s.fleeAt! - 1, 0, theme, seat)!
          let prev = 0
          for (let k = 1; k < 10; k++) {
            const t = s.fleeAt! + ((s.doneAt! - s.fleeAt!) * k) / 10
            const p = thiefPose(s, t, 0, theme, seat)!
            expect(p.carry, `${kind} mang cá`).toBe(true)
            const d = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)
            expect(d, `${kind} ${theme}/${seat} xa dần`).toBeGreaterThanOrEqual(prev - 1e-9)
            prev = d
            if (kind === 'co') expect(p.flying).toBe(true)
            else if (kind === 'ca_sau') continue
            else expect(groundAt(theme, p.x, p.z, seat).kind, `${kind} trên đất`).toBe('land')
          }
          expect(prev, kind).toBeGreaterThan(2)
          expect(thiefPose(s, s.fleeAt! + 50, 0, theme, seat)!.alpha).toBe(1)
          expect(thiefPose(s, s.doneAt! - 50, 0, theme, seat)!.alpha).toBeLessThan(0.2)
        }
    })

  it('giảm chuyển động: không chạy, đứng yên mờ dần, vẫn thấy con cá', () => {
    const [r] = spawnWave(createRng(2), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_xop'), THIEVES.rules, false)
    const s = act(r!, r!.deadline, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules, 1, true)
    const a = thiefPose(s, s.fleeAt! + 10, 0, 'fee_pond', 'open', true)!
    const b = thiefPose(s, s.doneAt! - 10, 0, 'fee_pond', 'open', true)!
    expect([b.x, b.z]).toEqual([a.x, a.z])
    expect(b.alpha).toBeLessThan(a.alpha)
    expect(b.carry).toBe(true)
  })

  it('con cá đang tha đúng loài, đúng màu con bị lấy; bị đuổi hay thùng khoá thì không có cá', () => {
    const [r] = spawnWave(createRng(2), { at: 0, size: 1, n: 0 }, 'gau', boxOf('thung_xop'), THIEVES.rules, false)
    for (const [speciesId, weightG] of [['diec', 240], ['dieu_hong', 610], ['chep', 1800]] as const) {
      const s = act(r!, r!.deadline, { id: 'a', speciesId, weightG }, THIEVES.rules)
      const c = carryLook(s)!
      expect(c.speciesId).toBe(speciesId)
      expect(c.tint).toEqual(fishLook(speciesId, weightG).tint)
    }
    expect(carryLook(chase(r!, 1, THIEVES.rules))).toBeNull()
    expect(carryLook(act(r!, r!.deadline, undefined, THIEVES.rules))).toBeNull()
    expect(carryLook(r!)).toBeNull()
  })
})

describe('cá sấu (Sông Amazon)', () => {
  const [r] = spawnWave(createRng(3), { at: 0, size: 1, n: 0 }, 'ca_sau', boxOf('thung_xop'), THIEVES.rules, false)
  for (const seat of seatKindsOf('amazon'))
    it(`amazon/${seat}: nổi lên từ dưới nước, bò lên bờ tới cạnh thùng; lấy cá thì trườn về nước và lặn mất`, () => {
      for (let i = 0; i < 3; i++) {
        const s = thiefStart('ca_sau', 'amazon', seat, i)
        expect(groundAt('amazon', s[0], s[2], seat).kind, `#${i} xuất phát dưới nước`).toBe('water')
        expect(s[1]).toBeLessThan(WATER_Y)
        const [bx, bz] = boxSpot('ca_sau', i)
        expect(groundAt('amazon', bx, bz, seat).kind, `#${i} cạnh thùng trên bờ`).toBe('land')
      }
      const start = thiefPose(r!, r!.spawnAt + 1, 0, 'amazon', seat)!
      expect(start.alpha).toBeLessThan(1) // còn dưới nước, đang nổi lên
      const there = thiefPose(r!, r!.arriveAt + 10, 0, 'amazon', seat)!
      expect(groundAt('amazon', there.x, there.z, seat).kind).toBe('land')
      const s = act(r!, r!.deadline, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules)
      expect(thiefPose(s, s.fleeAt! + 50, 0, 'amazon', seat)!.carry).toBe(true)
      const gone = thiefPose(s, s.doneAt! - 30, 0, 'amazon', seat)!
      expect(groundAt('amazon', gone.x, gone.z, seat).kind, 'về tới nước').toBe('water')
      expect(gone.y).toBeLessThan(WATER_Y - 0.2) // lặn hẳn
      // bị đuổi: cũng về nước, nhanh hơn lúc tha cá
      const fled = chase(r!, r!.arriveAt + 10, THIEVES.rules)
      const f = thiefPose(fled, fled.doneAt! - 30, 0, 'amazon', seat)!
      expect(groundAt('amazon', f.x, f.z, seat).kind).toBe('water')
    })
  it('không vào hành lang dây và phao', () => {
    for (let k = 0; k <= 20; k++) {
      const t = r!.spawnAt + ((r!.arriveAt - r!.spawnAt) * k) / 20
      const p = thiefPose(r!, t, 0, 'amazon', 'open')!
      const inCorridor = Math.abs(p.x - CORRIDOR.x) < CORRIDOR.half && p.z < CORRIDOR.zNear && p.z > CORRIDOR.zFar
      expect(inCorridor, `${p.x},${p.z}`).toBe(false)
    }
  })
})

describe('camera lúc kẻ trộm chạy đi', () => {
  const [r] = spawnWave(createRng(2), { at: 0, size: 1, n: 0 }, 'meo', boxOf('thung_xop'), THIEVES.rules, false)
  const s = act(r!, r!.deadline, { id: 'a', speciesId: 'diec', weightG: 240 }, THIEVES.rules)
  const mid = (s.fleeAt! + s.doneAt!) / 2

  it('giữ góc thùng cá trong lúc chạy đi, rồi thôi khi khuất', () => {
    expect(thiefCamera([s], mid, 'waiting', 'quiet')).toBe(true)
    expect(thiefCamera([s], mid, 'ready', undefined)).toBe(true)
    expect(thiefCamera([s], mid, 'result', undefined)).toBe(true)
    expect(thiefCamera([s], s.doneAt!, 'waiting', 'quiet')).toBe(false)
    expect(thiefCamera([chase(r!, 10, THIEVES.rules)], 1000, 'waiting', 'quiet')).toBe(true)
  })

  it('nhường ngay cho cá rỉa, cá cắn, trận kéo', () => {
    for (const w of ['nibbling', 'window'] as WaitStatus[]) expect(thiefCamera([s], mid, 'waiting', w)).toBe(false)
    expect(thiefCamera([s], mid, 'fighting', undefined)).toBe(false)
    expect(thiefCamera([s], mid, 'landable', undefined)).toBe(false)
    // đang tới cũng vậy
    expect(thiefCamera([r!], r!.arriveAt, 'waiting', 'window')).toBe(false)
    expect(thiefCamera([r!], r!.arriveAt, 'waiting', 'quiet')).toBe(true)
  })
})

describe('góc nhìn lúc có kẻ trộm', () => {
  const SCREENS = [
    { name: '1280×800', w: 1280, h: 800, yMin: -0.42 },
    { name: '375×812', w: 375, h: 812, yMin: -0.4 },
  ]
  for (const s of SCREENS)
    it(`${s.name}: thùng cá và con vật cạnh thùng nằm trong khung hình, trên thanh hành động`, () => {
      const cam = new THREE.PerspectiveCamera(fovFor(s.w / s.h), s.w / s.h, 0.05, 500)
      cam.position.set(...THIEF_EYE)
      cam.lookAt(...THIEF_LOOK_AT)
      cam.updateMatrixWorld()
      const see = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(cam)
      const box = see(ICE_BOX.x, 0.35, ICE_BOX.z)
      expect(box.y, 'thùng').toBeGreaterThan(s.yMin)
      expect(Math.abs(box.x)).toBeLessThan(0.9)
      for (const kind of THIEF_LOOKS) {
        const [x, z] = boxSpot(kind, 0)
        const p = see(x, 0.4, z)
        expect(Math.abs(p.x), kind).toBeLessThan(0.95)
        expect(p.y, kind).toBeGreaterThan(s.yMin)
        expect(p.y, kind).toBeLessThan(0.8)
      }
    })
})

describe('vịt', () => {
  for (const theme of THEMES)
    for (const seat of seatKindsOf(theme))
      it(`${theme}/${seat}: vịt bơi trên nước, ngoài hành lang dây và phao`, () => {
        const spots = duckSpots(theme, seat, 6)
        expect(spots).toHaveLength(6)
        for (const d of spots)
          for (let el = 0; el < 200; el += 7) {
            const p = duckAt(d, el)
            expect(groundAt(theme, p.x, p.z, seat).kind).toBe('water')
            const inCorridor = Math.abs(p.x - CORRIDOR.x) < CORRIDOR.half && p.z < CORRIDOR.zNear && p.z > CORRIDOR.zFar
            expect(inCorridor).toBe(false)
          }
        // tất định
        expect(duckSpots(theme, seat, 6)).toEqual(spots)
      })

  it('thỉnh thoảng lặn rồi nổi lên; giảm chuyển động thì không lặn', () => {
    const [d] = duckSpots('fee_pond', 'open', 1)
    let dove = 0
    for (let el = 0; el < 120; el += 0.2) if (duckAt(d!, el).dive > 0.5) dove++
    expect(dove).toBeGreaterThan(0)
    expect(dove * 0.2).toBeLessThan(120 * (DUCK_DIVE_S / 20))
    for (let el = 0; el < 120; el += 0.5) expect(duckAt(d!, el, true).dive).toBe(0)
  })
})
