import { ApiError } from './api'
import {
  aggregateHandbook,
  boardKey,
  type CatchRecord,
  type GameRepository,
  type Leaderboard,
  type LeaderboardQuery,
  mergeHandbook,
  type ProfilePatch,
  type SessionOutcome,
  type SessionRecord,
  type StoredPlayer,
} from './types'

/** Giữ lại vài bảng xếp hạng đã tải để mất mạng vẫn xem được (kèm giờ tải). */
const BOARDS_KEY = 'can-thu:boards:v1'
const BOARDS_KEEP = 12
/** Bản sao tiến độ lần cuối tải hay lưu trên máy này: mất mạng lúc mở game thì chơi tiếp từ đây. */
const PLAYER_KEY = 'can-thu:player-cache:v1'
/** Ca đang mở lần cuối biết được: mất mạng lúc tải lại trang giữa ca thì vẫn vào lại đúng ca đó. */
const SESSION_KEY = 'can-thu:open-session:v1'
/** Quyền sở hữu lần cuối tải được (món trả tiền thật): mất mạng lúc mở game thì món đã mua vẫn mặc được. */
const ENTITLEMENTS_KEY = 'can-thu:entitlements:v1'

/**
 * Bản sao tiến độ trên máy. `version` = version trên server mà bản này dựa vào; `unsynced` = có thay đổi chưa lên
 * server (mất mạng, đóng tab trước khi kịp lưu). Lần mở sau nối được server thì game/sync.ts quyết giữ bản nào.
 */
export interface PlayerCache extends StoredPlayer {
  unsynced: boolean
  /** lúc ghi (ms) */
  at: number
}

/**
 * Hàng đợi ghi offline. Mọi lệnh ghi vào server đi qua đây: lưu xuống máy trước, gửi theo đúng thứ tự,
 * mất mạng thì giữ lại và gửi lại sau. Id do client sinh nên gửi lại bao nhiêu lần cũng không trùng.
 * Riêng lưu tiến độ không xếp hàng: luôn chỉ cần bản mới nhất.
 */
type Op =
  | { op: 'startSession'; s: SessionRecord }
  | { op: 'endSession'; id: string; endedAt: number; outcome: SessionOutcome; earnedCoins: number }
  | { op: 'recordCatch'; c: CatchRecord }
  | { op: 'setCatchFate'; id: string; fate: CatchRecord['fate'] }
  | { op: 'recordSighting'; creatureId: string; locationId: string; seenAt: number }

type Store = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>

export class OutboxRepository implements GameRepository {
  readonly kind
  private flushing: Promise<void> | null = null
  /** số lần gửi hỏng liên tiếp, để báo lên UI */
  failures = 0
  lastError: string | undefined

  constructor(
    private readonly inner: GameRepository,
    private readonly storage: Store = globalThis.localStorage,
    private readonly key = 'can-thu:outbox:v1',
  ) {
    this.kind = inner.kind
  }

  pending(): Op[] {
    try {
      return JSON.parse(this.storage.getItem(this.key) ?? '[]')
    } catch {
      return []
    }
  }

  private save(ops: Op[]) {
    try {
      this.storage.setItem(this.key, JSON.stringify(ops))
    } catch {
      /* đầy bộ nhớ: bỏ qua */
    }
  }

  private enqueue(op: Op) {
    this.save([...this.pending(), op])
    return this.flush()
  }

  /** Gửi hết hàng đợi theo thứ tự. Lỗi thì dừng, giữ phần còn lại cho lần sau. */
  flush(): Promise<void> {
    // .finally chạy sau khi gán: hàng đợi trống thì drain() xong ngay, đặt null bên trong drain() sẽ
    // bị phép gán ghi đè và hàng đợi kẹt mãi (lỗi cũ).
    this.flushing ??= this.drain().finally(() => {
      this.flushing = null
    })
    return this.flushing
  }

  private async drain() {
    try {
      let ops = this.pending()
      while (ops.length > 0) {
        await this.send(ops[0]!)
        ops = this.pending().slice(1)
        this.save(ops)
      }
      this.failures = 0
      this.lastError = undefined
    } catch (e) {
      this.failures++
      this.lastError = (e as Error).message ?? String(e)
    }
  }

  private send(o: Op): Promise<void> {
    switch (o.op) {
      case 'startSession':
        return this.inner.startSession(o.s)
      case 'endSession':
        return this.inner.endSession(o.id, o.endedAt, o.outcome, o.earnedCoins)
      case 'recordCatch':
        return this.inner.recordCatch(o.c)
      case 'setCatchFate':
        return this.inner.setCatchFate(o.id, o.fate)
      case 'recordSighting':
        return this.inner.recordSighting(o.creatureId, o.locationId, o.seenAt)
    }
  }

  init() {
    return this.inner.init().then(() => this.flush())
  }

  readPlayerCache(): PlayerCache | null {
    try {
      const c = JSON.parse(this.storage.getItem(PLAYER_KEY) ?? 'null') as PlayerCache | null
      return c && typeof c.version === 'number' && typeof c.coins === 'number' && typeof c.xp === 'number' ? c : null
    } catch {
      return null
    }
  }
  writePlayerCache(c: PlayerCache) {
    try {
      this.storage.setItem(PLAYER_KEY, JSON.stringify(c))
    } catch {
      /* đầy bộ nhớ: bỏ qua */
    }
  }
  clearPlayerCache() {
    try {
      this.storage.removeItem?.(PLAYER_KEY)
      this.storage.removeItem?.(SESSION_KEY)
      this.storage.removeItem?.(ENTITLEMENTS_KEY)
    } catch {
      /* bỏ qua */
    }
  }
  loadPlayer() {
    return this.inner.loadPlayer()
  }
  savePlayer(v: number, p: Omit<StoredPlayer, 'version'>) {
    return this.inner.savePlayer(v, p)
  }
  async openSession() {
    const queued = this.pending().filter((o) => o.op === 'startSession' || o.op === 'endSession')
    const last = queued.at(-1)
    if (last?.op === 'startSession') return last.s
    if (last?.op === 'endSession') return null
    try {
      const s = await this.inner.openSession()
      this.keepSession(s)
      return s
    } catch (e) {
      // mất mạng: ca đang mở lần cuối biết được trên máy này
      const kept = this.keptSession()
      if (kept !== undefined) return kept
      throw e
    }
  }
  private keepSession(s: SessionRecord | null) {
    try {
      this.storage.setItem(SESSION_KEY, JSON.stringify(s))
    } catch {
      /* bỏ qua */
    }
  }
  private keptSession(): SessionRecord | null | undefined {
    try {
      const raw = this.storage.getItem(SESSION_KEY)
      return raw === null ? undefined : (JSON.parse(raw) as SessionRecord | null)
    } catch {
      return undefined
    }
  }
  startSession(s: SessionRecord) {
    this.keepSession(s)
    return this.enqueue({ op: 'startSession', s })
  }
  endSession(id: string, endedAt: number, outcome: SessionOutcome, earnedCoins: number) {
    this.keepSession(null)
    return this.enqueue({ op: 'endSession', id, endedAt, outcome, earnedCoins })
  }
  recordCatch(c: CatchRecord) {
    return this.enqueue({ op: 'recordCatch', c })
  }
  setCatchFate(id: string, fate: CatchRecord['fate']) {
    return this.enqueue({ op: 'setCatchFate', id, fate })
  }
  private queuedCatches(): CatchRecord[] {
    return this.pending().flatMap((o) => (o.op === 'recordCatch' ? [o.c] : []))
  }
  async handbook() {
    const queued = aggregateHandbook(this.queuedCatches())
    try {
      return mergeHandbook(await this.inner.handbook(), queued)
    } catch {
      return queued
    }
  }
  async recentCatches(limit: number) {
    const queued = this.queuedCatches()
    let remote: CatchRecord[] = []
    try {
      remote = await this.inner.recentCatches(limit)
    } catch {
      /* offline */
    }
    const ids = new Set(remote.map((c) => c.id))
    return [...queued.filter((c) => !ids.has(c.id)), ...remote].sort((a, b) => b.caughtAt - a.caughtAt).slice(0, limit)
  }
  recordSighting(creatureId: string, locationId: string, seenAt: number) {
    return this.enqueue({ op: 'recordSighting', creatureId, locationId, seenAt })
  }
  async sightings() {
    const queued = this.pending().flatMap((o) => (o.op === 'recordSighting' ? [o] : []))
    let remote: Awaited<ReturnType<GameRepository['sightings']>> = []
    try {
      remote = await this.inner.sightings()
    } catch {
      /* offline */
    }
    const seen = new Set(remote.map((s) => s.creatureId))
    for (const q of queued) {
      if (seen.has(q.creatureId)) continue
      seen.add(q.creatureId)
      remote.push({ creatureId: q.creatureId, firstLocation: q.locationId, firstSeenAt: q.seenAt, lastSeenAt: q.seenAt, timesSeen: 1 })
    }
    return remote
  }
  account() {
    return this.inner.account()
  }
  authConfig() {
    return this.inner.authConfig()
  }
  /**
   * Quyền sở hữu trên server; tải được thì nhớ lại. Mất mạng thì dùng bản nhớ lần trước (chỉ là bản sao để mặc món đã
   * mua; server vẫn tự lọc khi lưu), chưa có thì ném lỗi như thường.
   */
  async entitlements() {
    try {
      const list = await this.inner.entitlements()
      try {
        this.storage.setItem(ENTITLEMENTS_KEY, JSON.stringify(list))
      } catch {
        /* đầy bộ nhớ: bỏ qua */
      }
      return list
    } catch (e) {
      const kept = this.keptEntitlements()
      if (kept) return kept
      throw e
    }
  }
  /** Quyền sở hữu nhớ lần trước, hoặc null nếu chưa có (hay bản nhớ hỏng). */
  keptEntitlements(): string[] | null {
    try {
      const v = JSON.parse(this.storage.getItem(ENTITLEMENTS_KEY) ?? 'null') as unknown
      return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : null
    } catch {
      return null
    }
  }
  async linkGoogle(returnTo?: string) {
    await this.flush()
    return this.inner.linkGoogle(returnTo)
  }
  googlePending() {
    return this.inner.googlePending()
  }
  async resolveGoogle(choice: 'google' | 'guest') {
    await this.inner.resolveGoogle(choice)
    // sang tài khoản Google: hàng đợi và bản sao trên máy là của khách vừa bị xoá, không gửi sang tài khoản kia
    if (choice === 'google') {
      this.save([])
      this.clearPlayerCache()
    }
  }
  async logout() {
    await this.flush()
    await this.inner.logout()
    this.save([])
    this.clearPlayerCache()
  }
  async deleteAccount() {
    await this.inner.deleteAccount()
    this.save([])
    this.clearPlayerCache()
    try {
      this.storage.setItem(BOARDS_KEY, '[]')
    } catch {
      /* bỏ qua */
    }
  }

  private savedBoards(): { key: string; at: number; board: Leaderboard }[] {
    try {
      return JSON.parse(this.storage.getItem(BOARDS_KEY) ?? '[]')
    } catch {
      return []
    }
  }

  /**
   * Gửi nốt cá còn trong hàng đợi trước (để hạng của mình đúng), rồi tải bảng. Mất mạng (hoặc server lỗi 5xx)
   * thì trả bảng đã tải lần trước, kèm `offline.fetchedAt`; chưa tải lần nào thì báo lỗi như thường.
   */
  async leaderboard(q: LeaderboardQuery): Promise<Leaderboard> {
    await this.flush()
    const key = boardKey(q)
    try {
      const board = await this.inner.leaderboard(q)
      const keep = [{ key, at: Date.now(), board }, ...this.savedBoards().filter((b) => b.key !== key)].slice(0, BOARDS_KEEP)
      try {
        this.storage.setItem(BOARDS_KEY, JSON.stringify(keep))
      } catch {
        /* đầy bộ nhớ: bỏ qua */
      }
      return board
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) throw e
      const saved = this.savedBoards().find((b) => b.key === key)
      if (!saved) throw e
      return { ...saved.board, offline: { fetchedAt: saved.at } }
    }
  }
  async updateProfile(p: ProfilePatch) {
    return this.inner.updateProfile(p)
  }
}
