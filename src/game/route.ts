/**
 * Đường dẫn tới màn (phần `#...` của URL): mở thẳng một bảng từ liên kết ("#shop/looks" = Cửa hàng, thẻ Trang trí),
 * giữ URL theo bảng đang mở, quay về đúng bảng sau khi đăng nhập Google (server/app.ts nhận `returnTo` qua OAuth).
 *
 * Hàm thuần, không đụng trình duyệt: server dùng chung `safeReturnTo` để chỉ chuyển hướng về đường trong danh sách
 * này (không thành chuyển hướng mở tới trang lạ). Phần gắn với trình duyệt (lịch sử, nút Back) ở src/ui/router.ts.
 *
 * Đường:
 * - `#shop`, `#shop/gear|bait|looks`: Cửa hàng (thẻ)
 * - `#tray`, `#tray/rig|bait|gear`: Chuẩn bị (thẻ)
 * - `#handbook`, `#quests`, `#account`, `#leaderboard`, `#achievements`, `#settings`, `#help`
 * - `#checkout/<orderId>`: để dành cho trang trả về của cổng thanh toán sau này; hiện chưa làm gì (không mở bảng nào)
 */

export const SHOP_TABS = ['gear', 'bait', 'looks'] as const
export type ShopTab = (typeof SHOP_TABS)[number]
export const TRAY_TABS = ['rig', 'bait', 'gear'] as const
export type TrayTab = (typeof TRAY_TABS)[number]

/** Bảng mở được bằng đường dẫn (Bản đồ hồ cần đang có ca, Báo tự mở theo ngày: không có đường). */
export const ROUTE_PANELS = ['shop', 'tray', 'handbook', 'quests', 'account', 'leaderboard', 'achievements', 'settings', 'help'] as const
export type RoutePanel = (typeof ROUTE_PANELS)[number]

export type Route = { panel: 'shop'; tab?: ShopTab } | { panel: 'tray'; tab?: TrayTab } | { panel: Exclude<RoutePanel, 'shop' | 'tray'> } | { checkout: string }

const ORDER_ID = /^[A-Za-z0-9_-]{1,64}$/
const has = <T extends string>(list: readonly T[], v: string | undefined): v is T => v !== undefined && (list as readonly string[]).includes(v)

/** Đọc một đường ("#shop/looks", "shop/looks"); đường lạ thì null. */
export function parseRoute(hash: string): Route | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (raw.length === 0 || raw.length > 80) return null
  const parts = raw.split('/')
  if (parts.length > 2) return null
  const [head, sub] = parts
  if (head === 'checkout') return sub !== undefined && ORDER_ID.test(sub) ? { checkout: sub } : null
  if (head === 'shop') {
    if (sub === undefined) return { panel: 'shop' }
    return has(SHOP_TABS, sub) ? { panel: 'shop', tab: sub } : null
  }
  if (head === 'tray') {
    if (sub === undefined) return { panel: 'tray' }
    return has(TRAY_TABS, sub) ? { panel: 'tray', tab: sub } : null
  }
  if (sub !== undefined || !has(ROUTE_PANELS, head)) return null
  return { panel: head as Exclude<RoutePanel, 'shop' | 'tray'> }
}

/** Đường của một màn, không có "#"; null = màn không có đường (rỗng). */
export function routePath(r: Route | null): string {
  if (!r) return ''
  if ('checkout' in r) return `checkout/${r.checkout}`
  return 'tab' in r && r.tab ? `${r.panel}/${r.tab}` : r.panel
}

/** Đường cho bảng đang mở (kèm thẻ đang chọn nếu bảng có thẻ); bảng không có đường thì null. */
export function routeOf(panel: string | null, tabs: { shop?: string; tray?: string } = {}): Route | null {
  if (panel === 'shop') return has(SHOP_TABS, tabs.shop) ? { panel, tab: tabs.shop } : { panel }
  if (panel === 'tray') return has(TRAY_TABS, tabs.tray) ? { panel, tab: tabs.tray } : { panel }
  return panel !== null && has(ROUTE_PANELS, panel) ? ({ panel } as Route) : null
}

/**
 * Chỗ quay về sau khi đăng nhập Google: chỉ nhận đường có trong danh sách trên (viết lại cho gọn), còn lại null.
 * Không bao giờ trả về thứ gì có "//", ":", "?" hay ký tự lạ, nên ghép sau "/#" vẫn là trang game.
 */
export function safeReturnTo(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const r = parseRoute(raw)
  return r ? routePath(r) : null
}
