/**
 * Mua bằng xu ở Cửa hàng: hỏi lại món đắt, hoàn tác món rẻ (issue #9). Hàm thuần, trả về Op như player.ts.
 *
 * Món giá từ CONFIRM_MIN_XU trở lên thì hỏi lại trước khi mua (bảng ConfirmPurchase); món rẻ hơn thì mua ngay, thông
 * báo "Đã mua" có nút "Hoàn tác" trong UNDO_MS. Hoàn tác chỉ làm khi trả lại được đúng như cũ: trả đủ số xu đã trả,
 * bỏ món khỏi túi, lắp lại món đang dùng trước đó; món đã dùng (cần đã mòn, mồi đã móc bớt) thì không hoàn tác.
 */
import { BAIT, COSMETICS, type CosmeticSlot, GEAR, THIEVES } from '../content'
import { t } from '../i18n'
import { buyCosmetic } from './cosmetics'
import { buyBox, buyGear, buyIngredient, buyLiveBait, HOOK_BOWL, type Op, type PlayerState, repairCost, repairRod } from './player'

/**
 * Ngưỡng hỏi lại (xu). Là ngưỡng trải nghiệm, không phải số cân bằng: món dưới ngưỡng (gói nguyên liệu 8–30 xu, hộp
 * mồi sống 25–45 xu, lưỡi nhỏ 80 xu) mua thường xuyên, hỏi lại mỗi lần thì phiền; từ 100 xu (đồ trang trí rẻ nhất,
 * cần, dây, thùng) là khoản chạm nhầm thì tiếc, nên hỏi.
 */
export const CONFIRM_MIN_XU = 100
/** Thời gian còn bấm được "Hoàn tác" (ms), bằng thời gian thông báo có nút còn hiện (store.ts TOAST_ACTION_MS). */
export const UNDO_MS = 10_000

export type GearKind = 'rods' | 'lines' | 'floats' | 'hooks'

/** Món muốn mua. */
export type Purchase =
  | { kind: 'gear'; gear: GearKind; id: string }
  | { kind: 'ingredient'; id: string }
  | { kind: 'live'; id: string }
  | { kind: 'box'; id: string }
  | { kind: 'cosmetic'; id: string }
  /** sửa cần (id = cần): giá theo phần đã mòn */
  | { kind: 'repair'; id: string }

/** Biên nhận một lần mua: đủ để trả lại đúng như cũ. */
export type Receipt = Purchase & {
  price: number
  /** lúc mua (ms) */
  at: number
  /** món đang dùng ở ô đó trước khi mua (đồ nghề, thùng, đồ trang trí); undefined = ô trống */
  prev?: string
  /** số đơn vị đã cộng vào kho (muỗng nguyên liệu, lần móc mồi sống) */
  qty?: number
  /** độ bền (điểm) của cần trước khi sửa */
  dur?: number
}

const gearSlot = { rods: 'rod', lines: 'line', floats: 'float', hooks: 'hook' } as const

/** Giá một món (xu) với người chơi này; món lạ thì 0. */
export function priceOf(p: PlayerState, item: Purchase): number {
  switch (item.kind) {
    case 'repair':
      return repairCost(p, item.id)
    case 'gear':
      return (GEAR[item.gear] as readonly { id: string; priceXu: number }[]).find((x) => x.id === item.id)?.priceXu ?? 0
    case 'ingredient':
      return BAIT.ingredients.find((x) => x.id === item.id)?.packXu ?? 0
    case 'live':
      return BAIT.liveBaits.find((x) => x.id === item.id)?.priceXu ?? 0
    case 'box':
      return THIEVES.boxes.find((x) => x.id === item.id)?.priceXu ?? 0
    case 'cosmetic':
      return COSMETICS.find((x) => x.id === item.id)?.priceXu ?? 0
  }
}

/** Món này có phải hỏi lại trước khi mua không. */
export const needsConfirm = (price: number): boolean => price >= CONFIRM_MIN_XU

/** Còn thiếu bao nhiêu xu để mua (0 = đủ). */
export const shortOf = (p: PlayerState, price: number): number => Math.max(0, price - p.coins)

/** Mua: gọi đúng hàm mua của player.ts / cosmetics.ts. */
export function buy(p: PlayerState, item: Purchase): Op {
  switch (item.kind) {
    case 'gear':
      return buyGear(p, item.gear, item.id)
    case 'ingredient':
      return buyIngredient(p, item.id)
    case 'live':
      return buyLiveBait(p, item.id)
    case 'box':
      return buyBox(p, item.id)
    case 'cosmetic':
      return buyCosmetic(p, item.id)
    case 'repair':
      return repairRod(p, item.id)
  }
}

const slotOfCosmetic = (id: string): CosmeticSlot | undefined => COSMETICS.find((c) => c.id === id)?.slot

/** Mua và ghi biên nhận (đọc trạng thái trước khi mua để biết món đang dùng cũ). */
export function buyWithReceipt(p: PlayerState, item: Purchase, at: number): { ok: true; state: PlayerState; receipt: Receipt } | { ok: false; error: string } {
  const r = buy(p, item)
  if (!r.ok) return r
  const price = p.coins - r.state.coins
  const base = { ...item, price, at }
  switch (item.kind) {
    case 'gear':
      return { ok: true, state: r.state, receipt: { ...base, prev: p.equipped[gearSlot[item.gear]] } }
    case 'box':
      return { ok: true, state: r.state, receipt: { ...base, prev: p.box.equipped } }
    case 'cosmetic': {
      const slot = slotOfCosmetic(item.id)
      return { ok: true, state: r.state, receipt: { ...base, prev: slot ? p.cosmetics.equipped[slot] : undefined } }
    }
    case 'ingredient':
      return { ok: true, state: r.state, receipt: { ...base, qty: (r.state.stock[item.id] ?? 0) - (p.stock[item.id] ?? 0) } }
    case 'live':
      return { ok: true, state: r.state, receipt: { ...base, qty: (r.state.liveStock[item.id] ?? 0) - (p.liveStock[item.id] ?? 0) } }
    case 'repair':
      return { ok: true, state: r.state, receipt: { ...base, dur: p.durability[item.id] } }
  }
}

const without = (xs: readonly string[], id: string) => xs.filter((x) => x !== id)
/** Kho sau khi trả lại: về 0 thì bỏ hẳn mục đó (như lúc chưa từng mua). */
function minus(r: Readonly<Record<string, number>>, id: string, n: number): Record<string, number> {
  const { [id]: have = 0, ...rest } = r
  return have - n > 0 ? { ...rest, [id]: have - n } : rest
}

/**
 * Hoàn tác một lần mua: trả đủ xu, bỏ món, lắp lại món cũ. Quá UNDO_MS, món không còn trong túi, cần đã mòn, mồi đã
 * dùng bớt thì không làm gì (trả lỗi), để hoàn tác không bao giờ cho người chơi lời hơn hay mất gì.
 */
export function undoPurchase(p: PlayerState, r: Receipt, now: number): Op {
  if (now - r.at > UNDO_MS) return { ok: false, error: t('err.undoLate') }
  const gone = { ok: false as const, error: t('err.undoUsed') }
  const coins = p.coins + r.price
  switch (r.kind) {
    case 'gear': {
      if (!p.owned[r.gear].includes(r.id)) return gone
      // cần đã câu (mòn đi) thì không trả lại; cần mới mua không có mục độ bền (bền nguyên)
      if (r.gear === 'rods' && r.id in p.durability) return gone
      const key = gearSlot[r.gear]
      const owned = without(p.owned[r.gear], r.id)
      const back = p.equipped[key] === r.id ? (r.prev && owned.includes(r.prev) ? r.prev : undefined) : p.equipped[key]
      if (!back) return gone
      return { ok: true, state: { ...p, coins, owned: { ...p.owned, [r.gear]: owned }, equipped: { ...p.equipped, [key]: back } } }
    }
    case 'box': {
      if (!p.box.owned.includes(r.id)) return gone
      const owned = without(p.box.owned, r.id)
      const back = p.box.equipped === r.id ? (r.prev && owned.includes(r.prev) ? r.prev : owned[0]) : p.box.equipped
      if (!back) return gone
      return { ok: true, state: { ...p, coins, box: { owned, equipped: back } } }
    }
    case 'cosmetic': {
      const slot = slotOfCosmetic(r.id)
      if (!slot || !p.cosmetics.owned.includes(r.id)) return gone
      const owned = without(p.cosmetics.owned, r.id)
      const equipped = { ...p.cosmetics.equipped }
      if (equipped[slot] === r.id) {
        if (r.prev && owned.includes(r.prev)) equipped[slot] = r.prev
        else delete equipped[slot]
      }
      return { ok: true, state: { ...p, coins, cosmetics: { owned, equipped } } }
    }
    case 'ingredient': {
      const qty = r.qty ?? 0
      const have = p.stock[r.id] ?? 0
      if (qty <= 0 || have < qty) return gone
      return { ok: true, state: { ...p, coins, stock: minus(p.stock, r.id, qty) } }
    }
    case 'live': {
      const qty = r.qty ?? 0
      const have = p.liveStock[r.id] ?? 0
      if (qty <= 0 || have < qty) return gone
      const left = have - qty
      return { ok: true, state: { ...p, coins, liveStock: minus(p.liveStock, r.id, qty), hookBait: p.hookBait === r.id && left <= 0 ? HOOK_BOWL : p.hookBait } }
    }
    case 'repair': {
      // cần đã câu tiếp (mòn lại) hay đã gãy thì không trả lại
      if (r.dur === undefined || !p.owned.rods.includes(r.id) || r.id in p.durability) return gone
      return { ok: true, state: { ...p, coins, durability: { ...p.durability, [r.id]: r.dur } } }
    }
  }
}
