import { expect, test } from '@playwright/test'
import { app, castLine, enterShift, fightByTouch, strikeOnWindow } from './helpers'

test('kiểu kéo "rê": chọn trong Cài đặt, rê để dòng cần, một ngón tay kéo và vớt được cá', async ({ page }) => {
  test.setTimeout(120_000)
  await enterShift(page)
  await expect(app(page)).toHaveAttribute('data-fight-style', 'keys')
  await expect(page.getByTestId('controls-hint')).toHaveText(/Space.*dòng.*vớt/)

  await page.getByTestId('more').click() // nút Thêm (getByText còn khớp cả lời hàng xóm có chữ "thêm")
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByRole('button', { name: 'Rê tay', exact: true }).click()
  await expect(app(page)).toHaveAttribute('data-fight-style', 'drag')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('controls-hint')).toContainText('rê ngang để dòng')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:prefs') ?? '{}').fightStyle)).toBe('drag')

  await castLine(page)
  await strikeOnWindow(page)
  await expect(app(page)).toHaveAttribute('data-phase', 'fighting')

  // chuột: rê (không cần giữ) sang trái, phải, về giữa là cần đổi góc theo
  const pad = page.getByTestId('fight-pad')
  const box = (await pad.boundingBox())!
  const y = box.y + box.height * 0.4
  // chưa chạm thì không có vạch ngắm đứng giữa màn
  await expect(page.getByTestId('fight-pad-aim')).toHaveCount(0)
  await page.mouse.move(box.x + box.width * 0.1, y)
  await expect(pad).toHaveAttribute('data-rod-side', '-1')
  await expect(page.getByTestId('fight-pad-aim')).toBeVisible()
  await page.mouse.move(box.x + box.width * 0.9, y, { steps: 4 })
  await expect(pad).toHaveAttribute('data-rod-side', '1')
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 2 })
  await expect(pad).toHaveAttribute('data-rod-side', '0')

  const r = await fightByTouch(page)
  expect(r.end).toBe('landable')
  expect(r.steeredRight).toBeGreaterThan(0)

  // cũng ngón tay đó chạm thêm một lần là vớt
  await expect(page.getByTestId('primary')).toHaveText('Vớt')
  await page.mouse.click(box.x + box.width * 0.5, y)
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByText(/vào rọng/)).toBeVisible()
  await expect(pad).toHaveCount(0)
})
