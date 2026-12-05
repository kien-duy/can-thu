import { type Route, parseRoute, routeOf, routePath } from '../game/route'
import { type Panel, useGame } from '../game/store'

/**
 * Gắn ngăn bảng (store: panel + panelStack) với URL và lịch sử trình duyệt (đường dẫn: src/game/route.ts).
 *
 * - Mở game với `#shop/looks`, `#tray/bait`, `#quests`... thì mở thẳng bảng đó (cũng là chỗ đáp sau khi đăng nhập
 *   Google: server chuyển hướng về `/?google=...#<returnTo>`).
 * - Mỗi bảng mở chồng thêm một mục lịch sử (`history.state.ct` = số bảng đang mở), URL theo bảng trên cùng và thẻ đang
 *   chọn. Nút Back của trình duyệt (hay vuốt lùi trên điện thoại) đóng bảng trên cùng; Forward mở lại.
 * - Đóng bằng nút Đóng, Esc: lùi lịch sử tương ứng, để Back sau đó không phải bấm qua các mục đã đóng.
 * - `#checkout/<orderId>` để dành cho trang trả về của cổng thanh toán: hiện chỉ bỏ qua (xoá khỏi URL).
 * PWA mở ở start_url "/" (không có #), nên không mở sẵn bảng nào.
 */

type St = ReturnType<typeof useGame.getState>

const depthOf = (s: Pick<St, 'panel' | 'panelStack'>) => (s.panel ? s.panelStack.length + 1 : 0)
const pathOf = (s: Pick<St, 'panel' | 'shopTab' | 'trayTab'>) => routePath(routeOf(s.panel, { shop: s.shopTab, tray: s.trayTab }))
const urlOf = (s: St) => {
  const p = pathOf(s)
  return location.pathname + location.search + (p ? `#${p}` : '')
}
const histDepth = () => {
  const ct = (history.state as { ct?: unknown } | null)?.ct
  return typeof ct === 'number' ? ct : 0
}

/** Mở bảng theo đường (không phải đường tới bảng thì bỏ qua). */
function openRoute(r: Route | null) {
  if (!r || 'checkout' in r) return
  const g = useGame.getState()
  if (r.panel === 'shop') {
    if (r.tab) g.openShop(r.tab)
    else g.openPanel('shop')
  } else if (r.panel === 'tray') {
    g.openPanel('tray')
    if (r.tab) useGame.setState({ trayTab: r.tab })
  } else g.openPanel(r.panel as Panel)
}

let started = false

/** Gọi một lần sau khi game tải xong (App). Trả về hàm gỡ (cho test, HMR). */
export function startRouter(): () => void {
  if (started) return () => {}
  started = true
  /** đang làm theo nút Back/Forward: đổi store mà không ghi lịch sử */
  let applying = false
  /** đã tự lùi lịch sử vì đóng bảng bằng nút: lần popstate tới là của mình */
  let ownBack = false

  const sync = (s: St, p: St) => {
    if (applying) return
    if (s.panel === p.panel && s.panelStack === p.panelStack && pathOf(s) === pathOf(p)) return
    const d = depthOf(s)
    const pd = depthOf(p)
    if (d > pd) {
      for (let i = pd + 1; i <= d; i++) history.pushState({ ct: i }, '', urlOf(s))
    } else if (d < pd) {
      const back = Math.min(pd - d, histDepth())
      if (back > 0) {
        ownBack = true
        history.go(-back)
      } else history.replaceState({ ct: d }, '', urlOf(s))
    } else history.replaceState({ ct: d }, '', urlOf(s))
  }

  const onPop = () => {
    const s = useGame.getState()
    if (ownBack) {
      ownBack = false
      history.replaceState({ ct: depthOf(s) }, '', urlOf(s))
      return
    }
    applying = true
    try {
      const st = history.state as { ct?: unknown } | null
      if (st === null || typeof st.ct !== 'number') {
        // người chơi tự sửa phần # trên thanh địa chỉ: mở bảng theo đường mới
        openRoute(parseRoute(location.hash))
      } else if (st.ct < depthOf(s)) {
        // Back: đóng bảng trên cùng (lùi nhiều mục thì đóng nhiều bảng)
        for (let d = depthOf(s); d > st.ct && useGame.getState().panel !== null; d--) useGame.getState().closePanel()
      } else if (st.ct > depthOf(s)) {
        // Forward: mở lại bảng theo URL của mục đó
        openRoute(parseRoute(location.hash))
      }
    } finally {
      applying = false
    }
    const now = useGame.getState()
    history.replaceState({ ct: depthOf(now) }, '', urlOf(now))
  }

  const unsub = useGame.subscribe(sync)
  addEventListener('popstate', onPop)

  // mở game bằng đường dẫn: mục lịch sử đầu là trang không bảng (Back từ bảng thì về game, không rời trang)
  const first = parseRoute(location.hash)
  const s0 = useGame.getState()
  if (depthOf(s0) === 0) {
    history.replaceState({ ct: 0 }, '', location.pathname + location.search)
    openRoute(first)
  } else {
    history.replaceState({ ct: depthOf(s0) }, '', urlOf(s0))
  }

  return () => {
    unsub()
    removeEventListener('popstate', onPop)
    started = false
  }
}
