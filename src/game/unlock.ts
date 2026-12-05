/**
 * Tài khoản test mở khoá hết (chỉ dùng cho lệnh `npm run unlock`, scripts/unlock.ts; game không gọi hàm này,
 * không có nút, đường dẫn hay tham số URL nào dẫn tới đây). Hàm thuần trên bản lưu PlayerState.
 *
 * Mở: mọi địa điểm (cấp đủ cho mọi mốc minLevel), mọi đồ nghề trong content/gear.json (bền nguyên), nhiều mồi của
 * mọi nguyên liệu, mọi đồ trang trí, 1.000.000 xu, các lời nhắc lần đầu (xin bật thông báo, gợi ý lưỡi to) coi như
 * đã hiện. Giữ nguyên: sổ tay và cá đã câu (nằm ở bảng catches, không ở bản lưu), sinh vật đã gặp, thành tích
 * (bậc, bộ đếm), danh hiệu, nhiệm vụ, đồ đang lắp, chậu mồi, độ sâu đã dò, chỗ ngồi.
 * Quán nước không có "sở hữu" (mua xong là uống), nên không có gì để mở.
 */
import { BAIT, COSMETICS, GEAR, LOCATIONS, QUESTS } from '../content'
import { levelOf, type PlayerState, STATE_SCHEMA_VERSION, xpForLevel } from './player'

export const UNLOCK_COINS = 1_000_000
/** Số muỗng mỗi nguyên liệu (mỗi chậu tốn vài muỗng). */
export const UNLOCK_STOCK = 999

/** Cấp cao nhất mà một nội dung nào đó đòi (địa điểm, đồ nghề, nhiệm vụ ngày). */
export const UNLOCK_LEVEL = Math.max(
  ...LOCATIONS.map((l) => l.minLevel),
  ...[...GEAR.rods, ...GEAR.lines, ...GEAR.floats, ...GEAR.hooks].map((g) => g.minLevel),
  ...QUESTS.templates.map((q) => q.minLevel ?? 1),
)

const union = (have: readonly string[], add: readonly { id: string }[]) => [...have, ...add.map((x) => x.id).filter((id) => !have.includes(id))]

export function unlockAll(p: PlayerState): PlayerState {
  const stock = { ...p.stock }
  for (const ing of BAIT.ingredients) stock[ing.id] = Math.max(stock[ing.id] ?? 0, UNLOCK_STOCK)
  return {
    ...p,
    coins: Math.max(p.coins, UNLOCK_COINS),
    // xp vừa đủ cấp cao nhất cần dùng, không hơn: thành tích "Lên tay" (cấp 3, 5, 8) còn bậc để thử
    xp: levelOf(p.xp) >= UNLOCK_LEVEL ? p.xp : xpForLevel(UNLOCK_LEVEL),
    owned: {
      rods: union(p.owned.rods, GEAR.rods),
      lines: union(p.owned.lines, GEAR.lines),
      floats: union(p.owned.floats, GEAR.floats),
      hooks: union(p.owned.hooks, GEAR.hooks),
    },
    // không có khoá = còn nguyên (player.ts rodDurability)
    durability: {},
    stock,
    // món trả tiền thật (premium) không mở ở đây: chỉ có khi server cấp quyền (npm run entitlement)
    cosmetics: { ...p.cosmetics, owned: union(p.cosmetics.owned, COSMETICS.filter((c) => !c.premium)) },
    notifyAsked: true,
    hookTipShown: true,
    schema: STATE_SCHEMA_VERSION,
  }
}
