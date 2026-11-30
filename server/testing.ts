// Tiện ích cho test server: một "trình duyệt" giữ cookie, và vài dữ liệu mẫu (ca câu, con cá).
import { randomUUID } from 'node:crypto'
import type { CatchRecord } from '../src/data/types'
import type { createApp } from './app'

type App = ReturnType<typeof createApp>

export function browserFor(app: App) {
  let cookie = ''
  const req = async (method: string, path: string, body?: unknown) => {
    const res = await app.request('/api' + path, {
      method,
      headers: { ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
    const set = res.headers.get('set-cookie')
    if (set) {
      const [pair] = set.split(';')
      cookie = /=$/.test(pair!) || /Max-Age=0/i.test(set) ? '' : pair!
    }
    return { status: res.status, json: (await res.json()) as Record<string, unknown> & { error?: { code: string } } }
  }
  return { req, cookie: () => cookie }
}

export const weather = { kind: 'sunny' as const, tempC: 28, windMs: 1, waterTempC: 27 }

export function shiftAt(startedAt: number, locationId = 'ho_dong_xanh', over: Record<string, unknown> = {}) {
  const paid = locationId === 'ho_dong_xanh'
  return {
    id: randomUUID(),
    locationId,
    kind: paid ? 'paid_shift' : 'free',
    ticketCoins: paid ? 60 : 0,
    startedAt,
    ...(paid ? { plannedEndAt: startedAt + 4 * 3_600_000 } : {}),
    weather,
    ...over,
  }
}

export function fishAt(sessionId: string, caughtAt: number, over: Partial<CatchRecord> = {}): CatchRecord {
  return {
    id: randomUUID(),
    sessionId,
    speciesId: 'ro_phi_den',
    locationId: 'ho_dong_xanh',
    weightG: 600,
    caughtAt,
    localHour: 9,
    weatherKind: 'sunny',
    bait: {},
    rig: {},
    fate: 'kept',
    ...over,
  }
}
