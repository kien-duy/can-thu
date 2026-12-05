/**
 * Đồ trang trí: CHỈ đổi hình thức. Không hàm nào ở đây được đụng tới setupFor, sim cá cắn, kéo cá hay giá bán;
 * test `cosmetics.test.ts` chạy cùng một lượt câu có và không có đồ trang trí, kết quả phải y hệt.
 * Hàm thuần, trả về Op như player.ts.
 */
import { COSMETICS, type Cosmetic, type CosmeticSlot } from '../content'
import { t } from '../i18n'
import type { Op, PlayerState } from './player'

export const SLOTS: readonly CosmeticSlot[] = ['float', 'outfit', 'line', 'seat', 'shade']
/** Tên ô đồ trang trí theo ngôn ngữ đang dùng. */
export const slotLabel = (slot: CosmeticSlot): string => t(`slot.${slot}`)

/** Hình mặc định khi chưa dùng đồ nào (giống hệt hình trước khi có đồ trang trí). */
export const DEFAULT_LOOK = {
  floatColours: ['#C2410C', '#F2C94C', '#C2410C', '#1E2A2F'] as readonly string[],
  /** dây trong mặt cắt 2D và trong cảnh 3D (cảnh 3D dùng vàng đậm hơn cho nổi trên trời sáng) */
  line2d: '#e8f25a',
  line3d: '#ffd54a',
  shirt: '#4f7a8c',
  hat: '#e9d9a6',
  hatRim: '#b9a46c',
}

export interface Look {
  floatId: string
  floatColours: readonly string[]
  lineId: string
  line2d: string
  line3d: string
  outfitId: string
  shirt: string
  hat: string
  hatRim: string
  seat: { id: string; colour: string; stripe: string } | null
  shade: { id: string; colour: string; stripe: string } | null
}

const byId = new Map(COSMETICS.map((c) => [c.id, c]))
export const cosmeticOf = (id: string): Cosmetic | undefined => byId.get(id)

/** id các món trả tiền thật (content/cosmetics.json `premium: true`, issue #2). Chưa món nào có. */
export const PREMIUM_IDS: ReadonlySet<string> = new Set(COSMETICS.filter((c) => c.premium).map((c) => c.id))

/**
 * Quyền sở hữu server cấp (GET /api/entitlements, sku trùng id đồ trang trí) là nguồn sự thật cho món trả tiền thật:
 * món premium chỉ nằm trong túi khi có trong `ents`; có trong bản lưu mà không có quyền (sửa localStorage, bản cũ
 * trước khi hoàn tiền) thì bỏ khỏi túi và thôi dùng. Món server cấp (premium hay cấp tay cho món thường) thì có trong
 * túi. Server cũng lọc y vậy khi lưu (server/entitlements.ts stripPremium). Không đổi gì thì trả về đúng `p`.
 * `premium`: chỉ để test thay danh sách món trả tiền thật.
 */
export function applyEntitlements(p: PlayerState, ents: readonly string[], premium: ReadonlySet<string> = PREMIUM_IDS): PlayerState {
  const has = new Set(ents)
  const kept = p.cosmetics.owned.filter((id) => !premium.has(id) || has.has(id))
  const added = [...has].filter((id) => (byId.has(id) || premium.has(id)) && !kept.includes(id))
  const ownedChanged = added.length > 0 || kept.length !== p.cosmetics.owned.length
  const equipped = { ...p.cosmetics.equipped }
  let equipChanged = false
  for (const slot of SLOTS) {
    const id = equipped[slot]
    if (id && premium.has(id) && !has.has(id)) {
      delete equipped[slot]
      equipChanged = true
    }
  }
  if (!ownedChanged && !equipChanged) return p
  return { ...p, cosmetics: { owned: ownedChanged ? [...kept, ...added] : p.cosmetics.owned, equipped: equipChanged ? equipped : p.cosmetics.equipped } }
}

/**
 * Đang thử một món ở Cửa hàng (nút "Thử", issue #7): chỉ sống trong phiên (store.ts `tryOn`), KHÔNG nằm trong
 * PlayerState nên không bao giờ được lưu. Món chưa có cũng thử được.
 */
export interface TryOn {
  slot: CosmeticSlot
  id: string
}

/** Thử món này: null nếu id lạ. */
export function tryOnOf(id: string): TryOn | null {
  const c = byId.get(id)
  return c ? { slot: c.slot, id } : null
}

/**
 * Món đang dùng ở một ô; món không có trong túi hoặc không còn trong content thì coi như không dùng. Đang thử món
 * ở ô này thì món thử thắng.
 */
function worn(p: PlayerState, slot: CosmeticSlot, tryOn?: TryOn | null): Cosmetic | undefined {
  if (tryOn?.slot === slot) {
    const c = byId.get(tryOn.id)
    if (c && c.slot === slot) return c
  }
  const id = p.cosmetics.equipped[slot]
  if (!id || !p.cosmetics.owned.includes(id)) return undefined
  const c = byId.get(id)
  return c && c.slot === slot ? c : undefined
}

/** Hình đang mặc, đã lấp mặc định: FloatView, CrossSection, Scene3D đọc từ đây. `tryOn`: món đang thử (không lưu). */
export function lookOf(p: PlayerState, tryOn?: TryOn | null): Look {
  const f = worn(p, 'float', tryOn)
  const l = worn(p, 'line', tryOn)
  const o = worn(p, 'outfit', tryOn)
  const s = worn(p, 'seat', tryOn)
  const sh = worn(p, 'shade', tryOn)
  return {
    floatId: f?.id ?? 'mac_dinh',
    floatColours: f?.colours ?? DEFAULT_LOOK.floatColours,
    lineId: l?.id ?? 'mac_dinh',
    line2d: l?.colour ?? DEFAULT_LOOK.line2d,
    line3d: l?.colour ?? DEFAULT_LOOK.line3d,
    outfitId: o?.id ?? 'mac_dinh',
    shirt: o?.shirt ?? DEFAULT_LOOK.shirt,
    hat: o?.hat ?? DEFAULT_LOOK.hat,
    hatRim: o?.hatRim ?? DEFAULT_LOOK.hatRim,
    seat: s ? { id: s.id, colour: s.colour!, stripe: s.stripe! } : null,
    shade: sh ? { id: sh.id, colour: sh.colour!, stripe: sh.stripe! } : null,
  }
}

/** Mua bằng xu: trừ xu, cho vào túi, dùng luôn. Đồ chỉ mở bằng thành tích thì không mua được. */
export function buyCosmetic(p: PlayerState, id: string): Op {
  const c = byId.get(id)
  if (!c) return { ok: false, error: t('err.noItem') }
  if (p.cosmetics.owned.includes(id)) return { ok: false, error: t('err.owned') }
  // món trả tiền thật: không bao giờ mua bằng xu (content cũng cấm premium có priceXu)
  if (c.premium) return { ok: false, error: t('err.premium') }
  if (c.priceXu === undefined) return { ok: false, error: t('err.achOnly') }
  if (p.coins < c.priceXu) return { ok: false, error: t('err.short', { n: c.priceXu - p.coins }) }
  return {
    ok: true,
    state: { ...p, coins: p.coins - c.priceXu, cosmetics: { owned: [...p.cosmetics.owned, id], equipped: { ...p.cosmetics.equipped, [c.slot]: id } } },
  }
}

/** Dùng một món (id) hoặc bỏ dùng cả ô (null, về hình mặc định). */
export function equipCosmetic(p: PlayerState, slot: CosmeticSlot, id: string | null): Op {
  if (id === null) {
    const equipped = { ...p.cosmetics.equipped }
    delete equipped[slot]
    return { ok: true, state: { ...p, cosmetics: { ...p.cosmetics, equipped } } }
  }
  const c = byId.get(id)
  if (!c || c.slot !== slot) return { ok: false, error: t('err.noItem') }
  if (!p.cosmetics.owned.includes(id)) return { ok: false, error: t('err.notOwned') }
  return { ok: true, state: { ...p, cosmetics: { ...p.cosmetics, equipped: { ...p.cosmetics.equipped, [slot]: id } } } }
}

/** Thành tích tặng đồ: cho vào túi (không tự dùng, để không đổi hình người chơi đã chọn). Đã có thì giữ nguyên. */
export function grantCosmetic(p: PlayerState, id: string): PlayerState {
  if (p.cosmetics.owned.includes(id) || !byId.has(id) || PREMIUM_IDS.has(id)) return p
  return { ...p, cosmetics: { ...p.cosmetics, owned: [...p.cosmetics.owned, id] } }
}
