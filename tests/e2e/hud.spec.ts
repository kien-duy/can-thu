import { expect, test } from '@playwright/test'
import { app, castLine, enterShift } from './helpers'

test('thanh lực: hiện sẵn lúc chờ quăng, đầy dần khi giữ; thả vội lần đầu thì hiện hình hướng dẫn giữ nút', async ({ page }) => {
  await enterShift(page)
  const primary = page.getByTestId('primary')
  const gauge = page.getByTestId('power-gauge')
  await expect(gauge).toBeVisible()
  await expect(page.getByTestId('cast-coach')).toHaveCount(0)

  // giữ: lực tăng dần, có đoạn đỏ "thả là hỏng" ở đầu thanh
  await primary.hover()
  await page.mouse.down()
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await expect.poll(async () => Number(await primary.getAttribute('data-power'))).toBeGreaterThan(0.3)
  await expect(gauge).toHaveClass(/is-ok/)
  await expect(gauge.locator('.action__gauge-bad')).toBeVisible()
  await page.mouse.up()
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  // quăng được trước khi thả vội: chưa cần hướng dẫn, nhưng cũng chưa đánh dấu là đã hướng dẫn
  await page.getByTestId('primary').click() // nhấc cần (Giật lúc phao chưa ăn = nhấc cần)
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await primary.click() // câu tiếp
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')

  // bấm nhanh như nút thường: hỏng, hiện hình bàn tay giữ nút
  await primary.click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByTestId('hint')).toContainText('Thả vội quá')
  const coach = page.getByTestId('cast-coach')
  await expect(coach).toBeVisible()
  await expect(coach).toContainText('giữ nút')
  await expect(coach.locator('svg')).toBeVisible()

  // quăng được một lần là thôi hướng dẫn, kể cả khi sau đó lại thả vội
  await primary.click() // câu tiếp
  await castLine(page)
  await expect(coach).toHaveCount(0)
  await primary.click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await primary.click()
  await primary.click()
  await expect(page.getByTestId('hint')).toContainText('Thả vội quá')
  await expect(coach).toHaveCount(0)
})

test('nhắc dò đáy: chỉ vào nút Chuẩn bị, thôi nhắc sau khi mở Chuẩn bị; bấm × cũng tắt được', async ({ page }) => {
  await enterShift(page)
  const hint = page.getByTestId('hint')
  const prep = page.getByTestId('open-tray')
  await expect(hint).toContainText('Chưa dò đáy')
  await expect(prep).toHaveAttribute('data-attention', 'on')
  // lời gợi ý lúc chờ đã có trong vùng đọc ẩn: bản trên màn hình ẩn khỏi trình đọc màn hình (không đọc hai lần)
  await expect(hint).toHaveAttribute('aria-hidden', 'true')
  await expect(page.getByTestId('announce')).toContainText('Chưa dò đáy')

  await prep.click()
  await page.keyboard.press('Escape')
  await expect(hint).not.toContainText('Chưa dò đáy')
  await expect(prep).not.toHaveAttribute('data-attention', 'on')
  await expect(page.getByTestId('announce')).not.toContainText('Chưa dò đáy')

  // máy khác (bản lưu trống): tắt bằng nút ×, tải lại trang vẫn tắt
  await page.evaluate(() => localStorage.removeItem('can-thu:tips'))
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(hint).toContainText('Chưa dò đáy')
  await page.getByTestId('sound-tip-off').click()
  await expect(hint).not.toContainText('Chưa dò đáy')
  await expect(prep).not.toHaveAttribute('data-attention', 'on')
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(hint).not.toContainText('Chưa dò đáy')
})

test('dòng dưới nút chính: chip mồi, chip ổ, phím tắt dạng phím; dùng phím vài lần thì phím tắt tự ẩn', async ({ page }) => {
  await enterShift(page)
  await expect(page.getByTestId('bait-chip')).toHaveAttribute('title', /còn \d+ lần móc/)
  await expect(page.getByTestId('chum-level')).toContainText('Ổ: chưa có')
  const keys = page.getByTestId('controls-hint')
  await expect(keys.locator('kbd')).toHaveText(['Space', 'A', 'D', 'E'])
  for (let i = 0; i < 12; i++) await page.keyboard.press('KeyA')
  await expect(keys).toHaveCount(0)
})
