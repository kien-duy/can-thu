import { describe, expect, it } from 'vitest'
import { speciesOf } from '../content'
import { initFight } from '../sim/fight'
import { initialState, type GameState } from '../sim/game'
import { actionFor, announceFor, announceTight, hintIsAnnounced, steerCue } from './hints'

/** trận kéo đang diễn ra, chỉnh vài thông số của cá */
function fighting(over: Partial<NonNullable<GameState['fight']>> = {}, reeling = false): GameState {
  const fight = { ...initFight(speciesOf('chep'), 1500, 7, 1), ...over }
  return { ...initialState(0), phase: 'fighting', fight, reeling, lastTick: 0 }
}

describe('lời đọc cho trình đọc màn hình', () => {
  it('trong trận kéo: lời gợi ý trên màn hình đổi theo tay ghì và tay dòng, lời đọc thì không', () => {
    const a = fighting({ fishDir: -1, rodSide: 0, tension: 0.5 }, false)
    const b = fighting({ fishDir: -1, rodSide: 1, tension: 0.7, stamina: 0.6, distanceM: 5 }, true)
    expect(actionFor(a, 0).hint).not.toBe(actionFor(b, 0).hint)
    expect(actionFor(a, 0).label).not.toBe(actionFor(b, 0).label)
    const said = announceFor(a, 0, undefined, '')
    expect(said).toBe('Cá chạy sang trái, dòng cần sang phải.')
    expect(announceFor(b, 0, undefined, said)).toBe(said)
  })
  it('cá đổi hướng thì đọc lời mới', () => {
    expect(announceFor(fighting({ fishDir: 1 }), 0, undefined, '')).toBe('Cá chạy sang phải, dòng cần sang trái.')
    expect(announceFor(fighting({ fishDir: 0 }), 0, undefined, '')).toBe('Cá ghì thẳng.')
  })
  it('dây căng quá thì cảnh báo, giữ lời cảnh báo tới khi căng dưới 0.6 để không đọc đi đọc lại', () => {
    expect(announceFor(fighting({ tension: 0.85 }), 0, undefined, 'Cá ghì thẳng.')).toBe(announceTight())
    expect(announceFor(fighting({ tension: 0.7 }), 0, undefined, announceTight())).toBe(announceTight())
    expect(announceFor(fighting({ tension: 0.7, fishDir: 0 }), 0, undefined, 'Cá ghì thẳng.')).toBe('Cá ghì thẳng.')
    expect(announceFor(fighting({ tension: 0.5, fishDir: 0 }), 0, undefined, announceTight())).toBe('Cá ghì thẳng.')
  })
  it('cá đuối thì báo; ngoài trận kéo đọc đúng lời gợi ý (kết quả, vớt cá)', () => {
    expect(announceFor(fighting({ stamina: 0.2, distanceM: 6 }), 0, undefined, '')).toBe('Cá đuối rồi, thu dây vào bờ.')
    const landable = { ...fighting(), phase: 'landable' as const }
    expect(announceFor(landable, 0, undefined, '')).toBe(actionFor(landable, 0).hint)
    const result: GameState = { ...initialState(0), phase: 'result', result: { kind: 'broke', speciesId: 'chep', weightG: 1500 } }
    expect(announceFor(result, 0, undefined, '')).toContain('Thẻo đứt')
  })
})

describe('gợi ý kéo cá trên máy cảm ứng', () => {
  it('kiểu rê, máy cảm ứng: chỉ nói ngón tay, không nhắc chuột', () => {
    const h = actionFor(fighting({ fishDir: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true, fightStyle: 'drag', touch: true }).hint
    expect(h).toContain('ngón tay')
    expect(h).not.toContain('chuột')
  })
  it('kiểu rê, máy có chuột: vẫn nhắc chuột', () => {
    expect(actionFor(fighting({ fishDir: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true, fightStyle: 'drag' }).hint).toContain('chuột')
  })
  it('kiểu phím trên máy cảm ứng: chỉ nhắc nút ◀ ▶, không nhắc phím A/D', () => {
    const left = actionFor(fighting({ fishDir: 1, rodSide: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true, fightStyle: 'keys', touch: true }).hint
    expect(left).toContain('giữ ◀')
    expect(left).not.toContain('A hoặc')
    const right = actionFor(fighting({ fishDir: -1, rodSide: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true, fightStyle: 'keys', touch: true }).hint
    expect(right).toContain('giữ ▶')
    expect(right).not.toContain('D hoặc')
    // máy có bàn phím: vẫn nhắc phím
    expect(actionFor(fighting({ fishDir: 1, rodSide: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true, fightStyle: 'keys' }).hint).toContain('giữ A hoặc ◀')
  })
})

describe('lời gợi ý trùng lời đọc', () => {
  it('ngoài trận kéo lời đọc đúng bằng lời gợi ý (bản trên màn hình ẩn khỏi trình đọc); trong trận kéo thì khác', () => {
    const waiting: GameState = { ...initialState(0), phase: 'ready' }
    expect(hintIsAnnounced(waiting)).toBe(true)
    expect(announceFor(waiting, 0, undefined, '')).toBe(actionFor(waiting, 0).hint)
    const f = fighting({ fishDir: -1, rodSide: 0, tension: 0.5 })
    expect(hintIsAnnounced(f)).toBe(false)
    expect(announceFor(f, 0, undefined, '')).not.toBe(actionFor(f, 0).hint)
  })
})

describe('tín hiệu hình trong trận kéo', () => {
  it('nút cần bấm là nút ngược hướng cá chạy; cần đã dòng đúng, cá ghì thẳng, dây sắp đứt thì không nút nào', () => {
    expect(steerCue(fighting({ fishDir: -1, rodSide: 0, tension: 0.4 }))).toBe(1)
    expect(steerCue(fighting({ fishDir: 1, rodSide: 0, tension: 0.4 }))).toBe(-1)
    expect(steerCue(fighting({ fishDir: 1, rodSide: 1, tension: 0.4 }))).toBe(-1) // dòng sai phía: vẫn nhắc
    expect(steerCue(fighting({ fishDir: -1, rodSide: 1, tension: 0.4 }))).toBe(0)
    expect(steerCue(fighting({ fishDir: 0, rodSide: 0, tension: 0.4 }))).toBe(0)
    expect(steerCue(fighting({ fishDir: -1, rodSide: 0, tension: 0.9 }))).toBe(0)
    expect(steerCue({ ...initialState(0), phase: 'ready' })).toBe(0)
  })
  it('đã quen (hết vài trận đầu): không còn chữ hướng dẫn, chỉ còn lời cảnh báo dây sắp đứt', () => {
    const ctx = { hasBait: true, sounded: true, fightText: false }
    expect(actionFor(fighting({ fishDir: -1, rodSide: 0, tension: 0.4 }), 0, ctx).hint).toBe('')
    expect(actionFor(fighting({ fishDir: 0, tension: 0.4 }), 0, ctx).hint).toBe('')
    expect(actionFor(fighting({ fishDir: -1, tension: 0.9 }), 0, ctx).hint).toBe(announceTight())
    // lời đọc cho trình đọc màn hình không đổi
    expect(announceFor(fighting({ fishDir: -1, rodSide: 0, tension: 0.4 }), 0, ctx, '')).toBe('Cá chạy sang trái, dòng cần sang phải.')
  })
  it('trận đầu: câu chữ ngắn nói hướng cá và nút cần giữ', () => {
    const h = actionFor(fighting({ fishDir: -1, rodSide: 0, tension: 0.4 }), 0, { hasBait: true, sounded: true }).hint
    expect(h).toBe('Cá chạy trái: giữ D hoặc ▶.')
  })
})

describe('bong bóng gợi ý ngắn', () => {
  it('chưa dò đáy: bong bóng chỉ "Chưa dò đáy" và chỉ lên nút Chuẩn bị; câu đầy đủ vẫn để trình đọc màn hình đọc', () => {
    const ready: GameState = { ...initialState(0), phase: 'ready' }
    const a = actionFor(ready, 0, { hasBait: true, sounded: false })
    expect(a.short).toBe('Chưa dò đáy')
    expect(a.point).toBe('prep')
    expect(a.hint).toContain('Cân phao')
    expect(announceFor(ready, 0, { hasBait: true, sounded: false }, '')).toBe(a.hint)
  })
  it('kết quả quan trọng (giật sớm, đứt dây, tuột lưỡi) giữ nguyên câu, không có bản ngắn', () => {
    for (const result of [
      { kind: 'too_early', speciesId: 'chep' },
      { kind: 'broke', speciesId: 'chep', weightG: 1500 },
      { kind: 'escaped', speciesId: 'chep', weightG: 1500, reason: 'unhooked' },
    ] as const) {
      const s = { ...initialState(0), phase: 'result', result } as GameState
      expect(actionFor(s, 0).short).toBeUndefined()
    }
  })
})

describe('lúc chỉ chờ cá', () => {
  it('không hiện ô chữ dưới phao (góp ý người chơi 2026-12-03), vẫn có lời cho trình đọc màn hình', () => {
    const waiting = { ...initialState(0), phase: 'waiting' as const }
    const a = actionFor(waiting, 0, { hasBait: true, sounded: true })
    expect(a.quiet).toBe(true)
    expect(a.hint.length).toBeGreaterThan(0)
  })
})

describe('chữ trên nút chính', () => {
  it('chỉ hiện khi có việc phải làm: hết mồi, chưa dò đáy; mồi sẵn thì không (2026-12-03)', () => {
    const ready = { ...initialState(0), phase: 'ready' as const }
    expect(actionFor(ready, 0, { hasBait: true, sounded: true }).quiet).toBe(true)
    expect(actionFor(ready, 0, { hasBait: false, sounded: true }).quiet).toBeFalsy()
    expect(actionFor(ready, 0, { hasBait: true, sounded: false }).quiet).toBeFalsy()
    expect(actionFor({ ...initialState(0), phase: 'sinking' as const }, 0).quiet).toBe(true)
  })
})
