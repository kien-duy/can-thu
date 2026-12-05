// Dọn định kỳ: phiên đăng nhập hết hạn và tài khoản khách bỏ hoang.
// Gọi từ server/index.ts (server production). Dev server Vite không chạy dọn; unit test gọi thẳng sweep().
import { and, inArray, isNull, lt, notExists, sql } from 'drizzle-orm'
import { newPlayer } from '../src/game/player'
import { sweepSessions } from './auth/session'
import type { DB } from './db/client'
import { catches, entitlements, orders, playerState, users, wildlifeSightings } from './db/schema'

const DAY = 24 * 60 * 60 * 1000
/** Khách "trắng" không mở game quá chừng này thì bị xoá. */
export const GUEST_IDLE_MS = 30 * DAY
/** Mỗi câu DELETE xoá tối đa chừng này khách, để không khoá bảng users lâu. */
export const GUEST_BATCH = 500
/** Mỗi lượt dọn chạy tối đa chừng này lô; còn sót thì lượt sau (6 giờ sau) xoá tiếp. */
export const GUEST_MAX_BATCHES = 20

export interface SweepResult {
  sessions: number
  guests: number
}

/**
 * Điều kiện khách "trắng": chưa để lại gì đáng giữ. is_guest, không email, không Google, last_seen_at cũ hơn
 * `cutoff`, không có con cá nào (`catches`), chưa gặp sinh vật nào (`wildlife_sightings`), không có quyền sở hữu
 * hay đơn mua nào (`entitlements`, `orders`), và tiến độ
 * (`player_state`, nếu có) vẫn y như người mới: xu, xp đúng mức khởi đầu, đồ nghề chỉ có bộ được tặng,
 * chưa có đồ trang trí. Mọi món mua (đồ nghề, mồi, vé, quán nước) đều trừ xu, nên đã mua gì là xu khác mức đầu.
 * Bộ đồ tặng đổi trong content/gear.json thì khách cũ không còn khớp và được giữ (lệch về phía an toàn).
 */
function blankGuest(db: DB, cutoff: Date) {
  const start = newPlayer()
  const owned = JSON.stringify(start.owned)
  return and(
    sql`${users.isGuest}`,
    isNull(users.email),
    isNull(users.googleSub),
    lt(users.lastSeenAt, cutoff),
    notExists(db.select({ one: sql`1` }).from(catches).where(sql`${catches.userId} = ${users.id}`)),
    notExists(db.select({ one: sql`1` }).from(wildlifeSightings).where(sql`${wildlifeSightings.userId} = ${users.id}`)),
    // món trả tiền thật, đơn hàng: không bao giờ là khách trắng
    notExists(db.select({ one: sql`1` }).from(entitlements).where(sql`${entitlements.userId} = ${users.id}`)),
    notExists(db.select({ one: sql`1` }).from(orders).where(sql`${orders.userId} = ${users.id}`)),
    notExists(
      db
        .select({ one: sql`1` })
        .from(playerState)
        .where(
          sql`${playerState.userId} = ${users.id} and not (
            ${playerState.coins} = ${start.coins}
            and ${playerState.xp} = ${start.xp}
            and coalesce(${playerState.state} -> 'owned', ${owned}::jsonb) = ${owned}::jsonb
            and coalesce(${playerState.state} -> 'cosmetics' -> 'owned', '[]'::jsonb) = '[]'::jsonb
          )`,
        ),
    ),
  )
}

/**
 * Xoá khách trắng theo lô `batch` dòng, lặp tới khi hết hoặc đủ `maxBatches` lô. Trả về số khách đã xoá.
 * Mọi bảng con (auth_sessions, player_state, fishing_sessions) có `on delete cascade` theo user_id nên đi theo.
 * Điều kiện được xét lại ngay trong câu DELETE (không chỉ lúc chọn), nên khách vừa câu được cá hay vừa mở game
 * giữa chừng không bị xoá nhầm. Mỗi lô là một câu lệnh riêng (tự commit), không giữ khoá suốt cả lượt.
 */
export async function sweepGuests(db: DB, now = new Date(), { batch = GUEST_BATCH, maxBatches = GUEST_MAX_BATCHES } = {}): Promise<number> {
  const cutoff = new Date(now.getTime() - GUEST_IDLE_MS)
  let total = 0
  for (let i = 0; i < maxBatches; i++) {
    const pick = db.select({ id: users.id }).from(users).where(blankGuest(db, cutoff)).limit(batch)
    const gone = await db
      .delete(users)
      .where(and(inArray(users.id, pick), blankGuest(db, cutoff)))
      .returning({ id: users.id })
    total += gone.length
    if (gone.length < batch) break
  }
  return total
}

/** Một lượt dọn: phiên hết hạn, rồi khách trắng theo lô. */
export async function sweep(db: DB, now = new Date(), opts?: Parameters<typeof sweepGuests>[2]): Promise<SweepResult> {
  const sessions = await sweepSessions(db, now)
  const guests = await sweepGuests(db, now, opts)
  return { sessions, guests }
}

/** SWEEP_INTERVAL_MIN: số phút giữa hai lượt dọn. Bỏ trống: 360 (6 giờ). 0 hoặc giá trị không hợp lệ: tắt. */
export function sweepIntervalFromEnv(raw = process.env.SWEEP_INTERVAL_MIN): number {
  if (raw === undefined || raw.trim() === '') return 360
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Chạy sweep() sau `delayMs` rồi cứ mỗi `everyMin` phút. everyMin <= 0: tắt.
 * Trả về hàm dừng. Lỗi chỉ được ghi log, không làm dừng server.
 */
export function startSweeper(getDb: () => Promise<DB>, everyMin: number, delayMs = 5_000, log = console.log): () => void {
  if (!(everyMin > 0)) return () => {}
  const run = async () => {
    try {
      const r = await sweep(await getDb())
      log(`> dọn DB: xoá ${r.sessions} phiên hết hạn, ${r.guests} khách bỏ hoang`)
    } catch (e) {
      console.error('dọn DB lỗi', e)
    }
  }
  let interval: ReturnType<typeof setInterval> | undefined
  const first = setTimeout(() => {
    void run()
    interval = setInterval(() => void run(), everyMin * 60_000)
    interval.unref()
  }, delayMs)
  first.unref()
  return () => {
    clearTimeout(first)
    if (interval) clearInterval(interval)
  }
}
