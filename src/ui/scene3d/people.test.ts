import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../content'
import { CHARACTER_MODELS } from './models'
import { EYES, lightness, NPC_LANE_Z, NPC_SPOTS, npcLook, npcTarget, OFFSTAGE_X, playerLook, SKIN, walkAlong, walkPath, type Spot } from './people'

const npcs = LOCATIONS.flatMap((l) => l.npcs ?? [])

describe('người trong cảnh 3D', () => {
  it('mỗi hàng xóm luôn ra cùng một model, cùng màu (tất định)', () => {
    for (const n of npcs) expect(npcLook(n)).toEqual(npcLook({ ...n }))
    // người lạ (thêm vào content sau này) cũng tất định và dùng một trong 4 model
    const x = npcLook({ id: 'nguoi_moi', shirt: '#123456', hat: '#eeeeee' })
    expect(npcLook({ id: 'nguoi_moi', shirt: '#123456', hat: '#eeeeee' })).toEqual(x)
    expect(Object.keys(CHARACTER_MODELS)).toContain(x.model)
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

  it('đích: chỗ ngồi theo thứ tự chỗ; ra quán và về nhà thì đi khuất về hai phía ngược nhau', () => {
    expect(npcTarget({ kind: 'seat', slot: 1 }, 80)).toEqual({ at: NPC_SPOTS[1], seated: true })
    expect(npcTarget({ kind: 'stall' }, 80).at).toEqual([OFFSTAGE_X, NPC_LANE_Z])
    expect(npcTarget({ kind: 'away' }, 80).at).toEqual([-OFFSTAGE_X, NPC_LANE_Z])
    expect(npcTarget({ kind: 'stall' }, 12).at[0]).toBe(-OFFSTAGE_X)
    // quán trong cảnh còn ghế: ngồi ở ghế của quán, quay vào bàn, cất cần
    expect(npcTarget({ kind: 'stall' }, 80, { heel: [22, -31.6], ry: 1.2 })).toEqual({ at: [22, -31.6], seated: true, ry: 1.2, atStall: true })
    expect(npcTarget({ kind: 'away' }, 80, { heel: [22, -31.6], ry: 1.2 }).seated).toBe(false)
  })

  it('đổi chỗ thì đi theo lối sau lưng chỗ ngồi, không cắt ngang người đang ngồi', () => {
    const p = walkPath(NPC_SPOTS[4]!, NPC_SPOTS[3]!)
    expect(p).toEqual([[NPC_SPOTS[4]![0], NPC_LANE_Z], [NPC_SPOTS[3]![0], NPC_LANE_Z], NPC_SPOTS[3]])
    for (const [, z] of p.slice(0, -1)) expect(z).toBeLessThan(Math.min(...NPC_SPOTS.map((s) => s[1])))
    // từ ngoài khung hình vào: đã ở trên lối đi, bỏ chặng lùi ra
    expect(walkPath([OFFSTAGE_X, NPC_LANE_Z], NPC_SPOTS[1]!)).toEqual([[NPC_SPOTS[1]![0], NPC_LANE_Z], NPC_SPOTS[1]])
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
    const path: Spot[] = walkPath(NPC_SPOTS[0]!, [16.5, -31.6])
    let pos: [number, number] = [NPC_SPOTS[0]![0], NPC_SPOTS[0]![1]]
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
