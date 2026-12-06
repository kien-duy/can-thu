/**
 * Tiến độ người chơi: xu, kinh nghiệm, túi đồ, chậu mồi, độ sâu đã dò. Toàn hàm thuần:
 * mỗi thao tác trả về { ok: true, state } hoặc { ok: false, error } để UI báo lại bằng lời.
 * Lưu lên server ở cột jsonb `player_state.state` (xu và xp nằm ở cột riêng).
 */
import { z } from 'zod'
import { BAIT, boxOf, floatOf, GEAR, THIEVES, hookOf, ingredientOf, type LiveBait, liveBaitOf, type Location, LOCATIONS, lineOf, rigOf, rodOf, STALL, type StallItem } from '../content'
import type { CatchRecord, WeatherKind } from '../data/types'
import type { Phase, Result } from '../sim/game'
import { seatOf, seatsOf } from '../sim/seat'
import type { ChumLevels, ChumMode } from '../sim/chum'
import { mixAxes, type Setup } from '../sim/setup'
import { addChum, chumLevelsAt, ChumSpotSchema, chumSpotLevel, chumSpotsOf, chumUses } from './chum'
import { LOW_DURABILITY, repairCost as repairCostOf, wearDown } from '../sim/wear'
import { kgShort, nm, t as tr, ticketLength } from '../i18n'
import { matchRecipe, type Quest, type QuestState, rollover } from './quests'
import { mustRelease, salePrice } from './keepnet'
import { shortfallOf, shortfallXu } from './recipes'

/**
 * Phiên bản cấu trúc bản lưu (trường `schema` trong blob). 1 = trước thành tích (không có trường này);
 * 2 = có thành tích, danh hiệu, đồ trang trí; 3 = có chỗ ngồi quanh hồ và món mua ở quán nước;
 * 4 = có độ bền cần và cành tre miễn phí; 5 = có mồi sống (hộp giun, tôm), lựa chọn mồi móc, và thùng đựng cá (chống kẻ
 * trộm cá, content/thieves.json); hai nhánh cùng ra bản 5 trước khi lên site nên gộp chung một bản.
 * `parsePlayer` nâng bản cũ lên bản mới.
 */
export const STATE_SCHEMA_VERSION = 5
/** Mồi móc là chậu mồi trộn (không phải mồi sống). */
export const HOOK_BOWL = 'bowl'
export const START_COINS = 500

/** Số đếm không âm; sai hay thiếu thì về 0 thay vì làm hỏng cả bản lưu. */
const count = z.number().int().nonnegative().catch(0)

/** Bộ đếm cho thành tích: chỉ những thứ không suy ra được từ sổ tay và sổ sinh vật (giữ bản lưu nhỏ). */
export const AchStatsSchema = z.object({
  night: count,
  rain: count,
  /** cá câu được vào ngày mưa lũ (Weather.flood, Sông Amazon) */
  flood: count,
  /** cắt dây thoát nạn cá sấu (sim/caiman.ts, Sông Amazon) */
  caiman: count,
  /** móc được ở đợt rỉa thứ hai trở đi */
  lateRound: count,
  /** vớt được trong cảnh mặt cắt 2D */
  view2d: count,
  /** phút ngồi câu, cộng lúc kết thúc ca */
  minutes: count,
  xuEarned: count,
  /** con nặng nhất (g) vớt bằng cần tre khởi đầu */
  starterBestG: count,
  profitShifts: count,
  quests: count,
  released: count,
  /** con nặng nhất (g) theo địa điểm */
  bestG: z.record(z.string(), z.number().int().nonnegative()).catch({}),
})
export type AchStats = z.infer<typeof AchStatsSchema>

const EMPTY_STATS: AchStats = { night: 0, rain: 0, flood: 0, caiman: 0, lateRound: 0, view2d: 0, minutes: 0, xuEarned: 0, starterBestG: 0, profitShifts: 0, quests: 0, released: 0, bestG: {} }

export const AchStateSchema = z.object({
  /** số bậc đã mở theo thành tích (1 = đồng, 2 = bạc, 3 = vàng); chỉ tăng, không giảm */
  tiers: z.record(z.string(), z.number().int().min(0).max(3)).catch({}),
  stats: AchStatsSchema.catch(EMPTY_STATS),
})
export type AchState = z.infer<typeof AchStateSchema>

/** Ô đồ trang trí đang dùng; thiếu ô nào = dùng hình mặc định. */
export const CosmeticsStateSchema = z.object({
  owned: z.array(z.string()).catch([]),
  equipped: z.partialRecord(z.enum(['float', 'outfit', 'line', 'seat', 'shade']), z.string()).catch({}),
})
export type CosmeticsState = z.infer<typeof CosmeticsStateSchema>

/** Thùng đựng cá: thùng xốp khởi đầu luôn có. */
export const BoxStateSchema = z.object({ owned: z.array(z.string()), equipped: z.string() })
export type BoxState = z.infer<typeof BoxStateSchema>
function starterBoxState(): BoxState {
  const id = boxOf(undefined).id
  return { owned: [id], equipped: id }
}

const AxesZ = z.object({ fishy: z.number(), sweet: z.number(), sour: z.number(), loose: z.number() })

export const PlayerStateSchema = z.object({
  coins: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
  owned: z.object({ rods: z.array(z.string()), lines: z.array(z.string()), floats: z.array(z.string()), hooks: z.array(z.string()) }),
  equipped: z.object({ rod: z.string(), line: z.string(), float: z.string(), rig: z.string(), hook: z.string() }),
  /** độ sâu phao đã đặt theo từng địa điểm (cm); chưa có = chưa dò đáy */
  depthCm: z.record(z.string(), z.number()),
  stock: z.record(z.string(), z.number().int().nonnegative()),
  /** recipe: id bài (bait.json) khi chậu trộn đúng bài, xem matchRecipe trong game/quests.ts; bản lưu cũ chưa có */
  bowl: z.object({ axes: AxesZ, uses: z.number().int().nonnegative(), label: z.string(), recipe: z.string().optional() }).nullable(),
  notifyAsked: z.boolean(),
  /** đã gợi ý mua lưỡi to sau lần tuột lưỡi đầu tiên (bản lưu cũ chưa có thì coi như chưa) */
  hookTipShown: z.boolean().default(false),
  /** ổ mồi xả theo địa điểm: từng kiểu (ổ đáy, cột lửng) và lần xả gần nhất (ms); xem game/chum.ts */
  chum: z.record(z.string(), ChumSpotSchema),
  quests: z.object({ date: z.string(), progress: z.record(z.string(), z.number()), claimed: z.array(z.string()) }),
  schema: z.number().int().catch(STATE_SCHEMA_VERSION),
  // ba phần dưới có .catch: phần nào hỏng thì riêng phần đó về mặc định, không xoá xu, đồ nghề của người chơi
  ach: AchStateSchema.catch({ tiers: {}, stats: EMPTY_STATS }),
  /** danh hiệu đang dùng (id trong achievements.json), null = không dùng */
  title: z.string().nullable().catch(null),
  cosmetics: CosmeticsStateSchema.catch({ owned: [], equipped: {} }),
  /** chỗ ngồi đang chọn theo từng địa điểm (id trong locations.json); chưa có = chỗ mặc định */
  seats: z.record(z.string(), z.string()).catch({}),
  /** món vừa mua ở quán nước (chỉ để hiện cốc cạnh người câu), null = chưa mua gì */
  snack: z.object({ id: z.string(), at: z.number() }).nullable().catch(null),
  /** độ bền còn lại (điểm) của từng cần trong túi; chưa có = còn nguyên (bản lưu cũ: mọi cần còn nguyên) */
  durability: z.record(z.string(), z.number().nonnegative()).catch({}),
  /** mồi sống còn trong hộp: id trong bait.json liveBaits → số lần móc còn lại */
  liveStock: z.record(z.string(), z.number().int().nonnegative()).catch({}),
  /** mồi móc đang dùng: HOOK_BOWL (chậu mồi trộn) hoặc id mồi sống */
  hookBait: z.string().catch(HOOK_BOWL),
  /** thùng đựng cá đã mua và đang dùng (content/thieves.json boxes); bản lưu cũ: chỉ có thùng xốp */
  box: BoxStateSchema.catch(starterBoxState()),
})
export type PlayerState = z.infer<typeof PlayerStateSchema>

export type Op = { ok: true; state: PlayerState } | { ok: false; error: string }
const ok = (state: PlayerState): Op => ({ ok: true, state })
const fail = (error: string): Op => ({ ok: false, error })

export function newPlayer(): PlayerState {
  const s = GEAR.starter
  const first = BAIT.recipes[0]!
  return {
    coins: START_COINS,
    xp: 0,
    // người mới được tặng cần tre (bền nguyên), kèm cành tre miễn phí lúc nào cũng có
    owned: { rods: [s.rod, s.freeRod], lines: [s.line], floats: [s.float], hooks: [s.hook] },
    equipped: { rod: s.rod, line: s.line, float: s.float, rig: s.rig, hook: s.hook },
    depthCm: {},
    stock: { ...BAIT.starterStock },
    // chậu mồi rô phi trộn sẵn: người mới vào là câu được ngay
    bowl: { axes: mixAxes(first.scoops), uses: BAIT.usesPerBowl, label: first.nameVi, recipe: first.id },
    notifyAsked: false,
    hookTipShown: false,
    chum: {},
    quests: { date: '', progress: {}, claimed: [] },
    schema: STATE_SCHEMA_VERSION,
    ach: { tiers: {}, stats: { ...EMPTY_STATS, bestG: {} } },
    title: null,
    cosmetics: { owned: [], equipped: {} },
    seats: {},
    snack: null,
    durability: {},
    liveStock: {},
    hookBait: HOOK_BOWL,
    box: starterBoxState(),
  }
}

/** Đọc từ server/máy; dữ liệu hỏng hoặc thiếu trường thì lấp bằng giá trị mới. Bản lưu cũ được nâng lên bản mới. */
export function parsePlayer(raw: unknown): PlayerState {
  const base = newPlayer()
  const r = PlayerStateSchema.safeParse(migrate({ ...base, ...(typeof raw === 'object' && raw ? raw : {}) }, raw))
  return r.success ? r.data : base
}

/**
 * Nâng bản lưu cũ: chưa có lưỡi câu thì lấp lưỡi khởi đầu; bản 1 (chưa có thành tích) bắt đầu với bộ đếm trống.
 * Các thành tích suy ra được từ sổ tay, sổ sinh vật, cấp (số cá, số loài, kỷ lục...) sẽ mở lại ở lần chấm đầu tiên
 * sau khi tải (store.boot), nên người chơi cũ không mất công.
 */
function migrate(o: Record<string, unknown>, raw: unknown): Record<string, unknown> {
  const from = typeof raw === 'object' && raw && typeof (raw as { schema?: unknown }).schema === 'number' ? (raw as { schema: number }).schema : 1
  const m = withFreeRod(withHookDefaults(o))
  // bản 2 trở về trước: chưa có chỗ ngồi (ngồi chỗ mặc định, đúng như trước), chưa mua gì ở quán
  const world = { ...(from < 3 ? { seats: {}, snack: null } : {}), ...(from < 5 ? { box: starterBoxState() } : {}) }
  // bản 4 trở về trước: chưa có mồi sống, móc mồi từ chậu như trước
  const live = from < 5 ? { liveStock: {}, hookBait: HOOK_BOWL } : {}
  if (from < 2) return { ...m, ...world, ...live, ach: { tiers: {}, stats: { ...EMPTY_STATS, bestG: {} } }, title: null, cosmetics: { owned: [], equipped: {} }, schema: STATE_SCHEMA_VERSION }
  return { ...m, ...world, ...live, schema: STATE_SCHEMA_VERSION }
}

/** Cành tre miễn phí lúc nào cũng có trong túi (bản lưu cũ chưa có thì thêm vào cuối, cần đang lắp giữ nguyên). */
function withFreeRod(o: Record<string, unknown>): Record<string, unknown> {
  const owned = o.owned as { rods?: unknown } | undefined
  if (!owned || typeof owned !== 'object' || !Array.isArray(owned.rods) || owned.rods.includes(GEAR.starter.freeRod)) return o
  return { ...o, owned: { ...owned, rods: [...owned.rods, GEAR.starter.freeRod] } }
}

/** Bản lưu cũ chưa có lưỡi câu: lấp lưỡi khởi đầu vào túi và lắp sẵn, giữ nguyên mọi thứ khác. */
function withHookDefaults(o: Record<string, unknown>): Record<string, unknown> {
  const starter = GEAR.starter.hook
  const owned = o.owned
  const equipped = o.equipped
  return {
    ...o,
    owned: owned && typeof owned === 'object' && !('hooks' in owned) ? { ...owned, hooks: [starter] } : owned,
    equipped: equipped && typeof equipped === 'object' && !('hook' in equipped) ? { ...equipped, hook: starter } : equipped,
  }
}

// ---------------------------------------------------------------- cấp độ

/** Cấp = 1 + căn bậc hai (xp / 60), làm tròn xuống. Cấp 2 ở 60 xp, cấp 3 ở 240, cấp 5 ở 960. */
export function levelOf(xp: number): number {
  return 1 + Math.floor(Math.sqrt(xp / 60))
}
export function xpForLevel(level: number): number {
  return 60 * (level - 1) ** 2
}

/** Một món hay một chỗ câu vừa mở khi lên cấp (để báo lúc lên cấp). */
export interface LevelUnlock {
  kind: 'location' | 'gear' | 'box'
  id: string
  nameVi: string
  en: { name: string }
}

/** Những gì mở khi lên từ cấp `from` tới cấp `to`: chỗ câu, đồ nghề, thùng cá có minLevel trong (from, to]. */
export function levelUnlocks(from: number, to: number): LevelUnlock[] {
  const opened = (l: number) => l > from && l <= to
  return [
    ...LOCATIONS.filter((l) => opened(l.minLevel)).map((l) => ({ kind: 'location' as const, id: l.id, nameVi: l.nameVi, en: l.en })),
    ...[...GEAR.rods, ...GEAR.lines, ...GEAR.floats, ...GEAR.hooks].filter((g) => opened(g.minLevel)).map((g) => ({ kind: 'gear' as const, id: g.id, nameVi: g.nameVi, en: g.en })),
    ...THIEVES.boxes.filter((b) => opened(b.minLevel)).map((b) => ({ kind: 'box' as const, id: b.id, nameVi: b.nameVi, en: b.en })),
  ]
}

export function catchXp(weightG: number, isNewSpecies: boolean): number {
  return Math.max(2, Math.round(weightG / 100)) + (isNewSpecies ? 50 : 0)
}

export function addXp(p: PlayerState, xp: number): PlayerState {
  return { ...p, xp: p.xp + Math.max(0, Math.round(xp)) }
}

// ---------------------------------------------------------------- cửa hàng

type Kind = 'rods' | 'lines' | 'floats' | 'hooks'
const catalog = { rods: GEAR.rods, lines: GEAR.lines, floats: GEAR.floats, hooks: GEAR.hooks }
const slot = { rods: 'rod', lines: 'line', floats: 'float', hooks: 'hook' } as const

export function buyGear(p: PlayerState, kind: Kind, id: string): Op {
  const item = catalog[kind].find((x) => x.id === id)
  if (!item) return fail(tr('err.noItem'))
  if (p.owned[kind].includes(id)) return fail(tr('err.owned'))
  if (levelOf(p.xp) < item.minLevel) return fail(tr('err.level', { n: item.minLevel }))
  if (p.coins < item.priceXu) return fail(tr('err.short', { n: item.priceXu - p.coins }))
  return ok({
    ...p,
    coins: p.coins - item.priceXu,
    owned: { ...p.owned, [kind]: [...p.owned[kind], id] },
    equipped: { ...p.equipped, [slot[kind]]: id },
    // cần mới mua: bền nguyên
    durability: kind === 'rods' ? withoutKey(p.durability, id) : p.durability,
  })
}

function withoutKey<T>(r: Record<string, T>, key: string): Record<string, T> {
  if (!(key in r)) return r
  const { [key]: _drop, ...rest } = r
  void _drop
  return rest
}

/**
 * Gợi ý một lần sau lần tuột lưỡi đầu tiên: lưỡi to kế tiếp so với lưỡi đang buộc, kèm giá.
 * Trả về null nếu đã gợi ý rồi hoặc đang buộc lưỡi to nhất.
 */
export function unhookTip(p: PlayerState): string | null {
  if (p.hookTipShown) return null
  const now = hookOf(p.equipped.hook)
  const next = [...GEAR.hooks].sort((a, b) => a.bestForG[1] - b.bestForG[1]).find((h) => h.bestForG[1] > now.bestForG[1])
  if (!next) return null
  const head = tr('tip.hookHead', { hook: nm(now), kg: kgShort(now.bestForG[1], 2) })
  if (p.owned.hooks.includes(next.id)) return `${head} ${tr('tip.hookOwned', { hook: nm(next).toLowerCase() })}`
  const price = levelOf(p.xp) < next.minLevel ? tr('tip.hookPriceLocked', { n: next.priceXu, level: next.minLevel }) : tr('tip.hookPrice', { n: next.priceXu })
  return `${head} ${tr('tip.hookBuy', { hook: nm(next).toLowerCase(), price })}`
}

/** Rủi ro của một món chưa mua so với bộ đang lắp: dây khoẻ hơn cần thì quá tải cần gãy trước thẻo. */
export function shopRisk(p: PlayerState, kind: Kind, id: string): string | null {
  if (kind === 'lines' && lineOf(id).strength > rodOf(p.equipped.rod).strength) return tr('risk.line', { rod: nm(rodOf(p.equipped.rod)).toLowerCase() })
  if (kind === 'rods' && rodOf(id).strength < lineOf(p.equipped.line).strength) return tr('risk.rod')
  return null
}

export function equip(p: PlayerState, kind: Kind, id: string): Op {
  if (!p.owned[kind].includes(id)) return fail(tr('err.notOwned'))
  return ok({ ...p, equipped: { ...p.equipped, [slot[kind]]: id } })
}

/**
 * Cần gãy (gãy ngang trong trận, hoặc mòn hết độ bền) thì bỏ khỏi túi, muốn dùng lại phải mua cây mới.
 * Lắp lại cần khoẻ nhất còn lại; cành tre miễn phí luôn còn, nên người chơi không bao giờ phải ngồi bờ không cần.
 * Gãy chính cành tre thì bẻ cành khác: vẫn trong túi, bền nguyên.
 */
export function breakRod(p: PlayerState, rodId: string): PlayerState {
  const free = GEAR.starter.freeRod
  const rods = p.owned.rods.filter((id) => id !== rodId || id === free)
  if (!rods.includes(free)) rods.push(free)
  const keep = rods.includes(p.equipped.rod) ? p.equipped.rod : strongestRod(rods)
  return { ...p, owned: { ...p.owned, rods }, equipped: { ...p.equipped, rod: keep }, durability: withoutKey(p.durability, rodId) }
}

// ---------------------------------------------------------------- thùng đựng cá

/** Mua thùng đựng cá (Cửa hàng → Đồ nghề): mua xong dùng luôn. */
export function buyBox(p: PlayerState, id: string): Op {
  const item = THIEVES.boxes.find((b) => b.id === id)
  if (!item) return fail(tr('err.noItem'))
  if (p.box.owned.includes(id)) return fail(tr('err.owned'))
  if (levelOf(p.xp) < item.minLevel) return fail(tr('err.level', { n: item.minLevel }))
  if (p.coins < item.priceXu) return fail(tr('err.short', { n: item.priceXu - p.coins }))
  return ok({ ...p, coins: p.coins - item.priceXu, box: { owned: [...p.box.owned, id], equipped: id } })
}

export function equipBox(p: PlayerState, id: string): Op {
  if (!p.box.owned.includes(id)) return fail(tr('err.notOwned'))
  return ok({ ...p, box: { ...p.box, equipped: id } })
}

/** Thùng đang dùng (id lạ thì về thùng xốp). */
export const boxIn = (p: PlayerState) => boxOf(p.box.owned.includes(p.box.equipped) ? p.box.equipped : undefined)

// ---------------------------------------------------------------- độ bền cần

export const isFreeRod = (rodId: string) => rodId === GEAR.starter.freeRod

/** Độ bền còn lại (điểm) của một cần trong túi. */
export function rodDurability(p: PlayerState, rodId: string): number {
  const max = rodOf(rodId).durability
  return Math.min(max, p.durability[rodId] ?? max)
}

/** Phần độ bền còn lại, 0..1. */
export function rodCondition(p: PlayerState, rodId: string): number {
  return rodDurability(p, rodId) / rodOf(rodId).durability
}

/**
 * Chuyện gì xảy ra với cần sau khi mòn:
 * 'ok' bình thường; 'low' vừa tụt dưới LOW_DURABILITY (báo một lần); 'worn' mòn hết, cần gãy và bỏ khỏi túi;
 * 'twig' cành tre mòn hết, bẻ cành khác (miễn phí).
 */
export type WearEvent = 'ok' | 'low' | 'worn' | 'twig'

/** Mòn cần sau một trận kéo. Cần không có trong túi (đã gãy) thì không làm gì. */
export function wearRod(p: PlayerState, rodId: string, wear: number): { state: PlayerState; event: WearEvent } {
  if (!p.owned.rods.includes(rodId) || wear <= 0) return { state: p, event: 'ok' }
  const max = rodOf(rodId).durability
  const before = rodDurability(p, rodId)
  const after = wearDown(before, wear)
  if (after <= 0) return { state: breakRod(p, rodId), event: isFreeRod(rodId) ? 'twig' : 'worn' }
  const state = { ...p, durability: { ...p.durability, [rodId]: after } }
  // cành tre vốn rất yếu: không nhắc sửa (không sửa được), gãy thì bẻ cành khác
  const low = !isFreeRod(rodId) && before / max >= LOW_DURABILITY && after / max < LOW_DURABILITY
  return { state, event: low ? 'low' : 'ok' }
}

/** Giá sửa cho đầy lại; 0 = không cần sửa hoặc không sửa được (cành tre). */
export function repairCost(p: PlayerState, rodId: string): number {
  const rod = rodOf(rodId)
  return repairCostOf(rod.priceXu, rod.durability, rodDurability(p, rodId))
}

/** Sửa cần cho bền lại như mới. Chỉ sửa được cần còn trong túi (độ bền > 0); mòn hết là gãy, phải mua cây mới. */
export function repairRod(p: PlayerState, rodId: string): Op {
  if (!p.owned.rods.includes(rodId)) return fail(tr('err.notOwned'))
  if (isFreeRod(rodId)) return fail(tr('err.twigRepair'))
  const cost = repairCost(p, rodId)
  if (cost <= 0) return fail(tr('err.repairFull'))
  if (p.coins < cost) return fail(tr('err.short', { n: cost - p.coins }))
  return ok({ ...p, coins: p.coins - cost, durability: withoutKey(p.durability, rodId) })
}

function strongestRod(ids: readonly string[]): string {
  return ids.reduce((best, id) => (rodOf(id).strength > rodOf(best).strength ? id : best))
}

export function buyIngredient(p: PlayerState, id: string): Op {
  const ing = BAIT.ingredients.find((x) => x.id === id)
  if (!ing) return fail(tr('err.noIngredient'))
  if (p.coins < ing.packXu) return fail(tr('err.short', { n: ing.packXu - p.coins }))
  return ok({ ...p, coins: p.coins - ing.packXu, stock: { ...p.stock, [id]: (p.stock[id] ?? 0) + ing.packScoops } })
}

// ---------------------------------------------------------------- mồi

export function mixBowl(p: PlayerState, scoops: Record<string, number>, label: string): Op {
  const total = Object.values(scoops).reduce((a, b) => a + b, 0)
  if (total < 3) return fail(tr('err.bowlMin'))
  for (const [id, n] of Object.entries(scoops)) {
    if (n <= 0) continue
    if ((p.stock[id] ?? 0) < n) return fail(tr('err.notEnough', { name: nm(ingredientOf(id)), n: p.stock[id] ?? 0 }))
  }
  const stock = { ...p.stock }
  for (const [id, n] of Object.entries(scoops)) if (n > 0) stock[id] = (stock[id] ?? 0) - n
  const recipe = matchRecipe(scoops)?.id
  return ok({ ...p, stock, bowl: { axes: mixAxes(scoops), uses: BAIT.usesPerBowl, label, ...(recipe ? { recipe } : {}) } })
}

/**
 * "Mua bù rồi trộn": mua đủ số gói còn thiếu cho bài (giá gói ở Cửa hàng, như buyIngredient) rồi trộn. Không đủ xu
 * cho cả phần mua bù thì không mua gì, không trộn.
 */
export function topUpAndMix(p: PlayerState, scoops: Record<string, number>, label: string): Op {
  const short = shortfallOf(p.stock, scoops)
  const cost = shortfallXu(short)
  if (p.coins < cost) return fail(tr('err.short', { n: cost - p.coins }))
  let q = p
  for (const s of short) {
    for (let i = 0; i < s.packs; i++) {
      const r = buyIngredient(q, s.id)
      if (!r.ok) return r
      q = r.state
    }
  }
  return mixBowl(q, scoops, label)
}

/**
 * Mỗi lần quăng móc một viên mồi (chậu) hoặc một con mồi sống. Hết chậu thì lưỡi không mồi. `locId`: hồ đang câu.
 * Móc cá trong rọng (`net`): không trừ hộp; con cá rời rọng do store lo (store.ts onTransition), ở đây chỉ quay lưỡi
 * về chậu khi đó là con cuối của loài.
 */
export function useBait(p: PlayerState, locId?: string, net: readonly NetFish[] = []): PlayerState {
  const fish = netBaitOnHook(p, locId, net)
  if (fish) {
    const left = netBaits(net, locId).find((b) => b.speciesId === fish.speciesId)!.fish.length - 1
    return left > 0 ? p : { ...p, hookBait: HOOK_BOWL }
  }
  const live = liveOnHook(p, locId)
  if (live) {
    const left = (p.liveStock[live.id] ?? 0) - 1
    // hết hộp thì quay về móc mồi từ chậu
    return { ...p, liveStock: { ...p.liveStock, [live.id]: Math.max(0, left) }, hookBait: left > 0 ? p.hookBait : HOOK_BOWL }
  }
  if (!p.bowl || p.bowl.uses <= 0) return p
  const uses = p.bowl.uses - 1
  return { ...p, bowl: uses > 0 ? { ...p.bowl, uses } : null }
}

// ---------------------------------------------------------------- mồi sống, mồi móc

/** Mua một hộp mồi sống: cộng `hooksPerBox` lần móc. */
export function buyLiveBait(p: PlayerState, id: string): Op {
  const l = liveBaitOf(id)
  if (!l) return fail(tr('err.noIngredient'))
  if (p.coins < l.priceXu) return fail(tr('err.short', { n: l.priceXu - p.coins }))
  return ok({ ...p, coins: p.coins - l.priceXu, liveStock: { ...p.liveStock, [id]: (p.liveStock[id] ?? 0) + l.hooksPerBox } })
}

/**
 * Chọn mồi móc: HOOK_BOWL (chậu đang trộn), một mồi sống còn trong hộp (mồi chỉ dùng ở vài hồ: phải đang ở đó), hoặc
 * một loài cá trong rọng `net` (netHookId) làm được mồi ở hồ này.
 */
export function chooseHookBait(p: PlayerState, choice: string, locId?: string, net: readonly NetFish[] = []): Op {
  if (choice === HOOK_BOWL) return ok({ ...p, hookBait: HOOK_BOWL })
  if (choice.startsWith(HOOK_NET)) {
    const sp = choice.slice(HOOK_NET.length)
    return netBaits(net, locId).some((b) => b.speciesId === sp) ? ok({ ...p, hookBait: choice }) : fail(tr('err.notBait'))
  }
  const l = liveBaitOf(choice)
  if (!l) return fail(tr('err.noIngredient'))
  if (!liveAllowedAt(l, locId)) return fail(tr('err.liveOnlyAt', { name: nm(l), loc: l.onlyAt!.map((x) => nm(LOCATIONS.find((y) => y.id === x)!)).join(', ') }))
  if ((p.liveStock[choice] ?? 0) <= 0) return fail(tr('err.noLive', { name: nm(l) }))
  return ok({ ...p, hookBait: choice })
}

/** Mồi sống này móc được ở hồ `locId` không (mồi có `onlyAt`: chỉ ở các hồ đó; không biết hồ thì không). */
export function liveAllowedAt(l: Pick<LiveBait, 'onlyAt'>, locId: string | undefined): boolean {
  return !l.onlyAt || (!!locId && l.onlyAt.includes(locId))
}

/**
 * Mồi sống đang móc (đang chọn, còn trong hộp, và dùng được ở hồ `locId`); không có = móc từ chậu. Cá mồi sống chỉ
 * dùng ở Sông Amazon: ở hồ khác lưỡi quay về chậu, lựa chọn vẫn giữ cho lần sau ra sông.
 */
export function liveOnHook(p: PlayerState, locId?: string, net: readonly NetFish[] = []): LiveBait | undefined {
  if (p.hookBait === HOOK_BOWL) return undefined
  if (p.hookBait.startsWith(HOOK_NET)) {
    const fish = netBaitOnHook(p, locId, net)
    return fish && locId ? catchBaitFor(locId, fish.weightG) : undefined
  }
  const l = liveBaitOf(p.hookBait)
  return l && (p.liveStock[l.id] ?? 0) > 0 && liveAllowedAt(l, locId) ? l : undefined
}

/** Lần quăng tới có mồi trên lưỡi không (mồi sống còn hộp, hoặc chậu còn lần móc). */
export function hasHookBait(p: PlayerState, locId?: string, net: readonly NetFish[] = []): boolean {
  return !!liveOnHook(p, locId, net) || (!!p.bowl && p.bowl.uses > 0)
}

/** Mồi sống làm được từ cá vừa câu ở hồ `locId` (LiveBait.fromCatch): con nặng tới maxG. Không có thì undefined. */
export function catchBaitFor(locId: string, weightG: number): LiveBait | undefined {
  return BAIT.liveBaits.find((l) => l.fromCatch && weightG <= l.fromCatch.maxG && liveAllowedAt(l, locId))
}

/** Con cá trong rọng, đủ để làm mồi (CatchRecord) */
export type NetFish = Pick<CatchRecord, 'id' | 'speciesId' | 'weightG'>
/** Lựa chọn mồi móc là cá trong rọng: `net:<speciesId>` (netHookId) */
export const HOOK_NET = 'net:'
export const netHookId = (speciesId: string) => HOOK_NET + speciesId

/**
 * Cá trong rọng làm mồi được ở hồ `locId` (LiveBait.fromCatch: Sông Amazon, con tới 5 kg), gom theo loài. Mỗi loài
 * xếp con nhẹ nhất trước (móc con nhẹ trước, để dành con to); các loài xếp theo con nhẹ nhất của loài.
 */
export function netBaits(net: readonly NetFish[], locId: string | undefined): { speciesId: string; fish: NetFish[] }[] {
  if (!locId) return []
  const by = new Map<string, NetFish[]>()
  for (const f of net) {
    if (!catchBaitFor(locId, f.weightG)) continue
    const list = by.get(f.speciesId)
    if (list) list.push(f)
    else by.set(f.speciesId, [f])
  }
  const rows = [...by].map(([speciesId, fish]) => ({ speciesId, fish: fish.sort((a, b) => a.weightG - b.weightG || a.id.localeCompare(b.id)) }))
  return rows.sort((a, b) => a.fish[0]!.weightG - b.fish[0]!.weightG || a.speciesId.localeCompare(b.speciesId))
}

/** Con cá sẽ móc ở lần quăng tới khi đang chọn một loài trong rọng: con nhẹ nhất của loài đó. Không có thì undefined. */
export function netBaitOnHook(p: PlayerState, locId: string | undefined, net: readonly NetFish[]): NetFish | undefined {
  if (!p.hookBait.startsWith(HOOK_NET)) return undefined
  const sp = p.hookBait.slice(HOOK_NET.length)
  return netBaits(net, locId).find((b) => b.speciesId === sp)?.fish[0]
}

// ---------------------------------------------------------------- cân phao

export function soundBottom(p: PlayerState, loc: Location): PlayerState {
  const rig = rigOf(p.equipped.rig)
  return { ...p, depthCm: { ...p.depthCm, [loc.id]: loc.bottomDepthCm + rig.bottomOffsetCm } }
}

export function nudgeDepth(p: PlayerState, loc: Location, deltaCm: number): PlayerState {
  const cur = p.depthCm[loc.id] ?? loc.bottomDepthCm - 30
  return { ...p, depthCm: { ...p.depthCm, [loc.id]: Math.max(20, Math.min(loc.bottomDepthCm + 40, cur + deltaCm)) } }
}

/** Đổi kiểu cân thì độ sâu đã dò dời theo (giữ nguyên "đáy" người chơi đã tìm). */
export function setRig(p: PlayerState, loc: Location, rigId: string): PlayerState {
  const next = { ...p, equipped: { ...p.equipped, rig: rigId } }
  if (p.depthCm[loc.id] === undefined) return next
  const delta = rigOf(rigId).bottomOffsetCm - rigOf(p.equipped.rig).bottomOffsetCm
  return { ...next, depthCm: { ...p.depthCm, [loc.id]: p.depthCm[loc.id]! + delta } }
}

// ---------------------------------------------------------------- mồi xả, ổ

/** Độ đậm gộp hai kiểu xả (0..1): đủ cho chỗ chỉ cần biết có ổ hay không (gợi ý, hình vẽ). */
export function chumLevel(p: PlayerState, locId: string, t: number): number {
  return chumSpotLevel(p.chum[locId], t)
}

/** Độ đậm từng kiểu xả (ổ đáy, cột lửng) ở một địa điểm tại t. */
export function chumLevels(p: PlayerState, locId: string, t: number): ChumLevels {
  return chumLevelsAt(p.chum[locId], t)
}

/**
 * Xả mồi một lần kiểu `mode` (mặc định ổ đáy) ở chỗ `throwM` (m từ bờ, xem sim/chum.ts chumThrowM): tốn vài lần móc
 * trong chậu, ổ kiểu đó đậm thêm (tối đa 1) và dịch về chỗ mới.
 */
export function throwChum(p: PlayerState, locId: string, t: number, mode: ChumMode = 'bottom', throwM?: number): Op {
  const need = chumUses(mode)
  if (!p.bowl || p.bowl.uses < need) return fail(tr('err.chumBowl'))
  const uses = p.bowl.uses - need
  return ok({ ...p, bowl: uses > 0 ? { ...p.bowl, uses } : null, chum: { ...p.chum, [locId]: addChum(p.chum[locId], mode, t, throwM) } })
}

// ---------------------------------------------------------------- chỗ ngồi, quán nước

/** Dây đang ở dưới nước (đang quăng, chờ, cá rỉa, đang kéo): không đứng dậy được. */
export function lineOut(phase: Phase): boolean {
  return phase === 'charging' || phase === 'sinking' || phase === 'waiting' || phase === 'fighting' || phase === 'landable'
}

/** Chỗ đang ngồi ở một địa điểm (bản lưu cũ, id lạ: chỗ mặc định). */
export function seatIdAt(p: PlayerState, loc: Location): string {
  return seatOf(loc, p.seats[loc.id]).id
}

/**
 * Đổi chỗ ngồi. Chỉ khi đã nhấc cần; chỗ có người ngồi thì không được. Như ngoài đời: dời chỗ là mất ổ mồi đã xả
 * và độ sâu đã dò ở chỗ cũ (mỗi chỗ đáy khác nhau), phải dò lại.
 */
export function changeSeat(p: PlayerState, loc: Location, seatId: string, phase: Phase, takenBy?: string | null): Op {
  if (lineOut(phase)) return fail(tr('err.lineOut'))
  if (!seatsOf(loc).some((s) => s.id === seatId)) return fail(tr('err.noSeat'))
  if (seatIdAt(p, loc) === seatId) return fail(tr('err.sameSeat'))
  if (takenBy) return fail(tr('err.seatTaken', { who: takenBy }))
  const { [loc.id]: _depth, ...depthCm } = p.depthCm
  const { [loc.id]: _chum, ...chum } = p.chum
  void _depth
  void _chum
  return ok({ ...p, seats: { ...p.seats, [loc.id]: seatId }, depthCm, chum })
}

export function stallItemOf(id: string): StallItem | undefined {
  return STALL.items.find((x) => x.id === id)
}

/** Mua đồ ăn uống ở quán nước: chỉ tốn xu, không đổi gì trong chuyện câu. */
export function buySnack(p: PlayerState, itemId: string, t: number): Op {
  const item = stallItemOf(itemId)
  if (!item) return fail(tr('err.noSnack'))
  if (p.coins < item.priceXu) return fail(tr('err.short', { n: item.priceXu - p.coins }))
  return ok({ ...p, coins: p.coins - item.priceXu, snack: { id: item.id, at: t } })
}

/** Món đang để cạnh người câu (hết hạn sau ttlMs: uống xong rồi). */
export function snackNow(p: PlayerState, t: number, ttlMs: number): StallItem | undefined {
  // t có thể làm tròn xuống (vẽ lại thưa): món vừa mua "trong tương lai" vài giây vẫn tính là đang có
  if (!p.snack || t - p.snack.at > ttlMs) return undefined
  return stallItemOf(p.snack.id)
}

export function canFishAt(p: PlayerState, loc: Location): boolean {
  return levelOf(p.xp) >= loc.minLevel
}

// ---------------------------------------------------------------- nhiệm vụ

export function questsToday(p: PlayerState, date: string): PlayerState {
  const q = rollover(p.quests, date)
  return q === p.quests ? p : { ...p, quests: q }
}

export function setQuests(p: PlayerState, quests: QuestState): PlayerState {
  return { ...p, quests }
}

export function claimQuest(p: PlayerState, q: Quest): Op {
  if ((p.quests.progress[q.id] ?? 0) < q.target) return fail(tr('err.questOpen'))
  if (p.quests.claimed.includes(q.id)) return fail(tr('err.claimed'))
  return ok({ ...p, coins: p.coins + q.rewardXu, xp: p.xp + q.rewardXp, quests: { ...p.quests, claimed: [...p.quests.claimed, q.id] } })
}

/** Mồi trên lưỡi cho Setup: mồi sống (vị và loại mồi) hoặc chậu mồi trộn. */
function hookSetup(p: PlayerState, locId: string, net: readonly NetFish[]): Pick<Setup, 'bait' | 'live'> {
  const live = liveOnHook(p, locId, net)
  if (live) return { bait: live.axes, live }
  return { bait: p.bowl && p.bowl.uses > 0 ? p.bowl.axes : null }
}

/** `biteMul`: hệ số cắn theo loài từ tin chợ cá của ngày bắt đầu ca (game/news.ts biteMulsOf). */
/** `flood`: ngày mưa lũ (Weather.flood) của ca đang câu. `net`: cá trong rọng (móc làm mồi được ở Sông Amazon). */
export function setupFor(p: PlayerState, loc: Location, waterTempC: number, t = 0, weather?: WeatherKind, biteMul?: Readonly<Record<string, number>>, flood?: boolean, net: readonly NetFish[] = []): Setup {
  const rod = rodOf(p.equipped.rod)
  const line = lineOf(p.equipped.line)
  return {
    ...hookSetup(p, loc.id, net),
    rig: rigOf(p.equipped.rig),
    float: floatOf(p.equipped.float),
    line,
    depthCm: p.depthCm[loc.id] ?? null,
    waterTempC,
    strength: rod.strength * line.strength,
    rodStrength: rod.strength,
    lineStrength: line.strength,
    rodId: rod.id,
    ratingH: rod.ratingH,
    castBonusM: rod.castBonusM,
    chum: t ? chumLevel(p, loc.id, t) : 0,
    chumLevels: t ? chumLevels(p, loc.id, t) : { bottom: 0, column: 0 },
    chumSpots: chumSpotsOf(p.chum[loc.id]),
    hook: hookOf(p.equipped.hook),
    seatId: seatIdAt(p, loc),
    ...(weather ? { weather } : {}),
    ...(biteMul && Object.keys(biteMul).length ? { biteMul } : {}),
    ...(flood ? { flood: true } : {}),
  }
}

// ---------------------------------------------------------------- ca câu, bán cá

export function buyTicket(p: PlayerState, loc: Location, hours: number): Op {
  const ticket = loc.tickets.find((x) => x.hours === hours)
  if (!ticket) return fail(tr('err.noTicket'))
  if (p.coins < ticket.priceXu) return fail(tr('err.ticketShort', { n: ticket.priceXu - p.coins, h: ticketLength(hours) }))
  return ok({ ...p, coins: p.coins - ticket.priceXu })
}

export { releaseXp, salePrice } from './keepnet'

/**
 * Buộc lại thẻo và lưỡi mới sau khi mất thẻo (hồ có `snapCostXu`, Sông Amazon): đứt thẻo, gãy cần (thẻo, lưỡi đi theo
 * cá), cá to cắt đứt thẻo lúc đớp con cá đang kéo, cắt dây thoát cá sấu. Thiếu xu thì trừ hết số đang có (không âm). Kết quả khác: không tốn.
 */
export function snapCost(p: PlayerState, loc: Pick<Location, 'snapCostXu'>, r: Result): { state: PlayerState; paid: number } {
  const cost = loc.snapCostXu ?? 0
  const lost = r.kind === 'broke' || r.kind === 'rod_broke' || r.kind === 'caiman_cut' || (r.kind === 'robbed' && r.cut)
  if (cost <= 0 || !lost) return { state: p, paid: 0 }
  const paid = Math.min(cost, p.coins)
  return { state: paid > 0 ? { ...p, coins: p.coins - paid } : p, paid }
}

/** Bán cả rọng. Loài Sách Đỏ (mustRelease) không bán được: không tính xu (game/keepnet.ts). */
export function sell(p: PlayerState, fish: readonly { speciesId: string; weightG: number }[], factor = 1): { state: PlayerState; earned: number } {
  const earned = fish.reduce((a, f) => a + (mustRelease(f.speciesId) ? 0 : salePrice(f.speciesId, f.weightG, factor)), 0)
  return { state: { ...p, coins: p.coins + earned }, earned }
}
export { mustRelease, RED_BOOK_RELEASE_XP } from './keepnet'
