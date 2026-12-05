// Schema Postgres của Cần Thủ, viết bằng Drizzle. `npm run db:generate` sinh migration trong drizzle/.
// Nguyên tắc (giữ từ bản Supabase cũ):
//   * Nội dung game (loài, địa điểm, đồ nghề, mồi) nằm trong content/*.json. Server đọc chính các file đó
//     để kiểm tra (loài có ở hồ này không, cân nặng có hợp lý không), nên DB không cần bảng tham chiếu.
//   * Mọi dữ liệu của người chơi có cột user_id. Client không bao giờ chạm DB: chỉ gọi API trong server/app.ts,
//     và API luôn lọc theo người đang đăng nhập.
//   * id của ca câu và con cá do client sinh (uuid): gửi lại lần hai thì "on conflict do nothing", nhờ đó
//     hàng đợi offline gửi lại được an toàn.
//   * Thời gian là timestamptz (UTC). Xu và cân nặng (gam) là integer.
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, numeric, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())
const tstz = (name: string) => timestamp(name, { withTimezone: true })

/** Khách được tạo ngay lần đầu mở game. Liên kết Google thì thành tài khoản chính thức, id giữ nguyên. */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    isGuest: boolean('is_guest').notNull().default(true),
    /** email Google đã xác minh (chỉ để hiện trong bảng Tài khoản, không dùng để đăng nhập) */
    email: text('email'),
    googleSub: text('google_sub'),
    /** Tên hiện trên bảng xếp hạng (không bao giờ hiện email). Khách được tên tự động "Cần thủ 4821". */
    displayName: text('display_name'),
    /** Khoá so trùng tên: chữ thường, gộp khoảng trắng (server/names.ts). Trùng khoá là trùng tên. */
    nameKey: text('name_key'),
    /** "Ẩn tôi khỏi bảng xếp hạng" */
    hideFromBoards: boolean('hide_from_boards').notNull().default(false),
    /**
     * Lần cuối mở game (phiên được dùng). Chỉ ghi lại khi mốc cũ hơn vài giờ (server/auth/session.ts), không phải
     * mỗi request. server/sweep.ts dựa vào cột này để dọn khách bỏ hoang.
     */
    lastSeenAt: tstz('last_seen_at').notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('display_name_length', sql`${t.displayName} is null or char_length(${t.displayName}) between 3 and 24`),
    check('account_has_login', sql`${t.isGuest} or ${t.googleSub} is not null`),
    uniqueIndex('users_email_lower').on(sql`lower(${t.email})`),
    uniqueIndex('users_google_sub').on(t.googleSub),
    uniqueIndex('users_name_key').on(t.nameKey),
  ],
)

/** Phiên đăng nhập. Chỉ lưu hash của token trong cookie: lộ bảng này cũng không đăng nhập được. */
export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: tstz('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('auth_sessions_user').on(t.userId), index('auth_sessions_expires').on(t.expiresAt)],
)

/** Ảnh chụp tiến độ (túi đồ, cân phao, chậu mồi, nhiệm vụ). Client là nguồn sự thật; version chống ghi đè giữa hai máy. */
export const playerState = pgTable(
  'player_state',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(0),
    coins: integer('coins').notNull().default(500),
    xp: integer('xp').notNull().default(0),
    state: jsonb('state').notNull().default({}),
    stateSchema: integer('state_schema').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check('player_state_nonneg', sql`${t.version} >= 0 and ${t.coins} >= 0 and ${t.xp} >= 0`)],
)

/** Một ca câu. Hồ dịch vụ: vé theo giờ thật. Sông, hồ núi: miễn phí, không giới hạn giờ. */
export const fishingSessions = pgTable(
  'fishing_sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    locationId: text('location_id').notNull(),
    kind: text('kind', { enum: ['paid_shift', 'free'] }).notNull(),
    ticketCoins: integer('ticket_coins').notNull().default(0),
    startedAt: tstz('started_at').notNull(),
    plannedEndAt: tstz('planned_end_at'),
    endedAt: tstz('ended_at'),
    outcome: text('outcome', { enum: ['sold', 'released', 'mixed', 'abandoned'] }),
    earnedCoins: integer('earned_coins').notNull().default(0),
    /** {kind, tempC, windMs, waterTempC} lúc bắt đầu */
    weather: jsonb('weather').notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('session_kind', sql`${t.kind} in ('paid_shift','free')`),
    check('session_outcome', sql`${t.outcome} is null or ${t.outcome} in ('sold','released','mixed','abandoned')`),
    check('session_coins', sql`${t.ticketCoins} >= 0 and ${t.earnedCoins} >= 0`),
    check('paid_has_end', sql`${t.kind} = 'free' or ${t.plannedEndAt} is not null`),
    check('end_after_start', sql`${t.endedAt} is null or ${t.endedAt} >= ${t.startedAt}`),
    check('planned_after_start', sql`${t.plannedEndAt} is null or ${t.plannedEndAt} > ${t.startedAt}`),
    index('fishing_sessions_user_started').on(t.userId, t.startedAt.desc()),
    // mỗi người chỉ có tối đa một ca đang mở
    uniqueIndex('one_open_session_per_user')
      .on(t.userId)
      .where(sql`${t.endedAt} is null`),
  ],
)

/** Mỗi con cá đã lên bờ: nguồn dữ liệu cho nhật ký và kỷ lục trong sổ tay. */
export const catches = pgTable(
  'catches',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => fishingSessions.id, { onDelete: 'cascade' }),
    speciesId: text('species_id').notNull(),
    locationId: text('location_id').notNull(),
    weightG: integer('weight_g').notNull(),
    caughtAt: tstz('caught_at').notNull(),
    localHour: smallint('local_hour').notNull(),
    weatherKind: text('weather_kind', { enum: ['sunny', 'cloudy', 'rain', 'storm', 'fog'] }).notNull(),
    waterTempC: numeric('water_temp_c', { precision: 4, scale: 1, mode: 'number' }),
    depthCm: integer('depth_cm'),
    bait: jsonb('bait').notNull().default({}),
    rig: jsonb('rig').notNull().default({}),
    fate: text('fate', { enum: ['kept', 'released', 'sold', 'stolen'] })
      .notNull()
      .default('kept'),
    /** chỗ ngồi client gửi (content/locations.json); không gửi thì null */
    seatId: text('seat_id'),
    /**
     * Cờ đáng ngờ (server/plausible.ts), các lý do cách nhau dấu phẩy: too_fast, shift_weight, unknown_seat.
     * null = sạch. Cá đáng ngờ vẫn vào sổ tay nhưng không lên bảng xếp hạng.
     */
    suspect: text('suspect'),
    createdAt: createdAt(),
  },
  (t) => [
    check('catch_weight', sql`${t.weightG} > 0`),
    check('catch_hour', sql`${t.localHour} between 0 and 23`),
    check('catch_weather', sql`${t.weatherKind} in ('sunny','cloudy','rain','storm','fog')`),
    check('catch_depth', sql`${t.depthCm} is null or ${t.depthCm} between 0 and 2000`),
    check('catch_fate', sql`${t.fate} in ('kept','released','sold','stolen')`),
    index('catches_user_caught').on(t.userId, t.caughtAt.desc()),
    index('catches_user_species_weight').on(t.userId, t.speciesId, t.weightG.desc()),
    index('catches_session').on(t.sessionId),
    // bảng xếp hạng chỉ đọc cá sạch: chỉ mục riêng phần (partial) cho đúng các truy vấn trong server/leaderboard.ts
    index('catches_board_species').on(t.speciesId, t.weightG.desc()).where(sql`${t.suspect} is null`),
    index('catches_board_time').on(t.caughtAt).where(sql`${t.suspect} is null`),
    index('catches_board_location').on(t.locationId, t.caughtAt).where(sql`${t.suspect} is null`),
  ],
)

/** Sinh vật đã gặp (bướm, cò, trâu...). Danh mục sinh vật nằm trong content/creatures.json. */
export const wildlifeSightings = pgTable(
  'wildlife_sightings',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    creatureId: text('creature_id').notNull(),
    firstLocation: text('first_location').notNull(),
    firstSeenAt: tstz('first_seen_at').notNull(),
    lastSeenAt: tstz('last_seen_at').notNull(),
    timesSeen: integer('times_seen').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.userId, t.creatureId] }), check('sighting_times', sql`${t.timesSeen} > 0`)],
)

/**
 * Sổ giao dịch mua bằng tiền thật (issue #2). Chưa chọn cổng thanh toán (issue #5): bảng này và
 * server/entitlements.ts là phần nền, chưa có đường IPN nào.
 *
 * Xoá tài khoản: KHÔNG xoá đơn. user_id thành null (on delete set null), đơn ở lại để đối chiếu kế toán, hoàn tiền,
 * khiếu nại với cổng thanh toán; quyền sở hữu (entitlements) thì xoá theo user. `snapshot` chỉ giữ những gì cần cho
 * kế toán mà không định danh người mua (tên món, đơn vị tiền lúc đặt); người trả tiền thì cổng thanh toán giữ.
 */
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** mã món (đồ trang trí trả tiền thật: trùng id trong content/cosmetics.json) */
    sku: text('sku').notNull(),
    amountVnd: integer('amount_vnd').notNull(),
    /** cổng thanh toán (chưa chọn, issue #5); null khi đơn chưa gửi sang cổng nào */
    provider: text('provider'),
    /** mã giao dịch phía cổng: duy nhất theo cổng, để IPN gửi lại nhiều lần cũng chỉ ghi một lần */
    providerRef: text('provider_ref'),
    status: text('status', { enum: ['pending', 'paid', 'refunded', 'cancelled'] })
      .notNull()
      .default('pending'),
    /** {itemName, currency} lúc đặt: nội dung có thể đổi tên món về sau, sổ sách vẫn đúng */
    snapshot: jsonb('snapshot').notNull().default({}),
    createdAt: createdAt(),
    paidAt: tstz('paid_at'),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('order_status', sql`${t.status} in ('pending','paid','refunded','cancelled')`),
    check('order_amount', sql`${t.amountVnd} >= 0`),
    check('order_paid_at', sql`${t.status} not in ('paid','refunded') or ${t.paidAt} is not null`),
    uniqueIndex('orders_provider_ref').on(t.provider, t.providerRef),
    index('orders_user').on(t.userId, t.createdAt.desc()),
  ],
)

/**
 * Quyền sở hữu do server cấp, client không ghi được: món trả tiền thật (purchase), quà thành tích hay hỗ trợ cấp tay
 * (admin, scripts/entitlement.ts). Mỗi người một dòng cho mỗi sku. Xoá tài khoản thì xoá theo (cascade).
 */
export const entitlements = pgTable(
  'entitlements',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sku: text('sku').notNull(),
    source: text('source', { enum: ['purchase', 'achievement', 'admin'] }).notNull(),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sku] }), check('entitlement_source', sql`${t.source} in ('purchase','achievement','admin')`)],
)

export type User = typeof users.$inferSelect
export type Order = typeof orders.$inferSelect
export type Entitlement = typeof entitlements.$inferSelect
