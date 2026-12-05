import { type Browser, type BrowserContext, devices, expect, type Locator, type Page, test } from '@playwright/test'
import { app, fightByTouch, strikeOnWindow } from './helpers'

/**
 * Bản điện thoại: Pixel 7 trên Chromium, iPhone 13 trên WebKit (giả lập cỡ màn, màn cảm ứng, user agent; không phải máy thật).
 * Firefox không giả lập được isMobile nên bỏ qua.
 */
test.skip(({ browserName }) => browserName === 'firefox', 'Firefox không hỗ trợ isMobile')

async function phone(browser: Browser, browserName: string): Promise<BrowserContext> {
  const { defaultBrowserType: _ignored, ...device } = devices[browserName === 'webkit' ? 'iPhone 13' : 'Pixel 7']
  void _ignored
  return browser.newContext({ ...device, baseURL: test.info().project.use.baseURL, locale: 'vi-VN' })
}

/** Ngón tay chạm giữ một nút `ms` mili giây rồi nhấc (sự kiện con trỏ kiểu touch, như trên điện thoại). */
async function press(target: Locator, ms: number) {
  await target.evaluate(async (btn, ms) => {
    const r = btn.getBoundingClientRect()
    const init = { pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }
    btn.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
    await new Promise((ok) => setTimeout(ok, ms))
    btn.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }))
  }, ms)
}

type Box = { sel: string; x: number; y: number; r: number; b: number; w: number; h: number } | null

/**
 * Không cuộn ngang; các nút trong màn hình và to ít nhất 44×44; các khối chính không đè lên nhau.
 * Đo một lần (page.evaluate không tự đợi), nên trước hết đợi mọi nút cần đo hiện ra: màn chọn vé chỉ vẽ sau khi game
 * nạp xong bản lưu (data-shift hết "loading"). Máy CI ít nhân chạy hai worker cùng lúc nên React vẽ chậm hơn sự kiện
 * load của trang; trước đây test đo ngay sau goto và không thấy nút vé (máy nhiều nhân thì vẽ kịp nên vẫn qua).
 */
async function expectFits(page: Page, controls: string[], blocks: string[] = []) {
  for (const sel of controls) await expect(page.locator(sel).first(), `không thấy ${sel}`).toBeVisible()
  const m = await page.evaluate(
    ([controls, blocks]) => {
      const box = (sel: string) => {
        const el = document.querySelector(sel)
        if (!el) return null
        const b = el.getBoundingClientRect()
        return { sel, x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }
      }
      return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, controls: controls.map(box), blocks: blocks.map(box) }
    },
    [controls, blocks] as const,
  )
  const where = `${m.iw}×${m.ih}`
  expect(m.sw, `cuộn ngang ở ${where}`).toBeLessThanOrEqual(m.iw)
  expect(m.sh, `trang dài hơn màn hình ở ${where}`).toBeLessThanOrEqual(m.ih)
  for (const [i, c] of m.controls.entries()) {
    expect(c, `không thấy ${controls[i]}`).not.toBeNull()
    const b = c as NonNullable<Box>
    expect(b.x, `${b.sel} lòi ra trái ở ${where}`).toBeGreaterThanOrEqual(0)
    expect(b.y, `${b.sel} lòi lên trên ở ${where}`).toBeGreaterThanOrEqual(0)
    expect(b.r, `${b.sel} lòi ra phải ở ${where}`).toBeLessThanOrEqual(m.iw + 0.5)
    expect(b.b, `${b.sel} lòi xuống dưới ở ${where}`).toBeLessThanOrEqual(m.ih + 0.5)
    expect(Math.min(b.w, b.h), `${b.sel} nhỏ hơn 44 px ở ${where}`).toBeGreaterThanOrEqual(43.5)
  }
  const present = m.blocks.filter((b): b is NonNullable<Box> => b !== null)
  for (let i = 0; i < present.length; i++)
    for (let j = i + 1; j < present.length; j++) {
      const a = present[i]!
      const c = present[j]!
      const overlap = Math.min(a.r, c.r) - Math.max(a.x, c.x) > 1 && Math.min(a.b, c.b) - Math.max(a.y, c.y) > 1
      expect(overlap, `${a.sel} đè lên ${c.sel} ở ${where}`).toBe(false)
    }
}

const MENU = ['[data-testid=open-tray]', '[data-testid=open-handbook]', '[data-testid=open-quests]', '[data-testid=open-shop]', '.more summary']
const BLOCKS = ['.status', '.topbar__actions', '.float-frame', '[data-testid=hint]', '[data-testid=fight]', '[data-testid=primary]']
const SIZES = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 844, height: 390 }, // xoay ngang
]

test('điện thoại: mọi cỡ màn đều vừa, nút đủ to, mặc định kéo cá kiểu rê ngón tay', async ({ browser, browserName }) => {
  test.setTimeout(90_000)
  const ctx = await phone(browser, browserName)
  const page = await ctx.newPage()
  // màn thấp (iPhone 13 có thanh Safari); màn chọn vé lần đầu có thẻ hướng dẫn đo ở test sau
  await page.setViewportSize({ width: 390, height: 664 })
  await page.goto('/?fast=1&seed=3&store=local')
  // nút dạng chữ ("Cách chơi", "Chỉ xem đồ") cũng đủ 44 px
  await expectFits(page, ['[data-testid=ticket-1]', '[data-testid=picker-help]', '[data-testid=picker-browse]'])
  await page.getByTestId('ticket-1').tap()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  // chưa lưu cài đặt nào, màn cảm ứng: kéo cá bằng ngón tay
  await expect(app(page)).toHaveAttribute('data-fight-style', 'drag')
  // máy cảm ứng: không hiện dòng phím tắt (lời gợi ý trong trận kéo đã nói cách rê ngón tay)
  await expect(page.getByTestId('controls-hint')).toHaveCount(0)

  for (const size of SIZES) {
    await page.setViewportSize(size)
    await expect(page.getByTestId('primary')).toBeInViewport({ ratio: 1 })
    await expectFits(page, ['[data-testid=primary]', ...MENU], BLOCKS)
  }

  // bảng trượt (cửa hàng, cài đặt) chiếm cả màn hình, nút đóng đủ to, không cuộn ngang
  await page.setViewportSize({ width: 360, height: 640 })
  await page.getByTestId('open-shop').tap()
  const close = page.getByRole('button', { name: 'Đóng cửa hàng' })
  await expect(close).toBeVisible()
  await expectFits(page, ['.sheet__head .ghost', '.sheet .tabs button'])
  await close.tap()
  await page.locator('.more summary').tap()
  await page.getByRole('button', { name: 'Cài đặt' }).tap()
  await expect(page.getByTestId('device-note')).toContainText('rê ngón tay')
  await expectFits(page, ['.sheet__head .ghost', '.sheet .seg__opt', '.sheet .info__btn'])
  await ctx.close()
})

test('điện thoại: người mới mở game trên màn thấp thấy nút vé ngay, không phải cuộn', async ({ browser, browserName }) => {
  test.setTimeout(90_000)
  // 360×640 (Android nhỏ), 390×664 (iPhone 13 có thanh Safari). Chromium cũng đo hai cỡ này để bắt lỗi trước CI WebKit
  for (const size of [
    { width: 360, height: 640 },
    { width: 390, height: 664 },
  ]) {
    const ctx = await phone(browser, browserName)
    // người mới hẳn: chưa có bản lưu hướng dẫn, thẻ hướng dẫn bước 1 tự mở (playwright.config tắt sẵn hướng dẫn)
    // mặt cắt 2D cho nhẹ máy test
    await ctx.addInitScript(() => {
      localStorage.removeItem('can-thu:tutorial')
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
    })
    const page = await ctx.newPage()
    await page.setViewportSize(size)
    await page.goto('/?fast=1&seed=3&store=local')
    await expect(page.getByTestId('coach')).toHaveAttribute('data-step', 'ticket')
    const where = `${size.width}×${size.height}`
    // nút vé vừa hộp khi chưa cuộn (thẻ hướng dẫn có thể đã tự cuộn hộp, trên WebKit có khi đang cuộn dở lúc đo)
    const unscrolled = await page.getByTestId('ticket-1').evaluate((el) => {
      const box = el.closest('.dialog')!
      return { bottom: el.getBoundingClientRect().bottom + box.scrollTop, edge: box.getBoundingClientRect().bottom }
    })
    expect(unscrolled.bottom, `nút vé nằm dưới mép hộp khi chưa cuộn ở ${where}`).toBeLessThanOrEqual(unscrolled.edge + 0.5)
    // thẻ hướng dẫn đã chỗ xong: nút vé vẫn trong màn, đủ to, thẻ không đè lên hàng vé, hàng thẻ hồ
    await expect(page.getByTestId('ticket-1')).toBeInViewport({ ratio: 1 })
    await expect(async () => expectFits(page, ['[data-testid=ticket-1]', '[data-testid=coach-quit]'], ['[data-testid=coach]', '.ticket-row', '.loc-row'])).toPass()
    await ctx.close()
  }
})

test('điện thoại: chơi một ca bằng ngón tay, quăng, giật, rê để kéo, vớt', async ({ browser, browserName }) => {
  test.setTimeout(150_000)
  const ctx = await phone(browser, browserName)
  // mặt cắt 2D cho nhẹ máy test; kiểu kéo cá không lưu, để lấy mặc định theo máy
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-set')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-set', '1')
    }
  })
  const page = await ctx.newPage()
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('ticket-1').tap()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(app(page)).toHaveAttribute('data-scene', '2d')
  await expect(app(page)).toHaveAttribute('data-fight-style', 'drag')

  // quăng: giữ nút chính bằng ngón tay rồi nhấc
  const primary = page.getByTestId('primary')
  await press(primary, 900)
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  await expectFits(page, ['[data-testid=primary]'], BLOCKS)

  await strikeOnWindow(page, 30_000, 'touch')
  await expect(app(page)).toHaveAttribute('data-phase', 'fighting')
  // mặt kéo cá: chặn cuộn và véo trang trong lúc rê, để ngón tay chỉ điều khiển cần
  const pad = page.getByTestId('fight-pad')
  await expect(pad).toHaveCSS('touch-action', 'none')
  await expectFits(page, ['[data-testid=primary]', '[data-testid=steer-left]', '[data-testid=steer-right]'], BLOCKS)

  const r = await fightByTouch(page)
  expect(r.end).toBe('landable')
  await expect(primary).toHaveText('Vớt')
  await press(primary, 30) // nút đang nhấp nháy (không "đứng yên"), nên chạm thẳng thay vì tap() của Playwright
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  // điện thoại chỉ hiện 2 thông báo mới nhất ("Trang mới trong sổ tay", "Lên cấp" có thể đẩy lời "vào rọng" lên trên),
  // nên chỉ đòi lời đó có trong vùng đọc; lời gợi ý ở thanh hành động vẫn báo cá đã lên bờ
  await expect(page.getByText(/vào rọng/)).toBeAttached()
  expect(await page.locator('.toast:visible').count()).toBeLessThanOrEqual(2)
  await expectFits(page, ['[data-testid=primary]'], BLOCKS)
  await ctx.close()
})

/** Hai khối có đè lên nhau không (lệch dưới 1 px coi như không). */
async function overlaps(page: Page, a: string, b: string): Promise<boolean> {
  return page.evaluate(
    ([a, b]) => {
      const x = document.querySelector(a)!.getBoundingClientRect()
      const y = document.querySelector(b)!.getBoundingClientRect()
      return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
    },
    [a, b] as const,
  )
}

test('điện thoại 375×812: thông báo không che thẻ trạng thái; bảng Thành tích, đồ trang trí vừa màn, nút đủ to', async ({ browser, browserName }, info) => {
  test.setTimeout(90_000)
  const ctx = await phone(browser, browserName)
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-set')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-set', '1')
    }
  })
  const page = await ctx.newPage()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('ticket-1').tap()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')

  // thông báo vào ca: nằm dưới thanh trên, không đè thẻ trạng thái hay menu
  await expect(page.locator('.toast').first()).toBeVisible()
  expect(await overlaps(page, '.toasts', '.status'), 'thông báo che thẻ trạng thái').toBe(false)
  expect(await overlaps(page, '.toasts', '.topbar__actions'), 'thông báo che menu').toBe(false)
  await expectFits(page, ['[data-testid=primary]', ...MENU], BLOCKS)

  // Thành tích nằm trong Thêm (menu vẫn năm ô)
  await expect(page.locator('.topbar__actions > *')).toHaveCount(5)
  await page.locator('.more summary').tap()
  await page.getByTestId('open-achievements').tap()
  await expect(page.getByTestId('ach-ca_vao_rong')).toHaveAttribute('data-tier', '0')
  await expectFits(page, ['.sheet__head .ghost', '.sheet .tabs button'])
  if (browserName === 'chromium') await page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/mobile-achievements.png` : info.outputPath('mobile-achievements.png') })
  await page.getByRole('tab', { name: 'Danh hiệu' }).tap()
  await expectFits(page, ['.sheet .choice'])
  await page.getByRole('button', { name: 'Đóng thành tích' }).tap()

  // Nhiệm vụ cũng dẫn sang Thành tích
  await page.getByTestId('open-quests').tap()
  // thẻ bài mồi cao hơn thẻ thường: chân bảng có thể nằm dưới, bảng trượt tự cuộn
  await page.getByTestId('quests-to-achievements').scrollIntoViewIfNeeded()
  await expectFits(page, ['[data-testid=quests-to-achievements]'])
  await page.getByTestId('quests-to-achievements').tap()
  await expect(page.getByRole('dialog', { name: 'Thành tích' })).toBeVisible()
  await page.getByRole('button', { name: 'Đóng thành tích' }).tap()
  // Thành tích mở chồng lên Nhiệm vụ: đóng là về Nhiệm vụ
  await expect(page.getByRole('dialog', { name: 'Nhiệm vụ' })).toBeVisible()
  await page.getByTestId('sheet-close').tap()

  // mua và dùng phao trang trí, đệm ghế bằng ngón tay
  await page.getByTestId('open-shop').tap()
  await page.getByRole('tab', { name: 'Trang trí' }).tap()
  // bảng trượt tự cuộn: cuộn tới từng nút rồi mới đo
  for (const id of ['phao_tim_chieu', 'dem_xanh']) {
    await page.getByTestId(`cosmetic-buy-${id}`).scrollIntoViewIfNeeded()
    await expectFits(page, [`[data-testid=cosmetic-buy-${id}]`])
    await page.getByTestId(`cosmetic-buy-${id}`).tap()
    // phao 150 xu: hỏi lại; đệm 80 xu mua ngay
    if (id === 'phao_tim_chieu') {
      await expectFits(page, ['[data-testid=confirm-buy-yes]', '[data-testid=confirm-buy-no]'])
      await page.getByTestId('confirm-buy-yes').tap()
    }
  }
  await page.getByTestId('cosmetic-off-phao_tim_chieu').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('cosmetic-on-phao_tim_chieu')).toBeVisible()
  await expectFits(page, ['[data-testid=cosmetic-off-phao_tim_chieu]'])
  await page.getByRole('button', { name: 'Đóng cửa hàng' }).tap()
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_tim_chieu')
  await expect(page.getByTestId('angler')).toHaveAttribute('data-seat', 'dem_xanh')
  // thông báo "đã mua" cũng không che thẻ trạng thái
  await expect(page.locator('.toast').first()).toBeVisible()
  expect(await overlaps(page, '.toasts', '.status'), 'thông báo che thẻ trạng thái').toBe(false)
  await press(page.getByTestId('primary'), 900)
  await expect(page.getByTestId('float-2d')).toHaveAttribute('data-float-skin', 'phao_tim_chieu')
  if (browserName === 'chromium') {
    await page.waitForTimeout(1200)
    await page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/mobile-cosmetics.png` : info.outputPath('mobile-cosmetics.png') })
  }
  await ctx.close()
})

test('điện thoại 375×812, mặt cắt 2D: nhiều thông báo cùng lúc chỉ hiện 2 cái mới nhất', async ({ browser, browserName }) => {
  const ctx = await phone(browser, browserName)
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-set')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-set', '1')
    }
  })
  const page = await ctx.newPage()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('ticket-1').tap()
  await expect(app(page)).toHaveAttribute('data-scene', '2d')
  // Thông báo "Vào ca" tới sau khi lưu ca xong (bất đồng bộ, WebKit chậm hơn): đợi nó trước, kẻo nó chen vào sau
  // bốn thông báo thử. Sinh vật ghé qua (?fast=1 hẹn theo id ca, ngẫu nhiên) cũng báo "lần đầu thấy": hẹn lượt
  // ghé thật xa để không thông báo nào khác chen vào.
  await expect(page.locator('.toast', { hasText: 'Vào ca' })).toBeVisible()
  await page.evaluate(() => {
    type St = { toast(t: string): void }
    const store = (globalThis as unknown as { __canThu: { getState(): St; setState(s: object): void } }).__canThu
    store.setState({ nextVisit: { creatureId: 'buom_vang', at: Date.now() + 3_600_000, untilMs: 1000 }, visitor: undefined })
    for (const t of ['Một', 'Hai', 'Ba', 'Bốn']) store.getState().toast(`Thông báo ${t}`)
  })
  const visible = page.locator('.toast:visible')
  await expect(visible).toHaveCount(2)
  await expect(visible.last()).toHaveText('Thông báo Bốn')
  // chồng thông báo thấp, không lên tới giữa mặt cắt (chỗ phao và mồi)
  const box = await page.locator('.toasts').boundingBox()
  expect(box!.height).toBeLessThan(110)
  await ctx.close()
})
