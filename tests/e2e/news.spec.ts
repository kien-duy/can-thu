import { expect, type Page, test } from '@playwright/test'
import { app, officeView } from './helpers'
import { expectTidy } from './layout'

/**
 * Báo Chợ Cá (src/ui/NewsPaper.tsx, src/game/news.ts). Tin tất định theo ngày: 11/12/2026 (thứ Sáu, số 131) có ba tin,
 * quán cơm niêu gom rô đồng (+30 %), thương lái gom chép (+25 %), siêu thị gom rô phi (+25 %). Ở Hồ Đồng Xanh chép
 * 30 → 38 xu/kg, rô phi đen 18 → 23 xu/kg. Ảnh chụp: đặt NEWS_SHOTS=thư mục để lưu (replica/screens/news/).
 */
const DAY = new Date(2026, 11, 11, 9, 0)
const shots = process.env.NEWS_SHOTS

/**
 * Người chơi đã câu được chép và rô phi đen (sổ tay biết giá), chưa đọc báo hôm nay. playwright.config.ts đặt sẵn
 * "đã đọc tới năm 9999" cho mọi test; ở đây xoá một lần đầu (tải lại trang thì giữ, như người chơi thật).
 */
async function seed(page: Page, catches = true) {
  await page.addInitScript((withCatches) => {
    if (sessionStorage.getItem('e2e-news-seeded')) return
    sessionStorage.setItem('e2e-news-seeded', '1')
    localStorage.removeItem('can-thu:news-seen')
    const now = Date.now()
    const fish = (id: string, speciesId: string, weightG: number) => ({ id, sessionId: 'old', speciesId, locationId: 'ho_dong_xanh', weightG, caughtAt: now - 86_400_000, localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'sold' })
    localStorage.setItem(
      'can-thu:v1',
      JSON.stringify({
        sessions: [],
        catches: withCatches ? [fish('a', 'chep', 1500), fish('b', 'ro_phi_den', 400)] : [],
        player: { version: 1, coins: 500, xp: 0, state: {} },
      }),
    )
  }, catches)
}

const paper = (page: Page) => page.getByRole('dialog', { name: /Báo Chợ Cá|Fish Market News/ })

test('báo tự mở một lần mỗi ngày; đóng rồi tải lại không mở nữa; mở lại được từ màn chọn chỗ', async ({ page }) => {
  await page.clock.install({ time: DAY })
  await seed(page)
  await page.goto('/?fast=1&seed=3&store=local')
  const p = paper(page)
  await expect(p).toBeVisible()
  await expect(p.getByTestId('news-issue')).toHaveText('Số 131 · thứ Sáu 11/12/2026')
  await expect(p.getByRole('heading', { level: 3 })).toHaveCount(3)
  await expect(p.getByTestId('news-tq_gom_chep')).toContainText('Thương lái Trung Quốc gom chép')
  await expect(p.getByTestId('news-chip-chep')).toHaveText('▲ Chép: Giá lên 25 %')
  await expect(p.getByTestId('news-tq_gom_chep').locator('img.art-fish')).toBeVisible()
  // focus ở trong hộp thoại; màn chọn chỗ phía sau không nhận Tab
  await expect(p.getByRole('heading', { level: 2 })).toBeFocused()
  await expect(page.locator('.overlay').first()).toHaveAttribute('inert', '')

  await p.getByTestId('news-close').click()
  await expect(p).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(paper(page)).toHaveCount(0)

  // mở lại từ màn chọn chỗ bằng bàn phím (Safari không đưa focus vào nút khi bấm chuột); Esc đóng, focus về nút
  await page.getByTestId('picker-news').focus()
  await page.keyboard.press('Enter')
  await expect(paper(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(paper(page)).toHaveCount(0)
  await expect(page.getByTestId('picker-news')).toBeFocused()
})

test('người mới chưa câu được con nào: báo không tự mở', async ({ page }) => {
  await page.clock.install({ time: DAY })
  await seed(page, false)
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(paper(page)).toHaveCount(0)
})

test('loài có tin lên giá: "Giá cá ở đây" hiện giá đã lên, có mũi tên', async ({ page }) => {
  await page.clock.install({ time: DAY })
  await seed(page)
  await page.goto('/?fast=1&seed=3&store=local')
  await paper(page).getByTestId('news-close').click()
  const chep = page.getByTestId('price-chep')
  await expect(chep).toHaveAttribute('data-news', 'up')
  await expect(chep.locator('td').first()).toContainText('38 xu/kg')
  await expect(chep.getByRole('img', { name: 'Giá lên 25 %' })).toBeVisible()
  await expect(page.getByTestId('price-ro_phi_den').locator('td').first()).toContainText('23 xu/kg')
  // loài không có tin: giá như bảng giá, không mũi tên
  await expect(page.getByTestId('price-dieu_hong')).not.toHaveAttribute('data-news', /./)
})

test('trong ca: mở báo từ menu Thêm', async ({ page }) => {
  // CI webkit vẽ 3D bằng CPU: vào ca có vịt, kẻ trộm, cảnh nặng, có lúc quá 30 s (run 47051643559)
  test.setTimeout(90_000)
  await page.clock.install({ time: DAY })
  await seed(page)
  await officeView(page)
  await page.goto('/?fast=1&seed=3&store=local')
  await paper(page).getByTestId('news-close').click()
  // vé dài nhất: ở ?fast=1 vé 1 giờ chỉ ~30 s thật, CI webkit chậm thì vé hết trước khi bấm "…" (run 47056950858)
  await page.getByTestId('ticket-4').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await page.getByTestId('more').click()
  await page.getByTestId('open-news').click()
  await expect(paper(page)).toBeVisible()
  await expect(paper(page).getByTestId('news-issue')).toContainText('11/12/2026')
  await paper(page).getByTestId('news-close').click()
  await expect(paper(page)).toHaveCount(0)
})

for (const lang of ['vi', 'en'] as const)
  test.describe(`báo ở 360 px, ${lang}`, () => {
    test.use({ viewport: { width: 360, height: 740 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    test('chữ không gãy, không đè; tờ báo nằm gọn trong khung', async ({ page }) => {
      await page.clock.install({ time: DAY })
      await seed(page)
      await page.goto('/?fast=1&seed=3&store=local')
      const p = paper(page)
      await expect(p).toBeVisible()
      if (lang === 'en') await expect(p.getByTestId('news-issue')).toHaveText('No. 131 · Friday 11/12/2026')
      // đợi tờ báo trượt vào xong (styles/news.css news-in) rồi mới đo
      await p.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)))
      await expectTidy(page, {
        lines: { '.news__title': 1, '.news__issue': 1, '.news__kicker': 1, '.news__chip': 1, '.news__close': 1 },
        apart: ['.news__mast', '.news__effect', '.news__foot', '.news__cols'],
      })
      const box = (await p.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      // bảng giá với nút "Báo hôm nay" cạnh tiêu đề
      await p.getByTestId('news-close').click()
      await page.getByTestId('price-list').scrollIntoViewIfNeeded()
      await expectTidy(page, { lines: { '.price-list__head > *': 1, '.price-list td': 1 }, apart: ['.price-list__head'] })
    })
  })

if (shots)
  for (const scheme of ['light', 'dark'] as const)
    for (const [name, vp] of [
      ['375', { width: 375, height: 812 }],
      ['1280', { width: 1280, height: 800 }],
    ] as const)
      test(`ảnh báo ${name} ${scheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme })
        await page.setViewportSize(vp)
        await page.clock.install({ time: DAY })
        await seed(page)
        await page.goto('/?fast=1&seed=3&store=local')
        await expect(paper(page)).toBeVisible()
        await page.waitForTimeout(600)
        await page.screenshot({ path: `${shots}/news-${name}-${scheme}.png` })
        if (name === '375') {
          await paper(page).getByTestId('news-close').click()
          await page.getByTestId('price-list').scrollIntoViewIfNeeded()
          await page.screenshot({ path: `${shots}/prices-${name}-${scheme}.png` })
        }
      })
