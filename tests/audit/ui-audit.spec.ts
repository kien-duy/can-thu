// Chụp mọi màn để kiểm bố cục bằng mắt (không chạy trong CI). Ảnh vào replica/screens/ui-audit/ (gitignore).
// Cần server riêng đang chạy (mặc định cổng 4391, đổi bằng E2E_PORT) và bản lưu mở khoá hết:
//   npm run build && PORT=4391 PGLITE_DIR=memory npm start
//   npx tsx tests/audit/seed.ts tests/audit/seed.json
//   npx playwright test -c tests/audit/playwright.config.ts
//   python3 tests/audit/montage.py replica/screens/ui-audit replica/screens/ui-audit/_montage   (ghép ảnh để xem nhanh)
// AUDIT_THEMES=dark,light thêm giao diện sáng.
// AUDIT_OUT=<thư mục> đổi chỗ lưu; AUDIT_ONLY=<tên màn,...> chỉ chụp các màn đó; AUDIT_SIZES=360x740,... ; AUDIT_LANGS=vi,en
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'
import { app, castLine, fightUntilLandable, strikeOnWindow } from '../e2e/helpers'

const OUT = process.env.AUDIT_OUT ?? join(import.meta.dirname, '../../replica/screens/ui-audit')
const ONLY = process.env.AUDIT_ONLY?.split(',')
const SEED = readFileSync(join(import.meta.dirname, 'seed.json'), 'utf8')
const SIZES = (process.env.AUDIT_SIZES ?? '360x740,390x844,768x1024,1280x800').split(',').map((s) => {
  const [w, h] = s.split('x').map(Number)
  return { width: w!, height: h! }
})
const LANGS = (process.env.AUDIT_LANGS ?? 'vi,en').split(',') as ('vi' | 'en')[]
const THEMES = (process.env.AUDIT_THEMES ?? 'dark').split(',') as ('dark' | 'light')[]

// kịch bản chụp ảnh gọi đủ thứ trên store (chạy trong trang), không đáng khai kiểu từng hàm
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type St = { getState(): Record<string, any>; setState(p: object): void }
const store = <T>(page: Page, f: (s: St) => T) => page.evaluate(`(${f.toString()})(globalThis.__canThu)`) as Promise<T>

function shooter(page: Page, tag: string) {
  const fails: string[] = []
  const want = (name: string) => !ONLY || ONLY.some((o) => name.startsWith(o))
  /** Ảnh màn hình; bảng cuộn được thì chụp thêm từng trang cuộn (-2, -3, ...). */
  async function shot(name: string, scroll = true) {
    if (!want(name)) return
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(OUT, name, `${tag}.png`), timeout: 30_000 })
    if (!scroll) return
    for (let i = 2; i <= 8; i++) {
      const moved = await page.evaluate(() => {
        const all = Array.from(document.querySelectorAll<HTMLElement>('.sheet, .sheet *, .dialog, .dialog *, .overlay, .lake-map, .lake-map *'))
        const el = all
          .filter((e) => {
            const cs = getComputedStyle(e)
            return /auto|scroll/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 100
          })
          .sort((a, b) => b.clientHeight - a.clientHeight)[0]
        if (!el) return false
        const before = el.scrollTop
        el.scrollTop += el.clientHeight * 0.85
        return el.scrollTop > before + 2
      })
      if (!moved) break
      await page.waitForTimeout(150)
      await page.screenshot({ path: join(OUT, name, `${tag}-${i}.png`) })
    }
  }
  async function step(name: string, f: () => Promise<void>) {
    try {
      await f()
    } catch (e) {
      fails.push(`${name}: ${String(e).split('\n').slice(0, 3).join(' | ')}`)
      await page.keyboard.press('Escape').catch(() => {})
      await page.evaluate(`globalThis.__canThu.getState().openPanel(null)`).catch(() => {})
      await page.mouse.move(5, 400)
    }
  }
  return { shot, step, fails }
}

async function setup(page: Page, lang: 'vi' | 'en', prefs: object, tutorial = '{"status":"off","step":"ticket","did":{}}') {
  await page.addInitScript(
    ([seed, prefs, tut]) => {
      if (sessionStorage.getItem('audit-set')) return
      sessionStorage.setItem('audit-set', '1')
      localStorage.setItem('can-thu:v1', seed)
      localStorage.setItem('can-thu:prefs', prefs)
      localStorage.setItem('can-thu:tutorial', tut)
      localStorage.setItem('can-thu:view', '3d')
    },
    [SEED, JSON.stringify({ lang, ...prefs }), tutorial] as const,
  )
}

const closeSheet = (page: Page) => page.getByTestId('sheet-close').first().click()
const openMore = async (page: Page, id: string) => {
  await page.locator('.more summary').click()
  await page.getByTestId(id).click()
}

for (const theme of THEMES)
  for (const lang of LANGS)
    for (const size of SIZES) {
      const tag = `${size.width}x${size.height}-${lang}${theme === 'light' ? '-light' : ''}`
      test.describe(tag, () => {
        test.use({ viewport: size, locale: lang === 'vi' ? 'vi-VN' : 'en-US', colorScheme: theme })

        test(`panels ${tag}`, async ({ page }) => {
          test.setTimeout(600_000)
          await setup(page, lang, { scene: '2d', fightStyle: 'keys' })
          const { shot, step, fails } = shooter(page, tag)
          await page.goto('/?fast=1&seed=3&store=local')
          await expect(page.getByTestId('ticket-1')).toBeVisible()
          await shot('picker')
          await step('picker-river', async () => {
            await page.getByTestId('loc-ben_song_lang').click()
            await shot('picker-free')
            await page.getByTestId('loc-ho_dong_xanh').click()
          })
          await step('help', async () => {
            await page.getByTestId('picker-help').click()
            await shot('help')
            await closeSheet(page)
          })
          await page.getByTestId('ticket-4').click()
          await expect(app(page)).toHaveAttribute('data-shift', 'on')
          await page.waitForTimeout(500)
          await shot('hud-2d', false)
          await step('hud-details', async () => {
            await page.getByTestId('status-toggle').click()
            await shot('hud-details', false)
            await page.getByTestId('status-toggle').click()
            await page.mouse.move(5, 400)
          })
          await step('more-menu', async () => {
            await page.locator('.more summary').click()
            await shot('more-menu', false)
            await page.locator('.more summary').click()
          })
          await step('tray', async () => {
            await page.getByTestId('open-tray').click()
            await page.getByTestId('tab-rig').click()
            await shot('tray-rig')
            await page.getByTestId('tab-bait').click()
            await shot('tray-bait')
            await page.getByTestId('tab-gear').click()
            await shot('tray-gear')
            await closeSheet(page)
          })
          await step('tray-custom', async () => {
            await store(page, (s) => s.getState().openTrayWithRecipe({ scoops: { bot_nen: 3, bot_tom: 2, cam_rang: 2, tinh_chua: 1 } }))
            await page.getByTestId('mix-custom').scrollIntoViewIfNeeded()
            await shot('tray-bait-custom', false)
            await page.locator('.axes').last().scrollIntoViewIfNeeded()
            await shot('tray-bait-custom-axes', false)
            await closeSheet(page)
          })
          await step('repair', async () => {
            await store(page, (s) => {
              const p = s.getState().player
              s.setState({ player: { ...p, durability: { ...p.durability, [p.equipped.rod]: 1 } } })
            })
            await page.getByTestId('open-tray').click()
            await page.getByTestId('tab-gear').click()
            await shot('tray-gear-repair')
            await closeSheet(page)
          })
          await step('handbook', async () => {
            await page.getByTestId('open-handbook').click()
            await shot('handbook-species')
            for (const tb of ['journal', 'rhythm', 'creatures']) {
              await page.getByTestId(`tab-${tb}`).click()
              await shot(`handbook-${tb}`)
            }
            await closeSheet(page)
          })
          await step('quests', async () => {
            await page.getByTestId('open-quests').click()
            await shot('quests')
            await closeSheet(page)
          })
          await step('shop', async () => {
            await page.getByTestId('open-shop').click()
            for (const tb of ['gear', 'bait', 'looks']) {
              await page.getByTestId(`tab-${tb}`).click()
              await shot(`shop-${tb}`)
            }
            await closeSheet(page)
          })
          await step('achievements', async () => {
            await openMore(page, 'open-achievements')
            await shot('achievements')
            await closeSheet(page)
          })
          await step('leaderboard', async () => {
            await openMore(page, 'open-leaderboard')
            await page.waitForTimeout(800)
            await shot('leaderboard')
            await closeSheet(page)
          })
          await step('settings', async () => {
            await openMore(page, 'open-settings')
            await shot('settings')
            const infos = page.locator('.sheet .info__btn')
            const n = await infos.count()
            for (let i = 0; i < n; i++) {
              await infos.nth(i).scrollIntoViewIfNeeded()
              await infos.nth(i).click()
            }
            await page.evaluate(() => document.querySelectorAll('.sheet *').forEach((e) => ((e as HTMLElement).scrollTop = 0)))
            await shot('settings-tips')
            await closeSheet(page)
          })
          await step('account', async () => {
            await openMore(page, 'open-account')
            await page.waitForTimeout(500)
            await shot('account')
            await closeSheet(page)
          })
          await step('help-menu', async () => {
            await openMore(page, 'open-help')
            await shot('help-ingame')
            await closeSheet(page)
          })
          await step('map', async () => {
            await openMore(page, 'open-map')
            await shot('map')
            const stall = page.getByTestId('stall')
            if (await stall.count()) {
              await stall.first().click()
              await shot('map-stall')
            }
            await page.keyboard.press('Escape')
            await page.waitForTimeout(200)
            if (await page.getByTestId('lake-map').count()) await page.keyboard.press('Escape')
          })
          await step('map-seat', async () => {
            await openMore(page, 'open-map')
            const row = page.locator('[data-testid^=seat-row-]').nth(1)
            await row.click()
            await shot('map-seat')
            await page.keyboard.press('Escape')
            await page.waitForTimeout(200)
            if (await page.getByTestId('lake-map').count()) await page.keyboard.press('Escape')
          })
          await step('toasts', async () => {
            await store(page, (s) => {
              const g = s.getState()
              g.toast(g.prefs.lang === 'vi' ? 'Đã mở thành tích mới: Cần thủ chăm chỉ (bậc 2). Xem trong Thành tích.' : 'New achievement: Hard-working angler (tier 2). See Achievements.', 'ach')
              g.toast(g.prefs.lang === 'vi' ? 'Không đủ xu để mua cần carbon 4m5.' : 'Not enough coins for the carbon rod.', 'error')
            })
            await shot('toasts', false)
          })
          await step('office', async () => {
            await store(page, (s) => s.getState().setView('office'))
            await page.waitForTimeout(600)
            await shot('office', false)
            await store(page, (s) => s.getState().setView('3d'))
          })
          await step('cast', async () => {
            await page.waitForTimeout(4000)
            await castLine(page)
            await page.waitForTimeout(800)
            await shot('cast-waiting', false)
            await strikeOnWindow(page)
            await page.waitForTimeout(500)
            await shot('fight-keys', false)
            await fightUntilLandable(page)
            await shot('landable', false)
            await page.keyboard.press('KeyE')
            await expect(page.getByTestId('catch-card')).toBeVisible()
            await shot('catch-card')
            await page.waitForTimeout(6000)
            await shot('result', false)
          })
          await step('fight-drag', async () => {
            await store(page, (s) => s.getState().setPrefs({ fightStyle: 'drag' }))
            if ((await app(page).getAttribute('data-phase')) === 'result') await page.getByTestId('primary').click()
            await castLine(page)
            await strikeOnWindow(page)
            await page.waitForTimeout(500)
            await shot('fight-drag', false)
            await store(page, (s) => {
              const { game } = s.getState()
              s.setState({ game: { ...game, fight: { ...game.fight, strength: 0.1, rodStrength: 0.1, lineStrength: 1 } } })
            })
            await page.keyboard.down('Space')
            await expect(app(page)).toHaveAttribute('data-phase', 'result', { timeout: 10_000 })
            await page.keyboard.up('Space')
            await shot('rod-snapped', false)
          })
          await step('shift-end', async () => {
            await store(page, (s) => s.getState().endShiftEarly())
            await page.waitForTimeout(600)
            await shot('shift-end')
          })
          expect(fails, fails.join('\n')).toEqual([])
        })

        test(`tutorial ${tag}`, async ({ page }) => {
          test.setTimeout(180_000)
          await setup(page, lang, { scene: '2d' }, '{"status":"on","step":"ticket","did":{}}')
          const { shot } = shooter(page, tag)
          await page.goto('/?fast=1&seed=3&store=local')
          await expect(page.getByTestId('coach')).toBeVisible()
          await shot('tutorial-1-ticket', false)
          await page.getByTestId('ticket-1').click()
          await expect(page.getByTestId('coach')).toHaveAttribute('data-step', 'openPrep')
          await shot('tutorial-2-openprep', false)
          await page.getByTestId('open-tray').click()
          await page.waitForTimeout(500)
          await shot('tutorial-3-sound', false)
          const expand = page.getByTestId('coach-expand')
          if (await expand.count()) {
            await expand.click()
            await shot('tutorial-3b-expanded', false)
          }
        })

        test(`scene3d ${tag}`, async ({ page }) => {
          test.skip(!!ONLY && !ONLY.some((o) => /^(loader|hud-3d|seat-walk)/.test(o)))
          test.setTimeout(240_000)
          await setup(page, lang, { scene: '3d', quality: 'medium' })
          const { shot } = shooter(page, tag)
          await page.goto('/?fast=1&seed=3&store=local')
          await page.getByTestId('ticket-4').click()
          await shot('loader', false)
          await expect(page.locator('[data-testid=scene-loader]:not([data-state=done])')).toHaveCount(0, { timeout: 90_000 })
          await page.waitForTimeout(800)
          await shot('hud-3d', false)
          await store(page, (s) => {
            for (const id of ['cong_nuoc', 'goc_si', 'goc_sau', 'bai_lau']) if (s.getState().changeSeat(id)) return
          })
          await expect(app(page)).toHaveAttribute('data-seat-walk', 'walking', { timeout: 45_000 })
          await page.waitForTimeout(600)
          await shot('seat-walk', false)
        })
      })
    }
