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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Npc } from '../../content'
import { ORBIT_PIVOT, seesAngler } from '../../game/camera'
import { useCamView } from '../../game/cameraView'
import { lookOf } from '../../game/cosmetics'
import { type Quality, useGame } from '../../game/store'
import { useModel } from './kit'
import { FAR_BANK_Y, NEAR_BANK_Y, type Theme } from './layout'
import { CHARACTER_MODELS } from './models'
import { type CharacterLook, npcLook, NPC_SCALE, NPC_WALK_SPEED, PLAYER_SCALE, PLAYER_SPOT, PLAYER_YAW, playerLook, sceneColour, type Spot, STOOL_RED, STOOL_Z, stoolSize, walkPath } from './people'
import { SeatedPose, seatedWeight } from './seatedPose'

/** Nón lá gắn vào xương đầu: đáy ngang đỉnh sọ (đơn vị của model, trục y của xương đầu hướng lên). */
const HAT = { y: 0.82, radius: 1.0, height: 0.55 }
const FADE = 0.3
/** Hàng xóm đứng dậy mừng cá chừng này (ms), rồi ngồi xuống lại. */
export const VICTORY_MS = 2600
/** Cần tre của hàng xóm (m) */
const NPC_ROD = 3.6

type Mode = 'sit' | 'walk' | 'victory'
const CLIP: Record<Mode, string> = { sit: 'SitDown', walk: 'Walk', victory: 'Victory' }

// ---------------------------------------------------------------- vật liệu, hình dùng chung

const MATERIALS = new Map<string, THREE.MeshStandardMaterial>()
function material(colour: string, doubleSide = false) {
  const key = `${colour}${doubleSide ? '2' : ''}`
  let m = MATERIALS.get(key)
  if (!m) MATERIALS.set(key, (m = new THREE.MeshStandardMaterial({ color: colour, flatShading: true, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })))
  return m
}
let shared: { cone: THREE.BufferGeometry; rim: THREE.BufferGeometry; rod: THREE.BufferGeometry; stool: THREE.BufferGeometry } | null = null
function geometries() {
  if (!shared) {
    shared = {
      // nón lá: nón tròn đỉnh nhọn, cao 1, đáy bán kính 1 ở y = 0; vành là vòng mảnh
      cone: new THREE.ConeGeometry(1, 1, 18, 1, true).translate(0, 0.5, 0),
      rim: new THREE.TorusGeometry(1, 0.05, 4, 28).rotateX(Math.PI / 2),
      // cần tre: thon dần từ gốc (y = 0) tới ngọn (y = 1)
      rod: new THREE.CylinderGeometry(0.004, 0.016, 1, 5).translate(0, 0.5, 0),
      stool: stoolGeometry(),
    }
  }
  return shared
}
/**
 * Ghế nhựa thấp (kiểu ghế đẩu nhựa đỏ quán cóc): mặt ghế vuông dày, diềm dưới mặt ghế, bốn chân choãi ra, vòng
 * giằng gần đất. Một khối gộp (một lệnh vẽ), rộng 1 × sâu 1 × cao 1, đáy ở y = 0; CharacterRig co theo cỡ người.
 */
function stoolGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) =>
    parts.push(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z))
  box(1, 0.12, 1, 0, 0.94, 0) // mặt ghế
  for (const sgn of [-1, 1]) {
    box(0.9, 0.2, 0.06, 0, 0.8, sgn * 0.44) // diềm trước, sau
    box(0.06, 0.2, 0.9, sgn * 0.44, 0.8, 0) // diềm hai bên
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // chân choãi ra ngoài: đỉnh ở góc mặt ghế, chân đất lùi ra thêm ~0,06
      box(0.13, 0.92, 0.13, sx * 0.43, 0.46, sz * 0.43, -sz * 0.07, sx * 0.07)
    }
  for (const sgn of [-1, 1]) {
    box(0.86, 0.05, 0.05, 0, 0.22, sgn * 0.45) // giằng
    box(0.05, 0.05, 0.86, sgn * 0.45, 0.22, 0)
  }
  const g = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  g.computeBoundingSphere()
  return g
}

const LINE_MATERIAL = new THREE.LineBasicMaterial({ color: '#cfcab4', transparent: true, opacity: 0.45 })

// ---------------------------------------------------------------- một người có xương

/**
 * Một bản sao model: tô màu theo vật liệu, nón lá ở xương đầu, hoạt hình SitDown (chơi một lần, giữ khung cuối để
 * ngồi yên), Walk (lặp), Victory (một lần). `root` tính bằng mét, gốc ở gót chân, mặt nhìn về +z.
 */
class CharacterRig {
  readonly root = new THREE.Group()
  readonly model: THREE.Object3D
  readonly fist: THREE.Object3D | undefined
  readonly upperArm: THREE.Object3D | undefined
  private readonly head: THREE.Object3D | undefined
  private readonly meshes: THREE.SkinnedMesh[] = []
  private readonly mixer: THREE.AnimationMixer
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private hat: THREE.Group | null = null
  readonly stool: THREE.Mesh
  private readonly pose: SeatedPose
  /** độ của tư thế ngồi câu đang áp (0..1): tăng theo clip SitDown, giảm dần khi đứng dậy đi hay mừng cá */
  private poseW = 0
  mode: Mode | null = null
  /** còn bao nhiêu giây hoạt hình phải chạy (ngồi xong: 0, thôi cập nhật) */
  private busyFor = 0
  private acc = 0

  constructor(gltf: GLTF, look: CharacterLook, theme: Theme, scale: number) {
    this.model = cloneSkinned(gltf.scene)
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (!m.isSkinnedMesh) return
      m.frustumCulled = false // khối bao theo tư thế gốc, ngồi xuống hay đi thì lệch
      this.meshes.push(m)
    })
    const s = scale * look.size
    this.model.scale.setScalar(s)
    this.root.add(this.model)
    // three bỏ dấu chấm trong tên node: "Fist.R" thành "FistR"
    this.fist = this.model.getObjectByName('FistR')
    this.upperArm = this.model.getObjectByName('UpperArmR')
    this.head = this.model.getObjectByName('Head')
    this.mixer = new THREE.AnimationMixer(this.model)
    for (const clip of gltf.animations) this.actions.set(clip.name, this.mixer.clipAction(clip))
    this.pose = new SeatedPose(this.model)
    // ghế nhựa thấp dưới hông (ngồi câu), rộng hơn hông
    const size = stoolSize(s)
    this.stool = new THREE.Mesh(geometries().stool, material(STOOL_RED))
    this.stool.name = 'stool'
    this.stool.scale.set(size.w, size.h, size.d)
    this.stool.position.set(0, 0, STOOL_Z * s)
    this.root.add(this.stool)
    this.recolour(look, theme)
  }

  recolour(look: CharacterLook, theme: Theme, seatColour?: string) {
    for (const m of this.meshes) {
      const name = (m.material as THREE.Material).name || m.userData.part
      m.userData.part = name // giữ tên vật liệu gốc, vì vật liệu bị thay bằng vật liệu dùng chung
      const c = look.colours[name as keyof CharacterLook['colours']] ?? '#777777'
      m.material = material(sceneColour(c, theme))
    }
    if (this.hat) this.hat.removeFromParent()
    this.hat = null
    if (look.nonLa && this.head) {
      const g = geometries()
      const hat = new THREE.Group()
      const cone = new THREE.Mesh(g.cone, material(sceneColour(look.nonLa.hat, theme), true))
      cone.scale.set(HAT.radius, HAT.height, HAT.radius)
      const rim = new THREE.Mesh(g.rim, material(sceneColour(look.nonLa.rim, theme)))
      rim.scale.set(HAT.radius, 1, HAT.radius)
      hat.add(cone, rim)
      hat.position.y = HAT.y
      this.head.add(hat)
      this.hat = hat
    }
    this.stool.material = material(sceneColour(seatColour ?? look.stool, theme))
  }

  /** Đổi hoạt hình (chuyển mượt). instant: vào thẳng khung cuối (vd. mở cảnh đã thấy người ngồi sẵn). */
  setMode(mode: Mode, instant = false) {
    if (mode === this.mode) return
    const next = this.actions.get(CLIP[mode])
    if (!next) return
    const prev = this.mode ? this.actions.get(CLIP[this.mode]) : undefined
    next.reset()
    next.setLoop(mode === 'walk' ? THREE.LoopRepeat : THREE.LoopOnce, mode === 'walk' ? Infinity : 1)
    next.clampWhenFinished = mode !== 'walk'
    next.play()
    if (prev && prev !== next) {
      if (instant) prev.stop()
      else next.crossFadeFrom(prev, FADE, false)
    }
    const d = next.getClip().duration
    if (instant && mode !== 'walk') next.time = d
    if (instant) this.poseW = 0
    this.mode = mode
    this.busyFor = mode === 'walk' ? Infinity : instant ? 0.05 : d + FADE + 0.1
    this.stool.visible = mode !== 'walk'
  }

  /** Chạy hoạt hình; ngồi yên rồi thì thôi. hz > 0: cập nhật thưa (đồ hoạ thấp). Trả về true nếu tư thế vừa đổi. */
  update(delta: number, hz = 0) {
    if (this.busyFor <= 0) return false
    this.acc += delta
    if (hz > 0 && this.acc < 1 / hz) return false
    // tư thế ngồi câu chỉnh trên khung hoạt hình: gỡ phần chỉnh cũ, chạy hoạt hình, chỉnh lại theo độ mới
    this.pose.restore()
    this.mixer.update(this.acc)
    const sit = this.mode === 'sit' ? this.actions.get(CLIP.sit) : undefined
    this.poseW = sit ? seatedWeight(sit.time / sit.getClip().duration) : Math.max(0, this.poseW - this.acc / FADE)
    this.pose.apply(this.poseW)
    this.busyFor -= this.acc
    this.acc = 0
    return true
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.model)
    // mỗi bản sao có bộ xương riêng (kèm texture xương trên GPU); geometry và vật liệu dùng chung thì giữ lại
    for (const m of this.meshes) m.skeleton.dispose()
    this.hat?.removeFromParent()
  }
}

// ---------------------------------------------------------------- cần tre, dây của hàng xóm

const ROD_PITCH: Record<Mode, number> = { sit: 1.12, walk: -0.3, victory: 0.4 }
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

  place(rig: CharacterRig) {
    const root = rig.root
    if (!rig.fist || !rig.mode) return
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
  useEffect(
    () => () => {
      parts.rig.dispose()
      parts.rod.dispose()
    },
    [parts],
  )
  const walk = useRef<{ pos: [number, number]; goal: Spot | null; path: Spot[] }>({ pos: [0, 0], goal: null, path: [] })
  useFrame((_, delta) => {
    const { rig, rod } = parts
    const root = rig.root
    const w = walk.current
    let moved = false
    if (!w.goal) {
      // lần đầu: đã ngồi sẵn ở chỗ (hoặc đang ở ngoài khung hình), không đi vào
      w.goal = target.at
      w.pos = [target.at[0], target.at[1]]
      rig.setMode(target.seated ? 'sit' : 'walk', true)
      moved = true
    } else if (w.goal[0] !== target.at[0] || w.goal[1] !== target.at[1]) {
      w.goal = target.at
      w.path = walkPath(w.pos, target.at)
    }
    let walking = false
    let step = NPC_WALK_SPEED * Math.min(delta, 0.1)
    while (w.path.length && step > 0) {
      const [px, pz] = w.path[0]!
      const dx = px - w.pos[0]
      const dz = pz - w.pos[1]
      const dist = Math.hypot(dx, dz)
      if (dist > 1e-4) root.rotation.y = Math.atan2(dx, dz)
      const k = Math.min(1, step / Math.max(dist, 1e-6))
      w.pos = [w.pos[0] + dx * k, w.pos[1] + dz * k]
      step -= dist * k
      if (k >= 1) w.path.shift()
      walking = moved = true
    }
    root.position.set(w.pos[0], FAR_BANK_Y, w.pos[1])
    const arrived = !w.path.length
    root.visible = !arrived || target.seated
    if (!root.visible) return
    if (arrived) root.rotation.y = 0 // ngồi nhìn ra mặt hồ (về phía người chơi)
    const now = useGame.getState().now
    const cheering = arrived && wins.some((at) => now >= at && now < at + VICTORY_MS)
    rig.setMode(walking ? 'walk' : cheering ? 'victory' : 'sit')
    if (rig.update(delta, quality === 'low' ? 15 : 0) || moved) rod.place(rig)
  })
  return <primitive object={parts.rig.root} />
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
  const rig = useMemo(() => {
    const r = new CharacterRig(gltf, playerLook(lookOf(useGame.getState().player)), theme, PLAYER_SCALE)
    r.root.position.copy(PLAYER_AT)
    r.root.rotation.y = Math.PI + PLAYER_YAW
    r.setMode('sit', true)
    return r
  }, [gltf, theme])
  useEffect(() => rig.recolour(playerLook({ shirt, hat, hatRim }), theme, seat), [rig, shirt, hat, hatRim, seat, theme])
  useEffect(
    () => () => {
      rig.dispose()
      useCamView.getState().setAnglerVisible(false)
      useCamView.getState().setAnglerStool(false)
    },
    [rig],
  )
  const armBase = useRef<THREE.Quaternion | null>(null)
  useFrame(({ camera }, delta) => {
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
    const t = THREE.MathUtils.clamp(disc >= 0 ? -half + Math.sqrt(disc) : -half, 0.3, 1.6)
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
