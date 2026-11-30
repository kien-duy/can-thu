import { expect, test } from '@playwright/test'

/** PWA ở bản production (e2e chạy `npm start`): manifest, icon, service worker, mở được khi mất mạng, báo bản mới. */

test('manifest hợp lệ, icon tải được, trang có thẻ cài lên màn hình chính', async ({ page, request }) => {
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  expect(res.headers()['content-type']).toContain('application/manifest+json')
  const m = await res.json()
  expect(m).toMatchObject({ name: expect.stringContaining('Cần Thủ'), short_name: 'Cần Thủ', display: 'standalone', start_url: '/', scope: '/' })
  expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
  expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i)
  const purposes = new Set<string>()
  for (const icon of m.icons as { src: string; sizes: string; type: string; purpose: string }[]) {
    const r = await request.get(icon.src)
    expect(r.ok(), icon.src).toBe(true)
    expect(r.headers()['content-type']).toContain(icon.type)
    purposes.add(`${icon.sizes} ${icon.purpose}`)
  }
  expect([...purposes]).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']))

  await page.goto('/?store=local')
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest')
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content', /viewport-fit=cover/)
  await expect(page.locator('meta[name=viewport]')).not.toHaveAttribute('content', /user-scalable=no/)
})

test('service worker đăng ký ở bản production, lưu sẵn vỏ trang, không lưu /api, mở được khi mất mạng', async ({ page, context }) => {
  test.setTimeout(60_000)
  await page.goto('/?fast=1&seed=3')
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    const name = (await caches.keys()).find((k) => k.startsWith('can-thu-'))
    const urls = name ? (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname) : []
    return { script: reg.active?.scriptURL ?? '', name, urls }
  })
  expect(sw.script).toMatch(/\/sw\.js$/)
  expect(sw.name).toMatch(/^can-thu-[0-9a-f]{12}$/)
  expect(sw.urls).toContain('/index.html')
  expect(sw.urls).toContain('/manifest.webmanifest')
  expect(sw.urls.some((u) => /^\/assets\/main-.+\.js$/.test(u))).toBe(true)
  expect(sw.urls.some((u) => /^\/assets\/Scene3D-.+\.js$/.test(u))).toBe(true) // cảnh 3D tải lười cũng có sẵn
  // model 3D của cảnh cũng lưu sẵn: mất mạng vẫn có cây cỏ, trâu, nai
  expect(sw.urls).toEqual(expect.arrayContaining(['/models/kenney/tree_oak.glb', '/models/kenney/lily_large.glb', '/models/quaternius/Bull.glb', '/models/quaternius/Deer.glb', '/models/quaternius-characters/Casual_Male.glb', '/models/quaternius-characters/Casual_Bald.glb']))
  expect(sw.urls.some((u) => u.endsWith('License.txt'))).toBe(false)
  expect(sw.urls.some((u) => u.startsWith('/api'))).toBe(false)
  expect(sw.urls.some((u) => u.includes('spike'))).toBe(false)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('app')).toBeVisible()
  await expect(page.getByTestId('ticket-1')).toBeVisible()
  await context.setOffline(false)
})

test('có bản mới đang chờ: hiện "Có bản mới", bấm thì kích hoạt và tải lại', async ({ page }) => {
  await page.goto('/?fast=1&seed=3&store=local')
  // đợi game nạp xong và service worker cài xong, điều khiển trang: lần cài đầu của bản thật không được chen vào
  // giữa lúc test giả lập "có bản mới" (máy CI chậm: trước đây bản thật cài xong sau bước giả lập và thay mất hàm giả)
  await expect(page.getByTestId('app')).toHaveAttribute('data-shift', 'none')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }))
  })
  await expect(page.getByTestId('update-toast')).toHaveCount(0)
  // giả lập lúc register.ts báo có bản mới (khó dựng hai bản build trong một lần chạy e2e)
  await page.evaluate(() => {
    type Hook = { setState(s: object): void }
    ;(globalThis as unknown as { __canThu: Hook }).__canThu.setState({ updateReady: () => ((globalThis as unknown as { __applied: boolean }).__applied = true) })
  })
  const toast = page.getByTestId('update-toast')
  await expect(toast).toContainText('Có bản mới')
  await toast.getByRole('button', { name: 'Tải lại' }).click()
  expect(await page.evaluate(() => (globalThis as unknown as { __applied?: boolean }).__applied)).toBe(true)
})
