import { expect, type Page, test } from '@playwright/test'
import { castLine, enterShift } from './helpers'
import { expectTidy } from './layout'

/**
 * Mồi sống móc riêng (giun, tôm sống, tép): mua hộp ở Cửa hàng → Nguyên liệu mồi, chọn ở Chuẩn bị → Mồi → "Mồi móc",
 * mỗi lần quăng móc một con, chậu trộn không đổi. Ảnh chụp: đặt SHOTS_DIR (vd. replica/screens/live-bait).
 */
const shots = process.env.SHOTS_DIR

type St = { getState(): { player: { liveStock: Record<string, number>; hookBait: string; bowl: { uses: number } | null } } }
const player = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: St }).__canThu.getState().player)

async function buyWorms(page: Page) {
  await page.getByTestId('open-shop').click()
  await page.getByTestId('tab-bait').click()
  await page.getByTestId('buy-live-giun').click()
  await expect(page.getByTestId('shop-live-giun')).toContainText('20')
  await page.getByTestId('sheet-close').click()
}

async function openBaitTab(page: Page) {
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-bait').click()
  await expect(page.getByTestId('hook-bait')).toBeVisible()
}

test('mua hộp giun, chọn làm mồi móc, quăng một lần thì hộp bớt một con, chậu không đổi', async ({ page }) => {
  await enterShift(page)
  await openBaitTab(page)
  // chưa có hộp: không chọn được giun, có lối sang Cửa hàng
  await expect(page.getByTestId('hook-giun')).toBeDisabled()
  await expect(page.getByTestId('hook-buy')).toBeVisible()
  await page.getByTestId('sheet-close').click()

  await buyWorms(page)
  expect((await player(page)).liveStock.giun).toBe(20)

  await openBaitTab(page)
  await page.getByTestId('hook-giun').click()
  await expect(page.getByTestId('hook-bait')).toHaveAttribute('data-current', 'giun')
  await expect(page.getByTestId('hook-giun')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('sheet-close').click()
  await expect(page.getByTestId('bait-chip')).toHaveAttribute('data-live', 'giun')

  const before = await player(page)
  await castLine(page)
  await expect.poll(async () => (await player(page)).liveStock.giun).toBe(19)
  const after = await player(page)
  expect(after.hookBait).toBe('giun')
  expect(after.bowl?.uses).toBe(before.bowl?.uses)
  await expect(page.getByTestId('bait-chip')).toContainText('19')
})

for (const lang of ['vi', 'en'] as const)
  test.describe(`mồi móc ở 360 px, ${lang}`, () => {
    test.use({ viewport: { width: 360, height: 740 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    test('lựa chọn mồi móc gọn: tên, số còn một dòng, các ô không đè nhau', async ({ page }) => {
      await enterShift(page)
      await buyWorms(page)
      await openBaitTab(page)
      await page.getByTestId('hook-bait').scrollIntoViewIfNeeded()
      await expectTidy(page, { lines: { '.hook-bait__name': 1, '.hook-bait__left': 1, '.hook-bait h3': 1 }, apart: ['.hook-bait__opts', '.hook-bait'] })
      const spill = await page.evaluate(() => {
        const sheet = document.querySelector('.sheet')!.getBoundingClientRect()
        return Math.max(...Array.from(document.querySelectorAll('.hook-bait__opt')).map((b) => b.getBoundingClientRect().right - sheet.right))
      })
      expect(spill).toBeLessThanOrEqual(0)
    })
  })

for (const [w, h] of [
  [390, 844],
  [1280, 800],
] as const)
  test(`ảnh tab Mồi có mồi móc, ${w}×${h} (đặt SHOTS_DIR)`, async ({ page }) => {
    test.skip(!shots, 'chỉ chụp khi có SHOTS_DIR')
    await page.setViewportSize({ width: w, height: h })
    await enterShift(page)
    await buyWorms(page)
    await openBaitTab(page)
    await page.getByTestId('hook-giun').click()
    await page.getByTestId('hook-bait').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${shots}/bait-tab-${w}.png` })
    await page.getByTestId('sheet-close').click()
    await page.getByTestId('open-shop').click()
    await page.getByTestId('tab-bait').click()
    await page.getByTestId('shop-live').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${shots}/shop-live-${w}.png` })
  })
