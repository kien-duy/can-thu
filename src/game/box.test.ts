import { describe, expect, it } from 'vitest'
import { boxIn, buyBox, equipBox, newPlayer, parsePlayer, STATE_SCHEMA_VERSION } from './player'

describe('thùng đựng cá (kẻ trộm cá)', () => {
  it('người mới có thùng xốp; bản lưu 4 trở về trước lên bản 5 với thùng xốp, giữ nguyên mọi thứ khác', () => {
    expect(newPlayer().box).toEqual({ owned: ['thung_xop'], equipped: 'thung_xop' })
    const old = { ...newPlayer(), coins: 777, schema: 4 } as Record<string, unknown>
    delete old.box
    const p = parsePlayer(old)
    expect(STATE_SCHEMA_VERSION).toBe(5)
    expect(p.schema).toBe(5)
    expect(p.coins).toBe(777)
    expect(p.box).toEqual({ owned: ['thung_xop'], equipped: 'thung_xop' })
    // trường hỏng: chỉ riêng thùng về mặc định
    expect(parsePlayer({ ...newPlayer(), coins: 50, box: 'rác' }).box.equipped).toBe('thung_xop')
    expect(parsePlayer({ ...newPlayer(), coins: 50, box: 'rác' }).coins).toBe(50)
  })

  it('bản 5 đọc lại y nguyên thùng đã mua', () => {
    const p = { ...newPlayer(), box: { owned: ['thung_xop', 'thung_nap'], equipped: 'thung_nap' } }
    expect(parsePlayer(JSON.parse(JSON.stringify(p))).box).toEqual(p.box)
  })

  it('mua thùng: đủ cấp, đủ xu; mua xong dùng luôn; đổi lại thùng cũ được', () => {
    const p0 = { ...newPlayer(), coins: 1000 }
    expect(buyBox(p0, 'thung_nap')).toEqual({ ok: false, error: 'Cần đạt cấp 2 mới mua được.' })
    expect(buyBox({ ...p0, coins: 10, xp: 60 }, 'thung_nap').ok).toBe(false)
    const r = buyBox({ ...p0, xp: 60 }, 'thung_nap')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.coins).toBe(700)
    expect(boxIn(r.state).id).toBe('thung_nap')
    expect(buyBox(r.state, 'thung_nap').ok).toBe(false)
    const back = equipBox(r.state, 'thung_xop')
    expect(back.ok && boxIn(back.state).id).toBe('thung_xop')
    expect(equipBox(p0, 'thung_khoa').ok).toBe(false)
    // id lạ đang dùng: về thùng xốp
    expect(boxIn({ ...p0, box: { owned: ['thung_xop'], equipped: 'la' } }).id).toBe('thung_xop')
  })
})
