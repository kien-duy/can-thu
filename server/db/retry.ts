// Neon cho máy cơ sở dữ liệu ngủ khi không ai dùng. Lúc thức dậy, mấy giây đầu nó trả lỗi kiểu "The endpoint is
// taking longer than expected to become active" hoặc từ chối kết nối. Máy chủ mới trên Cloud Run chạy migration
// ngay lúc khởi động: gặp lỗi đó mà dừng luôn thì cả lần deploy hỏng (run 47291894230, 2026-12-04). Nên thử lại.

/** Lỗi do máy cơ sở dữ liệu chưa sẵn sàng (thử lại được), không phải lỗi SQL hay sai mật khẩu. */
export function isTransientDbError(e: unknown): boolean {
  const seen = new Set<unknown>()
  for (let x: unknown = e; x && typeof x === 'object' && !seen.has(x); x = (x as { cause?: unknown }).cause) {
    seen.add(x)
    const { code, message } = x as { code?: unknown; message?: unknown }
    const msg = typeof message === 'string' ? message : ''
    if (/taking longer than expected to become active|endpoint.*(is )?(not ready|starting|suspended)|Connection terminated|timeout expired|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(msg)) return true
    if (typeof code === 'string' && ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', '57P03', '08006', '08001'].includes(code)) return true
  }
  return false
}

/** Độ chờ trước lần thử thứ `n` (bắt đầu từ 1): 1, 2, 4, 8, 8… giây. */
export function retryDelayMs(n: number): number {
  return Math.min(8000, 1000 * 2 ** (n - 1))
}

/** Chạy `run`, gặp lỗi tạm thời thì chờ rồi thử lại, tối đa khoảng `budgetMs` tổng thời gian chờ. */
export async function withDbRetry<T>(run: () => Promise<T>, budgetMs = 90_000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  let waited = 0
  for (let n = 1; ; n++) {
    try {
      return await run()
    } catch (e) {
      const wait = retryDelayMs(n)
      if (!isTransientDbError(e) || waited + wait > budgetMs) throw e
      console.warn(`postgres chưa sẵn sàng (lần ${n}), thử lại sau ${wait / 1000} s:`, (e as Error).message)
      waited += wait
      await sleep(wait)
    }
  }
}
