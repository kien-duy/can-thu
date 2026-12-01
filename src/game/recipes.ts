/**
 * Bài mồi trong bảng Chuẩn bị → Mồi: bài đó cho loài nào, hợp bao nhiêu với nước hôm nay (cùng hàm khẩu vị theo
 * nhiệt độ như phần tự trộn, `baitMatch`), và bài nào được chọn sẵn khi mở bảng từ chỗ khác (nút "Trộn bài này" ở
 * bảng Nhiệm vụ gọi `useGame.getState().openTrayWithRecipe(...)`). Hàm thuần, test được ngoài trình duyệt.
 */
import { BAIT, type Recipe, type Species, speciesOf } from '../content'
import { baitMatch, mixAxes } from '../sim/setup'

/** Một loài bài này nhắm tới, và độ hợp với nước hôm nay (0..1). */
export interface RecipeFit {
  species: Species
  match: number
}

/** Các loài trong `for` của bài, kèm độ hợp với nước `water` °C; loài hợp nhất trước. */
export function recipeFit(recipe: Pick<Recipe, 'for' | 'scoops'>, water: number): RecipeFit[] {
  const axes = mixAxes(recipe.scoops)
  return recipe.for
    .map((id) => {
      const species = speciesOf(id)
      return { species, match: baitMatch(species, axes, water) }
    })
    .sort((a, b) => b.match - a.match)
}

/** Bài cần chọn sẵn khi mở Chuẩn bị: một bài có sẵn (theo id), hoặc một chậu tự trộn (số muỗng từng nguyên liệu). */
export type TrayRecipe = { kind: 'recipe'; recipe: Recipe } | { kind: 'custom'; scoops: Record<string, number> }

/** Đầu vào của openTrayWithRecipe: id bài trong content/bait.json, đối tượng bài, hoặc chỉ số muỗng. */
export type TrayRecipeInput = string | Pick<Recipe, 'id'> | { scoops: Record<string, number> }

const sameScoops = (a: Record<string, number>, b: Record<string, number>) => {
  const ka = Object.keys(a).filter((k) => a[k]! > 0)
  const kb = Object.keys(b).filter((k) => b[k]! > 0)
  return ka.length === kb.length && ka.every((k) => a[k] === b[k])
}

/**
 * Đọc yêu cầu mở Chuẩn bị với một bài cho trước. Id lạ, số muỗng sai (không nguyên dương, nguyên liệu không có) thì
 * null: bảng vẫn mở ở tab Mồi, không chọn gì. Số muỗng trùng một bài có sẵn thì coi là bài đó.
 */
export function trayRecipeOf(input: TrayRecipeInput): TrayRecipe | null {
  if (typeof input === 'string' || 'id' in input) {
    const id = typeof input === 'string' ? input : input.id
    const recipe = BAIT.recipes.find((r) => r.id === id)
    return recipe ? { kind: 'recipe', recipe } : null
  }
  const known = new Set(BAIT.ingredients.map((i) => i.id))
  const entries = Object.entries(input.scoops ?? {})
  if (entries.length === 0 || entries.some(([id, n]) => !known.has(id) || !Number.isInteger(n) || n < 0) || entries.every(([, n]) => n === 0)) return null
  const scoops = Object.fromEntries(entries.filter(([, n]) => n > 0))
  const recipe = BAIT.recipes.find((r) => sameScoops(r.scoops, scoops))
  return recipe ? { kind: 'recipe', recipe } : { kind: 'custom', scoops }
}

/** Trộn chậu mới mà chậu đang dùng còn từ chừng này lần móc thì hỏi lại trước (bỏ chậu đang dùng). */
export const CONFIRM_MIX_FROM_USES = 5

export const shouldConfirmMix = (bowl: { uses: number } | null | undefined) => !!bowl && bowl.uses >= CONFIRM_MIX_FROM_USES
