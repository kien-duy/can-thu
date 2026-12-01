import { describe, expect, it } from 'vitest'
import { BAIT, LOCATIONS, QUESTS } from '../content'
import { mixBowl, newPlayer, parsePlayer } from './player'
import { advanceQuests, bowlRecipeId, dailyQuests, freshQuestState, matchRecipe, recipeMissing, templateLevel } from './quests'

const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10))

describe('nhiệm vụ bài mồi', () => {
  it('mỗi ngày đúng một nhiệm vụ bài mồi, ở hồ người chơi đã mở, tất định theo ngày', () => {
    for (const level of [1, 2, 4, 9]) {
      for (const d of days) {
        const qs = dailyQuests(d, level)
        const rec = qs.filter((q) => q.kind === 'catch_recipe')
        expect(rec).toHaveLength(1)
        expect(qs).toHaveLength(QUESTS.perDay + 1)
        const r = rec[0]!
        expect(LOCATIONS.find((l) => l.id === r.location)!.minLevel).toBeLessThanOrEqual(level)
        expect(r.target).toBeGreaterThanOrEqual(1)
        expect(r.target).toBeLessThanOrEqual(3)
        expect(r.text).toContain(BAIT.recipes.find((x) => x.id === r.recipe)!.nameVi)
      }
    }
    expect(dailyQuests('2026-12-01', 4)).toEqual(dailyQuests('2026-12-01', 4))
  })

  it('số con, số kg luôn nằm trong khoảng ghi ở mẫu (trước đây làm tròn lên có thể vượt mức trên)', () => {
    for (const d of days) {
      for (const q of dailyQuests(d, 9)) {
        const t = QUESTS.templates.find((x) => x.id === q.templateId)!
        if (t.n && q.kind !== 'catch_weight' && q.kind !== 'profit_shift') {
          expect(q.target).toBeGreaterThanOrEqual(t.n[0])
          expect(q.target).toBeLessThanOrEqual(t.n[1])
        }
        if (t.kg) expect(q.minWeightG! / 1000).toBeLessThanOrEqual(t.kg[1])
      }
    }
  })

  it('ba nhiệm vụ đầu vẫn là nhiệm vụ thường (bài mồi bốc sau cùng, không đổi bộ cũ)', () => {
    for (const d of days) {
      const ids = dailyQuests(d, 1)
        .slice(0, QUESTS.perDay)
        .map((q) => q.kind)
      expect(ids).not.toContain('catch_recipe')
    }
  })

  it('cấp lên thì mở thêm bài mồi ở hồ mới; mẫu bài mồi thưởng cao hơn mẫu thường', () => {
    const at = (level: number) => new Set(days.flatMap((d) => dailyQuests(d, level).filter((q) => q.kind === 'catch_recipe').map((q) => q.location)))
    expect([...at(1)]).toEqual(['ho_dong_xanh'])
    expect(at(4).has('ho_nui_may')).toBe(true)
    const recipe = QUESTS.templates.filter((t) => t.kind === 'catch_recipe')
    const plain = QUESTS.templates.filter((t) => t.kind !== 'catch_recipe')
    const avg = (ts: typeof recipe) => ts.reduce((a, t) => a + (t.rewardXu[0] + t.rewardXu[1]) / 2, 0) / ts.length
    expect(avg(recipe)).toBeGreaterThan(avg(plain))
    for (const t of recipe) expect(templateLevel(t)).toBe(LOCATIONS.find((l) => l.id === t.location)!.minLevel)
  })

  it('chỉ tính cá đúng loài, đúng hồ, câu bằng đúng bài', () => {
    const q = dailyQuests('2026-12-01', 9).find((x) => x.kind === 'catch_recipe')!
    const base = { type: 'catch' as const, speciesId: q.species!, weightG: 500, locationId: q.location!, recipeId: q.recipe }
    const step = (e: Parameters<typeof advanceQuests>[2]) => advanceQuests(freshQuestState('2026-12-01'), [q], e).state.progress[q.id] ?? 0
    expect(step(base)).toBe(1)
    expect(step({ ...base, recipeId: undefined })).toBe(0)
    expect(step({ ...base, recipeId: q.recipe === 'giun' ? 'oc' : 'giun' })).toBe(0)
    expect(step({ ...base, locationId: 'khong_co' })).toBe(0)
    expect(step({ ...base, speciesId: 'khong_co' })).toBe(0)
  })
})

describe('nhận bài của chậu mồi', () => {
  const roPhi = BAIT.recipes.find((r) => r.id === 'ro_phi')!
  it('đúng bài có sẵn, hay gấp đôi bài, thì khớp; thêm, bớt nguyên liệu hay lệch tỉ lệ thì không', () => {
    expect(matchRecipe(roPhi.scoops)?.id).toBe('ro_phi')
    expect(matchRecipe(Object.fromEntries(Object.entries(roPhi.scoops).map(([k, n]) => [k, n * 2])))?.id).toBe('ro_phi')
    // 4:3:1:1 → 5:3:1:1: bột nền 50% so với 44%, lệch hơn 5 điểm
    expect(matchRecipe({ ...roPhi.scoops, bot_nen: 5 })).toBeUndefined()
    // chậu lớn: 13:10:3:3 ≈ 4:3:1:1, mỗi thứ lệch dưới 5 điểm
    expect(matchRecipe({ bot_nen: 13, bot_tom: 10, tinh_chua: 3, cam_rang: 3 })?.id).toBe('ro_phi')
    expect(matchRecipe({ ...roPhi.scoops, bot_ra: 1 })).toBeUndefined()
    expect(matchRecipe({ bot_nen: 4, bot_tom: 3, tinh_chua: 1 })).toBeUndefined()
    // muỗng 0 coi như không có
    expect(matchRecipe({ ...roPhi.scoops, bot_ra: 0 })?.id).toBe('ro_phi')
    expect(matchRecipe({})).toBeUndefined()
  })
  it('mọi bài có sẵn đều nhận ra chính nó', () => {
    for (const r of BAIT.recipes) expect(matchRecipe(r.scoops)?.id).toBe(r.id)
  })
  it('trộn chậu ghi bài vào chậu; bản lưu cũ không có bài thì nhận theo tên', () => {
    const p = { ...newPlayer(), stock: { bot_nen: 20, bot_tom: 20, tinh_chua: 20, cam_rang: 20, bot_ra: 20 } }
    const r = mixBowl(p, roPhi.scoops, 'Tự trộn')
    expect(r.ok && r.state.bowl?.recipe).toBe('ro_phi')
    const c = mixBowl(p, { bot_nen: 3, bot_ra: 3 }, 'Tự trộn')
    expect(c.ok && c.state.bowl && 'recipe' in c.state.bowl).toBe(false)
    expect(newPlayer().bowl?.recipe).toBe(BAIT.recipes[0]!.id)
    const old = parsePlayer({ ...newPlayer(), bowl: { axes: newPlayer().bowl!.axes, uses: 10, label: roPhi.nameVi } })
    expect(bowlRecipeId(old.bowl)).toBe('ro_phi')
    expect(bowlRecipeId({ label: 'Tự trộn' })).toBeUndefined()
    expect(bowlRecipeId(null)).toBeUndefined()
  })
  it('liệt kê nguyên liệu còn thiếu theo số muỗng', () => {
    expect(recipeMissing({ bot_nen: 4, bot_tom: 1, tinh_chua: 1 }, 'ro_phi')).toEqual([
      { id: 'bot_tom', short: 2 },
      { id: 'cam_rang', short: 1 },
    ])
    expect(recipeMissing(roPhi.scoops, 'ro_phi')).toEqual([])
  })
})
