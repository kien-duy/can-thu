import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Browser, devices, expect, type Locator, type Page, test } from '@playwright/test'
import { app, castLine, fightByTouch, fightUntilLandable, strikeOnWindow } from './helpers'

/**
 * Tiếng Anh: trình duyệt en-US thì game tự sang tiếng Anh (không cần ?lang). Chơi trọn một ca (vào ca, quăng, giật,
 * kéo, vớt), mở sổ tay, cửa hàng, thành tích, sơ đồ hồ, bảng xếp hạng; mỗi màn kiểm: có chữ tiếng Anh, không có
 * khoá thô (kiểu `hud.level`), không sót chữ tiếng Việt ngoài các tên riêng. Chạy cả trên máy tính và điện thoại
 * 375×812 (không tràn ngang, chữ không tràn khỏi nút).
 *
 * Đặt I18N_SHOTS=<thư mục> thì chụp ảnh từng màn vào đó (để xem bằng mắt).
 */
test.use({ locale: 'en-US' })

const SHOTS = process.env.I18N_SHOTS
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) })
}

const RAW_KEY = /^[a-z]+(\.[a-z0-9_]+)+$/
const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i

/**
 * Tên riêng tiếng Việt được phép hiện trong bản tiếng Anh: tên game, tên khách tự động ("Cần thủ 4821"), tên hàng xóm,
 * tên quán và món ăn (lấy từ khối en của content), tên ngôn ngữ. Phần tử có lang="vi" (tên loài tiếng Việt trong sổ tay,
 * nút "Tiếng Việt") được bỏ qua hẳn.
 */
const ALLOWED: string[] = (() => {
  const content = (f: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../../content', f), 'utf8'))
  const names: string[] = ['Cần Thủ', 'Tiếng Việt', 'Ngôn ngữ / Language']
  for (const l of content('locations.json')) {
    // tên hàng xóm, và tên gọi ngắn trên ghim sơ đồ (chữ cuối: "Uncle Tư" → "Tư")
    for (const n of l.npcs ?? []) names.push(n.en.name, n.en.name.split(' ').at(-1))
    if (l.stall) names.push(l.stall.en.name)
  }
  for (const i of content('stall.json').items) names.push(i.en.name)
  return names.filter((n) => VI.test(n)).sort((a, b) => b.length - a.length)
})()

/** Chữ đang thấy trên trang (và aria-label, title) không có khoá thô, không sót tiếng Việt. */
async function expectEnglish(page: Page) {
  const found = await page.evaluate(
    ({ raw, vi, allowed }) => {
      const RAW = new RegExp(raw)
      const VI = new RegExp(vi, 'i')
      const strip = (s: string) => allowed.reduce((acc, a) => acc.split(a).join(''), s).replace(/Cần thủ \d+/g, '')
      const bad: string[] = []
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement
        // tên người chơi trên bảng xếp hạng do người chơi tự đặt (có thể là tiếng Việt): không phải chuỗi cần dịch
        if (!el || el.closest('script,style,[lang="vi"],.ranks__name,[data-testid=board-my-name]') || !visible(el)) continue
        const s = (n.textContent ?? '').trim()
        if (!s) continue
        if (RAW.test(s)) bad.push(`raw key: ${s}`)
        else if (VI.test(strip(s))) bad.push(`vi text: ${s}`)
      }
      for (const el of Array.from(document.querySelectorAll('[aria-label],[title]'))) {
        if (el.closest('[lang="vi"]')) continue
        for (const s of [el.getAttribute('aria-label'), el.getAttribute('title')]) {
          if (!s) continue
          if (RAW.test(s.trim())) bad.push(`raw key attr: ${s}`)
          else if (VI.test(strip(s))) bad.push(`vi attr: ${s}`)
        }
      }
      return bad
    },
    { raw: RAW_KEY.source, vi: VI.source, allowed: ALLOWED },
  )
  expect(found, 'raw keys or untranslated Vietnamese').toEqual([])
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
}

/** Không cuộn ngang; chữ không tràn khỏi nút, thẻ, tab (chữ tiếng Anh thường dài hơn). */
async function expectNoOverflow(page: Page) {
  const r = await page.evaluate(() => {
    const out: string[] = []
    if (document.documentElement.scrollWidth > innerWidth + 0.5) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${innerWidth}`)
    // chấm đếm trên nút icon (vd. số nhiệm vụ nhận thưởng được) cố ý lòi ra góc nút, không phải chữ tràn: ẩn tạm khi đo.
    // Trước đây test hỏng ngẫu nhiên khi một nhiệm vụ vừa xong đúng lúc đo ("Quests1").
    const badges = Array.from(document.querySelectorAll<HTMLElement>('.topbar__actions .badge'))
    for (const b of badges) b.style.display = 'none'
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, summary, [role=tab], .loc-card, .ticket, .status > div, .meter, .toast, .sheet__head, .tag'))) {
      const b = el.getBoundingClientRect()
      if (b.width === 0 || b.height === 0) continue
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'auto') out.push(`text overflows ${el.tagName.toLowerCase()}.${el.className}: "${el.textContent?.trim().slice(0, 40)}"`)
      if (b.right > innerWidth + 0.5 && !el.closest('.tabs, .loc-row, [style*="overflow"]')) out.push(`off-screen right: "${el.textContent?.trim().slice(0, 40)}"`)
    }
    for (const b of badges) b.style.display = ''
    return out
  })
  expect(r).toEqual([])
}

async function closeSheet(page: Page) {
  await page.locator('.sheet__head button').click()
  await expect(page.locator('.sheet')).toHaveCount(0)
}

async function openMore(page: Page, testId: string, tap = false) {
  const summary = page.locator('.more summary')
  if (tap) await summary.tap()
  else await summary.click()
  const item = page.getByTestId(testId)
  if (tap) await item.tap()
  else await item.click()
}

test('English: picker, full shift, handbook, shop, achievements, map, leaderboard', async ({ page }) => {
  test.setTimeout(150_000)
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-prefs')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d', fightStyle: 'keys' }))
      sessionStorage.setItem('e2e-prefs', '1')
    }
  })
  // không ?lang, không lưu ngôn ngữ: game đọc navigator.language (en-US)
  await page.addInitScript(() => sessionStorage.setItem('e2e-view-set', '1'))
  await page.goto('/?fast=1&seed=3')
  await expect(page.getByRole('heading', { name: 'Where shall we fish today?' })).toBeVisible()
  await expect(page.getByTestId('ticket-1')).toContainText('30 min (real time)')
  await expect(page.getByTestId('ticket-2')).toContainText('1 hour (real time)')
  await expect(page.getByTestId('lang-switch')).toHaveText('Tiếng Việt')
  await shot(page, 'desktop-picker')
  await expectEnglish(page)
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByText(/30 min at/).first()).toBeVisible()
  await expect(page.getByTestId('primary')).toHaveText('Hold to cast')
  await expectEnglish(page)

  await castLine(page)
  await strikeOnWindow(page)
  await expect(page.getByTestId('fight').getByRole('meter', { name: 'Line tension' })).toBeVisible()
  await expect(page.getByTestId('fish-dir')).toHaveAttribute('title', /Running left|Running right|Pulling straight/)
  await shot(page, 'desktop-fight')
  await expectEnglish(page)
  await fightUntilLandable(page)
  await expect(page.getByTestId('primary')).toHaveText('Net it')
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByText(/into the keepnet/)).toBeVisible()
  await expect(page.getByTestId('status-details')).toContainText(/Keepnet: 1 ·/)
  await expect(page.getByTestId('primary')).toHaveText('Cast again')
  await shot(page, 'desktop-shift')
  await expectEnglish(page)

  // sổ tay: tên tiếng Anh, tên tiếng Việt làm phụ đề
  await page.getByTestId('open-handbook').click()
  await expect(page.getByRole('dialog', { name: 'Handbook' })).toBeVisible()
  const caught = page.locator('[data-caught="yes"]').first()
  await expect(caught).toContainText('Caught')
  await caught.scrollIntoViewIfNeeded()
  await expect(caught.locator('.species__vi')).toBeVisible()
  expect(await caught.locator('.species__vi').getAttribute('lang')).toBe('vi')
  await shot(page, 'desktop-handbook')
  await expectEnglish(page)
  await page.getByRole('tab', { name: 'Journal' }).click()
  await expect(page.getByTestId('journal')).toContainText('kg')
  await expectEnglish(page)
  await closeSheet(page)

  await page.getByTestId('open-shop').click()
  await expect(page.getByRole('dialog', { name: 'Shop' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rods' })).toBeVisible()
  await shot(page, 'desktop-shop')
  await expectEnglish(page)
  await page.getByRole('tab', { name: 'Cosmetics' }).click()
  await expect(page.getByTestId('looks-note')).toContainText('Looks only.')
  await expectEnglish(page)
  await closeSheet(page)

  await openMore(page, 'open-achievements')
  await expect(page.getByTestId('ach-count')).toHaveText(/\d+\/\d+ tiers/)
  await expectEnglish(page)
  await page.getByRole('tab', { name: 'Titles' }).click()
  await expectEnglish(page)
  await closeSheet(page)

  await openMore(page, 'open-map')
  await expect(page.getByRole('dialog', { name: 'Lake map' })).toBeVisible()
  await expect(page.getByTestId('map-where')).toContainText('Your spot:')
  await expectEnglish(page)
  await page.getByTestId('stall').click()
  await expect(page.getByTestId('stall-panel')).toContainText("Owner's tip")
  await expectEnglish(page)
  await closeSheet(page)

  await openMore(page, 'open-leaderboard')
  await expect(page.getByRole('tab', { name: 'Biggest fish' })).toBeVisible()
  await expect(page.getByTestId('board-updated')).toContainText(/anglers? on the board/)
  await expectEnglish(page)
  await closeSheet(page)

  // cài đặt: đổi sang tiếng Việt là cả giao diện đổi, <html lang> đổi theo, lựa chọn được lưu
  await openMore(page, 'open-settings')
  await page.getByTestId('set-lang').locator('[data-value="vi"]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect(page.getByRole('dialog', { name: 'Cài đặt' })).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('open-shop')).toHaveText('Cửa hàng')
})

async function phone(browser: Browser, browserName: string) {
  const { defaultBrowserType: _ignored, ...device } = devices[browserName === 'webkit' ? 'iPhone 13' : 'Pixel 7']
  void _ignored
  const ctx = await browser.newContext({ ...device, viewport: { width: 375, height: 812 }, baseURL: test.info().project.use.baseURL, locale: 'en-US' })
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-prefs')) {
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d' }))
      sessionStorage.setItem('e2e-prefs', '1')
    }
  })
  return ctx
}

/** Ngón tay chạm giữ `ms` mili giây rồi nhấc. */
async function press(target: Locator, ms: number) {
  await target.evaluate(async (btn, ms) => {
    const r = btn.getBoundingClientRect()
    const init = { pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }
    btn.dispatchEvent(new PointerEvent('pointerdown', { ...init, buttons: 1 }))
    await new Promise((ok) => setTimeout(ok, ms))
    btn.dispatchEvent(new PointerEvent('pointerup', { ...init, buttons: 0 }))
  }, ms)
}

test.describe('English on a 375×812 phone', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox has no isMobile')

  test('shift, fight, handbook, shop, achievements, map, leaderboard fit the screen', async ({ browser, browserName }) => {
    test.setTimeout(150_000)
    const ctx = await phone(browser, browserName)
    const page = await ctx.newPage()
    await page.goto('/?fast=1&seed=3&store=local')
    await expect(page.getByRole('heading', { name: 'Where shall we fish today?' })).toBeVisible()
    await shot(page, 'phone-picker')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await page.getByTestId('ticket-1').tap()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    await expect(page.locator('.topbar__actions > *')).toHaveCount(5)
    // máy cảm ứng: không hiện dòng phím tắt (lời gợi ý trong trận kéo đã nói cách rê ngón tay)
    await expect(page.getByTestId('controls-hint')).toHaveCount(0)
    await expectEnglish(page)
    await expectNoOverflow(page)

    const primary = page.getByTestId('primary')
    await press(primary, 900)
    await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
    await strikeOnWindow(page, 30_000, 'touch')
    await expect(app(page)).toHaveAttribute('data-phase', 'fighting')
    await shot(page, 'phone-fight')
    await expectEnglish(page)
    await expectNoOverflow(page)
    const r = await fightByTouch(page)
    expect(r.end).toBe('landable')
    await expect(primary).toHaveText('Net it')
    await press(primary, 30)
    await expect(app(page)).toHaveAttribute('data-phase', 'result')
    await expect(page.getByText(/into the keepnet/)).toBeAttached()
    await shot(page, 'phone-shift')
    await expectEnglish(page)
    await expectNoOverflow(page)

    await page.getByTestId('open-handbook').tap()
    await page.locator('[data-caught="yes"]').first().scrollIntoViewIfNeeded()
    await expect(page.locator('[data-caught="yes"] .species__vi').first()).toBeVisible()
    await shot(page, 'phone-handbook')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await page.getByTestId('open-shop').tap()
    await expect(page.getByRole('heading', { name: 'Rods' })).toBeVisible()
    await shot(page, 'phone-shop')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await page.getByRole('tab', { name: 'Bait ingredients' }).tap()
    await expectEnglish(page)
    await expectNoOverflow(page)
    await page.getByRole('tab', { name: 'Cosmetics' }).tap()
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await page.getByTestId('open-tray').tap()
    await expectEnglish(page)
    await expectNoOverflow(page)
    await page.getByRole('tab', { name: 'Bait' }).tap()
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await openMore(page, 'open-achievements', true)
    await expect(page.getByTestId('ach-count')).toHaveText(/tiers/)
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await openMore(page, 'open-map', true)
    await expect(page.getByTestId('lake-map')).toBeVisible()
    await shot(page, 'phone-map')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await openMore(page, 'open-leaderboard', true)
    await expect(page.getByTestId('board-needs-server')).toContainText('Leaderboards need the server')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await closeSheet(page)

    await openMore(page, 'open-settings', true)
    await expect(page.getByTestId('set-lang')).toContainText('Ngôn ngữ / Language')
    await expectEnglish(page)
    await expectNoOverflow(page)
    await ctx.close()
  })
})
