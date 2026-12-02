import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift } from './helpers'

/**
 * Đổi chỗ ngồi trong cảnh 3D: người chơi ôm đồ đi sang chỗ mới, camera nhìn từ trên trời rồi hạ về góc ngồi câu
 * (scene3d/seatWalk.ts, seatWalk3d.tsx). App ghi data-seat-walk (idle | pending | walking). Đang đi thì nút quăng
 * không quăng mà tới nơi ngay; xong thì câu như thường. Giảm chuyển động: nhảy thẳng như trước. Cần WebGL.
 */
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ page }) => {
  await page.goto('about:blank')
  const webgl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  })
  test.skip(!webgl, 'trình duyệt không có WebGL (vd. Firefox không giao diện trên CI)')
  // ép cảnh 3D, đồ hoạ vừa (máy yếu thì đồ hoạ thấp: không diễn cảnh đổi chỗ)
  await page.addInitScript(() => {
    if (!localStorage.getItem('can-thu:prefs')) localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '3d', quality: 'medium' }))
  })
})

type St = { getState(): { changeSeat(id: string): boolean; player: { seats: Record<string, string> } } }
/** Đổi sang một chỗ đang trống (hàng xóm ngồi đâu thì chỗ đó từ chối), trả về id chỗ mới. */
const moveSeat = (page: Page, not: string[] = []) =>
  page.evaluate((not) => {
    const s = (globalThis as unknown as { __canThu: St }).__canThu.getState()
    for (const id of ['cong_nuoc', 'goc_si', 'goc_sau', 'bai_lau', 'bo_dap']) if (!not.includes(id) && s.changeSeat(id)) return id
    return null
  }, not)

const SLOW = { timeout: 45_000 }
/** Màn chờ cảnh 3D xong: hoặc đã "done", hoặc đã tháo khỏi trang (hết hiệu ứng mờ dần thì SceneLoader trả về null;
 *  máy nhanh như CI có khi tháo trước khi test kịp đọc, nên không chờ thuộc tính trên một phần tử đã mất). */
const sceneReady = (page: Page) => expect(page.locator('[data-testid=scene-loader]:not([data-state=done])')).toHaveCount(0, SLOW)

test('đổi chỗ: ôm đồ đi sang chỗ mới, chặn quăng lúc đi, tới nơi thì câu được', async ({ page }) => {
  test.setTimeout(150_000)
  await enterShift(page, '/?fast=1&seed=3&store=local', '3d', 4)
  await sceneReady(page)
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle')

  // đổi chỗ qua sơ đồ hồ: lúc sơ đồ còn mở thì chờ, đóng sơ đồ thì đi
  await page.locator('.more summary').click()
  await page.getByTestId('open-map').click()
  await expect(page.getByTestId('lake-map')).toBeVisible()
  const to = await moveSeat(page, ['bo_dap'])
  expect(to, 'không còn chỗ trống').toBeTruthy()
  await expect(app(page)).toHaveAttribute('data-seat', to!)
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'pending')
  await page.getByRole('button', { name: 'Đóng sơ đồ hồ' }).click()
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'walking', SLOW)
  await expect(page.getByTestId('seat-walk-skip')).toContainText('Chạm để bỏ qua')
  // đang đi: phím Space không quăng câu (chỉ làm tới nơi ngay)
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle', SLOW)
  await expect(page.getByTestId('seat-walk-skip')).toHaveCount(0)

  // đổi lần nữa, để tự đi hết (8–15 s cảnh; máy test vẽ chậm nên chờ lâu hơn), rồi câu ở chỗ mới
  const again = await moveSeat(page, [to!])
  expect(again).toBeTruthy()
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'walking', SLOW)
  // đổi chỗ giữa chừng: lần đang đi xong ngay, lần mới đi tiếp
  const third = await moveSeat(page, [again!])
  expect(third).toBeTruthy()
  await expect(app(page)).toHaveAttribute('data-seat', third!)
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'walking', SLOW)
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle', SLOW)
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
  await castLine(page)
})

test('chạm để bỏ qua; giảm chuyển động thì nhảy thẳng sang chỗ mới', async ({ page }) => {
  test.setTimeout(150_000)
  await enterShift(page, '/?fast=1&seed=3&store=local', '3d', 4)
  await sceneReady(page)
  // đứng hình giữa lần đi (chỉ dùng cho test, ảnh kiểm): chạm thì vẫn tới nơi ngay
  await page.evaluate(() => ((globalThis as unknown as { __canThuWalkHold: number }).__canThuWalkHold = 2))
  expect(await moveSeat(page, ['bo_dap'])).toBeTruthy()
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'walking', SLOW)
  await page.getByTestId('seat-walk-skip').click({ position: { x: 40, y: 300 } })
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle', SLOW)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const seat = await page.evaluate(() => (globalThis as unknown as { __canThu: St }).__canThu.getState().player.seats.ho_dong_xanh)
  expect(await moveSeat(page, [seat!])).toBeTruthy()
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle')
  await page.waitForTimeout(500)
  await expect(app(page)).toHaveAttribute('data-seat-walk', 'idle')
  await castLine(page)
})
