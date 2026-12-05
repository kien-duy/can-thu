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

test('thiếu xu: nút giá vẫn bấm được, nói thiếu bao nhiêu và có đường tới Nhiệm vụ', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-shop').click()
  // có 475 xu (500 − vé 25): mua ô xanh 250 xu còn 225, ô cam 250 xu thì thiếu 25
  await page.getByTestId('tab-looks').click()
  await page.getByTestId('cosmetic-buy-o_xanh').click()
  await page.getByTestId('confirm-buy-yes').click()
  const buy = page.getByTestId('cosmetic-buy-o_cam')
  await expect(buy).toBeEnabled()
  await buy.click()
  await expect(page.getByTestId('confirm-buy')).toHaveCount(0)
  await expect(page.getByText('Thiếu 25 xu.', { exact: false })).toBeVisible()
  await page.getByTestId('toast-action').filter({ hasText: 'Xem nhiệm vụ' }).click()
  await expect(page.getByRole('heading', { name: 'Nhiệm vụ' })).toBeVisible()
  expect((await player(page)).coins).toBe(225)
})

test('thử đồ trang trí: mặc thử không mua, không lưu; bỏ thử thì về hình cũ; mua từ thanh "Đang thử"', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-shop').click()
  await page.getByTestId('tab-looks').click()
  // ảnh trong danh sách ≥ 64 px để phân biệt hoạ tiết phao
  const art = page.getByTestId('cosmetic-phao_keo_ngot').locator('.ico-tile')
  expect((await art.boundingBox())!.width).toBeGreaterThanOrEqual(64)
  await page.getByTestId('cosmetic-try-phao_keo_ngot').click()
  await expect(page.getByTestId('try-bar')).toBeVisible()
  await expect(page.getByTestId('try-bar').getByRole('heading')).toHaveText('Đang thử · Phao kẹo bông')
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_keo_ngot')
  expect((await player(page)).cosmetics).toEqual({ owned: [], equipped: {} })
  // bỏ thử: hình về mặc định, bảng mở lại, focus về dòng món vừa thử
  await page.getByTestId('try-end').click()
  await expect(page.getByTestId('try-bar')).toHaveCount(0)
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'mac_dinh')
  await expect(page.getByTestId('cosmetic-try-phao_keo_ngot')).toBeFocused()
  // thử rồi mua ngay trên thanh
  await page.getByTestId('cosmetic-try-phao_keo_ngot').click()
  await page.getByTestId('try-buy').click()
  await page.getByTestId('confirm-buy-yes').click()
  await expect(page.getByTestId('try-bar')).toHaveCount(0)
  await expect(page.getByTestId('cosmetic-on-phao_keo_ngot')).toBeVisible()
  expect((await player(page)).cosmetics.equipped.float).toBe('phao_keo_ngot')
  // thử rồi đóng Cửa hàng (Esc trên thanh chỉ bỏ thử; đóng hẳn thì hình về đồ đang dùng)
  await page.getByTestId('cosmetic-try-phao_tim_chieu').click()
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_tim_chieu')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('try-bar')).toHaveCount(0)
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_keo_ngot')
  await expect(page.getByTestId('tab-looks')).toBeVisible()
})
