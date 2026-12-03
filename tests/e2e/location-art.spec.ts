import { expect, test } from '@playwright/test'

/** Ảnh bìa chỗ câu theo giờ trong ngày: đồng hồ trang đặt về 21:30 (giờ máy chạy test) thì cả năm tranh vẽ cảnh đêm. */
test('ảnh bìa chỗ câu lúc 21:30 là cảnh đêm, lúc 9:00 là ban ngày', async ({ page }) => {
  const at = (h: number, m: number) => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    d.setHours(h, m, 0, 0)
    return d.getTime()
  }
  await page.clock.install({ time: at(21, 30) })
  await page.goto('/?fast=1&seed=3&store=local')
  const art = page.locator('.loc-row [data-art]')
  await expect(art).toHaveCount(5)
  for (const a of await art.all()) await expect(a).toHaveAttribute('data-art-time', 'night')

  await page.clock.setSystemTime(at(9, 0))
  await page.reload()
  for (const a of await art.all()) await expect(a).toHaveAttribute('data-art-time', 'day')
})
