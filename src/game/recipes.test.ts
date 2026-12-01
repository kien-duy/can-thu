import { describe, expect, it } from 'vitest'
import { BAIT, speciesOf } from '../content'
import { baitMatch, mixAxes } from '../sim/setup'
import { CONFIRM_MIX_FROM_USES, recipeFit, shouldConfirmMix, trayRecipeOf } from './recipes'

const recipe = (id: string) => BAIT.recipes.find((r) => r.id === id)!

describe('bài mồi: cho loài nào, hợp bao nhiêu với nước hôm nay', () => {
  it('đúng các loài trong `for`, độ hợp bằng hàm khẩu vị theo nhiệt độ (như phần tự trộn), loài hợp nhất trước', () => {
    for (const r of BAIT.recipes) {
      for (const water of [20, 26, 32]) {
        const fit = recipeFit(r, water)
        expect(fit.map((f) => f.species.id).sort()).toEqual([...r.for].sort())
        for (const f of fit) expect(f.match).toBeCloseTo(baitMatch(speciesOf(f.species.id), mixAxes(r.scoops), water))
        for (let i = 1; i < fit.length; i++) expect(fit[i - 1]!.match).toBeGreaterThanOrEqual(fit[i]!.match)
      }
    }
  })

  it('bài rô phi hợp rô phi đen hơn khi nước ấm (nước ấm cá thèm tanh, chua)', () => {
    const at = (w: number) => recipeFit(recipe('ro_phi'), w).find((f) => f.species.id === 'ro_phi_den')!.match
    expect(at(30)).toBeGreaterThan(at(21))
  })
})

describe('mở Chuẩn bị với một bài cho trước', () => {
  it('id bài, đối tượng bài: chọn đúng bài đó', () => {
    expect(trayRecipeOf('chep_thom')).toEqual({ kind: 'recipe', recipe: recipe('chep_thom') })
    expect(trayRecipeOf(recipe('giun'))).toEqual({ kind: 'recipe', recipe: recipe('giun') })
    expect(trayRecipeOf({ id: 'oc' })).toEqual({ kind: 'recipe', recipe: recipe('oc') })
  })

  it('số muỗng trùng một bài có sẵn thì là bài đó; khác thì là chậu tự trộn', () => {
    expect(trayRecipeOf({ scoops: { ...recipe('tram_chua').scoops } })).toEqual({ kind: 'recipe', recipe: recipe('tram_chua') })
    expect(trayRecipeOf({ scoops: { bot_nen: 3, bot_tom: 2, giun_dat: 0 } })).toEqual({ kind: 'custom', scoops: { bot_nen: 3, bot_tom: 2 } })
  })

  it('id lạ, nguyên liệu lạ, số muỗng sai: không chọn gì', () => {
    expect(trayRecipeOf('khong_co')).toBeNull()
    expect(trayRecipeOf({ scoops: {} })).toBeNull()
    expect(trayRecipeOf({ scoops: { bot_nen: 0 } })).toBeNull()
    expect(trayRecipeOf({ scoops: { vang: 2 } })).toBeNull()
    expect(trayRecipeOf({ scoops: { bot_nen: 1.5 } })).toBeNull()
    expect(trayRecipeOf({ scoops: { bot_nen: -1 } })).toBeNull()
  })
})

describe('hỏi lại trước khi trộn chậu mới', () => {
  it('chậu đang dùng còn từ 5 lần móc thì hỏi; ít hơn, hết, chưa có chậu thì trộn luôn', () => {
    expect(CONFIRM_MIX_FROM_USES).toBe(5)
    expect(shouldConfirmMix({ uses: 40 })).toBe(true)
    expect(shouldConfirmMix({ uses: 5 })).toBe(true)
    expect(shouldConfirmMix({ uses: 4 })).toBe(false)
    expect(shouldConfirmMix({ uses: 0 })).toBe(false)
    expect(shouldConfirmMix(null)).toBe(false)
  })
})
