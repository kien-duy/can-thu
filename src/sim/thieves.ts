/**
 * Kẻ trộm cá (chủ dự án yêu cầu 2026-12-03): mèo hoang, cò, gấu, gấu mèo lần tới thùng cá cạnh ghế. Người chơi bấm
 * "Đuổi" kịp thì nó bỏ đi; không kịp thì nó lấy một con trong thùng (con nhẹ nhất, xem pickVictim) rồi đi.
 * Trộm được thì vài phút sau có đợt mới đông hơn một con (tới maxWave); đuổi hết một đợt, hoặc hết ca, thì về một con.
 *
 * Hàm thuần, tất định theo rng truyền vào: game/store.ts giữ trạng thái, hẹn báo động, ghi số phận con cá bị trộm.
 * Thời gian là giờ thật (ms), không theo GAME_SPEED; `scale` < 1 chỉ dùng cho chế độ thử nhanh (?fast=1) và test.
 */
import type { FishBox, Thieves } from '../content'
import { between, type Rng } from './rng'

export type ThiefRules = Thieves['rules']

/** Đợt kẻ trộm kế tiếp: tới lúc `at` thì con đầu tiên hiện ra; `size` con, cách nhau staggerSec. */
export interface Wave {
  at: number
  size: number
  /** thứ tự đợt trong ca (0, 1, 2...), để rng mỗi đợt khác nhau */
  n: number
}

export type ThiefState = 'coming' | 'fleeing' | 'stealing' | 'failed'

/** Một con kẻ trộm đang ở trong cảnh. */
export interface ThiefRun {
  /** `${đợt}-${thứ tự}` */
  id: string
  kind: string
  wave: number
  /** lúc hiện ra ở mép cảnh */
  spawnAt: number
  /** lúc tới thùng (bắt đầu loay hoay mở nắp) */
  arriveAt: number
  /** quá lúc này mà chưa bị đuổi thì lấy cá (hoặc chịu thua nếu thùng khoá chống được) */
  deadline: number
  state: ThiefState
  /** lúc đổi sang fleeing / stealing / failed */
  actedAt?: number
  /** lúc rời hẳn cảnh (xoá khỏi danh sách) */
  doneAt?: number
  /** thùng khoá chống được loài này: tới nơi cũng không lấy được gì */
  blocked: boolean
  /** đã nhân awayMul (tab ẩn, văn phòng, bảng mở): chỉ nhân một lần */
  slowed: boolean
  /** con cá bị lấy (để vẽ cá trong miệng và hiện thông báo) */
  fish?: { id: string; speciesId: string; weightG: number }
}

const MIN = 60_000
const SEC = 1000

/**
 * Đợt kế tiếp sau mốc `after`. `size` = số con của đợt đó: 1 thì cách firstGapMin, lớn hơn 1 (đợt leo thang sau một
 * lần trộm được) thì cách escalateGapMin. `scale` thu nhỏ khoảng chờ (chế độ thử nhanh).
 */
export function nextWave(rng: Rng, after: number, size: number, n: number, rules: ThiefRules, scale = 1): Wave {
  const [lo, hi] = size > 1 ? rules.escalateGapMin : rules.firstGapMin
  return { at: after + between(rng, lo, hi) * MIN * scale, size: Math.max(1, Math.min(rules.maxWave, size)), n }
}

/** Thùng đang dùng có chống được loài này không, và mở thêm mất bao lâu (ms). */
export function boxEffect(box: Pick<FishBox, 'openSec' | 'resists'>, kind: string): { blocked: boolean; openMs: number } {
  return { blocked: box.resists.includes(kind), openMs: box.openSec * SEC }
}

/**
 * Các con của một đợt: con thứ i hiện ra sau con trước staggerSec, đi tới thùng mất approachSec (nhân awayMul nếu
 * người chơi đang không nhìn: tab ẩn, chế độ văn phòng, đang mở bảng), rồi loay hoay mở thùng thêm openSec của thùng.
 * `approachScale` thu nhỏ thời gian đi (chế độ thử nhanh).
 */
export function spawnWave(rng: Rng, wave: Wave, kind: string, box: Pick<FishBox, 'openSec' | 'resists'>, rules: ThiefRules, away: boolean, approachScale = 1): ThiefRun[] {
  const eff = boxEffect(box, kind)
  const mul = away ? rules.awayMul : 1
  const out: ThiefRun[] = []
  let at = wave.at
  for (let i = 0; i < wave.size; i++) {
    if (i > 0) at += between(rng, rules.staggerSec[0], rules.staggerSec[1]) * SEC * approachScale
    const walk = between(rng, rules.approachSec[0], rules.approachSec[1]) * SEC * approachScale * mul
    const arriveAt = at + walk
    out.push({ id: `${wave.n}-${i}`, kind, wave: wave.n, spawnAt: at, arriveAt, deadline: arriveAt + eff.openMs * approachScale * mul, state: 'coming', blocked: eff.blocked, slowed: away })
  }
  return out
}

/**
 * Người chơi vừa thôi nhìn (ẩn tab, sang văn phòng, mở bảng) trong lúc kẻ trộm đang tới: phần đường còn lại dài ra
 * awayMul lần. Mỗi con chỉ nhân một lần.
 */
export function slowDown(r: ThiefRun, t: number, rules: ThiefRules): ThiefRun {
  if (r.state !== 'coming' || r.slowed || t >= r.deadline) return r
  const m = rules.awayMul
  const arriveAt = t < r.arriveAt ? t + (r.arriveAt - t) * m : r.arriveAt
  const deadline = arriveAt + (r.deadline - Math.max(t, r.arriveAt)) * m
  return { ...r, arriveAt, deadline, slowed: true }
}

/** Con đang tới mà gần lấy cá nhất (đuổi con này trước). */
export function nextToChase(runs: readonly ThiefRun[], t: number): ThiefRun | undefined {
  return runs.filter((r) => r.state === 'coming' && r.spawnAt <= t).sort((a, b) => a.deadline - b.deadline)[0]
}

/** Đuổi một con: nó quay đầu chạy (bay) đi. Mỗi lần bấm đuổi một con, đợt đông thì phải bấm nhiều lần. */
export function chase(r: ThiefRun, t: number, rules: ThiefRules, scale = 1): ThiefRun {
  if (r.state !== 'coming') return r
  return { ...r, state: 'fleeing', actedAt: t, doneAt: t + rules.fleeSec * SEC * Math.max(scale, 0.4) }
}

export interface Stealable {
  id: string
  speciesId: string
  weightG: number
}

/**
 * Con bị lấy: con nhẹ nhất trong thùng (cùng cân thì con vào thùng trước). Loài Sách Đỏ (`isProtected`) không bao giờ
 * bị lấy: đằng nào cũng phải thả, lấy mất thì người chơi mất +150 kinh nghiệm thả mà không làm gì sai. Chọn con nhẹ
 * nhất để người chơi để ý thì mất rất ít, và không bao giờ mất con cá to đáng nhớ của buổi câu.
 */
export function pickVictim<F extends Stealable>(fish: readonly F[], isProtected: (speciesId: string) => boolean): F | undefined {
  let best: F | undefined
  for (const f of fish) if (!isProtected(f.speciesId) && (!best || f.weightG < best.weightG)) best = f
  return best
}

/** Tới hạn mà không bị đuổi: lấy được `fish` (stealing) hoặc chịu thua (failed: thùng khoá, hoặc thùng hết cá). */
export function act(r: ThiefRun, t: number, fish: Stealable | undefined, rules: ThiefRules, scale = 1): ThiefRun {
  if (r.state !== 'coming') return r
  const done = t + rules.grabSec * SEC * Math.max(scale, 0.4)
  if (r.blocked || !fish) return { ...r, state: 'failed', actedAt: t, doneAt: done }
  return { ...r, state: 'stealing', actedAt: t, doneAt: done, fish: { id: fish.id, speciesId: fish.speciesId, weightG: fish.weightG } }
}

/**
 * Đợt vừa xong (mọi con đã đi): trộm được ít nhất một con cá thì đợt sau đông hơn một con (tối đa maxWave), đuổi hết
 * (hay chỉ gặp thùng khoá) thì về một con.
 */
export function nextSize(runs: readonly ThiefRun[], size: number, rules: ThiefRules): number {
  return runs.some((r) => r.state === 'stealing') ? Math.min(rules.maxWave, size + 1) : 1
}
