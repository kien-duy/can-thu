import { expect, test } from '@playwright/test'
import { app } from './helpers'
import { expectTidy } from './layout'

/**
 * Chỉ xem đồ (góp ý 2026-12-04): mở game là màn chọn hồ, nhưng người chơi chỉ muốn xem đồ nghề, tiền, nhiệm vụ,
 * bảng xếp hạng thì đóng được màn chọn hồ mà không mua vé; nút "Chọn hồ câu" mở lại.
 */
test('chỉ xem đồ: đóng màn chọn hồ không mất xu, mở cửa hàng, sổ tay, bảng xếp hạng; "Chọn hồ câu" mở lại', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local')
  const picker = page.getByRole('dialog', { name: 'Hôm nay câu ở đâu?' })
  await expect(picker).toBeVisible()
  const coins = await page.getByTestId('coins').textContent()

  await page.getByTestId('picker-browse').click()
  await expect(picker).toHaveCount(0)
  await expect(app(page)).toHaveAttribute('data-shift', 'none')
  await expect(page.getByTestId('browse-note')).toBeVisible()
  // không có nút câu khi chưa vào ca; Space không quăng
  await expect(page.getByTestId('primary')).toHaveCount(0)
  await page.keyboard.press('Space')
  await expect(app(page)).toHaveAttribute('data-shift', 'none')

  // các nút trên dùng được
  await page.getByTestId('open-shop').click()
  await expect(page.getByTestId('sheet-close')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('open-handbook').click()
  await expect(page.getByTestId('sheet-close')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('more').click()
  await page.getByTestId('open-leaderboard').click()
  // ?store=local không có server: bảng báo cần server (vẫn mở được)
  await expect(page.getByTestId('board-needs-server')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('browse-note')).toBeVisible()

  // mở lại màn chọn hồ: số xu không đổi
  await page.getByTestId('browse-go').click()
  await expect(picker).toBeVisible()
  await expect(page.getByTestId('coins')).toHaveText(coins!)
  // Esc cũng đóng màn chọn hồ để xem đồ
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await page.getByTestId('browse-go').click()
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('browse-note')).toHaveCount(0)
})

test.describe('chỉ xem đồ ở 360 px', () => {
  test.use({ viewport: { width: 360, height: 740 } })
  test('dòng "Chỉ xem đồ" và thanh "Chọn hồ câu" gọn, không đè', async ({ page }) => {
    await page.goto('/?fast=1&seed=3&store=local')
    await expect(page.getByTestId('picker-browse')).toBeVisible()
    await page.getByTestId('picker-browse').click()
    await expect(page.getByTestId('browse-go')).toBeVisible()
    await expectTidy(page, { lines: { '.action--browse .action__button': 1 }, apart: ['.action--browse', '.topbar'] })
  })
})
