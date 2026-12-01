import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK, lookOf } from '../game/cosmetics'
import { COSMETICS } from '../content'
import { anglerColours } from './anglerColours'
import { playerLook, STOOL_RED } from './scene3d/people'

/** Người câu 2D cùng màu với nhân vật 3D, và đổi theo đồ trang trí như 3D. */
describe('màu người câu 2D', () => {
  const plain = { ...DEFAULT_LOOK, seat: null }

  it('da, mắt, tóc, quần, thắt lưng, ghế lấy đúng từ playerLook của cảnh 3D', () => {
    const c = anglerColours(plain)
    const p = playerLook(plain)
    expect(c.skin).toBe(p.colours.Skin)
    expect(c.eyes).toBe(p.colours.Face)
    expect(c.hair).toBe(p.colours.Hair)
    expect(c.pants).toBe(p.colours.Pants)
    expect(c.belt).toBe(p.colours.Belt)
    expect(c.shirt).toBe(DEFAULT_LOOK.shirt)
    expect(c.hat).toBe(DEFAULT_LOOK.hat)
    expect(c.hatRim).toBe(DEFAULT_LOOK.hatRim)
    expect(c.stool).toBe(STOOL_RED)
  })

  it('áo, nón lá, ghế đổi theo đồ trang trí đang mặc (như CharacterRig.recolour)', () => {
    const outfit = COSMETICS.find((c) => c.id === 'ao_cam_non_xanh')!
    const seat = COSMETICS.find((c) => c.id === 'dem_xanh')!
    const player = { cosmetics: { owned: [outfit.id, seat.id], equipped: { outfit: outfit.id, seat: seat.id } } }
    const c = anglerColours(lookOf(player as Parameters<typeof lookOf>[0]))
    expect(c.shirt).toBe(outfit.shirt)
    expect(c.hat).toBe(outfit.hat)
    expect(c.hatRim).toBe(outfit.hatRim)
    expect(c.stool).toBe(seat.colour)
    // sắc mặt khuất sẫm hơn màu gốc
    expect(c.shirtShade).not.toBe(c.shirt)
  })
})
