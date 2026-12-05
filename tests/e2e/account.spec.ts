import { expect, test, type Page } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

// Test giả cấu hình Google bằng page.route; trên WebKit service worker (PWA) nhận request /api trước page.route,
// nên trang không thấy cấu hình giả. Chặn service worker trong file này.
test.use({ serviceWorkers: 'block' })

/**
 * Tài khoản trên server của game (không có ?store=local). Chỉ có khách và Google. Server e2e không có OAuth client
 * (không gọi được Google thật), nên phần Google giả lập trả lời của server ngay trong trình duyệt (page.route);
 * luồng OAuth phía server có unit test với Google giả trong server/app.test.ts.
 */
async function openAccount(page: Page) {
  await page.getByTestId('more').click()
  await page.getByRole('button', { name: 'Tài khoản' }).click()
}

test('khách câu được cá, không có ô email + mật khẩu, xoá tài khoản thì thành khách mới trống', async ({ page }) => {
  test.setTimeout(120_000)
  await enterShift(page, '/?fast=1&seed=3')
  await expect(app(page)).toHaveAttribute('data-repo', 'server')
  await castLine(page)
  await expect(app(page)).toHaveAttribute('data-wait', 'nibbling', { timeout: 20_000 })
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  // nơi lưu chỉ hiện trong phần chi tiết của thẻ trạng thái (ngoài thẻ chỉ hiện khi đang lỗi lưu hoặc mất mạng)
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
  await page.getByTestId('status-toggle').click()
  await expect(page.getByTestId('status-details')).toContainText('Đang lưu lên server')
  await page.getByTestId('status-toggle').click()

  await openAccount(page)
  await expect(page.getByText('Bạn đang chơi bằng tài khoản khách')).toBeVisible()
  await expect(page.locator('input[type=password], input[type=email]')).toHaveCount(0)
  // server không có OAuth client: không có nút Google, chỉ có lời báo
  await expect(page.getByTestId('google-off')).toBeVisible()
  await expect(page.getByTestId('link-google')).toHaveCount(0)

  // mở bước xác nhận: focus vào lời cảnh báo; "Thôi" thì về lại nút "Xoá tài khoản"
  await page.getByRole('button', { name: 'Xoá tài khoản' }).click()
  await expect(page.getByTestId('delete-warn')).toBeFocused()
  await page.getByTestId('delete-cancel').click()
  await expect(page.getByTestId('delete-account')).toBeFocused()
  await page.getByRole('button', { name: 'Xoá tài khoản' }).click()
  // server trả lời chậm: nút báo đang xử lý, bấm thêm không gửi thêm yêu cầu
  let deletes = 0
  let answer = () => {}
  const held = new Promise<void>((r) => (answer = r))
  await page.route('**/api/account', async (r) => {
    if (r.request().method() !== 'DELETE') return r.fallback()
    deletes++
    await held
    await r.fallback()
  })
  const forever = page.getByTestId('delete-forever')
  await forever.click()
  await expect(forever).toHaveAttribute('aria-busy', 'true')
  await expect(forever).toHaveText('Đang xử lý…')
  await expect(page.getByTestId('delete-cancel')).toBeDisabled()
  await forever.click({ force: true })
  await forever.click({ force: true })
  expect(deletes).toBe(1)
  answer()
  // trang tải lại: khách mới, chưa có ca nào, xu về mức đầu
  await expect(page.getByTestId('ticket-1')).toBeVisible({ timeout: 15_000 })
  await expect(app(page)).not.toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('coins')).toContainText('500')
  // server không bật Google thì màn chọn vé không có lối đăng nhập
  await expect(page.getByTestId('picker-login')).toHaveCount(0)
})

test('server bật Google: màn chọn vé và bảng Tài khoản dẫn sang Google; tài khoản đã liên kết đăng xuất được', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/api/auth/config', (r) => r.fulfill({ json: { google: true } }))
  // đường sang Google: chỉ kiểm là trình duyệt đã đi tới đó (không đi tiếp sang accounts.google.com). Service worker
  // có thể nhận lượt điều hướng này trước page.route, nên chỉ so địa chỉ, không so nội dung trang.
  await page.route(/\/api\/auth\/google(\?.*)?$/, (r) => r.fulfill({ contentType: 'text/html', body: '<p>google giả</p>' }))

  await page.goto('/?fast=1')
  await expect(app(page)).toHaveAttribute('data-repo', 'server')
  await expect(page.getByTestId('picker-login')).toHaveText('Đã có tài khoản? Đăng nhập Google')
  await expect(page.getByTestId('picker-login-warn')).toContainText('game hỏi bạn giữ bản nào, không tự xoá bản khách')
  await page.getByTestId('picker-login').click()
  await expect(page).toHaveURL(/\/api\/auth\/google$/)

  await enterShift(page, '/?fast=1')
  await openAccount(page)
  await page.getByTestId('link-google').click()
  // liên kết từ bảng Tài khoản: quay về bảng Tài khoản (#account) sau khi Google xong
  await expect(page).toHaveURL(/\/api\/auth\/google\?returnTo=account$/)

  // giả như Google đã liên kết xong (server trả tài khoản đã liên kết), rồi đăng xuất thật trên server
  await page.route('**/api/account', (r) =>
    r.request().method() === 'GET'
      ? r.fulfill({ json: { mode: 'linked', email: 'ca@can-thu.test', providers: ['google'], displayName: 'Cần thủ 1234', hideFromBoards: false } })
      : r.fallback(),
  )
  await page.goto('/?fast=1')
  await expect(app(page)).toHaveAttribute('data-shift', 'on', { timeout: 15_000 })
  await openAccount(page)
  await expect(page.getByTestId('linked')).toContainText('Đã liên kết Google (ca@can-thu.test)')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  // phiên cũ bị xoá: trang tải lại thành khách mới, không còn ca đang mở
  await expect(page.getByTestId('ticket-1')).toBeVisible({ timeout: 15_000 })
  await expect(app(page)).not.toHaveAttribute('data-shift', 'on')
})

test('đăng nhập vào Google đã có bản lưu (?google=conflict): hỏi giữ bản nào, có cấp và xu; giữ khách thì không đổi gì; dùng Google thì báo bản khách đã bỏ', async ({ page }) => {
  // server e2e không có OAuth client: giả lời chờ của server (luồng thật có unit test trong server/app.test.ts)
  const choices: string[] = []
  await page.route('**/api/auth/google/pending', (r) => {
    if (r.request().method() === 'GET') return r.fulfill({ json: { guest: { coins: 320, xp: 0, displayName: 'Cần thủ 1234' }, google: { coins: 4200, xp: 2600, email: 'nha@can-thu.test' } } })
    choices.push((r.request().postDataJSON() as { choice: string }).choice)
    return r.fulfill({ json: { mode: 'guest', providers: [] } })
  })
  await page.goto('/?fast=1&seed=3&google=conflict#shop')
  const box = page.getByTestId('google-conflict')
  await expect(box.getByRole('heading', { name: 'Google này đã có bản lưu' })).toBeFocused()
  await expect(box.getByTestId('gconf-guest-save')).toContainText('Cấp 1')
  await expect(box.getByTestId('gconf-guest-save')).toContainText('320')
  await expect(box).toContainText('Bản Google (nha@can-thu.test)')
  await expect(box.getByTestId('gconf-google-save')).toContainText('4.200')
  await expect(box).toContainText('bản khách trên máy này bị xoá, không lấy lại được')
  // phía sau hộp không bấm được (bảng Cửa hàng mở theo #shop)
  await expect(page.locator('.sheet-backdrop')).toHaveAttribute('inert', '')
  // Esc = giữ bản khách: không liên kết, hộp đóng, bảng phía sau dùng lại được
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect(page.locator('.toast', { hasText: 'Đã giữ bản khách trên máy này, chưa liên kết Google.' })).toBeVisible()
  expect(choices).toEqual(['guest'])
  await expect(page.locator('.sheet-backdrop')).not.toHaveAttribute('inert', '')
  await expect.poll(() => page.url()).not.toContain('google=')

  await page.goto('/?fast=1&seed=3&google=conflict')
  await box.getByTestId('gconf-google').click()
  // server đã chuyển phiên: trang tải lại ở tài khoản Google, báo rõ bản khách đã bỏ
  await expect(page.locator('.toast', { hasText: 'Đã đăng nhập bằng Google. Bản khách trên máy này đã bỏ.' })).toBeVisible()
  expect(choices).toEqual(['guest', 'google'])
  await expect.poll(() => page.url()).not.toContain('google=')
})

test('quay về từ Google: huỷ thì chỉ báo nhẹ, không báo lỗi; lỗi thật có nút Thử lại về lại trang Google', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&google=cancelled')
  const cancelled = page.locator('.toast', { hasText: 'Đã huỷ, chưa liên kết Google.' })
  await expect(cancelled).toBeVisible()
  await expect(cancelled).not.toHaveClass(/toast--error/)
  await expect.poll(() => page.url()).not.toContain('google=')

  await page.goto('/?fast=1&seed=3&google=expired')
  const expired = page.locator('.toast--error', { hasText: 'phiên đăng nhập đã hết hạn' })
  await expect(expired).toBeVisible()
  // server e2e không có OAuth client: giả trang Google để thấy nút Thử lại dẫn đi đâu
  await page.route('**/api/auth/google', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Google</p>' }))
  await expired.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page).toHaveURL(/\/api\/auth\/google$/)
})

test('khách xong ca đầu có câu được cá: màn chọn hồ mời liên kết Google một lần; "Không hỏi lại" thì không mời nữa', async ({ page }) => {
  await page.route('**/api/auth/config', (r) => r.fulfill({ json: { google: true } }))
  // đã xong một ca trên máy này
  await page.addInitScript(() => {
    if (!localStorage.getItem('can-thu:tips')) localStorage.setItem('can-thu:tips', JSON.stringify({ shifts: 1 }))
  })
  await page.goto('/?fast=1')
  await expect(app(page)).toHaveAttribute('data-repo', 'server')
  await expect(page.getByTestId('ticket-1')).toBeVisible({ timeout: 15_000 })
  // chưa có tiến độ thật (chưa câu được con nào): chưa mời
  await expect(page.getByTestId('link-prompt')).toHaveCount(0)
  await page.evaluate(() => {
    type S = { getState(): { player: { xp: number } }; setState(p: unknown): void }
    const g = (globalThis as unknown as { __canThu: S }).__canThu
    g.setState({ player: { ...g.getState().player, xp: 40 } })
  })
  await expect(page.getByTestId('link-prompt')).toBeVisible()
  await expect(page.getByTestId('link-prompt-go')).toHaveText('Liên kết Google')
  await page.getByTestId('link-prompt-off').click()
  await expect(page.getByTestId('link-prompt')).toHaveCount(0)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:tips')!).linkPromptOff)).toBe(true)
  await page.reload()
  await expect(page.getByTestId('ticket-1')).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => {
    type S = { getState(): { player: { xp: number } }; setState(p: unknown): void }
    const g = (globalThis as unknown as { __canThu: S }).__canThu
    g.setState({ player: { ...g.getState().player, xp: 40 } })
  })
  await expect(page.getByTestId('coins')).toBeVisible()
  await expect(page.getByTestId('link-prompt')).toHaveCount(0)
})
