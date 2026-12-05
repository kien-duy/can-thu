import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'
import species from '../../content/species.json' with { type: 'json' }

/** số loài trong sổ tay (thêm loài thì không phải sửa test) */
const SPECIES_COUNT = species.length

/**
 * Hình minh hoạ: ảnh bìa chỗ câu, thẻ "Câu được!", hình cá và bóng mờ trong sổ tay.
 * ART_SHOTS=<thư mục> thì chụp thêm ảnh để xem bằng mắt (màn chọn hồ, hover, sổ tay, thẻ câu được cá).
 */
const SHOTS = process.env.ART_SHOTS
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

async function landOne(page: Page) {
  // sau một lượt (pha result) bấm nút chính một lần để về "sẵn sàng" rồi mới quăng
  if ((await app(page).getAttribute('data-phase')) === 'result') {
    await page.getByTestId('primary').click()
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  }
  await castLine(page)
  await expect(app(page)).toHaveAttribute('data-wait', 'nibbling', { timeout: 20_000 })
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
}

// chụp ảnh thì thêm cỡ điện thoại; chạy thường (CI) chỉ cỡ máy bàn cho nhanh
const SIZES = SHOTS ? [{ width: 1280, height: 800 }, { width: 375, height: 812 }] : [{ width: 1280, height: 800 }]
for (const viewport of SIZES)
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

  test('màn chọn hồ: mỗi hồ có ảnh bìa riêng, hồ khoá có ổ khoá, mô tả rút gọn', async ({ page }) => {
    await page.goto('/?fast=1&seed=3&store=local')
    const picker = page.getByRole('dialog', { name: 'Hôm nay câu ở đâu?' })
    await expect(picker).toBeVisible()
    for (const [id, art] of [
      ['ho_dong_xanh', 'fee_pond'],
      ['ben_song_lang', 'river'],
      ['ho_nui_may', 'mountain'],
    ] as const) {
      await expect(page.getByTestId(`loc-${id}`).locator(`svg[data-art=${art}]`)).toHaveAttribute('role', 'img')
    }
    // người mới cấp 1: sông (cấp 2) và hồ núi (cấp 4) đang khoá
    await expect(page.getByTestId('loc-ho_nui_may').locator('.art-lock')).toHaveCount(1)
    await expect(page.getByTestId('loc-ho_dong_xanh').locator('.art-lock')).toHaveCount(0)
    // mô tả: câu đầu hiện, phần còn lại sau nút "thêm"
    const blurb = page.getByTestId('loc-blurb')
    await shot(page, `picker-${page.viewportSize()!.width}`)
    await expect(blurb).not.toContainText('dưới 5H')
    await blurb.getByRole('button', { name: /Đọc thêm/ }).click()
    await expect(blurb).toContainText('dưới 5H')
    await page.getByTestId('loc-ho_dong_xanh').hover()
    await page.waitForTimeout(900)
    await shot(page, `picker-hover-${page.viewportSize()!.width}`)
  })

  test('câu được cá: thẻ "Câu được!" có hình, tên, cân nặng, nhãn loài mới; không chặn lần quăng sau', async ({ page }) => {
    test.setTimeout(120_000)
    await enterShift(page)
    await page.getByTestId('open-handbook').click()
    await expect(page.locator('[data-caught="no"] .art-fish--shadow')).toHaveCount(SPECIES_COUNT)
    // bậc hiếm hiện cả khi chưa câu; huyền thoại chưa câu có gợi ý điều kiện săn
    await expect(page.getByTestId('species-chinh_hoa').getByTestId('rarity')).toHaveText('Hiếm')
    await expect(page.getByTestId('species-anh_vu').getByTestId('rarity')).toHaveText('Huyền thoại')
    await expect(page.getByTestId('hint-anh_vu')).toContainText('Gợi ý: Sáng sớm')
    await expect(page.getByTestId('species-ro_phi_den').getByTestId('rarity')).toHaveCount(0)
    await shot(page, `handbook-before-${page.viewportSize()!.width}`)
    await page.getByRole('button', { name: /Đóng sổ tay/i }).click()

    await landOne(page)
    const card = page.getByTestId('catch-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Câu được!')
    await expect(card).toContainText(/kg · vào rọng/)
    await expect(card).toHaveAttribute('data-new', 'yes')
    await expect(card.getByTestId('catch-new')).toContainText('Loài mới!')
    const species = await card.getAttribute('data-species')
    await expect(card.getByRole('img', { name: /^Hình cá / })).toBeVisible()
    // thẻ đọc được bằng trình đọc màn hình (vùng aria-live)
    await expect(page.locator('.art-catch-live')).toHaveAttribute('aria-live', 'polite')
    // không che nút chính
    const overlap = await page.evaluate(() => {
      const a = document.querySelector('[data-testid=catch-card]')!.getBoundingClientRect()
      const b = document.querySelector('[data-testid=primary]')!.getBoundingClientRect()
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    })
    expect(overlap, 'thẻ câu được cá che nút chính').toBe(false)
    await page.waitForTimeout(700)
    await shot(page, `catch-card-${page.viewportSize()!.width}`)

    // sổ tay: loài vừa câu hiện hình cá, còn lại vẫn là bóng mờ
    await page.getByTestId('open-handbook').click()
    await expect(page.getByTestId(`species-${species}`).getByRole('img', { name: /^Hình cá / })).toBeVisible()
    await expect(page.locator('[data-caught="no"] .art-fish--shadow')).toHaveCount(SPECIES_COUNT - 1)
    await page.getByTestId(`species-${species}`).evaluate((el) => {
      el.scrollIntoView({ block: 'start' })
      el.closest('.sheet')?.scrollBy(0, -72)
    })
    await shot(page, `handbook-after-${page.viewportSize()!.width}`)
    await page.getByRole('button', { name: /Đóng sổ tay/i }).click()

    // quăng tiếp ngay khi thẻ còn hiện: nút chính vẫn bấm được (về "sẵn sàng" rồi quăng), thẻ tự ẩn
    await page.getByTestId('primary').click()
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
    await expect(card).toBeVisible()
    await castLine(page)
    await expect(card).toHaveCount(0)
  })

  test('thẻ câu được cá: bấm để đóng, con thứ hai cùng loài không còn nhãn loài mới', async ({ page }) => {
    test.setTimeout(150_000)
    await enterShift(page)
    await landOne(page)
    const card = page.getByTestId('catch-card')
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Đóng thẻ câu được cá' }).click()
    await expect(card).toHaveCount(0)
    const first = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { catchCard?: { speciesId: string } } } }).__canThu.getState().catchCard?.speciesId)
    await landOne(page)
    await expect(card).toBeVisible()
    if ((await card.getAttribute('data-species')) === first) await expect(card).toHaveAttribute('data-new', 'no')
  })
  })

test.describe('điện thoại', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  test('nút đóng thẻ "Câu được!" đủ 44 px', async ({ page }) => {
    await enterShift(page)
    await page.evaluate(() =>
      (globalThis as unknown as { __canThu: { setState(p: object): void } }).__canThu.setState({ catchCard: { id: 9_999, speciesId: 'chep', weightG: 1_850, isNew: true, isRecord: false } }),
    )
    const close = page.getByTestId('catch-card').getByRole('button', { name: 'Đóng thẻ câu được cá' })
    await expect(close).toBeVisible()
    // cỡ khung (offset*), không tính lúc thẻ đang phóng to vào màn
    const [w, h] = await close.evaluate((el: HTMLElement) => [el.offsetWidth, el.offsetHeight])
    expect(Math.min(w, h)).toBeGreaterThanOrEqual(44)
  })
})
