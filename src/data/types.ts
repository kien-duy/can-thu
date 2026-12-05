/**
 * Cửa vào dữ liệu duy nhất. Game chỉ biết interface này; bản gọi server (server/app.ts) và bản lưu
 * trên máy đều cài cùng một interface.
 */
export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'storm' | 'fog'

export interface Weather {
  kind: WeatherKind
  tempC: number
  windMs: number
  waterTempC: number
  /**
   * Ngày mưa lũ mùa nước (chỉ hồ có `flood` trong content/locations.json, Sông Amazon; src/sim/world.ts weatherFor).
   * Trời vẫn là 'rain' (cảnh, icon dùng lại mưa); sim đọc cờ này: cá to vào bờ, nhiều huyền thoại hơn, nước đục.
   */
  flood?: true
}

export interface SessionRecord {
  id: string
  locationId: string
  kind: 'paid_shift' | 'free'
  ticketCoins: number
  startedAt: number
  plannedEndAt?: number
  weather: Weather
}

export type SessionOutcome = 'sold' | 'released' | 'mixed' | 'abandoned'

export interface CatchRecord {
  id: string
  sessionId: string
  speciesId: string
  locationId: string
  weightG: number
  caughtAt: number
  localHour: number
  weatherKind: WeatherKind
  waterTempC?: number
  depthCm?: number
  bait: Record<string, unknown>
  rig: Record<string, unknown>
  /** stolen: kẻ trộm cá lấy mất khỏi thùng giữa ca (sim/thieves.ts); vẫn tính là đã câu được trong sổ tay */
  fate: 'kept' | 'released' | 'sold' | 'stolen'
  /** chỗ ngồi lúc câu (server kiểm có ở địa điểm đó không) */
  seatId?: string
}

export interface HandbookEntry {
  speciesId: string
  totalCaught: number
  recordWeightG: number
  firstCaughtAt: number
  lastCaughtAt: number
  locations: string[]
  favouriteHour: number
}

export interface Sighting {
  creatureId: string
  firstLocation: string
  firstSeenAt: number
  lastSeenAt: number
  timesSeen: number
}

export interface StoredPlayer {
  version: number
  coins: number
  xp: number
  state: unknown
}

export interface Account {
  /** 'local' = không nối server (?store=local), dữ liệu chỉ ở máy này */
  mode: 'local' | 'guest' | 'linked'
  email?: string
  providers: string[]
  /** tên hiện trên bảng xếp hạng (khách có tên tự động "Cần thủ 4821") */
  displayName?: string
  /** "Ẩn tôi khỏi bảng xếp hạng" */
  hideFromBoards?: boolean
}

/** Một bản tiến độ, tóm tắt để người chơi chọn (cấp tính từ xp ở client). */
export interface SaveSummary {
  coins: number
  xp: number
  displayName?: string
  email?: string
}

/**
 * Đăng nhập Google mà Google đó đã có tài khoản, trong khi khách trên máy này đã có tiến độ: server chưa chuyển, chờ
 * người chơi chọn giữ bản nào (GET /api/auth/google/pending).
 */
export interface GooglePending {
  guest: SaveSummary
  google: SaveSummary
}

export type BoardKind = 'biggest' | 'weight' | 'species'
export type BoardPeriod = 'all' | 'week'

export interface LeaderboardQuery {
  board: BoardKind
  period: BoardPeriod
  /** bỏ trống = mọi địa điểm */
  location?: string
  /** chỉ cho bảng 'biggest'; bỏ trống = mọi loài */
  species?: string
}

export interface LeaderboardRow {
  rank: number
  /** tên hiện; không bao giờ là email */
  name: string
  /** 'biggest', 'weight': gam; 'species': số loài */
  value: number
  /** bảng 'biggest' không chọn loài: loài của con cá đó */
  speciesId?: string
  /** hàng của chính người đang xem */
  me: boolean
}

export interface Leaderboard {
  board: BoardKind
  period: BoardPeriod
  location: string | null
  species: string | null
  /** thứ Hai 00:00 giờ Việt Nam của tuần đang tính (ms) */
  weekStart: number
  /** lúc server tính bảng (bảng được giữ trong bộ nhớ đệm khoảng 30 giây) */
  updatedAt: number
  /** số người có tên trên bảng */
  total: number
  /** tối đa 20 hàng đầu */
  rows: LeaderboardRow[]
  /** hàng của mình (cả khi ở ngoài top 20); null = chưa có cá hợp lệ, hoặc đang ẩn */
  me: LeaderboardRow | null
  /** mình đang chọn ẩn khỏi bảng */
  hidden: boolean
  /** mất mạng: đây là bảng đã tải lần trước, lúc fetchedAt (do hàng đợi offline giữ lại) */
  offline?: { fetchedAt: number }
}

/** Khoá của một bảng (để lưu bảng đã tải lần trước). */
export function boardKey(q: LeaderboardQuery): string {
  return [q.board, q.period, q.location ?? '', q.board === 'biggest' ? (q.species ?? '') : ''].join('|')
}

/** Bản lưu trên máy (?store=local) không có bảng xếp hạng thật. */
export class NeedsServerError extends Error {
  readonly code = 'needs_server'
  constructor() {
    super('Bảng xếp hạng cần kết nối server. Bản này đang lưu trên máy (?store=local).')
  }
}

/** Bản lưu trên máy (?store=local) không liên kết được tài khoản. */
export class LocalOnlyError extends Error {
  readonly code = 'local_only'
  constructor() {
    super('Bản này đang lưu trên máy (?store=local) nên chưa liên kết được tài khoản.')
  }
}

export interface ProfilePatch {
  displayName?: string
  hideFromBoards?: boolean
}

export interface GameRepository {
  readonly kind: 'local' | 'server'
  /** Tạo khách nếu chưa có phiên. */
  init(): Promise<void>
  loadPlayer(): Promise<StoredPlayer | null>
  /** Trả về version mới, hoặc -1 nếu trên server đã có bản mới hơn (máy khác vừa lưu). */
  savePlayer(expectedVersion: number, p: Omit<StoredPlayer, 'version'>): Promise<number>
  openSession(): Promise<SessionRecord | null>
  startSession(s: SessionRecord): Promise<void>
  endSession(id: string, endedAt: number, outcome: SessionOutcome, earnedCoins: number): Promise<void>
  recordCatch(c: CatchRecord): Promise<void>
  setCatchFate(id: string, fate: CatchRecord['fate']): Promise<void>
  handbook(): Promise<HandbookEntry[]>
  recentCatches(limit: number): Promise<CatchRecord[]>
  recordSighting(creatureId: string, locationId: string, seenAt: number): Promise<void>
  sightings(): Promise<Sighting[]>
  account(): Promise<Account>
  /** Server có bật đăng nhập Google không. */
  authConfig(): Promise<{ google: boolean }>
  /** Mã các món server cấp quyền sở hữu (món trả tiền thật, cấp tay); bản lưu trên máy (?store=local) không có. */
  entitlements(): Promise<string[]>
  /**
   * Chuyển trình duyệt sang Google (cách đăng nhập duy nhất ngoài khách). Quay về thì: Google chưa có ai thì khách
   * thành tài khoản, mọi thứ giữ nguyên; Google đã có tài khoản (máy khác) thì đăng nhập vào đó, khách trên máy này bị bỏ.
   * `returnTo`: đường tới bảng để quay về (src/game/route.ts, vd. "shop/looks"); bỏ trống = bảng đang mở (phần # của URL).
   */
  linkGoogle(returnTo?: string): Promise<void>
  /** Quay về với ?google=conflict: hai bản để người chơi chọn; không có lời chờ nào (hết hạn, đã chọn) thì null. */
  googlePending(): Promise<GooglePending | null>
  /** Chọn sau ?google=conflict: 'google' = bỏ khách trên máy này, sang tài khoản Google; 'guest' = giữ khách, không liên kết. */
  resolveGoogle(choice: 'google' | 'guest'): Promise<void>
  logout(): Promise<void>
  deleteAccount(): Promise<void>
  /** Bảng xếp hạng thật (chỉ có khi nối server; bản lưu trên máy báo lỗi 'needs_server'). */
  leaderboard(q: LeaderboardQuery): Promise<Leaderboard>
  /** Đổi tên hiện, bật tắt "Ẩn tôi khỏi bảng xếp hạng". */
  updateProfile(p: ProfilePatch): Promise<Account>
}

/** Tổng hợp sổ tay theo loài. Cùng nghĩa với handbook() trong server/game.ts. */
export function aggregateHandbook(catches: readonly CatchRecord[]): HandbookEntry[] {
  const by = new Map<string, CatchRecord[]>()
  for (const c of catches) by.set(c.speciesId, [...(by.get(c.speciesId) ?? []), c])
  return [...by.entries()].map(([speciesId, cs]) => {
    const hours = new Map<number, number>()
    for (const c of cs) hours.set(c.localHour, (hours.get(c.localHour) ?? 0) + 1)
    // mode(): giờ xuất hiện nhiều nhất; hoà thì lấy giờ nhỏ hơn (giống "order by" trong SQL)
    const favouriteHour = [...hours.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]
    return {
      speciesId,
      totalCaught: cs.length,
      recordWeightG: Math.max(...cs.map((c) => c.weightG)),
      firstCaughtAt: Math.min(...cs.map((c) => c.caughtAt)),
      lastCaughtAt: Math.max(...cs.map((c) => c.caughtAt)),
      locations: [...new Set(cs.map((c) => c.locationId))].sort(),
      favouriteHour,
    }
  })
}

/** Gộp sổ tay từ server với những con cá còn nằm trong hàng đợi offline. */
export function mergeHandbook(a: readonly HandbookEntry[], b: readonly HandbookEntry[]): HandbookEntry[] {
  const out = new Map(a.map((e) => [e.speciesId, { ...e }]))
  for (const e of b) {
    const x = out.get(e.speciesId)
    if (!x) {
      out.set(e.speciesId, { ...e })
      continue
    }
    out.set(e.speciesId, {
      speciesId: e.speciesId,
      totalCaught: x.totalCaught + e.totalCaught,
      recordWeightG: Math.max(x.recordWeightG, e.recordWeightG),
      firstCaughtAt: Math.min(x.firstCaughtAt, e.firstCaughtAt),
      lastCaughtAt: Math.max(x.lastCaughtAt, e.lastCaughtAt),
      locations: [...new Set([...x.locations, ...e.locations])].sort(),
      favouriteHour: x.totalCaught >= e.totalCaught ? x.favouriteHour : e.favouriteHour,
    })
  }
  return [...out.values()]
}
