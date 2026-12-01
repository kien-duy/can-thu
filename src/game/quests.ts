/**
 * Nhiệm vụ ngày: mỗi ngày (theo giờ máy) một bộ 3 nhiệm vụ, tất định theo ngày và cấp,
 * nên tải lại trang hay đổi máy vẫn thấy cùng bộ. Tiến độ lưu trong player state.
 */
import { BAIT, locationOf, QUESTS, type QuestTemplate, type Recipe } from '../content'
import { interpolate, nm, tc } from '../i18n'
import { between, createRng } from '../sim/rng'

export interface Quest {
  id: string
  templateId: string
  kind: QuestTemplate['kind']
  text: string
  target: number
  rewardXu: number
  rewardXp: number
  species?: string
  location?: string
  minWeightG?: number
  /** nhiệm vụ bài mồi: id bài trong bait.json */
  recipe?: string
}

export interface QuestState {
  date: string
  progress: Record<string, number>
  claimed: string[]
}

export type QuestEvent =
  /** recipeId: bài của chậu mồi lúc quăng (xem bowlRecipeId), không có = mồi tự trộn không khớp bài nào hoặc lưỡi không mồi */
  | { type: 'catch'; speciesId: string; weightG: number; locationId: string; recipeId?: string }
  | { type: 'sighting' }
  | { type: 'profit_shift' }

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Cấp cần để nhận một mẫu nhiệm vụ: minLevel của mẫu, và với nhiệm vụ gắn hồ thì cả cấp mở hồ đó. */
export function templateLevel(t: QuestTemplate): number {
  return Math.max(t.minLevel ?? 1, t.location ? locationOf(t.location).minLevel : 1)
}

function pick(rng: () => number, pool: readonly QuestTemplate[], k: number): QuestTemplate[] {
  const left = [...pool]
  const picked: QuestTemplate[] = []
  while (picked.length < k && left.length > 0) picked.push(left.splice(Math.floor(rng() * left.length), 1)[0]!)
  return picked
}

/**
 * Bộ nhiệm vụ ngày: `perDay` nhiệm vụ thường rồi `recipePerDay` nhiệm vụ bài mồi.
 * Nhiệm vụ bài mồi bốc sau cùng (cùng dãy số ngẫu nhiên), nên ba nhiệm vụ thường vẫn y như trước khi có bài mồi.
 */
export function dailyQuests(date: string, level: number): Quest[] {
  const rng = createRng(hash(`quests:${date}`))
  const open = QUESTS.templates.filter((t) => templateLevel(t) <= level)
  const plain = open.filter((t) => t.kind !== 'catch_recipe')
  const picked = pick(rng, plain, QUESTS.perDay)
  const rolled = picked.map((t) => roll(rng, t, date))
  const recipes = pick(rng, open.filter((t) => t.kind === 'catch_recipe'), QUESTS.recipePerDay)
  return [...rolled, ...recipes.map((t) => roll(rng, t, date))]
}

function roll(rng: () => number, t: QuestTemplate, date: string): Quest {
  const n = t.n ? Math.floor(between(rng, t.n[0], t.n[1] + 0.999)) : 1
  const kg = t.kg ? Math.floor(between(rng, t.kg[0], t.kg[1] + 0.999)) : undefined
  const reward = Math.round(between(rng, t.rewardXu[0], t.rewardXu[1]) / 5) * 5
  return {
    id: `${date}:${t.id}`,
    templateId: t.id,
    kind: t.kind,
    text: interpolate(tc(t, 'text'), {
      n: Math.floor(n),
      kg: kg ?? '',
      recipe: t.recipe ? nm(recipeOf(t.recipe)) : '',
      location: t.location ? nm(locationOf(t.location)) : '',
    }),
    target: t.kind === 'catch_weight' || t.kind === 'profit_shift' ? 1 : Math.floor(n),
    rewardXu: reward,
    rewardXp: t.rewardXp,
    species: t.species,
    location: t.location,
    minWeightG: kg !== undefined ? kg * 1000 : undefined,
    recipe: t.recipe,
  }
}

// ---------------------------------------------------------------- bài mồi

export function recipeOf(id: string): Recipe {
  const r = BAIT.recipes.find((x) => x.id === id)
  if (!r) throw new Error(`no recipe ${id}`)
  return r
}

/** Lệch tối đa (theo phần của cả chậu) của mỗi nguyên liệu so với bài, để chậu tự trộn vẫn tính là đúng bài. */
export const RECIPE_SHARE_TOLERANCE = 0.05

/**
 * Chậu trộn từ `scoops` có đúng bài nào không. Đúng bài khi: cùng bộ nguyên liệu với bài (không thêm, không thiếu
 * thứ nào), và phần của từng nguyên liệu trong chậu lệch phần của nó trong bài không quá 5 điểm phần trăm.
 * Bấm bài có sẵn, hay tự trộn gấp đôi, gấp ba bài, đều khớp; chậu nhỏ thì gần như phải đúng tỉ lệ từng muỗng.
 */
export function matchRecipe(scoops: Readonly<Record<string, number>>): Recipe | undefined {
  const used = Object.entries(scoops).filter(([, n]) => n > 0)
  const total = used.reduce((a, [, n]) => a + n, 0)
  if (total <= 0) return undefined
  return BAIT.recipes.find((r) => {
    const want = Object.entries(r.scoops)
    if (want.length !== used.length) return false
    const rTotal = want.reduce((a, [, n]) => a + n, 0)
    return want.every(([id, n]) => {
      const have = scoops[id] ?? 0
      return have > 0 && Math.abs(have / total - n / rTotal) <= RECIPE_SHARE_TOLERANCE + 1e-9
    })
  })
}

/** Bài của chậu mồi. Bản lưu cũ chưa ghi `recipe` thì nhận theo nhãn (bấm bài có sẵn thì nhãn là tên bài). */
export function bowlRecipeId(bowl: { label: string; recipe?: string } | null | undefined): string | undefined {
  if (!bowl) return undefined
  return bowl.recipe ?? BAIT.recipes.find((r) => r.nameVi === bowl.label)?.id
}

/** Nguyên liệu còn thiếu để trộn bài (id, số muỗng còn thiếu). */
export function recipeMissing(stock: Readonly<Record<string, number>>, recipeId: string): { id: string; short: number }[] {
  return Object.entries(recipeOf(recipeId).scoops)
    .map(([id, n]) => ({ id, short: n - (stock[id] ?? 0) }))
    .filter((x) => x.short > 0)
}

export function freshQuestState(date: string): QuestState {
  return { date, progress: {}, claimed: [] }
}

/** Sang ngày mới thì xoá tiến độ cũ. */
export function rollover(q: QuestState | undefined, date: string): QuestState {
  return q && q.date === date ? q : freshQuestState(date)
}

function matches(q: Quest, e: QuestEvent): boolean {
  switch (q.kind) {
    case 'catch_count':
      return e.type === 'catch'
    case 'catch_species':
      return e.type === 'catch' && e.speciesId === q.species
    case 'catch_weight':
      return e.type === 'catch' && e.weightG >= (q.minWeightG ?? 0)
    case 'catch_at':
      return e.type === 'catch' && e.locationId === q.location
    case 'catch_recipe':
      return e.type === 'catch' && e.speciesId === q.species && e.locationId === q.location && e.recipeId === q.recipe
    case 'sighting':
      return e.type === 'sighting'
    case 'profit_shift':
      return e.type === 'profit_shift'
  }
}

/** Ghi nhận một sự kiện; trả về state mới và các nhiệm vụ vừa hoàn thành. */
export function advanceQuests(state: QuestState, quests: readonly Quest[], e: QuestEvent): { state: QuestState; completed: Quest[] } {
  const progress = { ...state.progress }
  const completed: Quest[] = []
  for (const q of quests) {
    const cur = progress[q.id] ?? 0
    if (cur >= q.target || !matches(q, e)) continue
    progress[q.id] = cur + 1
    if (cur + 1 >= q.target) completed.push(q)
  }
  return { state: { ...state, progress }, completed }
}

export function canClaim(state: QuestState, q: Quest): boolean {
  return (state.progress[q.id] ?? 0) >= q.target && !state.claimed.includes(q.id)
}
