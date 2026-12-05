import { expect, type Page, test } from '@playwright/test'
import { enterShift } from './helpers'

/**
 * Cửa hàng (issue #9, #10, #7, #19): món đắt hỏi lại, món rẻ mua ngay kèm "Hoàn tác"; thiếu xu vẫn bấm được và nói
 * thiếu bao nhiêu; thử đồ trang trí không mua; đếm đã có theo ô.
 */
type St = { getState(): { player: { coins: number; liveStock: Record<string, number>; cosmetics: { owned: string[]; equipped: Record<string, string> } } } }
const player = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: St }).__canThu.getState().player)

test('món rẻ mua ngay, "Hoàn tác" trong thông báo trả lại đúng số xu và hộp mồi', async ({ page }) => {
  await enterShift(page)
  const before = await player(page)
  await page.getByTestId('open-shop').click()
  await page.getByTestId('tab-bait').click()
  await page.getByTestId('buy-live-giun').click()
  await expect(page.getByTestId('confirm-buy')).toHaveCount(0)
  await expect(page.getByTestId('shop-live-giun')).toContainText('20')
  await page.getByTestId('toast-action').filter({ hasText: 'Hoàn tác' }).click()
  await expect(page.getByTestId('shop-live-giun')).toContainText('0')
  const after = await player(page)
  expect(after.coins).toBe(before.coins)
  expect(after.liveStock.giun ?? 0).toBe(0)
})

test('món đắt hỏi lại; Esc chỉ đóng bảng hỏi, Cửa hàng vẫn mở', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-shop').click()
  await page.getByTestId('tab-looks').click()
  await page.getByTestId('cosmetic-buy-o_xanh').click()
  await expect(page.getByTestId('confirm-buy')).toBeVisible()
  await expect(page.getByTestId('confirm-price')).toHaveText('250 xu')
  await expect(page.getByTestId('confirm-buy').getByRole('heading')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('confirm-buy')).toHaveCount(0)
  await expect(page.getByTestId('tab-looks')).toBeVisible()
  expect((await player(page)).cosmetics.owned).toEqual([])
})
