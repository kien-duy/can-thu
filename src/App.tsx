import { Component, lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { locationOf } from './content'
import { orbitAllowed } from './game/camera'
import { useCamView } from './game/cameraView'
import { useSeatWalk } from './game/seatWalk'
import { seatIdAt } from './game/player'
import { useGame } from './game/store'
import { newLooks, setTips, useTips } from './game/tips'
import { t as tr, useLang, useT } from './i18n'
import { waitStatus } from './sim/game'
import { AccountPanel } from './ui/AccountPanel'
import { AchievementsPanel } from './ui/AchievementsPanel'
import { CatchCard } from './ui/CatchCard'
import { CrossSection } from './ui/CrossSection'
import { useGameLoop, useKeyboard } from './ui/controls'
import { FightPad } from './ui/FightPad'
import { FloatView } from './ui/FloatView'
import { IconBook, IconCube, IconExit, IconInfo, IconMap, IconMore, IconNews, IconOffice, IconOrbit, IconPip, IconPodium, IconPrep, IconQuest, IconSeat, IconSection, IconShop, IconSliders, IconTrophy, IconUser, IconWide } from './ui/icons'
import { Handbook } from './ui/Handbook'
import { HowToPlay } from './ui/HowToPlay'
import { ActionBar, NotifyPrompt, StatusCard, Toasts, UpdateToast, useSoundTip } from './ui/Hud'
import { LakeMap } from './ui/LakeMap'
import { LeaderboardPanel } from './ui/Leaderboard'
import { NewsPaper, useNewsAutoOpen } from './ui/NewsPaper'
import { claimableCount, QuestsPanel } from './ui/QuestsPanel'
import { SceneLoader } from './ui/SceneLoader'
import { SettingsPanel } from './ui/SettingsPanel'
import { BrowseBar, ShiftPicker, ShiftSummary } from './ui/Shift'
import { Shop } from './ui/Shop'
import { Tray } from './ui/Tray'
import { Tutorial } from './ui/Tutorial'
import { GoogleConflict } from './ui/GoogleConflict'
import { PipView } from './ui/PipView'
import { pipSupported } from './game/pip'
import { startRouter } from './ui/router'

/**
 * Phần trang nằm sau hộp thoại (màn chọn chỗ, tờ "Hết ca", các bảng): đặt `inert` khi có hộp thoại mở, để Tab, chạm
 * và trình đọc màn hình không lọt ra phía sau, kể cả thẻ "Câu được!", lời hỏi bật thông báo và lớp "tới nơi ngay".
 * Không nằm trong danh sách: thẻ hướng dẫn (chỉ vào nút trong bảng), báo bản mới (`.update-toast`, phải bấm được lúc
 * nào cũng được) và dải thông báo `.toasts`: là vùng aria-live đọc kết quả việc làm trong bảng (mua đồ, lỗi lưu),
 * `inert` thì trình đọc màn hình thôi đọc; nút trong thông báo ("Mở cửa hàng", "Thử lại", ×) vẫn phải bấm được khi
 * đang mở bảng (dải nằm trước bảng trong trang: Shift+Tab từ tiêu đề bảng là tới).
 */
const BEHIND = [
  ':scope > .topbar',
  ':scope > .action',
  ':scope > .float-slot',
  ':scope > .scene',
  ':scope > .fight-pad',
  ':scope > .cam-back',
  ':scope > .walk-skip',
  ':scope > .notify-prompt',
  ':scope > .art-catch-live',
].join(', ')

/** Trình duyệt có cửa sổ nổi (Document Picture-in-Picture: Chrome, Edge máy tính); không có thì ẩn nút. */
const PIP = pipSupported()

/**
 * Màn rộng hơn bố cục điện thoại (≥ 641 px). Thanh trên ở bố cục điện thoại chỉ có năm ô; cửa sổ nổi chỉ có trên máy
 * tính nên cửa sổ trình duyệt hẹp như điện thoại thì không hiện nút (khỏi đẩy menu "Thêm" ra ngoài màn).
 */
const WIDE = '(min-width: 641px)'
function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(WIDE)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => matchMedia(WIDE).matches,
  )
}

/**
 * Menu "Thêm" (`<details>`): đóng khi bấm Esc, chạm ra ngoài hay focus rời menu, không chỉ khi chọn một mục. Đóng
 * bằng phím hay bằng chọn mục thì focus về nút mở menu: mục vừa chọn bị ẩn theo menu, focus mà ở đó thì rơi về
 * <body>, và bảng mở từ menu đóng lại sẽ trả focus về nút mở menu (ui/dialog.ts useDialogFocus).
 */
function useMoreMenu() {
  const ref = useRef<HTMLDetailsElement>(null)
  const close = (refocus: boolean) => {
    const el = ref.current
    if (!el?.open) return
    if (refocus) el.querySelector('summary')?.focus({ preventScroll: true })
    el.open = false
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const down = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false
    }
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || !el.open) return
      el.querySelector('summary')?.focus({ preventScroll: true })
      el.open = false
    }
    // chỉ khi focus sang hẳn một chỗ khác: bấm chỗ trống trong menu (Safari không focus nút khi bấm chuột) thì
    // relatedTarget là null, không đóng
    const out = (e: FocusEvent) => {
      const to = e.relatedTarget as Node | null
      if (el.open && to && !el.contains(to)) el.open = false
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    el.addEventListener('focusout', out)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
      el.removeEventListener('focusout', out)
    }
  }, [])
  return { ref, close }
}

const Scene3D = lazy(() => import('./ui/Scene3D').then((m) => ({ default: m.Scene3D })))

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <p className="scene-fallback muted">{tr('app.no3d')}</p> : this.props.children
  }
}

export function App() {
  const t = useT()
  const view = useGame((s) => s.view)
  const phase = useGame((s) => s.game.phase)
  const wait = useGame((s) => waitStatus(s.game, s.now))
  const tension = useGame((s) => s.game.fight?.tension ?? 0)
  const fishDir = useGame((s) => s.game.fight?.fishDir ?? 0)
  const repoKind = useGame((s) => s.repo.kind)
  const panel = useGame((s) => s.panel)
  const booted = useGame((s) => s.booted)
  const browsing = useGame((s) => s.browsing)
  const inShift = useGame((s) => !!s.session)
  const shiftOver = useGame((s) => s.shiftOver)
  const paidShift = useGame((s) => s.session?.kind === 'paid_shift')
  const wide = useGame((s) => s.prefs.wide)
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const scene = useGame((s) => s.prefs.scene)
  const claimable = useGame(claimableCount)
  const pipOpen = useGame((s) => s.pipOpen)
  const wideScreen = useWide()
  const camMode = useCamView((s) => s.mode)
  const anglerVisible = useCamView((s) => s.anglerVisible)
  const anglerStool = useCamView((s) => s.anglerStool)
  const seatWalk = useSeatWalk((s) => s.phase)
  const scene3d = view === '3d' && scene === '3d'
  // nhắc dò đáy đang hiện (lúc chờ quăng): chấm sáng trên nút Chuẩn bị chỉ chỗ cần bấm
  const soundTip = useSoundTip() && (phase === 'ready' || phase === 'result')
  const seat = useGame((s) => (s.session ? seatIdAt(s.player, locationOf(s.session.locationId)) : ''))
  // chấm "mới" trên nút Cửa hàng: có đồ trang trí mới (vd. thành tích tặng) từ lần xem tab Trang trí gần nhất; bấm
  // thì mở thẳng tab Trang trí. Máy chưa có mốc (lần đầu, bản lưu cũ): lấy đồ đang có làm mốc, không báo.
  const looksOwned = useGame((s) => s.player.cosmetics.owned)
  const looksSeen = useTips((s) => s.looksSeen)
  const looksNew = newLooks(looksOwned, looksSeen).length > 0
  useEffect(() => {
    if (booted && looksSeen === null) setTips({ looksSeen: [...looksOwned] })
  }, [booted, looksSeen, looksOwned])
  // đường dẫn tới bảng (#shop/looks...), nút Back đóng bảng trên cùng: bắt đầu khi đã tải xong tiến độ
  useEffect(() => (booted ? startRouter() : undefined), [booted])
  useGameLoop()
  useKeyboard()
  useNewsAutoOpen()
  useEffect(() => {
    void useGame.getState().boot()
  }, [])
  // <html lang> do setLang đặt; mô tả trang theo ngôn ngữ đang dùng (tên game giữ nguyên)
  const lang = useLang()
  useEffect(() => {
    document.querySelector('meta[name="description"]')?.setAttribute('content', `${tr('brand')}: ${tr('brand.tagline')}`)
  }, [lang])
  // camera xoay quanh người câu: bắt đầu quăng thì lượn về góc câu; vào trận kéo, rời cảnh 3D, kết thúc ca thì về ngay
  // (rê để dòng cần và phím A/D phải chạy y như cũ); đổi góc rộng/góc ngồi thì lượn về góc mới
  useEffect(
    () =>
      useGame.subscribe((s, p) => {
        const cam = useCamView.getState()
        if (cam.mode === 'default') return
        if (s.view !== p.view || s.prefs.scene !== p.prefs.scene || s.session !== p.session || s.game.phase === 'fighting' || s.game.phase === 'landable') cam.snapBack()
        else if ((s.game.phase !== p.game.phase && !orbitAllowed(s.game.phase)) || s.prefs.wide !== p.prefs.wide) cam.goBack()
      }),
    [],
  )
  const open = useGame.getState().openPanel
  const appRef = useRef<HTMLDivElement>(null)
  const { ref: moreRef, close: closeMore } = useMoreMenu()
  const topbarRef = useRef<HTMLElement>(null)
  // mép dưới thanh trên (thẻ trạng thái + menu) và mép trên thanh hành động → biến CSS: trên điện thoại thông báo
  // nằm ngay trên thanh hành động, không che thẻ trạng thái, người câu và phao (xem app.css)
  useLayoutEffect(() => {
    const bar = topbarRef.current
    const root = appRef.current
    if (!bar || !root || typeof ResizeObserver === 'undefined') return
    const action = root.querySelector('.action')
    const sync = () => {
      root.style.setProperty('--hud-bottom', `${Math.round(bar.getBoundingClientRect().bottom)}px`)
      if (action) root.style.setProperty('--action-top', `${Math.round(action.getBoundingClientRect().top)}px`)
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(bar)
    if (action) ro.observe(action)
    addEventListener('resize', sync)
    return () => {
      ro.disconnect()
      removeEventListener('resize', sync)
    }
  }, [])

  const blocked = booted && ((!inShift && !browsing) || shiftOver || panel !== null)
  // hộp hỏi giữ bản nào sau khi đăng nhập Google (ui/GoogleConflict.tsx): nằm trên mọi thứ, kể cả màn chọn hồ và bảng
  const conflict = useGame((s) => s.googleConflict !== null)
  // layout effect: chạy trước khi hộp thoại vừa đóng trả focus về nút đã mở nó (useDialogFocus), lúc đó nút phải hết inert
  useLayoutEffect(() => {
    const root = appRef.current
    if (!root) return
    // hộp hỏi Google mở: mọi thứ khác (màn chọn hồ, bảng) cũng inert; nhớ những gì mình đặt để đóng hộp thì trả lại
    const held: HTMLElement[] = []
    const apply = () => {
      for (const el of root.querySelectorAll<HTMLElement>(BEHIND)) el.inert = blocked || conflict
      if (!conflict) return
      for (const el of root.querySelectorAll<HTMLElement>(':scope > :not(.google-conflict):not(.toasts):not(.update-toast)')) {
        if (el.inert) continue
        el.inert = true
        held.push(el)
      }
    }
    apply()
    if (!blocked && !conflict) return
    // cảnh 3D tải lười: hiện ra sau khi hộp thoại đã mở thì cũng phải inert
    const mo = new MutationObserver(apply)
    mo.observe(root, { childList: true })
    return () => {
      mo.disconnect()
      for (const el of held) if (!el.matches(BEHIND)) el.inert = false
    }
  }, [blocked, conflict])

  return (
    <div
      ref={appRef}
      className={`app app--${view}`}
      data-testid="app"
      data-phase={phase}
      data-wait={wait ?? ''}
      data-tension={tension.toFixed(2)}
      data-fish-dir={fishDir}
      data-fight-style={fightStyle}
      data-scene={view === 'office' ? 'office' : scene}
      data-repo={repoKind}
      data-seat={seat}
      data-shift={!booted ? 'loading' : shiftOver ? 'over' : inShift ? 'on' : 'none'}
      data-camera={scene3d ? camMode : 'default'}
      data-angler={scene3d && anglerVisible ? 'visible' : 'hidden'}
      data-angler-stool={scene3d && anglerVisible && anglerStool ? 'visible' : 'hidden'}
      data-seat-walk={scene3d ? seatWalk : 'idle'}
    >
      {/* Mặt cắt 2D: chỉ SVG, không tải và không gắn Scene3D (đỡ cho máy văn phòng yếu) */}
      {view === '3d' && scene === '2d' && <CrossSection />}
      {view === '3d' && scene === '3d' && (
        <SceneBoundary>
          <Suspense fallback={<div className="scene" />}>
            <Scene3D />
          </Suspense>
        </SceneBoundary>
      )}
      {/* màn chờ tới khi cảnh 3D vẽ khung đầu (tải code 3D, dựng shader mất vài giây trên điện thoại) */}
      {scene3d && <SceneLoader />}
      {/* mặt kéo cá nằm trên cảnh 3D nhưng dưới thanh trên, khung phao và thanh hành động (cùng z-index thì phần tử sau vẽ đè) */}
      <FightPad />
      <header className="topbar" ref={topbarRef}>
        <StatusCard />
        <nav className="topbar__actions" aria-label={t('app.menu')}>
          {/* bốn nút chính luôn có chữ ngắn (icon một mình khó đoán, tooltip không chạy trên màn cảm ứng) */}
          <button type="button" className="ghost ico-btn" onClick={() => open('tray')} data-testid="open-tray" title={t('app.prep')} data-attention={soundTip ? 'on' : undefined}>
            <IconPrep />
            <span className="ico-btn__label">{t('app.prep')}</span>
          </button>
          <button type="button" className="ghost ico-btn" onClick={() => open('handbook')} data-testid="open-handbook" title={t('app.handbook')}>
            <IconBook />
            {/* tiếng Anh "Handbook" không vừa ô điện thoại: màn hẹp dùng chữ ngắn (tiếng Việt hai chữ như nhau) */}
            <span className="ico-btn__label ico-btn__label--long">{t('app.handbook')}</span>
            <span className="ico-btn__label ico-btn__label--short">{t('app.handbookShort')}</span>
          </button>
          <button type="button" className="ghost ico-btn" onClick={() => open('quests')} data-testid="open-quests" title={t('app.quests')}>
            <IconQuest />
            <span className="ico-btn__label">{t('app.quests')}</span>
            {claimable > 0 && (
              <span className="badge" aria-label={t('app.claimable', { n: claimable })}>
                {claimable}
              </span>
            )}
          </button>
          <button type="button" className="ghost ico-btn" onClick={() => (looksNew ? useGame.getState().openShop('looks') : open('shop'))} data-testid="open-shop" title={t('app.shop')}>
            <IconShop />
            <span className="ico-btn__label">{t('app.shop')}</span>
            {looksNew && (
              <span className="badge badge--dot" data-testid="shop-new">
                <span className="sr-only">{t('app.shopNew')}</span>
              </span>
            )}
          </button>
          {/* cửa sổ nổi: đang mở thì bấm lần nữa để đóng */}
          {PIP && (wideScreen || pipOpen) && (
            <button
              type="button"
              className="ghost ico-btn ico-btn--icon"
              onClick={() => void useGame.getState().togglePip()}
              data-testid="open-pip"
              title={t('pip.open')}
              aria-pressed={pipOpen}
            >
              <IconPip />
              <span className="sr-only">{t('pip.open')}</span>
            </button>
          )}
          <details className="more" ref={moreRef}>
            <summary className="ghost ico-btn" data-testid="more" title={t('app.more')}>
              <IconMore />
              <span className="ico-btn__label">{t('app.more')}</span>
            </summary>
            {/* ba nhóm: cảnh và góc nhìn; tiến độ; cài đặt và tài khoản. Kết thúc ca để riêng cuối cùng */}
            <div className="more__menu card ico-menu" onClick={() => closeMore(true)}>
              {inShift && (
                <button type="button" className="ghost" data-testid="open-map" onClick={() => open('map')}>
                  <IconMap />
                  <span>{t('app.map')}</span>
                </button>
              )}
              <button type="button" className="ghost" onClick={() => useGame.getState().setView(view === '3d' ? 'office' : '3d')}>
                {view === '3d' ? <IconOffice /> : scene === '2d' ? <IconSection /> : <IconCube />}
                <span>{view === '3d' ? t('app.office') : scene === '2d' ? t('app.view2d') : t('app.view3d')}</span>
              </button>
              {scene3d && (
                <button type="button" className="ghost" onClick={() => useGame.getState().setPrefs({ wide: !wide })}>
                  {wide ? <IconSeat /> : <IconWide />}
                  <span>{wide ? t('app.seatCam') : t('app.wideCam')}</span>
                </button>
              )}
              {scene3d && (
                <button
                  type="button"
                  className="ghost"
                  data-testid="view-angler"
                  title={t('app.viewAnglerTitle')}
                  disabled={!orbitAllowed(phase)}
                  onClick={() => useCamView.getState().viewAngler()}
                >
                  <IconOrbit />
                  <span>{t('app.viewAngler')}</span>
                </button>
              )}
              <hr className="ico-sep" />
              <button type="button" className="ghost" data-testid="open-news" onClick={() => open('news')}>
                <IconNews />
                <span>{t('news.open')}</span>
              </button>
              <button type="button" className="ghost" data-testid="open-achievements" onClick={() => open('achievements')}>
                <IconTrophy />
                <span>{t('app.achievements')}</span>
              </button>
              <button type="button" className="ghost" data-testid="open-leaderboard" onClick={() => open('leaderboard')}>
                <IconPodium />
                <span>{t('app.leaderboard')}</span>
              </button>
              <hr className="ico-sep" />
              <button type="button" className="ghost" data-testid="open-help" onClick={() => open('help')}>
                <IconInfo />
                <span>{t('help.open')}</span>
              </button>
              <button type="button" className="ghost" data-testid="open-settings" onClick={() => open('settings')}>
                <IconSliders />
                <span>{t('app.settings')}</span>
              </button>
              <button type="button" className="ghost" data-testid="open-account" onClick={() => open('account')}>
                <IconUser />
                <span>{t('app.account')}</span>
              </button>
              {inShift && <hr className="ico-sep" />}
              {inShift && (
                <button type="button" className="ghost" data-testid="end-shift" onClick={() => useGame.getState().endShiftEarly()}>
                  <IconExit />
                  <span>{paidShift ? t('app.endEarly') : t('app.goHome')}</span>
                </button>
              )}
            </div>
          </details>
        </nav>
      </header>
      <div className={`float-slot float-slot--${view}`} data-testid="float-slot">
        <FloatView size={view === 'office' ? 'full' : 'inset'} />
      </div>
      {scene3d && camMode === 'orbit' && (
        <button type="button" className="ghost cam-back" data-testid="cam-back" onClick={() => useCamView.getState().goBack()}>
          {t('app.backToSeat')}
        </button>
      )}
      {/* đang xem đồ (chưa vào ca): thay thanh nút câu bằng một nút mở lại màn chọn hồ */}
      {booted && !inShift && browsing ? <BrowseBar /> : <ActionBar />}
      {/* đang ôm đồ đi đổi chỗ: phủ cả màn (chặn quăng câu), chạm hay bấm đâu cũng tới nơi ngay */}
      {scene3d && seatWalk === 'walking' && (
        <button type="button" className="walk-skip" data-testid="seat-walk-skip" onPointerDown={() => useSeatWalk.getState().skip()} onClick={() => useSeatWalk.getState().skip()}>
          <span className="walk-skip__hint">{t('walk.skip')}</span>
        </button>
      )}
      <NotifyPrompt />
      <Toasts />
      <CatchCard />
      <UpdateToast />
      {booted && !inShift && !browsing && <ShiftPicker />}
      {shiftOver && <ShiftSummary />}
      {panel === 'handbook' && <Handbook />}
      {panel === 'tray' && <Tray />}
      {panel === 'shop' && <Shop />}
      {panel === 'account' && <AccountPanel />}
      {panel === 'quests' && <QuestsPanel />}
      {panel === 'achievements' && <AchievementsPanel />}
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'map' && inShift && <LakeMap />}
      {panel === 'leaderboard' && <LeaderboardPanel />}
      {panel === 'help' && <HowToPlay />}
      {panel === 'news' && <NewsPaper />}
      <GoogleConflict />
      <Tutorial />
      <PipView />
    </div>
  )
}
