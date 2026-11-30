/**
 * Con cá vừa vớt trong cảnh 3D: treo dưới ngọn cần, quẫy đuôi. Model theo dáng thân của loài (scene3d/fish.ts):
 * cá của Quaternius (Animated Fish Pack, CC0) cho cá thân cao, thân đĩa, thân dài; cá nhỏ của Kenney cho cá mảnh.
 * Tô lại theo màu lưng, bụng, vây của loài, dài theo cân nặng.
 *
 * Quẫy: model không có xương, nên thân và đuôi uốn bằng cách dịch đỉnh trong shader (onBeforeCompile): đỉnh càng
 * về phía đuôi càng lệch ngang nhiều, theo sóng chạy từ đầu ra đuôi. Chỉ một con cá, một bộ uniform dùng chung.
 *
 * Chỉ vẽ ở pha kết quả khi cá lên bờ (RodAndLine trong Scene3D.tsx ghi vị trí vào LIFT): lúc kéo không lộ loài.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../../game/store'
import { useModel } from './kit'
import { FISH_MODEL_OF, FISH_PARTS, FISH_TURN, type FishShape, fishLook, type FishTint } from './fish'
import type { Theme } from './layout'
import { mixHex, sceneColour } from './people'

/** Vị trí cá do RodAndLine ghi mỗi khung hình (cùng chỗ đầu dây). */
export const LIFT = { active: false, mouth: new THREE.Vector3(), swing: 0, flop: 0 }


/** Uniform chung của shader quẫy: thời gian, biên độ (theo chiều dài 1). */
const U = { uFishTime: { value: 0 }, uFishAmp: { value: 0 } }

const MATS = new Map<string, THREE.MeshStandardMaterial>()
/** Vật liệu cá theo màu: MeshStandardMaterial thêm một đoạn dịch đỉnh (thân dài 1, đầu ở z = 0, đuôi ở z = -1). */
function fishMaterial(colour: string) {
  let m = MATS.get(colour)
  if (m) return m
  // tự sáng nhẹ: cá treo ngược nắng (mặt trời sau bờ xa) vẫn thấy màu
  m = new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.3, flatShading: true, roughness: 0.5, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFishTime = U.uFishTime
    shader.uniforms.uFishAmp = U.uFishAmp
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFishTime;\nuniform float uFishAmp;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // 0 ở mõm, 1 ở chóp đuôi: đầu gần như đứng yên, đuôi quẫy mạnh nhất
      float fishW = clamp(-position.z, 0.0, 1.0);
      transformed.x += sin(uFishTime * 11.0 + position.z * 5.5) * uFishAmp * fishW * fishW;`,
    )
  }
  m.customProgramCacheKey = () => 'can-thu-fish-bend'
  MATS.set(colour, m)
  return m
}

type FishGeo = { parts: { geo: THREE.BufferGeometry; role: string }[] }
const GEOS = new Map<string, FishGeo>()
/** Gộp mesh theo vật liệu, xoay cho đầu về +z, đặt mõm ở gốc, thu thân về dài 1. */
function fishGeometry(shape: FishShape, gltf: GLTF): FishGeo {
  const hit = GEOS.get(shape)
  if (hit) return hit
  gltf.scene.updateMatrixWorld(true)
  const by = new Map<string, THREE.BufferGeometry[]>()
  const turn = new THREE.Matrix4().makeRotationY(FISH_TURN[shape])
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const role = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name || '_'
    let g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(turn)
    if (g.index) g = g.toNonIndexed()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    by.set(role, [...(by.get(role) ?? []), g])
  })
  const parts = [...by].map(([role, gs]) => ({ role, geo: gs.length === 1 ? gs[0]! : mergeGeometries(gs)! }))
  const box = new THREE.Box3()
  for (const p of parts) {
    p.geo.computeBoundingBox()
    box.union(p.geo.boundingBox!)
  }
  const len = Math.max(1e-3, box.max.z - box.min.z)
  for (const p of parts) {
    p.geo.translate(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.max.z).scale(1 / len, 1 / len, 1 / len)
    p.geo.computeBoundingSphere()
  }
  const out = { parts }
  GEOS.set(shape, out)
  return out
}

const partColour = (tint: FishTint, part: keyof FishTint | 'dark' | undefined) => (part === 'dark' ? mixHex(tint.back, '#000000', 0.45) : tint[part ?? 'back'])

/** Cá vừa vớt: chỉ ở pha kết quả, khi cá đã lên bờ (lời báo kết quả cũng nói cá gì lúc này). */
export function LandedFish3D({ theme }: { theme: Theme }) {
  const fish = useGame((s) => (s.game.phase === 'result' && s.game.result?.kind === 'landed' ? s.game.result.fish : null))
  if (!fish) return null
  return <FishModel key={fish.caughtAt} speciesId={fish.speciesId} weightG={fish.weightG} theme={theme} />
}

function FishModel({ speciesId, weightG, theme }: { speciesId: string; weightG: number; theme: Theme }) {
  const look = useMemo(() => fishLook(speciesId, weightG), [speciesId, weightG])
  const gltf = useModel(FISH_MODEL_OF[look.shape])
  const group = useRef<THREE.Group>(null)
  const geo = useMemo(() => (gltf ? fishGeometry(look.shape, gltf) : null), [gltf, look.shape])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    g.visible = LIFT.active
    if (!LIFT.active) return
    g.position.copy(LIFT.mouth)
    // treo đầu lên, sườn quay về phía bờ (người chơi nhìn thấy cả thân); xoay nhẹ theo dây
    g.rotation.set(0, Math.PI / 2 + Math.sin(clock.elapsedTime * 0.9) * 0.35, LIFT.swing * 0.6, 'ZYX')
    U.uFishTime.value = clock.elapsedTime
    U.uFishAmp.value = 0.16 * LIFT.flop
  })
  if (!gltf || !geo) {
    // tải hỏng: một khối thoi thay cho cá, cùng màu lưng
    return (
      <group ref={group}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -look.lengthM / 2, 0]} scale={[look.lengthM * 0.18, look.lengthM / 2, look.lengthM * 0.3]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={sceneColour(look.tint.back, theme)} flatShading />
        </mesh>
      </group>
    )
  }
  const roles = FISH_PARTS[look.shape]
  return (
    <group ref={group}>
      {/* đầu (+z của model) chỉ lên trời: xoay -90° quanh x */}
      <group rotation={[-Math.PI / 2, 0, 0]} scale={look.lengthM}>
        {geo.parts.map((p) => (
          <mesh key={p.role} geometry={p.geo} material={fishMaterial(sceneColour(partColour(look.tint, roles[p.role]), theme))} castShadow />
        ))}
      </group>
    </group>
  )
}
