import { expect, type Page, test } from '@playwright/test'
import { app, castLine, fightUntilLandable, strikeOnWindow } from './helpers'
import { expectTidy } from './layout'

/**
 * Hồ chia theo cỡ cá (2026-12-03): năm chỗ câu, mỗi thẻ ghi cỡ cá và cần nên dùng; hai hồ dịch vụ mới (Hồ Đầm Sen,
 * Hồ Vực Rồng) vào ca và câu được cá như hồ cũ; cần không hợp hồ chỉ có lời nhắc, không chặn.
 */

/** Người chơi cấp 6, nhiều xu, có cần 25H, dây 2.5, lưỡi số 8 (đang lắp `rod`). */
async function seedAngler(page: Page, rod = 'can_san_khung') {
  await page.addInitScript((rod) => {
    if (localStorage.getItem('can-thu:v1')) return
    localStorage.setItem('can-thu:view', 'office')
    const state = {
      owned: { rods: ['can_tre_36', 'canh_tre', 'can_cung_54', 'can_san_khung'], lines: ['day_10', 'day_25'], floats: ['phao_nano'], hooks: ['luoi_3', 'luoi_8'] },
      equipped: { rod, line: 'day_25', float: 'phao_nano', rig: 'can4_cau2', hook: 'luoi_8' },
    }
    localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 5000, xp: 2000, state } }))
  }, rod)
}

test('màn chọn hồ có sáu chỗ câu (thêm Sông Amazon 2026-12-04), mỗi thẻ ghi cỡ cá và cần nên dùng', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local')
  const cards = page.locator('.loc-row .loc-card')
  await expect(cards).toHaveCount(6)
  await expect(page.locator('.loc-row [data-art]')).toHaveCount(6)
  await expect(page.getByTestId('fit-ho_dong_xanh')).toHaveText('Cá dưới 3 kg · cần dưới 5H')
  await expect(page.getByTestId('fit-ho_dam_sen')).toHaveText('Cá 3–15 kg · cần 5–10H')
  await expect(page.getByTestId('fit-ho_vuc_rong')).toContainText('cần 12–25H')
  await expect(page.getByTestId('fit-ben_song_lang')).toContainText('cần nào cũng được')
  // người mới: hai hồ mới khoá theo cấp
  await expect(page.getByTestId('loc-ho_dam_sen')).toContainText('Mở ở cấp 2')
  await expect(page.getByTestId('loc-ho_vuc_rong')).toContainText('Mở ở cấp 4')
  await expect(page.getByTestId('loc-song_amazon')).toContainText('Mở ở cấp 7')
  // hồ đang chọn: cần đang lắp, hợp thì không nhắc
  await expect(page.getByTestId('pick-rod')).toContainText('Cần tre 3m6 · 3H')
  await expect(page.getByTestId('pick-rod')).not.toHaveClass(/warn/)
  // đổi hồ mấy lần: chỉ một đoạn mô tả (trước đây đoạn cũ không được gỡ, chồng lên nhau)
  for (const id of ['ho_vuc_rong', 'ho_dam_sen', 'ben_song_lang', 'ho_dong_xanh']) await page.getByTestId(`loc-${id}`).click()
  await expect(page.getByTestId('loc-blurb')).toHaveCount(1)
  await expect(page.getByTestId('loc-blurb')).toContainText('Hồ dịch vụ nhỏ ven làng')
})

for (const [locId, name] of [
  ['ho_dam_sen', 'Hồ Đầm Sen'],
  ['ho_vuc_rong', 'Hồ Vực Rồng'],
] as const)
  test(`${name}: vào ca, câu được một con cá đúng cỡ của hồ`, async ({ page }) => {
    test.setTimeout(120_000)
    await seedAngler(page, locId === 'ho_dam_sen' ? 'can_cung_54' : 'can_san_khung')
    await page.goto('/?fast=1&seed=3&store=local')
    await page.getByTestId(`loc-${locId}`).click()
    await expect(page.getByTestId('pick-rod')).not.toHaveClass(/warn/)
    await page.getByTestId('ticket-1').click()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    await expect(page.getByTestId('hud-loc')).toContainText(name)
    for (let tries = 0; tries < 4; tries++) {
      await castLine(page)
      await strikeOnWindow(page, 60_000)
      if ((await app(page).getAttribute('data-phase')) === 'fighting') {
        // cá khủng có khi sổng (lưỡi số 8 chịu tới 25 kg): câu lại
        const landed = await fightUntilLandable(page).then(
          () => true,
          () => false,
        )
        if (landed) break
      }
      // sổng cá: câu tiếp
      await expect(app(page)).toHaveAttribute('data-phase', 'result')
      await page.keyboard.press('KeyE')
    }
    await expect(page.getByTestId('primary')).toHaveText('Vớt')
    await page.keyboard.press('KeyE')
    await expect(page.getByTestId('hud-keepnet')).toHaveText('1')
    const kept = await page.evaluate(() => {
      type St = { keepnet: { weightG: number }[] }
      return (globalThis as unknown as { __canThu: { getState(): St } }).__canThu.getState().keepnet.map((f) => f.weightG)
    })
    const [lo, hi] = locId === 'ho_dam_sen' ? [3000, 15_000] : [15_000, 40_000]
    expect(kept[0]).toBeGreaterThanOrEqual(lo)
    expect(kept[0]).toBeLessThanOrEqual(hi)
  })

test('cần không hợp hồ: nhắc ở màn chọn hồ, lúc vào ca và trong Chuẩn bị → Đồ nghề, nhưng vẫn câu được', async ({ page }) => {
  await seedAngler(page, 'can_tre_36')
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('loc-ho_vuc_rong').click()
  await expect(page.getByTestId('pick-rod')).toHaveClass(/warn/)
  await expect(page.getByTestId('pick-rod')).toContainText('yếu')
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.locator('.toast').filter({ hasText: 'Cần 3H yếu' }).first()).toBeVisible()
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-gear').click()
  await expect(page.getByTestId('rod-fit-note')).toContainText('Cần 3H yếu so với cá ở Hồ Vực Rồng')
  await expect(page.locator('.sheet').getByText('Cần săn cá khủng 7m2 · 25H')).toBeVisible()
})

for (const lang of ['vi', 'en'] as const)
  test.describe(`360 px, ${lang}`, () => {
    test.use({ viewport: { width: 360, height: 740 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    test('thẻ chọn hồ và Đồ nghề có độ H không tràn, không đè nhau', async ({ page }) => {
      await seedAngler(page, 'can_tre_36')
      await page.goto('/?fast=1&seed=3&store=local')
      await page.getByTestId('loc-ho_vuc_rong').click()
      await expect(page.getByTestId('pick-rod')).toBeVisible()
      await expectTidy(page, { apart: ['.loc-row', '.loc-card'] })
      await page.getByTestId('ticket-1').click()
      await expect(app(page)).toHaveAttribute('data-shift', 'on')
      await page.getByTestId('open-tray').click()
      await page.getByTestId('tab-gear').click()
      await expect(page.getByTestId('rod-fit-note')).toBeVisible()
      await expectTidy(page, { apart: ['.sheet .ico-row'] })
    })
  })
