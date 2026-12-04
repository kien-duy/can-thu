import { describe, expect, it } from 'vitest'
import { lakeGroundAt, lakeShoreDistance, PLAY_BOX } from './terrain'
import { addRing, CHUM_BED_BALLS, CHUM_FLIGHT_S, chumBallAt, chumBalls, chumBubbleEvery, chumCloud, fightRing, RING_LIFE, RING_SLOTS, ringAt, ringUniforms, SHORE_BOX, SHORE_MAX, shoreField, WATER_TIERS, windOf } from './water'

describe('mặt nước 3D (water.ts)', () => {
  it('mức đồ hoạ thấp rẻ nhất, cao đắt nhất; không mức nào vượt số chỗ vòng gợn', () => {
    const { low, medium, high } = WATER_TIERS
    expect(low.waves).toBeLessThan(medium.waves)
    expect(medium.waves).toBeLessThan(high.waves)
    expect(low.rings).toBeLessThanOrEqual(medium.rings)
    expect(low.warp).toBe(false)
    for (const t of [low, medium, high]) expect(t.rings).toBeLessThanOrEqual(RING_SLOTS)
  })

  it('vòng gợn loang ra đều, yếu dần rồi tắt hẳn', () => {
    const a = ringAt(0.3, 1)
    const b = ringAt(1.2, 1)
    expect(b.radius).toBeGreaterThan(a.radius)
    expect(b.amp).toBeLessThan(a.amp)
    expect(ringAt(RING_LIFE, 1).amp).toBe(0)
    expect(ringAt(-0.1, 1).amp).toBe(0)
    expect(ringAt(0.3, 0.5).amp).toBeCloseTo(a.amp / 2)
    // không vọt sáng ngay khung hình đầu
    expect(ringAt(0, 1).amp).toBe(0)
  })

  it('thả vòng: dùng chỗ trống, đầy thì thay vòng mờ nhất, bỏ vòng đã tắt', () => {
    let rings = addRing([], 2, { x: 0, z: -7, at: 0, strength: 1 })
    rings = addRing(rings, 2, { x: 0, z: -7, at: 0.5, strength: 0.5 })
    expect(rings).toHaveLength(2)
    rings = addRing(rings, 2, { x: 1, z: -7, at: 1, strength: 1 })
    expect(rings).toHaveLength(2)
    expect(rings.map((r) => r.at).sort()).toEqual([0.5, 1]) // vòng thả lúc 0 đã yếu nhất
    rings = addRing(rings, 2, { x: 2, z: -7, at: 10, strength: 1 })
    expect(rings).toEqual([{ x: 2, z: -7, at: 10, strength: 1 }])
  })

  it('uniform vòng gợn: chỗ thừa là 0, vòng đang loang có bán kính và độ dốc', () => {
    const out = new Float32Array(3 * 4)
    ringUniforms([{ x: 0.2, z: -7, at: 1, strength: 1 }], 1.5, out)
    expect(out[0]).toBeCloseTo(0.2)
    expect(out[1]).toBeCloseTo(-7)
    expect(out[2]).toBeGreaterThan(0)
    expect(out[3]).toBeGreaterThan(0)
    expect([...out.slice(4)]).toEqual(new Array(8).fill(0))
  })

  it('cá vùng chạy thả vòng dồn dập và mạnh hơn lúc bị dắt', () => {
    expect(fightRing(true).every).toBeLessThan(fightRing(false).every)
    expect(fightRing(true).strength).toBeGreaterThan(fightRing(false).strength)
    // nhịp thả không làm tràn mảng ở mức cao: số vòng còn sống cùng lúc không quá số chỗ
    expect(Math.ceil(RING_LIFE / fightRing(true).every)).toBeLessThanOrEqual(RING_SLOTS)
  })

  it('gió: bão mạnh hơn nắng, sương lặng hơn; chỉ sông có dòng chảy', () => {
    expect(windOf('river', 'storm').strength).toBeGreaterThan(windOf('river', 'sunny').strength)
    expect(windOf('fee_pond', 'fog').calm).toBeGreaterThan(windOf('fee_pond', 'sunny').calm)
    expect(windOf('mountain', 'sunny').strength).toBeLessThan(windOf('river', 'sunny').strength)
    expect(windOf('river', 'sunny').flow).toBeGreaterThan(0)
    expect(windOf('fee_pond', 'sunny').flow).toBe(0)
    const [x, z] = windOf('mountain', 'rain').dir
    expect(Math.hypot(x, z)).toBeCloseTo(1)
  })

  it('bảng khoảng cách tới bờ: trên bờ là 0, giữa hồ là xa nhất, sát bờ thì gần', () => {
    const w = 64
    const h = 28
    const f = shoreField('fee_pond', w, h)
    const at = (x: number, z: number) => {
      const i = Math.floor(((x - SHORE_BOX.x0) / (SHORE_BOX.x1 - SHORE_BOX.x0)) * w)
      const j = Math.floor(((z - SHORE_BOX.z0) / (SHORE_BOX.z1 - SHORE_BOX.z0)) * h)
      return (f[j * w + i]! / 255) * SHORE_MAX
    }
    expect(lakeGroundAt('fee_pond', -40, -40).kind).toBe('land')
    expect(at(-40, -40)).toBe(0)
    expect(at(0, -14)).toBe(SHORE_MAX)
    expect(at(0, -28.5)).toBeLessThan(3) // gần bờ bắc (mép ở z ≈ -30,3)
  })

  it('bảng khoảng cách khớp lakeShoreDistance của terrain.ts (sai không quá một ô) ở mọi địa điểm, trong khu chơi', () => {
    const w = 256
    const h = 112
    const cw = (SHORE_BOX.x1 - SHORE_BOX.x0) / w
    for (const theme of ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon'] as const) {
      {
        const f = shoreField(theme, w, h)
        for (let j = 3; j < h; j += 7) {
          for (let i = 5; i < w; i += 11) {
            const x = SHORE_BOX.x0 + (i + 0.5) * cw
            const z = SHORE_BOX.z0 + ((j + 0.5) / h) * (SHORE_BOX.z1 - SHORE_BOX.z0)
            if (z < PLAY_BOX.z0 || z > PLAY_BOX.z1) continue // ngoài khu chơi: dưới đất nối dài của phông xa
            const got = (f[j * w + i]! / 255) * SHORE_MAX
            const want = lakeGroundAt(theme, x, z).kind === 'land' ? 0 : lakeShoreDistance(theme, x, z, SHORE_MAX)
            expect(Math.abs(got - want), `${theme} (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeLessThan(cw)
          }
        }
      }
    }
  })

  it('xả mồi: viên mồi rải quanh ổ, tất định; bay vồng từ tay rồi chạm nước đúng chỗ', () => {
    const a = chumBalls(CHUM_BED_BALLS, [0.2, -7], 42)
    expect(a).toEqual(chumBalls(CHUM_BED_BALLS, [0.2, -7], 42))
    expect(a).toHaveLength(3)
    for (const b of a) expect(Math.hypot(b.land[0] - 0.2, b.land[1] + 7)).toBeLessThanOrEqual(0.9)
    const hand = [-0.3, 1.05, 1.5] as const
    const b = a[0]!
    expect(chumBallAt(hand, b, b.delay - 0.01).state).toBe('wait')
    const mid = chumBallAt(hand, b, b.delay + CHUM_FLIGHT_S / 2)
    expect(mid.state).toBe('air')
    expect(mid.pos[1]).toBeGreaterThan(hand[1])
    const end = chumBallAt(hand, b, b.delay + CHUM_FLIGHT_S + 0.2)
    expect(end.state).toBe('landed')
    expect(end.pos).toEqual([b.land[0], 0, b.land[1]])
    expect(end.landedFor).toBeCloseTo(0.2)
  })

  it('ổ mồi: đậm thì vệt đục to và rõ, sủi bọt dày; tan hẳn thì không còn gì', () => {
    expect(chumCloud(0)).toEqual({ radius: 0, amount: 0 })
    expect(chumCloud(1).radius).toBeGreaterThan(chumCloud(0.35).radius)
    expect(chumCloud(0.35).amount).toBeLessThan(1)
    // ổ đáy: vệt rộng mà nhạt; cột sương: hẹp mà đậm
    expect(chumCloud(1).amount).toBeLessThan(chumCloud(1, 'column').amount)
    expect(chumCloud(1).radius).toBeGreaterThan(chumCloud(1, 'column').radius)
    expect(chumCloud(0, 'column')).toEqual({ radius: 0, amount: 0 })
    expect(chumBubbleEvery(0)).toBe(Infinity)
    expect(chumBubbleEvery(1)).toBeLessThan(chumBubbleEvery(0.35))
  })
})
