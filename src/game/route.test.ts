import { describe, expect, it } from 'vitest'
import { parseRoute, routeOf, routePath, safeReturnTo } from './route'

describe('đường dẫn tới màn', () => {
  it('đọc đường của bảng, bảng có thẻ, trang trả về thanh toán', () => {
    expect(parseRoute('#shop/looks')).toEqual({ panel: 'shop', tab: 'looks' })
    expect(parseRoute('shop/gear')).toEqual({ panel: 'shop', tab: 'gear' })
    expect(parseRoute('#shop')).toEqual({ panel: 'shop' })
    expect(parseRoute('#tray/bait')).toEqual({ panel: 'tray', tab: 'bait' })
    expect(parseRoute('#handbook')).toEqual({ panel: 'handbook' })
    expect(parseRoute('#quests')).toEqual({ panel: 'quests' })
    expect(parseRoute('#account')).toEqual({ panel: 'account' })
    expect(parseRoute('#leaderboard')).toEqual({ panel: 'leaderboard' })
    expect(parseRoute('#checkout/ord_123-x')).toEqual({ checkout: 'ord_123-x' })
  })

  it('đường lạ, thẻ lạ, thừa phần: null', () => {
    for (const h of ['', '#', '#nope', '#shop/rig', '#tray/looks', '#handbook/x', '#shop/looks/x', '#checkout', '#checkout/', '#checkout/a b', '#map', '#news', '#SHOP', `#checkout/${'a'.repeat(65)}`])
      expect(parseRoute(h), h).toBeNull()
  })

  it('viết đường từ bảng đang mở, đọc lại ra đúng nó', () => {
    expect(routePath(routeOf('shop', { shop: 'looks' }))).toBe('shop/looks')
    expect(routePath(routeOf('shop'))).toBe('shop')
    expect(routePath(routeOf('tray', { tray: 'bait', shop: 'looks' }))).toBe('tray/bait')
    expect(routePath(routeOf('quests', { shop: 'looks' }))).toBe('quests')
    // bảng không có đường (Bản đồ hồ, Báo), không bảng nào: rỗng
    expect(routePath(routeOf('map'))).toBe('')
    expect(routePath(routeOf('news'))).toBe('')
    expect(routePath(routeOf(null))).toBe('')
    for (const p of ['shop/bait', 'tray/gear', 'handbook', 'settings', 'help', 'achievements', 'checkout/abc']) expect(routePath(parseRoute(p))).toBe(p)
  })

  it('chỗ quay về sau Google: chỉ đường trong danh sách, không chuyển hướng ra trang lạ', () => {
    expect(safeReturnTo('shop/looks')).toBe('shop/looks')
    expect(safeReturnTo('#account')).toBe('account')
    expect(safeReturnTo('checkout/ord1')).toBe('checkout/ord1')
    for (const bad of [undefined, null, 3, '', '//evil.com', 'https://evil.com', '/\\evil.com', 'shop/../../evil', 'shop?x=1', 'account#x', '@evil.com', 'javascript:alert(1)', 'shop/looks\nSet-Cookie: x'])
      expect(safeReturnTo(bad), String(bad)).toBeNull()
  })
})
