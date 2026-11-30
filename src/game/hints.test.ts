import { describe, expect, it } from 'vitest'
import { speciesOf } from '../content'
import { initFight } from '../sim/fight'
import { initialState, type GameState } from '../sim/game'
import { actionFor, announceFor, announceTight, hintIsAnnounced } from './hints'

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
