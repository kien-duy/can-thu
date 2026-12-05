import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, strikeOnWindow } from './helpers'

/**
 * Bàn phím và hộp thoại: Space chỉ là phím game khi focus không nằm trên một nút khác và không có hộp thoại nào mở;
 * "Kết thúc ca sớm" quay lại được khi vé còn giờ; hộp thoại giữ focus (Tab không lọt ra phía sau).
 */

/** Bỏ vài con cá vào rọng qua móc test (?fast=1), khỏi phải câu thật. */
async function fillKeepnet(page: Page) {
  await page.evaluate(() => {
    type St = { getState(): { session: { id: string; locationId: string } }; setState(p: object): void }
    const st = (globalThis as unknown as { __canThu: St }).__canThu
    const s = st.getState().session
    const mk = (id: string, speciesId: string, weightG: number) => ({ id, sessionId: s.id, speciesId, locationId: s.locationId, weightG, caughtAt: Date.now(), localHour: 10, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' })
    st.setState({ keepnet: [mk('k1', 'chep', 1680), mk('k2', 'ro_phi_den', 420)] })
  })
}

async function endEarly(page: Page) {
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
}

const focusInDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))

test('Space trên nút "Sổ tay" đang có focus: mở sổ tay, không quăng câu', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-handbook').focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog', { name: 'Sổ tay' })).toBeVisible()
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  // bảng đang mở: Space không quăng câu phía sau
  await page.keyboard.press('Space')
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  // Esc đóng bảng như cũ; focus về lại nút đã mở bảng
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Sổ tay' })).toHaveCount(0)
  await expect(page.getByTestId('open-handbook')).toBeFocused()
})

test('không có focus ở nút nào: giữ Space quăng câu như cũ', async ({ page }) => {
  await enterShift(page)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.down('Space')
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await page.waitForTimeout(900)
  await page.keyboard.up('Space')
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
})

test('Hết ca: Space trên nút "Thả" của một con chuyển con đó sang thả', async ({ page }) => {
  await enterShift(page)
  await fillKeepnet(page)
  await endEarly(page)
  const row = page.getByTestId('keep-row').first()
  await expect(row).toHaveAttribute('data-fate', 'sell')
  await row.getByTestId('row-release').focus()
  await page.keyboard.press('Space')
  await expect(row).toHaveAttribute('data-fate', 'release')
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
})

test('lỡ kết thúc ca sớm: "Câu tiếp" và Esc quay lại câu, rọng và giờ vé giữ nguyên', async ({ page }) => {
  await enterShift(page)
  await fillKeepnet(page)
  const left0 = await page.getByTestId('shift-left').textContent()
  await endEarly(page)
  await expect(page.getByTestId('keep-row')).toHaveCount(2)
  await page.getByTestId('resume-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-keepnet')).toHaveText('2')
  // giờ vé vẫn chạy tiếp (?fast=1: một giờ vé là 60 s, chữ đổi mỗi vài giây)
  await expect(page.getByTestId('shift-left')).not.toHaveText(left0!, { timeout: 10_000 })
  // chưa con nào bị ghi bán hay thả: mở lại tờ tổng kết vẫn đủ hai con, xu chưa đổi
  const coins = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { player: { coins: number } } } }).__canThu.getState().player.coins)
  await endEarly(page)
  await expect(page.getByTestId('keep-row')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-keepnet')).toHaveText('2')
  expect(await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { player: { coins: number } } } }).__canThu.getState().player.coins)).toBe(coins)
  // quay lại rồi vẫn quăng câu được
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.down('Space')
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await page.keyboard.up('Space')
})

test('hết vé thật: không có nút "Câu tiếp", Esc không làm gì', async ({ page }) => {
  await enterShift(page)
  await fillKeepnet(page)
  // cho vé hết giờ ngay (móc test)
  await page.evaluate(() => {
    type St = { getState(): { session: object }; setState(p: object): void }
    const st = (globalThis as unknown as { __canThu: St }).__canThu
    st.setState({ session: { ...st.getState().session, plannedEndAt: Date.now() - 1 } })
  })
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
  await expect(page.getByTestId('sell')).toBeVisible()
  await expect(page.getByTestId('resume-shift')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
})

test('hộp thoại giữ focus: Tab đầu tiên nằm trong màn chọn chỗ và trong tờ "Hết ca" (1280)', async ({ page, browserName }) => {
  // Safari mặc định chỉ Tab qua ô nhập; Option+Tab mới đi qua cả nút
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/?fast=1&seed=3&store=local')
  const picker = page.getByRole('dialog', { name: 'Hôm nay câu ở đâu?' })
  await expect(picker).toBeVisible()
  await page.keyboard.press(tab)
  expect(await focusInDialog(page)).toBe(true)
  // thẻ chỗ câu là nhóm radio: một điểm dừng Tab, mũi tên đổi chỗ
  await page.getByTestId('loc-ho_dong_xanh').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('loc-ho_dong_xanh')).toHaveAttribute('aria-checked', 'false')
  const second = page.locator('[role=radio][aria-checked=true]')
  await expect(second).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('loc-ho_dong_xanh')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('loc-ho_dong_xanh')).toBeFocused()
  // phía sau là inert
  await expect(page.locator('.topbar')).toHaveAttribute('inert', '')

  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.locator('.topbar')).not.toHaveAttribute('inert', '')
  await endEarly(page)
  await expect(page.getByRole('dialog', { name: 'Hết ca' })).toBeVisible()
  await page.keyboard.press(tab)
  expect(await focusInDialog(page)).toBe(true)
  await expect(page.locator('.action')).toHaveAttribute('inert', '')
})

const castPower = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { game: { cast?: { power: number } } } } }).__canThu.getState().game.cast?.power)

test('nút chính có focus: giữ Enter để quăng', async ({ page }) => {
  await enterShift(page)
  const primary = page.getByTestId('primary')
  await primary.focus()
  await page.keyboard.down('Enter')
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await page.waitForTimeout(900)
  await page.keyboard.up('Enter')
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  expect(await castPower(page)).toBeGreaterThan(0.5)
})

test('nút chính: `click` trần (trình đọc màn hình, switch access) quăng ngay với lực mặc định', async ({ page }) => {
  await enterShift(page)
  // click không có lần nhấn chuột/phím nào đi kèm
  await page.getByTestId('primary').dispatchEvent('click')
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  expect(await castPower(page)).toBeCloseTo(0.6, 1)
})

test('nút dòng cá: Enter/Space giữ để nghiêng cần, `click` trần bật/tắt', async ({ page }) => {
  await enterShift(page)
  await castLine(page)
  await strikeOnWindow(page)
  test.skip((await app(page).getAttribute('data-phase')) === 'result', 'cá sổng ngay khi giật')
  const left = page.getByTestId('steer-left')
  await left.focus()
  await page.keyboard.down('Enter')
  await expect(left).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.up('Enter')
  await expect(left).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.down('Space')
  await expect(left).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.up('Space')
  await expect(left).toHaveAttribute('aria-pressed', 'false')
  // Space trên nút dòng không phải phím ghì
  expect(await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { game: { reeling: boolean } } } }).__canThu.getState().game.reeling)).toBe(false)
  await left.dispatchEvent('click')
  await expect(left).toHaveAttribute('aria-pressed', 'true')
  await left.dispatchEvent('click')
  await expect(left).toHaveAttribute('aria-pressed', 'false')
})

test('bảng đang mở: lời hỏi bật thông báo phía sau bị inert, báo bản mới vẫn bấm được', async ({ page }) => {
  await enterShift(page)
  await page.evaluate(() => (globalThis as unknown as { __canThu: { setState(p: object): void } }).__canThu.setState({ notifyPrompt: true, updateReady: () => {} }))
  await expect(page.locator('.notify-prompt')).toBeVisible()
  await expect(page.locator('.notify-prompt')).not.toHaveAttribute('inert', '')
  await page.getByTestId('open-handbook').click()
  await expect(page.getByRole('dialog', { name: 'Sổ tay' })).toBeVisible()
  await expect(page.locator('.notify-prompt')).toHaveAttribute('inert', '')
  await expect(page.getByTestId('update-toast')).not.toHaveAttribute('inert', '')
  await page.keyboard.press('Escape')
  await expect(page.locator('.notify-prompt')).not.toHaveAttribute('inert', '')
})

test('menu "Thêm": đóng bằng Esc, chạm ra ngoài, focus rời menu; bảng mở từ menu đóng thì focus về nút "Thêm"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await enterShift(page)
  const more = page.getByTestId('more')
  const menu = page.locator('details.more')
  // Esc: menu đóng, focus về nút "Thêm"
  await more.click()
  await expect(menu).toHaveAttribute('open', '')
  await page.keyboard.press('Escape')
  await expect(menu).not.toHaveAttribute('open', '')
  await expect(more).toBeFocused()
  // chạm ra ngoài
  await more.click()
  await expect(menu).toHaveAttribute('open', '')
  await page.mouse.click(640, 420)
  await expect(menu).not.toHaveAttribute('open', '')
  // focus sang một nút khác ngoài menu
  await more.click()
  await page.getByTestId('open-news').focus()
  await page.getByTestId('open-handbook').focus()
  await expect(menu).not.toHaveAttribute('open', '')
  // mở bảng từ menu bằng bàn phím, Esc đóng bảng: focus về nút "Thêm", không rơi về <body>
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(menu).toHaveAttribute('open', '')
  await page.getByTestId('open-settings').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(more).toBeFocused()
})

test('thẻ tab trong bảng: một điểm dừng Tab, mũi tên/Home/End đổi tab, tabpanel gắn với tab đang chọn', async ({ page }) => {
  await enterShift(page)
  await page.getByTestId('open-handbook').click()
  const species = page.getByTestId('tab-species')
  const journal = page.getByTestId('tab-journal')
  const creatures = page.getByTestId('tab-creatures')
  await expect(species).toHaveAttribute('tabindex', '0')
  await expect(journal).toHaveAttribute('tabindex', '-1')
  await species.focus()
  await page.keyboard.press('ArrowRight')
  await expect(journal).toHaveAttribute('aria-selected', 'true')
  await expect(journal).toBeFocused()
  await page.keyboard.press('End')
  await expect(creatures).toHaveAttribute('aria-selected', 'true')
  await expect(creatures).toBeFocused()
  // từ tab cuối mũi tên phải vòng về tab đầu
  await page.keyboard.press('ArrowRight')
  await expect(species).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(creatures).toBeFocused()
  await page.keyboard.press('Home')
  await expect(species).toHaveAttribute('aria-selected', 'true')
  const panel = page.getByRole('tabpanel')
  await expect(panel).toHaveAttribute('id', (await species.getAttribute('aria-controls'))!)
  await expect(panel).toHaveAttribute('aria-labelledby', (await species.getAttribute('id'))!)
  await expect(page.getByRole('tabpanel', { name: 'Các loài' })).toBeVisible()
})
