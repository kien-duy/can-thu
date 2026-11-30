import { describe, expect, it } from 'vitest'
import type { Result } from '../sim/game'
import { countResult, emptyStats, missedOf, parseStats, shiftVerdict } from './shiftStats'

const run = (rs: Result[]) => rs.reduce(countResult, emptyStats())
const fish = { speciesId: 'ro_phi', weightG: 500, caughtAt: 1, distanceM: 6 }

describe('đếm lượt cắn trong ca', () => {
  it('quăng hỏng, giật khi không có cá, mồi rã không con nào tới: không phải lượt cắn', () => {
    const s = run([{ kind: 'short_cast' }, { kind: 'nothing' }, { kind: 'bait_gone' }])
    expect(s).toEqual(emptyStats())
    expect(shiftVerdict(s, 0)).toEqual({ key: 'sum.blank' })
  })

  it('giật sớm, giật muộn, cá rỉa rồi bỏ đi đều là lượt cắn bị lỡ', () => {
    const s = run([{ kind: 'too_early', speciesId: 'x' }, { kind: 'too_late', speciesId: 'x' }, { kind: 'gone', speciesId: 'x' }, { kind: 'gone', speciesId: 'x' }])
    expect(s).toMatchObject({ bites: 4, hooked: 0, early: 1, late: 1, ignored: 2 })
    expect(missedOf(s)).toBe(4)
  })

  it('dính rồi đứt, gãy cần, sổng: có cắn, có giật dính, không vớt được', () => {
    const s = run([{ kind: 'broke', speciesId: 'x', weightG: 1 }, { kind: 'rod_broke', speciesId: 'x', weightG: 1 }, { kind: 'escaped', speciesId: 'x' }, { kind: 'landed', fish }])
    expect(s).toMatchObject({ bites: 4, hooked: 4, landed: 1 })
    expect(missedOf(s)).toBe(0)
  })
})

describe('lời tổng kết hết ca', () => {
  it('có cá cắn mà lỡ hết thì không nói "cá không ăn"; mẹo theo kiểu lỡ nhiều nhất', () => {
    const gone = run([{ kind: 'gone', speciesId: 'x' }, { kind: 'gone', speciesId: 'x' }, { kind: 'too_early', speciesId: 'x' }])
    expect(shiftVerdict(gone, 0)).toEqual({ key: 'sum.missIgnored', n: 3 })
    const early = run([{ kind: 'too_early', speciesId: 'x' }, { kind: 'too_early', speciesId: 'x' }, { kind: 'too_late', speciesId: 'x' }])
    expect(shiftVerdict(early, 0)).toEqual({ key: 'sum.missEarly', n: 3 })
    const late = run([{ kind: 'too_late', speciesId: 'x' }])
    expect(shiftVerdict(late, 0)).toEqual({ key: 'sum.missLate', n: 1 })
  })

  it('hoà thì ưu tiên "chưa giật" rồi "giật sớm"', () => {
    expect(shiftVerdict(run([{ kind: 'gone', speciesId: 'x' }, { kind: 'too_early', speciesId: 'x' }]), 0)?.key).toBe('sum.missIgnored')
    expect(shiftVerdict(run([{ kind: 'too_late', speciesId: 'x' }, { kind: 'too_early', speciesId: 'x' }]), 0)?.key).toBe('sum.missEarly')
  })

  it('có cá trong rọng mà vẫn lỡ vài lượt thì vẫn nhắc', () => {
    expect(shiftVerdict(run([{ kind: 'landed', fish }, { kind: 'too_late', speciesId: 'x' }]), 1)).toEqual({ key: 'sum.missLate', n: 1 })
  })

  it('không lỡ lượt nào nhưng cá thoát hết lúc kéo', () => {
    expect(shiftVerdict(run([{ kind: 'escaped', speciesId: 'x' }, { kind: 'broke', speciesId: 'x', weightG: 1 }]), 0)).toEqual({ key: 'sum.lostFight', n: 2 })
  })

  it('có cá, không lỡ: không cần lời thêm; rọng có cá từ trước khi tải lại trang (số liệu trống) cũng không nói "cá không ăn"', () => {
    expect(shiftVerdict(run([{ kind: 'landed', fish }]), 1)).toBeUndefined()
    expect(shiftVerdict(emptyStats(), 2)).toBeUndefined()
  })
})

describe('đọc số liệu đã lưu', () => {
  it('chỉ nhận đúng ca, bỏ số hỏng', () => {
    const raw = JSON.stringify({ sessionId: 'a', bites: 3, hooked: 1, landed: 1, early: 2, late: -1, ignored: 'x' })
    expect(parseStats(raw, 'a')).toEqual({ bites: 3, hooked: 1, landed: 1, early: 2, late: 0, ignored: 0 })
    expect(parseStats(raw, 'b')).toBeUndefined()
    expect(parseStats('{không phải json', 'a')).toBeUndefined()
    expect(parseStats(null, 'a')).toBeUndefined()
  })
})
