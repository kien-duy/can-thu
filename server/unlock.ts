// Phần DB của lệnh `npm run unlock` (scripts/unlock.ts): tìm một người chơi, biến bản lưu của người đó thành
// tài khoản test mở khoá hết (src/game/unlock.ts). Không có đường API nào gọi tới đây.
import { and, desc, eq, sql } from 'drizzle-orm'
import { levelOf, parsePlayer, type PlayerState } from '../src/game/player'
import { unlockAll } from '../src/game/unlock'
import type { DB } from './db/client'
import { playerState, users, type User } from './db/schema'
import { nameKey } from './names'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Tìm theo email Google (không phân biệt hoa thường), id người chơi (uuid), hoặc tên hiện ("Cần thủ 4821"). */
export async function findUser(db: DB, target: string): Promise<User | undefined> {
  const t = target.trim()
  if (!t) return undefined
  if (UUID.test(t)) return (await db.select().from(users).where(eq(users.id, t.toLowerCase())))[0]
  if (t.includes('@')) return (await db.select().from(users).where(sql`lower(${users.email}) = ${t.toLowerCase()}`))[0]
  return (await db.select().from(users).where(eq(users.nameKey, nameKey(t))))[0]
}

export interface RecentPlayer {
  id: string
  email: string | null
  displayName: string | null
  isGuest: boolean
  createdAt: Date
  lastSeenAt: Date
  catches: number
}

/** Người chơi mở game gần đây nhất, để chọn khi không nhớ email hay tên. */
export async function recentPlayers(db: DB, limit = 10): Promise<RecentPlayer[]> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      isGuest: users.isGuest,
      createdAt: users.createdAt,
      lastSeenAt: users.lastSeenAt,
      // tên cột viết rõ bảng: trong select, drizzle in cột không kèm tên bảng
      catches: sql<number>`(select count(*)::int from catches c where c.user_id = users.id)`,
    })
    .from(users)
    .orderBy(desc(users.lastSeenAt))
    .limit(limit)
  return rows.map((r) => ({ ...r, catches: Number(r.catches) }))
}

export interface UnlockPlan {
  user: User
  /** version của player_state lúc đọc; ghi chỉ khi vẫn bằng số này */
  version: number
  before: PlayerState
  after: PlayerState
}

/** Đọc bản lưu (giống client: parsePlayer trên state + cột xu, xp) và tính bản mở khoá. Chưa ghi gì. */
export async function planUnlock(db: DB, user: User): Promise<UnlockPlan> {
  const [row] = await db.select().from(playerState).where(eq(playerState.userId, user.id))
  // chưa có dòng player_state (chưa mở game lần nào sau khi tạo): như người mới, server cũng tạo với version 0
  const before = row ? parsePlayer({ ...(row.state as object), coins: row.coins, xp: row.xp }) : parsePlayer({})
  return { user, version: row?.version ?? 0, before, after: unlockAll(before) }
}

/** Mấy dòng tóm tắt những gì sẽ đổi. */
export function describePlan(p: UnlockPlan, hide: boolean): string[] {
  const { before: b, after: a } = p
  const added = (x: readonly string[], y: readonly string[]) => y.filter((id) => !x.includes(id))
  const list = (ids: string[]) => (ids.length ? ids.join(', ') : '(đã có hết)')
  const lines = [
    `xu: ${b.coins} → ${a.coins}`,
    `xp: ${b.xp} → ${a.xp} (cấp ${levelOf(b.xp)} → ${levelOf(a.xp)}: mở mọi địa điểm, mọi đồ nghề)`,
    `cần: + ${list(added(b.owned.rods, a.owned.rods))}`,
    `dây: + ${list(added(b.owned.lines, a.owned.lines))}`,
    `phao: + ${list(added(b.owned.floats, a.owned.floats))}`,
    `lưỡi: + ${list(added(b.owned.hooks, a.owned.hooks))}`,
    `đồ trang trí: + ${list(added(b.cosmetics.owned, a.cosmetics.owned))}`,
    `mồi: mỗi nguyên liệu ít nhất ${Math.min(...Object.values(a.stock))} muỗng`,
    `độ bền cần: sửa đầy hết`,
    `lời nhắc lần đầu (xin bật thông báo, gợi ý lưỡi to): coi như đã hiện`,
    `giữ nguyên: sổ tay, cá đã câu, sinh vật đã gặp, thành tích, danh hiệu, nhiệm vụ`,
  ]
  if (hide && !p.user.hideFromBoards) lines.push('bảng xếp hạng: bật "Ẩn tôi khỏi bảng xếp hạng" (tắt lại được trong bảng Tài khoản)')
  return lines
}

/**
 * Ghi bản mở khoá, tăng version (client đang mở với version cũ sẽ bị server từ chối khi lưu và tải lại bản này,
 * xem saveOnce trong src/game/store.ts). Trả về version mới, hoặc -1 nếu bản lưu vừa đổi sau lúc đọc (game đang mở
 * và vừa lưu): khi đó không ghi gì.
 */
export async function applyUnlock(db: DB, p: UnlockPlan, hide: boolean): Promise<number> {
  const { coins, xp, ...state } = p.after
  return db.transaction(async (tx) => {
    await tx.insert(playerState).values({ userId: p.user.id }).onConflictDoNothing()
    const rows = await tx
      .update(playerState)
      .set({ version: sql`${playerState.version} + 1`, coins, xp, state })
      .where(and(eq(playerState.userId, p.user.id), eq(playerState.version, p.version)))
      .returning({ version: playerState.version })
    const v = rows[0]?.version ?? -1
    if (v >= 0 && hide && !p.user.hideFromBoards) await tx.update(users).set({ hideFromBoards: true }).where(eq(users.id, p.user.id))
    return v
  })
}
