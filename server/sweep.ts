// Dọn định kỳ: phiên đăng nhập hết hạn và tài khoản khách bỏ hoang.
// Gọi từ server/index.ts (server production). Dev server Vite không chạy dọn; unit test gọi thẳng sweep().
import { and, isNull, lt, notExists, sql } from 'drizzle-orm'
import { sweepSessions } from './auth/session'
import type { DB } from './db/client'
import { catches, users } from './db/schema'

const DAY = 24 * 60 * 60 * 1000
/** Khách không mở game quá chừng này (và chưa có con cá nào) thì bị xoá. */
export const GUEST_IDLE_MS = 30 * DAY

export interface SweepResult {
  sessions: number
  guests: number
}

/**
 * Xoá khách bỏ hoang: is_guest, không email, không mật khẩu, không Google, chưa có con cá nào trong `catches`,
 * và last_seen_at cũ hơn GUEST_IDLE_MS. Mọi bảng con (auth_sessions, player_state, fishing_sessions,
 * wildlife_sightings) có `on delete cascade` theo user_id nên đi theo trong cùng câu lệnh.
 * Điều kiện nằm ngay trong câu DELETE (không chọn trước rồi xoá sau), nên khách vừa câu được cá
 * hay vừa mở game giữa chừng không bị xoá nhầm.
 */
export async function sweepGuests(db: DB, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - GUEST_IDLE_MS)
  const gone = await db
    .delete(users)
    .where(
      and(
        sql`${users.isGuest}`,
        isNull(users.email),
        isNull(users.passwordHash),
        isNull(users.googleSub),
        lt(users.lastSeenAt, cutoff),
        notExists(db.select({ one: sql`1` }).from(catches).where(sql`${catches.userId} = ${users.id}`)),
      ),
    )
    .returning({ id: users.id })
  return gone.length
}

/** Một lượt dọn, trong một transaction. */
export async function sweep(db: DB, now = new Date()): Promise<SweepResult> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as DB
    const sessions = await sweepSessions(t, now)
    const guests = await sweepGuests(t, now)
    return { sessions, guests }
  })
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
