import { expect, type Page, test } from '@playwright/test'
import { app } from './helpers'
import { FAR_SLOT_MS, farVisitInSlot } from '../../src/game/riverLife'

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
      const w = { kind: weather, tempC: 27, windMs: weather === 'flood' ? 6 : 1, waterTempC: 27 }
      localStorage.setItem(
        'can-thu:v1',
        JSON.stringify({
          sessions: [{ id: 'amz', locationId: 'song_amazon', kind: 'paid_shift', ticketCoins: 30, startedAt: now - 10 * 60_000, plannedEndAt: now + 40 * 60_000, weather: w }],
          catches: [
            ['hong_vy', 4200],
            ['chim_trang', 600],
          ].map(([speciesId, weightG], i) => ({ id: `a-${i}`, sessionId: 'amz', speciesId, locationId: 'song_amazon', weightG, caughtAt: now - (5 - i) * 60_000, localHour: 9, weatherKind: weather, bait: {}, rig: {}, fate: 'kept' })),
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

type St = { getState(): { thiefWaves: number }; setState(p: object): void }
async function waveNow(page: Page) {
  await page.evaluate(() => {
    const s = (globalThis as unknown as { __canThu: St }).__canThu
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
