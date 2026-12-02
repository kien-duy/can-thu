/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Người trong cảnh 3D bằng model có xương của Quaternius (Ultimate Animated Character Pack, CC0): hàng xóm ở bờ xa
 * (ngồi câu, đi đổi chỗ, ra quán, về nhà, đứng dậy mừng khi lên cá) và chính người chơi (thấy ở góc rộng và khi xoay camera).
 * Ai mặc gì, ngồi đâu, đi lối nào: scene3d/people.ts. Tải hỏng thì `fallback` (hình khối cũ trong Scene3D).
 *
 * Hiệu năng: model có xương không vẽ gộp được, nhưng chỉ có 2–3 hàng xóm và người chơi. Hình (geometry) dùng chung
 * giữa các bản sao (SkeletonUtils.clone giữ nguyên geometry), vật liệu dùng chung theo màu. Ngồi xong là thôi chạy
 * hoạt hình (tư thế đứng yên ở khung cuối), đồ hoạ thấp thì hoạt hình chỉ cập nhật 15 lần mỗi giây.
 */
import { useFrame } from '@react-three/fiber'
import { type ReactNode, type RefObject, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Npc } from '../../content'
import { ORBIT_PIVOT, seesAngler } from '../../game/camera'
import { useCamView } from '../../game/cameraView'
import { lookOf } from '../../game/cosmetics'
import { type Quality, useGame } from '../../game/store'
import { useModel } from './kit'
import { BAIT_BUCKET, ICE_BOX, NEAR_BANK_Y, type Theme } from './layout'
import { CHARACTER_MODELS } from './models'
import { type CharacterLook, npcLook, NPC_SCALE, npcScaleAt, NPC_WALK_SPEED, PLAYER_SCALE, PLAYER_SPOT, PLAYER_YAW, playerLook, sceneColour, type Spot, STOOL_RED, stoolSize, walkAlong } from './people'
import { strideDrop } from './seatWalk'
import { WALK_RT } from './seatWalk3d'
import { lakeSurfaceAt } from './terrain'
import { walkPath } from './walkways'
import { CharacterRig, geometries, LINE_MATERIAL, material, type Mode, VICTORY_MS } from './rig'
import { PROP_LOOKS } from './kit'

export { CharacterRig, VICTORY_MS }

/** Cần tre của hàng xóm (m) */
const NPC_ROD = 3.6

// ---------------------------------------------------------------- cần tre, dây của hàng xóm

const ROD_PITCH: Record<Mode, number> = { sit: 1.12, walk: -0.3, victory: 0.4, stand: -0.3 }
const tmpV = new THREE.Vector3()

/** Cần tre theo nắm tay phải: ngồi thì chĩa ra mặt nước, đi thì rút ngắn (cần rút) vác lên vai; dây rủ từ ngọn xuống nước. */
class NpcRod {
  readonly group = new THREE.Group()
  private readonly line: THREE.Line
  constructor(root: THREE.Group) {
    const rod = new THREE.Mesh(geometries().rod, material('#a88a4e'))
    rod.scale.set(1, NPC_ROD, 1)
    this.group.add(rod)
    root.add(this.group)
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3))
    this.line = new THREE.Line(geo, LINE_MATERIAL)
    this.line.frustumCulled = false
    root.add(this.line)
  }

  place(rig: CharacterRig, stowed = false) {
    const root = rig.root
    this.group.visible = !stowed
    if (stowed) this.line.visible = false
    if (stowed || !rig.fist || !rig.mode) return
    root.updateWorldMatrix(true, true)
    rig.fist.getWorldPosition(tmpV)
    this.group.position.copy(root.worldToLocal(tmpV))
    // ngồi: cần chếch sang tay phải, nhìn từ bờ bên này mới thấy là cần chứ không chĩa thẳng vào mắt
    this.group.rotation.set(ROD_PITCH[rig.mode], rig.mode === 'sit' ? -0.5 : 0, 0, 'YXZ')
    this.group.scale.y = rig.mode === 'walk' ? 0.35 : 1
    this.line.visible = rig.mode === 'sit'
    if (!this.line.visible) return
    this.group.updateMatrixWorld(true)
    const tip = this.group.localToWorld(tmpV.set(0, NPC_ROD, 0))
    const a = root.worldToLocal(tip.clone())
    const b = root.worldToLocal(tip.setY(0.02))
    const arr = this.line.geometry.attributes.position as THREE.BufferAttribute
    arr.setXYZ(0, a.x, a.y, a.z)
    arr.setXYZ(1, b.x, b.y, b.z)
    arr.needsUpdate = true
  }

  dispose() {
    this.line.geometry.dispose()
  }
}

// ---------------------------------------------------------------- hàng xóm

export interface NpcTarget {
  at: Spot
  seated: boolean
  /** hướng mặt khi ngồi (0 = nhìn ra hồ) */
  ry?: number
  /** ngồi ở quán nước: cất cần, ngồi ghế của quán */
  atStall?: boolean
}

/** Một hàng xóm bằng model; tải hỏng thì vẽ `fallback`. `wins`: lúc người này lên cá (đứng dậy mừng VICTORY_MS). */
export function NpcCharacter({ npc, target, wins, theme, quality, fallback }: { npc: Npc; target: NpcTarget; wins: readonly number[]; theme: Theme; quality: Quality; fallback: ReactNode }) {
  const look = useMemo(() => npcLook(npc), [npc])
  const gltf = useModel(CHARACTER_MODELS[look.model])
  if (!gltf) return <>{fallback}</>
  return <NpcRig gltf={gltf} look={look} target={target} wins={wins} theme={theme} quality={quality} />
}

function NpcRig({ gltf, look, target, wins, theme, quality }: { gltf: GLTF; look: CharacterLook; target: NpcTarget; wins: readonly number[]; theme: Theme; quality: Quality }) {
  const parts = useMemo(() => {
    const rig = new CharacterRig(gltf, look, theme, NPC_SCALE)
    return { rig, rod: new NpcRod(rig.root) }
  }, [gltf, look, theme])
  useEffect(() => {
    parts.rig.revive() // StrictMode: effect chạy lại sau lần dọn thử (xem CharacterRig.revive)
    return () => {
      parts.rig.dispose()
      parts.rod.dispose()
    }
  }, [parts])
  const walk = useRef<{ pos: [number, number]; y: number; goal: Spot | null; path: Spot[]; scale: number }>({ pos: [0, 0], y: 0, goal: null, path: [], scale: 0 })
  useFrame((_, delta) => {
    const { rig, rod } = parts
    const root = rig.root
    const w = walk.current
    let moved = false
    if (!w.goal) {
      // lần đầu: đã ngồi sẵn ở chỗ (hoặc đang ở ngoài khung hình), không đi vào
      w.goal = target.at
      w.pos = [target.at[0], target.at[1]]
      w.y = lakeSurfaceAt(theme, w.pos[0], w.pos[1])
      rig.borrowedSeat = !!target.atStall
      rig.setMode(target.seated ? 'sit' : 'walk', true)
      moved = true
    } else if (w.goal[0] !== target.at[0] || w.goal[1] !== target.at[1]) {
      w.goal = target.at
      w.path = walkPath(theme, w.pos, target.at)
    }
    let walking = false
    if (w.path.length) {
      const next = walkAlong(w.pos, w.path, NPC_WALK_SPEED * Math.min(delta, 0.1))
      w.pos = next.pos
      if (next.heading !== null) root.rotation.y = next.heading
      walking = moved = true
    }
    // đứng theo mặt đất (bậc câu thấp hơn bờ): bước lên xuống bậc mượt chứ không giật
    const ground = lakeSurfaceAt(theme, w.pos[0], w.pos[1])
    w.y = walking ? w.y + (ground - w.y) * Math.min(1, delta * 10) : ground
    root.position.set(w.pos[0], w.y, w.pos[1])
    const arrived = !w.path.length
    root.visible = !arrived || target.seated
    if (!root.visible) return
    // cỡ theo khoảng cách tới người chơi (npcScaleAt): gần thì cỡ thật, xa thì to hơn cho dễ thấy. Ngồi ghế quán thì
    // cỡ của quán (NPC_SCALE). Trượt dần về cỡ đích (lần đầu đặt thẳng) nên đổi chỗ, tới quán không giật hình.
    root.parent?.updateWorldMatrix(true, false)
    const at = tmpV.copy(root.position)
    if (root.parent) at.applyMatrix4(root.parent.matrixWorld)
    const goal = arrived && target.atStall ? NPC_SCALE : npcScaleAt(Math.hypot(at.x - PLAYER_AT.x, at.z - PLAYER_AT.z))
    w.scale = w.scale ? w.scale + (goal - w.scale) * Math.min(1, delta * 3) : goal
    root.scale.setScalar(w.scale / NPC_SCALE)
    // ngồi câu nhìn ra mặt hồ (về phía người chơi); ở quán thì quay vào bàn
    if (arrived) root.rotation.y = target.ry ?? 0
    const stall = arrived && !!target.atStall
    if (rig.borrowedSeat !== stall) {
      rig.borrowedSeat = stall
      moved = true
    }
    const now = useGame.getState().now
    // ở quán không câu nên không có cá để mừng
    const cheering = arrived && !stall && wins.some((at) => now >= at && now < at + VICTORY_MS)
    rig.setMode(walking ? 'walk' : cheering ? 'victory' : 'sit')
    rig.stool.visible = rig.mode !== 'walk' && !rig.borrowedSeat
    if (rig.update(delta, quality === 'low' ? 15 : 0) || moved) rod.place(rig, stall)
  })
  return <primitive object={parts.rig.root} />
}

// ---------------------------------------------------------------- đồ người chơi ôm theo lúc đổi chỗ

/** Cần rút gọn lại lúc đi (m) */
const CARRY_ROD = 1.35
const CARRY_ROD_COLOUR = '#a88a4e'

/**
 * Đồ người chơi ôm theo khi đi đổi chỗ (seatWalk3d.tsx): tay phải cầm cần đã rút gọn chĩa lên sau vai, tay trái xách
 * thùng xốp đựng đá có xô mồi chồng trên nắp, ghế nhựa đeo sau lưng, ô che (nếu đang dùng đồ trang trí "Ô") cụp lại
 * đeo chéo sau lưng. Dựng bằng khối (thùng, xô, ô) và hình dùng chung (cần, ghế), mỗi khung hình đặt theo nắm tay và
 * ngực của hoạt hình, như cần của hàng xóm (NpcRod). Hệ của gốc người (mét, gót chân ở gốc, mặt nhìn +z).
 */
class Carry {
  readonly group = new THREE.Group()
  private readonly rod = new THREE.Mesh(geometries().rod, material(CARRY_ROD_COLOUR))
  private readonly box = new THREE.Group()
  private readonly back = new THREE.Group()
  private readonly stool: THREE.Mesh
  private readonly shade = new THREE.Group()
  private readonly torso: THREE.Object3D | undefined
  private readonly fistL: THREE.Object3D | undefined
  private readonly theme: Theme
  constructor(rig: CharacterRig, theme: Theme) {
    this.theme = theme
    const col = (key: string, role: string) => sceneColour(PROP_LOOKS[key]?.[role] ?? '#dddddd', theme)
    this.rod.scale.set(1.4, CARRY_ROD, 1.4)
    // thùng xốp (đúng cỡ ICE_BOX), nắp sáng hơn, quai xách; xô mồi xanh chồng trên nắp
    const body = new THREE.Mesh(new THREE.BoxGeometry(ICE_BOX.w, ICE_BOX.h, ICE_BOX.d), material(col('icebox', 'c_b86746')))
    body.position.y = -ICE_BOX.h / 2 - 0.04
    const lid = new THREE.Mesh(new THREE.BoxGeometry(ICE_BOX.w + 0.02, 0.04, ICE_BOX.d + 0.02), material(col('icebox', 'c_e78f65')))
    lid.position.y = -0.04
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.03), material('#3a3a3a'))
    strap.position.y = -0.01
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(BAIT_BUCKET.r, BAIT_BUCKET.r * 0.8, BAIT_BUCKET.h, 8), material(col('bait-bucket', 'c_8a91ad')))
    bucket.position.set(ICE_BOX.w * 0.18, BAIT_BUCKET.h / 2 - 0.02, 0)
    this.box.add(body, lid, strap, bucket)
    // ghế đeo sau lưng: mặt ghế áp vào lưng, chân chĩa ra sau
    const st = stoolSize(PLAYER_SCALE)
    this.stool = new THREE.Mesh(geometries().stool, material(STOOL_RED))
    this.stool.scale.set(st.w, st.h, st.d)
    this.stool.rotation.x = Math.PI / 2
    this.stool.position.set(0, -0.05, -0.08 - st.h)
    this.back.add(this.stool, this.shade)
    this.group.add(this.rod, this.box, this.back)
    this.group.visible = false
    rig.root.add(this.group)
    this.torso = rig.model.getObjectByName('Torso')
    this.fistL = rig.model.getObjectByName('FistL')
  }

  /** màu ghế (đồ trang trí "Ghế"), ô che cụp (đồ trang trí "Ô", null: không có ô) */
  dress(seat: string | undefined, shade: { colour: string; stripe: string } | null) {
    this.stool.material = material(sceneColour(seat ?? STOOL_RED, this.theme))
    this.shade.clear()
    if (!shade) return
    // ô cụp: cán, tán cuốn tròn quanh cán, dây buộc; đeo chéo từ hông phải lên qua vai trái
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.5, 5), material('#4a4038'))
    pole.position.y = 0.2
    const furl = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.75, 8), material(sceneColour(shade.colour, this.theme)))
    furl.rotation.x = Math.PI
    furl.position.y = 0.55
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), material(sceneColour(shade.stripe, this.theme)))
    tie.position.y = 0.45
    this.shade.add(pole, furl, tie)
    this.shade.position.set(0, 0, -0.16)
    this.shade.rotation.z = 0.62
  }

  /** đặt theo tư thế lúc này; `pop` 0..1: đồ hiện dần lúc vừa nhấc lên */
  place(rig: CharacterRig, on: boolean, pop: number) {
    this.group.visible = on
    if (!on) return
    const root = rig.root
    root.updateWorldMatrix(true, true)
    const k = Math.max(0.01, pop)
    if (rig.fist) {
      rig.fist.getWorldPosition(tmpV)
      this.rod.position.copy(root.worldToLocal(tmpV))
      this.rod.rotation.set(-0.35, 0, 0.12, 'YXZ')
      this.rod.scale.set(1.4 * k, CARRY_ROD * k, 1.4 * k)
    }
    if (this.fistL) {
      this.fistL.getWorldPosition(tmpV)
      this.box.position.copy(root.worldToLocal(tmpV))
      this.box.position.x += 0.06 // thùng lệch ra ngoài, không cắm vào đùi
      this.box.scale.setScalar(k)
    }
    if (this.torso) {
      this.torso.getWorldPosition(tmpV)
      this.back.position.copy(root.worldToLocal(tmpV))
      this.back.scale.setScalar(k)
    }
  }

  dispose() {
    this.group.removeFromParent()
  }
}

// ---------------------------------------------------------------- người chơi

/**
 * Chỗ người chơi ngồi: PLAYER_SPOT trong people.ts. Từ góc ngồi câu, người chơi chính là camera (thân nằm dưới, ngoài khung hình), nên chỉ hiện khi camera ở xa
 * (góc rộng, góc "Xem người câu", lúc xoay camera): xem seesAngler trong game/camera.ts.
 */
const PLAYER_AT = new THREE.Vector3(PLAYER_SPOT[0], NEAR_BANK_Y, PLAYER_SPOT[1])
/** khối cầu bao người ngồi, ghế, nón (để biết thân có trong khung hình không) */
const BODY = new THREE.Sphere(new THREE.Vector3(...ORBIT_PIVOT), 0.8)
const view = { frustum: new THREE.Frustum(), m: new THREE.Matrix4(), stool: new THREE.Sphere() }
const aim = { s: new THREE.Vector3(), f: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3(), t: new THREE.Vector3(), q: new THREE.Quaternion(), pq: new THREE.Quaternion(), base: new THREE.Quaternion() }

/** Người chơi (Casual_Male) ngồi ghế nhựa thấp, cúi người về phía phao, tay phải nắm cần: cần, dây, phao vẫn do RodAndLine điều khiển như cũ. */
export function PlayerAngler({ rodRoot, theme, quality }: { rodRoot: RefObject<THREE.Group | null>; theme: Theme; quality: Quality }) {
  const gltf = useModel(CHARACTER_MODELS.male)
  if (!gltf) return null // trước đây không có thân người: tải hỏng thì thôi, cần vẫn ở đó
  return <PlayerRig gltf={gltf} rodRoot={rodRoot} theme={theme} quality={quality} />
}

function PlayerRig({ gltf, rodRoot, theme, quality }: { gltf: GLTF; rodRoot: RefObject<THREE.Group | null>; theme: Theme; quality: Quality }) {
  const shirt = useGame((s) => lookOf(s.player).shirt)
  const hat = useGame((s) => lookOf(s.player).hat)
  const hatRim = useGame((s) => lookOf(s.player).hatRim)
  const seat = useGame((s) => lookOf(s.player).seat?.colour)
  const shadeColour = useGame((s) => lookOf(s.player).shade?.colour)
  const shadeStripe = useGame((s) => lookOf(s.player).shade?.stripe)
  const rig = useMemo(() => {
    const r = new CharacterRig(gltf, playerLook(lookOf(useGame.getState().player)), theme, PLAYER_SCALE)
    r.root.position.copy(PLAYER_AT)
    r.root.rotation.y = Math.PI + PLAYER_YAW
    r.setMode('sit', true)
    return r
  }, [gltf, theme])
  useEffect(() => rig.recolour(playerLook({ shirt, hat, hatRim }), theme, seat), [rig, shirt, hat, hatRim, seat, theme])
  const carry = useMemo(() => new Carry(rig, theme), [rig, theme])
  useEffect(() => () => carry.dispose(), [carry])
  useEffect(() => carry.dress(seat, shadeColour ? { colour: shadeColour, stripe: shadeStripe ?? shadeColour } : null), [carry, seat, shadeColour, shadeStripe])
  const walked = useRef(false)
  useEffect(() => {
    rig.revive() // StrictMode: effect chạy lại sau lần dọn thử (xem CharacterRig.revive)
    return () => {
      rig.dispose()
      useCamView.getState().setAnglerVisible(false)
      useCamView.getState().setAnglerStool(false)
    }
  }, [rig])
  const armBase = useRef<THREE.Quaternion | null>(null)
  useFrame(({ camera }, delta) => {
    const root = rig.root
    if (WALK_RT.active) {
      // đổi chỗ ngồi (seatWalk3d.tsx): đứng dậy, ôm đồ đi theo lối quanh hồ, vung chân tay kiểu Minecraft, ngồi xuống
      walked.current = true
      root.rotation.y = WALK_RT.yaw
      root.scale.setScalar(WALK_RT.boost)
      rig.setMode(WALK_RT.standing ? 'stand' : 'sit')
      rig.stride = WALK_RT.standing && !WALK_RT.boat ? WALK_RT.swing : 0
      // chân thẳng vung ra thì bàn chân nhấc lên: hạ người xuống cho chân chạm đất
      const drop = strideDrop(rig.stride, rig.strider.legLength * PLAYER_SCALE * WALK_RT.boost)
      root.position.set(WALK_RT.pos.x, WALK_RT.pos.y - drop, WALK_RT.pos.z)
      // camera còn ở chỗ mắt người câu (vừa đứng dậy) thì chưa vẽ thân
      root.visible = camera.position.distanceTo(tmpV.copy(root.position).setY(root.position.y + 1.1 * WALK_RT.boost)) > 2.2
      useCamView.getState().setAnglerVisible(root.visible)
      useCamView.getState().setAnglerStool(false)
      rig.update(delta, 0)
      carry.place(rig, WALK_RT.carrying && root.visible, WALK_RT.pop)
      armBase.current = null
      return
    }
    if (walked.current) {
      // xong (hoặc bỏ qua giữa chừng): về ngồi đúng chỗ, đồ bày ra ghế
      walked.current = false
      root.position.copy(PLAYER_AT)
      root.rotation.y = Math.PI + PLAYER_YAW
      root.scale.setScalar(1)
      rig.stride = 0
      if (rig.mode !== 'sit') rig.setMode('sit', true)
      carry.place(rig, false, 1)
    }
    // vẽ khi camera thật sự thấy thân: không ở chỗ mắt người câu (góc ngồi câu) và thân nằm trong khung hình
    // (góc rộng, góc "Xem người câu", lúc xoay camera); camera ghé lại gần phao thì thân ở sau lưng camera
    camera.updateMatrixWorld()
    view.frustum.setFromProjectionMatrix(view.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    rig.root.visible = seesAngler([camera.position.x, camera.position.y, camera.position.z], view.frustum.intersectsSphere(BODY))
    useCamView.getState().setAnglerVisible(rig.root.visible)
    // ghế có hiện và nằm trong khung hình không (e2e: data-angler-stool)
    const stool = rig.stool
    if (rig.root.visible && stool.visible) {
      stool.updateWorldMatrix(true, false)
      view.stool.copy(stool.geometry.boundingSphere!).applyMatrix4(stool.matrixWorld)
    }
    useCamView.getState().setAnglerStool(rig.root.visible && stool.visible && view.frustum.intersectsSphere(view.stool))
    if (!rig.root.visible) return
    const arm = rig.upperArm
    const fist = rig.fist
    const rod = rodRoot.current
    if (rig.update(delta, quality === 'low' ? 15 : 0) || !armBase.current) armBase.current = arm ? arm.quaternion.clone() : null
    if (!arm || !fist || !rod || !armBase.current) return
    // vươn tay phải tới thân cần: xoay cả cánh tay quanh vai sao cho nắm tay nằm trên trục cần (cần nhấc, dòng thì tay theo)
    arm.quaternion.copy(armBase.current)
    rig.root.updateWorldMatrix(true, true)
    rod.updateWorldMatrix(true, false)
    arm.getWorldPosition(aim.s)
    fist.getWorldPosition(aim.f)
    rod.getWorldPosition(aim.b)
    aim.d.set(0, 1, 0).applyQuaternion(rod.getWorldQuaternion(aim.q))
    const len = aim.f.distanceTo(aim.s)
    // điểm trên trục cần cách vai đúng một sải tay (lấy điểm xa gốc hơn); với không tới thì lấy điểm gần vai nhất
    const half = aim.d.dot(aim.t.copy(aim.b).sub(aim.s))
    const disc = half * half - (aim.t.lengthSq() - len * len)
    // quãng nắm được trên cần (Scene3D RodAndLine ghi vào userData.grip): cần dài thì nắm trên thân, cành tre thì nắm gốc
    const [gripMin, gripMax] = (rod.userData.grip as readonly [number, number] | undefined) ?? [0.3, 1.6]
    const t = THREE.MathUtils.clamp(disc >= 0 ? -half + Math.sqrt(disc) : -half, gripMin, gripMax)
    aim.t.copy(aim.b).addScaledVector(aim.d, t)
    const from = aim.f.sub(aim.s).normalize()
    const to = aim.t.sub(aim.s).normalize()
    aim.q.setFromUnitVectors(from, to) // phép xoay trong hệ thế giới
    arm.parent!.getWorldQuaternion(aim.pq)
    // local mới = cha⁻¹ · xoay · cha · local
    arm.quaternion.premultiply(aim.base.copy(aim.pq).invert().multiply(aim.q).multiply(aim.pq))
  })
  return <primitive object={rig.root} />
}
