import { expect, test } from '@playwright/test'
import { app, enterShift } from './helpers'

/**
 * Đường dẫn tới bảng (src/game/route.ts, src/ui/router.ts) và ngăn bảng: mở thẳng bảng từ liên kết, URL theo bảng
 * đang mở, nút Back của trình duyệt đóng bảng trên cùng, bảng mở chồng thì đóng là về bảng dưới.
 */

const hash = (page: import('@playwright/test').Page) => page.evaluate(() => location.hash)

test('mở game bằng #shop/looks: Cửa hàng ở thẻ Trang trí; Back đóng bảng, vẫn ở trong game', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local#shop/looks')
  await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toBeVisible()
  await expect(page.getByTestId('tab-looks')).toHaveAttribute('aria-selected', 'true')
  expect(await hash(page)).toBe('#shop/looks')
  // đổi thẻ: URL theo
  await page.getByTestId('tab-bait').click()
  await expect.poll(() => hash(page)).toBe('#shop/bait')
  await page.goBack()
  await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toHaveCount(0)
  await expect.poll(() => hash(page)).toBe('')
  // vẫn là trang game (không rời trang): màn chọn hồ còn đó
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  // Forward mở lại
  await page.goForward()
  await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toBeVisible()
})

test('Chuẩn bị → "Mua mồi sống" mở Cửa hàng chồng lên; Đóng, Esc, Back đều về Chuẩn bị đúng thẻ', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-bait').click()
  await expect.poll(() => hash(page)).toBe('#tray/bait')
  const tray = page.getByRole('dialog', { name: 'Chuẩn bị' })
  const shop = page.getByRole('dialog', { name: 'Cửa hàng' })

  // nút Đóng của Cửa hàng: về Chuẩn bị, vẫn ở thẻ Mồi
  await page.getByTestId('hook-buy').click()
  await expect(shop).toBeVisible()
  await expect(page.getByTestId('tab-bait')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => hash(page)).toBe('#shop/bait')
  await page.getByTestId('sheet-close').click()
  await expect(tray).toBeVisible()
  await expect(page.getByTestId('tab-bait')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => hash(page)).toBe('#tray/bait')

  // Esc: như nút Đóng
  await page.getByTestId('hook-buy').click()
  await expect(shop).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tray).toBeVisible()
  await expect.poll(() => hash(page)).toBe('#tray/bait')

  // nút Back của trình duyệt
  await page.getByTestId('hook-buy').click()
  await expect(shop).toBeVisible()
  await page.goBack()
  await expect(tray).toBeVisible()
  await expect(shop).toHaveCount(0)
  await expect.poll(() => hash(page)).toBe('#tray/bait')

  // Back lần nữa: đóng Chuẩn bị, về bờ câu (ca vẫn mở)
  await page.goBack()
  await expect(tray).toHaveCount(0)
  await expect.poll(() => hash(page)).toBe('')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  // đóng hẳn rồi: mở lại là thẻ mặc định
  await page.getByTestId('open-tray').click()
  await expect(page.getByTestId('tab-rig')).toHaveAttribute('aria-selected', 'true')
})

test('trả về từ Google (/?google=...#<bảng>): báo kết quả và mở lại đúng bảng; #checkout/... chưa mở gì', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local&google=cancelled#tray/gear')
  await expect(page.getByText('Đã huỷ', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Chuẩn bị' })).toBeVisible()
  await expect(page.getByTestId('tab-gear')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => page.evaluate(() => location.search)).not.toContain('google')
  await page.goto('/?fast=1&seed=3&store=local#checkout/ord_1')
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await page.waitForTimeout(300)
  await expect(page.locator('.sheet')).toHaveCount(0)
})
