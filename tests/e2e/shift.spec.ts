import { expect, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'
const coins = async (page: import('@playwright/test').Page) => Number((await page.getByTestId('hud-coins').textContent())!.replace(/\D/g, ''))

test('một ca trọn vẹn: vé, dò đáy, trộn mồi, câu, hết ca, bán cá', async ({ page }) => {
  test.setTimeout(120_000)
  await enterShift(page)
  expect(await coins(page)).toBe(475) // 500 − vé 1 giờ 25

  // chuẩn bị: dò đáy, "Tự động trộn" (bài mẫu cho rô phi đen, loài chính của hồ). Bài mẫu đổi theo nước hôm nay,
  // có ngày cần nguyên liệu không có trong kho khởi đầu: cho kho đủ mọi thứ để ca này không phải mua bù
  await page.evaluate(() => {
    type St = { getState(): { player: object }; setState(s: object): void }
    const s = (globalThis as unknown as { __canThu: St }).__canThu
    const all = Object.fromEntries(['bot_nen', 'bot_tom', 'bot_sua_ngo', 'cam_rang', 'ngo_u_chua', 'tinh_chua', 'bot_ra', 'bot_keo', 'giun_dat', 'oc_xay'].map((id) => [id, 20]))
    s.setState({ player: { ...s.getState().player, stock: all } })
  })
  await page.getByTestId('open-tray').click()
  await page.getByTestId('sound-bottom').click()
  await expect(page.getByTestId('depth')).toHaveText('180 cm')
  await page.getByRole('tab', { name: 'Mồi' }).click()
  await page.getByTestId('auto-mix').click()
  // chậu khởi đầu còn 40 lần móc: hỏi lại trước khi trộn chậu mới
  await page.getByTestId('mix-confirm-yes').click()
  await expect(page.getByTestId('bowl')).toContainText('còn 40 lần móc')
  await page.getByRole('button', { name: 'Đóng chuẩn bị' }).click()

  // câu một con
  await castLine(page)
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(page.getByText(/vào rọng/).first()).toBeVisible()

  // kết thúc ca sớm, bán cá
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
  await expect(page.getByText(/Rọng có 1 con/)).toBeVisible()
  await page.getByTestId('sell').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'none')
  await expect(page.getByText(/Cân cá xong: 1 con/)).toBeVisible()
  const after = Number((await page.getByTestId('coins').textContent())!.replace(/\D/g, ''))
  expect(after).toBeGreaterThan(475)

  // tiến độ còn sau khi tải lại
  await page.reload()
  expect(Number((await page.getByTestId('coins').textContent())!.replace(/\D/g, ''))).toBe(after)
})

test('cửa hàng: mua dây 1.5, đủ xu thì trừ, có trong khay đồ nghề; đồ cấp cao bị khoá', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-shop').click()
  await expect(page.getByText('Cấp 2').first()).toBeVisible() // cần carbon, phao cỏ lau cần cấp 2
  await page.getByRole('button', { name: '250 xu' }).click()
  // 250 xu: hỏi lại trước khi mua; "Thôi" thì không trừ gì
  await page.getByTestId('confirm-buy-no').click()
  await expect(page.getByTestId('confirm-buy')).toHaveCount(0)
  await expect(page.getByTestId('shop-coins')).toHaveText('475 xu')
  await page.getByRole('button', { name: '250 xu' }).click()
  await expect(page.getByTestId('confirm-after')).toHaveText('225 xu')
  await page.getByTestId('confirm-buy-yes').click()
  await expect(page.getByTestId('shop-coins')).toHaveText('225 xu') // 500 − vé 25 − dây 250
  await page.getByRole('button', { name: 'Đóng cửa hàng' }).click()
  await page.getByTestId('open-tray').click()
  await page.getByRole('tab', { name: 'Đồ nghề' }).click()
  await expect(page.getByRole('button', { name: /Dây 1.5/ })).toHaveAttribute('aria-pressed', 'true')
})
