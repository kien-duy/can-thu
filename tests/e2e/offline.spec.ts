import { expect, type Page, test } from '@playwright/test'
import { app, enterShift } from './helpers'

// Chặn service worker (PWA): trên WebKit nó nhận request /api trước page.route (xem account.spec.ts).
test.use({ serviceWorkers: 'block' })

/**
 * Lưu lên server (không có ?store=local) khi mạng chập chờn: giả mất mạng bằng page.route (huỷ request /api).
 */
const URL = '/?fast=1&seed=3'

/** Huỷ mọi lần lưu tiến độ (PUT /api/player) cho tới khi gọi hàm trả về. */
async function failSaves(page: Page) {
  const handler = (r: import('@playwright/test').Route) => (r.request().method() === 'PUT' ? r.abort('internetdisconnected') : r.fallback())
  await page.route('**/api/player', handler)
  return () => page.unroute('**/api/player', handler)
}

test('lưu hỏng: HUD nói "Chưa lưu được, sẽ thử lại", lời báo lỗi không tự tắt; bấm Thử lại khi có mạng thì hết báo', async ({ page }) => {
  await page.goto(URL)
  await expect(app(page)).toHaveAttribute('data-repo', 'server')
  const restore = await failSaves(page)
  // mua vé: tiến độ đổi (trừ xu) và lưu ngay
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  const warn = page.getByTestId('save-warn')
  await expect(warn).toContainText('Chưa lưu được, sẽ thử lại')
  await expect(warn).not.toContainText('Đang lưu lên server')
  const err = page.getByTestId('repo-error')
  await expect(err).toContainText('Chưa lưu được tiến độ')
  await page.waitForTimeout(4500)
  await expect(err, 'lời báo lỗi lưu không tự tắt').toBeVisible()

  await restore()
  await err.getByRole('button', { name: 'Thử lại' }).click()
  await expect(warn).toHaveCount(0)
  await expect(err).toHaveCount(0)
  // tải lại: xu đã trừ tiền vé là bản trên server
  const coins = await page.getByTestId('hud-coins').textContent()
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-coins')).toHaveText(coins!)
})

test('đang chơi mà mất mạng: HUD báo mất mạng; có mạng lại thì tự lưu, hết báo', async ({ page }) => {
  await enterShift(page, URL)
  await page.context().setOffline(true)
  const warn = page.getByTestId('save-warn')
  await expect(warn).toContainText('Mất mạng')
  // đổi tiến độ trong lúc mất mạng: lưu hỏng
  await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { apply(f: (p: { coins: number }) => object): boolean } } }).__canThu.getState().apply((p) => ({ ...p, coins: p.coins + 7 })))
  await page.evaluate(() => dispatchEvent(new Event('pagehide')))
  await expect(warn).toContainText('Chưa lưu được, sẽ thử lại')
  await page.context().setOffline(false)
  await expect(warn).toHaveCount(0)
})

type St = {
  getState(): {
    booted: boolean
    playerSource: string
    player: { coins: number; xp: number }
    session?: { id: string }
    apply(f: (p: { coins: number; xp: number }) => object): boolean
  }
}
const state = (page: Page) => page.evaluate(() => {
  const s = (globalThis as unknown as { __canThu: St }).__canThu.getState()
  return { booted: s.booted, source: s.playerSource, coins: s.player.coins, xp: s.player.xp, session: s.session?.id }
})
/** Đổi tiến độ (qua apply, như một thao tác trong game) rồi lưu ngay (như lúc rời tab). */
async function bump(page: Page, coins: number, xp: number) {
  await page.evaluate(
    ([c, x]) => (globalThis as unknown as { __canThu: St }).__canThu.getState().apply((p) => ({ ...p, coins: p.coins + c, xp: p.xp + x })),
    [coins, xp],
  )
  await page.evaluate(() => dispatchEvent(new Event('pagehide')))
}
/** Mất hẳn server: huỷ mọi request /api. Trả về hàm nối lại. */
async function serverDown(page: Page) {
  const handler = (r: import('@playwright/test').Route) => r.abort('internetdisconnected')
  await page.route('**/api/**', handler)
  return () => page.unroute('**/api/**', handler)
}

test('mở game lúc mất mạng: chơi tiếp bản lưu trên máy (không phải người mới 500 xu); đóng tab vẫn giữ; có mạng lại thì gửi lên', async ({ page }) => {
  await page.goto(URL)
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await bump(page, 1234, 300)
  await expect.poll(async () => (await state(page)).coins).toBe(1734)
  await expect(page.getByTestId('save-warn')).toHaveCount(0)

  const up = await serverDown(page)
  await page.reload()
  await expect.poll(() => state(page)).toMatchObject({ booted: true, source: 'cache', coins: 1734, xp: 300 })
  await expect(page.getByTestId('save-warn')).toContainText('Mất mạng, đang chơi bản trên máy')
  await expect(page.getByTestId('repo-error')).toContainText('đang chơi tiếp bản lưu trên máy này')
  // mua vé lúc mất mạng, rồi đóng tab (tải lại) khi vẫn mất mạng: vé và ca vẫn còn
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  const after = (await state(page)).coins
  expect(after).toBeLessThan(1734)
  await page.reload()
  await expect.poll(() => state(page)).toMatchObject({ booted: true, source: 'cache', coins: after })
  await expect(app(page)).toHaveAttribute('data-shift', 'on')

  // có mạng lại: Thử lại thì gửi bản trên máy lên (server chưa đổi), hết báo
  await up()
  await page.getByTestId('repo-error').getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
  await expect.poll(() => state(page)).toMatchObject({ source: 'repo', coins: after })
  await page.reload()
  await expect.poll(() => state(page)).toMatchObject({ booted: true, source: 'repo', coins: after, xp: 300 })
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
})

test('mở game lần đầu lúc mất mạng: báo chưa tải được tiến độ, không cho mua đồ; có mạng lại thì tải', async ({ page }) => {
  const up = await serverDown(page)
  await page.goto(URL)
  await expect.poll(() => state(page)).toMatchObject({ booted: true, source: 'none' })
  await expect(page.getByTestId('save-warn')).toContainText('Chưa tải được tiến độ, sẽ thử lại')
  await expect(page.getByTestId('repo-error')).toContainText('chưa mua được đồ')
  await page.getByTestId('picker-browse').click()
  await page.getByTestId('open-shop').click()
  await page.getByRole('button', { name: '250 xu' }).click()
  await expect(page.locator('.toast', { hasText: 'Chưa tải được tiến độ của bạn nên chưa mua được' })).toBeVisible()
  expect((await state(page)).coins).toBe(500)
  await page.getByTestId('sheet-close').click()

  await up()
  await page.getByTestId('repo-error').getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.locator('.toast', { hasText: 'Đã tải tiến độ của bạn từ server.' })).toBeVisible()
  await expect.poll(() => state(page)).toMatchObject({ source: 'repo' })
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
})

test('hai máy cùng đổi (máy này mất mạng, máy kia lưu): giữ bản nhiều kinh nghiệm hơn, báo rõ, đổi được sang bản kia', async ({ page, browser }) => {
  await page.goto(URL)
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  // máy B: cùng tài khoản (cùng cookie)
  const other = await browser.newContext({ storageState: await page.context().storageState(), serviceWorkers: 'block' })
  const b = await other.newPage()

  const up = await serverDown(page)
  await bump(page, 100, 500)
  await expect(page.getByTestId('save-warn')).toContainText('Chưa lưu được')

  await b.goto(URL)
  await expect.poll(() => state(b)).toMatchObject({ booted: true, source: 'repo', coins: 500 })
  await bump(b, 2000, 50)
  await expect.poll(async () => (await state(b)).coins).toBe(2500)
  await expect(b.getByTestId('save-warn')).toHaveCount(0)

  // máy A có mạng lại: cả hai cùng đổi; A nhiều kinh nghiệm hơn (500 > 50) nên giữ A, có nút dùng bản máy kia
  await up()
  await page.getByTestId('repo-error').getByRole('button', { name: 'Thử lại' }).click()
  const note = page.locator('.toast', { hasText: 'Bản trên máy này nhiều kinh nghiệm hơn' })
  await expect(note).toBeVisible()
  await expect.poll(() => state(page)).toMatchObject({ coins: 600, xp: 500 })
  await page.waitForTimeout(4500)
  await expect(note, 'lời báo gộp không tự tắt').toBeVisible()
  await note.getByRole('button', { name: 'Dùng bản máy kia' }).click()
  await expect.poll(() => state(page)).toMatchObject({ coins: 2500, xp: 50 })
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
  // server giữ bản vừa chọn
  await b.reload()
  await expect.poll(() => state(b)).toMatchObject({ booted: true, coins: 2500, xp: 50 })
  await other.close()
})
