import { describe, expect, it } from 'vitest'
import { isTransientDbError, retryDelayMs, withDbRetry } from './retry'

const neonWaking = Object.assign(new Error('Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"'), {
  cause: Object.assign(new Error('The endpoint is taking longer than expected to become active. Please wait a moment and try again.'), { code: 'XX000' }),
})

describe('thử lại khi Neon đang thức dậy', () => {
  it('nhận ra lỗi tạm thời, cả khi nằm trong cause', () => {
    expect(isTransientDbError(neonWaking)).toBe(true)
    expect(isTransientDbError(Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }))).toBe(true)
    expect(isTransientDbError(new Error('syntax error at or near "SELEC"'))).toBe(false)
    expect(isTransientDbError(new Error('password authentication failed for user "x"'))).toBe(false)
  })

  it('chờ 1, 2, 4, 8 s rồi giữ 8 s', () => {
    expect([1, 2, 3, 4, 5, 6].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000, 8000, 8000])
  })

  it('thử lại tới khi được', async () => {
    let calls = 0
    const waits: number[] = []
    const r = await withDbRetry(
      async () => {
        if (++calls < 4) throw neonWaking
        return 'ok'
      },
      90_000,
      async (ms) => void waits.push(ms),
    )
    expect(r).toBe('ok')
    expect(waits).toEqual([1000, 2000, 4000])
  })

  it('lỗi thật thì ném ngay, hết ngân sách chờ thì ném lỗi cuối', async () => {
    const waits: number[] = []
    await expect(withDbRetry(async () => Promise.reject(new Error('relation "x" does not exist')), 90_000, async (ms) => void waits.push(ms))).rejects.toThrow('relation')
    expect(waits).toEqual([])
    await expect(withDbRetry(async () => Promise.reject(neonWaking), 10_000, async (ms) => void waits.push(ms))).rejects.toThrow('CREATE SCHEMA')
    expect(waits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(10_000)
  })
})
