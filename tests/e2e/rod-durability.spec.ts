import { expect, type Page, test } from '@playwright/test'
import { app, castLine, enterShift, fightUntilLandable, strikeOnWindow } from './helpers'

/** Nạp sẵn tiến độ: cần tre 3m6 (đang lắp) với độ bền cho trước (điểm, tối đa 150), kèm cành tre. */
async function seedRod(page: Page, durability: number, coins = 500) {
  await page.addInitScript(
    ([d, c]) => {
      if (localStorage.getItem('can-thu:v1')) return
      const state = {
        owned: { rods: ['can_tre_36', 'canh_tre'], lines: ['day_10'], floats: ['phao_nano'], hooks: ['luoi_3'] },
        equipped: { rod: 'can_tre_36', line: 'day_10', float: 'phao_nano', rig: 'can4_cau2', hook: 'luoi_3' },
        durability: { can_tre_36: d },
        schema: 4,
      }
      localStorage.setItem('can-thu:v1', JSON.stringify({ sessions: [], catches: [], player: { version: 1, coins: c, xp: 0, state } }))
    },
    [durability, coins] as const,
  )
}

const player = (page: Page) =>
  page.evaluate(() => {
    type Pl = { coins: number; owned: { rods: string[] }; equipped: { rod: string }; durability: Record<string, number> }
    const store = (globalThis as unknown as { __canThu: { getState(): { player: Pl } } }).__canThu
    const p = store.getState().player
    return { coins: p.coins, rods: p.owned.rods, rod: p.equipped.rod, durability: p.durability }
  })

test('cần mòn: Chuẩn bị và Cửa hàng hiện độ bền; sửa ở Cửa hàng trừ xu, bền như mới', async ({ page }) => {
  // 30/150 = 20 %: sửa 120 điểm = 200 xu × 40 % × 120/150 = 64 xu
  await seedRod(page, 30)
  await enterShift(page)
  const coins0 = (await player(page)).coins

  await page.getByTestId('open-tray').click()
  await page.getByRole('tab', { name: 'Đồ nghề' }).click()
  await expect(page.getByTestId('dur-can_tre_36')).toHaveAttribute('data-pct', '20')
  await expect(page.getByTestId('dur-can_tre_36')).toHaveClass(/ico-dur--low/)
  await expect(page.getByTestId('dur-canh_tre')).toHaveAttribute('data-pct', '100')
  await expect(page.getByTestId('repair-can_tre_36')).toHaveText('Sửa · 64 xu')
  await expect(page.getByTestId('repair-canh_tre')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByTestId('open-shop').click()
  await expect(page.getByTestId('dur-can_tre_36')).toHaveAttribute('data-pct', '20')
  await page.getByTestId('repair-can_tre_36').click()
  await expect(page.getByText('Đã sửa Cần tre 3m6, bền như mới.')).toBeVisible()
  await expect(page.getByTestId('dur-can_tre_36')).toHaveAttribute('data-pct', '100')
  await expect(page.getByTestId('repair-can_tre_36')).toHaveCount(0)
  const after = await player(page)
  expect(after.coins).toBe(coins0 - 64)
  expect(after.durability).toEqual({})
})

test('cần mòn hết sau một trận: gãy, rơi về cành tre, cần tre phải mua lại', async ({ page }) => {
  test.setTimeout(90_000)
  await seedRod(page, 0.3)
  await enterShift(page)
  await castLine(page)
  await strikeOnWindow(page)
  await fightUntilLandable(page)
  await page.keyboard.press('KeyE')
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  // cá vẫn vào rọng; cần gãy sau trận
  await expect(page.getByText(/vào rọng/)).toBeVisible()
  await expect(page.getByText('Cần tre 3m6 đã mòn hết độ bền và gãy. Hết cần: tạm dùng cành tre buộc dây thẻo, mua cần mới ở Cửa hàng.')).toBeVisible()
  const p = await player(page)
  expect(p.rods).toEqual(['canh_tre'])
  expect(p.rod).toBe('canh_tre')

  await page.getByTestId('open-shop').click()
  await expect(page.getByRole('button', { name: '200 xu' })).toBeEnabled()
  await page.getByRole('button', { name: '200 xu' }).click()
  await page.getByTestId('confirm-buy-yes').click()
  await expect(page.getByText('Đã mua cần tre 3m6.')).toBeVisible()
  await expect(page.getByTestId('dur-can_tre_36')).toHaveAttribute('data-pct', '100')
  const bought = await player(page)
  expect(bought.rod).toBe('can_tre_36')
  expect(bought.rods).toEqual(['canh_tre', 'can_tre_36'])
})
