import { type Browser, devices, expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Thế giới quanh hồ: sơ đồ hồ, đổi chỗ ngồi, quán nước, hàng xóm. Ca đầu chạy với server thật (không ?store=local)
 * để chắc server vẫn nhận cá câu ở chỗ ngồi mới.
 */

type St = {
  getState(): {
    player: { coins: number; seats: Record<string, string>; depthCm: Record<string, number> }
    cfg: { location: { bottomDepthCm: number } }
    repoError?: string
  }
}
const state = (page: Page) =>
  page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: St }).__canThu.getState()
    return { coins: s.player.coins, seat: s.player.seats.ho_dong_xanh, depth: s.cfg.location.bottomDepthCm, sounded: s.player.depthCm.ho_dong_xanh, repoError: s.repoError }
  })

async function openMap(page: Page) {
  await page.locator('.more summary').click()
  await page.getByTestId('open-map').click()
  await expect(page.getByTestId('lake-map')).toBeVisible()
}

/**
 * Hàng xóm đổi chỗ theo giờ thật (ở ?fast=1 mỗi người ngồi chừng 2 phút, lệch pha nhau). Trước đây test chọn một chỗ
 * đang trống rồi vài giây sau mới bấm "Đổi sang chỗ này"; thỉnh thoảng (đo bằng chính neighbours.ts: 1,5–5 % số lần,
 * tuỳ máy test chậm hay nhanh) đúng lúc đó một hàng xóm ngồi vào, đổi chỗ bị từ chối. Nay test đặt đồng hồ trang
 * về một mốc cố định (10:00, giờ ăn, hàng xóm có mặt) và dừng đồng hồ trong lúc chọn chỗ, nên ai ngồi đâu
 * là như nhau ở mọi lần chạy, mọi trình duyệt.
 *
 * Mốc phải nằm trong quá khứ: server từ chối ca và cá có giờ ở tương lai (lệch quá 2 phút), và ca bắt đầu quá
 * 24 giờ trước. Trước đây mốc là "10:00 hôm nay" theo múi giờ máy chạy test, nên CI (UTC, chạy lúc 03:13) gửi giờ
 * ở tương lai 7 tiếng và hỏng. Nay: 10:00 hôm nay nếu đã qua 10:15; trước 9:50 thì 10:00 hôm qua (chưa tới 24 giờ);
 * còn khoảng 9:50–10:15 thì 15:00 hôm qua (cũng là ban ngày, hàng xóm có mặt).
 */
const PIN_AT = (() => {
  const now = new Date()
  const at = (daysAgo: number, hour: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() - daysAgo)
    d.setHours(hour, 0, 0, 0)
    return d.getTime()
  }
  const t = now.getTime()
  if (t >= at(0, 10) + 15 * 60_000) return at(0, 10)
  if (t < at(0, 10) - 10 * 60_000) return at(1, 10)
  return at(1, 15)
})()
/** Đồng hồ giả chạy bình thường từ trước PIN_AT một phút (trang tải, vào ca), tới lúc chọn chỗ thì dừng ở PIN_AT. */
const clockFrom = { time: PIN_AT - 60_000 }

/** Một chỗ trống (không phải chỗ đang ngồi, không có hàng xóm). */
async function freeSeat(page: Page) {
  const id = await page.locator('[data-testid^="seat-"][data-taken="free"]').first().getAttribute('data-testid')
  expect(id, 'không còn chỗ trống').toBeTruthy()
  return id!.replace('seat-', '')
}

test('sơ đồ hồ: đi dạo, đổi chỗ, ghé quán nước mua trà đá, hàng xóm nói chuyện, rồi câu được cá ở chỗ mới', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-prefs')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d', fightStyle: 'keys' }))
      sessionStorage.setItem('e2e-prefs', '1')
    }
  })
  await page.clock.install(clockFrom)
  // vé 4 tiếng (4 phút ở ?fast=1): đồng hồ nhảy tới PIN_AT tiêu mất gần một phút của ca
  await enterShift(page, '/?fast=1&seed=3', '3d', 4)
  await page.clock.pauseAt(PIN_AT)
  await expect(app(page)).toHaveAttribute('data-repo', 'server')
  await expect(app(page)).toHaveAttribute('data-seat', 'bo_dap')
  await expect(page.getByTestId('cross-section')).toHaveAttribute('data-seat-kind', 'open')
  // dò đáy ở chỗ cũ, để thấy đổi chỗ thì mất độ sâu đã dò
  await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { apply(f: (p: object) => object): void } } }).__canThu.getState().apply((p) => ({ ...p, depthCm: { ho_dong_xanh: 180 } })))

  await openMap(page)
  await expect(page.getByTestId('seat-bo_dap')).toHaveAttribute('data-taken', 'me')

  // đi dạo: bấm một điểm trên bờ, chấm "Bạn" đi tới đó
  const before = await page.getByTestId('map-me').boundingBox()
  const map = (await page.getByTestId('lake-map').boundingBox())!
  await page.mouse.click(map.x + map.width * 0.06, map.y + map.height * 0.9)
  await expect(page.getByTestId('lake-map')).toHaveAttribute('data-walking', 'yes')
  await expect(page.getByTestId('map-where')).toContainText('đi dạo')
  await expect.poll(async () => (await page.getByTestId('map-me').boundingBox())!.x).toBeLessThan(before!.x - 50)

  // đổi chỗ: báo trước là mất ổ và độ sâu đã dò
  const target = await freeSeat(page)
  await page.getByTestId(`seat-${target}`).click()
  await page.getByTestId('seat-sit').click()
  await expect(page.getByTestId('seat-warn')).toContainText('dò đáy lại')
  await page.getByTestId('seat-confirm').click()
  await expect(app(page)).toHaveAttribute('data-seat', target)
  await expect(page.getByTestId(`seat-${target}`)).toHaveAttribute('data-taken', 'me')
  const moved = await state(page)
  expect(moved.seat).toBe(target)
  expect(moved.sounded).toBeUndefined()

  // quán nước: mua trà đá (5 xu), thấy cốc để cạnh ghế
  await page.getByTestId('stall').click()
  await expect(page.getByTestId('stall-panel')).toBeVisible()
  await expect(page.getByTestId('stall-tip')).not.toBeEmpty()
  await page.getByTestId('buy-tra_da').click()
  await expect(page.getByTestId('snack-now')).toContainText('trà đá')
  expect((await state(page)).coins).toBe(moved.coins - 5)

  // hàng xóm: hỏi chuyện thì có lời trong bong bóng (không nằm trong vùng aria-live) và trong sổ "Vừa nói"
  await page.locator('[data-testid^="ask-"]').first().click()
  const chat = page.getByTestId('npc-chat')
  await expect(chat).toBeVisible()
  await expect(chat).toContainText(/\S+: \S+/)
  expect(await chat.evaluate((el) => !!el.closest('[aria-live]'))).toBe(false)
  // ở chế độ nhanh hàng xóm cũng có thể vừa tự nói một câu, nên chỉ cần có ít nhất lời vừa hỏi
  const said = await chat.innerText()
  await expect(page.getByTestId('chat-log').locator('li', { hasText: said.slice(said.indexOf(':') + 2, said.indexOf(':') + 30) })).toHaveCount(1)
  await page.getByRole('button', { name: 'Đóng sơ đồ hồ' }).click()
  await expect(page.getByTestId('snack-2d')).toHaveAttribute('data-snack', 'tra_da')
  await expect(page.getByTestId('announce')).not.toContainText(/Hỏi|nói/)

  // câu ở chỗ mới: sim dùng đáy của chỗ mới; dây dưới nước thì không đổi chỗ được. Từ đây cần thời gian trôi.
  await page.clock.resume()
  await castLine(page)
  await openMap(page)
  const other = await freeSeat(page)
  await page.getByTestId(`seat-${other}`).click()
  await expect(page.getByTestId('seat-card')).toContainText('Nhấc cần')
  await expect(page.getByTestId('seat-sit')).toHaveCount(0)
  await expect(page.getByTestId('map-note')).toContainText('Nhấc cần')
  await page.getByRole('button', { name: 'Đóng sơ đồ hồ' }).click()
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByText(/vào rọng/)).toBeVisible()
  await expect(page.getByTestId('hud-keepnet')).toHaveText('1')
  // server nhận con cá này (không có lỗi lưu), sổ tay lấy từ server có một dòng
  await page.waitForTimeout(500)
  expect((await state(page)).repoError).toBeUndefined()
  await page.getByTestId('open-handbook').click()
  await expect(page.locator('[data-caught="yes"]')).toHaveCount(1)
})

async function phone(browser: Browser, browserName: string) {
  const { defaultBrowserType: _ignored, ...device } = devices[browserName === 'webkit' ? 'iPhone 13' : 'Pixel 7']
  void _ignored
  const ctx = await browser.newContext({ ...device, viewport: { width: 375, height: 812 }, baseURL: test.info().project.use.baseURL, locale: 'vi-VN' })
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-prefs')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-prefs', '1')
    }
  })
  return ctx
}

/** Không cuộn ngang; mọi nút trong danh sách nằm trong màn hình và to ít nhất 44 × 44. */
async function expectFits(page: Page, selectors: string[]) {
  const m = await page.evaluate((sel) => {
    const boxes = sel.flatMap((s) => Array.from(document.querySelectorAll(s)).map((el) => ({ s, b: el.getBoundingClientRect() })))
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, boxes: boxes.map(({ s, b }) => ({ s, x: b.left, y: b.top, r: b.right, bt: b.bottom, w: b.width, h: b.height })) }
  }, selectors)
  expect(m.sw, 'cuộn ngang').toBeLessThanOrEqual(m.iw)
  expect(m.boxes.length).toBeGreaterThan(0)
  for (const b of m.boxes) {
    expect(Math.min(b.w, b.h), `${b.s} nhỏ hơn 44 px`).toBeGreaterThanOrEqual(43.5)
    expect(b.x, `${b.s} lòi ra trái`).toBeGreaterThanOrEqual(0)
    expect(b.r, `${b.s} lòi ra phải`).toBeLessThanOrEqual(m.iw + 0.5)
  }
}

test.describe('điện thoại 375×812', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox không hỗ trợ isMobile')

  test('sơ đồ hồ, quán nước vừa màn, nút đủ to; menu vẫn năm ô; thông báo không che người câu', async ({ browser, browserName }) => {
    test.setTimeout(90_000)
    const ctx = await phone(browser, browserName)
    const page = await ctx.newPage()
    await ctx.clock.install(clockFrom)
    await page.goto('/?fast=1&seed=3&store=local')
    // test này không cần thời gian trôi: dừng đồng hồ (hàng xóm ngồi yên một chỗ) trước khi vào ca, để cú nhảy
    // tới PIN_AT không bắn luôn hẹn giờ tắt thông báo vào ca mà test cần thấy
    await expect(page.getByTestId('ticket-4')).toBeVisible()
    await ctx.clock.pauseAt(PIN_AT)
    await page.getByTestId('ticket-4').tap()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    await expect(page.locator('.topbar__actions > *')).toHaveCount(5)

    // thông báo vào ca nằm trên thanh hành động: không che người câu, thẻ trạng thái
    await expect(page.locator('.toast').first()).toBeVisible()
    const overlap = (a: string, b: string) =>
      page.evaluate(
        ([a, b]) => {
          const x = document.querySelector(a)!.getBoundingClientRect()
          const y = document.querySelector(b)!.getBoundingClientRect()
          return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
        },
        [a, b] as const,
      )
    expect(await overlap('.toasts', '[data-testid=angler] [data-testid=hat]'), 'thông báo che người câu').toBe(false)
    expect(await overlap('.toasts', '.status'), 'thông báo che thẻ trạng thái').toBe(false)
    expect(await overlap('.toasts', '[data-testid=primary]'), 'thông báo che nút chính').toBe(false)

    await page.locator('.more summary').tap()
    await page.getByTestId('open-map').tap()
    await expect(page.getByTestId('lake-map')).toBeVisible()
    await expectFits(page, ['.lake-map .map-pin', '.sheet__head .ghost', '.seat-row'])
    const target = await freeSeat(page)
    await page.getByTestId(`seat-${target}`).tap()
    await page.getByTestId('seat-sit').tap()
    await expectFits(page, ['[data-testid=seat-confirm]'])
    await page.getByTestId('seat-confirm').tap()
    await expect(app(page)).toHaveAttribute('data-seat', target)

    await page.getByTestId('stall').tap()
    await expect(page.getByTestId('stall-panel')).toBeVisible()
    await page.getByTestId('buy-ca_phe').scrollIntoViewIfNeeded()
    await expectFits(page, ['.stall .primary', '.stall .ghost'])
    await page.getByTestId('buy-ca_phe').tap()
    await expect(page.getByTestId('snack-now')).toBeVisible()
    await page.locator('[data-testid^="ask-"]').first().scrollIntoViewIfNeeded()
    await expectFits(page, ['[data-testid^="ask-"]'])
    await page.locator('[data-testid^="ask-"]').first().tap()
    await expect(page.getByTestId('npc-chat')).toBeVisible()
    await page.getByRole('button', { name: 'Đóng sơ đồ hồ' }).tap()
    expect(await overlap('.toasts', '[data-testid=angler] [data-testid=hat]'), 'lời hàng xóm che người câu').toBe(false)
    await ctx.close()
  })
})
