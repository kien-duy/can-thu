import { expect, type Page, test } from '@playwright/test'
import { app } from './helpers'
import { expectTidy } from './layout'

/**
 * Hết ca: bán hay thả từng con (src/ui/Shift.tsx ShiftSummary, src/game/keepnet.ts). Rọng 20 con nạp sẵn vào bản lưu
 * trên máy (ca có vé ở Hồ Đồng Xanh đang mở), rồi kết thúc ca sớm.
 *
 * Chụp ảnh để xem bằng mắt: KEEP_SHOTS=<thư mục> npx playwright test tests/e2e/keepnet.spec.ts --project=chromium
 */
const FISH: [string, number][] = [
  ['ro_phi_den', 450],
  ['ro_phi_den', 520],
  ['dieu_hong', 610],
  ['ro_phi_den', 380],
  ['troi', 1800], // trôi khủng mà rẻ (15 xu/kg): "Tự chọn" thả
  ['troi', 700],
  ['ro_phi_den', 410],
  ['diec', 240],
  ['dieu_hong', 540],
  ['ro_phi_den', 960], // cá khủng (từ 750 g)
  ['chep', 1800],
  ['ro_phi_den', 300],
  ['chim_trang', 900],
  ['troi', 1900],
  ['ro_phi_den', 470],
  ['chep', 2400],
  ['dieu_hong', 480],
  ['ro_phi_den', 350],
  ['troi', 520],
  ['ro_phi_den', 430],
]

async function seedKeepnet(page: Page) {
  await page.addInitScript((fish) => {
    if (localStorage.getItem('can-thu:v1')) return
    const now = Date.now()
    const weather = { kind: 'sunny', tempC: 28, windMs: 1, waterTempC: 27 }
    localStorage.setItem('can-thu:view', 'office')
    localStorage.setItem(
      'can-thu:v1',
      JSON.stringify({
        sessions: [{ id: 'keep-shift', locationId: 'ho_dong_xanh', kind: 'paid_shift', ticketCoins: 25, startedAt: now - 20 * 60_000, plannedEndAt: now + 20 * 60_000, weather }],
        catches: fish.map(([speciesId, weightG], i) => ({
          id: `keep-${i}`,
          sessionId: 'keep-shift',
          speciesId,
          locationId: 'ho_dong_xanh',
          weightG,
          caughtAt: now - (19 - i) * 60_000,
          localHour: 9,
          weatherKind: 'sunny',
          bait: {},
          rig: {},
          fate: 'kept',
        })),
        player: { version: 1, coins: 500, xp: 0, state: {} },
      }),
    )
  }, FISH)
}

async function openSummary(page: Page) {
  await seedKeepnet(page)
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
  await expect(page.getByTestId('keep-row')).toHaveCount(FISH.length)
}

const rows = (page: Page) => page.getByTestId('keep-row')
const num = (s: string) => Number(s.replace(/\D/g, ''))
/** chuột ra khỏi hộp, chờ màu nút đổi xong (transition 0,15 s) rồi chụp */
async function shot(page: Page, name: string) {
  if (!process.env.KEEP_SHOTS) return
  await page.mouse.move(1, 1)
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${process.env.KEEP_SHOTS}/${name}.png` })
}

test('mặc định bán hết; "Tự chọn" thả trôi khủng; đổi tay từng con; nút chốt vừa bán vừa thả', async ({ page }) => {
  await openSummary(page)
  await expect(page.getByTestId('row-sell')).toHaveCount(FISH.length)
  await expect(page.locator('[data-testid=keep-row][data-fate=sell]')).toHaveCount(FISH.length)
  await expect(page.locator('.keep__presets [data-testid=keep-sell]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('sell')).toHaveText(/^Bán 20 con \(\+\d+ xu\)$/)

  // Tự chọn: hai con trôi khủng sang thả, còn lại bán
  await page.getByTestId('keep-auto').click()
  await expect(page.locator('[data-testid=keep-row][data-fate=release]')).toHaveCount(2)
  await expect(page.locator('[data-testid=keep-row][data-species=troi]').first()).toHaveAttribute('data-fate', 'release')
  await expect(page.getByTestId('keep-auto')).toHaveAttribute('aria-pressed', 'true')

  // đổi tay: thả con rô phi đầu tiên, rồi bán lại một con trôi khủng
  await rows(page).nth(0).getByTestId('row-release').click()
  await rows(page).nth(13).getByTestId('row-sell').click()
  await expect(rows(page).nth(0)).toHaveAttribute('data-fate', 'release')
  await expect(rows(page).nth(13)).toHaveAttribute('data-fate', 'sell')
  await expect(page.getByTestId('keep-auto')).toHaveAttribute('aria-pressed', 'false')
  const label = (await page.getByTestId('sell').textContent())!
  expect(label).toMatch(/^Bán 18 con \(\+[\d.]+ xu\) · Thả 2 con \(\+\d+ kinh nghiệm\)$/)
  const earned = num(label.match(/\+([\d.]+) xu/)![1]!)
  const xp = num(label.match(/\+(\d+) kinh nghiệm/)![1]!)
  // tổng xu trên nút bằng tổng xu từng con đang chọn bán
  const each = await page.locator('[data-testid=keep-row][data-fate=sell] [data-testid=row-sell] span:last-child').allTextContents()
  expect(each.reduce((a, s) => a + num(s), 0)).toBe(earned)
  // trôi 1,8 kg khủng (từ 1 kg): 7 xp × 2; rô phi 450 g: 2 xp
  expect(xp).toBe(14 + 2)

  await page.getByTestId('sell').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'none')
  await expect(page.getByText(`Bán 18 con được ${earned.toLocaleString('vi-VN')} xu, thả 2 con về hồ được ${xp} kinh nghiệm.`)).toBeVisible()
  await expect(page.getByTestId('coins')).toHaveText(`${(500 + earned).toLocaleString('vi-VN')} xu`)
  const saved = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('can-thu:v1')!) as { catches: { id: string; fate: string }[]; sessions: { outcome?: string; earnedCoins?: number }[] }
    return { fates: Object.fromEntries(d.catches.map((c) => [c.id, c.fate])), session: d.sessions[0] }
  })
  expect(saved.session).toMatchObject({ outcome: 'mixed', earnedCoins: earned })
  expect(saved.fates['keep-0']).toBe('released')
  expect(saved.fates['keep-4']).toBe('released')
  expect(saved.fates['keep-13']).toBe('sold')
  expect(Object.values(saved.fates).filter((f) => f === 'sold')).toHaveLength(18)
  const player = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { player: { xp: number } } } }).__canThu.getState().player.xp)
  expect(player).toBe(xp)
})

test('"Thả hết": không xu, chỉ kinh nghiệm; lời báo thả', async ({ page }) => {
  await openSummary(page)
  await page.locator('.keep__presets [data-testid=keep-release]').click()
  await expect(page.locator('[data-testid=keep-row][data-fate=release]')).toHaveCount(FISH.length)
  await expect(page.getByTestId('sell')).toHaveText(/^Thả 20 con \(\+\d+ kinh nghiệm\)$/)
  await expect(page.getByRole('dialog', { name: 'Hết ca' })).toContainText('Bán được 0 xu, vé 25 xu: lỗ 25 xu')
  await page.getByTestId('sell').click()
  await expect(page.getByText(/Thả 20 con về hồ, được [\d.]+ kinh nghiệm\./)).toBeVisible()
  await expect(page.getByTestId('coins')).toHaveText('500 xu')
})

for (const [lang, size] of [
  ['vi', { width: 360, height: 740 }],
  ['en', { width: 360, height: 740 }],
  ['vi', { width: 390, height: 844 }],
] as const)
  test.describe(`${size.width}×${size.height}, ${lang}`, () => {
    test.use({ viewport: size, locale: lang === 'vi' ? 'vi-VN' : 'en-US', hasTouch: true })

    test('rọng 20 con: bảng cuộn trong hộp, tổng và nút chốt luôn thấy; chữ không xuống dòng, không đè nhau', async ({ page }) => {
      await openSummary(page)
      await page.getByTestId('keep-auto').click()
      await rows(page).nth(0).getByTestId('row-release').click()
      const go = page.getByTestId('sell')
      await expect(go).toBeInViewport({ ratio: 1 })
      // bảng dài hơn hộp: phần thân cuộn, nút chốt vẫn ở chỗ cũ
      const body = page.locator('.keep__body')
      expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
      await body.evaluate((el) => el.scrollTo(0, el.scrollHeight))
      await expect(rows(page).last()).toBeInViewport()
      await expect(go).toBeInViewport({ ratio: 1 })
      // nút chạm đủ to
      for (const b of await page.locator('.keep__opt').all()) {
        const box = (await b.boundingBox())!
        if (box.y < 0 || box.y > size.height) continue
        expect(box.height).toBeGreaterThanOrEqual(40)
        expect(box.width).toBeGreaterThanOrEqual(40)
      }
      await body.evaluate((el) => el.scrollTo(0, 0))
      await expectTidy(page, {
        lines: { '.keep__opt > span': 1, '.keep__presets .seg__opt': 1, '.keep__go > span': 1, '.keep__name': 2 },
        apart: ['.keep__presets', '.keep__table tbody tr', '.keep__pick .seg', '.keep__go', '.keep__foot'],
      })
      await shot(page, `${size.width}x${size.height}-${lang}`)
    })
  })

test('1280×800: hộp vừa màn, nút chốt thấy ngay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openSummary(page)
  await page.getByTestId('keep-auto').click()
  await rows(page).nth(0).getByTestId('row-release').click()
  await expect(page.getByTestId('sell')).toBeInViewport({ ratio: 1 })
  await expectTidy(page, { lines: { '.keep__opt > span': 1, '.keep__presets .seg__opt': 1, '.keep__go > span': 1 }, apart: ['.keep__presets', '.keep__table tbody tr', '.keep__go', '.keep__foot'] })
  await shot(page, '1280x800-vi')
})
