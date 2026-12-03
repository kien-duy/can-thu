import { expect, test } from '@playwright/test'
import { app, castLine, enterShift } from './helpers'

test('thanh lực: hiện sẵn lúc chờ quăng, đầy dần khi giữ; thả vội lần đầu thì hiện hình hướng dẫn giữ nút', async ({ page }) => {
  await enterShift(page)
  const primary = page.getByTestId('primary')
  const gauge = page.getByTestId('power-gauge')
  await expect(gauge).toBeVisible()
  await expect(page.getByTestId('cast-coach')).toHaveCount(0)

  // giữ: lực tăng dần, có đoạn đỏ "thả là hỏng" ở đầu thanh
  await primary.hover()
  await page.mouse.down()
  await expect(app(page)).toHaveAttribute('data-phase', 'charging')
  await expect.poll(async () => Number(await primary.getAttribute('data-power'))).toBeGreaterThan(0.3)
  await expect(gauge).toHaveClass(/is-ok/)
  await expect(gauge.locator('.action__gauge-bad')).toBeVisible()
  await page.mouse.up()
  await expect(app(page)).toHaveAttribute('data-phase', /sinking|waiting/)
  // quăng được trước khi thả vội: chưa cần hướng dẫn, nhưng cũng chưa đánh dấu là đã hướng dẫn
  await page.getByTestId('primary').click() // nhấc cần (Giật lúc phao chưa ăn = nhấc cần)
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await primary.click() // câu tiếp
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')

  // bấm nhanh như nút thường: hỏng, hiện hình bàn tay giữ nút
  await primary.click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await expect(page.getByTestId('hint')).toContainText('Thả vội quá')
  const coach = page.getByTestId('cast-coach')
  await expect(coach).toBeVisible()
  await expect(coach).toContainText('giữ nút')
  await expect(coach.locator('svg')).toBeVisible()

  // quăng được một lần là thôi hướng dẫn, kể cả khi sau đó lại thả vội
  await primary.click() // câu tiếp
  await castLine(page)
  await expect(coach).toHaveCount(0)
  await primary.click()
  await expect(app(page)).toHaveAttribute('data-phase', 'result')
  await primary.click()
  await primary.click()
  await expect(page.getByTestId('hint')).toContainText('Thả vội quá')
  await expect(coach).toHaveCount(0)
})

test('nhắc dò đáy: chỉ vào nút Chuẩn bị, thôi nhắc sau khi mở Chuẩn bị; bấm × cũng tắt được', async ({ page }) => {
  await enterShift(page)
  const hint = page.getByTestId('hint')
  const prep = page.getByTestId('open-tray')
  await expect(hint).toContainText('Chưa dò đáy')
  await expect(prep).toHaveAttribute('data-attention', 'on')
  // lời gợi ý lúc chờ đã có trong vùng đọc ẩn: bản trên màn hình ẩn khỏi trình đọc màn hình (không đọc hai lần)
  await expect(hint).toHaveAttribute('aria-hidden', 'true')
  await expect(page.getByTestId('announce')).toContainText('Chưa dò đáy')

  await prep.click()
  await page.keyboard.press('Escape')
  // thôi nhắc thì không còn chữ nào trên nút chính (mồi sẵn: im lặng, 2026-12-03)
  await expect(hint).toHaveCount(0)
  await expect(prep).not.toHaveAttribute('data-attention', 'on')
  await expect(page.getByTestId('announce')).not.toContainText('Chưa dò đáy')

  // máy khác (bản lưu trống): tắt bằng nút ×, tải lại trang vẫn tắt
  await page.evaluate(() => localStorage.removeItem('can-thu:tips'))
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  await expect(hint).toContainText('Chưa dò đáy')
  await page.getByTestId('sound-tip-off').click()
  // thôi nhắc thì không còn chữ nào trên nút chính (mồi sẵn: im lặng, 2026-12-03)
  await expect(hint).toHaveCount(0)
  await expect(prep).not.toHaveAttribute('data-attention', 'on')
  await page.reload()
  await expect(app(page)).toHaveAttribute('data-shift', 'on')
  // thôi nhắc thì không còn chữ nào trên nút chính (mồi sẵn: im lặng, 2026-12-03)
  await expect(hint).toHaveCount(0)
})

test('dòng dưới nút chính: chip mồi, chip ổ, phím tắt dạng phím; dùng phím vài lần thì phím tắt tự ẩn', async ({ page }) => {
  await enterShift(page)
  await expect(page.getByTestId('bait-chip')).toHaveAttribute('title', /còn \d+ lần móc/)
  await expect(page.getByTestId('chum-level')).toContainText('Ổ: chưa có') // chữ ẩn cho trình đọc màn hình
  await expect(page.getByTestId('chum-level')).toHaveAttribute('title', 'Ổ: chưa có')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('data-chum', 'none')
  const keys = page.getByTestId('controls-hint')
  // Q: đuổi kẻ trộm cá (hồ có kẻ trộm, tests/e2e/thieves.spec.ts)
  await expect(keys.locator('kbd')).toHaveText(['Space', 'A', 'D', 'E', 'Q'])
  for (let i = 0; i < 12; i++) await page.keyboard.press('KeyA')
  await expect(keys).toHaveCount(0)
})

/** Giả như máy này đã vào `n` ca trước đó (bộ đếm trong can-thu:tips), chỉ ghi một lần trước khi trang mở. */
async function seenShifts(page: import('@playwright/test').Page, n: number) {
  await page.addInitScript((shifts) => {
    if (sessionStorage.getItem('e2e-tips-set')) return
    localStorage.setItem('can-thu:tips', JSON.stringify({ shifts }))
    sessionStorage.setItem('e2e-tips-set', '1')
  }, n)
}

test('menu trên: chỉ icon (tên ở tooltip và cho trình đọc màn hình); Chuẩn bị có chữ trong 3 ca đầu', async ({ page }) => {
  await enterShift(page)
  for (const [id, name] of [
    ['open-handbook', 'Sổ tay'],
    ['open-quests', 'Nhiệm vụ'],
    ['open-shop', 'Cửa hàng'],
  ] as const) {
    await expect(page.getByTestId(id)).toHaveAttribute('title', name)
    await expect(page.getByRole('button', { name })).toBeVisible()
  }
  await expect(page.getByTestId('more')).toHaveAttribute('title', 'Thêm')
  const prep = page.getByTestId('open-tray')
  await expect(prep).toHaveAttribute('data-label', 'on')
  await expect(prep.locator('.ico-btn__label')).toBeVisible()
  // ca đầu: còn dòng phím tắt
  await expect(page.getByTestId('controls-hint')).toBeVisible()
})

test('từ ca thứ 4: nút Chuẩn bị chỉ còn icon, chấm sáng nhắc dò đáy vẫn còn', async ({ page }) => {
  await seenShifts(page, 3)
  await enterShift(page)
  const prep = page.getByTestId('open-tray')
  await expect(prep).toHaveAttribute('data-label', 'off')
  await expect(prep).toHaveAttribute('title', 'Chuẩn bị')
  await expect(page.getByRole('button', { name: 'Chuẩn bị' })).toBeVisible()
  await expect(prep).toHaveAttribute('data-attention', 'on')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('can-thu:tips') ?? '{}').shifts)).toBe(4)
})

test('từ ca thứ hai: dòng phím tắt ẩn hẳn dù chưa bấm phím lần nào', async ({ page }) => {
  await seenShifts(page, 1)
  await enterShift(page)
  await expect(app(page)).toHaveAttribute('data-phase', 'ready')
  await expect(page.getByTestId('controls-hint')).toHaveCount(0)
  await expect(page.getByTestId('open-tray')).toHaveAttribute('data-label', 'on')
})

test('thẻ trạng thái: một hàng icon + số, bấm thì mở chi tiết (thời tiết đủ chữ, nhiệt độ nước, rọng có kg, nơi lưu)', async ({ page }) => {
  await enterShift(page)
  const status = page.getByRole('region', { name: 'Trạng thái' })
  await expect(page.getByTestId('hud-keepnet')).toHaveText('0')
  await expect(page.getByTestId('hud-sky')).toBeVisible()
  // bình thường không hiện dòng nơi lưu
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
  const details = page.getByTestId('status-details')
  await expect(details).toBeHidden()
  await page.getByTestId('status-toggle').click()
  await expect(details).toBeVisible()
  await expect(details).toContainText(/nước \d/)
  await expect(details).toContainText('Rọng: 0 con · 0,00 kg')
  await expect(details).toContainText('Đang lưu trên máy này')
  await expect(page.getByTestId('status-toggle')).toHaveAttribute('aria-expanded', 'true')
  await page.getByTestId('status-toggle').click()
  await page.mouse.move(640, 500)
  await expect(details).toBeHidden()
  // mất mạng: hiện dòng nơi lưu ngay trên thẻ
  await page.context().setOffline(true)
  await expect(status.getByTestId('save-warn')).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByTestId('save-warn')).toHaveCount(0)
})

test('hai kiểu xả mồi: xả đáy tốn 3 lần móc, xả cột tốn 2; chip ổ hiện riêng từng kiểu; nút (i) giải thích', async ({ page }) => {
  await enterShift(page)
  const bottom = page.getByRole('button', { name: 'Xả đáy' })
  const column = page.getByRole('button', { name: 'Xả cột' })
  await expect(page.getByRole('group', { name: 'Xả mồi' })).toBeVisible()
  // chưa dò đáy: mồi đang treo lửng, nút xả cột được đánh dấu là hợp tầng
  await expect(column).toHaveAttribute('data-fit', 'yes')
  await expect(column).toHaveAttribute('title', /Hợp với tầng mồi đang câu/)
  await expect(bottom).not.toHaveAttribute('data-fit', 'yes')
  await expect(page.getByTestId('bait-chip')).toContainText('còn 40 lần móc')

  await bottom.click()
  await expect(page.getByText(/Xả đáy: mồi chìm xuống tan thành ổ/)).toBeVisible()
  await expect(page.getByTestId('bait-chip')).toContainText('còn 37 lần móc')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('data-bottom', '30%')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('data-column', '0%')

  // bàn phím: đưa focus tới nút xả cột rồi Enter
  await column.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Xả cột: mồi chạm đáy là kéo cần lên/)).toBeVisible()
  await expect(page.getByTestId('bait-chip')).toContainText('còn 35 lần móc')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('title', 'Ổ: đáy 30%, cột 50%')
  await expect(page.getByTestId('chum-level')).toHaveAttribute('data-chum', 'on')

  const info = page.getByTestId('chum-info')
  await expect(info).toHaveAttribute('aria-expanded', 'false')
  await info.click()
  await expect(info).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('chum-note')).toContainText('Hợp mồi nằm đáy')
  await expect(page.getByTestId('chum-note')).toContainText('Hợp câu lửng, câu rơi')
  await info.click()
  await expect(page.getByTestId('chum-note')).toHaveCount(0)

  // thanh lực có vạch ổ (chưa quăng: ổ ở giữa tầm quăng); quăng xong thì báo trúng ổ hay lệch ổ
  await expect(page.getByTestId('chum-mark')).toBeVisible()
  // dây đang dưới nước: không xả được
  await castLine(page)
  await expect(page.getByTestId('chum-hit')).toBeVisible()
  await expect(page.getByTestId('chum-hit')).toContainText(/Trúng ổ|Lệch ổ/)
  await expect(bottom).toBeDisabled()
  await expect(column).toBeDisabled()
})
