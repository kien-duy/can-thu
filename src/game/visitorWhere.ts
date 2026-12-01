import type { Creature } from '../content'

/**
 * Sinh vật ghé qua hiện ở đâu trong cảnh (cả 3D lẫn mặt cắt 2D đặt chúng ở cùng một chỗ như thế), để thông báo
 * "Bướm vàng quanh cần câu · mới" chỉ cho người chơi biết nhìn vào đâu. Chữ ở i18n: `visitor.where.<chỗ>`.
 */
export type VisitorWhere = 'rod' | 'float' | 'water' | 'swim' | 'shallows' | 'far' | 'pad'

export const WHERE_OF: Record<Creature['visual'], VisitorWhere> = {
  butterfly: 'rod', // lượn quanh ngọn cần, sợi dây
  dragonfly: 'float', // bay đảo quanh phao, đậu lên đầu phao
  firefly: 'water', // lập loè trên mặt nước trước mặt
  bird: 'shallows', // cò sà xuống lội chỗ nước nông
  kingfisher: 'float', // bói cá lượn rồi lao xuống gần phao
  duck: 'swim', // vịt trời bơi ngang mặt hồ
  buffalo: 'far', // trâu đầm mình sát bờ bên kia
  deer: 'far', // nai ra mép bờ bên kia uống nước
  monkey: 'far', // khỉ ra mép bờ bên kia ngó
  frog: 'pad', // ếch nhảy ra ngồi trên lá sen
}

export const whereOf = (visual: Creature['visual']): VisitorWhere => WHERE_OF[visual]
