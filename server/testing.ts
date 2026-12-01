// Tiện ích cho test server: một "trình duyệt" giữ cookie, Google giả (không gọi mạng), và vài dữ liệu mẫu (ca câu, con cá).
import { randomUUID } from 'node:crypto'
import type { CatchRecord } from '../src/data/types'
import type { createApp } from './app'

type App = ReturnType<typeof createApp>

/** Một trình duyệt giả: giữ cookie giữa các request như trình duyệt thật (bỏ qua path, đủ cho test). */
export function browserFor(app: App) {
  const jar = new Map<string, string>()
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
  const req = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request('/api' + path, {
      method,
      headers: { ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...(jar.size ? { cookie: cookie() } : {}), ...headers },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
    for (const set of res.headers.getSetCookie()) {
      const [pair = ''] = set.split(';')
      const eq = pair.indexOf('=')
      const name = pair.slice(0, eq)
      const value = pair.slice(eq + 1)
      if (value === '' || /Max-Age=0/i.test(set)) jar.delete(name)
      else jar.set(name, value)
    }
    const json = res.headers.get('content-type')?.includes('json') ? ((await res.json()) as Record<string, unknown> & { error?: { code: string } }) : {}
    return { status: res.status, json, location: res.headers.get('location') }
  }
  /** Cookie phiên (can_thu_session_…), rỗng khi chưa có phiên hay đã đăng xuất. */
  const session = () => [...jar].filter(([k]) => k.startsWith('can_thu_session')).map(([k, v]) => `${k}=${v}`).join('; ')
  return { req, cookie: session }
}

type Browser = ReturnType<typeof browserFor>
export interface GoogleClaims {
  sub: string
  email?: string
  email_verified?: boolean
  aud?: string
}

/**
 * Google giả cho test: thay máy chủ token (oauth2.googleapis.com/token) bằng một hàm trong bộ nhớ.
 * `signIn` đi đúng luồng của trình duyệt: /api/auth/google (nhận state) rồi quay về /callback với một mã.
 * Trả về kết quả trong đường quay về (`/?google=linked|signed_in|failed`).
 */
export function fakeGoogle(clientId = 'test-client') {
  const codes = new Map<string, GoogleClaims>()
  const calls: { url: string; body: URLSearchParams }[] = []
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = new URLSearchParams(String(init?.body ?? ''))
    calls.push({ url: String(input), body })
    const claims = codes.get(body.get('code') ?? '')
    if (!claims || body.get('client_id') !== clientId) return Response.json({ error: 'invalid_grant' }, { status: 400 })
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    return Response.json({ id_token: `${part({ alg: 'none' })}.${part(claims)}.chu-ky` })
  }) as typeof fetch
  const options = { clientId, clientSecret: 'test-secret', fetch: fakeFetch }
  async function signIn(b: Browser, claims: Partial<GoogleClaims> & { sub: string }): Promise<string | null> {
    const start = await b.req('GET', '/auth/google')
    const state = new URL(start.location ?? 'http://x/').searchParams.get('state')
    const code = randomUUID()
    codes.set(code, { aud: clientId, email_verified: true, ...claims })
    const back = await b.req('GET', `/auth/google/callback?code=${code}&state=${state ?? ''}`)
    return new URL(back.location ?? 'http://x/').searchParams.get('google')
  }
  return { options, signIn, calls }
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
