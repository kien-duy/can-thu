import { randomUUID } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { memoryDb, type DB } from './db/client'
import { entitlements, orders, users } from './db/schema'
import { createOrder, grantEntitlement, grantFromOrder, listEntitlements, PREMIUM_SKUS, revokeEntitlement, stripPremium } from './entitlements'
import { browserFor, fakeGoogle } from './testing'

// Chưa có món trả tiền thật nào trong content/cosmetics.json: thêm một món giả để thử (chỉ trong test này)
const PREMIUM = 'phao_vang_thu'
vi.mock('../src/content', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/content')>()
  const fake = { id: 'phao_vang_thu', slot: 'float', nameVi: 'Phao vàng (thử)', note: 'Món thử.', premium: true, colours: ['#F2C94C', '#FFFFFF', '#F2C94C', '#1E2A2F'], en: { name: 'Gold float (test)', note: 'Test item.' } }
  return { ...real, COSMETICS: [...real.COSMETICS, fake] }
})

let db: DB
let close: () => Promise<void>
const NOW = Date.parse('2026-12-05T02:00:00Z')

beforeAll(async () => {
  ;({ db, close } = await memoryDb())
})
afterAll(() => close())

const app = () => createApp({ db: async () => db, now: () => NOW })
/** Người chơi vừa tạo gần nhất (khách vừa mở game). */
const newest = async () => (await db.select().from(users).orderBy(desc(users.createdAt)).limit(1))[0]!
async function guest() {
  const b = browserFor(app())
  await b.req('POST', '/session')
  return { b, id: (await newest()).id }
}

describe('món trả tiền thật trong content', () => {
  it('món giả có mặt trong PREMIUM_SKUS; content thật chưa có món nào', async () => {
    expect([...PREMIUM_SKUS]).toEqual([PREMIUM])
  })
})

describe('grantFromOrder', () => {
  it('đơn chờ → paid, cấp quyền; gọi lại (IPN gửi lại) không cấp lần hai, paid_at giữ lần đầu', async () => {
    const { b, id } = await guest()
    const o = await createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000 })
    expect(o).toMatchObject({ status: 'pending', paidAt: null, snapshot: { itemName: 'Phao vàng (thử)', currency: 'VND' } })
    const first = await grantFromOrder(db, { orderId: o.id }, new Date(NOW))
    expect(first.granted).toBe(true)
    expect(first.order).toMatchObject({ status: 'paid', paidAt: new Date(NOW) })
    const again = await grantFromOrder(db, { orderId: o.id }, new Date(NOW + 60_000))
    expect(again.granted).toBe(false)
    expect(again.order.paidAt).toEqual(new Date(NOW))
    expect(await db.select().from(entitlements).where(eq(entitlements.userId, id))).toHaveLength(1)
    expect((await b.req('GET', '/entitlements')).json).toEqual([{ sku: PREMIUM, source: 'purchase', createdAt: expect.any(Number) }])
  })

  it('tìm đơn theo mã giao dịch của cổng; mã trùng trong cùng cổng bị chặn', async () => {
    const { id } = await guest()
    const o = await createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000, provider: 'cong_thu', providerRef: 'GD-1' })
    expect((await grantFromOrder(db, { provider: 'cong_thu', providerRef: 'GD-1' })).order.id).toBe(o.id)
    await expect(createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000, provider: 'cong_thu', providerRef: 'GD-1' })).rejects.toThrow()
  })

  it('đơn đã huỷ / hoàn tiền thì không cấp; đơn không có thì báo', async () => {
    const { id } = await guest()
    const o = await createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000 })
    await db.update(orders).set({ status: 'cancelled' }).where(eq(orders.id, o.id))
    await expect(grantFromOrder(db, { orderId: o.id })).rejects.toMatchObject({ code: 'order_closed' })
    await expect(grantFromOrder(db, { orderId: randomUUID() })).rejects.toMatchObject({ code: 'order_not_found' })
    expect(await listEntitlements(db, id)).toEqual([])
  })

  it('sku lạ thì không tạo đơn, không cấp', async () => {
    const { id } = await guest()
    await expect(createOrder(db, { userId: id, sku: 'khong_co', amountVnd: 1 })).rejects.toMatchObject({ code: 'unknown_sku' })
    await expect(grantEntitlement(db, id, 'khong_co', 'admin')).rejects.toMatchObject({ code: 'unknown_sku' })
  })
})

describe('lưu tiến độ (PUT /player)', () => {
  const save = (cosmetics: object) => ({ coins: 500, xp: 0, state: { cosmetics, other: 1 } })

  it('món premium chưa có quyền bị bỏ khỏi túi và ô đang dùng; có quyền thì giữ', async () => {
    const { b, id } = await guest()
    expect((await b.req('PUT', '/player', { expectedVersion: 0, ...save({ owned: ['phao_la_ma', PREMIUM], equipped: { float: PREMIUM, line: 'x' } }) })).json).toEqual({ version: 1 })
    expect(((await b.req('GET', '/player')).json as { state: unknown }).state).toEqual({ cosmetics: { owned: ['phao_la_ma'], equipped: { line: 'x' } }, other: 1 })

    await grantEntitlement(db, id, PREMIUM, 'admin')
    await b.req('PUT', '/player', { expectedVersion: 1, ...save({ owned: ['phao_la_ma', PREMIUM], equipped: { float: PREMIUM } }) })
    expect(((await b.req('GET', '/player')).json as { state: unknown }).state).toEqual({ cosmetics: { owned: ['phao_la_ma', PREMIUM], equipped: { float: PREMIUM } }, other: 1 })

    // thu hồi (hoàn tiền): lần lưu sau bỏ món đó
    expect(await revokeEntitlement(db, id, PREMIUM)).toBe(true)
    expect(await revokeEntitlement(db, id, PREMIUM)).toBe(false)
    await b.req('PUT', '/player', { expectedVersion: 2, ...save({ owned: [PREMIUM], equipped: { float: PREMIUM } }) })
    expect(((await b.req('GET', '/player')).json as { state: unknown }).state).toEqual({ cosmetics: { owned: [], equipped: {} }, other: 1 })
  })

  it('stripPremium: bản lưu lạ (không có cosmetics, kiểu sai) giữ nguyên, không ném', () => {
    const premium = new Set([PREMIUM])
    expect(stripPremium(null, new Set(), premium)).toBeNull()
    expect(stripPremium({ a: 1 }, new Set(), premium)).toEqual({ a: 1 })
    expect(stripPremium({ cosmetics: { owned: 'x', equipped: [PREMIUM] } }, new Set(), premium)).toEqual({ cosmetics: { owned: 'x', equipped: [PREMIUM] } })
  })
})

describe('xoá tài khoản, đổi tài khoản', () => {
  it('xoá tài khoản: đơn ở lại (user_id null) để đối chiếu kế toán, quyền sở hữu mất theo; IPN tới sau vẫn ghi paid', async () => {
    const { b, id } = await guest()
    const paid = await createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000 })
    await grantFromOrder(db, { orderId: paid.id })
    const late = await createOrder(db, { userId: id, sku: PREMIUM, amountVnd: 25_000 })
    expect((await b.req('DELETE', '/account')).status).toBe(200)
    expect(await db.select().from(entitlements).where(eq(entitlements.userId, id))).toEqual([])
    const kept = await db.select().from(orders).where(eq(orders.id, paid.id))
    expect(kept[0]).toMatchObject({ userId: null, status: 'paid', amountVnd: 25_000, sku: PREMIUM })
    const r = await grantFromOrder(db, { orderId: late.id })
    expect(r).toMatchObject({ granted: false, order: { status: 'paid', userId: null } })
  })

  it('khách chỉ có món đã mua cũng được hỏi khi đăng nhập Google có sẵn; chọn bản Google thì món đó đi theo', async () => {
    const g = fakeGoogle()
    const a2 = createApp({ db: async () => db, now: () => NOW, google: g.options })
    const sub = randomUUID()
    const home = browserFor(a2)
    await g.signIn(home, { sub })
    const b = browserFor(a2)
    await b.req('POST', '/session')
    const me = await newest()
    const o = await createOrder(db, { userId: me.id, sku: PREMIUM, amountVnd: 25_000 })
    await grantFromOrder(db, { orderId: o.id })
    expect(await g.signIn(b, { sub })).toBe('conflict')
    await b.req('POST', '/auth/google/pending', { choice: 'google' })
    expect((await b.req('GET', '/account')).json).toMatchObject({ mode: 'linked' })
    expect((await b.req('GET', '/entitlements')).json).toEqual([expect.objectContaining({ sku: PREMIUM, source: 'purchase' })])
    expect((await db.select().from(orders).where(eq(orders.id, o.id)))[0]!.userId).not.toBe(me.id)
  })
})
