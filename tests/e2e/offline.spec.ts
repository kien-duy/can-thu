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
