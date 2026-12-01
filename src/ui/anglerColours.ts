/**
 * Màu người câu trong mặt cắt 2D: lấy từ đúng chỗ cảnh 3D lấy (`playerLook` trong scene3d/people.ts: da, mắt, tóc,
 * thắt lưng, quần, ghế nhựa đỏ; áo và nón lá theo đồ trang trí đang mặc), để đổi áo, nón, ghế thì hai cảnh đổi
 * cùng nhau. Chỉ thêm vài sắc sẫm hơn cho mặt khuất (phía lưng, tay chân bên kia) kiểu low-poly.
 * Không pha theo tông cảnh như 3D (sceneColour): mặt cắt 2D tự tô sáng tối theo giờ và thời tiết.
 */
import type { Look } from '../game/cosmetics'
import { mixHex, playerLook } from './scene3d/people'

export interface AnglerColours {
  skin: string
  skinShade: string
  eyes: string
  hair: string
  shirt: string
  shirtShade: string
  /** tay áo bên này (mặt được chiếu sáng), để cánh tay nổi trên thân áo */
  shirtLight: string
  belt: string
  pants: string
  pantsShade: string
  shoe: string
  hat: string
  hatRim: string
  hatShade: string
  stool: string
  stoolShade: string
  stoolLight: string
}

const shade = (hex: string, k: number) => mixHex(hex, '#000000', k)

export function anglerColours(look: Pick<Look, 'shirt' | 'hat' | 'hatRim' | 'seat'>): AnglerColours {
  const p = playerLook(look)
  const c = p.colours
  const hat = p.nonLa?.hat ?? look.hat
  const hatRim = p.nonLa?.rim ?? look.hatRim
  // như CharacterRig.recolour: đồ trang trí "Ghế" tô cả ghế nhựa
  const stool = look.seat?.colour ?? p.stool
  return {
    skin: c.Skin,
    skinShade: shade(c.Skin, 0.2),
    eyes: c.Face,
    hair: c.Hair,
    shirt: c.Shirt,
    shirtShade: shade(c.Shirt, 0.22),
    shirtLight: mixHex(c.Shirt, '#ffffff', 0.12),
    belt: c.Belt,
    pants: c.Pants,
    pantsShade: shade(c.Pants, 0.28),
    shoe: shade(c.Pants, 0.5),
    hat,
    hatRim,
    hatShade: mixHex(hat, hatRim, 0.45),
    stool,
    stoolShade: shade(stool, 0.3),
    stoolLight: mixHex(stool, '#ffffff', 0.25),
  }
}
