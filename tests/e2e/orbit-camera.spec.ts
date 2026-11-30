import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, strikeOnWindow } from './helpers'

/**
 * Camera xoay quanh người câu (ngoài trận kéo): Thêm → "Xem người câu", nút "Về góc câu", rê/lăn/chạm hai lần trên
 * cảnh 3D; vào trận kéo thì camera về góc mặc định và mặt kéo cá "rê" chạy như cũ.
 * App ghi data-camera (default | orbit | returning), data-angler (visible | hidden: cảnh 3D có vẽ thân người chơi) và
 * data-angler-stool (visible | hidden: ghế nhựa người chơi ngồi có hiện và nằm trong khung hình).
 * Cần WebGL (như các test cảnh 3D trong m3.spec.ts): không có thì bỏ qua.
 */
test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ page }) => {
  await page.goto('about:blank')
  const webgl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  })
  test.skip(!webgl, 'trình duyệt không có WebGL (vd. Firefox không giao diện trên CI)')
  // Ép cảnh 3D: máy cảm ứng ≤4 nhân thì game mặc định cảnh 2D (deviceDefaults), mà máy CI chỉ có 2–4 nhân, nên
  // test điện thoại trên CI rơi vào 2D và không có nút "Xem người câu" (trên máy nhiều nhân thì vẫn qua).
  await page.addInitScript(() => {
    if (!localStorage.getItem('can-thu:prefs')) localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '3d' }))
  })
})

const URL = '/?fast=1&seed=3&store=local'
/** máy test vẽ 3D bằng phần mềm, có khi vài khung hình mỗi giây: chờ camera lượn xong lâu hơn mặc định */
const SLOW = { timeout: 20_000 }

async function openAnglerView(page: Page) {
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await page.getByRole('button', { name: 'Xem người câu' }).click()
  await expect(page.getByRole('button', { name: 'Về góc câu' })).toBeVisible()
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  // người câu ngồi ghế: ghế hiện trong khung hình
  await expect(app(page)).toHaveAttribute('data-angler-stool', 'visible', SLOW)
}

async function canvasCentre(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.45, w: box.width }
}

test('"Xem người câu" thấy thân người chơi, "Về góc câu" quay về; rê trên cảnh xoay camera mà không quăng', async ({ page }) => {
  test.setTimeout(90_000)
  await enterShift(page, URL, '3d')
  await expect(page.locator('canvas')).toHaveCount(1, SLOW)
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
  // góc ngồi câu: camera là mắt người chơi, không vẽ thân (cả ghế)
  await expect(app(page)).toHaveAttribute('data-angler', 'hidden', SLOW)
  await expect(app(page)).toHaveAttribute('data-angler-stool', 'hidden')
  await expect(page.getByTestId('cam-back')).toHaveCount(0)

  await openAnglerView(page)
  await page.getByRole('button', { name: 'Về góc câu' }).click()
  await expect(page.getByTestId('cam-back')).toHaveCount(0)
  await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)
  await expect(app(page)).toHaveAttribute('data-angler', 'hidden', SLOW)

  // rê chuột trên cảnh: xoay camera, không quăng câu, không giật
  const c = await canvasCentre(page)
  await page.mouse.move(c.x, c.y)
  await page.mouse.down()
  await page.mouse.move(c.x - c.w * 0.2, c.y + 30, { steps: 6 })
  await page.mouse.up()
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  await expect(page.getByTestId('cam-back')).toBeVisible()
  // lăn chuột: lại gần/ra xa, vẫn xoay
  await page.mouse.wheel(0, 300)
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  // nháy đúp: về góc câu
  await page.mouse.dblclick(c.x, c.y)
  await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')

  // bắt đầu quăng thì camera tự lượn về
  await openAnglerView(page)
  await castLine(page)
  await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)
  // mở lại trang: không nhớ góc xoay
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
})

test('góc rộng vẫn thấy thân người chơi; giảm chuyển động thì camera nhảy thẳng về, không lượn', async ({ page }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enterShift(page, URL, '3d')
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await page.getByRole('button', { name: 'Góc rộng toàn cảnh' }).click()
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  await openAnglerView(page)
  await page.getByRole('button', { name: 'Về góc câu' }).click()
  // không lượn: về ngay ở khung hình kế tiếp (lượn thì mất ~1,5 s)
  await expect(app(page)).toHaveAttribute('data-camera', 'default', { timeout: 1500 })
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW) // về góc rộng, không phải góc ngồi
})

test('vào trận kéo thì camera về góc mặc định, mặt kéo cá "rê" dòng cần như cũ và không xoay camera', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-prefs')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '3d', fightStyle: 'drag' }))
      sessionStorage.setItem('e2e-prefs', '1')
    }
  })
  await enterShift(page, URL, '3d')
  await expect(app(page)).toHaveAttribute('data-fight-style', 'drag')
  await openAnglerView(page)
  // đang lượn về sau khi quăng: xoay lại camera trong lúc chờ cá (vẫn được phép), rồi giật
  await castLine(page)
  const c = await canvasCentre(page)
  await page.mouse.move(c.x, c.y)
  await page.mouse.down()
  await page.mouse.move(c.x + c.w * 0.2, c.y, { steps: 6 })
  await page.mouse.up()
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await strikeOnWindow(page)
  await expect(app(page)).toHaveAttribute('data-phase', 'fighting')
  // về ngay góc mặc định, không còn nút về, menu không cho xoay
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
  await expect(page.getByTestId('cam-back')).toHaveCount(0)
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await expect(page.getByRole('button', { name: 'Xem người câu' })).toBeDisabled()
  await page.locator('summary', { hasText: 'Thêm' }).click()

  // phím A/D vẫn dòng cần
  const pad = page.getByTestId('fight-pad')
  await page.keyboard.down('KeyD')
  await expect(pad).toHaveAttribute('data-rod-side', '1')
  await page.keyboard.up('KeyD')
  await expect(pad).toHaveAttribute('data-rod-side', '0')

  // rê chuột trên mặt kéo cá: dòng cần như drag-fight.spec.ts, camera đứng yên
  const box = (await pad.boundingBox())!
  const y = box.y + box.height * 0.4
  await page.mouse.move(box.x + box.width * 0.1, y)
  await expect(pad).toHaveAttribute('data-rod-side', '-1')
  await page.mouse.move(box.x + box.width * 0.9, y, { steps: 4 })
  await expect(pad).toHaveAttribute('data-rod-side', '1')
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 2 })
  await expect(pad).toHaveAttribute('data-rod-side', '0')
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
})

test.describe('điện thoại 375×812', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

  test('nút "Về góc câu" to ít nhất 44 px, không tràn; ngón tay rê để xoay, chạm hai lần để về', async ({ page }) => {
    test.setTimeout(90_000)
    await enterShift(page, URL, '3d')
    await openAnglerView(page)
    const m = await page.evaluate(() => {
      const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect()
      const b = r('[data-testid=cam-back]')
      const bar = r('.topbar')
      const action = r('.action')
      return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, b: { x: b.left, y: b.top, r: b.right, bt: b.bottom, w: b.width, h: b.height }, barBottom: bar.bottom, actionTop: action.top }
    })
    expect(m.sw).toBeLessThanOrEqual(m.iw)
    expect(m.sh).toBeLessThanOrEqual(m.ih)
    expect(Math.min(m.b.w, m.b.h)).toBeGreaterThanOrEqual(44)
    expect(m.b.x).toBeGreaterThanOrEqual(0)
    expect(m.b.r).toBeLessThanOrEqual(m.iw)
    expect(m.b.y).toBeGreaterThanOrEqual(m.barBottom) // dưới thanh trên, không đè menu
    expect(m.b.bt).toBeLessThanOrEqual(m.actionTop) // trên thanh hành động
    await page.getByRole('button', { name: 'Về góc câu' }).tap()
    await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)

    // ngón tay rê trên cảnh (sự kiện con trỏ kiểu touch): xoay, không quăng
    const touch = (type: string, x: number, y: number) =>
      page.locator('canvas').evaluate(
        (el, [type, x, y]) => el.dispatchEvent(new PointerEvent(type as string, { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x as number, clientY: y as number, bubbles: true })),
        [type, x, y] as const,
      )
    const c = await canvasCentre(page)
    await touch('pointerdown', c.x, c.y)
    for (let i = 1; i <= 6; i++) await touch('pointermove', c.x - i * 15, c.y)
    await touch('pointerup', c.x - 90, c.y)
    await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
    // chạm hai lần (trong một lần gọi: độ trễ của Playwright giữa hai lần chạm có thể quá khoảng chạm đúp)
    await page.locator('canvas').evaluate(async (el, [x, y]) => {
      const init = { pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }
      for (let i = 0; i < 2; i++) {
        el.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
        await new Promise((ok) => setTimeout(ok, 40))
        el.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }))
        await new Promise((ok) => setTimeout(ok, 80))
      }
    }, [c.x, c.y] as const)
    await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  })
})
