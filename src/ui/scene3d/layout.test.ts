import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fishLook, FISH_MODEL_OF } from './fish'
import { CORRIDOR, type Placement, playerSeatProps, sceneryModels, seatModels, type Theme } from './layout'
import { SNACK_MODEL, stallLayout } from './stall'
import { SPECIES } from '../../content'
import type { SeatKind } from './terrain'
import { ANIMAL_MODELS, CHARACTER_MODELS, FISH_MODELS, MODELS, PROP_MODELS } from './models'

const THEMES: Theme[] = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon']
const SEATS: SeatKind[] = ['open', 'inlet', 'shade', 'deep', 'reeds']
const PUBLIC = resolve(import.meta.dirname, '../../../public')

describe('bố cục cảnh vật 3D', () => {
  it('không model nào chắn phao và dây: hành lang giữa từ chân người câu ra tới 16 m để trống', () => {
    // tâm model cách xa hành lang (bài kiểm tra cảnh, scene-audit.test.ts, xét cả bán kính chân và mọi vật khác)
    for (const theme of THEMES) {
      const all: Placement[] = [...sceneryModels(theme, 'high'), ...SEATS.flatMap((k) => seatModels(k, theme))]
      const blocking = all.filter((p) => p.z < CORRIDOR.zNear && p.z > CORRIDOR.zFar && Math.abs(p.x - CORRIDOR.x) < CORRIDOR.half + 0.3)
      expect(blocking, theme).toEqual([])
    }
  })

  it('máy yếu ít model hơn, máy mạnh nhiều hơn', () => {
    for (const theme of THEMES) {
      const [low, med, high] = (['low', 'medium', 'high'] as const).map((q) => sceneryModels(theme, q).length)
      expect(low).toBeLessThan(med!)
      expect(med).toBeLessThan(high!)
    }
  })

  it('cùng địa điểm, cùng mức đồ hoạ thì cùng bố cục (không nhảy cây mỗi lần vẽ lại)', () => {
    expect(sceneryModels('river', 'medium')).toEqual(sceneryModels('river', 'medium'))
  })

  it('mỗi địa điểm đúng kiểu cảnh: hồ dịch vụ cây tán tròn + sen, bến sông tre + dừa, hồ núi thông + đá', () => {
    const ids = (t: Theme) => new Set(sceneryModels(t, 'medium').map((p) => p.m))
    expect([...ids('fee_pond')]).toEqual(expect.arrayContaining(['tree_oak', 'lily_large']))
    expect([...ids('fee_pond')].some((m) => m.startsWith('tree_pine') || m.startsWith('crops_bamboo'))).toBe(false)
    expect([...ids('river')]).toEqual(expect.arrayContaining(['crops_bambooStageB', 'tree_palmTall', 'plant_flatTall']))
    expect([...ids('mountain')]).toEqual(expect.arrayContaining(['tree_pineTallA', 'rock_tallA', 'stone_largeB']))
    expect([...ids('mountain')].some((m) => m.startsWith('tree_palm') || m.startsWith('crops_bamboo'))).toBe(false)
    expect(seatModels('reeds', 'fee_pond').some((p) => p.m === 'plant_flatTall')).toBe(true)
  })
})

describe('file model', () => {
  const files = [...Object.values(MODELS), ...Object.values(ANIMAL_MODELS), ...Object.values(CHARACTER_MODELS), ...Object.values(PROP_MODELS), ...Object.values(FISH_MODELS)]

  it('mọi model khai báo đều có file, và mọi model Kenney đều được đặt vào cảnh (không chở file thừa)', () => {
    for (const url of files) expect(() => statSync(join(PUBLIC, url))).not.toThrow()
    const used = new Set(THEMES.flatMap((t) => [...sceneryModels(t, 'high'), ...SEATS.flatMap((k) => seatModels(k, t))].map((p) => p.m)))
    expect([...used].sort()).toEqual(Object.keys(MODELS).sort())
    const onDisk = readdirSync(join(PUBLIC, 'models/kenney')).filter((f) => f.endsWith('.glb'))
    expect(onDisk.sort()).toEqual(Object.values(MODELS).map((u) => u.slice(u.lastIndexOf('/') + 1)).sort())
    // thú và người: mọi .glb trên đĩa đều được khai báo (model người được dùng hết: xem people.test.ts)
    for (const [dir, table] of [['quaternius', ANIMAL_MODELS], ['quaternius-characters', CHARACTER_MODELS], ['kenney-props', PROP_MODELS], ['quaternius-fish', FISH_MODELS]] as const) {
      const glbs = readdirSync(join(PUBLIC, 'models', dir)).filter((f) => f.endsWith('.glb'))
      expect(glbs.map((f) => `/models/${dir}/${f}`).sort(), dir).toEqual(Object.values(table).sort())
    }
  })

  it('mỗi file có một dòng nguồn trong ASSETS.md, thư mục có giấy phép', () => {
    const assets = readFileSync(resolve(PUBLIC, '../ASSETS.md'), 'utf8')
    for (const url of files) expect(assets, url).toContain(`public${url}`)
    expect(() => statSync(join(PUBLIC, 'models/kenney/License.txt'))).not.toThrow()
    expect(() => statSync(join(PUBLIC, 'models/quaternius/License.txt'))).not.toThrow()
    expect(() => statSync(join(PUBLIC, 'models/quaternius-characters/License.txt'))).not.toThrow()
    expect(() => statSync(join(PUBLIC, 'models/quaternius-fish/License.txt'))).not.toThrow()
    for (const kit of ['furniture-kit', 'food-kit', 'mini-shop', 'survival-kit']) expect(() => statSync(join(PUBLIC, `models/kenney-props/License-${kit}.txt`)), kit).not.toThrow()
  })

  it('mọi đồ vật Kenney và mọi model cá đều được dùng (quán nước, cạnh ghế, món ở quán, cá vớt lên)', () => {
    const props = new Set([...stallLayout().props, ...playerSeatProps()].map((p) => p.m as string))
    for (const s of Object.values(SNACK_MODEL)) props.add(s.m)
    const fish = new Set(SPECIES.map((s) => FISH_MODEL_OF[fishLook(s.id, s.typicalG).shape]))
    for (const url of fish) {
      const id = Object.entries(PROP_MODELS).find(([, u]) => u === url)?.[0]
      if (id) props.add(id)
    }
    expect([...props].sort()).toEqual(Object.keys(PROP_MODELS).sort())
    expect(Object.values(FISH_MODELS).every((u) => fish.has(u))).toBe(true)
  })

  it('tổng dung lượng model vừa phải (dưới 3,2 MB: service worker lưu sẵn cả bộ; người ~1,8 MB, thú ~0,9 MB)', () => {
    const total = files.reduce((s, u) => s + statSync(join(PUBLIC, u)).size, 0)
    expect(total).toBeLessThan(3.2 * 1024 * 1024)
  })
})

describe('ô dù của người chơi', () => {
  it('cắm trên đất ở mọi chỗ ngồi của mọi hồ, sau camera góc ngồi câu, ngoài hành lang dây', async () => {
    const { PLAYER_UMBRELLA: u } = await import('./layout')
    const { groundAt, seatKindsOf } = await import('./terrain')
    const { SEAT_EYE } = await import('./cast')
    for (const th of ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon'] as const)
      for (const k of seatKindsOf(th)) expect(groundAt(th, u.x, u.z, k).kind, `${th} ${k}`).toBe('land')
    // tán ô (bán kính r) nằm sau camera góc ngồi câu hoặc lệch hẳn sang trái, không lấn hành lang dây và phao
    expect(u.z - u.r).toBeGreaterThan(SEAT_EYE[2] - 0.5)
    expect(u.x + u.r).toBeLessThan(CORRIDOR.x - CORRIDOR.half)
  })
})
