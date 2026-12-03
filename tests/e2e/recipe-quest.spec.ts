import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Nhiệm vụ bài mồi. Bộ nhiệm vụ ngày tất định theo ngày: 18/12/2026 (cấp 1) có "bai_ro_phi" cần 2 con rô phi đen ở
 * Hồ Đồng Xanh; seed=12 lúc 10 giờ hôm đó lên rô phi đen (seed=7 đổi sang mè vinh từ khi Hồ Đồng Xanh có loài mới, 2026-12-03). Ảnh chụp: đặt SHOTS_DIR để lưu ra chỗ khác.
 */
const DAY = new Date(2026, 11, 18, 10, 0)
const shots = process.env.SHOTS_DIR

async function openQuests(page: Page) {
  await page.getByTestId('open-quests').click()
  const dlg = page.getByRole('dialog', { name: 'Nhiệm vụ' })
  await expect(dlg).toBeVisible()
  return dlg
}

test('nhiệm vụ bài mồi: thẻ có nguyên liệu, cá, hồ; "Trộn bài này" mở Chuẩn bị; câu đúng loài bằng đúng bài thì tiến độ tăng', async ({ page }, info) => {
  test.setTimeout(120_000)
  await page.clock.install({ time: DAY })
  await enterShift(page, '/?fast=1&seed=12&store=local')
  let dlg = await openQuests(page)
  const card = dlg.getByTestId('quest-bai_ro_phi')
  await expect(card).toContainText('Trộn bài Rô phi (tanh, hơi chua) rồi câu được 2 con rô phi đen ở Hồ Đồng Xanh')
  await expect(card.getByTestId('quest-ratio-bai_ro_phi')).toHaveAttribute('aria-label', 'Tỉ lệ (muỗng): 4 bột nền : 3 bột tôm : 1 tinh chua : 1 cám gạo rang')
  await expect(card.getByRole('img', { name: 'Hình Rô phi đen' })).toBeVisible()
  await expect(card.getByText('Ở Hồ Đồng Xanh', { exact: true })).toBeVisible()
  await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  // chậu người mới trộn sẵn đúng bài rô phi
  await expect(card.getByTestId('quest-bowl-on')).toBeVisible()
  if (shots) await page.screenshot({ path: `${shots}/quests-desktop.png` })

  await card.getByTestId('quest-mix').click()
  await expect(page.getByRole('dialog', { name: 'Chuẩn bị' })).toBeVisible()
  expect(await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { recipeRequest?: { recipeId: string } } } }).__canThu.getState().recipeRequest?.recipeId)).toBe('ro_phi')
  // mở thẳng tab Mồi, đúng bài được chọn sẵn; chậu người mới đã là bài này nên giữ nguyên, không trộn lại
  await expect(page.getByRole('tab', { name: 'Mồi' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('recipe-row-ro_phi')).toHaveAttribute('data-picked', 'true')
  await expect(page.getByTestId('bowl')).toContainText('còn 40 lần móc')
  await page.getByTestId('sheet-close').click()

  await castLine(page)
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  const caught = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { keepnet: { speciesId: string; bait: { recipe?: string } }[] } } }).__canThu.getState().keepnet.at(-1))
  expect(caught).toMatchObject({ speciesId: 'ro_phi_den', bait: { recipe: 'ro_phi' } })
  await page.getByRole('button', { name: /Đóng thẻ câu được cá/ }).click()

  dlg = await openQuests(page)
  await expect(dlg.getByTestId('quest-bai_ro_phi').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  info.annotations.push({ type: 'cá', description: caught?.speciesId ?? '' })
})

test('nhiệm vụ bài mồi: thiếu nguyên liệu thì ghi thiếu gì, nút dẫn tới Cửa hàng thẻ Nguyên liệu mồi', async ({ page }) => {
  await page.clock.install({ time: DAY })
  await page.addInitScript(() => {
    if (localStorage.getItem('can-thu:v1')) return
    localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 500, xp: 0, state: { stock: { bot_nen: 4, bot_tom: 1, tinh_chua: 1 } } } }))
  })
  await enterShift(page)
  const dlg = await openQuests(page)
  const card = dlg.getByTestId('quest-bai_ro_phi')
  await expect(card.getByTestId('quest-missing')).toHaveText('Thiếu: 2 muỗng bột tôm, 1 muỗng cám gạo rang')
  await expect(card.getByTestId('quest-mix')).toHaveCount(0)
  await card.getByTestId('quest-to-shop').click()
  await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Nguyên liệu mồi' })).toHaveAttribute('aria-selected', 'true')
})

test('nhiệm vụ bài mồi vừa màn hình điện thoại', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.clock.install({ time: DAY })
  await enterShift(page)
  const dlg = await openQuests(page)
  const card = dlg.getByTestId('quest-bai_ro_phi')
  await card.scrollIntoViewIfNeeded()
  const box = (await card.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
  const btn = (await card.getByTestId('quest-mix').boundingBox())!
  expect(btn.height).toBeGreaterThanOrEqual(44)
  if (shots) await page.screenshot({ path: `${shots}/quests-mobile.png` })
})
