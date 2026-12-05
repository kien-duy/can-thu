import { describe, expect, it } from 'vitest'
import { LocalRepository } from './local'
import { aggregateHandbook, type CatchRecord } from './types'

function memStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

const base: Omit<CatchRecord, 'id' | 'weightG' | 'caughtAt' | 'localHour' | 'speciesId'> = {
  sessionId: 's1',
  locationId: 'ho_dong_xanh',
  weatherKind: 'sunny',
  bait: {},
  rig: {},
  fate: 'kept',
}

describe('sổ tay', () => {
  it('tổng hợp theo loài: số con, kỷ lục, lần đầu, giờ hay câu', () => {
    const h = aggregateHandbook([
      { ...base, id: 'a', speciesId: 'ro_phi_den', weightG: 400, caughtAt: 3000, localHour: 7 },
      { ...base, id: 'b', speciesId: 'ro_phi_den', weightG: 900, caughtAt: 1000, localHour: 17 },
      { ...base, id: 'c', speciesId: 'ro_phi_den', weightG: 300, caughtAt: 2000, localHour: 7 },
      { ...base, id: 'd', speciesId: 'chep', weightG: 2000, caughtAt: 5000, localHour: 5 },
    ])
    const rp = h.find((x) => x.speciesId === 'ro_phi_den')!
    expect(rp).toMatchObject({ totalCaught: 3, recordWeightG: 900, firstCaughtAt: 1000, lastCaughtAt: 3000, favouriteHour: 7 })
    expect(h.find((x) => x.speciesId === 'chep')?.totalCaught).toBe(1)
  })

  it('bản lưu trên máy: gửi trùng id thì không đếm hai lần, còn lại sau khi tải lại', async () => {
    const storage = memStorage()
    const repo = new LocalRepository(storage)
    const c: CatchRecord = { ...base, id: 'x', speciesId: 'dieu_hong', weightG: 600, caughtAt: 1, localHour: 8 }
    await repo.recordCatch(c)
    await repo.recordCatch(c)
    const again = new LocalRepository(storage)
    expect((await again.handbook())[0]?.totalCaught).toBe(1)
    expect(await again.recentCatches(10)).toHaveLength(1)
  })
})

describe('lưu tiến độ', () => {
  it('ghi theo version: máy khác đã lưu bản mới hơn thì trả -1', async () => {
    const repo = new LocalRepository(memStorage())
    expect(await repo.loadPlayer()).toBeNull()
    expect(await repo.savePlayer(0, { coins: 1, xp: 0, state: {} })).toBe(1)
    expect(await repo.savePlayer(1, { coins: 2, xp: 0, state: {} })).toBe(2)
    expect(await repo.savePlayer(1, { coins: 9, xp: 0, state: {} })).toBe(-1)
    expect((await repo.loadPlayer())?.coins).toBe(2)
  })
  it('ca câu: mở ca mới tự đóng ca cũ; đóng ca rồi thì không còn ca mở', async () => {
    const repo = new LocalRepository(memStorage())
    const s = (id: string) => ({ id, locationId: 'ho_dong_xanh', kind: 'paid_shift' as const, ticketCoins: 60, startedAt: 1, plannedEndAt: 2, weather: { kind: 'sunny' as const, tempC: 27, windMs: 1, waterTempC: 26 } })
    await repo.startSession(s('a'))
    await repo.startSession(s('b'))
    expect((await repo.openSession())?.id).toBe('b')
    await repo.endSession('b', 3, 'sold', 50)
    expect(await repo.openSession()).toBeNull()
  })
})

describe('hàng đợi offline', () => {
  function flaky() {
    const inner = new LocalRepository(memStorage())
    let down = true
    const calls: string[] = []
    const wrapped = Object.assign(Object.create(inner), {
      recordCatch: async (c: CatchRecord) => {
        calls.push(c.id)
        if (down) throw new Error('mất mạng')
        return inner.recordCatch(c)
      },
      handbook: async () => {
        if (down) throw new Error('mất mạng')
        return inner.handbook()
      },
    })
    return { inner, wrapped, calls, up: () => (down = false) }
  }

  it('flush lúc hàng đợi trống không làm kẹt các lệnh ghi sau đó', async () => {
    const { OutboxRepository } = await import('./outbox')
    const inner = new LocalRepository(memStorage())
    const box = new OutboxRepository(inner, memStorage())
    await box.init()
    await box.recordCatch({ ...base, id: 'k1', speciesId: 'ro_phi_den', weightG: 500, caughtAt: 1, localHour: 7 })
    expect(box.pending()).toHaveLength(0)
    expect(await inner.recentCatches(10)).toHaveLength(1)
  })

  it('mất mạng: giữ cá trong hàng đợi, sổ tay vẫn thấy; có mạng lại thì gửi đúng thứ tự, không trùng', async () => {
    const { OutboxRepository } = await import('./outbox')
    const f = flaky()
    const box = new OutboxRepository(f.wrapped, memStorage())
    await box.recordCatch({ ...base, id: 'c1', speciesId: 'ro_phi_den', weightG: 500, caughtAt: 1, localHour: 7 })
    await box.recordCatch({ ...base, id: 'c2', speciesId: 'ro_phi_den', weightG: 700, caughtAt: 2, localHour: 7 })
    expect(box.pending()).toHaveLength(2)
    expect(box.failures).toBeGreaterThan(0)
    expect((await box.handbook())[0]).toMatchObject({ totalCaught: 2, recordWeightG: 700 })
    f.up()
    await box.flush()
    expect(box.pending()).toHaveLength(0)
    expect(f.calls.filter((x) => x === 'c1').length).toBeGreaterThanOrEqual(1)
    expect((await box.handbook())[0]).toMatchObject({ totalCaught: 2 }) // không đếm hai lần
    expect((await f.inner.recentCatches(10)).map((c) => c.id)).toEqual(['c2', 'c1'])
  })
})

describe('bản sao tiến độ trên máy', () => {
  it('ghi, đọc lại sau khi mở lại; bản hỏng thì coi như không có; đăng xuất, xoá tài khoản thì xoá', async () => {
    const { OutboxRepository } = await import('./outbox')
    const storage = memStorage()
    const box = new OutboxRepository(new LocalRepository(memStorage()), storage)
    expect(box.readPlayerCache()).toBeNull()
    box.writePlayerCache({ version: 4, coins: 320, xp: 90, state: { a: 1 }, unsynced: true, at: 7 })
    expect(new OutboxRepository(new LocalRepository(memStorage()), storage).readPlayerCache()).toEqual({ version: 4, coins: 320, xp: 90, state: { a: 1 }, unsynced: true, at: 7 })
    storage.setItem('can-thu:player-cache:v1', '{"coins":1}')
    expect(box.readPlayerCache()).toBeNull()
    storage.setItem('can-thu:player-cache:v1', '{hỏng')
    expect(box.readPlayerCache()).toBeNull()
    box.writePlayerCache({ version: 1, coins: 1, xp: 1, state: {}, unsynced: false, at: 1 })
    await box.logout()
    expect(box.readPlayerCache()).toBeNull()
    box.writePlayerCache({ version: 1, coins: 1, xp: 1, state: {}, unsynced: false, at: 1 })
    await box.deleteAccount()
    expect(box.readPlayerCache()).toBeNull()
  })

  it('quyền sở hữu (món trả tiền thật): tải được thì nhớ; mất mạng thì dùng bản nhớ; chưa nhớ thì ném; đăng xuất thì quên', async () => {
    const { OutboxRepository } = await import('./outbox')
    let online = true
    const inner = Object.assign(new LocalRepository(memStorage()), {
      entitlements: async () => {
        if (!online) throw new Error('offline')
        return ['phao_vang']
      },
    })
    const storage = memStorage()
    const box = new OutboxRepository(inner, storage)
    online = false
    await expect(box.entitlements()).rejects.toThrow()
    online = true
    expect(await box.entitlements()).toEqual(['phao_vang'])
    online = false
    expect(await new OutboxRepository(inner, storage).entitlements()).toEqual(['phao_vang'])
    storage.setItem('can-thu:entitlements:v1', '{"hỏng":1}')
    expect(box.keptEntitlements()).toBeNull()
    storage.setItem('can-thu:entitlements:v1', '["phao_vang"]')
    await box.logout()
    expect(box.keptEntitlements()).toBeNull()
  })

  it('chọn "Dùng bản Google" sau ?google=conflict: bỏ hàng đợi và bản sao của khách; "Giữ bản khách" thì giữ nguyên', async () => {
    const { OutboxRepository } = await import('./outbox')
    const choices: string[] = []
    const inner = Object.assign(new LocalRepository(memStorage()), {
      resolveGoogle: async (c: 'google' | 'guest') => void choices.push(c),
    })
    const storage = memStorage()
    const box = new OutboxRepository(inner, storage)
    const cache = { version: 2, coins: 320, xp: 5, state: {}, unsynced: true, at: 1 }
    box.writePlayerCache(cache)
    storage.setItem('can-thu:outbox:v1', JSON.stringify([{ op: 'recordSighting', creatureId: 'co', locationId: 'ho_dong_xanh', seenAt: 1 }]))
    await box.resolveGoogle('guest')
    expect(box.readPlayerCache()).toEqual(cache)
    expect(box.pending()).toHaveLength(1)
    await box.resolveGoogle('google')
    expect(choices).toEqual(['guest', 'google'])
    expect(box.readPlayerCache()).toBeNull()
    expect(box.pending()).toEqual([])
  })
})

describe('ca đang mở khi mất mạng', () => {
  it('nhớ ca mở lần cuối biết được; mất mạng lúc tải lại thì trả ca đó; kết thúc ca thì quên', async () => {
    const { OutboxRepository } = await import('./outbox')
    const inner = new LocalRepository(memStorage())
    let down = false
    const wrapped = Object.assign(Object.create(inner), {
      openSession: async () => {
        if (down) throw new Error('mất mạng')
        return inner.openSession()
      },
    })
    const storage = memStorage()
    const box = new OutboxRepository(wrapped, storage)
    const s = { id: 'ca1', locationId: 'ho_dong_xanh', kind: 'paid_shift' as const, ticketCoins: 60, startedAt: 1, plannedEndAt: 2, weather: { kind: 'sunny' as const, tempC: 27, windMs: 1, waterTempC: 26 } }
    await box.startSession(s)
    expect((await box.openSession())?.id).toBe('ca1')
    down = true
    expect((await new OutboxRepository(wrapped, storage).openSession())?.id).toBe('ca1')
    down = false
    await box.endSession('ca1', 3, 'sold', 10)
    down = true
    expect(await new OutboxRepository(wrapped, storage).openSession()).toBeNull()
    // máy chưa từng biết ca nào: mất mạng thì báo lỗi như cũ
    await expect(new OutboxRepository(wrapped, memStorage()).openSession()).rejects.toThrow()
  })
})
