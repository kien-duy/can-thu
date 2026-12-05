import { expect, type Page, test } from '@playwright/test'
import { enterShift } from './helpers'
import { expectTidy } from './layout'

/**
 * "Tự động trộn" ở Chuẩn bị → Mồi (chủ dự án chốt 2026-12-03): bài mẫu cho loài chính của hồ lúc này, hợp vị tối đa
 * 80 %, dùng nguyên liệu trong kho; thiếu thì "Mua bù rồi trộn (+N xu)" mua đúng số gói còn thiếu theo giá Cửa hàng.
 * Danh sách bài mẫu của hồ thay cho 9 bài cố định. Ảnh chụp: đặt SHOTS_DIR (vd. replica/screens/auto-mix).
 */
const shots = process.env.SHOTS_DIR

type Bowl = { axes: Record<string, number>; uses: number; label: string } | null
type St = {
  getState(): { player: { bowl: Bowl; stock: Record<string, number>; coins: number } }
  setState(s: object): void
}
const player = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: St }).__canThu.getState().player)
const coins = async (page: Page) => Number((await page.getByTestId('hud-coins').textContent())!.replace(/\D/g, ''))
/** "Cho Rô phi đen 79% · nước 27,4 °C · nắng" → 79 */
const pctOf = (text: string | null) => Number(/(\d+)%/.exec(text ?? '')![1])

/** Kho đủ mọi nguyên liệu (bài mẫu đổi theo nước hôm nay, có ngày cần thứ không có trong kho khởi đầu). */
const fillStock = (page: Page) =>
  page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: St }).__canThu
    const all = Object.fromEntries(['bot_nen', 'bot_tom', 'bot_sua_ngo', 'cam_rang', 'ngo_u_chua', 'tinh_chua', 'bot_ra', 'bot_keo', 'giun_dat', 'oc_xay'].map((id) => [id, 20]))
    s.setState({ player: { ...s.getState().player, stock: all } })
  })

async function openBaitTab(page: Page) {
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-bait').click()
  await expect(page.getByTestId('auto-mix-box')).toBeVisible()
}

test('bấm "Tự động trộn": chậu đổi sang bài mẫu cho loài chính, hợp vị không quá 80 %', async ({ page }) => {
  await enterShift(page)
  await fillStock(page)
  await openBaitTab(page)
  const before = (await player(page)).bowl!
  const box = page.getByTestId('auto-mix-box')
  // hồ dịch vụ: loài chính là rô phi đen
  await expect(box).toHaveAttribute('data-species', 'ro_phi_den')
  await expect(page.getByTestId('auto-mix-species')).toHaveValue('ro_phi_den')
  const forText = await page.getByTestId('auto-mix-for').textContent()
  expect(forText).toMatch(/^Cho Rô phi đen \d+% · nước [\d,]+ °C · \S/)
  expect(pctOf(forText)).toBeLessThanOrEqual(80)
  expect(pctOf(forText)).toBeGreaterThanOrEqual(75)
  // chậu khởi đầu còn 40 lần móc: hỏi lại trước
  await page.getByTestId('auto-mix').click()
  await page.getByTestId('mix-confirm-yes').click()
  await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Rô phi đen · còn 40 lần móc')
  const after = (await player(page)).bowl!
  expect(after.axes).not.toEqual(before.axes)
  expect(after.label).toBe('Bài mẫu cho Rô phi đen')

  // chọn loài khác: bài đổi theo; trộn ngay (chậu mới còn nhiều thì vẫn hỏi lại)
  await page.getByTestId('auto-mix-species').selectOption('chep')
  await expect(box).toHaveAttribute('data-species', 'chep')
  const chep = await page.getByTestId('auto-mix-for').textContent()
  expect(chep).toMatch(/^Cho Chép \d+%/)
  expect(pctOf(chep)).toBeLessThanOrEqual(80)
  await page.getByTestId('auto-mix').click()
  await page.getByTestId('mix-confirm-yes').click()
  await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Chép')
})

test('kho thiếu: "Thiếu: …" và "Mua bù rồi trộn (+N xu)" trừ đúng N xu rồi trộn', async ({ page }) => {
  await enterShift(page)
  // kho trống, chậu sắp hết (không hỏi lại)
  await page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: St }).__canThu
    const p = s.getState().player
    s.setState({ player: { ...p, stock: {}, bowl: { ...p.bowl!, uses: 2 } } })
  })
  await openBaitTab(page)
  await expect(page.getByTestId('auto-mix')).toBeDisabled()
  await expect(page.getByTestId('auto-mix-short')).toContainText(/^Thiếu: \d+ /)
  const buy = page.getByTestId('auto-mix-buy')
  const label = (await buy.textContent())!
  expect(label).toMatch(/^Mua bù rồi trộn \(\+\d+ xu\)$/)
  const cost = Number(/\+(\d+) xu/.exec(label)![1])
  expect(cost).toBeGreaterThan(0)
  const before = await coins(page)
  await buy.click()
  await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Rô phi đen · còn 40 lần móc')
  await expect.poll(() => coins(page)).toBe(before - cost)
  expect((await player(page)).coins).toBe(before - cost)
})

test('bài mẫu của hồ: dòng đầu là loài chính, cá săn mồi "Ăn mồi sống" có lối sang mồi sống, không có cá hiếm', async ({ page }) => {
  await enterShift(page)
  await openBaitTab(page)
  const list = page.getByTestId('templates')
  await expect(list.locator('li').first()).toHaveAttribute('data-testid', 'template-row-ro_phi_den')
  await expect(page.getByTestId('template-for-ro_phi_den')).toHaveText(/^Cho Rô phi đen \d+%.* · nước [\d,]+ °C · \S/)
  for (const text of await list.locator('.recipe-for').allTextContents()) for (const m of text.matchAll(/(\d+)%/g)) expect(Number(m[1])).toBeLessThanOrEqual(80)
  await expect(list).not.toContainText('Chép koi')
  await expect(page.getByTestId('template-row-live')).toContainText('Ăn mồi sống')
  await expect(page.getByTestId('template-live')).toContainText('Cá lóc')
  // chưa có hộp mồi sống: nút đưa sang Cửa hàng
  await page.getByTestId('template-live-pick').click()
  await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toBeVisible()
})

test.describe('hướng dẫn người mới', () => {
  // người mới thật: không có bản lưu hướng dẫn (config tắt hướng dẫn cho mọi test khác)
  test.use({ storageState: { cookies: [], origins: [] } })
  test('chậu hết mồi: bước trộn mồi chỉ vào "Tự động trộn" (hay "Mua bù rồi trộn" khi kho thiếu), trộn xong là về bước quăng', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('can-thu:view', 'office'))
    await page.goto('/?fast=1&seed=3&store=local')
    const coach = page.getByTestId('coach')
    await expect(coach).toHaveAttribute('data-target', 'ticket-1')
    await page.getByTestId('ticket-1').click()
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: St }).__canThu
      s.setState({ player: { ...s.getState().player, bowl: null } })
    })
    // dò đáy ngay trên thẻ; chậu đã hết nên bước quăng chen bước trộn mồi (vẫn mang số bước quăng)
    await expect(coach).toHaveAttribute('data-step', 'sound')
    await page.getByTestId('coach-sound').click()
    await expect(coach).toHaveAttribute('data-step', 'mix')
    await expect(coach).toContainText('Bước 3/7')
    await expect(coach).toHaveAttribute('data-target', 'open-tray')
    await page.getByTestId('open-tray').click()
    await expect(coach).toHaveAttribute('data-target', 'tab-bait')
    await page.getByTestId('tab-bait').click()
    await expect(coach).toHaveAttribute('data-target', /^auto-mix(-buy)?$/)
    await expect(coach).toContainText('Rô phi đen')
    const target = (await coach.getAttribute('data-target'))!
    await page.getByTestId(target).click()
    await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Rô phi đen · còn 40 lần móc')
    // có mồi rồi: về bước quăng, bảng Chuẩn bị còn che nút quăng nên vòng chỉ nút Đóng
    await expect(coach).toHaveAttribute('data-step', 'cast')
    await expect(coach).toHaveAttribute('data-target', 'sheet-close')
  })
})

for (const lang of ['vi', 'en'] as const)
  test.describe(`"Tự động trộn" ở 360 px, ${lang}`, () => {
    test.use({ viewport: { width: 360, height: 740 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })
    test('ô chọn loài, nút trộn, phần thiếu và nút mua bù không đè nhau, chữ nút một dòng', async ({ page }) => {
      await enterShift(page)
      await page.evaluate(() => {
        const s = (globalThis as unknown as { __canThu: St }).__canThu
        const p = s.getState().player
        s.setState({ player: { ...p, stock: { bot_nen: 1 } } })
      })
      await openBaitTab(page)
      await page.getByTestId('auto-mix-box').scrollIntoViewIfNeeded()
      await expectTidy(page, {
        lines: { '[data-testid=auto-mix]': 1, '[data-testid=auto-mix-buy]': 1, '.auto-mix h3': 1, '.recipe-scoops .ico-chip': 1 },
        apart: ['.auto-mix', '.auto-mix__row', '.auto-mix__short', '.recipe-scoops'],
      })
      await page.getByTestId('templates').scrollIntoViewIfNeeded()
      await expectTidy(page, { lines: { '.ico-row__title': 2, '[data-testid^=template-buy-]': 1 }, apart: ['.auto-mix__short', '.ico-row__main'] })
      const spill = await page.evaluate(() => {
        const sheet = document.querySelector('.sheet')!.getBoundingClientRect()
        return Math.max(...Array.from(document.querySelectorAll('.auto-mix *, [data-testid=templates] *')).map((b) => b.getBoundingClientRect().right - sheet.right))
      })
      expect(spill).toBeLessThanOrEqual(0)
    })
  })

for (const [w, h] of [
  [390, 844],
  [1280, 800],
] as const)
  test(`ảnh tab Mồi có "Tự động trộn", ${w}×${h} (đặt SHOTS_DIR)`, async ({ page }) => {
    test.skip(!shots, 'chỉ chụp khi có SHOTS_DIR')
    await page.setViewportSize({ width: w, height: h })
    await enterShift(page)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: St }).__canThu
      const p = s.getState().player
      s.setState({ player: { ...p, stock: { ...p.stock, bot_tom: 0 } } })
    })
    await openBaitTab(page)
    await page.getByTestId('auto-mix-box').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${shots}/bait-auto-${w}.png` })
    await page.getByTestId('templates').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${shots}/bait-templates-${w}.png` })
  })
