/**
 * Đồng bộ tiến độ giữa máy này và server khi mạng chập chờn, và khi chủ dự án chơi trên hai máy. Hàm thuần.
 *
 * Mỗi máy giữ một bản sao tiến độ (data/outbox.ts PlayerCache): `version` là version trên server mà bản này dựa
 * vào, `unsynced` = có thay đổi trên máy này chưa lên server. Lúc nối lại được server thì so với bản trên server:
 * - máy này không có gì mới: dùng bản server (máy khác có thể đã chơi tiếp);
 * - server chưa đổi từ lúc đó (cùng version), hoặc bản trên server chính là lần gửi trước của mình (gửi tới nơi mà
 *   mất câu trả lời): gửi bản máy này lên;
 * - cả hai cùng đổi (máy khác đã lưu trong lúc máy này mất mạng): giữ bản có nhiều kinh nghiệm hơn (kinh nghiệm chỉ
 *   tăng, nên đó là bản đã chơi nhiều hơn), bằng nhau thì giữ bản server. Không bỏ lặng lẽ bản nào: người chơi được
 *   báo và có nút đổi sang bản kia (game/store.ts).
 */
import type { StoredPlayer } from '../data/types'

export type Snapshot = Omit<StoredPlayer, 'version'>

export interface LocalSide {
  snap: Snapshot
  /** version trên server mà bản máy này dựa vào */
  base: number
  /** có thay đổi trên máy này chưa lên server */
  unsynced: boolean
}

export type Reconcile =
  /** dùng bản server */
  | { kind: 'server' }
  /** gửi bản máy này lên với expectedVersion này */
  | { kind: 'push'; expected: number }
  /** cả hai cùng đổi: giữ một bên (gửi lên với expectedVersion = version server nếu giữ bản máy này) */
  | { kind: 'conflict'; keep: 'local' | 'server'; expected: number }

export function reconcile(local: LocalSide, server: StoredPlayer | null, lastSent?: Snapshot): Reconcile {
  if (!local.unsynced) return { kind: 'server' }
  if (!server) return { kind: 'push', expected: 0 }
  if (server.version === local.base) return { kind: 'push', expected: server.version }
  if (lastSent && sameSnapshot(server, lastSent)) return { kind: 'push', expected: server.version }
  return { kind: 'conflict', keep: local.snap.xp > server.xp ? 'local' : 'server', expected: server.version }
}

/** Hai bản tiến độ giống hệt nhau (không kể thứ tự khoá: server lưu jsonb, khoá có thể bị xếp lại). */
export function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return a.coins === b.coins && a.xp === b.xp && deepEqual(a.state, b.state)
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const bb = b as unknown[]
    return a.length === bb.length && a.every((x, i) => deepEqual(x, bb[i]))
  }
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}
