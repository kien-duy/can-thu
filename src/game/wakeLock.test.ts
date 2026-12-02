import { describe, expect, it } from 'vitest'
import { ScreenAwake, wantAwake } from './wakeLock'

type Fake = { released: boolean; fns: (() => void)[]; release(): Promise<void>; addEventListener(t: 'release', fn: () => void): void }
function fakeApi() {
  const made: Fake[] = []
  return {
    made,
    request: async () => {
      const s: Fake = {
        released: false,
        fns: [] as (() => void)[],
        release: async () => {
          s.released = true
          s.fns.forEach((f) => f())
        },
        addEventListener: (_: 'release', fn: () => void) => void s.fns.push(fn),
      }
      made.push(s)
      return s
    },
  }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('giữ màn hình sáng', () => {
  it('chỉ khi bật trong Cài đặt, đang có ca câu và trang đang hiện', () => {
    expect(wantAwake({ keepAwake: true, shiftOn: true, visible: true })).toBe(true)
    expect(wantAwake({ keepAwake: false, shiftOn: true, visible: true })).toBe(false)
    expect(wantAwake({ keepAwake: true, shiftOn: false, visible: true })).toBe(false)
    expect(wantAwake({ keepAwake: true, shiftOn: true, visible: false })).toBe(false)
  })

  it('xin khoá một lần, nhả khi hết cần, xin lại khi trình duyệt tự nhả rồi trang hiện lại', async () => {
    const api = fakeApi()
    const w = new ScreenAwake(api)
    w.set(true)
    w.set(true)
    await tick()
    expect(api.made).toHaveLength(1)
    expect(w.held).toBe(true)
    w.set(false)
    await tick()
    expect(w.held).toBe(false)
    expect(api.made[0]?.released).toBe(true)
    // trình duyệt tự nhả khi trang ẩn
    w.set(true)
    await tick()
    await api.made[1]?.release()
    expect(w.held).toBe(false)
    w.set(true)
    await tick()
    expect(api.made).toHaveLength(3)
    expect(w.held).toBe(true)
  })

  it('máy không hỗ trợ thì không làm gì', () => {
    const w = new ScreenAwake(undefined)
    w.set(true)
    expect(w.held).toBe(false)
  })
})
