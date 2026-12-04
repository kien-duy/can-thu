import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/** Nạp sẵn tiến độ (cấp 4) vào bản lưu trên máy trước khi mở game. */
async function seedPlayer(page: Page, xp: number) {
  await page.addInitScript((xp) => {
    if (localStorage.getItem('can-thu:v1')) return
    localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 500, xp, state: {} } }))
  }, xp)
}

test('địa điểm khoá theo cấp: mới chơi chỉ vào được hồ dịch vụ', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('loc-ben_song_lang').click()
  await expect(page.getByText(/Lên cấp 2 để mở chỗ này/)).toBeVisible()
  await expect(page.getByTestId('ticket-1')).toHaveCount(0)
})

test('bến sông bán vé rẻ hơn hồ dịch vụ: trừ xu, đếm giờ; sinh vật ghé qua được ghi vào sổ tay', async ({ page }, info) => {
  test.setTimeout(90_000)
  await seedPlayer(page, 1000)
  await page.goto('/?fast=1&seed=5&store=local')
  await expect(page.getByTestId('loc-ho_dong_xanh')).toContainText('Vé từ 25 xu')
  await expect(page.getByTestId('loc-ben_song_lang')).toContainText('Vé từ 15 xu')
  await expect(page.getByTestId('loc-ho_nui_may')).toContainText('Vé từ 40 xu')
  await page.getByTestId('loc-ben_song_lang').click()
  await expect(page.getByTestId('go-free')).toHaveCount(0)
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-coins')).toHaveText('485 xu')
  await expect(page.getByTestId('status-details')).not.toContainText('câu tự do')
  await expect(page.getByTestId('shift-left')).toBeVisible()
  // ở chế độ nhanh, sinh vật ghé sau vài giây (nếu giờ hiện tại có loài phù hợp)
  await page.waitForTimeout(16_000)
  await page.screenshot({ path: info.outputPath('river.png') })
  await page.getByTestId('open-handbook').click()
  await page.getByRole('tab', { name: 'Sinh vật đã gặp' }).click()
  await expect(page.getByTestId('creatures')).toBeVisible()
  const seen = await page.locator('[data-seen="yes"]').count()
  info.annotations.push({ type: 'sinh vật đã gặp', description: String(seen) })
})

test('ca tự do ở sông mở từ trước khi sông bán vé: chơi tiếp, giữ cá trong rọng, về bán cho lái cá; ca sau phải mua vé', async ({ page }) => {
  // CI webkit vẽ 3D bằng CPU: vào ca có vịt, kẻ trộm, cảnh nặng, có lúc quá 30 s (run 47051643559)
  test.setTimeout(90_000)
  // giá cá theo tin chợ cá của ngày (src/game/news.ts): 3/12/2026 không có tin về chép, nên giá chép như bảng giá
  await page.clock.install({ time: new Date(2026, 11, 3, 10, 0) })
  await page.addInitScript(() => {
    if (localStorage.getItem('can-thu:v1')) return
    const now = Date.now()
    const weather = { kind: 'sunny', tempC: 28, windMs: 1, waterTempC: 27 }
    localStorage.setItem(
      'can-thu:v1',
      JSON.stringify({
        // bản lưu cũ: ca 'free' không có giờ hết vé, đã câu được một con chép 2 kg
        sessions: [{ id: 'legacy-river', locationId: 'ben_song_lang', kind: 'free', ticketCoins: 0, startedAt: now - 40 * 60_000, weather }],
        catches: [{ id: 'legacy-fish', sessionId: 'legacy-river', speciesId: 'chep', locationId: 'ben_song_lang', weightG: 2000, caughtAt: now - 10 * 60_000, localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' }],
        player: { version: 1, coins: 500, xp: 1000, state: {} },
      }),
    )
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-loc')).toContainText('Bến sông làng')
  await expect(page.getByTestId('hud-keepnet')).toHaveText('1')
  await expect(page.getByTestId('status-details')).toContainText('câu tự do')
  await expect(page.getByTestId('shift-left')).toHaveCount(0)
  // vẫn câu được như trước
  await castLine(page)
  // nhấc cần trước khi mở menu: sau cân bằng 2026-12-04 cá ở sông ăn sớm hơn, CI webkit vẽ bằng CPU mà để cá cắn
  // rồi kéo thì trang bận tới mức nút "Thêm" không bấm được trong 90 s (run 47294484383)
  await page.getByTestId('primary').click()
  await expect(app(page)).toHaveAttribute('data-phase', /result|fighting/)
  await page.getByTestId('more').click()
  await page.getByTestId('end-shift').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'over')
  await expect(page.getByRole('dialog', { name: 'Về thôi' })).toContainText('Lái cá ở chợ trả')
  await page.getByTestId('sell').click()
  await expect(page.getByTestId('hud-coins')).toHaveText('554 xu') // chép 30 xu/kg × 2 kg × 0,9
  // ca mới ở sông: chỉ có vé
  await page.getByTestId('loc-ben_song_lang').click()
  await expect(page.getByTestId('go-free')).toHaveCount(0)
  await expect(page.getByTestId('ticket-1')).toContainText('15 xu')
  expect(errors).toEqual([])
})

test('xả đáy tốn 3 lần móc; nhiệm vụ đếm cá', async ({ page }) => {
  test.setTimeout(90_000)
  await enterShift(page)
  await expect(page.getByTestId('bait-chip')).toContainText('còn 40 lần móc')
  await page.getByTestId('chum-bottom').click()
  await expect(page.getByTestId('bait-chip')).toContainText('còn 37 lần móc')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('title', 'Ổ: đáy 30%, cột 0%')
  await castLine(page)
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await page.getByTestId('open-quests').click()
  await expect(page.getByRole('dialog', { name: 'Nhiệm vụ' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Nhiệm vụ' }).locator('li')).toHaveCount(4)
})

test('kho nhịp phao: giật đúng lúc phao báo ăn thật thì "Dính"', async ({ page }) => {
  test.setTimeout(60_000)
  await seedPlayer(page, 0)
  await page.addInitScript(() => {
    const d = JSON.parse(localStorage.getItem('can-thu:v1')!)
    if (d.catches.length) return
    d.catches.push({ id: 'x', sessionId: 's', speciesId: 'ro_phi_den', locationId: 'ho_dong_xanh', weightG: 400, caughtAt: Date.now(), localHour: 7, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' })
    localStorage.setItem('can-thu:v1', JSON.stringify(d))
  })
  await enterShift(page)
  await page.getByTestId('open-handbook').click()
  await page.getByRole('tab', { name: 'Nhịp phao' }).click()
  await expect(page.getByText('Ăn thật: GIẬT!')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('lab-strike').click()
  await expect(page.getByTestId('lab-verdict')).toHaveText(/Dính/)
})

/**
 * Các test cảnh 3D có model. Hai điều kiện để kết quả chỉ phản ánh chính game:
 * - chặn service worker: SW lưu sẵn mọi .glb ngay khi trang mở (để chơi được khi mất mạng); Firefox báo cả các
 *   lượt tải đó lên trang, nên trước đây test tưởng game tải model khi chưa vào cảnh 3D;
 * - cần WebGL: Firefox chạy không giao diện trên CI không có WebGL, cảnh 3D lùi về thông báo "không có 3D"
 *   (không có canvas, không tải model). Khi đó bỏ qua, vì không có gì để kiểm.
 */
test.describe('cảnh 3D có model', () => {
  test.use({ serviceWorkers: 'block' })
  test.beforeEach(async ({ page }) => {
    await page.goto('about:blank')
    const webgl = await page.evaluate(() => {
      const c = document.createElement('canvas')
      return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
    })
    test.skip(!webgl, 'trình duyệt không có WebGL (vd. Firefox không giao diện trên CI)')
  })

  for (const [id, hour] of [
    ['ho_dong_xanh', 8],
    ['ben_song_lang', 17],
    ['ho_nui_may', 21],
  ] as const) {
    test(`ảnh cảnh 3D: ${id} lúc ${hour} giờ`, async ({ page }, info) => {
      const models: string[] = []
      page.on('requestfinished', (r) => {
        if (r.url().endsWith('.glb')) models.push(new URL(r.url()).pathname)
      })
      await page.clock.setFixedTime(new Date(2026, 10, 26, hour, 0))
      await seedPlayer(page, 1000)
      await page.goto('/?store=local')
      expect(models).toEqual([]) // chưa vào cảnh 3D thì chưa tải model
      await page.getByTestId(`loc-${id}`).click()
      await page.getByTestId('ticket-1').click()
      await page.waitForTimeout(1500)
      await expect.poll(() => models.length).toBeGreaterThan(0)
      expect(models).toContain('/models/kenney/tree_oak.glb')
      expect(models).toContain('/models/quaternius-characters/Casual_Male.glb') // người chơi, hàng xóm
      await page.screenshot({ path: info.outputPath(`${id}.png`) })
    })
  }

  test('model 3D không tải được (mất mạng, file hỏng): cảnh, thú, hàng xóm vẫn vẽ bằng hình khối, không sập', async ({ page }, info) => {
    test.setTimeout(60_000) // cảnh 3D vẽ bằng phần mềm trên máy test: như các test cảnh 3D khác, cho dư thời gian
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    const tried: string[] = []
    await page.route('**/*.glb', (r) => {
      tried.push(new URL(r.request().url()).pathname)
      return r.abort()
    })
    // 10 giờ sáng: hàng xóm đang ở hồ, để thử cả đường lùi của người (model có xương) về hình khối cũ
    await page.clock.setFixedTime(new Date(2026, 10, 26, 10, 0))
    await seedPlayer(page, 1000)
    await page.goto('/?fast=1&seed=3&store=local')
    await page.getByTestId('loc-ben_song_lang').click()
    await page.getByTestId('ticket-1').click()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    // gọi trâu ghé qua để thử cả đường lùi của thú có hoạt hình
    await page.evaluate(() => {
      const until = 600_000
      ;(globalThis as unknown as { __canThu: { setState(s: object): void } }).__canThu.setState({ visitor: { creatureId: 'trau', at: Date.now() - until / 2, untilMs: until }, nextVisit: null })
    })
    // chờ tín hiệu thay vì chờ 2 s: máy tải nặng thì 2 s chưa đủ để tải phần cảnh 3D và thử tải hết các model.
    // Thử tải xong (bị chặn) rồi thì đợi thêm vài khung hình để đường lùi về hình khối thật sự được vẽ.
    const SLOW = { timeout: 30_000 }
    const frames = (n: number) =>
      page.evaluate((n) => new Promise<void>((ok) => requestAnimationFrame(function f() {
        if (--n <= 0) ok()
        else requestAnimationFrame(f)
      })), n)
    await expect(page.locator('canvas')).toHaveCount(1, SLOW)
    await expect.poll(() => tried, SLOW).toEqual(expect.arrayContaining(['/models/quaternius/Bull.glb', '/models/quaternius-characters/Casual_Male.glb', '/models/quaternius-characters/Casual_Female.glb']))
    await frames(2)
    await page.screenshot({ path: info.outputPath('no-models.png') })
    // góc rộng: có cả thân người chơi (cũng hỏng, thì chỉ còn cần như trước)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { prefs: object }; setState(s: object): void } }).__canThu
      s.setState({ prefs: { ...s.getState().prefs, wide: true } })
    })
    await frames(2)
    await expect(page.locator('canvas')).toHaveCount(1)
    await expect(page.locator('.scene-fallback')).toHaveCount(0)
    expect(errors).toEqual([])
    await page.screenshot({ path: info.outputPath('no-models-wide.png') })
  })
})
