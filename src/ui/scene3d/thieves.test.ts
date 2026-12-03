/**
 * Kẻ trộm cá và vịt trong cảnh 3D (thieves.ts): mèo, gấu, gấu mèo luôn đi trên đất; cò đáp ở mép nước cạnh thùng;
 * vịt luôn bơi trên nước, không vào hành lang dây và phao; lúc tới thùng thì con vật và thùng nằm trong khung hình góc
 * "có kẻ trộm" (THIEF_EYE), trên thanh hành động, cả màn ngang lẫn điện thoại dọc.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { fovFor } from '../../game/camera'
import { createRng } from '../../sim/rng'
import { spawnWave } from '../../sim/thieves'
import { boxOf, THIEVES } from '../../content'
import { CORRIDOR, ICE_BOX } from './layout'
import { groundAt, seatKindsOf, type Theme } from './terrain'
import { boxSpot, DUCK_DIVE_S, duckAt, duckSpots, pathOnLand, THIEF_EYE, THIEF_LOOK_AT, THIEF_LOOKS, thiefPose, thiefStart } from './thieves'

const THEMES: Theme[] = ['fee_pond', 'river', 'mountain']

describe('đường đi của kẻ trộm', () => {
  for (const theme of THEMES)
    for (const seat of seatKindsOf(theme))
      it(`${theme}/${seat}: thú đi trên đất từ chỗ xuất hiện tới cạnh thùng`, () => {
        for (const kind of THIEF_LOOKS) {
          if (kind === 'co') continue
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
    const fled = { ...run, state: 'fleeing' as const, actedAt: run.arriveAt, doneAt: run.arriveAt + 2500 }
    expect(thiefPose(fled, run.arriveAt + 1000, 0, 'fee_pond', 'open')?.action).toBe('run')
    expect(thiefPose(fled, run.arriveAt + 2600, 0, 'fee_pond', 'open')).toBeNull()
    const stole = { ...run, state: 'stealing' as const, actedAt: run.deadline, doneAt: run.deadline + 3000, fish: { id: 'a', speciesId: 'diec', weightG: 200 } }
    expect(thiefPose(stole, run.deadline + 500, 0, 'fee_pond', 'open')?.action).toBe('grab')
    expect(thiefPose(stole, run.deadline + 2000, 0, 'fee_pond', 'open')?.carry).toBe(true)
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
