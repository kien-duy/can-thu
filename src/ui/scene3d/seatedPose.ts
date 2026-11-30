/**
 * Tư thế ngồi câu: chỉnh thêm lên khung cuối của SitDown (Quaternius), vì khung đó ngồi ghế cao, lưng thẳng đứng
 * (hơi ngả ra sau), cẳng chân thả thẳng xuống, nhìn từ xa giống đang bước đi hơn là ngồi câu.
 *
 * Ngồi ghế nhựa thấp: hạ hông, đầu gối cao hơn hông, hai bàn chân đặt phẳng trên đất trước mặt, lưng cúi về phía
 * phao, khuỷu tay đưa ra trước (tay phải nắm cần: PlayerRig trong people3d.tsx còn xoay cánh tay cho nắm tay nằm
 * trên trục cần). Mọi phép chỉnh tính trong hệ toạ độ của model (gốc ở gót chân, mặt nhìn +z, trục x sang trái).
 *
 * Hàm hình học (kneeFor, leanOf) thuần, test ở seatedPose.test.ts; SeatedPose đụng xương của three.
 */
import * as THREE from 'three'
import { SEATED } from './people'

type YZ = readonly [number, number]

/**
 * Đầu gối của chân hai đốt trong mặt phẳng dọc (y, z): hông ở `hip`, bàn chân ở `foot`, đùi dài l1, cẳng l2.
 * Trong hai chỗ gập được, lấy chỗ đầu gối nhô lên (y lớn hơn). Không với tới thì duỗi thẳng về phía bàn chân.
 */
export function kneeFor(hip: YZ, foot: YZ, l1: number, l2: number): [number, number] {
  const dy = foot[0] - hip[0]
  const dz = foot[1] - hip[1]
  const full = Math.hypot(dy, dz) || 1e-6
  const d = Math.min(Math.max(full, Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6)
  const uy = dy / full
  const uz = dz / full
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
  // hai hướng vuông góc với hông→bàn chân: (uz, -uy) và (-uz, uy); chọn hướng lên trên
  const s = uz >= 0 ? 1 : -1
  return [hip[0] + a * uy + h * uz * s, hip[1] + a * uz - h * uy * s]
}

/** Độ cúi của lưng (radian) từ hông tới cổ so với phương thẳng đứng: dương là cúi về phía trước (+z). */
export const leanOf = (hip: YZ, neck: YZ) => Math.atan2(neck[1] - hip[1], neck[0] - hip[0])

/** Độ chuyển dần từ lúc đang ngồi xuống (tỉ lệ thời gian clip SitDown, 0..1) tới tư thế ngồi câu: 0 → 1. */
export function seatedWeight(t: number): number {
  const k = Math.min(1, Math.max(0, (t - 0.6) / 0.4))
  return k * k * (3 - 2 * k)
}

// ---------------------------------------------------------------- áp lên xương

const BONES = ['Hips', 'Abdomen', 'Torso', 'Neck', 'UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR', 'UpperArmL', 'FistL', 'UpperArmR', 'FistR'] as const
type BoneName = (typeof BONES)[number]

const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)
const tmp = {
  q: new THREE.Quaternion(),
  r: new THREE.Quaternion(),
  mq: new THREE.Quaternion(),
  pq: new THREE.Quaternion(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  c: new THREE.Vector3(),
  d: new THREE.Vector3(),
  m: new THREE.Matrix4(),
}

/**
 * Tư thế ngồi câu cho một bản sao model. apply(w) chỉnh xương theo độ w (0..1) trên tư thế hoạt hình vừa tính;
 * restore() trả xương về đúng như hoạt hình để khung sau không cộng dồn (gọi trước mixer.update).
 */
export class SeatedPose {
  private readonly bones: Partial<Record<BoneName, THREE.Object3D>> = {}
  /** khung chậu (cha của Hips và hai đùi): hạ xuống thì cả người hạ, bàn chân (xương riêng) đứng yên */
  private readonly pelvis: THREE.Object3D | undefined
  private readonly saved: { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion }[] = []
  private dirty = false

  constructor(private readonly model: THREE.Object3D) {
    for (const n of BONES) this.bones[n] = model.getObjectByName(n)
    this.pelvis = this.bones.Hips?.parent ?? undefined
    for (const o of [this.pelvis, ...Object.values(this.bones)]) if (o) this.saved.push({ o, p: new THREE.Vector3(), q: new THREE.Quaternion() })
  }

  /** đủ xương để chỉnh không (model khác thì thôi, giữ tư thế gốc) */
  get ok() {
    return !!this.pelvis && BONES.every((n) => this.bones[n])
  }

  restore() {
    if (!this.dirty) return
    for (const s of this.saved) {
      s.o.position.copy(s.p)
      s.o.quaternion.copy(s.q)
    }
    this.dirty = false
  }

  /** vị trí xương trong hệ model */
  private at(o: THREE.Object3D, out: THREE.Vector3) {
    return this.model.worldToLocal(o.getWorldPosition(out))
  }

  private yz(o: THREE.Object3D): [number, number] {
    const p = this.at(o, tmp.c)
    return [p.y, p.z]
  }

  /** đặt xương ở vị trí p (hệ model) */
  private place(o: THREE.Object3D, p: THREE.Vector3) {
    o.position.copy(o.parent!.worldToLocal(this.model.localToWorld(tmp.d.copy(p))))
    o.updateMatrixWorld(true)
  }

  /** xoay xương quanh khớp của nó một phép xoay r cho trong hệ model */
  private turn(o: THREE.Object3D, r: THREE.Quaternion) {
    this.model.getWorldQuaternion(tmp.mq)
    o.parent!.getWorldQuaternion(tmp.pq)
    // xoay trong hệ thế giới: model · r · model⁻¹; local mới = cha⁻¹ · xoay · cha · local
    tmp.q.copy(tmp.mq).multiply(r).multiply(tmp.mq.invert())
    o.quaternion.premultiply(tmp.r.copy(tmp.pq).invert().multiply(tmp.q).multiply(tmp.pq))
    o.updateMatrixWorld(true)
  }

  /** xoay xương sao cho hướng from (hệ model) quay thành hướng to */
  private aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
    this.turn(o, tmp.q.setFromUnitVectors(from.normalize(), to.normalize()).clone())
  }

  private bend(o: THREE.Object3D, angle: number) {
    this.turn(o, new THREE.Quaternion().setFromAxisAngle(X, angle))
  }

  apply(w: number) {
    this.restore()
    if (w <= 0 || !this.ok) return
    const B = this.bones as Record<BoneName, THREE.Object3D>
    for (const s of this.saved) {
      s.p.copy(s.o.position)
      s.q.copy(s.o.quaternion)
    }
    this.dirty = true
    this.model.updateWorldMatrix(true, true)
    const feet = (['L', 'R'] as const).map((side) => {
      const foot = B[`Foot${side}`]
      const low = B[`LowerLeg${side}`]
      const start = this.at(foot, new THREE.Vector3())
      const knee = this.at(low, new THREE.Vector3())
      // bàn chân như đang gắn ở cuối cẳng chân (đo trước khi hạ hông): theo cẳng chân khi đùi xoay
      return { side, foot, start, tip: low.worldToLocal(foot.getWorldPosition(new THREE.Vector3())), l2: Math.hypot(start.y - knee.y, start.z - knee.z) }
    })

    const leanOf0 = leanOf(this.yz(B.Hips), this.yz(B.Neck))
    // hạ hông xuống ghế thấp (bàn chân là xương riêng nên đứng yên)
    const pelvis = this.pelvis!
    const p = this.at(pelvis, tmp.a)
    p.y -= SEATED.drop * w
    this.place(pelvis, p)

    // lưng cúi về phía phao: chia cho bụng và ngực (khớp bụng ở trên hông nên đo lại, chỉnh vài lần cho đúng góc),
    // cổ ngẩng lại một chút để mắt nhìn ra mặt nước
    for (let i = 0; i < 3; i++) {
      const hip = this.at(B.Hips, tmp.a)
      const neck = this.at(B.Neck, tmp.b)
      const lean = SEATED.lean * w + (1 - w) * leanOf0 - leanOf([hip.y, hip.z], [neck.y, neck.z])
      this.bend(B.Abdomen, lean * 0.6)
      this.bend(B.Torso, lean * 0.4)
    }
    // nghiêng người sang phải một chút (về phía cần), cổ nghiêng lại cho đầu thẳng
    this.turn(B.Abdomen, tmp.r.setFromAxisAngle(Z, SEATED.roll * w).clone())
    this.turn(B.Neck, new THREE.Quaternion().setFromAxisAngle(Z, -SEATED.roll * w).multiply(new THREE.Quaternion().setFromAxisAngle(X, -SEATED.lookUp * w)))

    // hai chân: bàn chân đặt phẳng trước mặt, đầu gối gập lên cao hơn hông
    for (const { side, foot, start, tip, l2 } of feet) {
      const up = B[`UpperLeg${side}`]
      const low = B[`LowerLeg${side}`]
      const h = this.at(up, new THREE.Vector3())
      const k = this.at(low, new THREE.Vector3())
      const l1 = Math.hypot(k.y - h.y, k.z - h.z)
      const goal = new THREE.Vector3(start.x * (1 + (SEATED.splay - 1) * w), start.y, start.z + (SEATED.footZ - start.z) * w)
      const [ky, kz] = kneeFor([h.y, h.z], [goal.y, goal.z], l1, l2)
      this.aim(up, tmp.c.copy(k).sub(h), tmp.d.set(k.x - h.x, ky - h.y, kz - h.z))
      const k2 = this.at(low, new THREE.Vector3())
      const t2 = this.model.worldToLocal(low.localToWorld(tip))
      this.aim(low, tmp.c.copy(t2).sub(k2), tmp.d.copy(goal).sub(k2))
      this.place(foot, goal)
    }

    // tay đưa ra trước (khuỷu tay về phía cần): nắm tay trái đặt hờ trên gối trái, nắm tay phải trước gối phải
    // (người chơi: PlayerRig còn xoay tiếp cánh tay phải tới trục cần)
    for (const [side, goal] of [['L', SEATED.fistL], ['R', SEATED.fistR]] as const) {
      const arm = B[`UpperArm${side}`]
      const s = this.at(arm, new THREE.Vector3())
      const from = this.at(B[`Fist${side}`], new THREE.Vector3()).sub(s)
      const to = new THREE.Vector3(...goal).sub(s).setLength(from.length())
      this.aim(arm, from, to.lerp(from, 1 - w))
    }
  }
}
