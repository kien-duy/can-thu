import { describe, expect, it } from 'vitest'
import { viewportGap } from './viewportGap'

describe('phần khung nhìn hụt ở iPhone cài lên màn hình chính', () => {
  it('standalone, dựng đứng, hụt đúng phần tai thỏ: kéo khung xuống đúng phần đó', () => {
    // iPhone 15 Pro Max: màn 932 pt, khung nhìn báo 873 (thiếu 59 pt tai thỏ)
    expect(viewportGap({ standalone: true, portrait: true, screenH: 932, innerH: 873 })).toBe(59)
  })
  it('không hụt (iOS đã phủ kín, Android) thì 0', () => {
    expect(viewportGap({ standalone: true, portrait: true, screenH: 932, innerH: 932 })).toBe(0)
  })
  it('Safari thường, máy xoay ngang, hay hụt quá nhiều (bàn phím) thì không đụng tới', () => {
    expect(viewportGap({ standalone: false, portrait: true, screenH: 932, innerH: 800 })).toBe(0)
    expect(viewportGap({ standalone: true, portrait: false, screenH: 932, innerH: 400 })).toBe(0)
    expect(viewportGap({ standalone: true, portrait: true, screenH: 932, innerH: 600 })).toBe(0)
  })
})
