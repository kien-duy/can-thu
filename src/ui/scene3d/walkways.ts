/**
 * Chỗ ngồi và lối đi của hàng xóm quanh hồ (hệ hồ, terrain.ts): hàng xóm ngồi đúng chỗ ngồi thật của họ trên bờ,
 * quay mặt ra nước; đổi chỗ, ra quán, về nhà thì lùi ra lối đi sau lưng các bậc câu, đi dọc lối, rồi rẽ vào chỗ mới.
 * Bến sông: mỗi bờ một lối, sang bờ kia thì đi ra một đầu khúc sông (xa, khuất trong sương) rồi qua đò sang lối bờ
 * bên kia (chặng `jump`: hiện ngay ở bờ bên kia, không lội qua sông).
 *
 * Hàm thuần: people3d.tsx đi theo đây, bố cục cây cỏ (layout.ts) chừa các lối này, bài kiểm tra cảnh (audit.ts) lấy
 * mẫu đúng các lối này để xem có đi trên đất, không xuyên gốc cây không.
 */
import type { Spot } from './people'
import { stallFor, stallPose } from './stall'
import { lakeOf, NPC_HEEL, type P2, type SeatKind, seatGeo, type Theme, toLake } from './terrain'

/** Chỗ ngồi câu của hàng xóm ở chỗ ngồi kiểu `kind`: gót chân (hệ hồ) và hướng mặt (nhìn ra nước). */
export function npcSeatSpot(theme: Theme, kind: SeatKind): { at: P2; ry: number } {
  const pose = seatGeo(theme, kind).pose
  return { at: toLake(pose, NPC_HEEL[0], NPC_HEEL[1]), ry: Math.PI + pose.ry }
}

type Lane = { pts: P2[]; closed: boolean; cum: number[]; len: number }
type Proj = { lane: number; s: number; p: P2 }

type Net = {
  lanes: Lane[]
  /** chặng rẽ vào từng đích (chỗ ngồi, ghế quán, chỗ khuất): [điểm trên lối, ..., đích] */
  legs: Map<string, P2[]>
  /** đích ra quán khi quán hết ghế (đi vòng ra sau quán rồi khuất), đích về nhà */
  overflow: P2 | null
  exit: P2
}

const key = (p: readonly number[]) => `${p[0]!.toFixed(3)},${p[1]!.toFixed(3)}`

function mkLane(pts: P2[], closed: boolean): Lane {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  const close = closed ? Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) : 0
  return { pts, closed, cum, len: cum.at(-1)! + close }
}

function project(lanes: Lane[], x: number, z: number): Proj {
  let best: Proj & { d: number } = { lane: 0, s: 0, p: lanes[0]!.pts[0]!, d: Infinity }
  lanes.forEach((l, li) => {
    const n = l.pts.length
    for (let i = 0; i < (l.closed ? n : n - 1); i++) {
      const a = l.pts[i]!
      const b = l.pts[(i + 1) % n]!
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const seg = Math.hypot(dx, dz) || 1e-9
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (seg * seg)))
      const p: P2 = [a[0] + dx * t, a[1] + dz * t]
      const d = Math.hypot(x - p[0], z - p[1])
      if (d < best.d) best = { lane: li, s: l.cum[i]! + t * seg, p, d }
    }
  })
  return best
}

const NETS = new Map<Theme, Net>()
function netOf(theme: Theme): Net {
  let net = NETS.get(theme)
  if (net) return net
  const g = lakeOf(theme)
  const lanes = g.lanes.map((l) => mkLane(l.pts, l.closed))
  const legs = new Map<string, P2[]>()
  const leg = (to: P2, via: P2[] = []) => legs.set(key(to), [project(lanes, ...(via[0] ?? to)).p, ...via, to])
  for (const s of g.seats) leg(npcSeatSpot(theme, s.kind).at)
  const stall = stallFor(theme)
  const pose = stallPose(theme)
  let overflow: P2 | null = null
  if (stall && pose) {
    // ghế quán: tới trước quán ngay chỗ ghế rồi bước thẳng vào (không xuyên bàn, quầy)
    stall.seats.forEach((s, i) => leg(s.heel, [toLake(pose, i ? 1.4 : -1.4, 2.6)]))
    overflow = toLake(pose, 4.6, -1.5)
    leg(overflow, [toLake(pose, 4.6, 2.6)])
  }
  leg(g.exit)
  net = { lanes, legs, overflow, exit: g.exit }
  NETS.set(theme, net)
  return net
}

/** Mọi lối đi và chặng rẽ (hệ hồ), để chừa trống và để kiểm: lối chính khép kín hay không, các chặng rẽ là đường hở. */
export function walkLines(theme: Theme): { pts: P2[]; closed: boolean; name: string }[] {
  const net = netOf(theme)
  return [...net.lanes.map((l, i) => ({ pts: l.pts, closed: l.closed, name: `lane ${i}` })), ...[...net.legs].map(([k, pts]) => ({ pts, closed: false, name: `step-in to ${k}` }))]
}

/** Đích ngoài tầm mắt: về nhà, hay ra quán khi quán hết ghế (đi vòng ra sau quán). */
export const offstageOf = (theme: Theme) => ({ exit: netOf(theme).exit, overflow: netOf(theme).overflow })

/** Các đỉnh của lối `l` đi từ quãng s1 tới s2 (không gồm hai đầu), theo chiều tăng hoặc giảm. */
function between(l: Lane, s1: number, s2: number, forward: boolean): P2[] {
  const out: P2[] = []
  const n = l.pts.length
  if (!l.closed) {
    if (forward) {
      for (let i = 0; i < n; i++) if (l.cum[i]! > s1 && l.cum[i]! < s2) out.push(l.pts[i]!)
    } else for (let i = n - 1; i >= 0; i--) if (l.cum[i]! < s1 && l.cum[i]! > s2) out.push(l.pts[i]!)
    return out
  }
  // vòng khép kín: đi tiếp qua chỗ nối nếu cần
  const span = forward ? (s2 - s1 + l.len) % l.len : (s1 - s2 + l.len) % l.len
  const idx = l.cum.map((c, i) => ({ i, d: forward ? (c - s1 + l.len) % l.len : (s1 - c + l.len) % l.len }))
  idx.sort((a, b) => a.d - b.d)
  for (const { i, d } of idx) if (d > 1e-6 && d < span - 1e-6) out.push(l.pts[i]!)
  return out
}

/** Lối từ quãng a tới quãng b: cùng lối thì đi đường ngắn; khác lối (sông) thì ra đầu khúc sông, qua đò, đi tiếp. */
function route(lanes: Lane[], a: Proj, b: Proj): Spot[] {
  const la = lanes[a.lane]!
  if (a.lane === b.lane) {
    if (!la.closed) return between(la, a.s, b.s, b.s > a.s)
    const fwd = (b.s - a.s + la.len) % la.len
    return between(la, a.s, b.s, fwd <= la.len - fwd)
  }
  const lb = lanes[b.lane]!
  // qua đò ở đầu nào gần hơn
  const viaStart = a.s + b.s
  const viaEnd = la.len - a.s + (lb.len - b.s)
  if (viaStart <= viaEnd) return [...between(la, a.s, -1, false), la.pts[0]!, [lb.pts[0]![0], lb.pts[0]![1], 1], ...between(lb, -1, b.s, true)]
  return [...between(la, a.s, la.len + 1, true), la.pts.at(-1)!, [lb.pts.at(-1)![0], lb.pts.at(-1)![1], 1], ...between(lb, lb.len + 1, b.s, false)]
}

/**
 * Lối đi từ chỗ đang đứng tới đích (hệ hồ): đang ở một đích có chặng rẽ thì lùi ra theo chặng đó, không thì bước thẳng
 * ra lối gần nhất; đi dọc lối; rồi rẽ vào đích theo chặng của đích. Bỏ các điểm trùng nhau.
 */
export function walkPath(theme: Theme, from: Spot, to: Spot): Spot[] {
  const net = netOf(theme)
  const out: Spot[] = []
  const fromLeg = net.legs.get(key(from))
  const toLeg = net.legs.get(key(to))
  const start: P2 = fromLeg ? fromLeg[0]! : project(net.lanes, from[0], from[1]).p
  const end: P2 = toLeg ? toLeg[0]! : project(net.lanes, to[0], to[1]).p
  if (fromLeg) out.push(...[...fromLeg].reverse().slice(1))
  else out.push(start)
  const a = project(net.lanes, ...start)
  const b = project(net.lanes, ...end)
  out.push(...route(net.lanes, a, b), end)
  out.push(...(toLeg ? toLeg.slice(1) : [to]))
  const clean: Spot[] = []
  let at: Spot = from
  for (const p of out) {
    if (Math.hypot(p[0] - at[0], p[1] - at[1]) < 0.05 && p.length < 3) continue
    clean.push(p)
    at = p
  }
  return clean
}

/**
 * Đích của một hàng xóm: chỗ ngồi câu, ghế ở quán nước (`stallSeat`: ghế còn trống ở quán trong cảnh), hoặc khuất
 * (ra sau quán khi quán hết ghế, đường về nhà). ry: hướng mặt khi ngồi; atStall: ngồi ở quán (cất cần, ngồi ghế quán).
 */
export function npcTarget(
  theme: Theme,
  where: { kind: 'seat'; seat: SeatKind } | { kind: 'stall' } | { kind: 'away' },
  stallSeat?: { heel: Spot; ry: number },
): { at: Spot; seated: boolean; ry?: number; atStall?: boolean } {
  if (where.kind === 'seat') {
    const s = npcSeatSpot(theme, where.seat)
    return { at: s.at, seated: true, ry: s.ry }
  }
  if (where.kind === 'stall' && stallSeat) return { at: stallSeat.heel, seated: true, ry: stallSeat.ry, atStall: true }
  const off = offstageOf(theme)
  return { at: where.kind === 'stall' && off.overflow ? off.overflow : off.exit, seated: false }
}
