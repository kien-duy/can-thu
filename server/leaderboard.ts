// Bảng xếp hạng: chỉ tính dữ liệu server đã ghi và đã kiểm (bảng catches), không bao giờ tin tổng client gửi.
// Bỏ cá có cờ đáng ngờ (suspect), người chưa có tên hiện, người chọn "Ẩn tôi khỏi bảng xếp hạng".
// Xếp hạng kiểu thi đấu: bằng điểm thì cùng hạng (1, 1, 3); trong cùng hạng ai đạt trước đứng trước.
import { sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { LOCATIONS, SPECIES } from '../src/content'
import type { Leaderboard, LeaderboardRow } from '../src/data/types'
import type { DB } from './db/client'

export const TOP_N = 20
/** Việt Nam dùng UTC+7 quanh năm (không đổi giờ mùa hè), nên mốc tuần tính thẳng, không cần bảng múi giờ. */
const VN_OFFSET_MS = 7 * 3_600_000
const DAY_MS = 86_400_000

export const leaderboardQuery = z.object({
  board: z.enum(['biggest', 'weight', 'species']),
  period: z.enum(['all', 'week']).default('all'),
  location: z
    .string()
    .optional()
    .transform((x) => (x === '' || x === 'all' ? undefined : x))
    .refine((x) => x === undefined || LOCATIONS.some((l) => l.id === x), 'unknown_location'),
  species: z
    .string()
    .optional()
    .transform((x) => (x === '' || x === 'all' ? undefined : x))
    .refine((x) => x === undefined || SPECIES.some((s) => s.id === x), 'unknown_species'),
})
export type LeaderboardQuery = z.infer<typeof leaderboardQuery>

/** Đầu tuần (thứ Hai 00:00 giờ Việt Nam, Asia/Ho_Chi_Minh) chứa thời điểm `t`, tính bằng ms UTC. */
export function weekStartVN(t: number): number {
  const local = t + VN_OFFSET_MS
  const day = Math.floor(local / DAY_MS)
  const weekday = (new Date(day * DAY_MS).getUTCDay() + 6) % 7 // thứ Hai = 0
  return (day - weekday) * DAY_MS - VN_OFFSET_MS
}

/** Hàng xếp hạng kèm user id (chỉ dùng trong server, không gửi ra ngoài). */
export interface RankedRow {
  userId: string
  rank: number
  pos: number
  name: string
  value: number
  speciesId?: string
  total: number
}

/**
 * Câu SQL xếp hạng. `who`: lấy TOP_N hàng đầu, hay chỉ hàng của một người (để biết hạng của mình khi ở ngoài top).
 * Mỗi bảng ra (user_id, value, reached, species_id): reached = lúc đạt điểm đó, dùng để xếp trong cùng hạng.
 */
function boardSql(q: LeaderboardQuery, since: Date | null, who: { top: true } | { userId: string }): SQL {
  const where = [sql`c.suspect is null`]
  if (q.location) where.push(sql`c.location_id = ${q.location}`)
  if (since) where.push(sql`c.caught_at >= ${since.toISOString()}::timestamptz`)
  if (q.board === 'biggest' && q.species) where.push(sql`c.species_id = ${q.species}`)
  const filter = sql.join(where, sql` and `)

  const perUser =
    q.board === 'biggest'
      ? // con nặng nhất của mỗi người; cùng cân nặng thì con câu trước
        sql`select distinct on (c.user_id) c.user_id, c.weight_g::bigint as value, c.caught_at as reached, c.species_id
            from catches c where ${filter}
            order by c.user_id, c.weight_g desc, c.caught_at asc`
      : q.board === 'weight'
        ? // tổng gam; reached = con cá cuối cùng góp vào tổng
          sql`select c.user_id, sum(c.weight_g)::bigint as value, max(c.caught_at) as reached, null::text as species_id
              from catches c where ${filter} group by c.user_id`
        : // số loài khác nhau; reached = lúc câu được loài mới cuối cùng
          sql`select f.user_id, count(*)::bigint as value, max(f.first_at) as reached, null::text as species_id
              from (select c.user_id, c.species_id, min(c.caught_at) as first_at from catches c where ${filter} group by c.user_id, c.species_id) f
              group by f.user_id`

  const pick = 'top' in who ? sql`pos <= ${TOP_N}` : sql`user_id = ${who.userId}`
  return sql`
    with per_user as (${perUser}),
    ranked as (
      select p.user_id, p.value, p.species_id, u.display_name as name,
             rank() over (order by p.value desc)::int as rank,
             row_number() over (order by p.value desc, p.reached asc, u.id)::int as pos,
             count(*) over ()::int as total
      from per_user p join users u on u.id = p.user_id
      where not u.hide_from_boards and u.display_name is not null
    )
    select user_id, value, species_id, name, rank, pos, total from ranked where ${pick} order by pos`
}

type Raw = { user_id: string; value: string | number; species_id: string | null; name: string; rank: number; pos: number; total: number }

async function run(db: DB, q: SQL): Promise<RankedRow[]> {
  const res = (await db.execute(q)) as unknown as { rows: Raw[] }
  return res.rows.map((r) => ({
    userId: r.user_id,
    rank: Number(r.rank),
    pos: Number(r.pos),
    name: r.name,
    value: Number(r.value),
    speciesId: r.species_id ?? undefined,
    total: Number(r.total),
  }))
}

export function boardSince(q: LeaderboardQuery, now: number): Date | null {
  return q.period === 'week' ? new Date(weekStartVN(now)) : null
}

export function topRows(db: DB, q: LeaderboardQuery, now: number) {
  return run(db, boardSql(q, boardSince(q, now), { top: true }))
}

export async function rowOf(db: DB, q: LeaderboardQuery, now: number, userId: string): Promise<RankedRow | null> {
  return (await run(db, boardSql(q, boardSince(q, now), { userId })))[0] ?? null
}

const publicRow = (r: RankedRow, me: string | undefined): LeaderboardRow => ({
  rank: r.rank,
  name: r.name,
  value: r.value,
  ...(r.speciesId ? { speciesId: r.speciesId } : {}),
  me: r.userId === me,
})

/**
 * Bảng xếp hạng trả cho client. Hàng top có thể lấy từ bộ nhớ đệm (cache), hàng của mình luôn đọc mới,
 * để vừa câu xong là thấy hạng mình đổi.
 */
export async function leaderboard(
  db: DB,
  q: LeaderboardQuery,
  now: number,
  me: { id: string; hidden: boolean } | null,
  cached?: { rows: RankedRow[]; at: number },
): Promise<{ result: Leaderboard; top: { rows: RankedRow[]; at: number } }> {
  const top = cached ?? { rows: await topRows(db, q, now), at: now }
  const own = me && !me.hidden ? await rowOf(db, q, now, me.id) : null
  const result: Leaderboard = {
    board: q.board,
    period: q.period,
    location: q.location ?? null,
    species: q.species ?? null,
    weekStart: weekStartVN(now),
    updatedAt: top.at,
    total: own?.total ?? top.rows[0]?.total ?? 0,
    rows: top.rows.map((r) => publicRow(r, me?.id)),
    me: own ? publicRow(own, me?.id) : null,
    hidden: me?.hidden ?? false,
  }
  return { result, top }
}
