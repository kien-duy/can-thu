import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Mặt cắt 2D: chọn trong Cài đặt, cảnh vẽ bằng SVG (không có canvas WebGL, không tải Scene3D, không tải model .glb), bóng cá theo kế hoạch cắn,
 * người câu gồng khi giữ nút. CS_SHOTS=<thư mục> thì chụp thêm ảnh từng lúc để xem bằng mắt.
 */
const shots = process.env.CS_SHOTS

test('mặt cắt 2D: chọn trong Cài đặt, không gắn 3D, quăng, giật, kéo và vớt được cá', async ({ page }, info) => {
  test.setTimeout(150_000)
  const scene3d: string[] = []
  const models: string[] = []
  page.on('request', (r) => {
    if (/Scene3D/.test(r.url())) scene3d.push(r.url())
    if (/\.glb(\?|$)/.test(r.url())) models.push(r.url())
  })
  const shot = async (name: string) => {
    if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-${name}.png` })
  }

  await enterShift(page)
  await page.getByTestId('more').click()
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByTestId('set-scene').getByRole('button', { name: '2D', exact: true }).click()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:prefs') ?? '{}').scene)).toBe('2d')

  // đang ở chế độ văn phòng: chuyển sang cảnh, nút trong menu nay mang tên mặt cắt
  await page.getByTestId('more').click()
  await page.getByRole('button', { name: 'Mặt cắt 2D' }).click()
  await expect(app(page)).toHaveAttribute('data-scene', '2d')
  const cs = page.getByTestId('cross-section')
  await expect(cs).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.getByTestId('surface')).toBeVisible()

  await castLine(page)
  await expect(page.getByTestId('float-2d')).toBeVisible()
  await page.waitForTimeout(250)
  await shot('1-waiting')

  // bóng cá chỉ tới khi kế hoạch cắn tới giờ rỉa
  await expect(cs).toHaveAttribute('data-shadow', 'nibble', { timeout: 30_000 })
  await expect(page.getByTestId('bite-shadow')).toHaveCount(1)
  await shot('2-nibbling')

  await strikeOnWindow(page)
  await expect(app(page)).toHaveAttribute('data-phase', 'fighting')
  await expect(cs).toHaveAttribute('data-shadow', 'hooked')
  const angler = page.getByTestId('angler')
  await expect(angler).toHaveAttribute('data-straining', 'no')
  await page.keyboard.down('Space')
  await expect(angler).toHaveAttribute('data-straining', 'yes')
  await expect(cs).toHaveAttribute('data-line', 'taut')
  await page.waitForTimeout(300)
  await shot('3-fighting-straining')
  await page.keyboard.up('Space')
  await expect(angler).toHaveAttribute('data-straining', 'no')

  await fightUntilLandable(page)
  await expect(page.getByTestId('primary')).toHaveText('Vớt')
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(cs).toHaveAttribute('data-shadow', 'lifted')
  await expect(page.getByTestId('lifted-fish')).toBeVisible()
  await page.waitForTimeout(700)
  await shot('4-landed')
  await expect(page.getByText(/vào rọng/)).toBeVisible()

  await expect(page.locator('canvas')).toHaveCount(0)
  expect(scene3d).toEqual([])
  expect(models).toEqual([]) // model 3D (.glb) chỉ tải khi cảnh 3D gắn
})

/** Giữ nút chính ms mili giây rồi thả (quăng); trả về chỗ phao rơi (px) theo mặt cắt và tầm quăng sim tính (m). */
async function castFor(page: Page, ms: number) {
  const btn = page.getByTestId('primary')
  await btn.hover()
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  const float = page.getByTestId('float-2d')
  await expect(float).toHaveAttribute('data-flying', 'no')
  return { x: Number(await float.getAttribute('data-x')), m: Number(await float.getAttribute('data-cast-m')) }
}

/** Số điểm trên viền các bóng cá đang nằm trong phần đất (bờ, đáy), lấy mẫu dọc theo hình bóng. */
async function fishInEarth(page: Page) {
  return page.evaluate(() => {
    const ground = document.querySelector<SVGPathElement>('[data-testid=ground-2d]')!
    const toGround = ground.getCTM()!.inverse()
    let bad = 0
    for (const path of Array.from(document.querySelectorAll<SVGPathElement>('[data-testid=water-fish] path'))) {
      const m = toGround.multiply(path.getCTM()!)
      const len = path.getTotalLength()
      for (let i = 0; i < 24; i++) {
        const q = path.getPointAtLength((len * i) / 24)
        const p = new DOMPoint(q.x, q.y).matrixTransform(m)
        if (ground.isPointInFill(new DOMPoint(p.x, p.y))) bad++
      }
    }
    return bad
  })
}

for (const [w, h] of [
  [375, 812],
  [1280, 800],
] as const) {
  test(`mặt cắt 2D ${w}×${h}: quăng nhẹ rơi gần bờ, quăng mạnh rơi xa; xả mồi có nắm mồi bay và ổ ở đáy; bóng cá không chui vào đất`, async ({ page }, info) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: w, height: h })
    await page.addInitScript(() => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' })))
    await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
    await expect(page.getByTestId('cross-section')).toBeVisible()
    const shot = async (name: string) => {
      if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-${w}-${name}.png` })
    }

    // xả mồi trước khi quăng: nắm mồi bay ra, chìm, vỡ vụn, rồi đám đục ở đáy
    await page.getByRole('button', { name: 'Xả đáy' }).click()
    await expect(page.getByTestId('chum-air').or(page.getByTestId('chum-sinking')).first()).toBeVisible()
    await shot('chum-1-throw')
    await expect(page.getByTestId('chum-cloud')).toBeVisible()
    await expect(page.getByTestId('chum-sinking')).toBeVisible()
    await page.waitForTimeout(1_200)
    await shot('chum-2-crumbs')

    const soft = await castFor(page, 230)
    await shot('cast-soft')
    expect(await fishInEarth(page)).toBe(0)
    // giật sớm cho hết lượt, rồi quăng hết sức
    await page.keyboard.press('Space')
    await expect(app(page)).toHaveAttribute('data-phase', 'result')
    await page.getByTestId('primary').click()
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
    const full = await castFor(page, 1_400)
    await shot('cast-full')
    expect(full.m).toBeGreaterThan(soft.m)
    // thang mét theo cần quăng xa nhất (dMax + 2,5 m): cần tre ở khung dọc 375 px chỉ còn ~60 px từ mép gần tới hết
    // sức, và quăng "nhẹ" 230 ms trên trình duyệt chậm có thể nạp hơn 230 ms, nên ngưỡng khung dọc là 30 px
    expect(full.x - soft.x).toBeGreaterThan(w < h ? 30 : 200)

    // bóng cá lượn qua lại một lúc: không lúc nào chui vào bờ hay đáy
    for (let i = 0; i < 8; i++) {
      expect(await fishInEarth(page)).toBe(0)
      await page.waitForTimeout(400)
    }
    await shot('fish')
  })
}

/**
 * Bóng cá lượn không vẽ lại giật cục: đo vị trí mõm và chóp đuôi của từng bóng mỗi khung hình (requestAnimationFrame).
 * Trước khi sửa, mỗi lần quay đầu bóng lật ngay quanh mõm (đuôi nhảy 75–147 px trong một khung) và mõm nhảy 20–77 px
 * vì đáy dưới thân đổi bên. Đường lượn tính theo đồng hồ thật, nên cố định giờ bắt đầu để chắc có vài lần quay đầu trong lúc đo
 * (seed 3: quay đầu ở giây thứ ~4,5, ~7,7, ~8,2 kể từ giờ cài).
 */
for (const [w, h] of [
  [375, 812],
  [1280, 800],
] as const) {
  test(`mặt cắt 2D ${w}×${h}: bóng cá lượn trôi đều từng khung hình, quay đầu êm, không gắn lại`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: w, height: h })
    await page.clock.install({ time: new Date('2026-06-01T10:00:09').getTime() })
    await page.addInitScript(() => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' })))
    await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
    await expect(page.getByTestId('cross-section')).toBeVisible()
    const r = await page.evaluate(
      (ms) =>
        new Promise<{ snout: number; tail: number; turns: number; remounts: number; nodes: number; frames: number }>((resolve) => {
          const root = document.querySelector('[data-testid=ambient-shadows]')!
          let remounts = 0
          const mo = new MutationObserver((list) => {
            for (const m of list) remounts += m.addedNodes.length + m.removedNodes.length
          })
          mo.observe(root, { subtree: true, childList: true })
          const read = (g: Element) => {
            const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '')!
            const [x, y, sx] = [+m[1]!, +m[2]!, +m[3]!]
            return { x, y, sx, tail: x - 60 * sx }
          }
          const seen = new Set<Element>()
          const prev = new Map<Element, ReturnType<typeof read>>()
          let snout = 0
          let tail = 0
          let turns = 0
          let frames = 0
          let start = 0
          let last = 0
          const step = (now: number) => {
            if (!start) start = last = now
            // khung hình dài (máy tải nặng) thì quy về bước 16,7 ms
            const per = Math.max(1, (now - last) / 16.7)
            last = now
            frames++
            for (const g of Array.from(root.children)) {
              seen.add(g)
              const p = read(g)
              const q = prev.get(g)
              if (q) {
                snout = Math.max(snout, Math.hypot(p.x - q.x, p.y - q.y) / per)
                tail = Math.max(tail, Math.hypot(p.tail - q.tail, p.y - q.y) / per)
                if (Math.sign(p.sx) !== Math.sign(q.sx)) turns++
              }
              prev.set(g, p)
            }
            if (now - start < ms) requestAnimationFrame(step)
            else {
              mo.disconnect()
              resolve({ snout, tail, turns, remounts, nodes: seen.size, frames })
            }
          }
          requestAnimationFrame(step)
        }),
      8_000,
    )
    expect(r.frames).toBeGreaterThan(30)
    expect(r.turns).toBeGreaterThan(0) // đo được ít nhất một lần quay đầu, không thì phép đo vô nghĩa
    expect(r.remounts).toBe(0)
    expect(r.nodes).toBe(6) // sáu bóng, giữ nguyên phần tử suốt lúc đo
    expect(r.snout).toBeLessThan(12)
    expect(r.tail).toBeLessThan(12)
  })
}

for (const [w, h] of [
  [375, 812],
  [1280, 800],
] as const) {
  test(`mặt cắt 2D ${w}×${h}: sinh vật ghé qua hiện trong cảnh, thông báo nói chỗ nhìn`, async ({ page }, info) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width: w, height: h })
    await page.clock.install({ time: new Date(2026, 11, 1, 10, 0) })
    await page.addInitScript(() => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' })))
    await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
    await expect(page.getByTestId('cross-section')).toBeVisible()
    // hẹn lượt ghé kế tiếp ngay sau đây: đi đúng đường của store (đếm lượt, ghi sổ, thông báo), chỉ chọn trước con nào
    // ghi lại mọi thông báo (máy tải nặng thì thông báo có thể đã tắt trước khi kịp đọc trên trang)
    await page.evaluate(() => {
      const g = globalThis as unknown as { __toasts: string[]; __canThu: { getState(): { toasts: { short?: string; text: string }[] }; setState(s: object): void; subscribe(f: (s: { toasts: { short?: string; text: string }[] }) => void): void } }
      g.__toasts = []
      g.__canThu.subscribe((st) => {
        for (const t of st.toasts) if (!g.__toasts.includes(t.short ?? t.text)) g.__toasts.push(t.short ?? t.text)
      })
      g.__canThu.setState({ visitor: undefined, nextVisit: { creatureId: 'buom_vang', at: Date.now() + 300, untilMs: 8_000 } })
    })
    const v = page.getByTestId('visitor-2d')
    await expect(v).toHaveAttribute('data-creature', 'buom_vang', { timeout: 10_000 })
    await expect(v).toHaveAttribute('data-where', 'rod')
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as { __toasts: string[] }).__toasts)).toContain('Bướm vàng quanh cần câu · mới')
    await expect(v).toHaveAttribute('data-stage', 'stay', { timeout: 6_000 })
    if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-${w}-visitor.png` })
    // nằm trong khung, không sau khung phao cận cảnh hay thẻ trạng thái
    const box = (await v.boundingBox())!
    expect(box.width).toBeGreaterThan(10)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(w)
    for (const sel of ['.float-view', '.topbar .status']) {
      const o = await page.locator(sel).first().boundingBox()
      if (!o) continue
      const hit = box.x < o.x + o.width && box.x + box.width > o.x && box.y < o.y + o.height && box.y + box.height > o.y
      expect(hit, `sinh vật nằm sau ${sel}`).toBe(false)
    }
    // hết lượt ghé thì không còn vẽ (?fast=1 hẹn lượt sau ngay sau lượt này, nên kết thúc lượt bằng tay và dời lượt sau thật xa)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { setState(s: object): void } }).__canThu
      s.setState({ visitor: undefined, nextVisit: { creatureId: 'buom_vang', at: Date.now() + 3_600_000, untilMs: 1000 } })
    })
    await expect(v).toHaveCount(0)
  })
}
