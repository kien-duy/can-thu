import { describe, expect, it } from 'vitest'
import { bump, DEFAULT_TIPS, FIGHT_TEXT_FIGHTS, KBD_HIDE_AFTER, parseTips, PREP_LABEL_SHIFTS, showFightText, showKeys, showPrepLabel, SOUND_TIP_CATCHES, soundTipDue } from './tips'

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
  it('dòng phím tắt chỉ hiện ở ca đầu tiên, hoặc thôi sớm hơn khi đã bấm đủ phím (cái nào tới trước)', () => {
    expect(showKeys({ ...DEFAULT_TIPS, shifts: 1 })).toBe(true)
    expect(showKeys({ ...DEFAULT_TIPS, shifts: 2 })).toBe(false)
    expect(showKeys({ ...DEFAULT_TIPS, shifts: 1, keyUses: KBD_HIDE_AFTER })).toBe(false)
    expect(showKeys({ ...DEFAULT_TIPS, shifts: 2, keyUses: 0 })).toBe(false)
  })
  it('bản lưu cũ chưa có bộ đếm ca, trận: tính là 0; số hỏng cũng về 0', () => {
    const old = parseTips({ castCoached: true, prepOpened: false, soundTipOff: false, keyUses: 3, floatCollapsed: false })
    expect(old.shifts).toBe(0)
    expect(old.fights).toBe(0)
    expect(parseTips({ shifts: -2, fights: 'x' })).toMatchObject({ shifts: 0, fights: 0 })
    expect(parseTips({ shifts: 4.9, fights: 2 })).toMatchObject({ shifts: 4, fights: 2 })
  })
  it('nút Chuẩn bị có chữ trong 3 ca đầu, từ ca thứ 4 chỉ còn icon', () => {
    let tips = DEFAULT_TIPS
    expect(showPrepLabel(tips)).toBe(true) // chưa vào ca nào (màn chọn hồ)
    for (let i = 1; i <= PREP_LABEL_SHIFTS; i++) {
      tips = bump(tips, 'shifts')
      expect(tips.shifts).toBe(i)
      expect(showPrepLabel(tips)).toBe(true)
    }
    tips = bump(tips, 'shifts')
    expect(PREP_LABEL_SHIFTS).toBe(3)
    expect(showPrepLabel(tips)).toBe(false)
  })
  it('lời hướng dẫn trận kéo bằng chữ chỉ ở 2 trận đầu', () => {
    let tips = DEFAULT_TIPS
    tips = bump(tips, 'fights')
    expect(showFightText(tips)).toBe(true)
    tips = bump(tips, 'fights')
    expect(showFightText(tips)).toBe(true)
    expect(FIGHT_TEXT_FIGHTS).toBe(2)
    tips = bump(tips, 'fights')
    expect(showFightText(tips)).toBe(false)
  })
  it('bộ đếm dừng ở một mức trần, không đếm mãi; đếm ca không đụng đếm trận', () => {
    let tips = DEFAULT_TIPS
    for (let i = 0; i < 200; i++) tips = bump(tips, 'shifts')
    expect(tips.shifts).toBe(99)
    expect(bump(tips, 'shifts')).toBe(tips)
    expect(tips.fights).toBe(0)
  })
})
