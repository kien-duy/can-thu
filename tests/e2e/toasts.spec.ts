import { expect, type Page, test } from '@playwright/test'
import { enterShift } from './helpers'

/**
 * Chỗ đặt thông báo: chồng thông báo (và lời hàng xóm) không che khung phao, thẻ "Câu được!", nút chính hay thẻ
 * hướng dẫn, ở mọi cỡ màn và mọi chế độ xem. TOAST_SHOTS=<thư mục> thì chụp thêm ảnh để xem bằng mắt.
 */
const SHOTS = process.env.TOAST_SHOTS

type Store = { getState(): { toast(text: string, tone?: string): void; sayNpc(who: string, text: string): void } }

async function threeToasts(page: Page) {
  await page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: Store }).__canThu.getState()
    s.toast('Rắc! Gãy cần Cần tre 3m6. Đã lắp lại Cần tay 4m5.', 'error')
    s.toast('Nhận thưởng nhiệm vụ: +40 xu, +20 KN')
    s.toast('Mở thành tích: Mẻ đầu tiên', 'ach')
    s.sayNpc('Chú Bảy', 'Hôm nay cá ăn mồi thơm đấy cháu.')
  })
  await expect(page.locator('.toasts__live > .toast').last()).toBeVisible()
}

async function catchCardAndBrokenRod(page: Page) {
  await page.evaluate(() => {
    const st = (globalThis as unknown as { __canThu: Store & { setState(p: object): void } }).__canThu
    st.setState({ catchCard: { id: 9_999, speciesId: 'chep', weightG: 1_850, isNew: true, isRecord: false } })
    st.getState().toast('Rắc! Gãy cần Cần tre 3m6. Đã lắp lại Cần tay 4m5.', 'error')
  })
  await expect(page.getByTestId('catch-card')).toBeVisible()
}

type Box = { name: string; x: number; y: number; w: number; h: number }

/** Hộp của từng thông báo đang hiện và của các thứ không được che; trả các cặp đè lên nhau. */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const box = (el: Element, name: string): Box | null => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width < 1 || r.height < 1 || cs.display === 'none' || cs.visibility === 'hidden') return null
      return { name, x: r.left, y: r.top, w: r.width, h: r.height }
    }
    const all = (sel: string, name: string) => Array.from(document.querySelectorAll(sel), (el) => box(el, name)).filter((b): b is Box => !!b)
    const toasts = all('.toasts .toast, .toasts .npc-chat', 'thông báo')
    const keep = [...all('[data-testid=float-slot] .float-view', 'khung phao'), ...all('[data-testid=catch-card]', 'thẻ Câu được'), ...all('[data-testid=primary]', 'nút chính'), ...all('.coach', 'thẻ hướng dẫn'), ...all('.thief-chase', 'nút Đuổi')]
    const hit = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
    const bad: string[] = []
    for (const t of toasts) for (const k of keep) if (hit(t, k)) bad.push(`${t.name} [${Math.round(t.x)},${Math.round(t.y)} ${Math.round(t.w)}×${Math.round(t.h)}] đè ${k.name} [${Math.round(k.x)},${Math.round(k.y)} ${Math.round(k.w)}×${Math.round(k.h)}]`)
    // thông báo phải nằm trong màn
    for (const t of toasts) if (t.x < 0 || t.y < 0 || t.x + t.w > innerWidth + 0.5 || t.y + t.h > innerHeight + 0.5) bad.push(`${t.name} ra ngoài màn`)
    return bad
  })
}

const SIZES = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 640, height: 400 },
  { width: 1920, height: 1080 },
]
// chạy thường chỉ chế độ văn phòng và mặt cắt 2D (máy CI vẽ 3D bằng phần mềm, chậm); chụp ảnh thì thêm 3D
const MODES = (SHOTS ? ['3d', '2d', 'office'] : ['2d', 'office']) as ('3d' | '2d' | 'office')[]

for (const viewport of SIZES)
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })
    for (const mode of MODES)
      test(`${mode}: ba thông báo không che khung phao; thẻ "Câu được!" không bị thông báo đè`, async ({ page }) => {
        if (mode === '2d') await page.addInitScript(() => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' })))
        await enterShift(page, '/?fast=1&seed=3&store=local', mode === 'office' ? 'office' : '3d')
        await page.waitForTimeout(400)
        await threeToasts(page)
        const name = `${viewport.width}x${viewport.height}-${mode}`
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-3toasts.png` })
        expect(await overlaps(page)).toEqual([])
        await catchCardAndBrokenRod(page)
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-catch.png` })
        expect(await overlaps(page)).toEqual([])
      })
  })

/** Phần tử trên cùng ở giữa thông báo mới nhất có thuộc thông báo không (không bị lớp khác che). */
async function toastOnTop(page: Page) {
  return page.evaluate(() => {
    // thông báo không nhận chuột (pointer-events: none) nên elementFromPoint bỏ qua; bật tạm để dò
    const css = document.head.appendChild(document.createElement('style'))
    css.textContent = '.toasts, .toasts * { pointer-events: auto !important }'
    const els = document.querySelectorAll('.toasts .toast')
    const r = els[els.length - 1].getBoundingClientRect()
    const top = !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.toasts')
    css.remove()
    return top
  })
}

test.describe('thông báo nằm trên bảng trượt', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  test('mở cửa hàng rồi có thông báo: vẫn thấy; menu Thêm đang mở thì menu nằm trên', async ({ page }) => {
    await enterShift(page)
    await page.getByTestId('open-shop').click()
    await expect(page.locator('.sheet-backdrop')).toBeVisible()
    await page.evaluate(() => (globalThis as unknown as { __canThu: Store }).__canThu.getState().toast('Đã mua Phao kẹo bông'))
    await expect(page.locator('.toast', { hasText: 'Đã mua Phao kẹo bông' })).toBeVisible()
    expect(await toastOnTop(page), 'bảng trượt che thông báo').toBe(true)
    await page.getByTestId('sheet-close').click()
    await expect(page.locator('.sheet-backdrop')).toHaveCount(0)
    await page.getByTestId('more').click()
    const z = await page.evaluate(() => [getComputedStyle(document.querySelector('.toasts')!).zIndex, getComputedStyle(document.querySelector('.topbar')!).zIndex].map(Number))
    expect(z[0], 'thông báo dưới menu Thêm đang mở').toBeLessThan(z[1])
  })
})

test.describe('thông báo có nút', () => {
  type S = { getState(): { toast(text: string, tone?: string, more?: object): void; openShop(tab: string): void; toasts: unknown[] } }
  const store = (page: Page) => page.evaluateHandle(() => (globalThis as unknown as { __canThu: S }).__canThu)

  test('lỗi giữ tới khi bấm ×; nút trong thông báo bấm được, cả bằng bàn phím khi đang mở bảng', async ({ page }) => {
    await enterShift(page)
    const st = await store(page)
    await st.evaluate((s) => s.getState().toast('Lỗi thử: chưa làm được', 'error'))
    const err = page.locator('.toast', { hasText: 'Lỗi thử: chưa làm được' })
    await page.waitForTimeout(4500)
    await expect(err, 'lỗi không tự tắt').toBeVisible()
    await err.getByRole('button', { name: 'Đóng thông báo' }).click()
    await expect(err).toHaveCount(0)

    // đang mở bảng: Shift+Tab từ tiêu đề bảng tới được nút trong thông báo
    await page.getByTestId('open-tray').click()
    const sheet = page.getByRole('dialog', { name: 'Chuẩn bị' })
    await expect(sheet).toBeVisible()
    await st.evaluate((s) =>
      s.getState().toast('Có việc cần làm', 'error', { action: { label: 'Mở cửa hàng', run: () => s.getState().openShop('gear') } }),
    )
    const t = page.locator('.toast', { hasText: 'Có việc cần làm' })
    await expect(t).toBeVisible()
    await expect(sheet.getByRole('heading', { level: 2 })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(t.getByRole('button', { name: 'Mở cửa hàng' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Cửa hàng' })).toBeVisible()
    await expect(t).toHaveCount(0)
  })

  test('cùng một chữ không chồng hai thông báo', async ({ page }) => {
    await enterShift(page)
    const st = await store(page)
    await st.evaluate((s) => {
      s.getState().toast('Không đủ xu', 'error')
      s.getState().toast('Không đủ xu', 'error')
    })
    await expect(page.locator('.toast', { hasText: 'Không đủ xu' })).toHaveCount(1)
  })
})

/** Tương phản các cặp token màu: chữ (cần ≥ 4,5 : 1) và icon, viền (≥ 3 : 1). */
async function tokenRatios(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('span')
    document.body.append(probe)
    const rgb = (v: string) => {
      probe.style.color = `var(${v})`
      return getComputedStyle(probe).color.match(/[\d.]+/g)!.slice(0, 3).map(Number)
    }
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(rgb(a)), lum(rgb(b))]
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const out: Record<string, number> = {}
    for (const fg of ['--leaf', '--alert']) for (const bg of ['--surface', '--bg']) out[`${fg} / ${bg}`] = ratio(fg, bg)
    // chữ trên nền xanh, đỏ (dấu tick "Đã có", nút xoá tài khoản)
    for (const c of ['leaf', 'alert']) out[`--on-${c} / --${c}`] = ratio(`--on-${c}`, `--${c}`)
    // icon, vòng chỉ màu nước và icon cúp: thành phần không phải chữ, cần ≥ 3 : 1
    const icons: Record<string, number> = {}
    for (const fg of ['--water', '--gold']) for (const bg of ['--surface', '--bg']) icons[`${fg} / ${bg}`] = ratio(fg, bg)
    probe.remove()
    return { text: out, icons }
  })
}

test('giao diện sáng: --water, --gold trên --surface, --bg ≥ 3 : 1', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local')
  const { icons } = await tokenRatios(page)
  for (const [pair, r] of Object.entries(icons)) expect(r, pair).toBeGreaterThanOrEqual(3)
})

test.describe('giao diện tối', () => {
  test.use({ colorScheme: 'dark' })
  test('--leaf và --alert trên --surface, --bg đạt tương phản ≥ 4,5 : 1; --water, --gold ≥ 3 : 1', async ({ page }) => {
    await page.goto('/?fast=1&seed=3&store=local')
    const ratios = await tokenRatios(page)
    for (const [pair, r] of Object.entries(ratios.text)) expect(r, pair).toBeGreaterThanOrEqual(4.5)
    for (const [pair, r] of Object.entries(ratios.icons)) expect(r, pair).toBeGreaterThanOrEqual(3)
  })
  test('ảnh: thông báo lỗi, thanh đo, dấu "Đã có" ở giao diện tối', async ({ page }) => {
    test.skip(!SHOTS, 'chỉ chạy khi chụp ảnh (TOAST_SHOTS)')
    await page.setViewportSize({ width: 375, height: 812 })
    await enterShift(page, '/?fast=1&seed=3&store=local', 'office')
    await threeToasts(page)
    await page.screenshot({ path: `${SHOTS}/dark-375x812-office-toasts.png` })
    await page.getByTestId('open-shop').click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/dark-375x812-shop.png` })
  })
})
