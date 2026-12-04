import { expect, type Page, test } from '@playwright/test'
import { app, enterShift } from './helpers'
import { expectTidy } from './layout'

/**
 * Cửa sổ nổi (src/game/pip.ts, src/ui/PipView.tsx). Chromium headless không có Document Picture-in-Picture, nên giả
 * `window.documentPictureInPicture` bằng một cửa sổ bật lên (window.open): cùng nguồn, React vẽ portal vào đó như vào
 * cửa sổ PiP thật. Không kiểm được: Chrome tự mở cửa sổ nổi khi đổi tab (mediaSession "enterpictureinpicture").
 *
 * Chụp ảnh để duyệt bằng mắt: PIP_SHOTS=replica/screens/pip npx playwright test tests/e2e/pip.spec.ts --project=chromium
 */
const SHOTS = process.env.PIP_SHOTS

/** Kích thước cửa sổ nổi lúc mở (game/pip.ts PIP_SIZE). */
const PIP = { width: 320, height: 260 }

async function fakePip(page: Page) {
  await page.addInitScript(() => {
    if (window.opener) return // chính cửa sổ bật lên: không giả lồng
    const api = {
      window: null as Window | null,
      requestWindow(opts?: { width?: number; height?: number }) {
        const w = window.open('', 'pip', `popup,width=${opts?.width ?? 320},height=${opts?.height ?? 240}`)
        if (!w) return Promise.reject(new Error('popup blocked'))
        api.window = w
        w.addEventListener('pagehide', () => {
          if (api.window === w) api.window = null
        })
        return Promise.resolve(w)
      },
    }
    ;(window as unknown as { documentPictureInPicture: typeof api }).documentPictureInPicture = api
  })
}

type St = {
  pipOpen: boolean
  now: number
  game: { phase: string; bite?: { empty?: boolean; nibbleStart: number; strikeOpen: number; strikeClose: number; rounds?: { strikeOpen: number; strikeClose: number }[] } }
}
const store = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): St } }).__canThu.getState())

async function openPip(page: Page) {
  const popupP = page.context().waitForEvent('page')
  await page.getByTestId('open-pip').click()
  const popup = await popupP
  await popup.setViewportSize(PIP) // cửa sổ bật lên của Playwright lấy cỡ của context: đặt đúng cỡ cửa sổ nổi
  await expect(popup.getByTestId('pip')).toBeVisible()
  return popup
}

/**
 * Đợi đúng cửa sổ giật (đọc mốc qua móc test, như strikeOnWindow) rồi bấm nút chính TRONG cửa sổ nổi bằng sự kiện
 * con trỏ. Lỡ đợt này thì đợi đợt sau.
 */
async function strikeInPip(page: Page) {
  const r = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        type Win = { strikeOpen: number; strikeClose: number }
        type Bite = Win & { empty?: boolean; rounds?: Win[]; beat?: { periodMs: number; pauseMs: number } }
        const s = (globalThis as unknown as { __canThu: { getState(): { game: { phase: string; bite?: Bite } } } }).__canThu
        const pipWin = (window as unknown as { documentPictureInPicture: { window: Window | null } }).documentPictureInPicture.window
        const started = Date.now()
        const timer = setInterval(() => {
          const { game } = s.getState()
          const b = game.bite
          const now = Date.now()
          const onBeat = (w: Win) => !b?.beat || (now - w.strikeOpen) % b.beat.periodMs <= b.beat.pauseMs - 60
          const inWindow = (b?.rounds ?? (b ? [b] : [])).some((w) => now >= w.strikeOpen + 60 && now <= w.strikeClose - 60 && onBeat(w))
          if (b && !b.empty && (game.phase === 'waiting' || game.phase === 'sinking') && inWindow) {
            const btn = pipWin!.document.querySelector<HTMLElement>('[data-testid=primary]')!
            const rect = btn.getBoundingClientRect()
            const init = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, bubbles: true }
            btn.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
            btn.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }))
            clearInterval(timer)
            resolve('ok')
          } else if (game.phase === 'result' || b?.empty || now - started > 30_000) {
            clearInterval(timer)
            resolve(`không giật được (pha ${game.phase})`)
          }
        }, 20)
      }),
  )
  if (r !== 'ok') throw new Error(r)
}

/** Quăng bằng phím Space trong cửa sổ nổi (giữ ~0,9 s). */
async function castInPip(page: Page, popup: Page) {
  await popup.getByTestId('pip-status').click() // focus vào cửa sổ nổi (chỗ không phải nút)
  await popup.keyboard.down('Space')
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'charging')
  await popup.waitForTimeout(900)
  await popup.keyboard.up('Space')
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
}

test.describe('Chromium (giả Document Picture-in-Picture)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'cửa sổ bật lên thay PiP chỉ kiểm trên Chromium')

  test('mở cửa sổ nổi, quăng bằng Space, cá cắn thì bấm Giật trong cửa sổ nổi; bấm nút lần nữa thì đóng', async ({ page }) => {
    await fakePip(page)
    await enterShift(page)
    const btn = page.getByTestId('open-pip')
    await expect(btn).toBeVisible()
    await expect(btn).toHaveAttribute('title', 'Cửa sổ nổi')
    await expect(btn).toHaveAttribute('aria-pressed', 'false')
    // hàng nút trên vẫn gọn khi có thêm nút (như layout.spec.ts)
    await expectTidy(page, { apart: ['.topbar'] })

    const popup = await openPip(page)
    await expect(btn).toHaveAttribute('aria-pressed', 'true')
    expect((await store(page)).pipOpen).toBe(true)
    const pip = popup.getByTestId('pip')
    await expect(pip).toHaveAttribute('data-status', 'ready')
    await expect(popup.getByTestId('pip-status')).toHaveText('Sẵn sàng quăng')
    await expect(popup.getByTestId('primary')).toHaveText('Giữ để quăng')
    // CSS của trang đã sang cửa sổ nổi: nút chính có màu nền của nút chính
    expect(await popup.getByTestId('primary').evaluate((el) => getComputedStyle(el).borderRadius)).toBe('999px')
    await expectTidy(popup, { lines: { '[data-testid=pip-status]': 2, '[data-testid=primary]': 1 }, apart: ['.pip', '.pip__top', '.pip__body', '.pip__actions'] })

    await castInPip(page, popup)
    await expect(pip).toHaveAttribute('data-status', /sinking|quiet|nibbling|strike/)
    await strikeInPip(page)
    await expect(app(page)).toHaveAttribute('data-phase', /fighting|landable/)
    await expect(pip).toHaveAttribute('data-status', /fighting|landable/)
    await expect(popup.getByTestId('pip-fight')).toBeVisible()
    await expectTidy(popup, { lines: { '[data-testid=primary]': 1 }, apart: ['.pip__actions', '.pip__meters'] })

    // bấm nút trên thanh trên lần nữa: đóng
    const closed = popup.waitForEvent('close')
    await btn.click()
    await closed
    await expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect((await store(page)).pipOpen).toBe(false)
  })

  test('thanh lực trong cửa sổ nổi như HUD: hiện sẵn lúc chờ quăng, có đoạn đỏ và vạch ổ, giữ nút thì đầy dần', async ({ page }) => {
    await fakePip(page)
    await enterShift(page)
    // xả một nắm ổ đáy để có vạch ổ trên thanh lực
    await page.getByTestId('chum-bottom').click()
    const popup = await openPip(page)
    const primary = popup.getByTestId('primary')
    const gauge = popup.getByTestId('power-gauge')
    await expect(gauge).toBeVisible()
    await expect(gauge.locator('.action__gauge-bad')).toBeVisible()
    await expect(popup.getByTestId('chum-mark')).toBeVisible()
    await expect(gauge).not.toHaveClass(/is-ok/)
    // gọn trong khung 320 × 260: thanh nằm trong nút, chữ nút vẫn một dòng
    const inside = await primary.evaluate((btn) => {
      const b = btn.getBoundingClientRect()
      const g = btn.querySelector('[data-testid=power-gauge]')!.getBoundingClientRect()
      const l = btn.querySelector('.action__label')!.getBoundingClientRect()
      return g.left >= b.left && g.right <= b.right && g.bottom <= b.bottom && g.top >= l.bottom - 1 && b.bottom <= window.innerHeight
    })
    expect(inside).toBe(true)
    await expectTidy(popup, { lines: { '[data-testid=pip-status]': 2, '[data-testid=primary]': 1 }, apart: ['.pip', '.pip__top', '.pip__body', '.pip__actions'] })

    // giữ nút quăng trong cửa sổ nổi: lực tăng dần, qua đoạn đỏ thì thanh đổi màu
    await primary.hover()
    await popup.mouse.down()
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'charging')
    await expect.poll(async () => Number(await primary.getAttribute('data-power'))).toBeGreaterThan(0.3)
    await expect(gauge).toHaveClass(/is-ok/)
    await expect(popup.getByTestId('chum-mark')).toBeVisible()
    await popup.mouse.up()
    await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
    await expect(gauge).toHaveCount(0)
  })

  test('đóng bằng nút × của cửa sổ nổi: pipOpen về false; mở lại được', async ({ page }) => {
    await fakePip(page)
    await enterShift(page)
    let popup = await openPip(page)
    await popup.close({ runBeforeUnload: true })
    await expect.poll(async () => (await store(page)).pipOpen).toBe(false)
    await expect(page.getByTestId('open-pip')).toHaveAttribute('aria-pressed', 'false')
    popup = await openPip(page)
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'ready')
    expect((await store(page)).pipOpen).toBe(true)
  })

  test('máy tính bảng ngang 768 px có cửa sổ nổi: hàng nút trên vẫn một hàng, không đè thẻ trạng thái', async ({ page }) => {
    await fakePip(page)
    await page.setViewportSize({ width: 768, height: 1024 })
    await enterShift(page)
    await expect(page.getByTestId('open-pip')).toBeVisible()
    const tops = await page.evaluate(() => Array.from(document.querySelectorAll('.topbar__actions > *')).map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(new Set(tops).size, `hàng nút: ${tops.join(', ')}`).toBe(1)
    await expectTidy(page, { apart: ['.topbar'] })
  })

  test('kẻ trộm tới: nút đuổi có trong cửa sổ nổi, bấm là đuổi', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('can-thu:e2e-no-thieves'))
    await fakePip(page)
    await enterShift(page)
    const popup = await openPip(page)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { thiefWaves: number }; setState(p: object): void } }).__canThu
      // thùng phải có cá thì kẻ trộm mới tới
      const fish = { id: 'pip-fish', sessionId: 'x', speciesId: 'diec', locationId: 'x', weightG: 240, caughtAt: Date.now(), localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' }
      s.setState({ keepnet: [fish], thiefWave: { at: Date.now(), size: 1, n: s.getState().thiefWaves + 10 }, thiefActive: undefined, thiefSize: 1 })
    })
    const chase = popup.getByTestId('chase-thief')
    await expect(chase).toBeVisible()
    await expectTidy(popup, { lines: { '.thief-chase__label': 1 }, apart: ['.pip__side', '.pip__body'] })
    await chase.click()
    await expect(chase).toBeHidden()
    await expect(page.getByTestId('chase-thief')).toBeHidden()
  })

  test('Cài đặt có "Tự mở cửa sổ nổi" (mặc định bật); gợi ý cửa sổ nổi chỉ một lần trên máy này', async ({ page }) => {
    await fakePip(page)
    await enterShift(page)
    await expect(page.locator('.toast').filter({ hasText: 'Cửa sổ nổi' })).toBeVisible()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:tips') ?? '{}').pipTipped)).toBe(true)
    await page.getByTestId('more').click()
    await page.getByTestId('open-settings').click()
    const auto = page.getByTestId('set-pip-auto')
    await expect(auto).toBeVisible()
    await expect(auto.locator('[data-value=true]')).toHaveAttribute('aria-pressed', 'true')
    await auto.locator('[data-value=false]').click()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:prefs') ?? '{}').pipAuto)).toBe(false)
  })

  test('ảnh cửa sổ nổi: chờ, vờn, GIẬT!, kéo; sáng và tối', async ({ page }) => {
    test.skip(!SHOTS, 'chỉ chụp khi đặt PIP_SHOTS')
    test.setTimeout(120_000)
    await fakePip(page)
    await enterShift(page)
    const popup = await openPip(page)
    const both = async (name: string) => {
      for (const scheme of ['light', 'dark'] as const) {
        await popup.emulateMedia({ colorScheme: scheme })
        await popup.screenshot({ path: `${SHOTS}/${name}-${scheme}.png` })
      }
      await popup.emulateMedia({ colorScheme: 'light' })
    }
    await both('1-ready')
    // kẻ trộm tới lúc đang chờ quăng
    await page.evaluate(() => {
      localStorage.removeItem('can-thu:e2e-no-thieves')
      const s = (globalThis as unknown as { __canThu: { getState(): { thiefWaves: number }; setState(p: object): void } }).__canThu
      const fish = { id: 'pip-fish', sessionId: 'x', speciesId: 'diec', locationId: 'x', weightG: 240, caughtAt: Date.now(), localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' }
      s.setState({ keepnet: [fish], thiefWave: { at: Date.now(), size: 2, n: s.getState().thiefWaves + 10 }, thiefActive: undefined, thiefSize: 2 })
    })
    await expect(popup.getByTestId('chase-thief')).toBeVisible()
    await both('6-thief')
    await popup.getByTestId('chase-thief').click()
    await popup.getByTestId('chase-thief').click()
    await expect(popup.getByTestId('chase-thief')).toBeHidden()
    await castInPip(page, popup)
    await expect.poll(async () => (await store(page)).game.phase, { timeout: 15_000 }).toBe('waiting')
    // dừng vòng lặp (tick không làm gì) rồi đặt đồng hồ vào từng pha của lượt cắn
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { tick: unknown }; setState(p: object): void } }).__canThu
      ;(globalThis as unknown as { __tick: unknown }).__tick = s.getState().tick
      s.setState({ tick: () => undefined })
    })
    const setNow = (pick: 'quiet' | 'nibble' | 'strike') =>
      page.evaluate((pick) => {
        const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: object): void } }).__canThu
        const b = s.getState().game.bite!
        const r = b.rounds?.[0] ?? b
        s.setState({ now: pick === 'quiet' ? b.nibbleStart - 400 : pick === 'nibble' ? b.nibbleStart + 60 : r.strikeOpen + 1 })
      }, pick)
    await setNow('quiet')
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'quiet')
    await both('2-quiet')
    await setNow('nibble')
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'nibbling')
    await both('3-nibbling')
    await setNow('strike')
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', 'strike')
    await both('4-strike')
    await page.evaluate(() => {
      const g = globalThis as unknown as { __tick: unknown; __canThu: { setState(p: object): void } }
      g.__canThu.setState({ tick: g.__tick })
    })
    await strikeInPip(page)
    await expect(popup.getByTestId('pip')).toHaveAttribute('data-status', /fighting|landable/)
    // giữ ghì một lúc cho dây căng lên
    await popup.getByTestId('pip-status').click()
    await popup.keyboard.down('Space')
    await popup.waitForTimeout(700)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { tick: unknown }; setState(p: object): void } }).__canThu
      s.setState({ tick: () => undefined })
    })
    await both('5-fighting')
  })
})

test('nút cửa sổ nổi theo đúng việc trình duyệt có Document Picture-in-Picture hay không (WebKit không có; Firefox bản Playwright trên CI có)', async ({ page, browserName }) => {
  await enterShift(page)
  const supported = await page.evaluate(() => 'documentPictureInPicture' in window)
  // Safari (WebKit) chưa có API; Firefox bản Playwright trên CI đã có (run 47259342501) nên chỉ chắc chắn với WebKit
  if (browserName === 'webkit') expect(supported).toBe(false)
  await expect(page.getByTestId('open-tray')).toBeVisible()
  await expect(page.getByTestId('open-pip')).toHaveCount(supported ? 1 : 0)
  await page.getByTestId('more').click()
  await page.getByTestId('open-settings').click()
  await expect(page.getByTestId('set-sound')).toBeVisible()
  await expect(page.getByTestId('set-pip-auto')).toHaveCount(supported ? 1 : 0)
})
