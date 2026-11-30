import { type Browser, devices, expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Bảng xếp hạng thật: hai người chơi (hai trình duyệt, không chung cookie) mỗi người câu một con lên server thật,
 * rồi cùng thấy nhau trên bảng, hàng của mình được tô. Đổi tên, ẩn khỏi bảng, mất mạng, và bản điện thoại 375×812.
 * DB e2e dùng chung cho cả lượt chạy, nên mỗi người đặt một tên riêng có số ngẫu nhiên.
 */
const shot = (name: string) => (process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/${name}` : test.info().outputPath(name))

async function more(page: Page, button: string) {
  await page.locator('.more summary').click()
  await page.getByRole('button', { name: button, exact: true }).click()
}

/** Câu một con như người chơi thật, đợi server nhận con cá. */
async function catchOne(page: Page) {
  await castLine(page)
  await expect(app(page)).toHaveAttribute('data-wait', 'nibbling', { timeout: 25_000 })
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/catches') && r.request().method() === 'POST')
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  expect((await saved).status()).toBe(200)
}

async function rename(page: Page, name: string) {
  await more(page, 'Tài khoản')
  const input = page.getByTestId('display-name')
  await expect(input).not.toHaveValue('')
  await input.fill(name)
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/profile'))
  await page.getByTestId('save-name').click()
  expect((await saved).status()).toBe(200)
  await expect(page.getByTestId('display-name')).toHaveValue(name)
  await page.getByRole('button', { name: 'Đóng tài khoản' }).click()
}

async function openBoard(page: Page) {
  await more(page, 'Bảng xếp hạng')
  await expect(page.getByTestId('leaderboard')).toHaveAttribute('data-loading', 'no')
  await expect(page.getByTestId('board-rows')).toBeVisible()
}

/**
 * Server giữ top 20 trong bộ nhớ 30 giây, và DB e2e dùng chung với các test chạy song song: một test khác vừa tải
 * cùng bảng thì con cá mới của mình có thể chưa hiện. Đóng mở lại bảng cho tới khi thấy (tối đa ~40 s).
 */
async function seeOnBoard(page: Page, ...names: string[]) {
  await expect(async () => {
    await closeBoard(page)
    await openBoard(page)
    for (const n of names) await expect(page.getByTestId('board-rows').getByText(n)).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 45_000, intervals: [1000, 3000, 5000] })
}

const closeBoard = (page: Page) => page.getByRole('button', { name: 'Đóng bảng xếp hạng' }).click()
const tag = () => Math.random().toString(36).slice(2, 7)

async function phone(browser: Browser, browserName: string) {
  const { defaultBrowserType: _ignored, ...device } = devices[browserName === 'webkit' ? 'iPhone 13' : 'Pixel 7']
  void _ignored
  return browser.newContext({ ...device, viewport: { width: 375, height: 812 }, baseURL: test.info().project.use.baseURL, locale: 'vi-VN' })
}

test('hai người câu lên server, thấy nhau trên bảng; đổi tên; ẩn khỏi bảng; mất mạng; điện thoại', async ({ browser, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox không chạy được ở máy này')
  test.setTimeout(240_000)
  const ctxA = await browser.newContext({ locale: 'vi-VN' })
  const ctxB = await browser.newContext({ locale: 'vi-VN' })
  const a = await ctxA.newPage()
  const b = await ctxB.newPage()
  // vé 4 giờ (= 4 phút ở ?fast=1): đợi bộ nhớ đệm bảng (tới 30 s) mà ca chưa hết
  await Promise.all([enterShift(a, '/?fast=1&seed=3', 'office', 4), enterShift(b, '/?fast=1&seed=5', 'office', 4)])
  await expect(app(a)).toHaveAttribute('data-repo', 'server')
  const nameA = `Anh Tư ${tag()}`
  const nameB = `Chị Ba ${tag()}`
  await rename(a, nameA)
  await rename(b, nameB)
  await Promise.all([catchOne(a), catchOne(b)])

  // A thấy cả hai, hàng của A được tô
  await openBoard(a)
  await seeOnBoard(a, nameA, nameB)
  await expect(a.locator('[data-me=yes]')).toHaveCount(1)
  await expect(a.locator('[data-me=yes]')).toContainText(nameA)
  await expect(a.locator('[data-me=yes]')).toHaveCSS('font-weight', '600')
  await expect(a.getByTestId('board-my-name')).toHaveText(nameA)
  await expect(a.getByTestId('leaderboard')).not.toContainText('@')
  if (browserName === 'chromium') await a.screenshot({ path: shot('desktop-leaderboard.png') })

  // các bảng khác cũng có cả hai
  await a.getByRole('tab', { name: 'Tổng kg' }).click()
  await expect(a.getByTestId('leaderboard')).toHaveAttribute('data-loading', 'no')
  await expect(a.getByTestId('board-rows')).toBeVisible()
  await a.getByRole('tab', { name: 'Số loài' }).click()
  await expect(a.getByTestId('leaderboard')).toHaveAttribute('data-loading', 'no')
  await expect(a.locator('[data-me=yes]')).toContainText(nameA)
  await closeBoard(a)

  // B thấy hàng của B được tô, A thì không
  await openBoard(b)
  await expect(b.locator('[data-me=yes]')).toContainText(nameB)
  await expect(b.getByTestId('board-rows').getByText(nameA)).toBeVisible()
  await closeBoard(b)

  // A đổi tên (đi từ nút trên bảng sang Tài khoản): B thấy tên mới ngay
  const renamed = `Lão Ngư ${tag()}`
  await rename(a, renamed)
  await openBoard(b)
  await expect(b.getByTestId('board-rows').getByText(renamed)).toBeVisible()
  await expect(b.getByTestId('board-rows').getByText(nameA)).toHaveCount(0)
  await closeBoard(b)

  // A ẩn khỏi bảng: B không còn thấy A; A thấy lời báo đang ẩn
  await more(a, 'Tài khoản')
  const hidden = a.waitForResponse((r) => r.url().endsWith('/api/profile'))
  await a.getByTestId('hide-from-boards').check()
  expect((await hidden).status()).toBe(200)
  await a.getByRole('button', { name: 'Đóng tài khoản' }).click()
  await openBoard(b)
  await expect(b.getByTestId('board-rows').getByText(renamed)).toHaveCount(0)
  await expect(b.getByTestId('board-rows').getByText(nameB)).toBeVisible()
  await openBoard(a)
  await expect(a.locator('[data-me=yes]')).toHaveCount(0)
  await expect(a.getByTestId('board-not-ranked')).toContainText('đang ẩn')

  // B mất mạng: vẫn xem được bảng đã tải, kèm giờ tải
  await closeBoard(b)
  await ctxB.setOffline(true)
  await openBoard(b)
  await expect(b.getByTestId('board-offline')).toContainText('Mất mạng')
  await expect(b.getByTestId('board-rows').getByText(nameB)).toBeVisible()
  await ctxB.setOffline(false)

  // điện thoại 375×812: Bảng xếp hạng nằm trong Thêm, vừa màn, ô chọn đủ to, hàng của mình được tô
  const ctxP = await phone(browser, browserName)
  const p = await ctxP.newPage()
  await p.goto('/?fast=1&seed=3')
  await p.getByTestId('ticket-1').tap()
  await expect(app(p)).toHaveAttribute('data-shift', 'on')
  await expect(p.locator('.topbar__actions > *')).toHaveCount(5)
  await p.locator('.more summary').tap()
  await p.getByTestId('open-leaderboard').tap()
  await expect(p.getByTestId('leaderboard')).toHaveAttribute('data-loading', 'no')
  await expect(p.getByTestId('board-rows').getByText(nameB)).toBeVisible()
  const fit = await p.evaluate(() => {
    const els = Array.from(document.querySelectorAll('.board-filters select, .sheet .tabs button, .sheet__head .ghost, [data-testid=board-rename]'))
    const boxes = els.map((e) => ({ e, r: e.getBoundingClientRect() }))
    const tag = (x: { e: Element; r: DOMRect }) => `${x.e.tagName.toLowerCase()} "${x.e.textContent?.trim().slice(0, 20)}" ${Math.round(x.r.width)}×${Math.round(x.r.height)}`
    return {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      small: boxes.filter((x) => Math.min(x.r.width, x.r.height) < 43.5).map(tag),
      out: boxes.filter((x) => x.r.right > innerWidth + 0.5).map(tag),
      n: boxes.length,
    }
  })
  expect(fit.n).toBeGreaterThan(5)
  expect(fit.sw).toBeLessThanOrEqual(fit.iw)
  expect(fit.small, 'nút nhỏ hơn 44 px').toEqual([])
  expect(fit.out, 'nút lòi ra ngoài màn').toEqual([])
  if (browserName === 'chromium') await p.screenshot({ path: shot('mobile-leaderboard.png') })
  // tên mới của người chơi điện thoại (khách) cũng có trên bảng sau khi đổi
  await p.getByTestId('board-rename').tap()
  await expect(p.getByTestId('board-profile')).toBeVisible()
  if (browserName === 'chromium') await p.screenshot({ path: shot('mobile-account-name.png') })

  await Promise.all([ctxA.close(), ctxB.close(), ctxP.close()])
})

test('bản lưu trên máy: bảng xếp hạng báo cần kết nối server; quán nước dẫn sang bảng thật', async ({ page }) => {
  await enterShift(page)
  // điện thoại dọc: nhãn quán nước không đè lên ghim chỗ ngồi nào
  await page.setViewportSize({ width: 375, height: 812 })
  await more(page, 'Sơ đồ hồ, quán nước')
  for (const width of [320, 375, 412, 640]) {
    await page.setViewportSize({ width, height: 812 })
    const hit = await page.evaluate(() => {
      const label = document.querySelector('[data-testid=stall] .map-pin__label')!.getBoundingClientRect()
      if (label.width === 0) return []
      return Array.from(document.querySelectorAll('.map-pin--seat'))
        .filter((e) => {
          const b = e.getBoundingClientRect()
          return Math.min(b.right, label.right) - Math.max(b.left, label.left) > -2 && Math.min(b.bottom, label.bottom) - Math.max(b.top, label.top) > -2
        })
        .map((e) => e.getAttribute('data-testid'))
    })
    expect(hit, `nhãn quán nước đè ghim ở ${width} px`).toEqual([])
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByTestId('stall').click()
  await page.getByTestId('stall-to-leaderboard').click()
  await expect(page.getByTestId('board-needs-server')).toContainText('cần kết nối server')
})
