import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift } from './helpers'

/** Giật lúc cá mới rỉa thử (trước cửa sổ giật): lượt cắn bị lỡ vì giật sớm. */
async function strikeWhileNibbling(page: Page) {
  const r = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        type Bite = { empty?: boolean; nibbleStart: number; strikeOpen: number }
        const store = (globalThis as unknown as { __canThu?: { getState(): { game: { phase: string; bite?: Bite } } } }).__canThu
        if (!store) return resolve('không có móc test: mở trang với ?fast=1')
        const started = Date.now()
        const timer = setInterval(() => {
          const { game } = store.getState()
          const b = game.bite
          const now = Date.now()
          if (b && !b.empty && game.phase === 'waiting' && now >= b.nibbleStart + 60 && now <= b.strikeOpen - 60) {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }))
            clearInterval(timer)
            resolve('ok')
          } else if (game.phase === 'result' || b?.empty || now - started > 30_000) {
            clearInterval(timer)
            resolve(`không giật sớm được (pha ${game.phase}${b?.empty ? ', mồi rã trước khi cá tới' : ''})`)
          }
        }, 20)
      }),
  )
  if (r !== 'ok') throw new Error(r)
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
}

test('hết ca: có cá cắn mà giật sớm thì nói lỡ vì giật sớm, không nói "cá không ăn"', async ({ page }) => {
  test.setTimeout(90_000)
  await enterShift(page)
  await castLine(page)
  await strikeWhileNibbling(page)
  await expect(page.getByText(/Sớm quá/).first()).toBeVisible()

  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
  await expect(page.getByTestId('shift-verdict')).toContainText('Có 1 lượt cá cắn')
  await expect(page.getByTestId('shift-verdict')).toContainText('giật sớm')
  await expect(page.getByTestId('shift-verdict')).not.toContainText('không ăn')
  await expect(page.getByTestId('shift-stats')).toHaveText('Lượt cá cắn 1 · giật dính 0 · lỡ 1')
  await page.screenshot({ path: 'test-results/shift-summary-missed.png' })

  // tải lại trang giữa lúc tổng kết: số liệu của ca vẫn còn
  await page.reload()
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(page.getByTestId('shift-stats')).toHaveText('Lượt cá cắn 1 · giật dính 0 · lỡ 1')
})

test('hết ca không quăng lần nào: nói cá không ăn, bảng số liệu toàn 0', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(page.getByTestId('shift-verdict')).toContainText('cá không ăn')
  await expect(page.getByTestId('shift-stats')).toHaveText('Lượt cá cắn 0 · giật dính 0 · lỡ 0')
})

test('20:14 tối một ngày nắng: màn chọn chỗ báo "Trời quang", không báo "Nắng"', async ({ page }) => {
  const at = new Date(2026, 10, 30, 20, 14).getTime() // giờ địa phương của trình duyệt = giờ máy chạy test
  await page.clock.install({ time: at })
  await page.clock.pauseAt(at)
  await page.goto('/?fast=1&seed=3&store=local')
  const today = page.getByText(/Hôm nay ở đây:/)
  await expect(today).toBeVisible()
  await expect(today).not.toContainText('Nắng')
  await expect(today).toContainText('Trời quang') // 2026-11-30 ở Hồ Đồng Xanh là ngày nắng (weatherFor theo ngày)
  await page.screenshot({ path: 'test-results/picker-evening.png' })
})
