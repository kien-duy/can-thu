import { type ThiefRun, thiefPhase } from '../sim/thieves'
import type { SceneLayout } from './crossSection'

/**
 * Kẻ trộm cá (sim/thieves.ts) và vịt trong mặt cắt 2D: vị trí, dáng theo thời gian, thuần và tất định; `ui/Thief2D.tsx`
 * chỉ vẽ. Thùng cá đặt dưới đất sau lưng người câu (bên trái ghế, xa nước); mèo, gấu, gấu mèo đi từ mép trái màn
 * vào, cò bay từ trên trời phía hồ sà xuống. Bị đuổi: quay đầu chạy (bay) đi; lấy được cá: cúi vào thùng rồi ngậm
 * (cầm) cá chạy đi về mép trái, cò bay lên cao về phía hồ (sim/thieves.ts thiefPhase: cúi, chạy bao lâu).
 * Cá sấu (Sông Amazon) thì ngược lại: nổi lên ở mặt nước ngoài mép bờ, bò chậm lên dốc bờ tới cạnh phải thùng (mõm
 * quay về thùng), lấy cá thì ngậm cá trườn về nước rồi chìm; bị đuổi thì quẫy đuôi trườn nhanh xuống nước, lặn mất.
 * Giảm chuyển động (calm): không nhún nhảy, không vỗ cánh; vẫn đi tới (đó là thông tin), lúc đi khỏi thì đứng yên mờ dần.
 */

export interface Thief2D {
  x: number
  /** chân chạm đất (con đứng), tâm thân (con bay) */
  y: number
  /** 1 = đầu quay sang phải */
  face: 1 | -1
  /** 0..1: đang bước (nhún), đang cào thùng */
  step: number
  dig: number
  flying: boolean
  carry: boolean
  alpha: number
}

/** Chỗ thùng cá trong mặt cắt (tâm đáy thùng) và cỡ (px). */
export function box2d(l: SceneLayout): { x: number; y: number; w: number; h: number } {
  return { x: Math.round(Math.max(l.seatX - 58 * l.k, 30 * l.k)), y: l.waterY - 34 * l.k, w: 26 * l.k, h: 16 * l.k }
}

const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u

/** Nửa bề ngang thân (đơn vị vẽ), để đứng sát mà không đè thùng. */
export const HALF_2D: Record<string, number> = { meo: 14, co: 10, gau: 34, gau_meo: 16, ca_sau: 6 }

/**
 * Mặt bờ bên này tại x (px): mặt đất phẳng (thùng cá, người câu) tới bankX - 46k, rồi dốc cong xuống mép nước ở bankX
 * (cùng đường viền bờ trong CrossSection.tsx); ngoài mép là mặt nước.
 */
export function nearBankY(l: SceneLayout, x: number): number {
  const top = l.waterY - 34 * l.k
  const x0 = l.bankX - 46 * l.k
  if (x <= x0) return top
  if (x >= l.bankX) return l.waterY
  const u = (x - x0) / (l.bankX - x0)
  return top + (l.waterY - top) * u * u
}

/** Cá sấu nổi: chìm chừng này (đơn vị k) dưới mặt nước, lặn mất thì chìm thêm DIVE_2D. */
const FLOAT_2D = 3
const DIVE_2D = 16

/** Cá sấu trong mặt cắt: từ nước lên bờ tới thùng, rồi về nước. */
function caiman2d(r: ThiefRun, i: number, l: SceneLayout, t: number, calm: boolean): Thief2D | null {
  const b = box2d(l)
  const k = l.k
  const start = l.bankX + (40 + i * 26) * k
  const endX = b.x + b.w / 2 + (4 + i * 22) * k
  const y = (x: number) => (x >= l.bankX ? l.waterY + FLOAT_2D * k : nearBankY(l, x))
  const at = (tt: number) => lerp(start, endX, clamp01((tt - r.spawnAt) / Math.max(1, r.arriveAt - r.spawnAt)))
  const wob = (speed: number) => (calm ? 0 : Math.abs(Math.sin(t / speed)))
  if (r.state === 'coming' || r.actedAt === undefined || r.doneAt === undefined) {
    const u = clamp01((t - r.spawnAt) / Math.max(1, r.arriveAt - r.spawnAt))
    const x = at(t)
    const rise = ease(clamp01(u / 0.2))
    const arrived = t >= r.arriveAt
    return { x, y: y(x) + (1 - rise) * DIVE_2D * k, face: -1, step: arrived ? 0 : wob(200), dig: arrived ? (calm ? 0.4 : 0.4 + Math.sin(t / 260) * 0.4) : 0, flying: false, carry: false, alpha: Math.min(1, 0.3 + rise) }
  }
  const ph = thiefPhase(r, t)
  if (ph.phase === 'gone') return null
  const fromX = at(r.actedAt)
  if (ph.phase === 'grab') return { x: fromX, y: y(fromX), face: -1, step: 0, dig: r.state === 'stealing' ? 1 : 0.4, flying: false, carry: false, alpha: 1 }
  const u = ph.u
  const carry = r.state === 'stealing'
  if (calm) return { x: fromX, y: y(fromX), face: -1, step: 0, dig: 0, flying: false, carry, alpha: 1 - u }
  const fast = r.state === 'fleeing'
  const x = lerp(fromX, start, ease(clamp01(u / (fast ? 0.7 : 0.8))))
  const sink = ease(clamp01((u - (fast ? 0.55 : 0.65)) / 0.35)) * DIVE_2D * k
  // quay đầu ra nước; bị đuổi thì quẫy đuôi (step lớn, nhanh)
  return { x, y: y(x) + sink, face: 1, step: wob(fast ? 60 : 150), dig: 0, flying: false, carry, alpha: 1 - ease(clamp01((u - 0.8) / 0.2)) }
}

/** Dáng con thứ i của đợt lúc t (null = chưa hiện, đã đi khuất). */
export function thief2d(r: ThiefRun, i: number, l: SceneLayout, t: number, calm = false): Thief2D | null {
  if (t < r.spawnAt) return null
  if (r.kind === 'ca_sau') return caiman2d(r, i, l, t, calm)
  const b = box2d(l)
  const k = l.k
  const half = (HALF_2D[r.kind] ?? 14) * k
  // màn hẹp (điện thoại dọc): sát mép trái không đủ chỗ thì đứng đè một phần thùng, không bao giờ qua phía người câu
  const endX = Math.min(b.x - 2 * k, Math.max(half * 0.8 + i * 6 * k, b.x - b.w / 2 - half - i * (half * 1.4)))
  const ground = b.y
  const heron = r.kind === 'co'
  const start = heron ? { x: l.bankX + 60 * k, y: l.waterY - 200 * k } : { x: -half * 2 - i * 20 * k, y: ground }
  const at = (tt: number): { x: number; y: number; flying: boolean } => {
    const u = clamp01((tt - r.spawnAt) / Math.max(1, r.arriveAt - r.spawnAt))
    if (heron) return { x: lerp(start.x, endX, ease(u)), y: u < 1 ? lerp(start.y, ground, ease(u)) : ground, flying: u < 0.95 }
    return { x: lerp(start.x, endX, u), y: ground, flying: false }
  }
  const wob = (speed: number) => (calm ? 0 : Math.abs(Math.sin(t / speed)))
  if (r.state === 'coming' || r.actedAt === undefined || r.doneAt === undefined) {
    const p = at(t)
    const arrived = t >= r.arriveAt
    return { x: p.x, y: p.y, face: heron && !arrived ? -1 : 1, step: arrived ? 0 : wob(90), dig: arrived ? (calm ? 0.5 : 0.5 + Math.sin(t / 140) * 0.5) : 0, flying: p.flying, carry: false, alpha: 1 }
  }
  const ph = thiefPhase(r, t)
  if (ph.phase === 'gone') return null
  const from = at(r.actedAt)
  if (ph.phase === 'grab') return { x: from.x, y: from.y, face: 1, step: 0, dig: r.state === 'stealing' ? 1 : 0.5, flying: false, carry: false, alpha: 1 }
  const u = ph.u
  const carry = r.state === 'stealing'
  if (calm) return { x: from.x, y: from.y, face: 1, step: 0, dig: 0, flying: false, carry, alpha: 1 - u }
  const v = ease(u)
  const alpha = 1 - ease(clamp01((u - 0.8) / 0.2))
  if (heron) return { x: lerp(from.x, l.bankX + 160 * k, v), y: lerp(from.y, l.waterY - 240 * k, ease(clamp01(u / 0.7))), face: 1, step: 0, dig: 0, flying: true, carry, alpha }
  return { x: lerp(from.x, start.x, v), y: ground, face: -1, step: wob(55), dig: 0, flying: false, carry, alpha }
}

/** Vịt thứ i trong n con: bơi qua lại chậm trên mặt nước giữa bờ và chỗ quăng xa, tránh quanh phao. */
export function duck2d(i: number, n: number, l: SceneLayout, t: number, floatX: number, calm = false): { x: number; dive: number; face: 1 | -1 } {
  const lo = l.bankX + 40 * l.k
  const hi = l.w - 30 * l.k
  const span = Math.max(1, hi - lo)
  const speed = (calm ? 0.004 : 0.008) * (1 + (i % 3) * 0.3) // px mỗi ms trên span 1000
  const raw = ((t * speed * (span / 1000) + (span * (i + 0.5)) / Math.max(1, n)) % (2 * span) + 2 * span) % (2 * span)
  let x = lo + (raw < span ? raw : 2 * span - raw)
  const face: 1 | -1 = raw < span ? 1 : -1
  // tránh phao: dạt ra ngoài 40 px quanh phao
  const clear = 40 * l.k
  if (Math.abs(x - floatX) < clear) x = floatX + Math.sign(x - floatX || 1) * clear
  let dive = 0
  if (!calm) {
    const period = 26_000 + i * 7_000
    const k = (t + i * 9_000) % period
    if (k < 2_400) dive = Math.sin((Math.PI * k) / 2_400)
  }
  return { x, dive, face }
}
