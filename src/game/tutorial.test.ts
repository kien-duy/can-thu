import { describe, expect, it } from 'vitest'
import { BAIT, locationOf } from '../content'
import { baitMatch, mixAxes } from '../sim/setup'
import { shortfallOf, shortfallXu, TEMPLATE_CAP } from './recipes'
import {
  autoMixTip,
  bowlFit,
  COUNTED,
  FRESH,
  likelySpecies,
  mainSpecies,
  OFF,
  parseTutorial,
  reduceTutorial,
  type Snapshot,
  shouldAutoStart,
  STEPS,
  stepNo,
  type Tutorial,
  type TutorialEvent,
} from './tutorial'

const base: Snapshot = { booted: true, inShift: false, shiftOver: false, panel: null, sounded: false, hasBait: true, phase: 'ready' }
const snap = (p: Partial<Snapshot>): TutorialEvent => ({ type: 'snap', s: { ...base, ...p } })
const run = (t: Tutorial, ...es: TutorialEvent[]) => es.reduce(reduceTutorial, t)
const inShift = { inShift: true }

describe('máy trạng thái hướng dẫn', () => {
  it('đi hết các bước khi người chơi làm đúng từng việc: 7 bước đếm tới thẻ cá', () => {
    let t = run(FRESH, snap({}))
    expect(t.step).toBe('ticket')
    t = run(t, snap(inShift))
    expect(t.step).toBe('sound')
    // dò đáy ngay trên thẻ: khỏi mở bảng Chuẩn bị
    t = run(t, snap({ ...inShift, sounded: true }))
    expect(t.step).toBe('cast')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'charging' }))
    expect(t.step).toBe('cast')
    // đợi cá và giật là một bước
    t = run(t, snap({ ...inShift, sounded: true, phase: 'sinking', wait: 'settling' }))
    expect(t.step).toBe('bite')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'waiting', wait: 'nibbling' }))
    expect(t.step).toBe('bite')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'waiting', wait: 'after' }))
    expect(t.step).toBe('bite')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'fighting' }))
    expect(t.step).toBe('fight')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'landable' }))
    expect(t.step).toBe('land')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'result', result: 'landed' }))
    expect(t.step).toBe('catch')
    // không còn bước Sổ tay riêng: "Tiếp" là tới thẻ kết
    t = run(t, { type: 'next' })
    expect(t.step).toBe('done')
    t = run(t, { type: 'next' })
    expect(t.status).toBe('done')
  })

  it('đếm bước: 7 bước, bước trộn mồi (chỉ khi hết mồi) mang số của bước quăng', () => {
    expect(COUNTED).toBe(7)
    expect(STEPS.filter((s) => s !== 'mix' && s !== 'done')).toEqual(['ticket', 'sound', 'cast', 'bite', 'fight', 'land', 'catch'])
    expect(stepNo('ticket')).toBe(1)
    expect(stepNo('cast')).toBe(3)
    expect(stepNo('mix')).toBe(3)
    expect(stepNo('catch')).toBe(7)
  })

  it('bước đã xong theo trạng thái game thì tự bỏ qua (đã có ca, đã dò đáy)', () => {
    expect(run(FRESH, snap({ inShift: true, sounded: true })).step).toBe('cast')
  })

  it('mở Sổ tay ở bước thẻ cá cũng là đi tiếp', () => {
    expect(run({ ...FRESH, step: 'catch' }, snap({ ...inShift, sounded: true, phase: 'result', result: 'landed', panel: 'handbook' })).step).toBe('done')
  })

  it('bước phải làm thì "Tiếp" không đi', () => {
    expect(run({ ...FRESH, step: 'sound' }, { type: 'next' }).step).toBe('sound')
    expect(run({ ...FRESH, step: 'bite' }, { type: 'next' }).step).toBe('bite')
    expect(run({ ...FRESH, step: 'mix' }, { type: 'next' }).step).toBe('mix')
  })

  it('quăng luôn khi chưa dò đáy: đi theo lượt câu, lỡ cá thì quay về bước dò đáy', () => {
    let t = run(FRESH, snap(inShift), snap({ ...inShift, phase: 'sinking', wait: 'settling' }))
    expect(t.step).toBe('bite')
    expect(t.back).toBe('sound')
    t = run(t, snap({ ...inShift, phase: 'result', result: 'too_early' }))
    expect(t.step).toBe('sound')
    expect(t.note).toBe('too_early')
    expect(t.back).toBeUndefined()
  })

  it('lỡ cá thì về bước quăng kèm lý do; quăng hỏng thì ghi lý do ngay ở bước quăng', () => {
    const casting: Tutorial = { ...FRESH, step: 'cast' }
    const s = { ...inShift, sounded: true }
    let t = run(casting, snap({ ...s, phase: 'result', result: 'short_cast' }))
    expect(t).toMatchObject({ step: 'cast', note: 'short_cast' })
    t = run(t, snap({ ...s, phase: 'sinking', wait: 'settling' }))
    expect(t).toMatchObject({ step: 'bite', note: undefined })
    t = run(t, snap({ ...s, phase: 'waiting', wait: 'window' }), snap({ ...s, phase: 'result', result: 'too_late' }))
    expect(t).toMatchObject({ step: 'cast', note: 'too_late' })
    t = run(t, snap({ ...s, phase: 'fighting' }), snap({ ...s, phase: 'result', result: 'broke' }))
    expect(t).toMatchObject({ step: 'cast', note: 'broke' })
  })

  it('cá đuối mà không vớt kịp, lặn xuống kéo tiếp: về bước kéo', () => {
    const t = run({ ...FRESH, step: 'land' }, snap({ ...inShift, sounded: true, phase: 'fighting' }))
    expect(t.step).toBe('fight')
  })

  it('hết mồi ở bước quăng thì chen bước trộn mồi; trộn xong (có mồi) thì về bước quăng', () => {
    let t = run({ ...FRESH, step: 'cast' }, snap({ ...inShift, sounded: true, hasBait: false }))
    expect(t).toMatchObject({ step: 'mix', note: 'noBait' })
    t = run(t, snap({ ...inShift, sounded: true, hasBait: false, panel: 'tray' }))
    expect(t.step).toBe('mix')
    t = run(t, snap({ ...inShift, sounded: true, hasBait: true, panel: 'tray' }))
    expect(t.step).toBe('cast')
    // quăng luôn từ bước trộn (vd. có mồi sống trên lưỡi): đi theo, lỡ cá thì về bước quăng
    t = run({ ...FRESH, step: 'mix' }, snap({ ...inShift, sounded: true, phase: 'sinking', wait: 'settling' }))
    expect(t).toMatchObject({ step: 'bite', back: undefined })
  })

  it('tải lại trang giữa lượt câu (game về pha chờ quăng) thì về bước quăng', () => {
    const t = run({ ...FRESH, step: 'bite' }, snap({ ...inShift, sounded: true }))
    expect(t.step).toBe('cast')
  })

  it('hết ca khi chưa câu được thì về bước mua vé; đang hiện bảng tổng kết thì đứng yên', () => {
    const t: Tutorial = { ...FRESH, step: 'bite' }
    expect(run(t, snap({ inShift: true, shiftOver: true, phase: 'waiting' })).step).toBe('bite')
    expect(run(t, snap({})).step).toBe('ticket')
    expect(run({ ...FRESH, step: 'catch' }, snap({})).step).toBe('done')
  })

  it('chưa tải xong, đã tắt: không làm gì', () => {
    expect(run(FRESH, snap({ booted: false, inShift: true })).step).toBe('ticket')
    expect(run(OFF, snap({ inShift: true }))).toBe(OFF)
  })

  it('tắt rồi mở lại từ menu thì chạy lại từ đầu', () => {
    const off = run({ ...FRESH, step: 'fight' }, { type: 'quit' })
    expect(off.status).toBe('off')
    const again = run(off, { type: 'start' }, snap({ inShift: true, sounded: true }))
    expect(again).toMatchObject({ status: 'on', step: 'cast' })
  })
})

describe('lưu và tự mở', () => {
  it('đọc bản lưu, bỏ giá trị sai', () => {
    expect(parseTutorial(undefined)).toBeUndefined()
    expect(parseTutorial({ status: 'x' })).toBeUndefined()
    expect(parseTutorial({ status: 'on', step: 'nope', did: { mixed: 'yes' } })).toEqual({ status: 'on', step: 'ticket' })
    expect(parseTutorial({ status: 'off', step: 'cast', back: 'sound' })).toEqual({ status: 'off', step: 'cast', back: 'sound' })
    // bản lưu mới (v: 2) giữ nguyên tên bước, kể cả bước trộn mồi
    for (const step of STEPS) expect(parseTutorial(JSON.parse(JSON.stringify({ v: 2, ...FRESH, step })))?.step).toBe(step)
  })

  it('bản lưu của hướng dẫn 12 bước cũ (người đang dở): về bước thay nó trong bản rút gọn', () => {
    const old = (step: string, back?: string) => parseTutorial({ status: 'on', step, did: { mixed: true }, ...(back ? { back } : {}) })?.step
    expect(old('ticket')).toBe('ticket')
    expect(old('openPrep')).toBe('sound')
    expect(old('sound')).toBe('sound')
    // bước "xem chậu mồi" cũ: về bước quăng (hết mồi thì bước quăng tự chen bước trộn)
    expect(old('mix')).toBe('cast')
    expect(old('closePrep')).toBe('cast')
    expect(old('gear')).toBe('cast')
    expect(old('chum')).toBe('cast')
    expect(old('wait')).toBe('bite')
    expect(old('strike')).toBe('bite')
    expect(old('handbook')).toBe('done')
    expect(old('catch')).toBe('catch')
    expect(parseTutorial({ status: 'on', step: 'wait', back: 'openPrep' })).toEqual({ status: 'on', step: 'bite', back: 'sound' })
    expect(parseTutorial({ status: 'on', step: 'wait', back: 'mix' })).toEqual({ status: 'on', step: 'bite' })
    // bản lưu cũ ở bước "xem chậu" mà chậu đã hết: bước quăng chen bước trộn mồi
    const t = run(parseTutorial({ status: 'on', step: 'mix', did: {} })!, snap({ inShift: true, sounded: true, hasBait: false }))
    expect(t.step).toBe('mix')
  })

  it('chỉ tự mở cho người mới hẳn: chưa có bản lưu, chưa có ca nào', () => {
    const fresh = { caught: 0, shifts: 0, inShift: false, xp: 0, minutes: 0 }
    expect(shouldAutoStart(undefined, fresh)).toBe(true)
    expect(shouldAutoStart(OFF, fresh)).toBe(false)
    // đã chơi (dù chưa câu được con nào): không tự mở
    expect(shouldAutoStart(undefined, { ...fresh, caught: 1 })).toBe(false)
    expect(shouldAutoStart(undefined, { ...fresh, shifts: 1 })).toBe(false)
    expect(shouldAutoStart(undefined, { ...fresh, inShift: true })).toBe(false)
    expect(shouldAutoStart(undefined, { ...fresh, xp: 5 })).toBe(false)
    expect(shouldAutoStart(undefined, { ...fresh, minutes: 3 })).toBe(false)
  })
})

describe('gợi ý mồi và loài', () => {
  const pond = locationOf('ho_dong_xanh')
  const all = Object.fromEntries(BAIT.ingredients.map((i) => [i.id, 99]))

  it('hồ dịch vụ: bước trộn mồi chỉ "Tự động trộn", bài mẫu cho rô phi đen (loài nhiều nhất hồ), không quá 80 %', () => {
    expect(mainSpecies(pond).id).toBe('ro_phi_den')
    const tip = autoMixTip(pond, undefined, 12, 28, all, 0)!
    expect(tip.fish.id).toBe('ro_phi_den')
    expect(tip.template.match).toBeGreaterThan(0.75)
    expect(tip.template.match).toBeLessThanOrEqual(TEMPLATE_CAP)
    expect(tip.short).toEqual([])
    expect(tip.xu).toBe(0)
  })

  it('thiếu nguyên liệu: kèm phần mua bù theo giá gói; không đủ xu mua bù thì null', () => {
    const tip = autoMixTip(pond, undefined, 12, 28, {}, 10_000)!
    expect(tip.short.map((s) => s.id).sort()).toEqual(Object.keys(tip.template.scoops).sort())
    expect(tip.xu).toBe(shortfallXu(shortfallOf({}, tip.template.scoops)))
    expect(tip.xu).toBeGreaterThan(0)
    expect(autoMixTip(pond, undefined, 12, 28, {}, tip.xu - 1)).toBeNull()
    expect(autoMixTip(pond, undefined, 12, 28, {}, tip.xu)).not.toBeNull()
  })

  it('sông: bài mẫu cho loài có ở sông, không phải cá săn mồi', () => {
    const river = locationOf('ben_song_lang')
    const tip = autoMixTip(river, undefined, 12, 24, all, 0)!
    expect(river.species.map((s) => s.id)).toContain(tip.fish.id)
    expect(tip.fish.diet).not.toBe('predator')
  })

  it('chậu khởi đầu (rô phi) ở hồ dịch vụ: hợp rô phi đen, độ hợp tính theo nước hôm nay', () => {
    const ro = BAIT.recipes.find((r) => r.id === 'ro_phi')!
    const axes = mixAxes(ro.scoops)
    const fit = bowlFit(pond, axes, 28)
    expect(fit.fish.id).toBe('ro_phi_den')
    expect(fit.match).toBeCloseTo(baitMatch(fit.fish, axes, 28))
    expect(fit.match).toBeGreaterThan(0.5)
  })

  it('loài hay cắn theo chậu mồi: mồi rô phi ở hồ dịch vụ thì rô phi đen đứng đầu', () => {
    const ro = BAIT.recipes.find((r) => r.id === 'ro_phi')!
    expect(likelySpecies(pond, mixAxes(ro.scoops), 28)[0]!.id).toBe('ro_phi_den')
    expect(likelySpecies(pond, null, 28).map((s) => s.id)).toEqual(['ro_phi_den'])
  })
})
