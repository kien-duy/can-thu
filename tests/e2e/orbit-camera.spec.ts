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
/**
 * Vé 4 giờ (?fast=1: 4 phút thật), dài hơn thời hạn của mọi test ở đây. Vé 1 giờ chỉ 60 s thật: máy tải nặng thì
 * test chạy quá 60 s, ca hết giữa chừng, bảng hết ca che nút quăng (locator.hover chờ tới hết giờ test).
 */
const enter = (page: Page) => enterShift(page, URL, '3d', 4)

/**
 * Chạm (nháy) hai lần ở (x, y) trên canvas: cả bốn sự kiện gửi liền trong một lần chạy JS của trang, nên khoảng
 * cách giữa chúng gần 0 ms dù máy chậm cỡ nào. Chờ bằng setTimeout giữa các lần chạm thì máy tải nặng có khi trễ
 * 300–570 ms, quá ngưỡng chạm đúp (giữ < 350 ms, hai lần nhấc cách nhau < 400 ms) và test hỏng ngẫu nhiên.
 * Với chuột, page.mouse.dblclick cũng gửi từng sự kiện một qua giao thức điều khiển, có độ trễ như vậy.
 */
const doubleTap = (page: Page, x: number, y: number, pointerType: 'mouse' | 'touch') =>
  page.locator('canvas').evaluate(
    (el, [x, y, pointerType]) => {
      const init = { pointerId: 9, pointerType, isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }
      for (let i = 0; i < 2; i++) {
        el.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
        el.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }))
      }
    },
    [x, y, pointerType] as const,
  )

async function openAnglerView(page: Page) {
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await page.getByRole('button', { name: 'Xem người câu' }).click()
  await expect(page.getByRole('button', { name: 'Về góc câu' })).toBeVisible()
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  // người câu ngồi ghế: ghế hiện trong khung hình
  await expect(app(page)).toHaveAttribute('data-angler-stool', 'visible', SLOW)
}

/**
 * Test trận kéo dưới đây kiểm camera và mặt kéo cá, không kiểm phản xạ giật hay kỹ năng kéo; nhưng lượt câu chạy theo
 * giờ thật: cửa sổ giật chưa tới 1 s, và không ai kéo thì cá chạy xa rồi sổng sau vài giây. Máy tải nặng vẽ 3D bằng
 * phần mềm có khi chặn trang lâu hơn thế, nên test hỏng ngẫu nhiên (lỡ hết cửa sổ giật, hoặc cá sổng trước khi kịp
 * thử rê). Móc vào store (?fast=1) ngay khi trạng thái đổi, trước mọi khung hình sau đó: lượt câu vừa lên kế hoạch thì
 * nới cửa sổ giật đợt đầu ra 60 s (bỏ các đợt sau và nhịp ăn), đang kéo thì giữ cá trong 10 m (keep = false: không giữ,
 * cá chạy xa rồi sổng).
 */
async function holdFish(page: Page, keep = true) {
  await page.evaluate((keep) => {
    type Round = { nibbleStart: number; strikeOpen: number; strikeClose: number }
    type Game = { phase: string; bite?: Round & { empty?: boolean; rounds?: Round[] }; fight?: { distanceM: number } }
    type Store = { getState(): { game: Game }; setState(s: object): void; subscribe(f: (s: { game: Game }) => void): () => void }
    const store = (globalThis as unknown as { __canThu: Store }).__canThu
    store.subscribe(({ game }) => {
      const b = game.bite
      if (b && !b.empty && b.strikeClose - b.strikeOpen < 60_000) {
        const first = { ...(b.rounds?.[0] ?? b) }
        first.strikeClose = first.strikeOpen + 60_000
        // bỏ cả nhịp ăn (diếc): cửa sổ 60 s giật lúc nào cũng dính
        store.setState({ game: { ...game, bite: { ...b, strikeClose: first.strikeClose, rounds: [first], beat: undefined } } })
      } else if (keep && game.phase === 'fighting' && game.fight && game.fight.distanceM > 10) {
        store.setState({ game: { ...game, fight: { ...game.fight, distanceM: 10 } } })
      }
    })
  }, keep)
}

async function canvasCentre(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!
  return { x: box.x + box.width * 0.5, y: box.y + box.height * 0.45, w: box.width }
}

test('"Xem người câu" thấy thân người chơi, "Về góc câu" quay về; rê trên cảnh xoay camera mà không quăng', async ({ page }) => {
  test.setTimeout(120_000) // nhiều bước chờ camera lượn trên cảnh 3D vẽ bằng phần mềm, như test trận kéo bên dưới
  await enter(page)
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
  await doubleTap(page, c.x, c.y, 'mouse')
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
  // CI vẽ 3D bằng phần mềm: mở game, đổi góc rộng, xem người câu có lúc quá 60 s
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await page.getByRole('button', { name: 'Góc rộng toàn cảnh' }).click()
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  await openAnglerView(page)
  // không lượn: từ "orbit" về thẳng "default", không qua "returning" (lượn về). Ghi lại các giá trị data-camera
  // bằng MutationObserver thay vì đếm khung hình: trên CI vẽ 3D bằng phần mềm có lúc cả phút không lên khung hình
  // nào, requestAnimationFrame không chạy và test treo (run 46805107444).
  const seen = await page.getByRole('button', { name: 'Về góc câu' }).evaluate(
    (btn) =>
      new Promise<string[]>((done) => {
        const root = document.querySelector<HTMLElement>('[data-testid=app]')!
        const modes: string[] = []
        const finish = () => {
          obs.disconnect()
          done(modes)
        }
        const obs = new MutationObserver(() => {
          const m = root.dataset.camera ?? ''
          if (modes[modes.length - 1] !== m) modes.push(m)
          if (m === 'default') finish()
        })
        obs.observe(root, { attributes: true, attributeFilter: ['data-camera'] })
        setTimeout(finish, 20_000)
        btn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      }),
  )
  expect(seen).toEqual(['default'])
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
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
  await enter(page)
  await expect(app(page)).toHaveAttribute('data-fight-style', 'drag')
  await holdFish(page)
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

test('góc rộng: vào trận kéo thì camera về góc ngồi câu (thấy cần), hết trận quay lại góc rộng', async ({ page }) => {
  test.setTimeout(120_000)
  await enter(page)
  await page.locator('summary', { hasText: 'Thêm' }).click()
  await page.getByRole('button', { name: 'Góc rộng toàn cảnh' }).click()
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  // không giữ cá: không ai kéo thì cá chạy xa rồi sổng, trận kéo tự hết
  await holdFish(page, false)
  await castLine(page)
  await strikeOnWindow(page)
  await expect(app(page)).toHaveAttribute('data-phase', /fighting|landable/)
  // góc ngồi câu: camera là mắt người câu, không vẽ thân (ở góc rộng thì thấy thân)
  await expect(app(page)).toHaveAttribute('data-angler', 'hidden', SLOW)
  await expect(app(page)).toHaveAttribute('data-camera', 'default')
  // Kết thúc trận ngay: đẩy cá ra quá ESCAPE_DISTANCE_M (25 m), nhịp tick sau là sổng. Chờ cá tự chạy xa thì hỏng
  // trên CI webkit: vẽ 3D bằng CPU dưới 1 khung hình/giây, mỗi tick trận kéo chỉ tiến tối đa MAX_FIGHT_TICK_MS (1 s)
  // nên thời gian game chậm hơn đồng hồ thật nhiều lần, quá 60 s vẫn "fighting" (PR #34, #35, 2026-12-05).
  await page.evaluate(() => {
    type Game = { phase: string; fight?: { distanceM: number } }
    const store = (globalThis as unknown as { __canThu: { getState(): { game: Game }; setState(s: object): void } }).__canThu
    const { game } = store.getState()
    if (game.fight) store.setState({ game: { ...game, fight: { ...game.fight, distanceM: 30 } } })
  })
  await expect(app(page)).toHaveAttribute('data-phase', 'result', SLOW)
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
})

test.describe('điện thoại 375×812', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

  test('nút "Về góc câu" to ít nhất 44 px, không tràn; ngón tay rê để xoay, chạm hai lần để về', async ({ page }) => {
    test.setTimeout(90_000)
    await enter(page)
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
    await doubleTap(page, c.x, c.y, 'touch')
    await expect(app(page)).toHaveAttribute('data-camera', 'default', SLOW)
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  })
})

test('Cửa hàng → Trang trí → "Thử" áo: camera quay sang người câu, áo đổi màu; bỏ thử thì về góc câu', async ({ page }) => {
  await enter(page)
  await page.getByTestId('open-shop').click()
  await page.getByTestId('tab-looks').click()
  await page.getByTestId('cosmetic-try-ao_ran_ri').click()
  await expect(page.getByTestId('try-bar')).toHaveAttribute('data-slot', 'outfit')
  await expect(app(page)).toHaveAttribute('data-camera', 'orbit')
  await expect(app(page)).toHaveAttribute('data-angler', 'visible', SLOW)
  await page.getByTestId('try-end').click()
  // đang lượn về hoặc đã về góc câu (máy test vẽ 3D bằng phần mềm có khi lượn quá lâu)
  await expect(app(page)).toHaveAttribute('data-camera', /^(returning|default)$/)
  await expect(page.getByTestId('tab-looks')).toBeVisible()
})
