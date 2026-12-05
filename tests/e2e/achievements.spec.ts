import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Thành tích, danh hiệu, đồ trang trí (M4). Ảnh chụp để xem bằng mắt: đặt SHOTS_DIR thì ảnh ghi vào đó,
 * không thì nằm trong thư mục kết quả test.
 */
const shot = (page: Page, name: string, fallback: string) => page.screenshot({ path: process.env.SHOTS_DIR ? `${process.env.SHOTS_DIR}/${name}` : fallback })

test('con cá đầu tiên mở thành tích, chọn danh hiệu, mua và dùng phao trang trí', async ({ page, browserName }, info) => {
  test.setTimeout(120_000)
  await enterShift(page)
  await castLine(page)
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByText(/vào rọng/)).toBeVisible()

  // thông báo mở thành tích, và lời đọc cho trình đọc màn hình
  const toast = page.getByTestId('toast-ach')
  await expect(toast).toContainText('Đầy rọng (bậc đồng)')
  await expect(toast).toContainText('Cần thủ tập sự')
  await expect(page.getByTestId('announce-unlock')).toContainText('Thành tích mới: Đầy rọng')

  // bảng Thành tích: mở từ Thêm
  await page.locator('.more summary').click()
  await page.getByTestId('open-achievements').click()
  const first = page.getByTestId('ach-ca_vao_rong')
  await expect(first).toHaveAttribute('data-tier', '1')
  await expect(first.getByRole('img', { name: 'Bậc đồng: đã mở' })).toBeVisible()
  await expect(first.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '50')
  await expect(page.getByTestId('ach-cu_dem')).toHaveAttribute('data-tier', /^[01]$/)
  if (browserName === 'chromium') await shot(page, 'desktop-achievements.png', info.outputPath('achievements.png'))

  // danh hiệu: chọn, hiện ở thẻ trạng thái
  await page.getByRole('tab', { name: 'Danh hiệu' }).click()
  await expect(page.getByTestId('title-cu_dem')).toBeDisabled()
  await page.getByTestId('title-tap_su').click()
  await expect(page.getByTestId('title-tap_su')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Đóng thành tích' }).click()
  await expect(page.getByTestId('hud-title')).toHaveText('Cần thủ tập sự')

  // cửa hàng → Trang trí: mua phao sọc lá mạ, dùng luôn; khung phao đổi màu
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'mac_dinh')
  await page.getByTestId('open-shop').click()
  await page.getByRole('tab', { name: 'Trang trí' }).click()
  await expect(page.getByTestId('looks-note')).toContainText('Chỉ đổi hình thức')
  const coins = Number((await page.getByTestId('shop-coins').textContent())!.replace(/\D/g, ''))
  await page.getByTestId('cosmetic-buy-phao_la_ma').click()
  // 120 xu: hỏi lại, ghi giá và số dư trước → sau
  await expect(page.getByTestId('confirm-after')).toHaveText(`${(coins - 120).toLocaleString('vi-VN')} xu`)
  await page.getByTestId('confirm-buy-yes').click()
  await expect(page.getByTestId('cosmetic-phao_la_ma')).toHaveAttribute('data-equipped', 'yes')
  await expect(page.getByTestId('cosmetic-on-phao_la_ma')).toContainText('Đang dùng')
  await expect(page.getByTestId('shop-coins')).toHaveText(`${(coins - 120).toLocaleString('vi-VN')} xu`)
  // đồ chỉ mở bằng thành tích: không có nút mua
  await expect(page.getByTestId('cosmetic-buy-phao_tre_moc')).toHaveCount(0)
  await page.getByRole('button', { name: 'Đóng cửa hàng' }).click()
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_la_ma')

  // tải lại: thành tích, danh hiệu, đồ trang trí vẫn còn
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-title')).toHaveText('Cần thủ tập sự')
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_la_ma')
  // chấm lại lúc tải không mở lại bậc đã có
  await expect(page.getByTestId('toast-ach')).toHaveCount(0)

  // bỏ dùng: về phao mặc định
  await page.getByTestId('open-shop').click()
  await page.getByRole('tab', { name: 'Trang trí' }).click()
  await page.getByTestId('cosmetic-off-phao_la_ma').click()
  await expect(page.getByTestId('cosmetic-phao_la_ma')).toHaveAttribute('data-equipped', 'no')
  await page.getByRole('button', { name: 'Đóng cửa hàng' }).click()
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'mac_dinh')
})

test('mặt cắt 2D vẽ đồ trang trí: phao, dây, áo nón, đệm ghế, ô che', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'chỉ cần chụp một lần')
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-set')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-set', '1')
    }
  })
  await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
  await expect(app(page)).toHaveAttribute('data-scene', '2d')
  // cho đủ xu để mua cả bộ (chỉ để chụp ảnh): móc test ?fast=1
  await page.evaluate(() => {
    type St = { apply(op: (p: { coins: number }) => { coins: number }): boolean }
    ;(globalThis as unknown as { __canThu: { getState(): St } }).__canThu.getState().apply((p) => ({ ...p, coins: 5000 }))
  })
  await page.getByTestId('open-shop').click()
  await page.getByRole('tab', { name: 'Trang trí' }).click()
  for (const id of ['phao_huynh_quang', 'day_do', 'ao_cam_non_xanh', 'dem_ca_ro', 'o_cam']) {
    await page.getByTestId(`cosmetic-buy-${id}`).click()
    // dây đỏ 60 xu mua ngay; các món từ 100 xu hỏi lại
    if (id !== 'day_do') await page.getByTestId('confirm-buy-yes').click()
  }
  await shot(page, 'desktop-shop-looks.png', info.outputPath('shop-looks.png'))
  await page.getByRole('button', { name: 'Đóng cửa hàng' }).click()

  const angler = page.getByTestId('angler')
  await expect(angler).toHaveAttribute('data-outfit', 'ao_cam_non_xanh')
  await expect(angler).toHaveAttribute('data-seat', 'dem_ca_ro')
  await expect(angler).toHaveAttribute('data-shade', 'o_cam')
  await expect(page.getByTestId('hat')).toHaveAttribute('fill', '#5F7D3E')
  await expect(page.getByTestId('cross-section')).toHaveAttribute('data-line-colour', 'day_do')
  await castLine(page)
  await expect(page.getByTestId('float-2d')).toHaveAttribute('data-float-skin', 'phao_huynh_quang')
  await expect(page.locator('.float-view')).toHaveAttribute('data-float-skin', 'phao_huynh_quang')
  await page.waitForTimeout(1500)
  await shot(page, 'desktop-cosmetics-2d.png', info.outputPath('cosmetics-2d.png'))
})

test('thành tích tặng đồ trang trí: nút "Dùng ngay" trong thông báo dùng luôn món đó', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('can-thu:v1')) return
    const stats = { night: 0, rain: 10, flood: 0, caiman: 0, lateRound: 0, view2d: 0, minutes: 0, xuEarned: 0, starterBestG: 0, profitShifts: 0, quests: 0, released: 0, bestG: {} }
    const state = { schema: 5, ach: { tiers: { doi_mua: 1 }, stats } }
    localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 500, xp: 0, state } }))
  })
  await page.goto('/?fast=1&seed=3&store=local')
  const toast = page.getByTestId('toast-ach')
  await expect(toast).toContainText('Ô sọc mưa')
  await toast.getByRole('button', { name: 'Dùng ngay' }).click()
  await expect(page.locator('.toast', { hasText: 'Đang dùng ô sọc mưa.' })).toBeVisible()
  const shade = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { player: { cosmetics: { equipped: { shade?: string } } } } } }).__canThu.getState().player.cosmetics.equipped.shade)
  expect(shade).toBe('o_soc_mua')
})
