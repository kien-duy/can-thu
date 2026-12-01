/**
 * Kiểm dựng cảnh 3D tự động: mọi địa điểm × mọi chỗ ngồi × mọi mức đồ hoạ, cả người chơi, hàng xóm, lối đi và
 * đường đi của thú ghé qua (luật ở scene3d/audit.ts, đất và nước ở scene3d/terrain.ts). Lỗi báo tên vật,
 * địa điểm, chỗ ngồi, mức đồ hoạ và toạ độ, vd.
 *   fee_pond [open, inlet, …] [medium] — umbrella #2 at (-3.25, -27.50): needs land under its whole footprint…
 * Xem vật nào sai ngay trong cảnh: mở game với ?debug=scene (vòng đỏ). Hướng dẫn: replica/scene-audit.md.
 */
import { describe, expect, it } from 'vitest'
import { auditScene, QUALITIES, THEMES } from './audit'
import { sceneryModels } from './layout'
import { LOCATIONS } from '../../content'
import { FAR_BANK_Y, groundAt, lakeAnchors, lakeGroundAt, lakeOf, landOf, NEAR_BANK_Y, PAD_DEPTH, seatKindsOf, seatPose, shoreDistance } from './terrain'
import { npcSeatSpot } from './walkways'

const AUDITS = new Map<string, ReturnType<typeof auditScene>>()
/** Gộp lỗi giống nhau ở nhiều chỗ ngồi / mức đồ hoạ thành một dòng. */
function collect(rules?: string[]) {
  const rows = new Map<string, { seats: Set<string>; qualities: Set<string> }>()
  for (const theme of THEMES)
    for (const seat of seatKindsOf(theme))
      for (const q of QUALITIES) {
        const key = `${theme}/${seat}/${q}`
        if (!AUDITS.has(key)) AUDITS.set(key, auditScene(theme, seat, q))
        const { violations, corridor } = AUDITS.get(key)!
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

describe('kiểm dựng cảnh 3D', { timeout: 60_000 }, () => {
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

describe('đất và nước (terrain.ts)', { timeout: 60_000 }, () => {
  it('ở mọi chỗ ngồi: người chơi ngồi trên bậc câu, phao rơi xuống nước, hàng xóm ở chỗ khác ngồi trên bậc câu của chỗ đó', () => {
    for (const theme of THEMES)
      for (const seat of seatKindsOf(theme)) {
        expect(groundAt(theme, 0.04, 1.5, seat), `${theme}/${seat}`).toMatchObject({ kind: 'land', y: NEAR_BANK_Y })
        for (const d of [3, 7, 12, 16]) expect(groundAt(theme, 0.2, -d, seat).kind, `${theme}/${seat} phao ${d} m`).toBe('water')
        const [x, z] = npcSeatSpot(theme, seat).at
        expect(lakeGroundAt(theme, x, z), `${theme}/${seat} hàng xóm`).toMatchObject({ kind: 'land', y: NEAR_BANK_Y })
        // sau bậc câu là bờ cao
        expect(groundAt(theme, 0, 1 + PAD_DEPTH + 0.5, seat), `${theme}/${seat} sau bậc`).toMatchObject({ kind: 'land', y: FAR_BANK_Y })
      }
  })

  it('đổi chỗ là sang khúc bờ khác: mỗi chỗ ngồi một chỗ riêng trên bờ, nhìn ra nước, cách nhau đủ xa', () => {
    for (const theme of THEMES) {
      const seats = lakeOf(theme).seats
      expect(seatPose(theme, 'open'), theme).toEqual({ x: 0, z: 0, ry: 0 }) // chỗ mặc định trùng hệ hồ
      for (let i = 0; i < seats.length; i++)
        for (let j = i + 1; j < seats.length; j++) expect(Math.hypot(seats[i]!.edge[0] - seats[j]!.edge[0], seats[i]!.edge[1] - seats[j]!.edge[1]), `${theme} ${seats[i]!.kind}–${seats[j]!.kind}`).toBeGreaterThan(14)
    }
  })

  it('khoảng cách tới mép nước đúng ở cả hai phía', () => {
    expect(shoreDistance('river', 0, -2)).toBeCloseTo(3, 1) // dưới nước, mép bậc câu ở z = 1
    expect(shoreDistance('river', 0, 2)).toBeCloseTo(1, 1) // trên bờ
    expect(shoreDistance('river', 0, -14)).toBeGreaterThan(11) // giữa sông: xa cả hai bờ
  })

  it('hồ là một vòng bờ khép kín (không còn hình thang), bến sông thì nước chảy suốt bề ngang khung', () => {
    for (const theme of ['fee_pond', 'mountain'] as const) {
      for (const [x, z] of [[-32, -14], [32, -14], [0, -38], [0, 6]] as const) expect(lakeGroundAt(theme, x, z).kind, `${theme} (${x}, ${z})`).toBe('land')
      // mép hồ lượn: bề ngang mặt nước khác nhau nhiều theo độ sâu (hình thang cũ: đổi đều)
      const span = (z: number) => {
        const xs = Array.from({ length: 1201 }, (_, i) => -60 + i * 0.1).filter((x) => lakeGroundAt(theme, x, z).kind === 'water')
        return xs.length ? xs.at(-1)! - xs[0]! : 0
      }
      const w = [-3, -9, -15, -21, -27].map(span)
      const diffs = w.slice(1).map((v, i) => v - w[i]!)
      expect(Math.max(...diffs) - Math.min(...diffs), `${theme} ${w.map((v) => v.toFixed(1))}`).toBeGreaterThan(3)
    }
    for (const x of [-79, -40, 40, 79]) expect(lakeGroundAt('river', x, -13.5).kind, `river x=${x}`).toBe('water')
    // cây hai bên đứng trên bờ, không đứng giữa nước
    for (const theme of THEMES) for (const p of sceneryModels(theme, 'high').filter((p) => p.tag === 'side trees')) expect(lakeGroundAt(theme, p.x, p.z).kind, `${theme} ${p.x},${p.z}`).toBe('land')
  })

  it('mỗi mảnh đất là đa giác đơn đủ đỉnh, không tự cắt (dựng khối được)', () => {
    for (const theme of THEMES)
      for (const l of landOf(theme, 'shade')) {
        if (l.kind !== 'poly') continue
        expect(l.pts.length).toBeGreaterThanOrEqual(3)
        const n = l.pts.length
        const cross = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) => {
          const o = (p: readonly number[], q: readonly number[], r: readonly number[]) => Math.sign((q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!))
          return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
        }
        for (let i = 0; i < n; i++)
          for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue
            expect(cross(l.pts[i]!, l.pts[(i + 1) % n]!, l.pts[j]!, l.pts[(j + 1) % n]!), `${theme} ${l.id} cạnh ${i} cắt cạnh ${j}`).toBe(false)
          }
      }
  })

  it('mỗi chỗ ngồi trong locations.json có đúng một chỗ trên hình hồ của địa điểm', () => {
    for (const loc of LOCATIONS) {
      const kinds = (loc.seats ?? []).map((s) => s.kind)
      expect(new Set(kinds).size, loc.id).toBe(kinds.length)
      expect([...kinds].sort(), loc.id).toEqual([...seatKindsOf(loc.theme)].sort())
    }
  })

  it('mốc cho thú ghé qua: mép nước dưới chân, giữa hồ trước mặt, bờ bên kia', () => {
    for (const theme of THEMES)
      for (const seat of seatKindsOf(theme)) {
        const a = lakeAnchors(theme, seat)
        expect(lakeGroundAt(theme, ...a.water).kind, `${theme}/${seat}`).toBe('water')
        expect(a.across, `${theme}/${seat}`).toBeGreaterThan(18)
      }
  })
})
