import { expect, type Page, test } from '@playwright/test'
import { app, castLine, strikeOnWindow } from './helpers'
import { expectTidy } from './layout'

/**
 * Sông Amazon (chủ dự án chốt 2026-12-04): vé miễn phí, không "Giờ!" lúc cá cắn, piranha rỉa sạch mồi, mắc phải cá sấu
 * phải cắt dây. Cơ hội piranha, cá sấu được ép qua móc test (__canThu) để test không phụ thuộc may rủi.
 */

/** Người chơi cấp 8, 5000 xu, đồ câu cá to (cần 50H, dây 6.0, lưỡi số 12). */
async function seedAngler(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('can-thu:v1')) return
    localStorage.setItem('can-thu:view', 'office')
    const state = {
      owned: { rods: ['can_tre_36', 'canh_tre', 'can_quai_vat_30'], lines: ['day_10', 'day_60'], floats: ['phao_nano'], hooks: ['luoi_3', 'luoi_12'] },
      equipped: { rod: 'can_quai_vat_30', line: 'day_60', float: 'phao_nano', rig: 'can4_cau2', hook: 'luoi_12' },
    }
    localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 5000, xp: 3000, state } }))
  })
}

type Loc = { piranha?: { chance: number }; caiman?: { chance: number }; predation?: { chance: number } }
type St = {
  player: { coins: number }
  cfg: { location: Loc & Record<string, unknown> }
  game: { phase: string; bite?: { empty?: boolean; strikeOpen: number; strikeClose: number; strip?: { cleaned: boolean; end: number } }; fight?: { hookedCaiman?: unknown } }
  setState?: never
}
type Store = { getState(): St; setState(p: Partial<St>): void }

/** Đặt cơ hội piranha, cá sấu, cá to đớp cá ở hồ đang câu (chỉ trong trang test). */
async function force(page: Page, o: { piranha: number; caiman: number }) {
  await page.evaluate((o) => {
    const s = (globalThis as unknown as { __canThu: Store }).__canThu
    const { cfg } = s.getState()
    const loc = cfg.location
    s.setState({
      cfg: {
        ...cfg,
        location: { ...loc, piranha: { ...loc.piranha!, chance: o.piranha }, caiman: { ...loc.caiman!, chance: o.caiman }, predation: { ...loc.predation!, chance: 0 } },
      },
    })
  }, o)
}

const state = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: Store }).__canThu.getState())

async function enterAmazon(page: Page) {
  await seedAngler(page)
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('loc-song_amazon').click()
  await page.getByTestId('ticket-1').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(page.getByTestId('hud-loc')).toContainText('Sông Amazon')
}

test('thẻ Sông Amazon ghi "Miễn phí", cỡ cá và cần; vào ca không mất xu', async ({ page }) => {
  await seedAngler(page)
  await page.goto('/?fast=1&seed=3&store=local')
  const card = page.getByTestId('loc-song_amazon')
  await expect(card).toContainText('Miễn phí')
  await expect(page.getByTestId('fit-song_amazon')).toHaveText('Cá 1–150 kg · cần 25–50H')
  await card.click()
  for (const h of [1, 2, 4]) await expect(page.getByTestId(`ticket-${h}`)).toContainText('Miễn phí')
  const before = (await state(page)).player.coins
  await page.getByTestId('ticket-4').click()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  expect((await state(page)).player.coins).toBe(before)
})

test('màn chọn chỗ ở 360 px gọn gàng khi chọn Sông Amazon', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await seedAngler(page)
  await page.goto('/?fast=1&seed=3&store=local')
  await page.getByTestId('loc-song_amazon').click()
  await expect(page.getByTestId('loc-blurb')).toContainText('Amazon')
  await expectTidy(page, { lines: { '.ticket strong': 1 }, apart: ['.ticket-row'] })
})

test('lúc cá cắn thật không có "Giờ!": nút chính không sáng gấp, không có chữ báo', async ({ page }) => {
  test.setTimeout(90_000)
  await enterAmazon(page)
  await force(page, { piranha: 0, caiman: 0 })
  for (let tries = 0; tries < 4; tries++) {
    await castLine(page)
    // đợi tới giữa cửa sổ giật rồi nhìn màn hình
    const seen = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const s = (globalThis as unknown as { __canThu: Store }).__canThu
          const started = Date.now()
          const timer = setInterval(() => {
            const { game } = s.getState()
            const b = game.bite
            const now = Date.now()
            if (b && !b.empty && game.phase === 'waiting' && now >= b.strikeOpen + 80 && now <= b.strikeClose - 80) {
              clearInterval(timer)
              const primary = document.querySelector('[data-testid=primary]')!
              resolve(JSON.stringify({ text: document.body.innerText.includes('Giờ!'), urgent: primary.classList.contains('is-urgent'), label: primary.textContent }))
            } else if (game.phase === 'result' || b?.empty || now - started > 40_000) {
              clearInterval(timer)
              resolve('')
            }
          }, 20)
        }),
    )
    if (seen) {
      expect(JSON.parse(seen)).toEqual({ text: false, urgent: false, label: 'Giật' })
      return
    }
    await page.keyboard.press('Space')
    await expect(app(page)).toHaveAttribute('data-phase', /ready|result/)
    if ((await app(page).getAttribute('data-phase')) === 'result') await page.keyboard.press('Space')
  }
  throw new Error('không gặp cửa sổ giật nào')
})

test('piranha rỉa sạch mồi: kết quả lưỡi trống', async ({ page }) => {
  test.setTimeout(90_000)
  await enterAmazon(page)
  await force(page, { piranha: 1, caiman: 0 })
  for (let tries = 0; tries < 5; tries++) {
    await castLine(page)
    const strip = (await state(page)).game.bite?.strip
    if (strip?.cleaned) {
      await expect(app(page)).toHaveAttribute('data-phase', 'result', { timeout: 30_000 })
      await expect(page.getByTestId('hint')).toContainText('Piranha rỉa sạch mồi')
      return
    }
    // lần này cá thật tới trước đàn: nhấc cần quăng lại
    await page.keyboard.press('Space')
    await expect(app(page)).toHaveAttribute('data-phase', /ready|result/)
    if ((await app(page).getAttribute('data-phase')) === 'result') await page.keyboard.press('Space')
  }
  throw new Error('không gặp đàn piranha rỉa sạch mồi')
})

test('mắc phải cá sấu: nút "Cắt dây" thay nút chính; cắt dây thì thoát nạn, mất tiền buộc lại thẻo, lưỡi', async ({ page }) => {
  test.setTimeout(90_000)
  await enterAmazon(page)
  await force(page, { piranha: 0, caiman: 1 })
  for (let tries = 0; tries < 4; tries++) {
    await castLine(page)
    try {
      await strikeOnWindow(page, 60_000)
    } catch {
      await page.keyboard.press('Space')
      continue
    }
    if ((await state(page)).game.fight?.hookedCaiman) break
  }
  expect((await state(page)).game.fight?.hookedCaiman).toBeTruthy()
  await expect(page.getByTestId('primary')).toHaveCount(0)
  const cut = page.getByTestId('cut-line')
  await expect(cut).toHaveText('Cắt dây')
  await expect(page.getByTestId('hint')).toContainText('Mắc phải cá sấu! Cắt dây đi')
  const before = (await state(page)).player.coins
  await cut.click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByTestId('hint')).toContainText('Cắt dây thoát nạn cá sấu')
  // mất thẻo, lưỡi: 150 xu buộc lại (snapCostXu); không có con nào vào rọng
  expect(before - (await state(page)).player.coins).toBe(150)
  await expect(page.getByTestId('hud-keepnet')).toHaveText('0')
})
