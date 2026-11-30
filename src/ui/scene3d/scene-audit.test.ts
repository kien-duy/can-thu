/**
 * Kiểm dựng cảnh 3D tự động: mọi địa điểm × mọi chỗ ngồi × mọi mức đồ hoạ, cả người chơi, hàng xóm, lối đi và
 * đường đi của thú ghé qua (luật ở scene3d/audit.ts, đất và nước ở scene3d/terrain.ts). Lỗi báo tên vật,
 * địa điểm, chỗ ngồi, mức đồ hoạ và toạ độ, vd.
 *   fee_pond [open, inlet, …] [medium] — umbrella #2 at (-3.25, -27.50): needs land under its whole footprint…
 * Xem vật nào sai ngay trong cảnh: mở game với ?debug=scene (vòng đỏ). Hướng dẫn: replica/scene-audit.md.
 */
import { describe, expect, it } from 'vitest'
import { auditScene, QUALITIES, SEAT_KINDS, THEMES } from './audit'
import { sceneryModels } from './layout'
import { FAR_BANK_Y, groundAt, landOf, NEAR_BANK_Y, shoreDistance } from './terrain'

/** Gộp lỗi giống nhau ở nhiều chỗ ngồi / mức đồ hoạ thành một dòng. */
function collect(rules?: string[]) {
  const rows = new Map<string, { seats: Set<string>; qualities: Set<string> }>()
  for (const theme of THEMES)
    for (const seat of SEAT_KINDS)
      for (const q of QUALITIES) {
        const { violations, corridor } = auditScene(theme, seat, q)
        const msgs = [...violations.filter((v) => !rules || rules.includes(v.rule)).map((v) => v.message), ...(!rules || rules.includes('corridor') ? corridor : [])]
        for (const m of msgs) {
          const key = `${theme} — ${m}`
          const row = rows.get(key) ?? { seats: new Set(), qualities: new Set() }
          row.seats.add(seat)
          row.qualities.add(q)
          rows.set(key, row)
        }
      }
  return [...rows].map(([k, r]) => {
    const [theme, ...rest] = k.split(' — ')
    return `${theme} [${[...r.seats].join(', ')}] [${[...r.qualities].join(', ')}] — ${rest.join(' — ')}`
  })
}

describe('kiểm dựng cảnh 3D', () => {
  it('vật trên bờ có đất dưới cả bàn chân và đứng đúng mặt đất (không lơ lửng, không lún)', () => {
    expect(collect(['land', 'height'])).toEqual([])
  })

  it('sen, đá giữa hồ, trâu lội ở dưới nước; lau, cỏ ven bờ, đá bờ, nai, cống ở sát mép nước', () => {
    expect(collect(['water', 'edge'])).toEqual([])
  })

  it('người chơi ngồi lùi vào bờ: gót, mũi chân và bốn chân ghế cách mép nước ≥ 0,3 m', () => {
    expect(collect(['inland'])).toEqual([])
    // có kiểm thật: đủ bàn chân và chân ghế trong danh sách
    const items = auditScene('river', 'open', 'medium').items.filter((it) => it.inland !== undefined)
    expect(items.map((it) => it.name)).toEqual(expect.arrayContaining(['player toe L', 'player toe R', 'player heel L', 'player heel R', 'player stool leg #0', 'player stool leg #3']))
  })

  it('không vật nào, không mảnh đất nào lấn vào hành lang dây và phao', () => {
    expect(collect(['corridor'])).toEqual([])
  })

  it('phông xa (nhà, cây, núi, ruộng, dây điện) nằm ngoài khu chơi, không trên mặt hồ hay sông chảy tiếp', () => {
    expect(collect(['distant'])).toEqual([])
    // có kiểm thật: phông xa có trong danh sách, ở mọi địa điểm
    for (const theme of THEMES) expect(auditScene(theme, 'open', 'low').items.filter((it) => it.distant).length, theme).toBeGreaterThan(50)
  })

  it('vật cứng không đâm vào nhau (thân cây, đá, ghế, người, ô dù), hàng xóm không đi xuyên qua chúng', () => {
    expect(collect(['overlap', 'path'])).toEqual([])
  })
})

describe('đất và nước (terrain.ts)', () => {
  it('chỗ người chơi và hàng xóm ngồi đúng độ cao bờ gần, bờ xa; phao rơi xuống nước', () => {
    for (const theme of THEMES) {
      expect(groundAt(theme, 0.04, 1.5)).toMatchObject({ kind: 'land', y: NEAR_BANK_Y })
      expect(groundAt(theme, 0, -29)).toMatchObject({ kind: 'land', y: FAR_BANK_Y })
      for (const d of [3, 7, 12, 16]) expect(groundAt(theme, 0.2, -d).kind, `${theme} phao ${d} m`).toBe('water')
    }
  })

  it('khoảng cách tới mép nước đúng ở cả hai phía', () => {
    expect(shoreDistance('river', 0, -2)).toBeCloseTo(3, 1) // dưới nước, mép bờ gần ở z = 1
    expect(shoreDistance('river', 0, 2)).toBeCloseTo(1, 1) // trên bờ
    expect(shoreDistance('river', 0, -14)).toBeCloseTo(12, 0) // giữa sông: xa cả hai bờ
  })

  it('mỗi địa điểm đúng kiểu bờ: hồ dịch vụ và hồ núi có bờ hai bên, bến sông thì nước chảy suốt bề ngang', () => {
    for (const theme of ['fee_pond', 'mountain'] as const) for (const x of [-20, 20]) expect(groundAt(theme, x, -15).kind, `${theme} x=${x}`).toBe('land')
    for (const x of [-40, -15, 15, 40]) expect(groundAt('river', x, -15).kind, `river x=${x}`).toBe('water')
    // cây hai bên giờ đứng trên bờ, không đứng giữa nước
    for (const theme of THEMES) for (const p of sceneryModels(theme, 'high').filter((p) => p.tag === 'side trees')) expect(groundAt(theme, p.x, p.z).kind, `${theme} ${p.x},${p.z}`).toBe('land')
  })

  it('mỗi mảnh đất đủ đỉnh để dựng khối (đa giác ≥ 3 đỉnh, chữ nhật không dẹt)', () => {
    for (const theme of THEMES)
      for (const l of landOf(theme, 'shade')) {
        if (l.kind === 'poly') expect(l.pts.length).toBeGreaterThanOrEqual(3)
        else expect(l.x1 > l.x0 && l.z1 > l.z0).toBe(true)
      }
  })
})
