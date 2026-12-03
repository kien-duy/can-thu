import { describe, expect, it } from 'vitest'
import { toneFor, toneLength } from './tones'

const peak = (k: 'nibble' | 'window') => Math.max(...toneFor(k).map((n) => n.gain))
const pitch = (k: 'nibble' | 'window') => Math.max(...toneFor(k).filter((n) => n.type === 'sine').map((n) => n.freq))

describe('tiếng báo', () => {
  it('vờn mồi và cá cắn khác hẳn nhau: vờn trầm và ngắn, cắn cao, to và dài hơn', () => {
    expect(pitch('nibble')).toBeLessThan(700)
    expect(pitch('window')).toBeGreaterThan(1200)
    expect(peak('window')).toBeGreaterThan(peak('nibble'))
    expect(toneLength('window')).toBeGreaterThan(toneLength('nibble') + 0.3)
  })

  it('cá vờn: hai tiếng "lóc" trượt xuống; cá cắn: ba nốt đi lên', () => {
    const plops = toneFor('nibble').filter((n) => n.type === 'sine')
    expect(plops).toHaveLength(2)
    for (const n of plops) expect(n.to).toBeLessThan(n.freq)
    const bells = toneFor('window').filter((n) => n.type === 'sine').map((n) => n.freq)
    expect(bells).toEqual([...bells].sort((a, b) => a - b))
    expect(new Set(bells).size).toBe(3)
  })

  it('kẻ trộm cá: còi sóng vuông hai nốt xen nhau, khác hẳn tiếng vờn (sine trượt) và tiếng cắn (chuông đi lên)', () => {
    const notes = toneFor('thief')
    expect(notes.every((n) => n.type === 'square')).toBe(true)
    expect(toneFor('nibble').some((n) => n.type === 'square')).toBe(false)
    expect(toneFor('window').some((n) => n.type === 'square')).toBe(false)
    const f = notes.map((n) => n.freq)
    expect(new Set(f).size).toBe(2)
    for (let i = 1; i < f.length; i++) expect(f[i]).not.toBe(f[i - 1]) // lên xuống xen nhau, không đi một chiều
    for (const n of notes) expect(n.to).toBeUndefined()
    expect(toneLength('thief')).toBeLessThan(1)
    expect(Math.max(...notes.map((n) => n.gain))).toBeLessThanOrEqual(0.5)
  })

  it('to hơn tiếng cũ (đỉnh 0,15) nhưng không vượt 1, mọi nốt kết thúc trong 1 giây', () => {
    for (const k of ['nibble', 'window'] as const) {
      expect(peak(k)).toBeGreaterThan(0.4)
      for (const n of toneFor(k)) {
        expect(n.gain).toBeLessThanOrEqual(1)
        expect(n.at + n.dur).toBeLessThan(1)
      }
    }
  })
})
