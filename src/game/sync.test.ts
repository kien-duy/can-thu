import { describe, expect, it } from 'vitest'
import { reconcile, sameSnapshot, type Snapshot } from './sync'

const snap = (coins: number, xp: number, state: object = { a: 1 }): Snapshot => ({ coins, xp, state })

describe('reconcile: nối lại server thì giữ bản nào', () => {
  it('máy này không có gì mới: dùng bản server, kể cả khi server đã đi xa (máy khác chơi tiếp)', () => {
    expect(reconcile({ snap: snap(500, 0), base: 3, unsynced: false }, { version: 9, ...snap(900, 400) })).toEqual({ kind: 'server' })
  })

  it('server chưa đổi từ lúc mất mạng (cùng version): gửi bản máy này lên', () => {
    expect(reconcile({ snap: snap(420, 80), base: 5, unsynced: true }, { version: 5, ...snap(500, 0) })).toEqual({ kind: 'push', expected: 5 })
  })

  it('server chưa có bản nào (tài khoản mới): gửi lên với version 0', () => {
    expect(reconcile({ snap: snap(420, 80), base: 0, unsynced: true }, null)).toEqual({ kind: 'push', expected: 0 })
  })

  it('bản trên server chính là lần gửi trước của máy này (mất câu trả lời): không coi là máy khác, gửi tiếp', () => {
    const sent = snap(450, 60, { owned: ['a'], equipped: { rod: 'x', line: 'y' } })
    // server lưu jsonb: thứ tự khoá khác đi
    const server = { version: 6, coins: 450, xp: 60, state: { equipped: { line: 'y', rod: 'x' }, owned: ['a'] } }
    expect(reconcile({ snap: snap(430, 70), base: 5, unsynced: true }, server, sent)).toEqual({ kind: 'push', expected: 6 })
  })

  it('cả hai cùng đổi: giữ bản nhiều kinh nghiệm hơn; bằng nhau thì giữ bản server', () => {
    const server = { version: 8, ...snap(700, 300) }
    expect(reconcile({ snap: snap(100, 350), base: 5, unsynced: true }, server)).toEqual({ kind: 'conflict', keep: 'local', expected: 8 })
    expect(reconcile({ snap: snap(999, 250), base: 5, unsynced: true }, server)).toEqual({ kind: 'conflict', keep: 'server', expected: 8 })
    expect(reconcile({ snap: snap(999, 300), base: 5, unsynced: true }, server)).toEqual({ kind: 'conflict', keep: 'server', expected: 8 })
  })

  it('lần gửi trước khác bản server: vẫn là xung đột', () => {
    const server = { version: 8, ...snap(700, 300) }
    expect(reconcile({ snap: snap(100, 350), base: 5, unsynced: true }, server, snap(100, 340))).toMatchObject({ kind: 'conflict' })
  })
})

describe('sameSnapshot', () => {
  it('so sâu, không kể thứ tự khoá, bỏ qua khoá undefined', () => {
    expect(sameSnapshot(snap(1, 2, { a: [1, { b: 2 }], c: undefined }), snap(1, 2, { a: [1, { b: 2 }] }))).toBe(true)
    expect(sameSnapshot(snap(1, 2, { a: [1, 2] }), snap(1, 2, { a: [2, 1] }))).toBe(false)
    expect(sameSnapshot(snap(1, 2), snap(1, 3))).toBe(false)
    expect(sameSnapshot(snap(1, 2, { a: {} }), snap(1, 2, { a: [] }))).toBe(false)
  })
})
