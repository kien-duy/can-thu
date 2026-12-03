import { expect, test } from '@playwright/test'

// Bảng giá cá ở màn chọn chỗ câu: người mới chưa câu được loài nào nên mọi dòng chỉ có tên và bóng đen, không lộ giá;
// đổi hồ thì bảng đổi theo loài của hồ đó. Số liệu (giá, kinh nghiệm) có unit test ở src/game/keepnet.test.ts.
test('màn chọn chỗ câu có bảng giá cá, loài chưa câu chỉ có tên và bóng đen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/?fast=1&seed=3&store=local')
  const list = page.getByTestId('price-list')
  await expect(list).toBeVisible()
  await expect(list.getByRole('heading')).toHaveText('Giá cá ở đây')
  const rows = list.locator('tbody tr')
  await expect(rows).toHaveCount(13) // Hồ Đồng Xanh: 13 loài (trắm cỏ, mè hoa sang Hồ Đầm Sen; thêm lóc, trê, mè vinh, tra, tai tượng nhỏ; hồng vỹ sang Vực Rồng, 2026-12-03)
  await expect(list.locator('tbody tr[data-known="yes"]')).toHaveCount(0)
  await expect(rows.first().locator('td').first()).toHaveText('?')
  await expect(rows.first().locator('.art-fish--shadow')).toHaveCount(1)
  // bảng nằm gọn trong khung 375 px, không cuộn ngang
  const box = await list.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(375)

  await page.getByTestId('loc-ben_song_lang').click()
  await expect(list.locator('[data-testid="price-chien"]')).toBeVisible()
})
