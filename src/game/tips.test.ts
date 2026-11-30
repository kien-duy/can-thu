import { describe, expect, it } from 'vitest'
import { DEFAULT_TIPS, KBD_HIDE_AFTER, parseTips, showKeys, SOUND_TIP_CATCHES, soundTipDue } from './tips'

describe('hướng dẫn người mới', () => {
  it('bản lưu thiếu hoặc hỏng thì về mặc định', () => {
    expect(parseTips(undefined)).toEqual(DEFAULT_TIPS)
    expect(parseTips({ prepOpened: 'yes', keyUses: -3 })).toEqual(DEFAULT_TIPS)
    expect(parseTips({ prepOpened: true, keyUses: 4.7 })).toEqual({ ...DEFAULT_TIPS, prepOpened: true, keyUses: 4 })
  })
  it('nhắc dò đáy: chỉ khi chưa dò, chưa mở Chuẩn bị, chưa tắt, chưa câu được vài con', () => {
    expect(soundTipDue(DEFAULT_TIPS, false, 0)).toBe(true)
    expect(soundTipDue(DEFAULT_TIPS, true, 0)).toBe(false)
    expect(soundTipDue({ ...DEFAULT_TIPS, prepOpened: true }, false, 0)).toBe(false)
    expect(soundTipDue({ ...DEFAULT_TIPS, soundTipOff: true }, false, 0)).toBe(false)
    expect(soundTipDue(DEFAULT_TIPS, false, SOUND_TIP_CATCHES - 1)).toBe(true)
    expect(soundTipDue(DEFAULT_TIPS, false, SOUND_TIP_CATCHES)).toBe(false)
  })
  it('dòng phím tắt ẩn sau vài lần bấm', () => {
    expect(showKeys(DEFAULT_TIPS)).toBe(true)
    expect(showKeys({ ...DEFAULT_TIPS, keyUses: KBD_HIDE_AFTER })).toBe(false)
  })
})
