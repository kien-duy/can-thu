/**
 * Bước đi kiểu Minecraft cho model Quaternius: chân thẳng đơ vung tới lui quanh hông như con lắc, tay vung ngược chiều
 * quanh vai (chân trái tới thì tay trái lùi). Chồng lên khung hoạt hình đứng (Idle), mỗi lần mixer cập nhật một lần
 * (CharacterRig.update), nên không cộng dồn. Góc vung tính ở scene3d/seatWalk.ts (strideAngle, có test).
 *
 * Bàn chân của model là xương riêng (con của gốc, không theo cẳng chân), nên sau khi xoay đùi thì đặt lại bàn chân
 * vào cuối cẳng chân và xoay theo. Mọi phép xoay tính trong hệ của model (gốc ở gót chân, mặt nhìn +z, x sang trái).
 */
import * as THREE from 'three'
import { SEAT_WALK } from './seatWalk'

const BONES = ['UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR', 'UpperArmL', 'UpperArmR'] as const
type BoneName = (typeof BONES)[number]

const X = new THREE.Vector3(1, 0, 0)
const tmp = {
  q: new THREE.Quaternion(),
  r: new THREE.Quaternion(),
  mq: new THREE.Quaternion(),
  pq: new THREE.Quaternion(),
  lq: new THREE.Quaternion(),
  fq: new THREE.Quaternion(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
}

export class StridePose {
  private readonly bones: Partial<Record<BoneName, THREE.Object3D>> = {}
  /** dài chân (hông → bàn chân) trong tư thế đứng, đơn vị model; 0 nếu thiếu xương */
  readonly legLength: number

  constructor(private readonly model: THREE.Object3D) {
    for (const n of BONES) this.bones[n] = model.getObjectByName(n)
    const B = this.bones
    if (B.UpperLegL && B.FootL) {
      model.updateWorldMatrix(true, true)
      const hip = model.worldToLocal(B.UpperLegL.getWorldPosition(new THREE.Vector3()))
      const foot = model.worldToLocal(B.FootL.getWorldPosition(new THREE.Vector3()))
      this.legLength = hip.y - foot.y
    } else this.legLength = 0
  }

  get ok() {
    return BONES.every((n) => this.bones[n])
  }

  /** xoay xương quanh khớp của nó một góc quanh trục x của model */
  private swing(o: THREE.Object3D, angle: number) {
    this.model.getWorldQuaternion(tmp.mq)
    o.parent!.getWorldQuaternion(tmp.pq)
    tmp.r.setFromAxisAngle(X, angle)
    // xoay trong hệ thế giới: model · r · model⁻¹; local mới = cha⁻¹ · xoay · cha · local
    tmp.q.copy(tmp.mq).multiply(tmp.r).multiply(tmp.mq.invert())
    o.quaternion.premultiply(tmp.r.copy(tmp.pq).invert().multiply(tmp.q).multiply(tmp.pq))
    o.updateMatrixWorld(true)
  }

  /** Vung chân góc `a` (rad; chân trái +a, chân phải -a), tay ngược chiều theo armAmp/legAmp. */
  apply(a: number) {
    if (!this.ok || a === 0) return
    const B = this.bones as Record<BoneName, THREE.Object3D>
    this.model.updateWorldMatrix(true, true)
    const arm = (a * SEAT_WALK.armAmp) / SEAT_WALK.legAmp
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      const up = B[`UpperLeg${side}`]
      const low = B[`LowerLeg${side}`]
      const foot = B[`Foot${side}`]
      // bàn chân như gắn ở cuối cẳng chân: chỗ và hướng so với cẳng chân, đo trước khi xoay
      const tip = low.worldToLocal(foot.getWorldPosition(tmp.a))
      const rel = low.getWorldQuaternion(tmp.lq).invert().multiply(foot.getWorldQuaternion(tmp.fq))
      const relQ = rel.clone()
      const tipV = tip.clone()
      this.swing(up, sign * a)
      // đặt lại bàn chân ở cuối cẳng chân, xoay theo cẳng chân
      const at = low.localToWorld(tipV)
      foot.position.copy(foot.parent!.worldToLocal(at))
      const want = low.getWorldQuaternion(tmp.lq).multiply(relQ)
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(tmp.pq).invert().multiply(want))
      foot.updateMatrixWorld(true)
      this.swing(B[`UpperArm${side}`], -sign * arm)
    }
  }
}
