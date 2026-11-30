/**
 * Tư thế ngồi câu (seatedPose.ts): hình học hai đốt chân, rồi áp lên model thật (cả 4 model nhân vật, đọc file .glb
 * bằng GLTFLoader trong Node) ở khung cuối SitDown: lưng cúi 15–25°, gối cao hơn hông, bàn chân phẳng trên đất trước
 * mặt và còn dính cẳng chân, mông ngồi đúng mặt ghế; người chơi với tay tới trục cần mà ghế không chạm cần.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { describe, expect, it } from 'vitest'
import { ROD } from './layout'
import { CHARACTER_MODELS } from './models'
import { NEAR_BANK_Y } from './terrain'
import { PLAYER_SCALE, PLAYER_SPOT, PLAYER_YAW, SEAT_TOP, SEATED, SEATED_FEET, STOOL_Z, stoolSize } from './people'
import { kneeFor, leanOf, SeatedPose, seatedWeight } from './seatedPose'

const deg = (r: number) => (r * 180) / Math.PI

describe('hình học tư thế ngồi', () => {
  it('đầu gối giữ đúng độ dài đùi và cẳng, gập lên trên', () => {
    const hip = [0.43, -0.44] as const
    const foot = [0.02, 0.15] as const
    const [ky, kz] = kneeFor(hip, foot, 0.45, 0.53)
    expect(Math.hypot(ky - hip[0], kz - hip[1])).toBeCloseTo(0.45, 6)
    expect(Math.hypot(ky - foot[0], kz - foot[1])).toBeCloseTo(0.53, 6)
    expect(ky).toBeGreaterThan(hip[0]) // gối cao hơn hông (ghế thấp)
    // bàn chân phía sau hông thì gối vẫn lên trên
    expect(kneeFor([0.5, 0], [0, -0.3], 0.45, 0.53)[0]).toBeGreaterThan(0.25)
  })

  it('không với tới thì duỗi thẳng về phía bàn chân', () => {
    const [ky, kz] = kneeFor([1, 0], [-1, 0], 0.4, 0.4)
    expect(ky).toBeCloseTo(0.6, 4)
    expect(kz).toBeCloseTo(0, 2)
  })

  it('độ cúi lưng dương là cúi về phía trước; độ chuyển dần 0 → 1 theo clip ngồi xuống', () => {
    expect(leanOf([0, 0], [1, 0])).toBeCloseTo(0)
    expect(deg(leanOf([0, 0], [1, 1]))).toBeCloseTo(45)
    expect(leanOf([0, 0], [1, -0.2])).toBeLessThan(0)
    expect(seatedWeight(0)).toBe(0)
    expect(seatedWeight(0.5)).toBe(0)
    expect(seatedWeight(1)).toBe(1)
    for (let t = 0; t < 1; t += 0.05) expect(seatedWeight(t + 0.05)).toBeGreaterThanOrEqual(seatedWeight(t))
  })
})

// ---------------------------------------------------------------- trên model thật

async function load(url: string): Promise<GLTF> {
  const b = readFileSync(resolve(import.meta.dirname, '../../../public', url.slice(1)))
  return new Promise((ok, bad) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '', ok, bad))
}

/** model ở khung cuối SitDown (như CharacterRig khi ngồi xong) */
async function seated(url: string) {
  const g = await load(url)
  const model = g.scene
  const mixer = new THREE.AnimationMixer(model)
  const clip = g.animations.find((a) => a.name === 'SitDown')!
  const a = mixer.clipAction(clip)
  a.setLoop(THREE.LoopOnce, 1)
  a.clampWhenFinished = true
  a.play()
  mixer.update(clip.duration + 0.1)
  model.updateMatrixWorld(true)
  return { model, mixer, pose: new SeatedPose(model) }
}

const pos = (model: THREE.Object3D, name: string) => model.worldToLocal(model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()))
/** đỉnh lưới đã bó xương (hệ model), lọc theo xương ảnh hưởng nhiều nhất */
function vertices(model: THREE.Object3D, bones?: string[]) {
  const out: THREE.Vector3[] = []
  model.updateMatrixWorld(true)
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    const si = m.geometry.attributes.skinIndex!
    const sw = m.geometry.attributes.skinWeight!
    for (let i = 0; i < m.geometry.attributes.position!.count; i++) {
      let best = 0
      for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k
      if (bones && !bones.includes(m.skeleton.bones[si.getComponent(i, best)]!.name)) continue
      out.push(model.worldToLocal(m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld)))
    }
  })
  return out
}

describe('tư thế ngồi câu trên model thật', () => {
  for (const [id, url] of Object.entries(CHARACTER_MODELS)) {
    it(`${id}: cúi người, gối cao, bàn chân phẳng trước mặt, ngồi đúng mặt ghế`, async () => {
      const { model, pose } = await seated(url)
      expect(pose.ok).toBe(true)
      const before = vertices(model)
      const hipY0 = pos(model, 'Hips').y
      pose.apply(1)
      const hip = pos(model, 'Hips')
      const neck = pos(model, 'Neck')
      const lean = deg(leanOf([hip.y, hip.z], [neck.y, neck.z]))
      expect(lean).toBeGreaterThanOrEqual(15)
      expect(lean).toBeLessThanOrEqual(25)
      expect(hip.y).toBeCloseTo(hipY0 - SEATED.drop, 3)
      for (const side of ['L', 'R']) {
        const up = pos(model, `UpperLeg${side}`)
        const knee = pos(model, `LowerLeg${side}`)
        const foot = pos(model, `Foot${side}`)
        expect(knee.y, `gối ${side}`).toBeGreaterThan(up.y)
        expect(foot.y, `bàn chân ${side} trên đất`).toBeLessThan(0.05)
        expect(foot.z, `bàn chân ${side} trước mặt`).toBeCloseTo(SEATED.footZ, 3)
        expect(foot.z - knee.z, `cẳng chân ${side} chếch về trước, không thả thẳng như đang bước`).toBeGreaterThan(0.05)
      }
      // bàn chân còn dính cẳng chân: đỉnh cẳng chân thấp nhất sát đất, cả người không lún xuống đất
      const shins = vertices(model, ['LowerLegL', 'LowerLegR'])
      expect(Math.min(...shins.map((v) => v.y))).toBeLessThan(0.05)
      expect(Math.min(...vertices(model).map((v) => v.y))).toBeGreaterThan(-0.05)
      // gót, mũi chân nằm trong khoảng SEATED_FEET (audit.ts xét các điểm này cách mép nước)
      const feet = shins.filter((v) => v.y < 0.12)
      expect(Math.min(...feet.map((v) => v.z))).toBeGreaterThanOrEqual(SEATED_FEET.heel - 0.02)
      expect(Math.max(...feet.map((v) => v.z))).toBeLessThanOrEqual(SEATED_FEET.toe + 0.02)
      expect(Math.max(...feet.map((v) => Math.abs(v.x)))).toBeLessThanOrEqual(SEATED_FEET.x + 0.03)
      // mông ngồi trên mặt ghế: không lơ lửng, không lún sâu vào ghế; ghế rộng hơn hông
      const seat = vertices(model, ['Hips'])
      const bottom = Math.min(...seat.map((v) => v.y))
      expect(bottom).toBeGreaterThan(SEAT_TOP - 0.05)
      expect(bottom).toBeLessThan(SEAT_TOP + 0.03)
      const s = stoolSize(1)
      const hips = vertices(model, ['Hips', 'UpperLegL', 'UpperLegR']).filter((v) => v.y < SEAT_TOP + 0.1 && v.z < STOOL_Z + s.d / 2)
      expect(Math.max(...hips.map((v) => Math.abs(v.x))) * 2).toBeLessThan(s.w)
      // ghế không chạm bắp chân
      expect(shins.filter((v) => v.y < SEAT_TOP && Math.abs(v.x) < s.w / 2 && v.z < STOOL_Z + s.d / 2)).toEqual([])

      // gỡ ra thì về đúng tư thế hoạt hình; áp lại nhiều lần không cộng dồn
      pose.restore()
      vertices(model).forEach((v, i) => expect(v.distanceTo(before[i]!)).toBeLessThan(1e-4))
      pose.apply(1)
      const once = vertices(model)
      pose.apply(1)
      pose.apply(1)
      vertices(model).forEach((v, i) => expect(v.distanceTo(once[i]!)).toBeLessThan(1e-4))
      pose.apply(0)
      vertices(model).forEach((v, i) => expect(v.distanceTo(before[i]!)).toBeLessThan(1e-4))
    })
  }

  it('người chơi: vai phải với tới trục cần, ghế không chạm cần', async () => {
    const { model, pose } = await seated(CHARACTER_MODELS.male)
    pose.apply(1)
    const root = new THREE.Group()
    model.scale.setScalar(PLAYER_SCALE)
    root.add(model)
    root.position.set(PLAYER_SPOT[0], NEAR_BANK_Y, PLAYER_SPOT[1])
    root.rotation.y = Math.PI + PLAYER_YAW
    root.updateMatrixWorld(true)
    const w = (n: string) => model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3())
    const shoulder = w('UpperArmR')
    const reach = shoulder.distanceTo(w('FistR'))
    const butt = new THREE.Vector3(...ROD.butt)
    const dir = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(ROD.pitch, 0, 0))
    const t = shoulder.clone().sub(butt).dot(dir)
    const gap = shoulder.clone().sub(butt).addScaledVector(dir, -t).length()
    expect(gap, 'khoảng cách vai phải tới trục cần').toBeLessThanOrEqual(reach)
    expect(t).toBeGreaterThan(0.3) // nắm trong khúc gốc (PlayerRig kẹp 0,3..1,6 m)
    // cần (bán kính ~2 cm) không xuyên qua ghế
    const s = stoolSize(PLAYER_SCALE)
    for (let u = 0; u <= 1; u += 0.01) {
      const p = root.worldToLocal(butt.clone().addScaledVector(dir, u))
      const inside = Math.abs(p.x) < s.w / 2 + 0.02 && Math.abs(p.z - STOOL_Z * PLAYER_SCALE) < s.d / 2 + 0.02 && p.y < s.h + 0.02
      expect(inside, `cần ở ${u.toFixed(2)} m từ gốc nằm trong ghế`).toBe(false)
    }
  })
})
