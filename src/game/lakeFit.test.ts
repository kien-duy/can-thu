import { afterEach, describe, expect, it } from 'vitest'
import { LOCATIONS, locationOf, rodOf } from '../content'
import { setLang } from '../i18n'
import { lakeFitText, lakeSizeG, rodNote, rodTitle } from './lakeFit'

afterEach(() => setLang('vi'))

describe('màn chọn hồ: cỡ cá và cần nên dùng', () => {
  it('mỗi hồ một dòng ngắn, đúng theo khoảng cân của hồ và rodH', () => {
    expect(lakeFitText(locationOf('ho_dong_xanh'))).toBe('Cá dưới 3 kg · cần dưới 5H')
    expect(lakeFitText(locationOf('ho_dam_sen'))).toBe('Cá 3–15 kg · cần 5–10H')
    expect(lakeFitText(locationOf('ho_vuc_rong'))).toMatch(/^Cá 15–(40|45) kg · cần 12–25H$/)
    expect(lakeFitText(locationOf('ben_song_lang'))).toBe('Cá đủ cỡ, hiếm khi rất to · cần nào cũng được')
    expect(lakeFitText(locationOf('ho_nui_may'))).toBe('Cá dưới 20 kg · cần 6–12H')
    // Sông Amazon ghi sẵn khoảng cân (fishRangeG): piranha nhỏ không kéo dòng chữ về "dưới … kg"
    expect(lakeFitText(locationOf('song_amazon'))).toBe('Cá 1–150 kg · cần 25–50H')
    setLang('en')
    expect(lakeFitText(locationOf('ho_dam_sen'))).toBe('Fish 3–15 kg · rod 5–10H')
    expect(lakeFitText(locationOf('song_amazon'))).toBe('Fish 1–150 kg · rod 25–50H')
  })

  it('khoảng cân chỉ tính loài thường, cỡ thường (không tính con khủng)', () => {
    expect(lakeSizeG(locationOf('ho_dong_xanh')).hi).toBe(3000)
    expect(lakeSizeG(locationOf('ho_vuc_rong')).lo).toBe(15_000)
    for (const l of LOCATIONS) expect(lakeSizeG(l).hi, l.id).toBeGreaterThan(lakeSizeG(l).lo)
  })

  it('tên cần có độ H; cần không hợp hồ thì nhắc (yếu / cứng), hợp thì không', () => {
    expect(rodTitle(rodOf('can_tre_36'))).toBe('Cần tre 3m6 · 3H')
    expect(rodNote(rodOf('can_tre_36'), locationOf('ho_dong_xanh'))).toBeNull()
    expect(rodNote(rodOf('can_tre_36'), locationOf('ho_vuc_rong'))).toMatch(/yếu/)
    expect(rodNote(rodOf('can_san_khung'), locationOf('ho_dong_xanh'))).toMatch(/cứng/)
    expect(rodNote(rodOf('can_san_khung'), locationOf('ben_song_lang'))).toBeNull()
  })
})
