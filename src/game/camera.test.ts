import { describe, expect, it } from 'vitest'
import {
  ANGLER_HEAD,
  anglerPreset,
  approach,
  clampOrbit,
  dragOrbit,
  FIRST_PERSON_M,
  fovFor,
  type Orbit,
  ORBIT_LIMITS,
  ORBIT_PIVOT,
  orbitAllowed,
  orbitFrom,
  orbitLook,
  orbitPosition,
  seesAngler,
  settled,
  wideView,
  wrapAngle,
  zoomOrbit,
} from './camera'

const L = ORBIT_LIMITS
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

describe('fovFor', () => {
  it('màn ngang 50°, điện thoại dọc rộng dần, tối đa 66°', () => {
    expect(fovFor(16 / 9)).toBe(50)
    expect(fovFor(375 / 812)).toBeGreaterThan(60)
    expect(fovFor(0.1)).toBe(66)
    expect(fovFor(NaN)).toBe(50)
  })
})

describe('camera xoay quanh người câu', () => {
  it('đổi qua lại giữa toạ độ cầu và vị trí', () => {
    const o: Orbit = { yaw: 2.1, pitch: 0.3, radius: 4 }
    const back = orbitFrom(orbitPosition(o))
    expect(back.yaw).toBeCloseTo(o.yaw, 9)
    expect(back.pitch).toBeCloseTo(o.pitch, 9)
    expect(back.radius).toBeCloseTo(o.radius, 9)
    // yaw 0 là sau lưng (+z), π là trước mặt (phía hồ, -z), dương về bên phải (+x)
    expect(orbitPosition({ yaw: 0, pitch: 0, radius: 2 })[2]).toBeCloseTo(ORBIT_PIVOT[2] + 2)
    expect(orbitPosition({ yaw: Math.PI, pitch: 0, radius: 2 })[2]).toBeCloseTo(ORBIT_PIVOT[2] - 2)
    expect(orbitPosition({ yaw: Math.PI / 2, pitch: 0, radius: 2 })[0]).toBeCloseTo(ORBIT_PIVOT[0] + 2)
  })

  it('kẹp: không chui vào người, không xa quá, luôn trên bờ và mặt nước', () => {
    expect(clampOrbit({ yaw: 0, pitch: 0, radius: 0.2 }).radius).toBe(L.minRadius)
    expect(clampOrbit({ yaw: 0, pitch: 0, radius: 99 }).radius).toBe(L.maxRadius)
    expect(clampOrbit({ yaw: 0, pitch: -1, radius: 3 }).pitch).toBe(L.minPitch)
    expect(clampOrbit({ yaw: 0, pitch: 3, radius: 3 }).pitch).toBe(L.maxPitch)
    expect(clampOrbit({ yaw: NaN, pitch: NaN, radius: NaN })).toEqual({ yaw: 0, pitch: L.minPitch, radius: L.minRadius })
    // mọi góc trong giới hạn: camera cao hơn bờ gần (0,2 m) và mặt nước, cách đầu người câu hơn 1 m
    for (let yaw = -Math.PI; yaw <= Math.PI; yaw += 0.2)
      for (const pitch of [-2, 0, L.minPitch, 0.7, 2])
        for (const radius of [0, 1, L.minRadius, 6, 50]) {
          const p = orbitPosition(clampOrbit({ yaw, pitch, radius }))
          expect(p[1]).toBeGreaterThan(0.2 + 0.1)
          expect(dist(p, ANGLER_HEAD)).toBeGreaterThan(FIRST_PERSON_M) // xoay tới đâu cũng còn thấy thân
        }
  })

  it('rê ngang xoay quanh, rê dọc ngẩng lên; kéo mãi vẫn trong giới hạn', () => {
    const o: Orbit = { yaw: 0, pitch: 0.5, radius: 4 }
    expect(dragOrbit(o, 100, 0, 800).yaw).toBeCloseTo(-Math.PI / 8)
    expect(dragOrbit(o, 0, 80, 800).pitch).toBeCloseTo(0.5 + Math.PI / 10)
    let p = o
    for (let i = 0; i < 50; i++) p = dragOrbit(p, 300, 300, 800)
    expect(p.pitch).toBe(L.maxPitch)
    expect(p.yaw).toBeGreaterThan(-Math.PI - 1e-9)
    expect(p.yaw).toBeLessThanOrEqual(Math.PI)
    expect(dragOrbit(o, 0, 0, 0)).toEqual(o) // khung cao 0 không chia cho 0
  })

  it('phóng to thu nhỏ trong giới hạn', () => {
    const o: Orbit = { yaw: 1, pitch: 0.3, radius: 4 }
    expect(zoomOrbit(o, 1.5).radius).toBeCloseTo(6)
    expect(zoomOrbit(o, 0.01).radius).toBe(L.minRadius)
    expect(zoomOrbit(o, 100).radius).toBe(L.maxRadius)
    expect(zoomOrbit(o, NaN).radius).toBe(4)
  })

  it('trượt về đích theo đường vòng ngắn nhất, rồi coi như tới', () => {
    const a: Orbit = { yaw: 3, pitch: 0.2, radius: 2 }
    const b: Orbit = { yaw: -3, pitch: 0.6, radius: 4 }
    // từ 3 tới -3 rad: đi qua π (0,28 rad), không quay ngược cả vòng qua 0
    const mid = approach(a, b, 0.5)
    expect(Math.abs(mid.yaw)).toBeGreaterThan(3)
    expect(mid.pitch).toBeCloseTo(0.4)
    expect(mid.radius).toBeCloseTo(3)
    let c = a
    for (let i = 0; i < 200 && !settled(c, b); i++) c = approach(c, b, 0.1)
    expect(settled(c, b)).toBe(true)
    expect(settled(a, b)).toBe(false)
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI)
    expect(wrapAngle(-Math.PI)).toBe(Math.PI)
  })

  it('góc "Xem người câu": 3/4 phía trước bên phải, hơi cao hơn đầu; điện thoại dọc thì gần chính diện hơn', () => {
    const desk = anglerPreset(1280 / 720)
    const phone = anglerPreset(375 / 812)
    const p = orbitPosition(desk)
    expect(p[2]).toBeLessThan(ORBIT_PIVOT[2] - 1) // trước mặt (phía hồ)
    expect(p[0]).toBeGreaterThan(ORBIT_PIVOT[0] + 1) // lệch sang phải
    expect(orbitPosition(phone)[0]).toBeGreaterThan(ORBIT_PIVOT[0]) // điện thoại: gần chính diện hơn, vẫn lệch phải
    expect(Math.abs(wrapAngle(phone.yaw - Math.PI))).toBeLessThan(Math.abs(wrapAngle(desk.yaw - Math.PI)))
    expect(p[1]).toBeGreaterThan(ANGLER_HEAD[1]) // cao hơn đầu
    expect(phone.radius).toBeLessThanOrEqual(L.maxRadius)
    expect(clampOrbit(phone)).toEqual(phone)
    expect(anglerPreset(0)).toEqual(anglerPreset(1))
    // nhìn hơi thấp hơn tâm: người câu nằm phần trên–giữa khung hình
    expect(orbitLook(desk)[1]).toBeLessThan(ORBIT_PIVOT[1])
  })

  it('vẽ thân khi camera thấy được: không ở chỗ mắt người câu, thân trong khung hình', () => {
    expect(seesAngler([0.9, 1.55, 2.2], true)).toBe(false) // góc ngồi câu (camera là mắt người chơi)
    expect(seesAngler([0, 7, 9], true)).toBe(true) // góc rộng
    expect(seesAngler(orbitPosition(anglerPreset(1.6)), true)).toBe(true) // góc "Xem người câu", dù thấp hơn 3 m
    expect(orbitPosition(anglerPreset(1.6))[1]).toBeLessThan(3)
    expect(seesAngler([0, 7, 9], false)).toBe(false) // ngoài khung hình
  })

  it('chỉ xoay được ngoài lúc quăng và trận kéo', () => {
    for (const p of ['ready', 'sinking', 'waiting', 'result']) expect(orbitAllowed(p)).toBe(true)
    for (const p of ['charging', 'fighting', 'landable']) expect(orbitAllowed(p)).toBe(false)
  })

  it('góc rộng: trận kéo về góc ngồi câu, hết trận quay lại góc rộng', () => {
    for (const p of ['ready', 'charging', 'sinking', 'waiting', 'result']) expect(wideView(true, p)).toBe(true)
    for (const p of ['fighting', 'landable']) expect(wideView(true, p)).toBe(false)
    for (const p of ['ready', 'waiting', 'fighting', 'result']) expect(wideView(false, p)).toBe(false)
  })
})
