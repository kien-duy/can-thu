import { expect, type Page, test } from '@playwright/test'
import { app, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Hướng dẫn từng bước cho người mới: chỉ làm theo thẻ hướng dẫn (bấm đúng nút đang được chỉ, data-target trên thẻ)
 * từ màn chọn vé tới con cá đầu tiên. Giật thì canh cửa sổ qua móc test (như first-catch.spec.ts), vì máy test vẽ
 * chậm; kéo cá như người chơi (helpers.fightUntilLandable).
 */

// người mới thật: không có bản lưu hướng dẫn (config tắt hướng dẫn cho mọi test khác)
test.use({ storageState: { cookies: [], origins: [] } })

// Bài gợi ý đổi theo nhiệt độ nước, mà nước đổi theo giờ thật: chạy sau nửa đêm thì gợi ý "Mồi tạp" thay vì "Rô phi".
// Ghim giờ trang về 10:00 để lời hướng dẫn (bài mồi, loài hợp) không phụ thuộc lúc chạy test.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 1, 10, 0) })
})

const coach = (page: Page) => page.getByTestId('coach')

/** Làm theo thẻ cho tới bước `until`. Trả về danh sách bước đã đi qua. */
const shots = process.env.NEWBIE_SHOTS

async function follow(page: Page, until: string): Promise<string[]> {
  const seen: string[] = []
  const shot = new Set<string>()
  const t0 = Date.now()
  let words = 0
  for (let guard = 0; guard < 60; guard++) {
    await expect(coach(page)).toBeVisible({ timeout: 30_000 })
    const step = (await coach(page).getAttribute('data-step'))!
    const target0 = await coach(page).getAttribute('data-target')
    // NEWBIE_SHOTS=thư-mục: chụp mỗi bước (mỗi chỗ được chỉ) một lần để duyệt lời và chỗ đặt thẻ
    if (shots && !shot.has(`${step}-${target0}`)) {
      shot.add(`${step}-${target0}`)
      await page.waitForTimeout(300)
      await page.screenshot({ path: `${shots}/${test.info().project.name}-${page.viewportSize()!.width}-tut-${String(seen.length).padStart(2, '0')}-${step}-${target0}.png` })
    }
    if (seen.at(-1) !== step) {
      seen.push(step)
      // đo: số chữ người mới phải đọc (lời trên thẻ mỗi bước, đếm một lần)
      words += ((await coach(page).innerText()).match(/\S+/g) ?? []).length
      if (step === 'catch') console.log(`[đo hướng dẫn] ${page.viewportSize()!.width}px: ${seen.length - 1} bước tới con cá đầu, ${((Date.now() - t0) / 1000).toFixed(1)} s, ${words} chữ`)
    }
    if (step === until) return seen
    const target = await coach(page).getAttribute('data-target')
    // mỗi bước có lời cho trình đọc màn hình
    await expect(page.getByTestId('coach-say')).toContainText(/\S/)
    switch (step) {
      case 'catch':
        // thẻ nói bấm "Câu tiếp": trên điện thoại thẻ "Câu được!" ẩn đi để nút đó không bị che
        if (page.viewportSize()!.width <= 640) {
          await expect(page.getByTestId('catch-card')).toBeHidden()
          await page.waitForTimeout(400) // thẻ hướng dẫn đặt lại chỗ sau khi thẻ cá ẩn
          const p = (await page.getByTestId('primary').boundingBox())!
          const c = (await coach(page).boundingBox())!
          expect(c.y + c.height <= p.y || c.y >= p.y + p.height, 'thẻ hướng dẫn che nút "Câu tiếp"').toBe(true)
        }
        await page.getByTestId('coach-next').click()
        break
      case 'sound':
        // dò đáy ngay trên thẻ, khỏi mở bảng Chuẩn bị; thẻ nói luôn chậu mồi có sẵn
        await expect(coach(page)).toContainText('còn 40 lần móc')
        await page.getByTestId('coach-sound').click()
        await expect(coach(page)).not.toHaveAttribute('data-step', 'sound')
        break
      case 'cast':
        if ((await app(page).getAttribute('data-phase')) === 'result') {
          await page.getByTestId('primary').click()
          break
        }
        expect(target).toBe('primary')
        await page.getByTestId('primary').hover()
        await page.mouse.down()
        await page.waitForTimeout(900)
        await page.mouse.up()
        await expect(coach(page)).not.toHaveAttribute('data-step', 'cast')
        break
      case 'bite':
        // đợi cá và giật là một bước
        expect(target).toMatch(/^float-/)
        await strikeOnWindow(page)
        break
      case 'fight':
        await fightUntilLandable(page)
        break
      case 'land':
        // thẻ nói: bấm "Vớt" (phím E). Nút Vớt đang nhấp nháy nên Playwright không bấm chuột được (đợi nút đứng yên)
        expect(target).toBe('primary')
        await expect(coach(page)).toContainText('phím E')
        await page.keyboard.press('KeyE')
        await expect(coach(page)).not.toHaveAttribute('data-step', 'land')
        break
      default: {
        expect(target, `bước ${step} không chỉ vào nút nào`).toBeTruthy()
        await page.getByTestId(target!).first().click()
        await expect(coach(page)).not.toHaveAttribute('data-target', target!)
      }
    }
  }
  throw new Error(`không tới được bước ${until}: ${seen.join(' → ')}`)
}

for (const size of [
  { name: 'điện thoại 375', viewport: { width: 375, height: 812 }, scene: '2d' },
  { name: 'máy tính 1280', viewport: { width: 1280, height: 800 }, scene: 'office' },
]) {
  test(`người mới làm theo hướng dẫn tới con cá đầu tiên (${size.name})`, async ({ page }) => {
    test.setTimeout(150_000)
    await page.setViewportSize(size.viewport)
    await page.addInitScript((scene) => {
      if (sessionStorage.getItem('e2e-set')) return
      sessionStorage.setItem('e2e-set', '1')
      if (scene === 'office') localStorage.setItem('can-thu:view', 'office')
      else localStorage.setItem('can-thu:prefs', JSON.stringify({ scene }))
    }, size.scene)
    await page.goto('/?fast=1&seed=3&store=local')
    // tự hiện cho người mới, ở bước mua vé
    await expect(coach(page)).toHaveAttribute('data-step', 'ticket')
    await expect(coach(page)).toHaveAttribute('data-target', 'ticket-1')
    const steps = await follow(page, 'done')
    // hướng dẫn rút gọn: 7 bước đếm (vé, dò đáy, quăng, đợi và giật, kéo, vớt, thẻ cá) rồi thẻ kết
    expect(steps).toEqual(['ticket', 'sound', 'cast', 'bite', 'fight', 'land', 'catch', 'done'])
    await expect(coach(page)).toContainText('đồ trang trí')
    await expect(page.getByTestId('hud-keepnet')).toHaveText('1')
    // bước mồi giữ chậu rô phi có sẵn (không tốn nguyên liệu), bước dò đáy đã dò
    const st = await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { player: { bowl: { label: string } | null; depthCm: Record<string, number> } } } }).__canThu.getState()
      return { bowl: s.player.bowl?.label, sounded: Object.keys(s.player.depthCm).length, stock: (s.player as unknown as { stock: Record<string, number> }).stock.bot_tom }
    })
    expect(st.sounded).toBe(1)
    expect(st.bowl).toContain('Rô phi')
    expect(st.stock).toBe(6)
    await page.getByTestId('coach-next').click()
    await expect(coach(page)).toHaveCount(0)
    // đi hết rồi: tải lại không hiện nữa
    await page.reload()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    await page.waitForTimeout(500)
    await expect(coach(page)).toHaveCount(0)
  })
}

test('tải lại giữa chừng thì tiếp tục; Esc tắt; mở lại từ trang Cách chơi', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-set')) return
    sessionStorage.setItem('e2e-set', '1')
    localStorage.setItem('can-thu:view', 'office')
  })
  await page.goto('/?fast=1&seed=3&store=local')
  await follow(page, 'sound')
  await expect(coach(page)).toContainText('Rô phi (tanh, hơi chua)')
  await expect(coach(page)).toContainText('còn 40 lần móc')
  await expect(coach(page)).toContainText('Bước 2/7')
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  // về bước còn dở
  await expect(coach(page)).toHaveAttribute('data-step', 'sound')
  // bảng Chuẩn bị mở ở tab Cần: vòng chỉ nút "Dò đáy" thật trong bảng
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-rig').click()
  await expect(coach(page)).toHaveAttribute('data-target', 'sound-bottom')
  // Esc trong bảng chỉ đóng bảng; Esc ngoài bảng tắt hướng dẫn
  await page.keyboard.press('Escape')
  await expect(coach(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(coach(page)).toHaveCount(0)
  await expect(page.getByText('Đã tắt hướng dẫn')).toBeVisible()
  // mở lại: nút ⋯ → Cách chơi → Hướng dẫn từng bước; bước đã xong (đã có ca, đã dò đáy) tự bỏ qua
  await page.getByTestId('more').click()
  await page.getByTestId('open-help').click()
  await expect(page.getByTestId('howto-tells')).toContainText('Rô phi đen')
  await page.getByTestId('start-tutorial').click()
  await expect(coach(page)).toHaveAttribute('data-step', 'sound')
  await page.getByTestId('coach-sound').click()
  await expect(coach(page)).toHaveAttribute('data-step', 'cast')
})

test('người đã chơi (đã có ca) mà chưa có bản lưu hướng dẫn: không tự mở', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-set')) return
    sessionStorage.setItem('e2e-set', '1')
    localStorage.setItem('can-thu:view', 'office')
    localStorage.setItem('can-thu:tips', JSON.stringify({ shifts: 2 }))
  })
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(coach(page)).toHaveCount(0)
  // đã ghi lại là không tự mở: tải lại vẫn không hiện
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:tutorial') ?? 'null')?.status)).toBe('off')
})

test('điện thoại 375: thẻ hướng dẫn không che vùng cần xem; bảng che chỗ được chỉ thì vòng chỉ nút Đóng', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-set')) return
    sessionStorage.setItem('e2e-set', '1')
    localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
  })
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(coach(page)).toHaveAttribute('data-step', 'ticket')
  await page.waitForTimeout(1000) // thẻ đặt chỗ, màn chọn vé cuộn cho đủ chỗ
  const overlaps = async (sel: string) => {
    const a = (await coach(page).boundingBox())!
    const b = (await page.locator(sel).first().boundingBox())!
    return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)) > 0
  }
  // bước 1: thẻ không che nút vé đang được chỉ, cũng không che danh sách thẻ hồ
  expect(await overlaps('.loc-row'), 'thẻ hướng dẫn che danh sách hồ').toBe(false)
  expect(await overlaps('[data-testid="ticket-1"]'), 'thẻ hướng dẫn che nút vé').toBe(false)
  // bước dò đáy, người chơi tự mở bảng Chuẩn bị ở tab Cần: thẻ không che nhóm nút dò đáy và kiểu cân đầu tiên
  await follow(page, 'sound')
  await page.getByTestId('open-tray').click()
  await page.getByTestId('tab-rig').click()
  await expect(coach(page)).toHaveAttribute('data-target', 'sound-bottom')
  await page.waitForTimeout(400)
  expect(await overlaps('[data-testid="depth-row"]'), 'thẻ hướng dẫn che nhóm nút dò đáy').toBe(false)
  expect(await overlaps('.choice-list > li:first-child'), 'thẻ hướng dẫn che kiểu cân đầu tiên').toBe(false)
  await follow(page, 'cast')
  // dò xong mà bảng Chuẩn bị còn mở (che nút "Giữ để quăng"): vòng chỉ nút Đóng
  await expect(coach(page)).toHaveAttribute('data-target', 'sheet-close')
  await page.getByTestId('sheet-close').click()
  await expect(coach(page)).toHaveAttribute('data-target', 'primary')
  // bước quăng: mở Cửa hàng đè lên nút "Giữ để quăng" thì vòng không vẽ lên món đồ trong cửa hàng mà chỉ nút Đóng
  await page.getByTestId('open-shop').click()
  await expect(coach(page)).toHaveAttribute('data-target', 'sheet-close')
  await expect(coach(page)).toContainText('bấm "Đóng" trước')
  // (bảng đang trượt vào, vòng đi theo: đợi đứng yên)
  await expect
    .poll(async () => {
      const ring = (await page.getByTestId('coach-ring').boundingBox())!
      const close = (await page.getByTestId('sheet-close').boundingBox())!
      return Math.abs(ring.x + ring.width / 2 - (close.x + close.width / 2)) + Math.abs(ring.y + ring.height / 2 - (close.y + close.height / 2))
    })
    .toBeLessThan(4)
  // thu gọn: thẻ nhỏ nằm dưới bảng, không đè hàng trong bảng
  await coach(page).getByRole('button', { name: 'Thu gọn hướng dẫn' }).click()
  await expect(page.getByTestId('coach-ring')).toHaveCount(0)
  const z = await page.getByTestId('coach-expand').evaluate((el) => Number(getComputedStyle(el).zIndex))
  const zSheet = await page.locator('.sheet-backdrop').evaluate((el) => Number(getComputedStyle(el).zIndex))
  expect(z).toBeLessThan(zSheet)
  await page.getByTestId('sheet-close').click()
  await page.getByTestId('coach-expand').click()
  await expect(coach(page)).toHaveAttribute('data-target', 'primary')
})
