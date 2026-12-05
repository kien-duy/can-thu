import { expect, test } from '@playwright/test'
import { app, enterShift } from './helpers'
import { expectTidy, layoutProblems } from './layout'

/**
 * Bố cục ở 360 px (Android nhỏ), cả tiếng Việt và tiếng Anh: nhãn không xuống dòng, chữ không gãy giữa từ, các phần
 * tử cạnh nhau không đè nhau (tests/e2e/layout.ts). Mỗi chỗ ở đây từng hỏng thật, tìm ra khi chụp và xem từng màn
 * (đợt kiểm bố cục 2026-12-02, TODO.md):
 * - Chuẩn bị → Mồi: thanh vị mồi mượn cột nhãn 22 px của HUD, "Thơm ngọt" gãy hai dòng đè lên thanh
 * - Tự trộn: tên nguyên liệu ("Earthworms", "Fermented") lấn sang nút (i)
 * - vé "30 phút (giờ thật)" xuống ba dòng; "Cách chơi", "Tiếng Việt" gãy hai dòng cạnh tiêu đề
 * - tab sổ tay co lại, chữ tràn sang tab bên cạnh ("Nhật ký câuNhịp phao")
 * - nút "See achievements" gãy hai dòng
 * - menu Thêm bị thông báo che mất "Tài khoản", "Kết thúc ca"
 * - dòng "Chỗ của bạn" dính sát mép dưới sơ đồ hồ
 */
const PHONE = { width: 360, height: 740 }

for (const lang of ['vi', 'en'] as const)
  test.describe(`360 px, ${lang}`, () => {
    test.use({ viewport: PHONE, locale: lang === 'vi' ? 'vi-VN' : 'en-US' })

    test('màn chọn vé: thời lượng một dòng, "(giờ thật)" một dòng nhỏ, nút bên tiêu đề không gãy', async ({ page }) => {
      await page.goto('/?fast=1&seed=3&store=local')
      await expect(page.getByTestId('ticket-1')).toBeVisible()
      await expectTidy(page, {
        lines: { '.ticket > strong': 1, '.ticket__real': 1, '.ticket > span:last-child': 1, '.dialog__head > :not(h2)': 1 },
        apart: ['.ticket', '.ticket-row', '.dialog__head'],
      })
    })

    test('Chuẩn bị: thanh vị mồi và bảng tự trộn không xuống dòng, không đè nhau', async ({ page }) => {
      await enterShift(page)
      await page.getByTestId('open-tray').click()
      await page.getByTestId('tab-bait').click()
      // chậu đang dùng: bốn hàng nhãn + thanh
      await expectTidy(page, { lines: { '.axes .meter > span:first-child': 1, '.sheet .tabs button': 1 }, apart: ['.axes', '.axes .meter', '.sheet .tabs'] })
      // Tự trộn có muỗng sẵn: thêm bảng vị của chậu sắp trộn ở cuối
      await page.evaluate(() => {
        type St = { getState(): { openTrayWithRecipe(r: { scoops: Record<string, number> }): void } }
        ;(globalThis as unknown as { __canThu: St }).__canThu.getState().openTrayWithRecipe({ scoops: { bot_nen: 3, bot_tom: 2, tinh_chua: 1 } })
      })
      await page.getByTestId('mix-custom').scrollIntoViewIfNeeded()
      await expect(page.locator('.axes')).toHaveCount(2)
      await expectTidy(page, {
        lines: { '.axes .meter > span:first-child': 1, '.ico-table th': 1, '.ico-table .ico-cell strong': 3, '.ico-table .stepper': 1 },
        apart: ['.axes', '.axes .meter', '.ico-table .ico-cell', '.ico-table tbody tr', '.ico-table thead tr'],
      })
      // cột tên không hẹp hơn từ dài nhất, nên bảng có thể rộng ra: vẫn phải nằm trong lòng bảng trượt
      const spill = await page.evaluate(() => {
        const sheet = document.querySelector('.sheet')!
        const pad = parseFloat(getComputedStyle(sheet).paddingRight)
        return document.querySelector('.ico-table')!.getBoundingClientRect().right - (sheet.getBoundingClientRect().right - pad)
      })
      expect(spill, 'bảng tự trộn lòi khỏi bảng trượt (px)').toBeLessThanOrEqual(0.5)
    })

    test('sổ tay: tab không co lại đè lên nhau; Nhiệm vụ: nút xem thành tích một dòng', async ({ page }) => {
      await enterShift(page)
      await page.getByTestId('open-handbook').click()
      await expectTidy(page, { lines: { '.sheet .tabs button': 1 }, apart: ['.sheet .tabs', '.sheet__head'] })
      await page.getByTestId('sheet-close').click()
      await page.getByTestId('open-quests').click()
      await page.getByTestId('quests-to-achievements').scrollIntoViewIfNeeded()
      await expectTidy(page, { lines: { '[data-testid=quests-to-achievements]': 1 }, apart: ['.sheet-foot', '.sheet__head'] })
    })

    test('menu Thêm nằm trên thông báo; sơ đồ hồ có khoảng cách tới dòng "Chỗ của bạn"', async ({ page }) => {
      await enterShift(page)
      // vào ca luôn có thông báo; thêm một cái dài để chắc chắn có thông báo nằm giữa màn lúc mở menu
      await page.evaluate(() => {
        type St = { getState(): { toast(t: string): void } }
        ;(globalThis as unknown as { __canThu: St }).__canThu.getState().toast('Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt.')
      })
      // điện thoại dọc ở chế độ văn phòng chỉ hiện thông báo mới nhất (app.css, màn chật)
      await expect(page.locator('.toast').last()).toBeVisible()
      await page.locator('.more summary').click()
      const covered = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.more__menu > button'))
          .filter((b) => {
            const r = b.getBoundingClientRect()
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            return r.height > 0 && r.bottom <= innerHeight && !(hit && b.contains(hit))
          })
          .map((b) => b.textContent?.trim()),
      )
      expect(covered, 'mục menu bị che').toEqual([])
      await expectTidy(page, { lines: { '.more__menu > button > span': 1 }, apart: ['.more__menu'] })
      await page.getByTestId('open-map').click()
      const gap = await page.evaluate(() => document.querySelector('[data-testid=map-where]')!.getBoundingClientRect().top - document.querySelector('[data-testid=lake-map]')!.getBoundingClientRect().bottom)
      expect(gap, 'khoảng cách sơ đồ → "Chỗ của bạn"').toBeGreaterThanOrEqual(8)
    })

    test('chuột ở cửa sổ hẹp: rê qua thẻ trạng thái không mở phần chi tiết che hàng nút', async ({ page }) => {
      await enterShift(page)
      await page.locator('.status').hover()
      await expect(page.getByTestId('status-details')).toBeHidden()
      // bấm mở rồi bấm đóng: chuột vẫn nằm trên thẻ, hàng nút bên dưới vẫn bấm được
      await page.getByTestId('status-toggle').click()
      await expect(page.getByTestId('status-details')).toBeVisible()
      await page.getByTestId('status-toggle').click()
      await expect(page.getByTestId('status-details')).toBeHidden()
      await page.getByTestId('open-tray').click({ timeout: 5000 })
      await expect(page.getByRole('dialog')).toBeVisible()
    })
  })

test('máy tính bảng dọc 768 px: hàng nút trên cùng một hàng, không đè thẻ trạng thái', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await enterShift(page)
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  const tops = await page.evaluate(() => Array.from(document.querySelectorAll('.topbar__actions > *')).map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(tops).size, `hàng nút: ${tops.join(', ')}`).toBe(1)
  // nút có chữ (issue #19) không lòi ra ngoài mép phải
  const right = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.topbar__actions > *')).map((e) => e.getBoundingClientRect().right)))
  expect(right).toBeLessThanOrEqual(768)
  await expectTidy(page, { apart: ['.topbar'] })
})

test.describe('chính bộ kiểm', () => {
  test.use({ viewport: PHONE })
  test('dựng lại lỗi cũ của thanh vị mồi (trước 40bc291) thì expectTidy bắt được cả xuống dòng lẫn đè thanh', async ({ page }) => {
    await enterShift(page)
    await page.getByTestId('open-tray').click()
    await page.getByTestId('tab-bait').click()
    // bố cục cũ: mỗi hàng một lưới .meter của HUD, cột nhãn 22 px
    await page.addStyleTag({ content: '.axes{grid-template-columns:none;gap:4px;font-size:inherit}.axes .meter{display:grid}.axes .meter>span:first-child{white-space:normal}' })
    const found = (await layoutProblems(page, { lines: { '.axes .meter > span:first-child': 1 }, apart: ['.axes', '.axes .meter'] })).join('\n')
    expect(found).toContain('"Thơm ngọt" xuống 2 dòng')
    // Chữ có tràn khỏi cột 22 px sang thanh hay không tuỳ phông: trên máy Mac (ảnh chủ dự án gửi) chữ dài nhất tràn và
    // đè thanh; phông trên CI hẹp hơn nên chỉ xuống dòng, không đè (run 46830717200, cả ba trình duyệt). Chỉ đòi bộ
    // kiểm báo đè khi chữ thật sự tràn ra ngoài cột.
    const spills = await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll<HTMLElement>('.axes .meter > span:first-child')).find((e) => e.textContent === 'Thơm ngọt')!
      const track = label.nextElementSibling!.getBoundingClientRect()
      const r = document.createRange()
      r.selectNodeContents(label)
      return Math.max(...Array.from(r.getClientRects()).map((b) => b.right)) > track.left + 0.5
    })
    if (spills) expect(found).toMatch(/"Thơm ngọt" đè lên span\.meter__track/)
  })
})

/** Chữ HTML đang hiện nhỏ hơn 12 px (bỏ qua chữ trong SVG: cỡ theo khung, kiểm riêng; bỏ chữ ẩn cho trình đọc màn hình). */
async function tinyText(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const bad: string[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      if (!el || !n.textContent?.trim() || el.closest('svg, .sr-only, script, style')) continue
      const r = el.getBoundingClientRect()
      if (r.width < 1 || r.height < 1 || !el.checkVisibility({ visibilityProperty: true })) continue
      const px = parseFloat(getComputedStyle(el).fontSize)
      if (px < 12) bad.push(`"${n.textContent.trim().slice(0, 30)}" ${px}px (${el.className})`)
    }
    return bad
  })
}

/** Cỡ chữ "2 nấc" trên màn (px), null nếu ẩn. */
async function marksPx(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const t = document.querySelector<SVGTextElement>('.float-frame .float-view__marks text')
    if (!t || getComputedStyle(t).display === 'none' || t.getBoundingClientRect().width < 1) return null
    return parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM()!.a
  })
}

for (const viewport of [PHONE, { width: 1280, height: 800 }])
  test(`${viewport.width} px: chữ HTML không nhỏ hơn 12 px ở màn chọn vé, trong ca, cửa hàng`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/?fast=1&seed=3&store=local')
    await expect(page.getByTestId('ticket-1')).toBeVisible()
    expect(await tinyText(page)).toEqual([])
    await page.getByTestId('ticket-1').click()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    expect(await tinyText(page)).toEqual([])
    await page.getByTestId('open-shop').click()
    await expect(page.locator('.sheet')).toBeVisible()
    expect(await tinyText(page)).toEqual([])
  })

for (const floatSize of ['s', 'm', 'l'] as const)
  test(`khung phao cỡ ${floatSize}: chữ "2 nấc" ≥ 12 px trên màn hoặc ẩn`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.addInitScript((f) => localStorage.setItem('can-thu:prefs', JSON.stringify({ scene: '2d', floatSize: f })), floatSize)
    await enterShift(page, undefined, '3d')
    await expect(page.locator('.float-frame .float-view').first()).toBeVisible()
    const px = await marksPx(page)
    if (floatSize === 's') expect(px).toBeNull()
    else expect(px).toBeGreaterThanOrEqual(12)
  })
