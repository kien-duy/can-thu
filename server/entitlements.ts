// Sổ giao dịch và quyền sở hữu do server cấp (issue #2). Phần nền, chưa gắn cổng thanh toán nào (issue #5): chưa có
// đường POST /orders hay IPN. Khi có cổng, đường IPN chỉ cần kiểm chữ ký rồi gọi grantFromOrder (idempotent).
// Xoá tài khoản: đơn ở lại (user_id thành null) để đối chiếu kế toán, quyền sở hữu xoá theo (server/db/schema.ts).
import { and, asc, eq, sql } from 'drizzle-orm'
import { COSMETICS } from '../src/content'
import type { DB } from './db/client'
import { entitlements, orders, type Entitlement, type Order } from './db/schema'
import { GameError } from './game'

/** Món trả tiền thật: đồ trang trí có `premium: true` (content/cosmetics.json), sku trùng id. Chưa món nào có. */
export const PREMIUM_SKUS: ReadonlySet<string> = new Set(COSMETICS.filter((c) => c.premium).map((c) => c.id))
const KNOWN_SKUS: ReadonlySet<string> = new Set(COSMETICS.map((c) => c.id))

export type EntitlementSource = Entitlement['source']

/** Quyền sở hữu của một người, cũ trước. */
export async function listEntitlements(db: DB, userId: string): Promise<{ sku: string; source: EntitlementSource; createdAt: number }[]> {
  const rows = await db.select().from(entitlements).where(eq(entitlements.userId, userId)).orderBy(asc(entitlements.createdAt), asc(entitlements.sku))
  return rows.map((r) => ({ sku: r.sku, source: r.source, createdAt: r.createdAt.getTime() }))
}

/**
 * Bỏ món trả tiền thật mà người này không có quyền khỏi bản lưu client gửi lên (PUT /player): khỏi
 * `cosmetics.owned` và `cosmetics.equipped`. Client không tự thêm được món premium bằng cách sửa bản lưu. Không có
 * món premium nào trong bản lưu thì trả về đúng `state` (không đọc DB). `premium`: chỉ để test thay danh sách.
 */
export async function stripUnowned(db: DB, userId: string, state: unknown, premium: ReadonlySet<string> = PREMIUM_SKUS): Promise<unknown> {
  if (!mentionsPremium(state, premium)) return state
  const owned = new Set((await listEntitlements(db, userId)).map((e) => e.sku))
  return stripPremium(state, owned, premium)
}

function cosmeticsOf(state: unknown): { owned?: unknown; equipped?: unknown } | null {
  if (!state || typeof state !== 'object') return null
  const c = (state as { cosmetics?: unknown }).cosmetics
  return c && typeof c === 'object' ? (c as { owned?: unknown; equipped?: unknown }) : null
}

function mentionsPremium(state: unknown, premium: ReadonlySet<string>): boolean {
  const c = cosmeticsOf(state)
  if (!c || premium.size === 0) return false
  const owned = Array.isArray(c.owned) ? c.owned : []
  const equipped = c.equipped && typeof c.equipped === 'object' ? Object.values(c.equipped) : []
  return [...owned, ...equipped].some((id) => typeof id === 'string' && premium.has(id))
}

/** Hàm thuần của stripUnowned: `has` = các sku người này có quyền. */
export function stripPremium(state: unknown, has: ReadonlySet<string>, premium: ReadonlySet<string> = PREMIUM_SKUS): unknown {
  const c = cosmeticsOf(state)
  if (!c) return state
  const bad = (id: unknown) => typeof id === 'string' && premium.has(id) && !has.has(id)
  const owned = Array.isArray(c.owned) ? c.owned.filter((id) => !bad(id)) : c.owned
  const equipped =
    c.equipped && typeof c.equipped === 'object' && !Array.isArray(c.equipped)
      ? Object.fromEntries(Object.entries(c.equipped as Record<string, unknown>).filter(([, id]) => !bad(id)))
      : c.equipped
  return { ...(state as object), cosmetics: { ...c, owned, equipped } }
}

/** Cấp một quyền (đã có thì giữ dòng cũ). Trả về true nếu vừa cấp mới. */
export async function grantEntitlement(db: DB, userId: string, sku: string, source: EntitlementSource, orderId: string | null = null): Promise<boolean> {
  if (!KNOWN_SKUS.has(sku)) throw new GameError('unknown_sku')
  const rows = await db.insert(entitlements).values({ userId, sku, source, orderId }).onConflictDoNothing().returning({ sku: entitlements.sku })
  return rows.length > 0
}

/** Thu hồi một quyền (hoàn tiền, hỗ trợ cấp nhầm). Trả về true nếu có dòng bị xoá. */
export async function revokeEntitlement(db: DB, userId: string, sku: string): Promise<boolean> {
  const rows = await db
    .delete(entitlements)
    .where(and(eq(entitlements.userId, userId), eq(entitlements.sku, sku)))
    .returning({ sku: entitlements.sku })
  return rows.length > 0
}

/**
 * Tạo đơn chờ trả tiền. Giá do server quyết (sau này lấy từ content, không nhận từ client). Chưa có đường API nào
 * gọi tới (issue #5).
 */
export async function createOrder(db: DB, o: { userId: string; sku: string; amountVnd: number; provider?: string; providerRef?: string }): Promise<Order> {
  if (!KNOWN_SKUS.has(o.sku)) throw new GameError('unknown_sku')
  const itemName = COSMETICS.find((c) => c.id === o.sku)?.nameVi
  const [row] = await db
    .insert(orders)
    .values({ userId: o.userId, sku: o.sku, amountVnd: o.amountVnd, provider: o.provider ?? null, providerRef: o.providerRef ?? null, snapshot: { itemName, currency: 'VND' } })
    .returning()
  return row!
}

export type OrderRef = { orderId: string } | { provider: string; providerRef: string }

export interface GrantResult {
  order: Order
  /** lần gọi này vừa cấp quyền mới (false: đã cấp từ lần trước, hay đơn không còn chủ) */
  granted: boolean
}

/**
 * Đơn đã trả tiền: đánh dấu paid (lần đầu ghi paid_at) và cấp quyền cho chủ đơn, trong một giao dịch. Gọi lại bao
 * nhiêu lần cũng như một lần (IPN gửi lại, người chơi bấm lại). Đơn đã huỷ hay đã hoàn tiền thì không cấp (lỗi
 * order_closed). Chủ đơn đã xoá tài khoản (user_id null): vẫn ghi paid để đối soát, không cấp cho ai.
 * Sẵn cho đường IPN sau này (issue #5): kiểm chữ ký, số tiền xong thì gọi hàm này.
 */
export async function grantFromOrder(db: DB, ref: OrderRef, now = new Date()): Promise<GrantResult> {
  return db.transaction(async (tx) => {
    const where = 'orderId' in ref ? eq(orders.id, ref.orderId) : and(eq(orders.provider, ref.provider), eq(orders.providerRef, ref.providerRef))
    // khoá dòng đơn: hai IPN cùng lúc không cùng cấp
    const [order] = await tx.select().from(orders).where(where).for('update')
    if (!order) throw new GameError('order_not_found', 404)
    if (order.status === 'cancelled' || order.status === 'refunded') throw new GameError('order_closed', 409)
    let paid = order
    if (order.status === 'pending') {
      ;[paid] = await tx.update(orders).set({ status: 'paid', paidAt: now }).where(eq(orders.id, order.id)).returning()
    }
    if (!paid!.userId) return { order: paid!, granted: false }
    const rows = await tx
      .insert(entitlements)
      .values({ userId: paid!.userId, sku: paid!.sku, source: 'purchase', orderId: paid!.id })
      .onConflictDoNothing()
      .returning({ sku: entitlements.sku })
    return { order: paid!, granted: rows.length > 0 }
  })
}

/**
 * Khách bị bỏ khi người chơi chọn sang tài khoản Google (server/app.ts): chuyển quyền sở hữu và đơn của khách sang
 * tài khoản đó trước khi xoá khách, để món đã trả tiền không mất theo.
 */
export async function moveOwnership(db: DB, fromUserId: string, toUserId: string) {
  await db.execute(sql`
    insert into entitlements (user_id, sku, source, order_id, created_at)
    select ${toUserId}, sku, source, order_id, created_at from entitlements where user_id = ${fromUserId}
    on conflict do nothing`)
  await db.update(orders).set({ userId: toUserId }).where(eq(orders.userId, fromUserId))
}
