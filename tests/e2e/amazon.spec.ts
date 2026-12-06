import { expect, type Page, test } from '@playwright/test'
import { app, castLine, strikeOnWindow } from './helpers'
import { expectTidy } from './layout'
import { FAR_SLOT_MS, farVisitInSlot } from '../../src/game/riverLife'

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

// ---------------------------------------------------------------- cảnh (phần hình ảnh)

/**
 * Sông Amazon (góp ý 2026-12-04): vào ca ở song_amazon, cảnh 3D và mặt cắt 2D không lỗi, không vịt, không hàng xóm,
 * không quán nước; kẻ trộm là cá sấu, có nút "Đuổi cá sấu". Mưa lũ: mặt cắt 2D nhiều gỗ trôi hơn.
 *
 * Chụp ảnh duyệt: AMAZON_SHOTS=replica/screens/amazon npx playwright test tests/e2e/amazon.spec.ts --project=chromium
 * (không commit thư mục ảnh).
 */
const SHOTS = process.env.AMAZON_SHOTS

type Opts = { scene: '2d' | '3d'; weather?: 'sunny' | 'flood'; quality?: 'low' | 'medium' | 'high' }

/** Ca có vé đang mở ở Sông Amazon (nạp vào bản lưu trên máy), hai con cá trong thùng cho cá sấu có cái để đớp. */
async function seed(page: Page, o: Opts) {
  await page.addInitScript(
    ({ scene, weather, quality }) => {
      localStorage.removeItem('can-thu:e2e-no-thieves')
      if (localStorage.getItem('can-thu:v1')) return
      const now = Date.now()
      localStorage.setItem('can-thu:view', '3d')
      localStorage.setItem('can-thu:prefs', JSON.stringify({ scene, quality }))
      // ngày lũ: mưa (kind 'rain') có cờ flood, như sim chọn (src/sim/world.ts)
      const w = { kind: weather === 'flood' ? 'rain' : weather, ...(weather === 'flood' ? { flood: true } : {}), tempC: 27, windMs: weather === 'flood' ? 6 : 1, waterTempC: 27 }
      localStorage.setItem(
        'can-thu:v1',
        JSON.stringify({
          sessions: [{ id: 'amz', locationId: 'song_amazon', kind: 'paid_shift', ticketCoins: 30, startedAt: now - 10 * 60_000, plannedEndAt: now + 40 * 60_000, weather: w }],
          catches: [
            ['hong_vy', 4200],
            ['chim_trang', 600],
          ].map(([speciesId, weightG], i) => ({ id: `a-${i}`, sessionId: 'amz', speciesId, locationId: 'song_amazon', weightG, caughtAt: now - (5 - i) * 60_000, localHour: 9, weatherKind: weather === 'flood' ? 'rain' : weather, bait: {}, rig: {}, fate: 'kept' })),
          player: { version: 1, coins: 500, xp: 1500, state: {} },
        }),
      )
    },
    { scene: o.scene, weather: o.weather ?? 'sunny', quality: o.quality ?? 'low' },
  )
}

/** Lỗi trên trang (ngoại lệ, console.error). Bỏ qua cảnh báo hiệu năng WebGL của trình duyệt chạy không màn hình. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/GPU stall|WebGL: |GL_INVALID|Failed to load resource/.test(m.text())) errors.push(m.text())
  })
  return errors
}

const webgl = (page: Page) =>
  page.evaluate(() => {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  })

const sceneReady = (page: Page) => expect(page.locator('[data-testid=scene-loader]:not([data-state=done])')).toHaveCount(0, { timeout: 45_000 })

type ThiefSt = { getState(): { thiefWaves: number }; setState(p: object): void }
async function waveNow(page: Page) {
  await page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: ThiefSt }).__canThu
    s.setState({ thiefWave: { at: Date.now(), size: 1, n: s.getState().thiefWaves + 10 }, thiefActive: undefined, thiefSize: 1 })
  })
  await expect(page.getByTestId('chase-thief')).toBeVisible()
}

/** Sơ đồ hồ: không quán, không hàng xóm. */
async function mapHasNoPeople(page: Page) {
  await page.locator('.more summary').click()
  await page.getByTestId('open-map').click()
  await expect(page.getByTestId('lake-map')).toBeVisible()
  await expect(page.getByTestId('stall')).toHaveCount(0)
  await expect(page.locator('[data-testid^=npc-]')).toHaveCount(0)
  await expect(page.locator('[data-testid^=seat-row-]')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('lake-map')).toHaveCount(0)
}

test('Sông Amazon 3D: vào ca không lỗi, sơ đồ không quán không hàng xóm; kẻ trộm là cá sấu, đuổi được', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('about:blank')
  test.skip(!(await webgl(page)), 'trình duyệt không có WebGL')
  const errors = watchErrors(page)
  await seed(page, { scene: '3d' })
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(app(page)).toHaveAttribute('data-scene', '3d')
  await sceneReady(page)
  await expect(page.locator('canvas')).toHaveCount(1)
  await mapHasNoPeople(page)
  await waveNow(page)
  const btn = page.getByTestId('chase-thief')
  await expect(btn).toHaveAttribute('data-kind', 'ca_sau')
  await expect(btn).toContainText('Đuổi cá sấu')
  await btn.click()
  await expect(btn).toBeHidden()
  await page.waitForTimeout(500)
  expect(errors).toEqual([])
})

for (const weather of ['sunny', 'flood'] as const)
  test(`Sông Amazon 2D (${weather}): không vịt, không hàng xóm, không quán; gỗ trôi, cá sấu trên sông`, async ({ page }) => {
    const errors = watchErrors(page)
    await seed(page, { scene: '2d', weather })
    await page.goto('/?fast=1&seed=3&store=local')
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    const cs = page.getByTestId('cross-section')
    await expect(cs).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(cs).toHaveAttribute('data-neighbours', '0')
    await expect(page.getByTestId('ducks-2d')).toHaveCount(0)
    await expect(page.getByTestId('stall-sign-2d')).toHaveCount(0)
    const river = page.getByTestId('river-2d')
    await expect(river).toHaveCount(1)
    await expect(river).toHaveAttribute('data-logs', weather === 'flood' ? '7' : '4')
    await mapHasNoPeople(page)
    await waveNow(page)
    await expect(page.getByTestId('chase-thief')).toContainText('Đuổi cá sấu')
    expect(errors).toEqual([])
  })

/** Quăng, giật tới khi mắc phải cá sấu (cơ hội cá sấu ép bằng 1). */
async function hookCaiman(page: Page) {
  await force(page, { piranha: 0, caiman: 1 })
  for (let tries = 0; tries < 4; tries++) {
    await castLine(page)
    try {
      await strikeOnWindow(page, 60_000)
    } catch {
      await page.keyboard.press('Space')
      continue
    }
    if ((await state(page)).game.fight?.hookedCaiman) return
  }
  throw new Error('không mắc được cá sấu')
}

test('mắc phải cá sấu ở 2D: thấy con cá sấu ở đầu dây thay cho bóng cá; cắt dây thì hết', async ({ page }) => {
  test.setTimeout(90_000)
  await seed(page, { scene: '2d' })
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(page.getByTestId('cross-section')).toBeVisible()
  await hookCaiman(page)
  await expect(page.getByTestId('hooked-caiman-2d')).toHaveCount(1)
  await expect(page.getByTestId('bite-shadow')).toHaveCount(0)
  await page.getByTestId('cut-line').click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByTestId('hooked-caiman-2d')).toHaveCount(0)
})

/**
 * Móc cá mồi sống, ép cá sấu chắc chắn tới đớp mồi sớm (không piranha, không mắc cá sấu), rồi quăng. Mồi cá hút cá
 * nên có lần cá thật tới trước cá sấu (không có cảnh đớp): nhấc cần quăng lại. Trả về mốc strip khi phao còn chờ.
 */
async function castForBaitTake(page: Page) {
  type S = { getState(): { player: object; cfg: { location: Record<string, object> } }; setState(p: object): void }
  await page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: S }).__canThu
    const { player, cfg } = s.getState()
    const loc = cfg.location
    s.setState({
      player: { ...player, liveStock: { ca_moi: 20 }, hookBait: 'ca_moi' },
      cfg: { ...cfg, location: { ...loc, piranha: { ...loc.piranha, chance: 0 }, caiman: { ...loc.caiman, chance: 0, baitTake: { chance: 1, atSec: [8, 10] } } } },
    })
  })
  for (let tries = 0; tries < 6; tries++) {
    await castLine(page)
    const got = await page.evaluate(() => {
      const g = (globalThis as unknown as { __canThu: { getState(): { game: { phase: string; bite?: { strip?: { by?: string; start: number; end: number } } } } } }).__canThu.getState().game
      const st = g.bite?.strip
      return st?.by === 'caiman' && (g.phase === 'sinking' || g.phase === 'waiting') && Date.now() < st.end - 50 ? st : null
    })
    if (got) return got
    // lần này cá thật tới trước: nhấc cần quăng lại
    await page.keyboard.press('Space')
    await expect(app(page)).toHaveAttribute('data-phase', /ready|result/)
    if ((await app(page).getAttribute('data-phase')) === 'result') await page.keyboard.press('Space')
    await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  }
  throw new Error('không gặp cá sấu đớp mồi')
}

/** Giãn mốc cá sấu đớp ra (chế độ nhanh chỉ vài trăm ms: máy CI chậm bỏ lỡ, chụp 3D không kịp): đớp sau 3 s, trong 2,4 s. */
async function stretchTake(page: Page) {
  return page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: { getState(): { game: { bite: { strip: object } } }; setState(p: object): void } }).__canThu
    const { game } = s.getState()
    const start = Date.now() + 3000
    const strip = { ...game.bite.strip, start, end: start + 2400 }
    s.setState({ game: { ...game, bite: { ...game.bite, strip, dissolveAt: strip.end } } })
    return strip
  })
}

/** Đợi tới mốc `at` của đồng hồ lượt câu (Date.now() trong trang; store.now chỉ nhích theo nhịp tick nên chậm hơn). */
async function untilGame(page: Page, at: number) {
  const d = await page.evaluate((at) => at - Date.now(), at)
  if (d > 0) await page.waitForTimeout(d)
}

test('cá sấu đớp mồi cá sống ở 2D: lao tới, đớp ở lưỡi câu, ngậm mồi lặn đi; kết quả lưỡi trống', async ({ page }) => {
  test.setTimeout(90_000)
  await seed(page, { scene: '2d' })
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(page.getByTestId('cross-section')).toBeVisible()
  await castForBaitTake(page)
  const strip = await stretchTake(page)
  // đồng hồ trang do test điều khiển: dừng đúng từng pha (chờ giờ thật thì máy bận có lúc trễ quá cả pha). Cài sau khi
  // vào ca: cài trước lúc mở trang thì Firefox mở trang quá lâu
  await page.clock.install()
  const take = page.getByTestId('caiman-take-2d')
  await expect(take).toHaveCount(0)
  for (const [at, stage] of [
    [strip.start - 450, 'approach'],
    [strip.start + 800, 'grab'],
    [strip.end + 300, 'dive'],
  ] as const) {
    await page.clock.pauseAt(at)
    await page.clock.runFor(100)
    await expect(take).toHaveAttribute('data-stage', stage)
  }
  await page.clock.resume()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByTestId('hint')).toContainText('Cá sấu đớp mất')
  await expect(take).toHaveCount(0, { timeout: 5_000 })
})

// ---------------------------------------------------------------- ảnh duyệt (chỉ khi đặt AMAZON_SHOTS)

/** Một lúc trong ngày 2026-12-04 (giờ máy) có thú `kind` đang đứng uống nước ở bờ bên kia. */
function farMoment(kind: string, fromHour: number): number {
  const start = new Date(2026, 11, 4, fromHour).getTime()
  const hourOf = (ms: number) => new Date(ms).getHours()
  for (let slot = Math.floor(start / FAR_SLOT_MS); ; slot++) {
    const v = farVisitInSlot(slot * FAR_SLOT_MS + 1, hourOf)
    if (v && v.kind === kind) return v.at + v.untilMs * 0.5
  }
}

test.describe('ảnh duyệt Sông Amazon', () => {
  test.skip(!SHOTS, 'chỉ chụp khi đặt AMAZON_SHOTS')
  test.describe.configure({ mode: 'serial' })

  for (const [w, h] of [
    [1280, 800],
    [375, 812],
  ] as const)
    for (const weather of ['sunny', 'flood'] as const)
      for (const [when, hour] of [
        ['day', 10],
        ['night', 21],
      ] as const)
        test(`3D ${w}×${h} ${weather} ${when}`, async ({ page }) => {
          test.setTimeout(120_000)
          await page.setViewportSize({ width: w, height: h })
          await page.clock.install({ time: new Date(2026, 11, 4, hour, 7).getTime() })
          await seed(page, { scene: '3d', weather, quality: 'medium' })
          await page.goto('/?fast=1&seed=3&store=local')
          await sceneReady(page)
          await page.waitForTimeout(2500)
          await page.screenshot({ path: `${SHOTS}/3d-${w}x${h}-${weather}-${when}.png` })
        })

  test('3D gỗ trôi, cá sấu bơi (góc rộng)', async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.clock.install({ time: new Date(2026, 11, 4, 15, 3).getTime() })
    await seed(page, { scene: '3d', weather: 'flood', quality: 'high' })
    await page.goto('/?fast=1&seed=3&store=local')
    await sceneReady(page)
    await page.waitForTimeout(6000)
    await page.screenshot({ path: `${SHOTS}/3d-logs-caimans-flood.png` })
  })

  for (const kind of ['deer', 'jaguar', 'monkey', 'tapir'] as const)
    test(`3D thú ra bờ bên kia: ${kind}`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.clock.install({ time: farMoment(kind, kind === 'tapir' || kind === 'jaguar' ? 17 : 9) })
      await seed(page, { scene: '3d', quality: 'medium' })
      await page.goto('/?fast=1&seed=3&store=local')
      await sceneReady(page)
      await page.waitForTimeout(2000)
      await page.screenshot({ path: `${SHOTS}/3d-far-${kind}.png` })
    })

  for (const weather of ['sunny', 'flood'] as const)
    for (const [w, h] of [
      [1280, 800],
      [375, 812],
    ] as const)
      test(`2D ${weather} ${w}×${h}`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h })
        await page.clock.install({ time: new Date(2026, 11, 4, 10, 7).getTime() })
        await seed(page, { scene: '2d', weather })
        await page.goto('/?fast=1&seed=3&store=local')
        await expect(page.getByTestId('cross-section')).toBeVisible()
        await page.waitForTimeout(1500)
        await page.screenshot({ path: `${SHOTS}/2d-${w}x${h}-${weather}.png` })
      })

  test('thẻ địa điểm', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.addInitScript(() => {
      if (localStorage.getItem('can-thu:v1')) return
      localStorage.setItem('can-thu:view', 'office')
      localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: 500, xp: 1500, state: {} } }))
    })
    await page.goto('/?fast=1&seed=3&store=local')
    const card = page.getByTestId('loc-song_amazon')
    await card.scrollIntoViewIfNeeded()
    await card.click()
    await page.waitForTimeout(300)
    await card.screenshot({ path: `${SHOTS}/card.png` })
    await page.screenshot({ path: `${SHOTS}/picker.png` })
  })

  for (const scene of ['3d', '2d'] as const)
    for (const weather of ['sunny', 'flood'] as const)
      test(`mắc phải cá sấu (${scene}, ${weather})`, async ({ page }) => {
        test.setTimeout(120_000)
        await page.setViewportSize({ width: 1280, height: 800 })
        await seed(page, { scene, weather, quality: 'medium' })
        await page.goto('/?fast=1&seed=3&store=local')
        if (scene === '3d') await sceneReady(page)
        await hookCaiman(page)
        await page.waitForTimeout(1200)
        await page.screenshot({ path: `${SHOTS}/hooked-caiman-${scene}-${weather}.png` })
      })

  for (const scene of ['3d', '2d'] as const)
    test(`cá sấu đớp mồi cá sống (${scene})`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.clock.install({ time: new Date(2026, 11, 4, 10, 7).getTime() })
      await seed(page, { scene, quality: 'medium' })
      await page.goto('/?fast=1&seed=3&store=local')
      if (scene === '3d') await sceneReady(page)
      await castForBaitTake(page)
      const strip = await stretchTake(page)
      const shots: [string, number][] = [
        ['1-approach', strip.start - 300],
        ['2-grab', strip.start + 100],
        ['3-shake', strip.start + 1200],
        ['4-dive', strip.end + 400],
      ]
      for (const [name, at] of shots) {
        await untilGame(page, at)
        await page.screenshot({ path: `${SHOTS}/bait-take-${scene}-${name}.png` })
      }
    })

  for (const scene of ['3d', '2d'] as const)
    test(`cá sấu trộm cá (${scene}): tới thùng, đớp cá trườn về nước`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width: 1280, height: 800 })
      await seed(page, { scene, quality: 'medium' })
      await page.goto('/?fast=1&seed=3&store=local')
      if (scene === '3d') await sceneReady(page)
      await waveNow(page)
      // đang bò lên bờ, rồi tới thùng
      const r = await page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): { thieves: { spawnAt: number; arriveAt: number }[] } } }).__canThu.getState().thieves[0]!)
      const wait = async (at: number) => {
        const d = await page.evaluate((at) => at - Date.now(), at)
        if (d > 0) await page.waitForTimeout(d)
      }
      await wait(r.spawnAt + (r.arriveAt - r.spawnAt) * 0.35)
      await page.screenshot({ path: `${SHOTS}/thief-${scene}-1-crawling.png` })
      await wait(r.arriveAt + 400)
      await page.screenshot({ path: `${SHOTS}/thief-${scene}-2-at-box.png` })
      // cho nó lấy cá ngay, chụp lúc đớp và lúc ngậm cá trườn về nước
      const t0 = await page.evaluate(() => {
        const s = (globalThis as unknown as { __canThu: { getState(): { thieves: { state: string; deadline: number }[] }; setState(p: object): void } }).__canThu
        const t = Date.now() + 200
        s.setState({ thieves: s.getState().thieves.map((x) => (x.state === 'coming' ? { ...x, deadline: t } : x)) })
        return t
      })
      for (const [i, ms] of [400, 1300, 2300].entries()) {
        await wait(t0 + ms)
        await page.screenshot({ path: `${SHOTS}/thief-${scene}-${3 + i}-carry.png` })
      }
    })
})

/**
 * Mồi cá sống (chủ dự án yêu cầu 2026-12-05): chỉ ở Sông Amazon. Mua xô cá mồi ở Cửa hàng → Mồi, hoặc móc cá trong rọng
 * (tới 2 kg, chọn ở Mồi móc, con nhẹ nhất trước); cá sấu có khi đớp mất con cá mồi.
 */
test.describe('mồi cá sống', () => {
  type Live = { getState(): { player: { liveStock: Record<string, number>; hookBait: string }; keepnet: { id: string }[] } }
  const live = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: Live }).__canThu.getState())

  test('mua xô cá mồi, móc ở Sông Amazon; cá sấu đớp mất mồi thì lưỡi trống', async ({ page }) => {
    test.setTimeout(90_000)
    await enterAmazon(page)
    await page.getByTestId('open-shop').click()
    await page.getByTestId('tab-bait').click()
    await page.getByTestId('buy-live-ca_moi').click()
    await page.getByTestId('confirm-buy-yes').click() // xô cá mồi 205 xu: qua ngưỡng hỏi lại
    await expect(page.getByTestId('shop-live-ca_moi')).toContainText('5')
    await page.getByTestId('sheet-close').click()
    await page.getByTestId('open-tray').click()
    await page.getByTestId('tab-bait').click()
    await page.getByTestId('hook-ca_moi').click()
    await expect(page.getByTestId('hook-bait')).toHaveAttribute('data-current', 'ca_moi')
    await page.getByTestId('sheet-close').click()
    await expect(page.getByTestId('bait-chip')).toHaveAttribute('data-live', 'ca_moi')
    // cá sấu chắc chắn tới đớp mồi, không có piranha
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: Store }).__canThu
      const { cfg } = s.getState()
      const loc = cfg.location as Loc & { caiman: { baitTake: object }; piranha: object }
      const location = { ...loc, piranha: { ...loc.piranha, chance: 0 }, caiman: { ...loc.caiman, chance: 0, baitTake: { chance: 1, atSec: [1, 2] } } }
      s.setState({ cfg: { ...cfg, location } })
    })
    await castLine(page)
    await expect.poll(async () => (await live(page)).player.liveStock.ca_moi).toBe(4)
    await expect(app(page)).toHaveAttribute('data-phase', 'result', { timeout: 30_000 })
    await expect(page.getByTestId('hint')).toContainText('Cá sấu đớp mất')
  })

  test('cá trong rọng hiện ở Mồi móc, mỗi loài một dòng; quăng là móc con nhẹ nhất, con đó rời rọng', async ({ page }) => {
    await enterAmazon(page)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { session: { id: string } }; setState(p: object): void } }).__canThu
      const sessionId = s.getState().session.id
      const rec = (id: string, speciesId: string, weightG: number) => ({ id, sessionId, speciesId, locationId: 'song_amazon', weightG, caughtAt: Date.now(), localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' })
      // con 2,5 kg quá cỡ làm mồi
      s.setState({ keepnet: [rec('p900', 'piranha', 900), rec('p300', 'piranha', 300), rec('p2500', 'piranha', 2500)] })
    })
    await page.getByTestId('open-tray').click()
    await page.getByTestId('tab-bait').click()
    const opt = page.getByTestId('hook-net:piranha')
    await expect(opt).toContainText('2')
    await opt.click()
    await expect(page.getByTestId('hook-bait')).toHaveAttribute('data-current', 'net:piranha')
    await page.getByTestId('sheet-close').click()
    await expect(page.getByTestId('bait-chip')).toHaveAttribute('data-live', 'ca_moi')
    await castLine(page)
    await expect.poll(async () => (await live(page)).keepnet.map((c) => c.id).sort()).toEqual(['p2500', 'p900'])
    expect((await live(page)).player.hookBait).toBe('net:piranha')
  })

  test('hồ khác: không có lựa chọn cá mồi, cá trong rọng không làm mồi', async ({ page }) => {
    await seedAngler(page)
    await page.goto('/?fast=1&seed=3&store=local')
    await page.getByTestId('loc-ho_dong_xanh').click()
    await page.getByTestId('ticket-1').click()
    await expect(app(page)).toHaveAttribute('data-shift', 'on')
    await page.getByTestId('open-tray').click()
    await page.getByTestId('tab-bait').click()
    await expect(page.getByTestId('hook-bait')).toBeVisible()
    await expect(page.getByTestId('hook-ca_moi')).toHaveCount(0)
    await page.getByTestId('sheet-close').click()
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): { session: { id: string } }; setState(p: object): void } }).__canThu
      const sessionId = s.getState().session.id
      const rec = { id: 'e2e-ca', sessionId, speciesId: 'ro_phi_den', locationId: 'ho_dong_xanh', weightG: 500, caughtAt: Date.now(), localHour: 9, weatherKind: 'sunny', bait: {}, rig: {}, fate: 'kept' }
      s.setState({ keepnet: [rec] })
    })
    await page.getByTestId('open-tray').click()
    await page.getByTestId('tab-bait').click()
    await expect(page.getByTestId('hook-net:ro_phi_den')).toHaveCount(0)
  })
})
