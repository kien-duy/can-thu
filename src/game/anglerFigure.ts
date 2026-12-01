/**
 * Người câu trong mặt cắt 2D, nhìn ngang (mặt nhìn ra hồ, về phía +x): khớp xương tính ở đây, `CrossSection.tsx` chỉ vẽ.
 * Dáng theo nhân vật 3D (Casual_Male của Quaternius, kiểu chibi đầu to): ngồi ghế nhựa thấp, đùi nằm ngang, cẳng chân
 * thả xuống, lưng hơi cúi về phía phao, nón lá rộng vành gấp đôi đầu, hai tay nắm cần trước gối.
 *
 * Đơn vị gốc (nhân với k ra px), toạ độ màn hình (y hướng xuống). Hàm thuần, test ở anglerFigure.test.ts.
 */

export interface Pt {
  x: number
  y: number
}

/** Số đo người câu (đơn vị gốc). */
export const FIGURE = {
  /** hông → cổ */
  torso: 28,
  /** hông → khớp vai, dọc theo lưng */
  shoulder: 22,
  /** đầu (chibi: cao gần bằng thân) */
  headW: 24,
  headH: 26,
  /** cổ → tâm đầu, dọc theo lưng */
  headUp: 15,
  upperArm: 12,
  forearm: 13,
  thigh: 19,
  shin: 21,
  /** lưng cúi về phía phao khi ngồi yên (độ); pose.lean dương là ngả ra sau, trừ vào đây */
  backLean: 12,
  /** đầu chỉ nghiêng theo lưng chừng này phần (mắt vẫn nhìn ra phao) */
  headFollow: 0.4,
  /** cổ chân so với hông (chân đặt phẳng dưới đất, trước mặt) */
  ankle: { x: 22, y: 21 },
  /** bàn tay sau (nắm cần, chỗ cần bắt đầu) so với khớp vai: tới trước, xuống dưới */
  grip: { x: 15, y: 12 },
  /** tay trước nắm cần cách tay sau chừng này, dọc theo cần */
  hands: 7,
  /** mặt ghế dưới hông; ghế rộng chừng này, tâm lùi sau hông một chút (như ghế 3D: STOOL_Z) */
  seatTop: 5,
  stoolW: 26,
  stoolX: -3,
} as const

const deg = (r: number) => (r * 180) / Math.PI
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/**
 * Khớp giữa của chi hai đốt (khuỷu tay, đầu gối) từ a tới b, đốt dài l1, l2: chọn chỗ gập về phía trên (up, đầu gối)
 * hay phía dưới (khuỷu tay buông xuống). Không với tới thì duỗi thẳng về phía b.
 */
export function joint(a: Pt, b: Pt, l1: number, l2: number, up: boolean): Pt {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const full = Math.hypot(dx, dy) || 1e-6
  const d = clamp(full, Math.abs(l1 - l2) + 1e-6, l1 + l2 - 1e-6)
  const ux = dx / full
  const uy = dy / full
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  // hai hướng vuông góc với a→b: (-uy, ux) và (uy, -ux); chọn hướng có y nhỏ hơn (lên) hoặc lớn hơn (xuống)
  const s = (ux >= 0) === up ? -1 : 1
  return { x: a.x + along * ux - h * uy * s, y: a.y + along * uy + h * ux * s }
}

export interface Leg {
  hip: Pt
  knee: Pt
  ankle: Pt
}

export interface AnglerFigure {
  /** độ nghiêng của lưng và của đầu (độ, dương là cúi về phía phao), để xoay nhóm hình */
  torsoDeg: number
  headDeg: number
  hip: Pt
  neck: Pt
  /** tâm đầu */
  head: Pt
  shoulder: Pt
  /** bàn tay sau: cần bắt đầu ở đây */
  grip: Pt
  /** bàn tay trước, nằm trên cần */
  front: Pt
  elbowRear: Pt
  elbowFront: Pt
  /** chân gần (bên trái người câu, phía người xem) và chân xa */
  near: Leg
  far: Leg
  /** mặt đất dưới ghế */
  groundY: number
}

/**
 * Dáng người câu: hông ở `hip` (px), lưng ngả ra sau `leanDeg` (anglerPose.lean, có cả lắc khi gồng), cần nghiêng
 * `rodDeg` so với mặt nước, `straining`: đang ghì (tay đưa ra trước, gần duỗi). Lúc dựng cần lên quăng (rodDeg lớn) thì
 * hai tay nâng lên ngang vai. Chân đứng yên dưới đất, không theo lưng.
 */
export function anglerFigure(hip: Pt, leanDeg: number, rodDeg: number, straining: boolean, k: number): AnglerFigure {
  const F = FIGURE
  const th = ((F.backLean - leanDeg) * Math.PI) / 180
  const ph = th * F.headFollow
  const up = { x: Math.sin(th), y: -Math.cos(th) }
  const along = (d: number) => ({ x: hip.x + up.x * d * k, y: hip.y + up.y * d * k })
  const neck = along(F.torso)
  const shoulder = along(F.shoulder)
  const head = { x: neck.x + Math.sin(ph) * F.headUp * k, y: neck.y - Math.cos(ph) * F.headUp * k }
  const lift = clamp((rodDeg - 62) / 43, 0, 1) * 10
  const strain = straining ? 1 : 0
  const grip = { x: shoulder.x + (F.grip.x + 4 * strain) * k, y: shoulder.y + (F.grip.y - 2 * strain - lift) * k }
  const a = (rodDeg * Math.PI) / 180
  const front = { x: grip.x + Math.cos(a) * F.hands * k, y: grip.y - Math.sin(a) * F.hands * k }
  const l1 = F.upperArm * k
  const l2 = F.forearm * k
  const leg = (dx: number, ax: number): Leg => {
    const h = { x: hip.x + dx * k, y: hip.y }
    const ankle = { x: hip.x + ax * k, y: hip.y + F.ankle.y * k }
    return { hip: h, knee: joint(h, ankle, F.thigh * k, F.shin * k, true), ankle }
  }
  return {
    torsoDeg: deg(th),
    headDeg: deg(ph),
    hip,
    neck,
    head,
    shoulder,
    grip,
    front,
    elbowRear: joint(shoulder, grip, l1, l2, false),
    elbowFront: joint(shoulder, front, l1, l2, false),
    near: leg(0, F.ankle.x),
    far: leg(-1.5, F.ankle.x - 4),
    groundY: hip.y + (F.ankle.y + 3) * k,
  }
}

/** Điểm cao nhất của nón lá (đỉnh nón), px: để chắc người câu không cao hơn trước (thẻ trạng thái, thông báo ở trên). */
export function hatApex(f: AnglerFigure, k: number): Pt {
  const r = (f.headDeg * Math.PI) / 180
  const d = HAT.apexY * k
  return { x: f.head.x - Math.sin(r) * d, y: f.head.y + Math.cos(r) * d }
}

/** Nón lá trong hệ của đầu (tâm đầu ở gốc, đơn vị gốc): vành ngang trán, rộng gấp đôi đầu như nón lá 3D. */
export const HAT = { brimY: -8, apexY: -23, halfW: 26 } as const
