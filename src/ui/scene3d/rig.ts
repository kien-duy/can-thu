/**
 * Một người có xương (model Quaternius) cho cảnh 3D: bản sao, tô màu, nón lá, ghế nhựa, hoạt hình và tư thế ngồi câu.
 * Tách khỏi people3d.tsx (React, store) để test được trong Node, vd. rig-strictmode.test.ts.
 */
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Theme } from './layout'
import { type CharacterLook, sceneColour, STOOL_RED, STOOL_Z, stoolSize } from './people'
import { SeatedPose, seatedWeight } from './seatedPose'
import { StridePose } from './stridePose'

/** Nón lá gắn vào xương đầu: đáy ngang đỉnh sọ (đơn vị của model, trục y của xương đầu hướng lên). */
const HAT = { y: 0.82, radius: 1.0, height: 0.55 }
export const FADE = 0.3
/** Hàng xóm đứng dậy mừng cá chừng này (ms), rồi ngồi xuống lại. */
export const VICTORY_MS = 2600

/** stand: đứng (clip Idle), người chơi đổi chỗ: chân tay vung kiểu Minecraft chồng lên (StridePose, `stride`) */
export type Mode = 'sit' | 'walk' | 'victory' | 'stand'
export const CLIP: Record<Mode, string> = { sit: 'SitDown', walk: 'Walk', victory: 'Victory', stand: 'Idle' }
const LOOPING = (m: Mode) => m === 'walk' || m === 'stand'

// ---------------------------------------------------------------- vật liệu, hình dùng chung

const MATERIALS = new Map<string, THREE.MeshStandardMaterial>()
export function material(colour: string, doubleSide = false) {
  const key = `${colour}${doubleSide ? '2' : ''}`
  let m = MATERIALS.get(key)
  if (!m) MATERIALS.set(key, (m = new THREE.MeshStandardMaterial({ color: colour, flatShading: true, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })))
  return m
}
let shared: { cone: THREE.BufferGeometry; rim: THREE.BufferGeometry; rod: THREE.BufferGeometry; stool: THREE.BufferGeometry } | null = null
export function geometries() {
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

export const LINE_MATERIAL = new THREE.LineBasicMaterial({ color: '#cfcab4', transparent: true, opacity: 0.45 })

// ---------------------------------------------------------------- một người có xương

/**
 * Một bản sao model: tô màu theo vật liệu, nón lá ở xương đầu, hoạt hình SitDown (chơi một lần, giữ khung cuối để
 * ngồi yên), Walk (lặp), Victory (một lần). `root` tính bằng mét, gốc ở gót chân, mặt nhìn về +z.
 */
export class CharacterRig {
  readonly root = new THREE.Group()
  readonly model: THREE.Object3D
  readonly fist: THREE.Object3D | undefined
  readonly upperArm: THREE.Object3D | undefined
  private readonly head: THREE.Object3D | undefined
  private readonly meshes: THREE.SkinnedMesh[] = []
  private mixer: THREE.AnimationMixer
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private readonly clips: readonly THREE.AnimationClip[]
  /** lần tô màu gần nhất, để dựng lại sau revive() */
  private last: { look: CharacterLook; theme: Theme; seatColour?: string } | null = null
  private disposed = false
  private hat: THREE.Group | null = null
  readonly stool: THREE.Mesh
  private readonly pose: SeatedPose
  /** chân tay vung kiểu Minecraft lúc đứng đi (người chơi đổi chỗ) */
  readonly strider: StridePose
  /** góc vung chân lúc này (rad), áp ở mỗi lần update() khi mode 'stand' */
  stride = 0
  /** độ của tư thế ngồi câu đang áp (0..1): tăng theo clip SitDown, giảm dần khi đứng dậy đi hay mừng cá */
  private poseW = 0
  mode: Mode | null = null
  /** ngồi ghế có sẵn (ghế của quán nước): không vẽ ghế riêng dưới hông */
  borrowedSeat = false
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
    this.clips = gltf.animations
    this.mixer = new THREE.AnimationMixer(this.model)
    for (const clip of this.clips) this.actions.set(clip.name, this.mixer.clipAction(clip))
    this.pose = new SeatedPose(this.model)
    this.strider = new StridePose(this.model)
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
    this.last = { look, theme, seatColour }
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
    next.setLoop(LOOPING(mode) ? THREE.LoopRepeat : THREE.LoopOnce, LOOPING(mode) ? Infinity : 1)
    next.clampWhenFinished = !LOOPING(mode)
    next.play()
    if (prev && prev !== next) {
      if (instant) prev.stop()
      else next.crossFadeFrom(prev, FADE, false)
    }
    const d = next.getClip().duration
    if (instant && !LOOPING(mode)) next.time = d
    if (instant) this.poseW = 0
    this.mode = mode
    this.busyFor = LOOPING(mode) ? Infinity : instant ? 0.05 : d + FADE + 0.1
    this.stool.visible = !LOOPING(mode) && !this.borrowedSeat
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
    if (this.mode === 'stand' && this.stride !== 0) this.strider.apply(this.stride)
    this.busyFor -= this.acc
    this.acc = 0
    return true
  }

  /**
   * Dựng lại sau dispose(). StrictMode của React (bản chạy trên máy, npm run dev) cố ý gỡ rồi gắn lại mỗi component
   * một lần: effect dọn dẹp gọi dispose() (dừng và xoá hoạt hình), rồi effect chạy lại với đúng bản sao đó. Trước đây
   * bản sao bị dừng hẳn nên người đứng ở tư thế gốc (đứng thẳng) thay vì ngồi. Gọi trong effect, trước khi trả dispose.
   */
  revive() {
    if (!this.disposed) return
    this.disposed = false
    this.mixer = new THREE.AnimationMixer(this.model)
    this.actions.clear()
    for (const clip of this.clips) this.actions.set(clip.name, this.mixer.clipAction(clip))
    if (this.last) this.recolour(this.last.look, this.last.theme, this.last.seatColour)
    const mode = this.mode
    this.mode = null
    if (mode) this.setMode(mode, true)
  }

  dispose() {
    this.disposed = true
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.model)
    // mỗi bản sao có bộ xương riêng (kèm texture xương trên GPU); geometry và vật liệu dùng chung thì giữ lại
    for (const m of this.meshes) m.skeleton.dispose()
    this.hat?.removeFromParent()
  }
}

