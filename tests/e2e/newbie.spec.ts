import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift } from './helpers'

/**
 * Những chỗ người mới dễ rối (chơi thử 2026-12-01): bảng Mồi ghi rõ bài cho loài nào, hợp bao nhiêu với nước hôm
 * nay; trộn chậu mới thì hỏi lại; Cân phao giải thích "nấc" và "độ báo"; mở Chuẩn bị với một bài chọn sẵn
 * (openTrayWithRecipe, nút "Trộn bài này" ở Nhiệm vụ gọi); tên hồ trên thẻ trạng thái (máy tính); khung phao to hơn
 * lúc cá rỉa (điện thoại); vé ghi "giờ thật"; sinh vật chỉ báo lần đầu gặp. NEWBIE_SHOTS=thư-mục thì chụp ảnh.
 */
const shots = process.env.NEWBIE_SHOTS
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${test.info().project.name}-${page.viewportSize()!.width}-${name}.png` })
}

type Store = { getState(): Record<string, unknown> & { openTrayWithRecipe(r: unknown): void }; setState(s: object): void }
const store = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: Store }).__canThu.getState().visits as number)

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('vé ghi giờ thật, link Cách chơi cạnh nút ngôn ngữ', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('can-thu:view', 'office'))
      await page.goto('/?fast=1&seed=3&store=local')
      // game nhanh gấp đôi (sim/speed.ts): vé 1 giờ chỉ 30 phút thật, nên vé ghi thẳng thời gian thật
      await expect(page.getByTestId('ticket-1')).toContainText('30 phút (giờ thật)')
      await expect(page.getByTestId('ticket-2')).toContainText('1 tiếng (giờ thật)')
      await expect(page.getByTestId('ticket-4')).toContainText('2 tiếng (giờ thật)')
      await expect(page.getByTestId('picker-help')).toBeVisible()
      await shot(page, 'ticket')
    })

    test('bảng Mồi: bài mẫu của hồ có tên nguyên liệu, loài, % hợp nước hôm nay; trộn mới thì hỏi lại', async ({ page }) => {
      await enterShift(page)
      // bài mẫu đổi theo nước hôm nay: cho kho đủ mọi nguyên liệu để bấm bài nào cũng trộn được ngay
      await page.evaluate(() => {
        const s = (globalThis as unknown as { __canThu: Store }).__canThu
        const all = Object.fromEntries(['bot_nen', 'bot_tom', 'bot_sua_ngo', 'cam_rang', 'ngo_u_chua', 'tinh_chua', 'bot_ra', 'bot_keo', 'giun_dat', 'oc_xay'].map((id) => [id, 20]))
        s.setState({ player: { ...(s.getState().player as object), stock: all } })
      })
      await page.getByTestId('open-tray').click()
      await page.getByTestId('tab-bait').click()
      const ro = page.getByTestId('template-row-ro_phi_den')
      await expect(ro.locator('.recipe-scoops .ico-chip').first()).toHaveText(/^\d+ \S/)
      await expect(page.getByTestId('template-for-ro_phi_den')).toHaveText(/^Cho Rô phi đen \d+%(, [^·]+ \d+%)* · nước [\d,]+ °C · \S/)
      await expect(page.getByTestId('template-for-chep')).toContainText('Chép')
      await shot(page, 'bait')
      // chậu khởi đầu còn 40 lần móc: bấm một bài thì hỏi lại, "Giữ chậu" không trộn gì
      await page.getByTestId('template-chep').click()
      await expect(page.getByTestId('mix-confirm')).toContainText('còn 40 lần móc')
      await expect(page.getByTestId('mix-confirm-yes')).toBeFocused()
      await shot(page, 'confirm')
      await page.getByTestId('mix-confirm-keep').click()
      await expect(page.getByTestId('mix-confirm')).toHaveCount(0)
      await expect(page.getByTestId('bowl')).toContainText('Rô phi (tanh, hơi chua) · còn 40 lần móc')
      // "Trộn mới" thì trộn
      await page.getByTestId('template-chep').click()
      await page.getByTestId('mix-confirm-yes').click()
      await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Chép · còn 40 lần móc')
      // chậu còn ít (dưới 5 lần móc): trộn luôn, không hỏi
      await page.evaluate(() => {
        const s = (globalThis as unknown as { __canThu: Store }).__canThu
        const p = s.getState().player as { bowl: object }
        s.setState({ player: { ...p, bowl: { ...p.bowl, uses: 4 } } })
      })
      await page.getByTestId('auto-mix').click()
      await expect(page.getByTestId('mix-confirm')).toHaveCount(0)
      await expect(page.getByTestId('bowl')).toContainText('Bài mẫu cho Rô phi đen · còn 40 lần móc')
    })

    test('Cân phao: nút ⓘ giải thích nấc và độ báo của phao', async ({ page }) => {
      await enterShift(page)
      await page.getByTestId('open-tray').click()
      await page.getByTestId('info-signal').click()
      await expect(page.getByText(/so với mức chuẩn 100%/)).toBeVisible()
      await page.getByTestId('info-marks').click()
      await expect(page.getByText(/mỗi đốt là một nấc/)).toBeVisible()
      await shot(page, 'rig-info')
    })

    test('mở Chuẩn bị với một bài chọn sẵn (openTrayWithRecipe)', async ({ page }) => {
      await enterShift(page)
      const open = (r: unknown) => page.evaluate((r) => (globalThis as unknown as { __canThu: Store }).__canThu.getState().openTrayWithRecipe(r), r)
      await open('giun')
      await expect(page.getByTestId('tab-bait')).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByTestId('recipe-row-giun')).toHaveAttribute('data-picked', 'true')
      await expect(page.getByTestId('recipe-giun')).toBeFocused()
      await expect(page.locator('[data-picked]')).toHaveCount(1)
      // chưa trộn gì: người chơi tự bấm
      await expect(page.getByTestId('bowl')).toContainText('Rô phi')
      // bảng đang mở, gọi lại với bài khác: đổi bài chọn; đang ở tab khác thì về tab Mồi
      await page.getByTestId('tab-rig').click()
      await open({ id: 'oc' })
      await expect(page.getByTestId('tab-bait')).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByTestId('recipe-row-oc')).toHaveAttribute('data-picked', 'true')
      await expect(page.locator('[data-picked]')).toHaveCount(1)
      // chậu tự trộn: điền sẵn số muỗng vào phần Tự trộn
      await open({ scoops: { bot_nen: 3, bot_tom: 2 } })
      await expect(page.getByTestId('mix-custom')).toHaveText('Trộn 5 muỗng')
      await expect(page.getByTestId('mix-custom')).toBeFocused()
      // đóng rồi mở Chuẩn bị bình thường: không chọn gì, về tab Cân phao
      await page.getByTestId('sheet-close').click()
      // chuột còn nằm trên thẻ trạng thái (nút Đóng ở góc trên) thì phần chi tiết mở ra che nút Chuẩn bị ở 375 px
      await page.mouse.move(viewport.width / 2, viewport.height - 200)
      await page.getByTestId('open-tray').click()
      await expect(page.getByTestId('tab-rig')).toHaveAttribute('aria-selected', 'true')
      await page.getByTestId('tab-bait').click()
      await expect(page.locator('[data-picked]')).toHaveCount(0)
    })
  })
}

test('thẻ trạng thái: tên hồ ở hàng chính trên máy tính, điện thoại chỉ trong phần chi tiết', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
  await expect(page.getByTestId('hud-loc')).toBeVisible()
  await expect(page.getByTestId('hud-loc')).toHaveText('Hồ Đồng Xanh')
  await shot(page, 'status')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(page.getByTestId('hud-loc')).toBeHidden()
  await page.getByTestId('status-toggle').click()
  await expect(page.getByTestId('status-details')).toContainText('Hồ Đồng Xanh')
  await shot(page, 'status')
})

test('điện thoại: khung phao to hơn lúc cá rỉa và cửa sổ giật, xong lượt thì thu lại', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addInitScript(() => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' })))
  await enterShift(page, '/?fast=1&seed=3&store=local', '3d')
  const frame = page.getByTestId('float-view')
  await expect(frame).toHaveAttribute('data-zoom', 'off')
  const before = (await frame.boundingBox())!.height
  await castLine(page)
  await expect(frame).toHaveAttribute('data-zoom', 'on', { timeout: 40_000 })
  await page.waitForTimeout(400) // đợi chuyển cỡ xong
  const during = (await frame.boundingBox())!.height
  expect(during).toBeGreaterThan(before * 1.3)
  await shot(page, 'float-nibble')
  // không giật: cá bỏ đi (hoặc lượt hết), khung thu lại
  await expect(app(page)).toHaveAttribute('data-phase', 'result', { timeout: 40_000 })
  await expect(frame).toHaveAttribute('data-zoom', 'off')
  await page.waitForTimeout(400)
  expect((await frame.boundingBox())!.height).toBeLessThan(during)
})

test('sinh vật: chỉ báo lần đầu gặp một loài; lượt ghé sau vẫn đếm (chế độ văn phòng)', async ({ page }) => {
  await enterShift(page)
  await page.evaluate(() => {
    const g = globalThis as unknown as { __toasts: string[]; __canThu: Store & { subscribe(f: (s: { toasts: { short?: string; text: string }[] }) => void): void } }
    g.__toasts = []
    g.__canThu.subscribe((st) => {
      for (const t of st.toasts) if (!g.__toasts.includes(t.text)) g.__toasts.push(t.text)
    })
  })
  const visit = (at: number) => page.evaluate((at) => (globalThis as unknown as { __canThu: Store }).__canThu.setState({ visitor: undefined, nextVisit: { creatureId: 'buom_vang', at: Date.now() + at, untilMs: 300 } }), at)
  const toasts = () => page.evaluate(() => (globalThis as unknown as { __toasts: string[] }).__toasts.filter((t) => t.includes('Bướm vàng')))
  const v0 = await store(page)
  await visit(100)
  await expect.poll(() => store(page)).toBe(v0 + 1)
  await expect.poll(toasts).toHaveLength(1)
  // lượt ghé thứ hai của loài đã gặp: đếm, ghi sổ, không báo
  await expect.poll(() => page.evaluate(() => !(globalThis as unknown as { __canThu: Store }).__canThu.getState().visitor)).toBe(true)
  await visit(100)
  await expect.poll(() => store(page)).toBe(v0 + 2)
  const seen = await page.evaluate(() => ((globalThis as unknown as { __canThu: Store }).__canThu.getState().sightings as { creatureId: string; timesSeen: number }[]).find((s) => s.creatureId === 'buom_vang')?.timesSeen)
  expect(seen).toBe(2)
  await page.waitForTimeout(500)
  expect(await toasts()).toHaveLength(1)
  await page.evaluate(() => (globalThis as unknown as { __canThu: Store }).__canThu.setState({ nextVisit: { creatureId: 'buom_vang', at: Date.now() + 3_600_000, untilMs: 1000 } }))
})
