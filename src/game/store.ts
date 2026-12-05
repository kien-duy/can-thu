import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { Alerts } from '../alerts/alerts'
import { biteAlerts } from '../alerts/plan'
import { CREATURES, type LiveBait, type Location, LOCATIONS, locationOf, rodOf, SPECIES, speciesOf, THIEVES, thiefKindOf } from '../content'
import {
  type Account,
  type CatchRecord,
  createRepository,
  type GameRepository,
  type GooglePending,
  type HandbookEntry,
  type StoredPlayer,
  OutboxRepository,
  type SessionRecord,
  type Sighting,
} from '../data'
import { type ChumMode, chumThrowM } from '../sim/chum'
import { roundAt, roundsOf } from '../sim/bite'
import type { FightState } from '../sim/fight'
import { floatSpotM, type GameConfig, type GameEvent, type GameState, initialState, reduce, waitStatus } from '../sim/game'
import { catchRarity, isTrophy } from '../sim/rarity'
import { createRng } from '../sim/rng'
import { fightWear } from '../sim/wear'
import { nextVisit, type Visit } from '../sim/wildlife'
import * as T from '../sim/thieves'
import { seatedLocation, seatOf, seatWaterTempC } from '../sim/seat'
import { localHour, weatherFor } from '../sim/world'
import { GAME_HOUR_MS, TIME_SCALE } from '../sim/speed'
import { countResult, emptyStats, parseStats, type ShiftStats } from './shiftStats'
import * as A from './achievements'
import { prefersReducedMotion } from './cameraView'
import { applyEntitlements, cosmeticOf, equipCosmetic, type TryOn } from './cosmetics'
import * as N from './neighbours'
import { type TrayRecipe, type TrayRecipeInput, trayRecipeOf } from './recipes'
import { advanceQuests, bowlRecipeId, dailyQuests, type Quest, type QuestEvent } from './quests'
import * as K from './keepnet'
import { biteMulsOf, dayKey } from './news'
import * as P from './player'
import { reconcile, type Snapshot } from './sync'
import { errorCode, errorText, isLang, kg as kgText, kgNum, nm, setLang, t as tr, tc, ticketLength, xu as xuText } from '../i18n'
import { deviceDefaults, parsePrefs, type Prefs, readDevice } from './prefs'
import { noteFightStart, noteShiftStart, setTips, useTips } from './tips'
import { type VisitorWhere, whereOf } from './visitorWhere'
import { rodNote } from './lakeFit'
import { ScreenAwake, wantAwake } from './wakeLock'
import { closePip, openPip, pipSupported, setAutoPip } from './pip'
import type { ShopTab, TrayTab } from './route'

/** cặp hồ + cần đã nhắc "cần không hợp" lúc vào ca (nhắc một lần mỗi cặp trong lần mở game này) */
const rodNoted = new Set<string>()

const params = new URLSearchParams(location.search)
/** `?fast=1`: thu nhỏ thời gian (để test, để thử nhanh): 1 "giờ" vé = 60 giây. `?seed=n`: lượt câu tái hiện được. */
const FAST = params.get('fast') === '1'
const SEED = Number(params.get('seed') ?? Math.floor(Math.random() * 2 ** 31))
/** Một giờ vé dài bao lâu (ms thật): bình thường GAME_HOUR_MS (game nhanh gấp GAME_SPEED, sim/speed.ts). */
const HOUR_MS = FAST ? 60_000 : GAME_HOUR_MS
/** `?lang=vi|en`: ép ngôn ngữ cho lần mở này (e2e, chụp ảnh), không ghi đè lựa chọn đã lưu. */
const URL_LANG = params.get('lang')

/** Cài đặt lúc mở: bản đã lưu thắng, rồi mặc định theo máy (ngôn ngữ theo navigator.language); `?lang=` thắng cả hai. */
function initialPrefs(): Prefs {
  const p = parsePrefs(readJson<unknown>('can-thu:prefs'), deviceDefaults(readDevice()))
  const prefs = isLang(URL_LANG) ? { ...p, lang: URL_LANG } : p
  setLang(prefs.lang)
  return prefs
}

export type ViewMode = '3d' | 'office'
export type Panel = 'handbook' | 'tray' | 'shop' | 'account' | 'quests' | 'achievements' | 'settings' | 'map' | 'leaderboard' | 'help' | 'news' | null
export type { FightStyle, Prefs, Quality, SceneKind } from './prefs'

/** Một lời của hàng xóm (hoặc chủ quán) trong bong bóng thoại. Không đọc qua vùng aria-live. */
export interface ChatMsg {
  id: number
  who: string
  text: string
  at: number
}

/** Hình bên trái thông báo: sinh vật, cúp thành tích, nhiệm vụ; không ghi thì theo tone (lỗi: dấu chấm than, còn lại: chữ i). */
export type ToastIcon = 'creature' | 'trophy' | 'quest'

export interface Toast {
  id: number
  /** câu đầy đủ: trình đọc màn hình đọc câu này */
  text: string
  /** 'ach' = mở thành tích (viền vàng) */
  tone?: 'ok' | 'error' | 'ach'
  /** chữ ngắn hiện trên màn hình (có hình đi kèm nói thay phần còn lại); không có thì hiện `text` */
  short?: string
  icon?: ToastIcon
  /** nút trong thông báo (vd. "Mở cửa hàng", "Dùng ngay", "Thử lại"); bấm thì làm việc đó và đóng thông báo */
  action?: ToastAction
  /** giữ tới khi người chơi bấm × (mặc định: thông báo lỗi) */
  sticky?: boolean
}

export interface ToastAction {
  label: string
  run: () => void
}

/** Thẻ "Câu được!" (src/ui/CatchCard.tsx): con cá vừa vớt lên; id đổi mỗi con. */
export interface CatchCard {
  id: number
  speciesId: string
  weightG: number
  /** lần đầu câu được loài này (trang mới trong sổ tay) */
  isNew: boolean
  /** nặng hơn kỷ lục cũ của loài này */
  isRecord: boolean
  /** vừa lên cấp này (không lên cấp thì không có) */
  levelUp?: number
  /** id con cá trong rọng (CatchRecord.id), để "Làm mồi" lấy đúng con */
  catchId?: string
  /** đã đem con này làm mồi (Sông Amazon: cá mồi sống) */
  baited?: true
}

interface Store {
  cfg: GameConfig
  game: GameState
  now: number
  view: ViewMode
  repo: GameRepository
  repoError?: string
  /** lần lưu tiến độ gần nhất hỏng (mất mạng, server lỗi): HUD báo "Chưa lưu được", lưu được thì về false */
  saveFailed: boolean
  /**
   * Tiến độ đang chơi lấy từ đâu. 'repo': đã tải từ server (hay bản lưu trên máy ở ?store=local). 'cache': mất mạng
   * lúc mở game, chơi tiếp từ bản sao trên máy (data/outbox.ts), có mạng lại thì gộp (game/sync.ts). 'none': mất mạng
   * mà máy chưa có bản sao: người chơi mặc định chỉ để câu thử, không lưu lên server, không cho mua đồ.
   */
  playerSource: 'repo' | 'cache' | 'none'
  booted: boolean
  player: P.PlayerState
  playerVersion: number
  session?: SessionRecord
  keepnet: CatchRecord[]
  /** ca đã hết giờ (hoặc người chơi kết thúc sớm): đang hiện bảng tổng kết */
  shiftOver: boolean
  /** lượt cá cắn, giật dính, lỡ trong ca đang câu (cho bảng hết ca) */
  shiftStats: ShiftStats
  handbook: HandbookEntry[]
  journal: CatchRecord[]
  /** bảng đang mở (trên cùng) */
  panel: Panel
  /**
   * Các bảng nằm dưới bảng đang mở (mở từ trong một bảng khác, vd. Chuẩn bị → "Mua thêm" mở Cửa hàng): đóng bảng trên
   * cùng (nút Đóng, Esc, nút Back của trình duyệt) thì về bảng ngay dưới. Thấp nhất ở đầu.
   */
  panelStack: Exclude<Panel, null>[]
  /**
   * Đóng màn chọn hồ mà chưa vào ca, chỉ để xem đồ nghề, sổ tay, nhiệm vụ, cửa hàng, bảng xếp hạng (góp ý 2026-12-04:
   * trước đây muốn xem phải mua vé). Không lưu: mở game lại vẫn hiện màn chọn hồ. Vào ca thì tự tắt.
   */
  browsing: boolean
  /**
   * Bài mồi chọn sẵn khi mở Chuẩn bị bằng openTrayWithRecipe (bảng Chuẩn bị đọc rồi xoá); `id` đổi mỗi lần gọi để
   * gọi lại cùng bài vẫn chọn lại. null = mở tab Mồi mà không chọn bài nào (id bài lạ).
   */
  trayRecipe?: { id: number; pick: TrayRecipe | null }
  /**
   * Bài mồi vừa được yêu cầu trộn (nút "Trộn bài này" ở bảng Nhiệm vụ), cho khay Chuẩn bị đọc: mở tab Mồi và
   * làm nổi bài này. `at` đổi mỗi lần bấm để bấm lại cùng bài vẫn nhận ra. Khay đọc xong thì gọi clearRecipeRequest.
   */
  recipeRequest?: { recipeId: string; at: number }
  /**
   * Thẻ đang chọn ở Cửa hàng, Chuẩn bị: openShop(tab) hay đường dẫn (#shop/looks) chọn sẵn, bảng ghi lại khi đổi thẻ (để
   * quay lại từ bảng trên vẫn đúng thẻ, URL theo đúng thẻ). Bảng đóng hẳn (không còn trong ngăn bảng) thì xoá: lần mở sau
   * về thẻ mặc định.
   */
  shopTab?: ShopTab
  trayTab?: TrayTab
  account?: Account
  notifyPrompt: boolean
  toasts: Toast[]
  /** lời báo thành tích mới cho vùng đọc ẩn (data-testid="announce"); id đổi mỗi lần có lời mới */
  unlockSay?: { id: number; text: string }
  catchCard?: CatchCard
  /** service worker đã tải bản mới, đang chờ: gọi để kích hoạt và tải lại trang (src/pwa/register.ts) */
  updateReady?: () => void
  alerts: Alerts
  prefs: Prefs
  sightings: Sighting[]
  /** sinh vật đang ghé (đang hiện trong cảnh) và lượt ghé kế tiếp */
  visitor?: Visit
  nextVisit?: Visit | null
  visits: number
  /** lời hàng xóm đang hiện (bong bóng) và vài lời gần nhất (xem lại ở sơ đồ hồ) */
  chat?: ChatMsg
  chatLog: ChatMsg[]
  /** kẻ trộm cá đang trong cảnh (sim/thieves.ts): đang tới, đang chạy, đang tha cá đi */
  thieves: T.ThiefRun[]
  /** đợt kẻ trộm kế tiếp; undefined = chưa hẹn (thùng chưa có cá, hoặc đợt đang diễn ra) */
  thiefWave?: T.Wave
  /** đợt đang diễn ra (thứ tự đợt), chưa tổng kết */
  thiefActive?: number
  /** số con của đợt kế tiếp (leo thang sau mỗi lần trộm được) và số đợt đã có trong ca */
  thiefSize: number
  thiefWaves: number
  /** cửa sổ nổi (game/pip.ts, ui/PipView.tsx) đang mở */
  pipOpen: boolean
  /**
   * Món đồ trang trí đang thử ở Cửa hàng (nút "Thử"): ghi đè hình trong lookOf(player, tryOn). Chỉ sống trong phiên,
   * không nằm trong player nên không bao giờ được lưu; rời Cửa hàng thì bỏ.
   */
  tryOn: TryOn | null
  setTryOn(t: TryOn | null): void
  /**
   * Mã các món server cấp quyền sở hữu (GET /api/entitlements; mất mạng thì bản nhớ lần trước). Món trả tiền thật chỉ
   * nằm trong túi khi có ở đây (game/cosmetics.ts applyEntitlements, áp mỗi khi player hay danh sách này đổi).
   */
  entitlements: string[]
  /** Quay về với ?google=conflict: hai bản đang chờ người chơi chọn (ui/GoogleConflict.tsx); null = không hỏi gì. */
  googleConflict: GooglePending | null
  /** Chọn trong hộp hỏi: 'google' thì tải lại trang ở tài khoản Google (bản khách đã bị xoá), 'guest' thì giữ nguyên. */
  resolveGoogle(choice: 'google' | 'guest'): Promise<void>

  boot(): Promise<void>
  /** Nút "Thử lại" (HUD, thông báo lỗi lưu): gửi lại hàng đợi offline và lưu lại tiến độ ngay. */
  retrySync(): Promise<void>
  dispatch(e: GameEvent): void
  tick(t: number, paused?: boolean): void
  setView(v: ViewMode): void
  /**
   * Mở một bảng. Mặc định thay bảng trên cùng (vd. Nhiệm vụ → "Trộn bài này" sang Chuẩn bị, đóng là ra bờ câu);
   * `'push'`: chồng lên bảng đang mở, đóng là về bảng cũ (đi vòng một chút rồi quay lại: Chuẩn bị → Cửa hàng mua mồi,
   * Bảng xếp hạng → đổi tên ở Tài khoản). Bảng đó đã nằm dưới trong ngăn thì về thẳng nó. null: đóng hết.
   */
  openPanel(p: Panel, how?: 'replace' | 'push'): void
  /** Đóng bảng trên cùng, về bảng ngay dưới (nếu có). */
  closePanel(): void
  /** true: đóng màn chọn hồ để xem đồ (chưa vào ca); false: mở lại màn chọn hồ */
  setBrowsing(on: boolean): void
  /**
   * Mở Chuẩn bị ở tab Mồi với một bài được chọn sẵn (dòng bài đó được đánh dấu, cuộn tới; chậu tự trộn thì điền sẵn
   * số muỗng vào phần Tự trộn). Chưa trộn gì: người chơi tự bấm bài đó để trộn (hỏi lại nếu chậu đang dùng còn nhiều).
   * Nhận id bài trong content/bait.json (vd. 'chep_thom'), đối tượng bài ({ id }), hoặc { scoops }.
   */
  openTrayWithRecipe(recipe: TrayRecipeInput): void
  /** ghi bài mồi đang yêu cầu (recipeRequest) rồi mở khay Chuẩn bị; khay chọn tab Mồi theo recipeRequest */
  requestRecipe(recipeId: string): void
  clearRecipeRequest(): void
  /** mở Cửa hàng ở một thẻ (vd. 'bait' = Nguyên liệu mồi khi thiếu nguyên liệu trộn bài) */
  openShop(tab: 'gear' | 'bait' | 'looks'): void
  /**
   * Hiện một thông báo. Lỗi giữ tới khi người chơi đóng (×); thông báo có nút tự tắt chậm hơn và không tắt khi nút
   * đang được focus hay trỏ chuột; còn lại tự tắt sau TOAST_MS. Cùng chữ với một thông báo đang hiện thì thay chỗ.
   * `sticky: false` cho lỗi kiểu sự kiện trong ca (kẻ trộm tới, cá bị nuốt): tự tắt như thường.
   */
  toast(text: string, tone?: Toast['tone'], more?: Pick<Toast, 'short' | 'icon' | 'action' | 'sticky'>): void
  dismissToast(id: number): void
  /** áp một thao tác lên tiến độ; lỗi thì báo bằng toast. Trả về true nếu thành công. */
  apply(op: (p: P.PlayerState) => P.Op | P.PlayerState): boolean
  /** free: chủ hồ cho ghi sổ (khi hết xu), để người chơi không bị kẹt */
  startShift(locationId: string, hours: number | null, free?: boolean): Promise<void>
  /** xả mồi: 'bottom' = ổ đáy (mặc định), 'column' = cột lửng */
  throwChum(mode?: ChumMode): void
  setPrefs(p: Partial<Prefs>): void
  claimQuest(q: Quest): void
  /**
   * Đem con cá trên thẻ "Câu được!" làm mồi (mồi sống có `fromCatch`, Sông Amazon): con cá rời rọng, ghi số phận
   * 'released' (không bán, không lấy kinh nghiệm thả), cộng một lần móc cá mồi sống và chọn luôn mồi đó.
   */
  catchToBait(): void
  questsNow(): Quest[]
  endShiftEarly(): void
  /**
   * Quay lại câu từ tờ "Hết ca" (lỡ bấm "Kết thúc ca sớm"): chỉ khi vé còn giờ, hoặc ca không có giờ hết (ca tự do).
   * Rọng, số liệu ca giữ nguyên: mở tờ tổng kết chưa ghi bán hay thả con nào (finishShift mới ghi).
   */
  resumeShift(): void
  /**
   * Chốt rọng lúc hết ca: 'sell' = bán hết, 'release' = thả hết, hoặc từng con (id cá → 'sell' | 'release'; con
   * không có trong bảng thì bán). Loài Sách Đỏ luôn thả.
   */
  finishShift(choice: 'sell' | 'release' | Readonly<Record<string, K.Fate>>): Promise<void>
  enableNotifications(): Promise<void>
  dismissNotifyPrompt(): void
  refreshAccount(): Promise<void>
  refreshJournal(): Promise<void>
  /** đổi chỗ ngồi ở hồ đang câu; chỉ khi đã nhấc cần và chỗ đó không có ai */
  changeSeat(seatId: string): boolean
  /** mua đồ ăn uống ở quán nước (chỉ để vui) */
  buySnack(itemId: string): boolean
  /** hỏi chuyện một hàng xóm (người chơi bấm, nên trả lời ngay) */
  askNpc(npcId: string): void
  sayNpc(who: string, text: string): void
  /** Đuổi một kẻ trộm (con gần lấy cá nhất). Trả về false nếu không có con nào để đuổi. */
  chaseThief(): boolean
  /** Mở cửa sổ nổi (gọi trong cử chỉ người dùng); đang mở thì đóng. */
  togglePip(): Promise<void>
}

const location0 = LOCATIONS[0]!
let toastId = 0
let trayRecipeId = 0
let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useGame: UseBoundStore<StoreApi<Store>> = create<Store>((set, get) => ({
  cfg: { location: location0, species: SPECIES, seed: SEED, timeScale: FAST ? 0.08 : TIME_SCALE },
  game: initialState(Date.now()),
  now: Date.now(),
  view: (readPref('can-thu:view') as ViewMode | null) ?? '3d',
  repo: createRepository(),
  booted: false,
  saveFailed: false,
  playerSource: 'none',
  player: P.newPlayer(),
  playerVersion: 0,
  keepnet: [],
  shiftOver: false,
  shiftStats: emptyStats(),
  handbook: [],
  journal: [],
  panel: null,
  panelStack: [],
  browsing: false,
  notifyPrompt: false,
  toasts: [],
  alerts: new Alerts(() => nm(useGame.getState().cfg.location)),
  prefs: initialPrefs(),
  sightings: [],
  visits: 0,
  chatLog: [],
  thieves: [],
  thiefSize: 1,
  thiefWaves: 0,
  pipOpen: false,
  tryOn: null,
  setTryOn(tryOn) {
    set({ tryOn })
  },
  entitlements: [],
  googleConflict: null,
  async resolveGoogle(choice) {
    try {
      await get().repo.resolveGoogle(choice)
    } catch (e) {
      // hết hạn (để quá 10 phút, đã chọn ở tab khác): đóng hộp hỏi, khách vẫn nguyên
      if (errorCode(e) === 'no_pending') set({ googleConflict: null })
      return void get().toast(errText(e), 'error')
    }
    if (choice === 'guest') {
      set({ googleConflict: null })
      return void get().toast(tr('store.googleKept'))
    }
    // tải lại ở phiên Google: mọi thứ (tiến độ, ca, sổ tay) đọc lại từ đầu; báo bản khách đã bỏ (boot, ?google=switched)
    location.replace(`${location.pathname}?google=switched${location.hash}`)
  },

  async boot() {
    const { repo } = get()
    const outbox = repo instanceof OutboxRepository ? repo : null
    // quay về từ Google đăng nhập: có thể đã sang tài khoản khác, bản sao trên máy là của tài khoản cũ
    const back = new URLSearchParams(location.search).get('google')
    if (back === 'signed_in' || back === 'switched') outbox?.clearPlayerCache()
    const cached = outbox?.readPlayerCache() ?? null
    // quyền sở hữu trước bản lưu: nạp bản lưu khi chưa có quyền thì món đã mua bị coi là không có, thôi dùng
    set({ entitlements: outbox?.keptEntitlements() ?? [] })
    let reached = false
    try {
      await repo.init()
      // quyền sở hữu tải hỏng thì giữ bản nhớ lần trước, không coi là mất mạng (server vẫn tự lọc khi lưu)
      const [stored, ents] = await Promise.all([repo.loadPlayer(), repo.entitlements().catch(() => get().entitlements)])
      set({ entitlements: ents })
      reached = true
      set({ playerSource: 'repo' })
      if (cached?.unsynced) {
        // lần trước trên máy này còn tiến độ chưa lên server (mất mạng, đóng tab trước khi kịp lưu): gộp theo game/sync.ts
        set({ player: fromStored(cached), playerVersion: cached.version })
        unsynced = true
        await settle(stored)
      } else if (stored) adopt(stored)
    } catch (e) {
      const why = errText(e)
      if (reached) set({ saveFailed: unsynced, repoError: tr('store.progressSaveFail', { why }) })
      else if (cached) {
        // mất mạng lúc mở game: chơi tiếp từ bản sao trên máy, có mạng lại thì gộp (reconnect)
        set({ player: fromStored(cached), playerVersion: cached.version, playerSource: 'cache', repoError: tr('store.offlineCache') })
        unsynced = cached.unsynced
      } else {
        // chưa có bản sao nào: người chơi mặc định chỉ để câu thử, không lưu, không cho mua đồ (apply)
        set({ playerSource: 'none', repoError: tr('store.noServer', { why }) })
      }
    }
    try {
      // tải cùng lúc rồi đặt một lần, cùng lúc với booted: đặt ca trước rồi mới đi tải tiếp thì cảnh 3D của hồ dựng
      // xong (vài giây trên máy yếu) mới gửi được yêu cầu kế, mở game chậm theo
      const [open, handbook, sightings] = await Promise.all([repo.openSession(), repo.handbook(), repo.sightings()])
      const recent = open ? await repo.recentCatches(200) : []
      set({
        handbook,
        sightings,
        ...(open && {
          session: open,
          cfg: { ...get().cfg, location: seatedFor(get().player, open.locationId) },
          keepnet: recent.filter((c) => c.sessionId === open.id && c.fate === 'kept').reverse(),
          shiftStats: parseStats(readPref(STATS_KEY), open.id) ?? emptyStats(),
        }),
      })
      // bản lưu cũ (trước khi có thành tích): mở lại các bậc suy ra được từ sổ tay, báo gộp một lần
      checkAchievements('boot')
    } catch (e) {
      if (get().playerSource === 'repo') set({ repoError: tr('store.shiftLoadFail', { why: errText(e) }) })
    }
    set({ booted: true })
    void get().refreshAccount()
    // quay về từ Google (server/app.ts chuyển hướng về /?google=...)
    const google = new URLSearchParams(location.search).get('google')
    if (google) {
      const { toast } = get()
      // huỷ ở trang Google là ý người chơi: báo nhẹ, không phải lỗi; lỗi thật có nút Thử lại (về lại trang Google)
      const retry = { label: tr('hud.retry'), run: () => void get().repo.linkGoogle().catch((e: unknown) => get().toast(errText(e), 'error')) }
      if (google === 'linked') toast(tr('store.googleLinked'))
      else if (google === 'signed_in') toast(tr('store.googleIn'))
      else if (google === 'switched') toast(tr('store.googleSwitched'))
      else if (google === 'conflict') {
        // Google đã có tài khoản, khách trên máy này có tiến độ: server chưa xoá gì, hỏi giữ bản nào
        void repo
          .googlePending()
          .then((p) => (p ? set({ googleConflict: p }) : toast(tr('apierr.no_pending'), 'error')))
          .catch((e: unknown) => toast(errText(e), 'error'))
      }
      else if (google === 'cancelled') toast(tr('store.googleCancelled'))
      else if (google === 'off') toast(tr('store.googleOff'), 'error')
      else toast(tr(google === 'expired' ? 'store.googleExpired' : 'store.googleFail'), 'error', { action: retry })
      // giữ phần #... (đường tới bảng đang đứng trước khi sang Google, src/ui/router.ts mở lại)
      history.replaceState(null, '', location.pathname + location.hash)
    }
    if (repo instanceof OutboxRepository) {
      // có mạng lại, và cứ 30 s: gửi hàng đợi, lưu lại tiến độ nếu lần trước hỏng
      addEventListener('online', () => void get().retrySync())
      setInterval(() => void (repo.pending().length > 0 || get().saveFailed || get().playerSource !== 'repo' ? get().retrySync() : undefined), 30_000)
    }
  },

  async retrySync() {
    const { repo } = get()
    // mở game lúc mất mạng: nối lại, tải tiến độ trên server rồi gộp (gửi luôn hàng đợi)
    if (get().playerSource !== 'repo') return void (await reconnect())
    if (repo instanceof OutboxRepository) await repo.flush()
    if (get().saveFailed || saveTimer) {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = undefined
      await savePlayer()
    }
    syncRepoError()
  },

  dispatch(e) {
    const { cfg, game, alerts, player, session } = get()
    if (e.type === 'charge' || e.type === 'strike' || e.type === 'reel') alerts.unlockAudio()
    if (e.type === 'charge' && (!session || get().shiftOver)) return
    // bóng cây ở chỗ ngồi làm nước mát hơn lúc trưa nắng
    const water = session ? seatWaterTempC(seatOf(locationOf(session.locationId), player.seats[session.locationId]), session.weather.waterTempC, e.type === 'release' ? e.hour : 12, session.weather.kind) : 27
    // tin chợ cá của ngày mở ca (game/news.ts): có tin "mùa chép béo" thì chép cắn nhiều hơn chút
    const ev: GameEvent = e.type === 'release' ? { ...e, setup: P.setupFor(player, cfg.location, water, e.t, session?.weather.kind, session ? biteMulsOf(dayKey(session.startedAt)) : undefined, session?.weather.flood) } : e
    const next = reduce(cfg, game, ev)
    if (next === game) return
    set({ game: next, now: e.t })
    onTransition(game, next)
  },

  tick(t, paused) {
    const { cfg, game, session, shiftOver } = get()
    const next = reduce(cfg, game, { type: 'tick', t, paused })
    set({ game: next, now: t })
    if (next.phase !== game.phase) onTransition(game, next)
    // hết giờ ca: đợi xong trận kéo đang dở rồi mới tổng kết
    const busy = next.phase === 'fighting' || next.phase === 'landable'
    if (session?.plannedEndAt && t >= session.plannedEndAt && !shiftOver && !busy) {
      set({ shiftOver: true })
      get().alerts.clear()
    }
    if (session && !shiftOver) {
      tickWildlife(t)
      tickNeighbours(t)
      tickThieves(t)
    }
  },

  setView(v) {
    writePref('can-thu:view', v)
    set({ view: v })
  },

  requestRecipe(recipeId) {
    // Nút "Trộn bài này" ở Nhiệm vụ: mở Chuẩn bị ở tab Mồi với đúng bài này được chọn sẵn (người chơi tự bấm trộn,
    // vẫn được hỏi lại nếu chậu đang dùng còn nhiều). recipeRequest giữ lại để biết bài nào vừa được yêu cầu.
    set({ recipeRequest: { recipeId, at: Date.now() } })
    get().openTrayWithRecipe(recipeId)
  },

  clearRecipeRequest() {
    set({ recipeRequest: undefined })
  },

  openShop(tab) {
    set({ shopTab: tab })
    // mua thêm giữa chừng (Chuẩn bị, Nhiệm vụ...): đóng Cửa hàng là về bảng đang dở
    get().openPanel('shop', 'push')
  },

  setBrowsing(on) {
    set({ browsing: on })
  },

  openPanel(p, how = 'replace') {
    const { panel, panelStack } = get()
    if (p === panel) return
    let stack: Exclude<Panel, null>[] = []
    if (p !== null && panel !== null) {
      const i = panelStack.indexOf(p)
      stack = i >= 0 ? panelStack.slice(0, i) : how === 'push' ? [...panelStack, panel] : panelStack
    }
    showPanel(p, stack)
  },

  closePanel() {
    const { panel, panelStack } = get()
    if (panel === null) return
    showPanel(panelStack.at(-1) ?? null, panelStack.slice(0, -1))
  },

  openTrayWithRecipe(recipe) {
    get().openPanel('tray')
    set({ trayRecipe: { id: ++trayRecipeId, pick: trayRecipeOf(recipe) }, trayTab: 'bait' })
  },

  toast(text, tone = 'ok', more) {
    const id = ++toastId
    const sticky = more?.sticky ?? tone === 'error'
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-3), { id, text, tone, ...more, sticky }] }))
    if (sticky) return
    // có nút: để lâu hơn cho kịp bấm (cả bằng bàn phím); đang focus hay trỏ chuột vào thì đợi thêm
    const expire = () => {
      const el = document.querySelector(`[data-toast-id="${id}"]`)
      if (el && (el.contains(document.activeElement) || el.matches(':hover'))) return void setTimeout(expire, 2000)
      get().dismissToast(id)
    }
    setTimeout(expire, more?.action ? TOAST_ACTION_MS : TOAST_MS)
  },

  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  },

  apply(op) {
    const r = op(get().player)
    if ('ok' in r) {
      if (!r.ok) {
        get().toast(r.error, 'error')
        return false
      }
      // chưa tải được tiến độ thật: không cho tiêu xu (mua đồ, sửa cần, mua mồi). Phí tự trừ (buộc lại thẻo) không
      // đi qua nhánh này vì trả thẳng PlayerState.
      if (get().playerSource === 'none' && r.state.coins < get().player.coins) {
        get().toast(tr('store.notLoadedBuy'), 'error')
        return false
      }
      set({ player: r.state })
    } else {
      set({ player: r })
    }
    scheduleSave()
    return true
  },

  async startShift(locationId, hours, free = false) {
    const { player, repo } = get()
    const loc = locationOf(locationId)
    if (!P.canFishAt(player, loc)) return void get().toast(tr('store.locLocked', { loc: nm(loc), n: loc.minLevel }), 'error')
    // chỗ nào có bán vé cũng phải có vé (sông, hồ núi từ 2026-12-02); ca tự do mở từ trước vẫn chơi tiếp bình thường
    if (loc.tickets.length > 0 && hours === null) return void get().toast(tr('apierr.ticket_required'), 'error')
    const paid = hours !== null && loc.tickets.length > 0
    const r: P.Op = !paid || free ? { ok: true, state: player } : P.buyTicket(player, loc, hours)
    if (!r.ok) return void get().toast(r.error, 'error')
    const now = Date.now()
    const ticket = paid ? loc.tickets.find((t) => t.hours === hours)! : undefined
    const session: SessionRecord = {
      id: crypto.randomUUID(),
      locationId: loc.id,
      kind: paid ? 'paid_shift' : 'free',
      ticketCoins: free || !ticket ? 0 : ticket.priceXu,
      startedAt: now,
      plannedEndAt: paid && hours !== null ? now + hours * HOUR_MS : undefined,
      weather: weatherFor(now, loc),
    }
    set({ player: r.state, session, browsing: false, keepnet: [], shiftOver: false, shiftStats: emptyStats(), game: initialState(now), cfg: { ...get().cfg, location: seatedFor(r.state, loc.id) }, visitor: undefined, nextVisit: undefined, chat: undefined, chatLog: [], ...NO_THIEVES })
    scheduleSave(0)
    noteShiftStart()
    try {
      await repo.startSession(session)
    } catch (e) {
      set({ repoError: tr('store.shiftSaveFail', { why: errText(e) }) })
    }
    const hello = paid ? tr('store.shiftPaid', { d: ticketLength(hours ?? 0), loc: nm(loc) }) : tr('store.shiftFree', { loc: nm(loc) })
    // cần không hợp cỡ cá của hồ: nhắc một lần cho mỗi cặp hồ + cần trong lần mở game này (game/lakeFit.ts), không chặn
    const fit = rodNote(rodOf(r.state.equipped.rod), loc)
    const key = `${loc.id}/${r.state.equipped.rod}`
    const warn = fit && !rodNoted.has(key)
    if (warn) rodNoted.add(key)
    get().toast(warn ? `${hello} ${fit}` : hello)
    // máy có cửa sổ nổi (Chrome/Edge máy tính): chỉ một lần trên máy này
    if (pipSupported() && !useTips.getState().pipTipped) {
      setTips({ pipTipped: true })
      get().toast(tr('pip.tip'), 'ok', { short: tr('pip.tipShort') })
    }
  },

  endShiftEarly() {
    const busy = get().game.phase === 'fighting' || get().game.phase === 'landable'
    if (busy) return void get().toast(tr('store.busyLeave'), 'error')
    // kẻ trộm đang tới thì bỏ đi; quay lại câu (resumeShift) thì hẹn đợt mới từ đầu
    set({ shiftOver: true, ...NO_THIEVES })
    get().alerts.clear()
    get().alerts.scheduleThieves([])
  },

  resumeShift() {
    const { session, shiftOver, game, alerts } = get()
    const now = Date.now()
    if (!session || !shiftOver || !canResumeShift(session, now)) return
    set({ shiftOver: false })
    // lượt câu còn dưới nước: hẹn lại báo động đã huỷ lúc kết thúc ca (chỉ các mốc chưa tới). Giữ màn hình sáng tự bật
    // lại (subscription ở cuối file đọc shiftOver); cá ghé, hàng xóm chạy lại trong tick.
    if ((game.phase === 'sinking' || game.phase === 'waiting') && game.bite) {
      alerts.schedule(biteAlerts(game.bite, get().cfg.location.alertStyle).filter((e) => e.at > now))
    }
  },

  async finishShift(choice) {
    const { session, keepnet, player, repo } = get()
    if (!session) return
    // bán hết / thả hết / từng con; loài Sách Đỏ luôn thả, dù chọn gì (game/keepnet.ts)
    // giá theo tin chợ cá của ngày mở ca, kể cả ca qua nửa đêm (game/news.ts)
    const day = dayKey(session.startedAt)
    const fates = typeof choice === 'string' ? K.pickAll(keepnet, choice, session.locationId, day) : choice
    const r = K.settle(keepnet, fates, session.locationId, day)
    const earned = r.earned
    const next0 = P.addXp({ ...player, coins: player.coins + earned }, r.xp)
    const outcome = keepnet.length === 0 ? 'abandoned' : r.released.length === 0 ? 'sold' : r.sold.length === 0 ? 'released' : 'mixed'
    const profit = session.kind === 'paid_shift' && r.sold.length > 0 && earned > session.ticketCoins
    const next = A.noteShift(next0, { minutes: (Date.now() - session.startedAt) / 60_000, earned, released: r.released.length, profit })
    set({ player: next, session: undefined, keepnet: [], shiftOver: false, shiftStats: emptyStats(), game: initialState(Date.now()), visitor: undefined, nextVisit: undefined, ...NO_THIEVES })
    get().alerts.scheduleThieves([])
    if (profit) questEvent({ type: 'profit_shift' })
    scheduleSave(0)
    const net = earned - session.ticketCoins
    const n = r.sold.length
    get().toast(
      outcome === 'mixed'
        ? tr('store.mixed', { sold: n, earned, released: r.released.length, xp: r.xp })
        : outcome === 'released'
          ? tr('store.released', { n: r.released.length, xp: r.xp })
          : session.kind === 'paid_shift'
            ? tr(net >= 0 ? 'store.weighedProfit' : 'store.weighedLoss', { n, earned, net: Math.abs(net) })
            : tr('store.soldDealer', { n, earned }),
      'ok',
      earned > 0 ? { action: shopAction() } : undefined,
    )
    checkAchievements()
    try {
      for (const c of r.sold) await repo.setCatchFate(c.id, 'sold')
      for (const c of r.released) await repo.setCatchFate(c.id, 'released')
      await repo.endSession(session.id, Date.now(), outcome, earned)
    } catch (e) {
      set({ repoError: tr('store.resultSaveFail', { why: errText(e) }) })
    }
  },

  throwChum(mode = 'bottom') {
    const { cfg, game } = get()
    if (game.phase !== 'ready' && game.phase !== 'result') return void get().toast(tr('store.chumLift'), 'error')
    // ổ nằm ở chỗ phao lần quăng gần nhất (đang nằm trên nước, vừa nhấc lên hay đã "Câu tiếp"); chưa quăng thì giữa tầm quăng
    const at = chumThrowM(cfg.location.castDistanceM, floatSpotM(game))
    if (get().apply((p) => P.throwChum(p, cfg.location.id, Date.now(), mode, at))) get().toast(tr(mode === 'column' ? 'store.chummedColumn' : 'store.chummed'))
  },

  setPrefs(p) {
    const prefs = { ...get().prefs, ...p }
    writePref('can-thu:prefs', JSON.stringify(prefs))
    setLang(prefs.lang)
    set({ prefs })
    get().alerts.setSound(prefs.sound)
  },

  questsNow() {
    const { player, now } = get()
    return dailyQuests(dayKey(now), P.levelOf(player.xp))
  },

  catchToBait() {
    const { catchCard: card, keepnet, session, repo } = get()
    if (!card?.catchId || card.baited || !session) return
    const rec = keepnet.find((c) => c.id === card.catchId)
    if (!rec) return
    if (!get().apply((p) => P.catchToBait(p, session.locationId, rec.weightG))) return
    set({ keepnet: keepnet.filter((c) => c !== rec), catchCard: { ...card, baited: true } })
    void repo.setCatchFate(rec.id, 'released').catch(() => undefined)
    get().toast(tr('store.catchToBait', { name: nm(speciesOf(rec.speciesId)).toLowerCase() }))
  },

  claimQuest(q) {
    if (!get().apply((p) => P.claimQuest(p, q))) return
    get().apply(A.noteQuestClaimed)
    get().toast(tr('store.claimed', { xu: q.rewardXu, xp: q.rewardXp }))
    checkAchievements()
  },

  async enableNotifications() {
    set({ notifyPrompt: false })
    get().apply((p) => ({ ...p, notifyAsked: true }))
    if (typeof Notification === 'undefined') return void get().toast(tr('store.noNotify'), 'error')
    const r = await Notification.requestPermission().catch(() => 'denied' as const)
    get().alerts.setNotify(r === 'granted')
    get().toast(r === 'granted' ? tr('store.notifyOn') : tr('store.notifyDenied'))
  },

  dismissNotifyPrompt() {
    set({ notifyPrompt: false })
    get().apply((p) => ({ ...p, notifyAsked: true }))
  },

  async refreshAccount() {
    try {
      set({ account: await get().repo.account() })
    } catch {
      /* offline */
    }
  },

  async refreshJournal() {
    try {
      set({ journal: await get().repo.recentCatches(50) })
    } catch {
      /* offline */
    }
  },

  changeSeat(seatId) {
    const { session, player, game, cfg } = get()
    if (!session) return false
    const base = locationOf(session.locationId)
    // cùng mốc thời gian với sơ đồ hồ đang hiện (mapTime), để "trống" trên sơ đồ đúng là trống khi bấm đổi chỗ
    const t = mapTime(Date.now())
    const taken = N.seatTakenBy(N.npcPlaces(base, t, P.seatIdAt(player, base), worldClock(cfg)), seatId)
    if (!get().apply((p) => P.changeSeat(p, base, seatId, game.phase, taken ? nm(taken.npc) : null))) return false
    const seat = seatOf(base, seatId)
    // chỗ phao cũ là ở chỗ ngồi cũ: sang chỗ mới thì xả mồi trước lần quăng đầu lại ra giữa tầm
    set({ cfg: { ...get().cfg, location: seatedFor(get().player, base.id) }, game: { ...get().game, lastCastM: undefined } })
    get().toast(tr('store.moved', { seat: nm(seat) }))
    return true
  },

  buySnack(itemId) {
    const ok = get().apply((p) => P.buySnack(p, itemId, Date.now()))
    const item = P.stallItemOf(itemId)
    if (ok && item) get().toast(tr('store.snack', { item: nm(item).toLowerCase(), n: item.priceXu, mood: tc(item, 'mood') }))
    return ok
  },

  askNpc(npcId) {
    const { session, cfg } = get()
    const npc = cfg.location.npcs?.find((n) => n.id === npcId)
    if (!session || !npc) return
    const line = N.npcLine(chatContext(Date.now()), hashStr(`${npcId}:${Date.now()}`))
    lastHint = line.kind
    get().sayNpc(nm(npc), line.text)
  },

  chaseThief() {
    const { thieves, session, shiftOver } = get()
    if (!session || shiftOver) return false
    const t = Date.now()
    const r = T.nextToChase(thieves, t)
    if (!r) return false
    get().alerts.unlockAudio()
    set({ thieves: thieves.map((x) => (x.id === r.id ? T.chase(x, t, THIEVES.rules, prefersReducedMotion()) : x)) })
    return true
  },

  async togglePip() {
    if (get().pipOpen) return closePip()
    get().alerts.unlockAudio()
    const win = await openPip(() => {
      set({ pipOpen: false })
      get().alerts.setPip(false)
    })
    if (!win) return
    set({ pipOpen: true })
    get().alerts.setPip(true)
  },

  sayNpc(who, text) {
    const msg: ChatMsg = { id: ++toastId, who, text, at: Date.now() }
    set((s) => ({ chat: msg, chatLog: [...s.chatLog.slice(-7), msg] }))
    setTimeout(() => {
      if (useGame.getState().chat?.id === msg.id) useGame.setState({ chat: undefined })
    }, CHAT_SHOW_MS)
  },
}))

/** Thông báo góc trên hiện bao lâu (chữ đã ngắn, có hình đi kèm, nên không cần lâu). */
const TOAST_MS = 3800
/** Thông báo có nút (không phải lỗi) hiện bao lâu. */
const TOAST_ACTION_MS = 10_000
/** Lời hàng xóm hiện bao lâu trong bong bóng. */
export const CHAT_SHOW_MS = 7000
/** Món mua ở quán để cạnh người câu bao lâu (ăn uống xong thì cất). */
export const SNACK_MS = HOUR_MS / 2

/** Mốc thời gian của sơ đồ hồ (làm tròn 5 s, đỡ vẽ lại). Đổi chỗ cũng xét ai ngồi đâu theo đúng mốc này. */
export const mapTime = (t: number) => Math.floor(t / 5000) * 5000

/** Hồ nhìn từ chỗ người chơi đang ngồi. */
/**
 * Đặt bảng trên cùng và ngăn bảng dưới nó. Bảng không còn trong ngăn thì quên thẻ đang chọn của nó (lần mở sau về thẻ
 * mặc định); rời Chuẩn bị thì bỏ bài mồi chọn sẵn; rời Cửa hàng thì thôi thử đồ (hình về đúng đồ đang dùng).
 */
function showPanel(p: Panel, stack: Exclude<Panel, null>[]) {
  const live: Panel[] = p ? [...stack, p] : []
  useGame.setState({
    panel: p,
    panelStack: stack,
    ...(p === 'tray' ? {} : { trayRecipe: undefined }),
    ...(live.includes('tray') ? {} : { trayTab: undefined }),
    ...(live.includes('shop') ? {} : { shopTab: undefined }),
    ...(p !== 'shop' && useGame.getState().tryOn ? { tryOn: null } : {}),
  })
  if (p === 'account' || p === 'leaderboard') void useGame.getState().refreshAccount()
  if (p === 'handbook') void useGame.getState().refreshJournal()
}

function seatedFor(p: P.PlayerState, locId: string): Location {
  const base = locationOf(locId)
  return seatedLocation(base, seatOf(base, p.seats[locId]))
}

/** Hàng xóm theo giờ thật (không theo GAME_SPEED); chỉ chế độ test ?fast=1 mới thu nhỏ. */
export function worldClock(cfg: GameConfig): N.WorldClock {
  return { hourAt: (t) => localHour(t), scale: FAST ? cfg.timeScale : 1 }
}

let lastHint: N.HintKind | undefined
let chatBucketSeen = -1

function chatContext(t: number): N.ChatContext {
  const st = useGame.getState()
  const base = locationOf(st.session!.locationId)
  const seat = seatOf(base, st.player.seats[base.id])
  const hour = localHour(t)
  return {
    loc: st.cfg.location,
    seat,
    hour,
    waterTempC: seatWaterTempC(seat, st.session!.weather.waterTempC, hour, st.session!.weather.kind),
    player: st.player,
    chum: P.chumLevel(st.player, base.id, t),
    lastKind: lastHint,
  }
}

/**
 * Hàng xóm: tối đa một lời tự phát mỗi khoảng CHAT_GAP_MS (xem neighbours.ts). Đang quăng, cá đang rỉa, đang kéo cá
 * thì bỏ qua lời đó (không dồn lại nói sau), để không làm người chơi phân tâm.
 */
function tickNeighbours(t: number) {
  const st = useGame.getState()
  const { session, cfg, game } = st
  if (!session) return
  const clock = worldClock(cfg)
  const bucket = N.chatBucketAt(t, clock)
  if (bucket <= chatBucketSeen) return
  const base = locationOf(session.locationId)
  const ev = N.chatEventIn(base, bucket, clock)
  if (!ev) return void (chatBucketSeen = bucket)
  if (t < ev.at) return
  chatBucketSeen = bucket
  const w = waitStatus(game, t)
  const busy = game.phase === 'charging' || game.phase === 'fighting' || game.phase === 'landable' || w === 'nibbling' || w === 'window'
  if (busy) return
  const places = N.npcPlaces(base, t, P.seatIdAt(st.player, base), clock)
  const gap = N.CHAT_GAP_MS * (clock.scale ?? 1)
  if (ev.kind === 'catch') {
    const c = N.npcCatchesBetween(base, t - gap, t, clock).at(-1)
    if (c) return st.sayNpc(c.name, N.catchLine(c))
  }
  const who = places.find((p) => p.npc.id === ev.npcId)
  if (!who || who.where.kind === 'away') return
  const line = N.npcLine(chatContext(t), ev.seed)
  lastHint = line.kind
  st.sayNpc(nm(who.npc), line.text)
}

/** Ca còn quay lại câu được không: vé còn giờ, hoặc ca không có giờ hết (ca tự do, ca cũ chưa ghi giờ hết). */
export function canResumeShift(session: Pick<SessionRecord, 'plannedEndAt'> | undefined, now: number): boolean {
  if (!session) return false
  return !session.plannedEndAt || session.plannedEndAt > now
}

/**
 * Người chơi không nhìn thấy cảnh câu: tab ẩn và không mở cửa sổ nổi. Lúc này trận kéo đứng yên (tick paused, không ai
 * cầm cần). Cửa sổ nổi đang mở thì vẫn thấy phao, bấm được nút chính: game chạy như đang nhìn.
 */
export function lookingAway(st: Pick<Store, 'pipOpen'> = useGame.getState()): boolean {
  return typeof document !== 'undefined' && document.hidden && !st.pipOpen
}

// Worker báo động kẻ trộm (kể cả lúc tab ẩn, vòng lặp bị bóp): xử lý ngay để đợt hiện ra đúng giờ
useGame.getState().alerts.onFire = (kind) => {
  if (kind === 'thief') useGame.getState().tick(Date.now(), lookingAway())
}

// Cửa sổ nổi tự bật khi đổi tab (Cài đặt → Tự mở cửa sổ nổi), chỉ trong lúc đang có ca. Chrome chỉ gọi khi trang đủ
// điều kiện; không được thì người chơi vẫn bấm nút trên thanh trên.
if (pipSupported()) {
  let autoOn: boolean | undefined
  const syncAuto = () => {
    const s = useGame.getState()
    const want = s.prefs.pipAuto && !!s.session && !s.shiftOver
    if (want === autoOn) return
    autoOn = want
    setAutoPip(want ? () => void (useGame.getState().pipOpen || useGame.getState().togglePip()) : null)
  }
  useGame.subscribe(syncAuto)
  syncAuto()
}

// Chế độ test (?fast=1): cho e2e đọc mốc thời gian của lượt câu, để không phụ thuộc tốc độ vẽ của máy test.
if (FAST) (globalThis as unknown as { __canThu?: typeof useGame }).__canThu = useGame

// Giữ màn hình sáng trong lúc đang có ca câu (Cài đặt → Giữ màn hình sáng). Trình duyệt tự nhả khi trang ẩn nên mỗi
// lần trang hiện lại thì xin lại.
if (typeof document !== 'undefined') {
  const awake = new ScreenAwake()
  const sync = () => {
    const s = useGame.getState()
    awake.set(wantAwake({ keepAwake: s.prefs.keepAwake, shiftOn: !!s.session && !s.shiftOver, visible: !document.hidden }))
  }
  useGame.subscribe(sync)
  document.addEventListener('visibilitychange', sync)
}

// ---------------------------------------------------------------- side effects

function readJson<T>(k: string): T | undefined {
  try {
    const raw = localStorage.getItem(k)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}


/** Ghi tiến độ nhiệm vụ ngày; xong nhiệm vụ nào thì báo. */
function questEvent(e: QuestEvent) {
  const st = useGame.getState()
  const date = dayKey(Date.now())
  const quests = dailyQuests(date, P.levelOf(st.player.xp))
  const qs = P.questsToday(st.player, date).quests
  const r = advanceQuests(qs, quests, e)
  st.apply((p) => P.setQuests(P.questsToday(p, date), r.state))
  for (const q of r.completed) st.toast(tr('store.questDone', { quest: q.text }), 'ok', { short: tr('toast.questDone', { quest: q.text }), icon: 'quest' })
}

/** Sinh vật ghé qua: hẹn lượt kế tiếp, hiện khi tới giờ, ghi vào sổ "Sinh vật đã gặp". */
function tickWildlife(t: number) {
  const st = useGame.getState()
  const { session, cfg, visitor, visits } = st
  if (!session) return
  if (visitor && t > visitor.at + visitor.untilMs) useGame.setState({ visitor: undefined })
  let next = st.nextVisit
  // null = giờ này ở đây không có con nào: một phút sau thử lại (giờ, thời tiết có thể đã khác)
  if (next === undefined || (next === null && t >= wildlifeRetryAt)) {
    wildlifeRetryAt = t + 60_000
    const rng = createRng(hashStr(session.id) + visits * 7919)
    next = nextVisit(rng, cfg.location.id, localHour(t), session.weather.kind, t, FAST ? 0.05 : cfg.timeScale)
    useGame.setState({ nextVisit: next })
  }
  if (next && t >= next.at && !visitor) {
    const creature = CREATURES.find((c) => c.id === next.creatureId)!
    const isNew = !st.sightings.some((s) => s.creatureId === creature.id)
    useGame.setState((s) => ({
      visitor: next,
      nextVisit: undefined,
      visits: s.visits + 1,
      sightings: isNew
        ? [...s.sightings, { creatureId: creature.id, firstLocation: cfg.location.id, firstSeenAt: t, lastSeenAt: t, timesSeen: 1 }]
        : s.sightings.map((x) => (x.creatureId === creature.id ? { ...x, lastSeenAt: t, timesSeen: x.timesSeen + 1 } : x)),
    }))
    // chỉ báo lần đầu gặp một loài; lượt ghé sau của loài đã gặp thì không báo (mỗi vài phút một thông báo thì
    // phiền), vẫn đếm lượt ghé và ghi sổ như trên. Nói luôn chỗ nhìn ("quanh cần câu", "ở bờ xa"): con nhỏ dễ bị bỏ
    // qua nếu không biết nhìn vào đâu
    if (isNew) {
      const where = tr(WHERE_KEY[whereOf(creature.visual)])
      const name = nm(creature)
      st.toast(tr('store.firstSighting', { name, where }), 'ok', { short: tr('toast.newSighting', { name, where }), icon: 'creature' })
      checkAchievements()
    }
    questEvent({ type: 'sighting' })
    void st.repo.recordSighting(creature.id, cfg.location.id, t).catch(() => undefined)
  }
}

let wildlifeRetryAt = 0

// ---------------------------------------------------------------- kẻ trộm cá

/** ?fast=1: đợt cách nhau 20–40 giây thay vì 20–40 phút, đi tới thùng 7–13 giây (thử nhanh, e2e) */
const THIEF_GAP_SCALE = FAST ? 1 / 60 : 1
/** e2e: ở ?fast=1 đợt kẻ trộm tới sau 20–40 s nên test chạy chậm (CI webkit) bị tha mất cá trong rọng. Các test không
 *  nói về kẻ trộm đặt localStorage `can-thu:e2e-no-thieves` (playwright.config.ts) để không tự hẹn đợt nào; thieves.spec
 *  xoá khoá này. Chỉ có tác dụng ở ?fast=1. */
const AUTO_THIEVES = !FAST || (() => {
  try {
    return localStorage.getItem('can-thu:e2e-no-thieves') !== '1'
  } catch {
    return true
  }
})()
const THIEF_WALK_SCALE = FAST ? 1 / 3 : 1
const NO_THIEVES = { thieves: [] as T.ThiefRun[], thiefWave: undefined, thiefActive: undefined, thiefSize: 1, thiefWaves: 0 }

/**
 * Người chơi đang không nhìn cảnh câu: tab ẩn (mà không mở cửa sổ nổi), chế độ văn phòng, hay đang mở một bảng (kẻ
 * trộm đi chậm lại). Cửa sổ nổi đang mở thì thấy kẻ trộm và có nút "Đuổi" ngay đó, nên tab ẩn không còn là "không nhìn".
 */
function thiefAway(st: Store): boolean {
  return lookingAway(st) || st.view === 'office' || st.panel !== null
}

const thiefRng = (sessionId: string, n: number, salt: number) => createRng(hashStr(sessionId) + n * 7919 + salt)

/**
 * Kẻ trộm cá (sim/thieves.ts): hẹn đợt khi thùng có cá, hiện đợt khi tới giờ, lấy cá khi tới hạn mà chưa bị đuổi,
 * tổng kết đợt (leo thang hay về một con) khi mọi con đã đi. Trận kéo cá không làm chúng dừng lại (chủ dự án chốt
 * 2026-12-03): trong trận vẫn có nút "Đuổi", con cá đang kéo chưa vào thùng nên không bị lấy.
 */
function tickThieves(t: number) {
  const st = useGame.getState()
  const { session } = st
  if (!session) return
  const kindId = THIEVES.locations[session.locationId]
  const kind = kindId ? thiefKindOf(kindId) : undefined
  if (!kind) return
  const R = THIEVES.rules
  const box = P.boxIn(st.player)
  const name = nm(kind)
  const stealable = (list: readonly CatchRecord[]) => T.pickVictim(list, K.mustRelease)
  let { thieves, keepnet, thiefWave, thiefActive, thiefSize, thiefWaves } = st
  const before = thieves
  // người chơi vừa thôi nhìn: con đang tới đi chậm lại
  if (thiefAway(st) && thieves.some((r) => r.state === 'coming' && !r.slowed)) thieves = thieves.map((r) => T.slowDown(r, t, R))
  // tới hạn mà chưa bị đuổi: lấy con cá nhẹ nhất (hoặc chịu thua)
  const stolen: { r: T.ThiefRun; fish: CatchRecord }[] = []
  thieves = thieves.map((r) => {
    if (r.state !== 'coming' || t < r.deadline) return r
    const fish = r.blocked ? undefined : stealable(keepnet)
    const next = T.act(r, t, fish, R, THIEF_WALK_SCALE, prefersReducedMotion())
    if (next.state === 'stealing' && fish) {
      keepnet = keepnet.filter((c) => c.id !== fish.id)
      stolen.push({ r: next, fish })
    } else st.toast(tr(r.blocked ? 'thief.blocked' : 'thief.empty', { who: name }), 'ok', { icon: 'creature' })
    return next
  })
  // đợt đang diễn ra mà không còn con nào đang tới: tổng kết, hẹn đợt sau
  if (thiefActive !== undefined && !thieves.some((r) => r.wave === thiefActive && r.state === 'coming')) {
    const mine = thieves.filter((r) => r.wave === thiefActive)
    const size = T.nextSize(mine, thiefSize, R)
    if (!mine.some((r) => r.state === 'stealing') && mine.some((r) => r.state === 'fleeing')) st.toast(tr('thief.cleared'), 'ok', { icon: 'creature' })
    thiefSize = size
    thiefActive = undefined
    thiefWave = undefined
    for (const s of stolen) {
      const sp = speciesOf(s.fish.speciesId)
      const text = `${tr(`thief.stole.${kind.id}` as 'thief.stole.meo', { fish: nm(sp).toLowerCase(), kg: kgText(s.fish.weightG, 1) })}${size > 1 ? ` ${tr('thief.more', { n: size })}` : ''}`
      st.toast(text, 'error', { icon: 'creature', sticky: false })
    }
    stolen.length = 0
  }
  for (const s of stolen) {
    const sp = speciesOf(s.fish.speciesId)
    st.toast(tr(`thief.stole.${kind.id}` as 'thief.stole.meo', { fish: nm(sp).toLowerCase(), kg: kgText(s.fish.weightG, 1) }), 'error', { icon: 'creature', sticky: false })
  }
  // hẹn đợt kế tiếp khi thùng có cá trộm được (đếm từ lúc này: con cá đầu tiên, hay lúc tổng kết đợt trước)
  if (AUTO_THIEVES && thiefWave === undefined && thiefActive === undefined && stealable(keepnet)) {
    thiefWave = T.nextWave(thiefRng(session.id, thiefWaves, 104_729), t, thiefSize, thiefWaves, R, THIEF_GAP_SCALE)
    thiefWaves++
    st.alerts.scheduleThieves(T.boxEffect(box, kind.id).blocked ? [] : [{ at: thiefWave.at }], name)
  }
  // tới giờ đợt: hiện ra (thùng hết cá thì để lần sau)
  if (thiefWave && t >= thiefWave.at) {
    const wave = thiefWave
    thiefWave = undefined
    if (stealable(keepnet)) {
      const runs = T.spawnWave(thiefRng(session.id, wave.n, 15_485_863), wave, kind.id, box, R, thiefAway(st), THIEF_WALK_SCALE)
      thieves = [...thieves, ...runs]
      thiefActive = wave.n
      const who = name.toLowerCase()
      st.toast(wave.size > 1 ? tr('thief.comingN', { n: wave.size, who }) : tr('thief.coming', { who: name }), 'error', { short: tr('thief.comingShort', { who: name }), icon: 'creature', sticky: false })
    }
  }
  // xong hẳn (đã chạy khỏi cảnh): bỏ khỏi danh sách
  thieves = thieves.filter((r) => r.doneAt === undefined || t < r.doneAt)
  // mỗi khung hình đều chạy: không đổi gì thì không set (không vẽ lại HUD)
  const same = thieves.length === before.length && thieves.every((r, i) => r === before[i])
  if (same && keepnet === st.keepnet && thiefWave === st.thiefWave && thiefActive === st.thiefActive && thiefSize === st.thiefSize && thiefWaves === st.thiefWaves) return
  useGame.setState({ thieves: same ? before : thieves, keepnet, thiefWave, thiefActive, thiefSize, thiefWaves })
  for (const c of st.keepnet) if (!keepnet.includes(c)) void st.repo.setCatchFate(c.id, 'stolen').catch(() => undefined)
}

const WHERE_KEY = {
  rod: 'visitor.where.rod',
  float: 'visitor.where.float',
  water: 'visitor.where.water',
  swim: 'visitor.where.swim',
  shallows: 'visitor.where.shallows',
  far: 'visitor.where.far',
  pad: 'visitor.where.pad',
} as const satisfies Record<VisitorWhere, string>

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** số liệu lượt cắn của ca đang câu: lưu trên máy để tải lại trang giữa ca không mất */
const STATS_KEY = 'can-thu:shift-stats'

function readPref(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
function writePref(k: string, v: string) {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* bỏ qua */
  }
}

const errText = (e: unknown) => errorText(e)

/**
 * Cập nhật lời báo lỗi lưu sau một lần gửi: hàng đợi còn việc thì báo số việc chờ; tiến độ chưa lưu được (hay chưa
 * tải được từ server) thì giữ lời báo đó (hàng đợi trống chưa có nghĩa là tiến độ đã lên server); chỉ xoá khi đã
 * xong thật.
 */
function syncRepoError() {
  const { repo, saveFailed, repoError, playerSource } = useGame.getState()
  const n = repo instanceof OutboxRepository ? repo.pending().length : 0
  if (n > 0 && repo instanceof OutboxRepository && repo.lastError) useGame.setState({ repoError: tr('store.offline', { n }) })
  else if (playerSource === 'cache') useGame.setState({ repoError: tr('store.offlineCache') })
  else if (playerSource === 'none') useGame.setState({ repoError: repoError ?? tr('hud.notLoaded') })
  else if (saveFailed) useGame.setState({ repoError: repoError ?? tr('hud.saveFail') })
  else useGame.setState({ repoError: undefined })
}

/** Có thay đổi tiến độ trên máy này chưa lên server (kể cả từ lần mở trước, đọc từ bản sao lúc mở game). */
let unsynced = false
/** Bản vừa gửi lần gần nhất: lệch version mà server đang giữ đúng bản này thì là lần gửi của mình mất câu trả lời. */
let lastSent: Snapshot | undefined

const snapOf = (p: P.PlayerState): Snapshot => {
  const { coins, xp, ...state } = p
  return { coins, xp, state }
}
const fromStored = (s: Snapshot) => P.parsePlayer({ ...(s.state as object), coins: s.coins, xp: s.xp })

/** Ghi bản sao tiến độ trên máy (chỉ khi lưu lên server; người chơi mặc định lúc chưa tải được thì không ghi). */
function cachePlayer() {
  const { repo, player, playerVersion, playerSource } = useGame.getState()
  if (!(repo instanceof OutboxRepository) || playerSource === 'none') return
  repo.writePlayerCache({ version: playerVersion, ...snapOf(player), unsynced, at: Date.now() })
}

/** Lưu tiến độ, gom nhiều thay đổi thành một lần ghi (mặc định sau 3 s). Bản sao trên máy ghi ngay. */
function scheduleSave(delayMs = 3000) {
  unsynced = true
  cachePlayer()
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = undefined
    void savePlayer()
  }, delayMs)
}

let saving: Promise<void> | null = null
let dirty = false

/** Các lần lưu chạy nối tiếp: hai lần chồng nhau sẽ tưởng nhầm là "máy khác vừa lưu". */
async function savePlayer(): Promise<void> {
  if (saving) {
    dirty = true
    return saving
  }
  saving = saveOnce().finally(() => {
    saving = null
    if (dirty) {
      dirty = false
      void savePlayer()
    }
  })
  return saving
}

async function saveOnce() {
  // mở game lúc mất mạng: chưa biết bản trên server, nối lại và gộp thay vì ghi thẳng
  if (useGame.getState().playerSource !== 'repo') return void (await reconnect())
  const { repo, player, playerVersion } = useGame.getState()
  try {
    lastSent = snapOf(player)
    const v = await repo.savePlayer(playerVersion, lastSent)
    if (v >= 0) return saved(v, player)
    // lệch version: máy khác vừa lưu, hoặc lần gửi trước của mình tới nơi mà mất câu trả lời
    await settle(await repo.loadPlayer())
  } catch (e) {
    useGame.setState({ saveFailed: true, repoError: tr('store.progressSaveFail', { why: errText(e) }) })
  }
}

/** Server đã nhận bản `sent` ở version v. */
function saved(v: number, sent: P.PlayerState) {
  const was = useGame.getState().saveFailed
  useGame.setState({ playerVersion: v, saveFailed: false })
  // đổi tiếp trong lúc đang gửi: vẫn còn phần chưa lên (lần lưu kế tiếp đã hẹn)
  unsynced = useGame.getState().player !== sent
  cachePlayer()
  if (was) syncRepoError()
}

/** Dùng bản trên server, bỏ bản trên máy (chỉ khi máy này không có gì mới, hoặc người chơi đã được báo). */
function adopt(server: StoredPlayer) {
  useGame.setState({ player: fromStored(server), playerVersion: server.version })
  unsynced = false
  cachePlayer()
}

/** Gửi bản trên máy lên với expectedVersion này. Máy khác lại vừa lưu chen vào thì ném lỗi: lần thử sau gộp lại. */
async function push(expected: number) {
  useGame.setState({ playerVersion: expected })
  const { repo, player } = useGame.getState()
  lastSent = snapOf(player)
  const v = await repo.savePlayer(expected, lastSent)
  if (v < 0) throw new Error(tr('store.raced'))
  saved(v, player)
}

/**
 * Đã có bản trên server: quyết giữ bản nào theo game/sync.ts. Cả hai cùng đổi thì giữ một bản, báo người chơi bằng
 * thông báo không tự tắt, có nút đổi sang bản kia (không bỏ lặng lẽ bản nào). Lỗi mạng thì ném.
 */
async function settle(server: StoredPlayer | null) {
  const st = useGame.getState()
  const r = reconcile({ snap: snapOf(st.player), base: st.playerVersion, unsynced }, server, lastSent)
  if (r.kind === 'server') return void (server && adopt(server))
  if (r.kind === 'push') return push(r.expected)
  if (r.keep === 'local') {
    const other = fromStored(server!)
    await push(r.expected)
    st.toast(tr('store.keptLocal'), 'ok', { sticky: true, action: { label: tr('store.useServer'), run: () => swapTo(other) } })
  } else {
    const mine = st.player
    adopt(server!)
    st.toast(tr('store.keptServer'), 'ok', { sticky: true, action: { label: tr('store.useLocal'), run: () => swapTo(mine) } })
  }
}

/** Nút đổi sang bản kia sau khi gộp: dùng bản đó và lưu đè lên server. */
function swapTo(p: P.PlayerState) {
  useGame.setState({ player: p })
  scheduleSave(0)
}

let reconnecting: Promise<void> | null = null

/**
 * Mở game lúc mất mạng (đang chơi bản sao, hay người chơi mặc định): thử nối lại server, tải tiến độ trên đó rồi gộp
 * (game/sync.ts). Người chơi mặc định thì lấy hẳn bản server. Không được thì giữ nguyên, lần sau thử tiếp.
 */
function reconnect(): Promise<void> {
  reconnecting ??= (async () => {
    const { repo } = useGame.getState()
    try {
      await repo.init()
      const [server, ents] = await Promise.all([repo.loadPlayer(), repo.entitlements().catch(() => useGame.getState().entitlements)])
      useGame.setState({ entitlements: ents })
      const was = useGame.getState().playerSource
      useGame.setState({ playerSource: 'repo', repoError: undefined })
      if (was === 'none') {
        // tiến độ thật chưa từng nạp: bỏ người chơi mặc định (xu, cấp câu thử chưa được tính, đã báo lúc mở)
        if (server) adopt(server)
        useGame.getState().toast(tr('store.loadedNow'))
      } else await settle(server)
      useGame.setState({ saveFailed: false, handbook: await repo.handbook(), sightings: await repo.sightings() })
    } catch (e) {
      if (useGame.getState().playerSource === 'repo') useGame.setState({ saveFailed: true, repoError: tr('store.progressSaveFail', { why: errText(e) }) })
    } finally {
      reconnecting = null
      syncRepoError()
    }
  })()
  return reconnecting
}

// món trả tiền thật chỉ có khi server cấp quyền: bản lưu (kể cả bản sao trên máy, bản sửa tay) có món premium mà không
// có quyền thì bỏ, có quyền thì cho vào túi (game/cosmetics.ts). Server cũng lọc khi lưu (server/entitlements.ts).
useGame.subscribe((s, prev) => {
  if (s.player === prev.player && s.entitlements === prev.entitlements) return
  const fixed = applyEntitlements(s.player, s.entitlements)
  if (fixed !== s.player) useGame.setState({ player: fixed })
})

// rời tab, đóng tab, tải lại trang: lưu ngay phần đang chờ
const flushSave = () => {
  if (!saveTimer) return
  clearTimeout(saveTimer)
  saveTimer = undefined
  void savePlayer()
}
addEventListener('visibilitychange', () => {
  if (document.hidden) flushSave()
})
addEventListener('pagehide', flushSave)

const kg = (g: number) => kgNum(g, 2)

/**
 * Chấm thành tích sau mỗi việc có thể làm đổi chỉ số (cá lên bờ, hết ca, nhận nhiệm vụ, gặp sinh vật mới, lúc tải).
 * Có bậc mới thì lưu, hiện một thông báo gộp và đọc qua vùng đọc ẩn. 'boot': nhiều bậc mở cùng lúc (bản lưu cũ)
 * thì chỉ báo tóm tắt.
 */
function checkAchievements(when: 'boot' | 'play' = 'play') {
  const st = useGame.getState()
  const r = A.evaluate(st.player, { handbook: st.handbook, sightings: st.sightings })
  if (r.unlocked.length === 0) return
  st.apply(() => r.state)
  const name = (id: string) => {
    const c = cosmeticOf(id)
    return c ? nm(c) : id
  }
  const text =
    when === 'boot' && r.unlocked.length > 2
      ? tr('store.achBoot', { n: r.unlocked.length })
      : A.unlockText(r.unlocked, name)
  // đồ trang trí được tặng (không tự dùng, game/cosmetics.ts grantCosmetic): nút "Dùng ngay" mặc luôn
  const gifts = r.unlocked.flatMap((u) => (u.cosmetic ? [cosmeticOf(u.cosmetic)] : [])).filter((c) => !!c)
  const action: ToastAction | undefined = gifts.length
    ? {
        label: tr('toast.useNow'),
        run: () => {
          const s = useGame.getState()
          for (const c of gifts) if (s.apply((p) => equipCosmetic(p, c.slot, c.id))) s.toast(tr('shop.equipped', { name: nm(c).toLowerCase() }))
        },
      }
    : undefined
  st.toast(text, 'ach', { short: when === 'boot' && r.unlocked.length > 2 ? undefined : A.unlockShort(r.unlocked), icon: 'trophy', action })
  const say = { id: ++toastId, text }
  useGame.setState({ unlockSay: say })
  setTimeout(() => {
    if (useGame.getState().unlockSay?.id === say.id) useGame.setState({ unlockSay: undefined })
  }, 8000)
}

/** Đợt rỉa lúc vừa móc được cá (0 = đợt đầu), ghi lúc giật trúng, dùng cho thành tích "Kiên nhẫn". */
let hookedRound = 0
/**
 * Chậu mồi lúc quăng (trước khi móc viên mồi): cá lên bờ được ghi theo mồi đã móc, kể cả khi viên vừa rồi là viên
 * cuối và chậu đã hết. null = lưỡi không mồi; undefined = chưa quăng lần nào từ lúc mở trang (tải lại giữa chừng):
 * khi đó lấy chậu hiện tại như trước đây.
 */
let castBowl: P.PlayerState['bowl'] | undefined
/** Mồi sống trên lưỡi lúc quăng (thay cho chậu); undefined = lần quăng đó móc mồi từ chậu. */
let castLive: LiveBait | undefined

/** Tác dụng phụ khi đổi pha: hẹn báo động, tốn mồi, ghi cá, hiện thông báo. Reducer vẫn thuần. */
function onTransition(prev: GameState, next: GameState) {
  const st = useGame.getState()
  if (prev.phase === 'charging' && next.phase === 'sinking' && next.bite) {
    const locId = st.session?.locationId ?? st.cfg.location.id
    castLive = P.liveOnHook(st.player, locId)
    castBowl = castLive ? null : st.player.bowl && st.player.bowl.uses > 0 ? st.player.bowl : null
    st.apply((p) => P.useBait(p, locId))
    // mỗi đợt cá rỉa lại báo một lần nữa: người đang làm việc lỡ đợt trước vẫn được gọi về. Sông Amazon ('wild'): chỉ
    // tiếng vây cá quẫy lúc cá vờn, lúc cá cắn không báo gì (alerts/plan.ts)
    st.alerts.schedule(biteAlerts(next.bite, st.cfg.location.alertStyle))
  }
  if (next.phase === 'fighting' && prev.phase !== 'fighting' && prev.phase !== 'landable' && prev.bite) {
    noteFightStart()
    hookedRound = Math.max(0, roundsOf(prev.bite).indexOf(roundAt(prev.bite, next.lastTick)))
  }
  if (next.phase === 'fighting' || next.phase === 'result') st.alerts.clear()
  // con săn mồi to nuốt luôn con cá đang mắc (sim/predation.ts): trận kéo đổi sang con to
  if (next.fight?.swallowedFrom && !prev.fight?.swallowedFrom) {
    st.toast(tr('store.swallowed', { by: nm(speciesOf(next.fight.speciesId)).toLowerCase(), name: nm(speciesOf(next.fight.swallowedFrom)).toLowerCase() }), 'error', { sticky: false })
  }
  // đứt thẻo, gãy cần, cá to cắt thẻo ở hồ có snapCostXu (Sông Amazon): buộc lại thẻo, lưỡi mới tốn xu
  if (next.phase === 'result' && prev.phase !== 'result' && next.result && st.session) {
    const r = P.snapCost(st.player, st.cfg.location, next.result)
    if (r.paid > 0) {
      st.apply(() => r.state)
      st.toast(tr('store.snapCost', { xu: xuText(r.paid) }), 'error', { sticky: false })
    }
  }
  if (next.phase === 'result' && prev.phase !== 'result' && next.result && st.session) {
    const shiftStats = countResult(st.shiftStats, next.result)
    if (shiftStats !== st.shiftStats) {
      useGame.setState({ shiftStats })
      writePref(STATS_KEY, JSON.stringify({ sessionId: st.session.id, ...shiftStats }))
    }
  }
  if (next.phase === 'result' && prev.phase !== 'result' && next.result?.kind === 'landed') void saveCatch(next)
  if (next.phase === 'result' && prev.phase !== 'result' && next.result?.kind === 'rod_broke') {
    const broken = rodOf(next.result.rodId ?? st.player.equipped.rod)
    st.apply((p) => P.breakRod(p, broken.id))
    const now = useGame.getState().player.equipped.rod
    st.toast(P.isFreeRod(broken.id) ? tr('store.twigNew') : P.isFreeRod(now) ? tr('store.rodBrokeTwig', { rod: nm(broken) }) : tr('store.rodBroke', { rod: nm(broken), next: nm(rodOf(now)) }), 'error', { action: shopAction() })
  } else if (next.phase === 'result' && (prev.phase === 'fighting' || prev.phase === 'landable') && next.fight) {
    // trận kéo xong (vớt được, đứt thẻo, sổng): cần mòn theo sức cá đã giật; cắt dây thoát cá sấu thì mòn thêm
    wearAfterFight(next.cast?.rodId ?? st.player.equipped.rod, next.fight, st.cfg.location.wearMul, next.result?.kind === 'caiman_cut' ? next.result.cutWear : 0)
  }
  if (next.phase === 'result' && prev.phase !== 'result' && next.result?.kind === 'caiman_cut') {
    st.apply((p) => A.noteCaimanCut(p))
    checkAchievements()
  }
  if (next.phase === 'result' && prev.phase !== 'result' && next.result?.kind === 'escaped' && next.result.reason === 'unhooked') {
    // gợi ý một lần sau lần tuột lưỡi đầu tiên, nhớ vào tiến độ để không nhắc lại
    const tip = P.unhookTip(st.player)
    if (tip) {
      st.apply((p) => ({ ...p, hookTipShown: true }))
      st.toast(tip)
    }
  }
}

/** Nút "Mở cửa hàng" (thẻ Đồ nghề) cho thông báo gãy cần, lên cấp mở đồ mới. */
function shopAction(): ToastAction {
  return { label: tr('toast.openShop'), run: () => useGame.getState().openShop('gear') }
}

/** Lên cấp: báo những gì vừa mở (chỗ câu, đồ nghề, thùng cá), tối đa ba tên; có đồ mới thì kèm nút mở cửa hàng. */
function announceLevel(from: number, to: number) {
  const u = P.levelUnlocks(from, to)
  if (u.length === 0) return
  const names = u.slice(0, 3).map((x) => nm(x))
  const items = u.length > 3 ? tr('store.levelMore', { items: names.join(', '), n: u.length - 3 }) : names.join(', ')
  useGame.getState().toast(tr('store.levelUnlocks', { n: to, items }), 'ok', u.some((x) => x.kind !== 'location') ? { action: shopAction() } : undefined)
}

function wearAfterFight(rodId: string, fight: FightState, wearMul?: number, extra = 0) {
  const st = useGame.getState()
  const rod = rodOf(rodId)
  const r = P.wearRod(st.player, rod.id, fightWear(fight, wearMul) + extra)
  if (r.state === st.player) return
  st.apply(() => r.state)
  const now = useGame.getState().player
  if (r.event === 'low') st.toast(tr('store.rodLow', { rod: nm(rod), pct: Math.round(P.rodCondition(now, rod.id) * 100) }), 'error')
  else if (r.event === 'twig') st.toast(tr('store.twigNew'), 'error', { sticky: false })
  else if (r.event === 'worn') st.toast(P.isFreeRod(now.equipped.rod) ? tr('store.rodWornTwig', { rod: nm(rod) }) : tr('store.rodWorn', { rod: nm(rod), next: nm(rodOf(now.equipped.rod)) }), 'error', { action: shopAction() })
}

async function saveCatch(g: GameState) {
  if (g.result?.kind !== 'landed') return
  const st = useGame.getState()
  const fish = g.result.fish
  const session = st.session!
  const player = st.player
  const live = castBowl === undefined ? P.liveOnHook(player, session.locationId) : castLive
  const bowl = live ? null : castBowl === undefined ? player.bowl : castBowl
  const recipeId = bowlRecipeId(bowl)
  const record: CatchRecord = {
    id: crypto.randomUUID(),
    sessionId: session.id,
    speciesId: fish.speciesId,
    locationId: session.locationId,
    weightG: fish.weightG,
    caughtAt: fish.caughtAt,
    localHour: localHour(fish.caughtAt),
    weatherKind: session.weather.kind,
    waterTempC: session.weather.waterTempC,
    depthCm: player.depthCm[session.locationId],
    bait: live ? { label: live.nameVi, live: live.id, ...live.axes } : bowl ? { label: bowl.label, ...bowl.axes, ...(recipeId ? { recipe: recipeId } : {}) } : {},
    rig: { rig: player.equipped.rig, float: player.equipped.float, line: player.equipped.line, rod: player.equipped.rod, hook: player.equipped.hook },
    fate: 'kept',
    seatId: P.seatIdAt(player, locationOf(session.locationId)),
  }
  const firstEver = st.handbook.length === 0
  const isNew = !st.handbook.some((h) => h.speciesId === fish.speciesId)
  const before = P.levelOf(player.xp)
  st.apply((p) =>
    A.noteCatch(P.addXp(p, P.catchXp(fish.weightG, isNew)), {
      locationId: session.locationId,
      weightG: fish.weightG,
      localHour: record.localHour,
      weatherKind: record.weatherKind,
      ...(session.weather.flood ? { flood: true } : {}),
      rodId: g.cast?.rodId ?? player.equipped.rod,
      round: hookedRound,
      view2d: st.view === '3d' && st.prefs.scene === '2d',
    }),
  )
  const after = P.levelOf(useGame.getState().player.xp)
  const prevRecord = st.handbook.find((h) => h.speciesId === fish.speciesId)?.recordWeightG ?? 0
  useGame.setState((s) => ({
    keepnet: [...s.keepnet, record],
    // sổ tay cập nhật ngay trên máy, không đợi server
    handbook: optimisticHandbook(s.handbook, record),
    notifyPrompt: firstEver && !player.notifyAsked && typeof Notification !== 'undefined' && Notification.permission === 'default',
  }))
  questEvent({ type: 'catch', speciesId: fish.speciesId, weightG: fish.weightG, locationId: session.locationId, recipeId })
  // cá lên bờ, trang mới, kỷ lục, lên cấp: gộp vào một thẻ "Câu được!" thay cho ba bốn dòng thông báo chồng nhau
  useGame.setState({ catchCard: { id: ++toastId, catchId: record.id, speciesId: fish.speciesId, weightG: fish.weightG, isNew, isRecord: !isNew && fish.weightG > prevRecord, levelUp: after > before ? after : undefined } })
  if (after > before) announceLevel(before, after)
  // cá huyền thoại (cả trắm đen khủng): thêm một dòng báo nhỏ cạnh thẻ "Câu được!" viền vàng
  const sp = speciesOf(fish.speciesId)
  if (catchRarity(sp, fish.weightG) === 'legendary') st.toast(tr('store.legend', { name: isTrophy(sp, fish.weightG) ? nm(sp.trophy!) : nm(sp) }))
  checkAchievements()
  try {
    await st.repo.recordCatch(record)
    useGame.setState({ handbook: await st.repo.handbook() })
    syncRepoError()
  } catch (e) {
    useGame.setState({ repoError: tr('store.catchSaveFail', { why: errText(e) }) })
  }
}

function optimisticHandbook(h: HandbookEntry[], c: CatchRecord): HandbookEntry[] {
  const e = h.find((x) => x.speciesId === c.speciesId)
  if (!e) return [...h, { speciesId: c.speciesId, totalCaught: 1, recordWeightG: c.weightG, firstCaughtAt: c.caughtAt, lastCaughtAt: c.caughtAt, locations: [c.locationId], favouriteHour: c.localHour }]
  return h.map((x) =>
    x === e
      ? { ...x, totalCaught: x.totalCaught + 1, recordWeightG: Math.max(x.recordWeightG, c.weightG), lastCaughtAt: c.caughtAt, locations: [...new Set([...x.locations, c.locationId])] }
      : x,
  )
}

export { dayKey, HOUR_MS, kg }
export type { Location }
