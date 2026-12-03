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
  type Tutorial,
  type TutorialEvent,
} from './tutorial'

const base: Snapshot = { booted: true, inShift: false, shiftOver: false, panel: null, sounded: false, hasBait: true, phase: 'ready' }
const snap = (p: Partial<Snapshot>): TutorialEvent => ({ type: 'snap', s: { ...base, ...p } })
const run = (t: Tutorial, ...es: TutorialEvent[]) => es.reduce(reduceTutorial, t)
const inShift = { inShift: true }

describe('máy trạng thái hướng dẫn', () => {
  it('đi hết các bước khi người chơi làm đúng từng việc', () => {
    let t = run(FRESH, snap({}))
    expect(t.step).toBe('ticket')
    t = run(t, snap(inShift))
    expect(t.step).toBe('openPrep')
    t = run(t, snap({ ...inShift, panel: 'tray' }))
    expect(t.step).toBe('sound')
    t = run(t, snap({ ...inShift, panel: 'tray', sounded: true }))
    expect(t.step).toBe('mix')
    // giữ chậu đang có (người mới có sẵn chậu mồi)
    t = run(t, { type: 'next' }, snap({ ...inShift, panel: 'tray', sounded: true }))
    expect(t.step).toBe('closePrep')
    t = run(t, snap({ ...inShift, sounded: true }))
    expect(t.step).toBe('cast')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'charging' }))
    expect(t.step).toBe('cast')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'sinking', wait: 'settling' }))
    expect(t.step).toBe('wait')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'waiting', wait: 'quiet' }))
    expect(t.step).toBe('wait')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'waiting', wait: 'nibbling' }))
    expect(t.step).toBe('strike')
    // phao trả về giữa hai đợt rỉa: vẫn ở bước giật, không lùi
    t = run(t, snap({ ...inShift, sounded: true, phase: 'waiting', wait: 'after' }))
    expect(t.step).toBe('strike')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'fighting' }))
    expect(t.step).toBe('fight')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'landable' }))
    expect(t.step).toBe('land')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'result', result: 'landed' }))
    expect(t.step).toBe('catch')
    t = run(t, { type: 'next' })
    expect(t.step).toBe('handbook')
    t = run(t, snap({ ...inShift, sounded: true, phase: 'result', result: 'landed', panel: 'handbook' }))
    expect(t.step).toBe('done')
    t = run(t, { type: 'next' })
    expect(t.status).toBe('done')
  })

  it('bước đã xong theo trạng thái game thì tự bỏ qua (đã có ca, đã dò đáy)', () => {
    const t = run(FRESH, snap({ inShift: true, panel: 'tray', sounded: true }))
    expect(t.step).toBe('mix')
  })

  it('trộn mồi trước khi tới bước mồi thì tới nơi là bỏ qua', () => {
    let t = run(FRESH, snap(inShift), { type: 'mixed' })
    expect(t.step).toBe('openPrep')
    t = run(t, snap({ ...inShift, panel: 'tray', sounded: true }))
    expect(t.step).toBe('closePrep')
    t = run(t, snap({ ...inShift, sounded: true }))
    expect(t.step).toBe('cast')
  })

  it('không còn bước đồ nghề, xả mồi: 12 bước đếm, đóng Chuẩn bị là tới bước quăng', () => {
    expect(STEPS).not.toContain('gear')
    expect(STEPS).not.toContain('chum')
    expect(COUNTED).toBe(12)
    expect(run({ ...FRESH, step: 'closePrep' }, snap({ ...inShift, sounded: true })).step).toBe('cast')
  })

  it('bước mồi bấm "Giữ chậu" được; bước phải làm thì không', () => {
    expect(run({ ...FRESH, step: 'mix' }, { type: 'next' }).step).toBe('closePrep')
    expect(run({ ...FRESH, step: 'sound' }, { type: 'next' }).step).toBe('sound')
    expect(run({ ...FRESH, step: 'strike' }, { type: 'next' }).step).toBe('strike')
  })

  it('quăng luôn khi chưa chuẩn bị: đi theo lượt câu, lỡ cá thì quay về bước còn dở', () => {
    let t = run(FRESH, snap(inShift), snap({ ...inShift, phase: 'sinking', wait: 'settling' }))
    expect(t.step).toBe('wait')
    expect(t.back).toBe('openPrep')
    t = run(t, snap({ ...inShift, phase: 'result', result: 'too_early' }))
    expect(t.step).toBe('openPrep')
    expect(t.note).toBe('too_early')
    expect(t.back).toBeUndefined()
  })

  it('lỡ cá thì về bước quăng kèm lý do; quăng hỏng thì ghi lý do ngay ở bước quăng', () => {
    const casting: Tutorial = { ...FRESH, step: 'cast', did: { mixed: true } }
    const s = { ...inShift, sounded: true }
    let t = run(casting, snap({ ...s, phase: 'result', result: 'short_cast' }))
    expect(t).toMatchObject({ step: 'cast', note: 'short_cast' })
    t = run(t, snap({ ...s, phase: 'sinking', wait: 'settling' }))
    expect(t).toMatchObject({ step: 'wait', note: undefined })
    t = run(t, snap({ ...s, phase: 'waiting', wait: 'window' }), snap({ ...s, phase: 'result', result: 'too_late' }))
    expect(t).toMatchObject({ step: 'cast', note: 'too_late' })
    t = run(t, snap({ ...s, phase: 'fighting' }), snap({ ...s, phase: 'result', result: 'broke' }))
    expect(t).toMatchObject({ step: 'cast', note: 'broke' })
  })

  it('cá đuối mà không vớt kịp, lặn xuống kéo tiếp: về bước kéo', () => {
    const t = run({ ...FRESH, step: 'land' }, snap({ ...inShift, sounded: true, phase: 'fighting' }))
    expect(t.step).toBe('fight')
  })

  it('hết mồi ở bước quăng thì quay về bước trộn mồi', () => {
    const t = run({ ...FRESH, step: 'cast', did: { mixed: true } }, snap({ ...inShift, sounded: true, hasBait: false }))
    expect(t).toMatchObject({ step: 'mix', note: 'noBait', did: { mixed: false } })
  })

  it('tải lại trang giữa lượt câu (game về pha chờ quăng) thì về bước quăng', () => {
    const t = run({ ...FRESH, step: 'strike' }, snap({ ...inShift, sounded: true }))
    expect(t.step).toBe('cast')
  })

  it('hết ca khi chưa câu được thì về bước mua vé; đang hiện bảng tổng kết thì đứng yên', () => {
    const t: Tutorial = { ...FRESH, step: 'wait' }
    expect(run(t, snap({ inShift: true, shiftOver: true, phase: 'waiting' })).step).toBe('wait')
    expect(run(t, snap({})).step).toBe('ticket')
    expect(run({ ...FRESH, step: 'handbook' }, snap({})).step).toBe('done')
  })

  it('chưa tải xong, đã tắt: không làm gì', () => {
    expect(run(FRESH, snap({ booted: false, inShift: true })).step).toBe('ticket')
    expect(run(OFF, snap({ inShift: true }))).toBe(OFF)
  })

  it('tắt rồi mở lại từ menu thì chạy lại từ đầu', () => {
    const off = run({ ...FRESH, step: 'fight', did: { mixed: true } }, { type: 'quit' })
    expect(off.status).toBe('off')
    const again = run(off, { type: 'start' }, snap({ inShift: true, panel: 'tray', sounded: true }))
    expect(again).toMatchObject({ status: 'on', step: 'mix', did: {} })
  })
})

describe('lưu và tự mở', () => {
  it('đọc bản lưu, bỏ giá trị sai', () => {
    expect(parseTutorial(undefined)).toBeUndefined()
    expect(parseTutorial({ status: 'x' })).toBeUndefined()
    expect(parseTutorial({ status: 'on', step: 'nope', did: { mixed: 'yes', chummed: true } })).toEqual({ status: 'on', step: 'ticket', did: {} })
    // bản lưu cũ đang ở bước đã bỏ: đi tiếp ở bước ngay sau
    expect(parseTutorial({ status: 'on', step: 'gear', did: { mixed: true } })).toEqual({ status: 'on', step: 'closePrep', did: { mixed: true } })
    expect(parseTutorial({ status: 'on', step: 'chum', did: {}, back: 'gear' })).toEqual({ status: 'on', step: 'cast', did: {}, back: 'closePrep' })
    expect(parseTutorial({ status: 'off', step: 'cast', did: {}, back: 'sound' })).toEqual({ status: 'off', step: 'cast', did: {}, back: 'sound' })
    for (const step of STEPS) expect(parseTutorial(JSON.parse(JSON.stringify({ ...FRESH, step })))?.step).toBe(step)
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
