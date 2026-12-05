import { expect, type Page, test } from '@playwright/test'
import { app, castLine, strikeOnWindow } from './helpers'
import { expectTidy } from './layout'

/**
 * Kẻ trộm cá (src/sim/thieves.ts, game/store.ts tickThieves, ui/ThiefChase.tsx): ca có vé đang mở, thùng có sẵn vài con
 * (nạp vào bản lưu trên máy), rồi gọi đợt kẻ trộm ngay bằng móc test `globalThis.__canThu` thay vì đợi 20–40 giây.
 *
 * Chụp ảnh để xem bằng mắt: THIEF_SHOTS=<thư mục> npx playwright test tests/e2e/thieves.spec.ts --project=chromium
 */
const SHOTS = process.env.THIEF_SHOTS

type Run = { id: string; state: string; spawnAt: number; arriveAt: number; deadline: number; kind: string }
type St = {
  thieves: Run[]
  keepnet: { id: string; weightG: number; speciesId: string }[]
  thiefSize: number
  thiefWave?: { at: number; size: number; n: number }
  thiefActive?: number
  game: { phase: string }
  player: { box: { equipped: string; owned: string[] }; coins: number; xp: number }
}

const FISH: [string, number][] = [
  ['ro_phi_den', 450],
  ['diec', 240],
  ['dieu_hong', 610],
]

async function seed(page: Page, opts: { loc?: string; view?: '3d' | 'office'; xp?: number; coins?: number; scene?: '2d' | '3d' } = {}) {
  await page.addInitScript(
    ({ fish, loc, view, xp, coins, scene }) => {
      localStorage.removeItem('can-thu:e2e-no-thieves') // bật lại kẻ trộm tự tới (playwright.config.ts tắt cho test khác)
      if (localStorage.getItem('can-thu:v1')) return
      const now = Date.now()
      const weather = { kind: 'sunny', tempC: 28, windMs: 1, waterTempC: 27 }
      localStorage.setItem('can-thu:view', view)
      if (scene) localStorage.setItem('can-thu:prefs', JSON.stringify({ scene, quality: 'low' }))
      localStorage.setItem(
        'can-thu:v1',
        JSON.stringify({
          sessions: [{ id: 'thief-shift', locationId: loc, kind: 'paid_shift', ticketCoins: 25, startedAt: now - 20 * 60_000, plannedEndAt: now + 30 * 60_000, weather }],
          catches: fish.map(([speciesId, weightG], i) => ({
            id: `t-${i}`,
            sessionId: 'thief-shift',
            speciesId,
            locationId: loc,
            weightG,
            caughtAt: now - (10 - i) * 60_000,
            localHour: 9,
            weatherKind: 'sunny',
            bait: {},
            rig: {},
            fate: 'kept',
          })),
          player: { version: 1, coins, xp, state: {} },
        }),
      )
    },
    { fish: FISH, loc: opts.loc ?? 'ho_dong_xanh', view: opts.view ?? 'office', xp: opts.xp ?? 0, coins: opts.coins ?? 500, scene: opts.scene },
  )
  await page.goto('/?fast=1&seed=3&store=local')
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
}

const state = (page: Page) => page.evaluate(() => (globalThis as unknown as { __canThu: { getState(): St } }).__canThu.getState())

/** Gọi đợt kẻ trộm ngay bây giờ (`size` con). */
async function waveNow(page: Page, size = 1) {
  await page.evaluate((size) => {
    const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
    const n = (s.getState() as unknown as { thiefWaves: number }).thiefWaves + 10
    s.setState({ thiefWave: { at: Date.now(), size, n }, thiefActive: undefined, thiefSize: size })
  }, size)
  await expect(page.getByTestId('chase-thief')).toBeVisible()
}

/** Cho mọi con đang tới lấy cá ngay (khỏi đợi 7–13 giây). */
async function deadlineNow(page: Page, ms = 300) {
  await page.evaluate((ms) => {
    const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
    const t = Date.now()
    s.setState({ thieves: s.getState().thieves.map((r) => (r.state === 'coming' ? { ...r, spawnAt: Math.min(r.spawnAt, t), arriveAt: Math.min(r.arriveAt, t), deadline: t + ms } : r)) })
  }, ms)
}

/** Như deadlineNow, trả về lúc tới hạn (giờ trang). */
async function deadlineAt(page: Page, ms: number): Promise<number> {
  await deadlineNow(page, ms)
  return page.evaluate((ms) => Date.now() + ms, ms)
}

/** Đợi tới mốc `ms` sau `t0` (giờ trang) rồi chụp. */
async function shotAt(page: Page, t0: number, ms: number, path: string) {
  const wait = await page.evaluate(({ t0, ms }) => t0 + ms - Date.now(), { t0, ms })
  if (wait > 0) await page.waitForTimeout(wait)
  await page.screenshot({ path })
  if (process.env.SHOT_LOG) console.log(path.split('/').pop(), await page.evaluate((t0) => Date.now() - t0, t0))
}

/**
 * Các mốc chụp lúc lấy cá chạy đi (ms sau lúc tới hạn): đang cúi vào thùng, chạy, chạy xa, sắp khuất. Chụp ảnh WebGL
 * mất ~0,5 s nên khung hình thật trễ hơn mốc một chút.
 */
const FLEE_FRAMES = [150, 800, 1500, 2200]

test('kẻ trộm tới, bấm "Đuổi mèo" thì nó chạy đi, cá trong thùng còn nguyên; đợt sau về một con', async ({ page }) => {
  await seed(page)
  await waveNow(page)
  const btn = page.getByTestId('chase-thief')
  await expect(btn).toHaveAttribute('data-kind', 'meo')
  await expect(btn).toContainText('Đuổi mèo')
  await expect(page.locator('.toast').filter({ hasText: 'Mèo hoang đang mò tới thùng cá' })).toBeVisible()
  await btn.click()
  await expect(btn).toBeHidden()
  await expect(page.locator('.toast').filter({ hasText: 'Đuổi hết rồi' })).toBeVisible()
  const s = await state(page)
  expect(s.keepnet).toHaveLength(3)
  expect(s.thiefSize).toBe(1)
  // đợt sau đã hẹn, một con, cách 20–40 phút (thu nhỏ 1/60 ở ?fast=1)
  expect(s.thiefWave?.size).toBe(1)
  expect(s.thiefWave!.at - Date.now()).toBeGreaterThan(15_000)
})

test('không đuổi kịp: mèo tha con nhẹ nhất, đợt sau có 2 con; Q đuổi từng con', async ({ page }) => {
  await seed(page)
  await waveNow(page)
  await deadlineNow(page)
  await expect(page.locator('.toast--error').filter({ hasText: 'Mèo tha mất con diếc 0,2 kg! Lát nữa sẽ có 2 con kéo tới' })).toBeVisible()
  const s = await state(page)
  expect(s.keepnet.map((c) => c.id).sort()).toEqual(['t-0', 't-2']) // diếc 240 g (con nhẹ nhất) bị lấy
  expect(s.thiefSize).toBe(2)
  expect(s.thiefWave?.size).toBe(2)
  // bản lưu trên máy: con bị lấy ghi "stolen", không quay lại thùng khi tải lại trang
  const fate = await page.evaluate(() => (JSON.parse(localStorage.getItem('can-thu:v1')!) as { catches: { id: string; fate: string }[] }).catches.find((c) => c.id === 't-1')?.fate)
  expect(fate).toBe('stolen')
  // đợt 2 con: con thứ hai hiện ra sau vài giây, nút ghi "Đuổi 2 con mèo"
  await page.evaluate(() => {
    const st = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
    st.setState({ thiefWave: { ...st.getState().thiefWave!, at: Date.now() } })
  })
  const btn = page.getByTestId('chase-thief')
  await expect(btn).toHaveAttribute('data-count', '2', { timeout: 10_000 })
  await expect(btn).toContainText('Đuổi 2 con mèo')
  await page.keyboard.press('KeyQ')
  await expect(btn).toHaveAttribute('data-count', '1')
  await page.keyboard.press('KeyQ')
  await expect(btn).toBeHidden()
  // đuổi hết đợt: lần tổng kết ở khung hình kế tiếp đưa đợt sau về một con
  await expect.poll(async () => (await state(page)).thiefSize).toBe(1)
  expect((await state(page)).keepnet).toHaveLength(2)
})

test('thùng có nắp mua ở Cửa hàng, kẻ trộm cần thêm thời gian mở; thùng khoá chặn mèo', async ({ page }) => {
  await seed(page, { xp: 960, coins: 2000 })
  await page.getByTestId('open-shop').click()
  const row = page.getByTestId('box-thung_nap')
  await row.scrollIntoViewIfNeeded()
  await expect(page.getByTestId('box-thung_xop')).toHaveAttribute('data-equipped', 'yes')
  await page.getByTestId('box-buy-thung_nap').click()
  await page.getByTestId('confirm-buy-yes').click()
  await expect(row).toHaveAttribute('data-equipped', 'yes')
  expect((await state(page)).player.coins).toBe(1700)
  await page.keyboard.press('Escape')
  await waveNow(page)
  let r = (await state(page)).thieves[0]!
  // 15 giây mở nắp, thu nhỏ 1/3 ở ?fast=1
  expect(r.deadline - r.arriveAt).toBeGreaterThanOrEqual(4_900)
  await page.getByTestId('chase-thief').click()
  await expect(page.getByTestId('chase-thief')).toBeHidden()
  // thùng khoá: mèo tới hạn thì bỏ đi, không lấy được gì
  await page.getByTestId('open-shop').click()
  await page.getByTestId('box-buy-thung_khoa').click()
  await page.getByTestId('confirm-buy-yes').click()
  await expect(page.getByTestId('box-thung_khoa')).toHaveAttribute('data-equipped', 'yes')
  await page.keyboard.press('Escape')
  await waveNow(page)
  r = (await state(page)).thieves.find((x) => x.state === 'coming')!
  expect(r.deadline - r.arriveAt).toBeGreaterThanOrEqual(9_900)
  await deadlineNow(page)
  await expect(page.locator('.toast').filter({ hasText: 'cạy thùng khoá không được' })).toBeVisible()
  expect((await state(page)).keepnet).toHaveLength(3)
  expect((await state(page)).thiefSize).toBe(1)
})

test('trong trận kéo cá: nút "Đuổi" nằm riêng, không đè nút kéo; Q đuổi được mà trận vẫn tiếp; không đuổi thì mất cá trong thùng', async ({ page }) => {
  await seed(page)
  await castLine(page)
  await strikeOnWindow(page)
  await expect(app(page)).toHaveAttribute('data-phase', /fighting|landable/)
  await waveNow(page)
  const chase = page.getByTestId('chase-thief')
  // không đè nút chính, nút dòng ◀ ▶, thanh sức cá
  const boxes = await page.evaluate(() => {
    const r = (sel: string) => document.querySelector(sel)?.getBoundingClientRect().toJSON() as DOMRect | undefined
    return { chase: r('[data-testid=chase-thief]'), primary: r('[data-testid=primary]'), left: r('[data-testid=steer-left]'), right: r('[data-testid=steer-right]'), fight: r('[data-testid=fight]') }
  })
  for (const k of ['primary', 'left', 'right', 'fight'] as const) {
    const a = boxes.chase!
    const b = boxes[k]
    if (!b) continue
    const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    expect(overlap, `nút Đuổi đè ${k}`).toBe(false)
  }
  // Q giữa trận: đuổi kẻ trộm, không thả cần, không đổi pha
  await page.keyboard.down('Space')
  await page.keyboard.press('KeyQ')
  await expect(chase).toBeHidden()
  expect((await state(page)).game.phase).toMatch(/fighting|landable/)
  await page.keyboard.up('Space')
  // đợt khác, không đuổi: con cá đang kéo không bị gì, thùng mất một con, trận vẫn tiếp
  await waveNow(page)
  await deadlineNow(page)
  await expect(page.locator('.toast--error').filter({ hasText: 'Mèo tha mất' })).toBeVisible()
  const s = await state(page)
  expect(s.keepnet).toHaveLength(2)
  expect(s.game.phase).toMatch(/fighting|landable/)
})

test.describe('360 px', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })

  test('nút "Đuổi" gọn một dòng, không đè thanh hành động; trong trận kéo bằng ngón tay vẫn bấm được', async ({ page }) => {
    await seed(page)
    await waveNow(page, 3)
    await deadlineNow(page, 20_000)
    const btn = page.getByTestId('chase-thief')
    await expect(btn).toHaveAttribute('data-count', '3', { timeout: 10_000 })
    await expectTidy(page, { lines: { '.thief-chase__label': 1, '.action__label': 1 }, apart: ['.action', '.action__main'] })
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/chase-button-360.png` })
    // chạm (ngón tay) đuổi từng con
    await btn.tap()
    await expect(btn).toHaveAttribute('data-count', '2')
    // trận kéo kiểu rê (mặc định trên điện thoại): nút Đuổi nằm trên mặt kéo cá, chạm vào là trúng nút
    await castLine(page).catch(() => undefined)
    if (await page.evaluate(() => /sinking|waiting/.test(document.querySelector('[data-testid=app]')!.getAttribute('data-phase') ?? ''))) {
      await strikeOnWindow(page, 30_000, 'touch')
      const top = await page.evaluate(() => {
        const b = document.querySelector('[data-testid=chase-thief]')!.getBoundingClientRect()
        return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-testid=chase-thief]') !== null
      })
      expect(top).toBe(true)
      await expectTidy(page, { lines: { '.thief-chase__label': 1 }, apart: ['.action'] })
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/chase-in-fight-360.png` })
    }
  })
})

/**
 * Ảnh để xem bằng mắt (chỉ khi đặt THIEF_SHOTS): từng loại kẻ trộm đang tới ở 3D, đợt 3 con, lúc tha cá chạy đi
 * (`-run-<ms>`), lúc bị đuổi chạy đi (`-chased-<ms>`), camera lượn về (`-after`), vịt, mặt cắt 2D.
 */
test.describe('ảnh', () => {
  test.skip(!SHOTS, 'chỉ chụp khi đặt THIEF_SHOTS')
  test.setTimeout(120_000)
  const LOCS: [string, string][] = [
    ['ho_dong_xanh', 'meo'],
    ['ben_song_lang', 'co'],
    ['ho_nui_may', 'gau'],
    // Hồ Vực Rồng (gấu mèo) chưa có ở nhánh này: cho gấu mèo tới thùng ở Hồ Đồng Xanh để xem hình
    ['ho_dong_xanh', 'gau_meo'],
  ]
  for (const [w, h] of [
    [1280, 800],
    [375, 812],
  ] as const) {
    for (const [loc, kind] of LOCS) {
      test(`${kind} ở ${loc}, ${w}×${h}`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h })
        await seed(page, { loc, view: '3d', xp: 960 })
        await expect(app(page)).toHaveAttribute('data-scene', '3d')
        await page.waitForTimeout(2500)
        await waveNow(page, kind === 'meo' && w === 1280 ? 3 : 1)
        // giữa đường tới thùng
        await page.evaluate((kind) => {
          const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
          const t = Date.now()
          s.setState({ thieves: s.getState().thieves.map((r, i) => ({ ...r, kind, spawnAt: t - 6000 - i * 1500, arriveAt: t + 6000 - i * 1500, deadline: t + 60_000 })) })
        }, kind)
        await page.waitForTimeout(2500)
        await page.screenshot({ path: `${SHOTS}/${kind}-${w}x${h}${kind === 'meo' && w === 1280 ? '-wave3' : ''}.png` })
        // tới thùng
        await page.evaluate(() => {
          const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
          const t = Date.now()
          s.setState({ thieves: s.getState().thieves.map((r) => ({ ...r, spawnAt: t - 12000, arriveAt: t - 200, deadline: t + 60_000 })) })
        })
        await page.waitForTimeout(1200)
        await page.screenshot({ path: `${SHOTS}/${kind}-${w}x${h}-at-box.png` })
        // không đuổi: cúi vào thùng lấy cá, rồi tha cá chạy (bay) đi. Chụp theo giờ thật kể từ lúc tới hạn (chụp ảnh
        // WebGL mất vài trăm ms nên đợi tới đúng mốc rồi mới chụp)
        const name = `${kind}-${w}x${h}${kind === 'meo' && w === 1280 ? '-wave3' : ''}`
        const t0 = await deadlineAt(page, 100)
        // đợt sau (leo thang, ?fast=1 chỉ vài giây; thùng hết cá thì không có) để lùi xa, cho thấy camera lượn về
        await expect.poll(async () => (await state(page)).thieves.every((r) => r.state !== 'coming')).toBe(true)
        await page.evaluate(() => {
          const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
          const w = s.getState().thiefWave
          if (w) s.setState({ thiefWave: { ...w, at: Date.now() + 600_000 } })
        })
        for (const ms of FLEE_FRAMES) await shotAt(page, t0, ms, `${SHOTS}/${name}-run-${ms}.png`)
        // camera lượn về góc ngồi câu sau khi con cuối chạy khuất
        await shotAt(page, t0, 4600, `${SHOTS}/${name}-after.png`)
        expect((await state(page)).thieves).toHaveLength(0)
        // bị đuổi cũng thấy chạy đi (không có cá). Đợt 3 con lấy hết cá trong thùng: bỏ qua phần này
        if ((await state(page)).keepnet.length === 0) return
        await waveNow(page, 1)
        await page.evaluate((kind) => {
          const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
          const t = Date.now()
          s.setState({ thieves: s.getState().thieves.map((r) => ({ ...r, kind, spawnAt: t - 12000, arriveAt: t - 1500, deadline: t + 60_000 })) })
        }, kind)
        await page.waitForTimeout(1500)
        const c0 = await page.evaluate(() => Date.now())
        await page.getByTestId('chase-thief').click()
        for (const ms of [500, 1400]) await shotAt(page, c0, ms, `${SHOTS}/${name}-chased-${ms}.png`)
      })
    }
  }

  test('vịt trên hồ, 1280×800', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await seed(page, { loc: 'ho_dong_xanh', view: '3d' })
    await page.waitForTimeout(4000)
    await page.screenshot({ path: `${SHOTS}/ducks-1280x800.png` })
  })

  test('mặt cắt 2D: vịt, mèo tới thùng', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await seed(page, { loc: 'ho_dong_xanh', view: '3d', scene: '2d' })
    await expect(app(page)).toHaveAttribute('data-scene', '2d')
    await waveNow(page, 2)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
      const t = Date.now()
      s.setState({ thieves: s.getState().thieves.map((r, i) => ({ ...r, spawnAt: t - 6000 - i * 3000, arriveAt: t + 4000 - i * 3000, deadline: t + 60_000 })) })
    })
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${SHOTS}/cross-section-2d.png` })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${SHOTS}/cross-section-2d-375.png` })
    // tha cá chạy đi: con cá đúng màu loài bị lấy (diếc)
    await page.evaluate(() => {
      const s = (globalThis as unknown as { __canThu: { getState(): St; setState(p: Partial<St>): void } }).__canThu
      const t = Date.now()
      s.setState({ thieves: s.getState().thieves.map((r) => ({ ...r, spawnAt: t - 12000, arriveAt: t - 2000, deadline: t + 60_000 })) })
    })
    const t0 = await deadlineAt(page, 100)
    await expect(page.locator('[data-testid=thief-2d][data-phase=fleeing]').first()).toBeVisible()
    await expect(page.getByTestId('thief-fish-2d').first()).toHaveAttribute('data-back', '#7f8a78')
    for (const ms of FLEE_FRAMES) await shotAt(page, t0, ms, `${SHOTS}/cross-section-2d-375-run-${ms}.png`)
  })
})
