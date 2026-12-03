/**
 * Bài mồi trong bảng Chuẩn bị → Mồi: bài đó cho loài nào, hợp bao nhiêu với nước hôm nay (cùng hàm khẩu vị theo
 * nhiệt độ như phần tự trộn, `baitMatch`), và bài nào được chọn sẵn khi mở bảng từ chỗ khác (nút "Trộn bài này" ở
 * bảng Nhiệm vụ gọi `useGame.getState().openTrayWithRecipe(...)`). Hàm thuần, test được ngoài trình duyệt.
 */
import { AXES, BAIT, ingredientOf, type Location, type Recipe, type Seat, type Species, speciesOf } from '../content'
import { hourFactor } from '../sim/bite'
import { seatedLocation } from '../sim/seat'
import { baitMatch, effectivePrefs, mixAxes } from '../sim/setup'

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

// ---------------------------------------------------------------- bài mẫu, "Tự động trộn"

/**
 * Bài mẫu chỉ hợp vị tối đa ngần này (chủ dự án chốt 2026-12-03): người tự trộn tay đúng bài lên được gần 100 %, nên
 * người chịu tìm hiểu vẫn có lợi. Giới hạn nằm ngay trong bài mẫu, chép y bài sang Tự trộn cũng chỉ được ngần này.
 */
export const TEMPLATE_CAP = 0.8
/** Bài mẫu dùng tối đa ngần này muỗng (bài trong content/bait.json dùng 5–9 muỗng). */
export const TEMPLATE_MAX_SCOOPS = 9
/**
 * Bài mẫu dùng ít nhất ngần này muỗng. Chậu trộn tay chỉ cần 3 (player.mixBowl), nhưng bài 3 muỗng trông như trộn
 * dở; bài trong content/bait.json dùng 5–9 muỗng.
 */
export const TEMPLATE_MIN_SCOOPS = 5
/**
 * Bài kém bài sát trần nhất không quá ngần này vẫn tính là "gần trần như nhau"; trong nhóm đó chọn bài ít loại nguyên
 * liệu, ít muỗng nhất, rẻ nhất cho dễ đọc, dễ mua. 0,01 = 1 điểm phần trăm: chữ "80 %" trên bài vẫn đúng (79,x làm tròn lên 80).
 */
export const TEMPLATE_SLACK = 0.01

export interface TemplateOpts {
  /** trần hợp vị, mặc định TEMPLATE_CAP; 1 = bài tốt nhất trộn được (mô hình kinh tế dùng để so) */
  cap?: number
  /** tối đa bao nhiêu muỗng, mặc định TEMPLATE_MAX_SCOOPS */
  maxScoops?: number
}

/** Một bài mẫu: số muỗng từng nguyên liệu và độ hợp vị với loài nhắm tới ở nhiệt độ nước đó. */
export interface TemplateMix {
  speciesId: string
  waterTempC: number
  scoops: Record<string, number>
  match: number
}

/**
 * Mọi cách chia TEMPLATE_MIN_SCOOPS..max muỗng cho các nguyên liệu trộn chậu, kèm vị của chậu (`mixAxes`), tính một
 * lần rồi giữ trong mảng số (cỡ 90 nghìn tổ hợp: mảng đối tượng chậm gấp mấy chục lần khi chấm điểm từng loài).
 */
interface ComboTable {
  ids: readonly string[]
  count: number
  /** count × số nguyên liệu: số muỗng */
  scoops: Uint8Array
  /** count × 4 (theo AXES): vị của chậu */
  axes: Float64Array
  total: Uint8Array
  kinds: Uint8Array
  /** tiền nguyên liệu của chậu, xu (giá gói ÷ số muỗng mỗi gói, như Cửa hàng) */
  cost: Float64Array
}
const tables = new Map<number, ComboTable>()
function comboTable(max: number): ComboTable {
  const hit = tables.get(max)
  if (hit) return hit
  // mồi sống (BAIT.liveBaits) là mồi móc riêng, không nằm trong BAIT.ingredients
  const ids = BAIT.ingredients.map((i) => i.id)
  const k = ids.length
  const rows: number[][] = []
  const n = ids.map(() => 0)
  const walk = (i: number, left: number, total: number) => {
    if (i === k) {
      if (total >= TEMPLATE_MIN_SCOOPS) rows.push([...n])
      return
    }
    for (let x = 0; x <= left; x++) {
      n[i] = x
      walk(i + 1, left - x, total + x)
    }
    n[i] = 0
  }
  walk(0, max, 0)
  const t: ComboTable = {
    ids,
    count: rows.length,
    scoops: new Uint8Array(rows.length * k),
    axes: new Float64Array(rows.length * AXES.length),
    total: new Uint8Array(rows.length),
    kinds: new Uint8Array(rows.length),
    cost: new Float64Array(rows.length),
  }
  // vị của chậu: đúng phép tính, đúng thứ tự cộng của mixAxes (src/sim/setup.ts), không tạo đối tượng cho từng tổ hợp
  const ing = BAIT.ingredients.map((i) => AXES.map((a) => i.axes[a]))
  const perScoop = BAIT.ingredients.map((i) => i.packXu / i.packScoops)
  const strong = (x: number, total: number) => Math.min(1, (x / total) * 2.2)
  rows.forEach((r, c) => {
    let total = 0
    let kinds = 0
    let cost = 0
    for (let j = 0; j < k; j++) {
      t.scoops[c * k + j] = r[j]!
      total += r[j]!
      cost += perScoop[j]! * r[j]!
      if (r[j]! > 0) kinds++
    }
    const acc = [0, 0, 0, 0]
    for (let j = 0; j < k; j++) if (r[j]! > 0) for (let a = 0; a < 4; a++) acc[a]! += ing[j]![a]! * r[j]!
    const o = c * 4
    t.axes[o] = strong(acc[0]!, total)
    t.axes[o + 1] = strong(acc[1]!, total)
    t.axes[o + 2] = strong(acc[2]!, total)
    t.axes[o + 3] = Math.min(1, Math.max(0, 0.35 + acc[3]! / total))
    t.total[c] = total
    t.kinds[c] = kinds
    t.cost[c] = cost
  })
  tables.set(max, t)
  return t
}

const templateCache = new Map<string, TemplateMix | null>()

/**
 * Bài mẫu cho một loài ở nhiệt độ nước này: duyệt mọi cách chia 5..9 muỗng cho các nguyên liệu trộn chậu (~91 nghìn
 * tổ hợp), tính hợp vị như `baitMatch` (khẩu vị đã lệch theo nhiệt độ, `effectivePrefs`), lấy bài sát trần nhất mà
 * không vượt trần. Trong các bài kém bài đó không quá TEMPLATE_SLACK: ít loại nguyên liệu nhất, rồi ít muỗng nhất, rồi
 * rẻ nhất (đỡ phải mua giun, ốc xay đắt khi bột rẻ cũng ra gần như vậy), rồi hợp vị cao nhất (hoà nữa thì tổ hợp duyệt
 * trước, nên kết quả tất định). Không tổ hợp nào dưới trần thì null. Kết
 * quả nhớ theo loài, nhiệt độ, trần.
 */
export function templateMix(species: Species, waterTempC: number, opts: TemplateOpts = {}): TemplateMix | null {
  const cap = opts.cap ?? TEMPLATE_CAP
  const max = opts.maxScoops ?? TEMPLATE_MAX_SCOOPS
  const key = `${species.id}|${waterTempC}|${cap}|${max}`
  if (templateCache.has(key)) return templateCache.get(key)!
  const t = comboTable(max)
  const p = effectivePrefs(species, waterTempC)
  const [p0, p1, p2, p3] = AXES.map((a) => p[a]) as [number, number, number, number]
  // cùng phép tính, cùng thứ tự cộng với baitMatch (src/sim/setup.ts), nên ra đúng số đó
  const score = (c: number) => {
    const o = c * 4
    const d = Math.abs(p0 - t.axes[o]!) + Math.abs(p1 - t.axes[o + 1]!) + Math.abs(p2 - t.axes[o + 2]!) + Math.abs(p3 - t.axes[o + 3]!)
    return Math.max(0, 1 - d / AXES.length / 0.6)
  }
  let top = -1
  for (let c = 0; c < t.count; c++) {
    const m = score(c)
    if (m <= cap && m > top) top = m
  }
  let best = -1
  let bestM = -1
  if (top > 0) {
    for (let c = 0; c < t.count; c++) {
      const m = score(c)
      if (m > cap || m < top - TEMPLATE_SLACK) continue
      if (best < 0) {
        best = c
        bestM = m
        continue
      }
      const dk = t.kinds[c]! - t.kinds[best]!
      const dt = t.total[c]! - t.total[best]!
      const dc = t.cost[c]! - t.cost[best]!
      if (dk < 0 || (dk === 0 && (dt < 0 || (dt === 0 && (dc < -1e-9 || (Math.abs(dc) <= 1e-9 && m > bestM)))))) {
        best = c
        bestM = m
      }
    }
  }
  let out: TemplateMix | null = null
  if (best >= 0) {
    const scoops: Record<string, number> = {}
    t.ids.forEach((id, j) => {
      const x = t.scoops[best * t.ids.length + j]!
      if (x > 0) scoops[id] = x
    })
    out = { speciesId: species.id, waterTempC, scoops, match: baitMatch(species, mixAxes(scoops), waterTempC) }
  }
  if (templateCache.size > 4000) templateCache.clear()
  templateCache.set(key, out)
  return out
}

// ---------------------------------------------------------------- bài mẫu của hồ đang câu

/** Loài có bài mẫu và nằm trong ô chọn loài: loài thường gặp. Cá hiếm trở lên không có bài riêng (xem lakeTemplates). */
const listed = (s: Species) => s.rarity === 'common'

/**
 * Trọng số cắn của từng loài lúc này ở hồ, chỗ ngồi, giờ này: trọng số ở hồ × độ nghiêng chỗ ngồi × giờ ăn (cùng các hàm
 * sim dùng lúc quăng: seatedLocation, hourFactor). Chưa tính mồi, tầng nước: đây là "cá nào đang nhiều", để chọn bài.
 * Loài nặng nhất trước.
 */
export function biteWeightsNow(loc: Location, seat: Seat | undefined, hour: number): { species: Species; weight: number }[] {
  const seated = seat ? seatedLocation(loc, seat) : loc
  return seated.species
    .map((ls) => {
      const species = speciesOf(ls.id)
      return { species, weight: ls.weight * hourFactor(species, hour) }
    })
    .sort((a, b) => b.weight - a.weight)
}

/** Các loài chọn được trong ô chọn loài của "Tự động trộn": loài thường gặp ăn mồi trộn (không phải cá săn mồi), nhiều cá trước. */
export function mixTargets(loc: Location, seat: Seat | undefined, hour: number): Species[] {
  return biteWeightsNow(loc, seat, hour)
    .filter((w) => listed(w.species) && w.species.diet !== 'predator')
    .map((w) => w.species)
}

/**
 * Loài chính cho "Tự động trộn": loài thường gặp ăn mồi trộn có trọng số cắn cao nhất lúc này. Hồ chỉ có cá săn mồi
 * (chưa có hồ nào như vậy) thì null.
 */
export function mainMixSpecies(loc: Location, seat: Seat | undefined, hour: number): Species | null {
  return mixTargets(loc, seat, hour)[0] ?? null
}

/**
 * Loài khác vào chung bài với một loài đã có bài nếu bài đó hợp nó không kém bài riêng của nó quá ngần này (và vẫn
 * không vượt trần): khẩu vị gần như nhau thì một bài là đủ, danh sách ngắn hơn.
 */
export const TEMPLATE_GROUP_SLACK = 0.03

export type LakeTemplate =
  /** một bài trộn: nhắm loài đầu tiên trong `fits` (loài nhiều cá nhất của nhóm), các loài sau ăn chung bài */
  | { kind: 'mix'; template: TemplateMix; fits: RecipeFit[] }
  /** cá săn mồi: không ăn mồi trộn, chỉ ăn mồi sống móc riêng */
  | { kind: 'live'; species: Species[] }

/**
 * Bài mẫu của hồ đang câu, tính lại theo nước ở chỗ ngồi lúc này: mỗi loài thường gặp (hoặc mỗi nhóm loài khẩu vị gần
 * nhau) một bài trộn, nhiều cá trước; cá săn mồi gộp thành một dòng "Ăn mồi sống" ở cuối. Cá ăn cỏ, ăn lọc (trắm cỏ,
 * mè) vẫn ăn mồi trộn nên có bài như thường.
 *
 * Cá hiếm, rất hiếm, huyền thoại không có bài: mỗi loài chỉ chừng 1 % số lượt cắn trở xuống, thêm bài cho chúng làm danh
 * sách dài mà gần như không đổi số cá; phần lớn lại cùng khẩu vị với một loài thường (chép koi, chép kính như chép; rô
 * phi bạch tạng như rô phi đen), nên bài của loài thường đã hợp. Cá hiếm vẫn là phần thưởng cho người tự tìm hiểu.
 */
export function lakeTemplates(loc: Location, seat: Seat | undefined, hour: number, waterTempC: number): LakeTemplate[] {
  const rows: { kind: 'mix'; template: TemplateMix; fits: RecipeFit[] }[] = []
  const live: Species[] = []
  for (const { species } of biteWeightsNow(loc, seat, hour)) {
    if (!listed(species)) continue
    if (species.diet === 'predator') {
      live.push(species)
      continue
    }
    const own = templateMix(species, waterTempC)
    if (!own) continue
    let joined = false
    for (const r of rows) {
      const m = baitMatch(species, mixAxes(r.template.scoops), waterTempC)
      if (m <= TEMPLATE_CAP && m >= own.match - TEMPLATE_GROUP_SLACK) {
        r.fits.push({ species, match: m })
        joined = true
        break
      }
    }
    if (!joined) rows.push({ kind: 'mix', template: own, fits: [{ species, match: own.match }] })
  }
  return live.length ? [...rows, { kind: 'live', species: live }] : rows
}

// ---------------------------------------------------------------- thiếu nguyên liệu: mua bù

/** Một nguyên liệu không đủ cho bài: thiếu mấy muỗng, phải mua mấy gói (Cửa hàng bán theo gói), hết bao nhiêu xu. */
export interface Shortfall {
  id: string
  short: number
  packs: number
  xu: number
}

/** Nguyên liệu trong kho còn thiếu cho bài này, theo giá gói ở Cửa hàng (player.buyIngredient). Đủ hết thì mảng rỗng. */
export function shortfallOf(stock: Readonly<Record<string, number>>, scoops: Readonly<Record<string, number>>): Shortfall[] {
  const out: Shortfall[] = []
  for (const [id, n] of Object.entries(scoops)) {
    const short = n - (stock[id] ?? 0)
    if (short <= 0) continue
    const ing = ingredientOf(id)
    const packs = Math.ceil(short / ing.packScoops)
    out.push({ id, short, packs, xu: packs * ing.packXu })
  }
  return out
}

export const shortfallXu = (s: readonly Shortfall[]): number => s.reduce((a, x) => a + x.xu, 0)
