import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, deviceDefaults, deviceNote, isWeakTouchDevice, parsePrefs } from './prefs'
import { actionFor } from './hints'
import { initialState } from '../sim/game'
import type { FightState } from '../sim/fight'

describe('cài đặt kiểu kéo cá', () => {
  it('mặc định vẫn là kiểu phím (giữ để ghì, A/D để dòng)', () => {
    expect(DEFAULT_PREFS.fightStyle).toBe('keys')
    expect(parsePrefs(undefined)).toEqual(DEFAULT_PREFS)
  })

  it('bản lưu cũ chưa có kiểu kéo: giữ nguyên các mục khác, kiểu kéo lấy mặc định', () => {
    const p = parsePrefs({ quality: 'low', floatSize: 'l', sound: false, wide: true, xray: true })
    expect(p).toEqual({ quality: 'low', floatSize: 'l', sound: false, wide: true, xray: true, fightStyle: 'keys', scene: '3d', lang: 'vi', keepAwake: false, pipAuto: true })
  })

  it('giữ kiểu rê đã chọn; giá trị lạ thì về mặc định', () => {
    expect(parsePrefs({ fightStyle: 'drag' }).fightStyle).toBe('drag')
    expect(parsePrefs({ fightStyle: 'swipe', quality: 'ultra', sound: 'yes' })).toEqual(DEFAULT_PREFS)
    expect(parsePrefs('rác')).toEqual(DEFAULT_PREFS)
  })

  it('lời gợi ý dòng cá theo kiểu đang dùng', () => {
    const fight = { fishDir: -1, rodSide: 0, tension: 0.4 } as FightState
    const s = { ...initialState(0), phase: 'fighting' as const, fight }
    expect(actionFor(s, 0).hint).toContain('giữ D hoặc ▶')
    expect(actionFor(s, 0, { hasBait: true, sounded: true, fightStyle: 'drag' }).hint).toContain('rê sang phải')
    const right = { ...s, fight: { ...fight, fishDir: 1 as const } }
    expect(actionFor(right, 0, { hasBait: true, sounded: true, fightStyle: 'drag' }).hint).toContain('rê sang trái')
  })
})

describe('cài đặt cảnh mặt cắt 2D', () => {
  it('mặc định vẫn là cảnh 3D; bản lưu cũ chưa có mục này vẫn đọc được, các mục khác giữ nguyên', () => {
    expect(DEFAULT_PREFS.scene).toBe('3d')
    const p = parsePrefs({ quality: 'low', fightStyle: 'drag', xray: true })
    expect(p.scene).toBe('3d')
    expect(p.fightStyle).toBe('drag')
    expect(p.quality).toBe('low')
  })

  it('giữ lựa chọn 2D; giá trị lạ thì về 3D', () => {
    expect(parsePrefs({ scene: '2d' }).scene).toBe('2d')
    expect(parsePrefs({ scene: 'webgl' }).scene).toBe('3d')
    expect(parsePrefs({ scene: 2 }).scene).toBe('3d')
  })
})

describe('mặc định theo máy (điện thoại, máy tính bảng)', () => {
  const desktop = { coarse: false, cores: 8 }
  const phone = { coarse: true, cores: 8, memoryGb: 8 }
  const weakPhone = { coarse: true, cores: 4, memoryGb: 2 }

  it('máy để bàn: giữ nguyên mặc định chung', () => {
    expect(deviceDefaults(desktop)).toEqual(DEFAULT_PREFS)
    expect(deviceDefaults({ coarse: false, cores: 2, memoryGb: 1 })).toEqual(DEFAULT_PREFS) // máy yếu nhưng có chuột: vẫn 3D
    expect(deviceNote(desktop)).toBeNull()
  })

  it('màn cảm ứng chưa lưu gì: kéo cá kiểu rê, vẫn cảnh 3D nếu máy khoẻ', () => {
    const p = parsePrefs(undefined, deviceDefaults(phone))
    expect(p.fightStyle).toBe('drag')
    expect(p.scene).toBe('3d')
    expect(p.quality).toBe('medium')
    expect(deviceNote(phone)).toContain('rê ngón tay')
    expect(deviceNote(phone)).not.toContain('2D')
  })

  it('máy cảm ứng yếu: mặc định mặt cắt 2D và đồ hoạ thấp, có giải thích trong Cài đặt', () => {
    expect(isWeakTouchDevice(weakPhone)).toBe(true)
    expect(isWeakTouchDevice({ coarse: true })).toBe(false) // không biết cấu hình thì không đoán là yếu
    expect(isWeakTouchDevice({ coarse: true, cores: 8, memoryGb: 3 })).toBe(true)
    const p = parsePrefs(undefined, deviceDefaults(weakPhone))
    expect(p).toEqual({ ...DEFAULT_PREFS, fightStyle: 'drag', scene: '2d', quality: 'low', keepAwake: true })
    expect(deviceNote(weakPhone)).toContain('4 nhân, 2 GB RAM')
    expect(deviceNote(weakPhone)).toContain('mặt cắt 2D')
  })

  it('lựa chọn đã lưu luôn thắng mặc định theo máy; mục chưa lưu mới lấy mặc định theo máy', () => {
    const d = deviceDefaults(weakPhone)
    expect(parsePrefs({ fightStyle: 'keys', scene: '3d', quality: 'high' }, d)).toMatchObject({ fightStyle: 'keys', scene: '3d', quality: 'high' })
    // bản lưu cũ chỉ có cỡ phao: các mục khác theo máy
    expect(parsePrefs({ floatSize: 'l' }, d)).toMatchObject({ floatSize: 'l', fightStyle: 'drag', scene: '2d' })
    // giá trị hỏng thì về mặc định theo máy, không về mặc định chung
    expect(parsePrefs({ fightStyle: 'swipe' }, d).fightStyle).toBe('drag')
  })
})
