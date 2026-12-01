import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { CHARACTER_MODELS } from './models'
import { EYES, lightness, NPC_FAR_M, NPC_NEAR_M, NPC_SCALE, npcLook, npcScaleAt, PLAYER_SCALE, playerLook, SKIN, walkAlong, type Spot } from './people'
import { stallFor } from './stall'
import { lakeGroundAt, lakeOf, polylineDistance, seatKindsOf } from './terrain'
import { npcSeatSpot, npcTarget, offstageOf, walkPath } from './walkways'

const npcs = LOCATIONS.flatMap((l) => l.npcs ?? [])

describe('người trong cảnh 3D', () => {
  it('mỗi hàng xóm luôn ra cùng một model, cùng màu (tất định)', () => {
    for (const n of npcs) expect(npcLook(n)).toEqual(npcLook({ ...n }))
    // người lạ (thêm vào content sau này) cũng tất định và dùng một trong 4 model
    const x = npcLook({ id: 'nguoi_moi', shirt: '#123456', hat: '#eeeeee' })
    expect(npcLook({ id: 'nguoi_moi', shirt: '#123456', hat: '#eeeeee' })).toEqual(x)
    expect(Object.keys(CHARACTER_MODELS)).toContain(x.model)
  })

  it('hàng xóm ở gần cỡ thật như người chơi, xa dần thì to dần, đổi mượt', () => {
    expect(npcScaleAt(0)).toBe(PLAYER_SCALE)
    expect(npcScaleAt(NPC_NEAR_M)).toBe(PLAYER_SCALE)
    expect(npcScaleAt(NPC_FAR_M)).toBeCloseTo(NPC_SCALE, 9)
    expect(npcScaleAt(80)).toBe(NPC_SCALE)
    expect(npcScaleAt(21)).toBeCloseTo((PLAYER_SCALE + NPC_SCALE) / 2, 9)
    // không bao giờ nhỏ đi khi ra xa, và không nhảy cỡ: mỗi 10 cm đổi chưa tới 0,2%
    let prev = npcScaleAt(0)
    for (let d = 0.1; d <= 40; d += 0.1) {
      const s = npcScaleAt(d)
      expect(s).toBeGreaterThanOrEqual(prev)
      expect(s - prev).toBeLessThan(0.002)
      prev = s
    }
  })

  it('cả 4 model đều có người dùng (không chở file thừa)', () => {
    const used = new Set([...npcs.map((n) => npcLook(n).model), playerLook({ shirt: '#000000', hat: '#ffffff', hatRim: '#888888' }).model])
    expect([...used].sort()).toEqual(Object.keys(CHARACTER_MODELS).sort())
  })

  it('hai người cùng model ở cùng hồ vẫn khác áo hoặc quần', () => {
    for (const l of LOCATIONS) {
      const looks = (l.npcs ?? []).map(npcLook)
      for (let i = 0; i < looks.length; i++)
        for (let j = i + 1; j < looks.length; j++) {
          const [a, b] = [looks[i]!, looks[j]!]
          if (a.model === b.model) expect(a.colours.Shirt !== b.colours.Shirt || a.colours.Pants !== b.colours.Pants).toBe(true)
        }
    }
  })

  it('da không còn đen như model gốc, mắt sẫm hơn da rõ rệt; vài người (không phải tất cả) đội nón lá', () => {
    expect(lightness(SKIN)).toBeGreaterThan(0.4)
    expect(lightness(SKIN) - lightness(EYES)).toBeGreaterThan(0.3)
    const hats = npcs.filter((n) => npcLook(n).nonLa)
    expect(hats.length).toBeGreaterThan(0)
    expect(hats.length).toBeLessThan(npcs.length)
  })

  it('người chơi mặc áo và nón theo đồ trang trí', () => {
    const l = playerLook({ shirt: '#7A4E2D', hat: '#E8B931', hatRim: '#A67C12' })
    expect(l.model).toBe('male')
    expect(l.colours.Shirt).toBe('#7A4E2D')
    expect(l.nonLa).toEqual({ hat: '#E8B931', rim: '#A67C12' })
  })

  it('đích: chỗ ngồi thật trên bờ (quay mặt ra nước), ghế quán, hay đi khuất (về nhà, ra sau quán khi quán hết ghế)', () => {
    const s = npcSeatSpot('fee_pond', 'deep')
    expect(npcTarget('fee_pond', { kind: 'seat', seat: 'deep' })).toEqual({ at: s.at, seated: true, ry: s.ry })
    // nhìn ra nước: trước mặt 3 m là nước
    expect(lakeGroundAt('fee_pond', s.at[0] + Math.sin(s.ry) * 3, s.at[1] + Math.cos(s.ry) * 3).kind).toBe('water')
    const off = offstageOf('fee_pond')
    expect(npcTarget('fee_pond', { kind: 'away' }).at).toEqual(off.exit)
    expect(npcTarget('fee_pond', { kind: 'stall' }).at).toEqual(off.overflow)
    expect(off.exit).not.toEqual(off.overflow)
    // quán trong cảnh còn ghế: ngồi ở ghế của quán, quay vào bàn, cất cần
    expect(npcTarget('fee_pond', { kind: 'stall' }, { heel: [22, -31.6], ry: 1.2 })).toEqual({ at: [22, -31.6], seated: true, ry: 1.2, atStall: true })
    expect(npcTarget('fee_pond', { kind: 'away' }, { heel: [22, -31.6], ry: 1.2 }).seated).toBe(false)
  })

  it('đổi chỗ thì lùi ra lối đi sau lưng các bậc câu, đi vòng hồ, không cắt ngang chỗ người khác đang ngồi', () => {
    for (const theme of ['fee_pond', 'mountain'] as const) {
      const kinds = seatKindsOf(theme)
      const lane = lakeOf(theme).lanes[0]!
      for (const a of kinds)
        for (const b of kinds) {
          if (a === b) continue
          const p = walkPath(theme, npcSeatSpot(theme, a).at, npcSeatSpot(theme, b).at)
          expect(p.at(-1), `${a}→${b}`).toEqual(npcSeatSpot(theme, b).at)
          // giữa đường (trừ chặng lùi ra, chặng rẽ vào) là trên lối đi
          for (const q of p.slice(1, -2)) expect(polylineDistance(lane.pts, true, q[0], q[1]), `${theme} ${a}→${b} (${q[0].toFixed(1)}, ${q[1].toFixed(1)})`).toBeLessThan(0.05)
          // không đi qua chỗ ngồi của chỗ thứ ba
          for (const c of kinds) if (c !== a && c !== b) for (const q of p) expect(Math.hypot(q[0] - npcSeatSpot(theme, c).at[0], q[1] - npcSeatSpot(theme, c).at[1])).toBeGreaterThan(1.5)
        }
    }
  })

  it('bến sông: sang chỗ bờ bên kia thì qua đò ở một đầu khúc sông, không lội qua nước', () => {
    const p = walkPath('river', npcSeatSpot('river', 'shade').at, npcSeatSpot('river', 'deep').at)
    const ferry = p.filter((q) => q.length === 3)
    expect(ferry).toHaveLength(1)
    expect(Math.abs(ferry[0]![0])).toBeGreaterThan(70)
    let at: Spot = npcSeatSpot('river', 'shade').at
    for (const q of p) {
      if (q.length !== 3) for (let k = 1; k <= 10; k++) expect(lakeGroundAt('river', at[0] + ((q[0] - at[0]) * k) / 10, at[1] + ((q[1] - at[1]) * k) / 10).kind).toBe('land')
      at = q
    }
    // walkAlong qua đò thì sang ngay bờ bên kia
    const path = [...p]
    let pos: [number, number] = [npcSeatSpot('river', 'shade').at[0], npcSeatSpot('river', 'shade').at[1]]
    for (let i = 0; i < 100_000 && path.length; i++) pos = walkAlong(pos, path, 0.5).pos
    expect(pos).toEqual([...npcSeatSpot('river', 'deep').at])
  })

  it('ra quán: đi lối sau lưng, tới trước quán rồi bước thẳng vào ghế', () => {
    const s = stallFor('fee_pond')!
    const p = walkPath('fee_pond', npcSeatSpot('fee_pond', 'open').at, s.seats[0]!.heel)
    expect(p.at(-1)).toEqual(s.seats[0]!.heel)
    expect(Math.hypot(p.at(-2)![0] - s.seats[0]!.heel[0], p.at(-2)![1] - s.seats[0]!.heel[1])).toBeLessThan(3)
  })
})

describe('đi dọc lối (walkAlong)', () => {
  it('không treo khi bước lẻ để lại phần dư dấu phẩy động (trước đây vòng lặp chạy mãi, treo trang)', () => {
    // bước 0,024 m tới điểm cách 18,59 m: `step - dist * (step / dist)` ra 3,5e-18 chứ không phải 0
    const path: Spot[] = [[18.586081561243212, 0]]
    const r = walkAlong([0, 0], path, 0.024061747482551903)
    expect(r.pos[0]).toBeCloseTo(0.024061747482551903, 12)
    expect(path.length).toBe(1)
  })

  it('đi hết lối qua nhiều khung hình lẻ, dừng đúng đích, rẽ góc khi tới điểm giữa', () => {
    const from = npcSeatSpot('fee_pond', 'inlet').at
    const path: Spot[] = walkPath('fee_pond', from, [16.5, -31.6])
    let pos: [number, number] = [from[0], from[1]]
    let frames = 0
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    while (path.length && frames < 100_000) {
      pos = walkAlong(pos, path, 1.3 * (0.004 + rand() * 0.03)).pos
      frames++
    }
    expect(path.length).toBe(0)
    expect(pos[0]).toBeCloseTo(16.5, 9)
    expect(pos[1]).toBeCloseTo(-31.6, 9)
    // bước dài hơn cả chặng: đi qua điểm giữa, sang chặng sau, hướng theo chặng sau
    const p2: Spot[] = [[1, 0], [1, 1]]
    const r = walkAlong([0, 0], p2, 1.5)
    expect(r.pos[0]).toBeCloseTo(1, 9)
    expect(r.pos[1]).toBeCloseTo(0.5, 9)
    expect(r.heading).toBeCloseTo(0, 9)
  })
})
