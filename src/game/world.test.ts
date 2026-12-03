import { describe, expect, it } from 'vitest'
import { locationOf, SPECIES, STALL } from '../content'
import { planSpeciesBite } from '../sim/bite'
import type { Phase } from '../sim/game'
import { createRng } from '../sim/rng'
import { seatedLocation, seatOf } from '../sim/seat'
import { buySnack, changeSeat, lineOut, newPlayer, parsePlayer, type PlayerState, seatIdAt, setupFor, snackNow, soundBottom, STATE_SCHEMA_VERSION, throwChum } from './player'

const pond = locationOf('ho_dong_xanh')
const river = locationOf('ben_song_lang')

/** Người chơi đã dò đáy và xả ổ ở cả hồ dịch vụ lẫn sông. */
function settled(): PlayerState {
  let p = soundBottom(soundBottom(newPlayer(), pond), river)
  const r1 = throwChum(p, pond.id, 1000)
  if (!r1.ok) throw new Error(r1.error)
  p = r1.state
  return { ...p, chum: { ...p.chum, [river.id]: { level: 0.7, at: 1000 } } }
}

describe('đổi chỗ ngồi', () => {
  it('dây còn dưới nước (đang quăng, chờ, cá rỉa, đang kéo) thì không đổi được', () => {
    const blocked: Phase[] = ['charging', 'sinking', 'waiting', 'fighting', 'landable']
    for (const phase of blocked) {
      expect(lineOut(phase)).toBe(true)
      const r = changeSeat(settled(), pond, 'goc_sau', phase)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toContain('Nhấc cần')
    }
  })

  it('nhấc cần rồi thì đổi được; mất ổ và độ sâu đã dò ở hồ đó, hồ khác giữ nguyên', () => {
    for (const phase of ['ready', 'result'] as Phase[]) {
      const p = settled()
      const r = changeSeat(p, pond, 'goc_sau', phase)
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      expect(seatIdAt(r.state, pond)).toBe('goc_sau')
      expect(r.state.depthCm[pond.id]).toBeUndefined()
      expect(r.state.chum[pond.id]).toBeUndefined()
      expect(r.state.depthCm[river.id]).toBe(p.depthCm[river.id])
      expect(r.state.chum[river.id]).toEqual(p.chum[river.id])
      expect(r.state.coins).toBe(p.coins)
    }
  })

  it('chỗ có hàng xóm ngồi, chỗ đang ngồi, chỗ không có thì không đổi được', () => {
    const taken = changeSeat(settled(), pond, 'goc_sau', 'ready', 'Chú Tư')
    expect(taken.ok).toBe(false)
    if (!taken.ok) expect(taken.error).toContain('Chú Tư')
    expect(changeSeat(settled(), pond, 'bo_dap', 'ready').ok).toBe(false)
    expect(changeSeat(settled(), pond, 'khong_co', 'ready').ok).toBe(false)
  })

  it('setup lấy độ sâu theo chỗ mới: dò lại ở chỗ mới mới đúng đáy', () => {
    const r = changeSeat(settled(), pond, 'bai_lau', 'ready')
    if (!r.ok) throw new Error(r.error)
    const here = seatedLocation(pond, seatOf(pond, seatIdAt(r.state, pond)))
    expect(setupFor(r.state, here, 27).depthCm).toBeNull()
    expect(setupFor(soundBottom(r.state, here), here, 27).depthCm).toBe(125)
  })
})

describe('quán nước', () => {
  it('đồ ăn uống tốn xu; thiếu xu thì không mua được', () => {
    for (const item of STALL.items) {
      const r = buySnack(newPlayer(), item.id, 5000)
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      expect(r.state.coins).toBe(newPlayer().coins - item.priceXu)
      expect(r.state.snack).toEqual({ id: item.id, at: 5000 })
      expect(snackNow(r.state, 6000, 60_000)?.id).toBe(item.id)
      expect(snackNow(r.state, 70_000, 60_000)).toBeUndefined()
    }
    expect(buySnack({ ...newPlayer(), coins: 3 }, 'tra_da', 0).ok).toBe(false)
    expect(buySnack(newPlayer(), 'bia', 0).ok).toBe(false)
  })

  it('giá nhỏ: món đắt nhất dưới 25 xu (khoảng 3 phút người chơi chăm)', () => {
    for (const item of STALL.items) expect(item.priceXu).toBeLessThanOrEqual(25)
  })

  it('không đổi gì trong sim: cùng seed ra cùng con cá, cùng mốc, cùng đồ nghề', () => {
    const p = soundBottom(newPlayer(), pond)
    const r = buySnack(p, 'ca_phe', 1)
    if (!r.ok) throw new Error(r.error)
    const fed = { ...r.state, coins: p.coins }
    expect(setupFor(fed, pond, 27, 2000)).toEqual(setupFor(p, pond, 27, 2000))
    for (let i = 0; i < 30; i++) {
      const o = (q: PlayerState) => ({ castAt: 0, settledAt: 3000, hour: 9, setup: setupFor(q, pond, 27, 2000) })
      expect(planSpeciesBite(createRng(i), pond, SPECIES, o(fed))).toEqual(planSpeciesBite(createRng(i), pond, SPECIES, o(p)))
    }
  })
})

describe('nâng bản lưu (schema 2 → 3: chỗ ngồi, quán nước)', () => {
  const v2 = { ...newPlayer(), schema: 2, coins: 777, depthCm: { ho_dong_xanh: 180 } } as Record<string, unknown>
  delete v2.seats
  delete v2.snack

  it('bản 2 vào chỗ mặc định (đúng như trước), giữ xu và độ sâu đã dò', () => {
    const p = parsePlayer(v2)
    expect(p.schema).toBe(STATE_SCHEMA_VERSION)
    expect(STATE_SCHEMA_VERSION).toBeGreaterThanOrEqual(4)
    expect(p.seats).toEqual({})
    expect(p.snack).toBeNull()
    expect(seatIdAt(p, pond)).toBe('bo_dap')
    expect(p.coins).toBe(777)
    expect(p.depthCm.ho_dong_xanh).toBe(180)
  })

  it('bản 3 đọc lại y nguyên; phần hỏng thì về mặc định, không mất xu', () => {
    const p = { ...newPlayer(), seats: { ho_dong_xanh: 'goc_si' }, snack: { id: 'tra_da', at: 42 } }
    expect(parsePlayer(JSON.parse(JSON.stringify(p)))).toEqual(p)
    const bad = parsePlayer({ ...p, coins: 99, seats: 'rác', snack: { id: 3 } })
    expect(bad.coins).toBe(99)
    expect(bad.seats).toEqual({})
    expect(bad.snack).toBeNull()
  })
})
