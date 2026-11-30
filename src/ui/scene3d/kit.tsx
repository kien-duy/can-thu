/**
 * Model ngoài cho cảnh 3D: cây cỏ đá của Kenney (tô lại theo bảng màu của game, vẽ gộp bằng InstancedMesh) và
 * trâu, nai, người của Quaternius (có xương, có hoạt hình; người dựng ở scene3d/people3d.tsx). Chỉ cảnh 3D import
 * file này, nên model chỉ tải khi cảnh 3D gắn; mặt cắt 2D không tải file .glb nào. Tải hỏng thì từng nhóm quay về hình dựng bằng khối như trước, không làm sập cảnh.
 */
import { useAnimations } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Component, type ReactNode, type RefObject, Suspense, use, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Placement, Theme } from './layout'
import { ANIMAL_MODELS, CHARACTER_MODELS, type ModelId, MODELS } from './models'

/**
 * Tải model một lần cho mỗi đường dẫn, hỏng thì trả null thay vì ném lỗi. Không dùng useGLTF của drei ở đây:
 * lỗi tải của nó đi qua error boundary, mà R3F báo cả lỗi đã bắt lên window (reportError), nên mất mạng là
 * trang hiện hàng loạt lỗi "uncaught" dù cảnh vẫn chạy. Không cần Draco/Meshopt (file không nén kiểu đó;
 * Draco còn đi tải bộ giải mã từ CDN, không chạy offline).
 */
const LOADS = new Map<string, Promise<GLTF | null>>()
const loader = new GLTFLoader()
function loadModel(url: string): Promise<GLTF | null> {
  let p = LOADS.get(url)
  if (!p) {
    p = loader.loadAsync(url).catch((e: unknown) => {
      console.warn(`can-thu: 3D model ${url} failed to load, using primitive fallback`, e) // log cho dev, không hiện cho người chơi
      return null
    })
    LOADS.set(url, p)
  }
  return p
}
/** Một bộ model tải chung; promise được giữ lại theo tên bộ để use() không treo lại mỗi lần vẽ. */
const SETS = new Map<string, Promise<(GLTF | null)[]>>()
function loadSet(ids: ModelId[]) {
  const key = ids.join(',')
  let p = SETS.get(key)
  if (!p) SETS.set(key, (p = Promise.all(ids.map((id) => loadModel(MODELS[id])))))
  return p
}
/** Đọc model trong lúc vẽ (treo Suspense tới khi tải xong); null = không tải được. */
export const useModel = (url: string) => use(loadModel(url))

// tải sẵn ngay khi chunk cảnh 3D được nạp (chỉ lúc cảnh 3D gắn)
for (const url of [...Object.values(MODELS), ...Object.values(CHARACTER_MODELS)]) void loadModel(url)

// ---------------------------------------------------------------- bảng màu

/**
 * Màu Kenney rất tươi (lá xanh ngọc, gỗ cam): tô lại theo vật liệu, gần với màu khối cũ trong Scene3D và
 * replica/brand.md (leaf #3F6B3A, water #1D5C73). Ban đêm tối đi nhờ đèn như mọi thứ khác trong cảnh.
 */
const PALETTE: Record<Theme, Record<string, string>> = {
  fee_pond: { leafsGreen: '#4a7a3e', leafsDark: '#3f6b3a', grass: '#5a8243', woodBark: '#5b4630', woodBarkDark: '#4a3826', woodInner: '#a08a62', dirt: '#7d776a', stone: '#8a8c86', _defaultMat: '#8a8c86', colorRed: '#e89ab0' },
  river: { leafsGreen: '#567f38', leafsDark: '#456f3c', grass: '#6b8f3a', woodBark: '#5b4630', woodBarkDark: '#4a3826', woodInner: '#a08a62', dirt: '#7a6f5c', stone: '#8a8c86', _defaultMat: '#8a8c86', colorRed: '#e89ab0' },
  mountain: { leafsGreen: '#3f6b3a', leafsDark: '#33593a', grass: '#4f7444', woodBark: '#4f3f2e', woodBarkDark: '#45372a', woodInner: '#9a8662', dirt: '#6e706a', stone: '#7f8580', _defaultMat: '#7f8580', colorRed: '#e89ab0' },
}
/** Màu riêng của vài model, đè lên bảng chung. */
const MODEL_TINT: Partial<Record<ModelId, Record<string, string>>> = {
  plant_flatTall: { leafsGreen: '#8a9a4a' }, // lau, cùng màu cọng lau cũ
  grass_large: { grass: '#7f9448' },
  lily_large: { leafsGreen: '#4f8a46', leafsDark: '#3f7a42' },
  lily_small: { leafsGreen: '#4f8a46', leafsDark: '#3f7a42' },
  crops_bambooStageA: { grass: '#7fa04a' },
  rock_tallA: { _defaultMat: '#6e706a' },
}

const MATERIALS = new Map<string, THREE.MeshStandardMaterial>()
/** Vật liệu dùng chung theo màu: cùng kiểu với khối cũ (meshStandardMaterial, mặt phẳng). */
function materialFor(colour: string) {
  let m = MATERIALS.get(colour)
  if (!m) MATERIALS.set(colour, (m = new THREE.MeshStandardMaterial({ color: colour, flatShading: true })))
  return m
}

// ---------------------------------------------------------------- gộp hình

type Part = { geo: THREE.BufferGeometry; role: string }
type Prepared = { parts: Part[]; height: number }
const PREPARED = new WeakMap<THREE.Object3D, Prepared>()

/**
 * Gộp mọi mesh của một model thành một hình cho mỗi vật liệu (đã áp phép biến đổi của node), đế đặt ở y = 0.
 * Mỗi phần thành một InstancedMesh: cả rừng cây cùng loại chỉ tốn một lệnh vẽ cho mỗi vật liệu.
 */
function prepare(scene: THREE.Object3D): Prepared {
  const hit = PREPARED.get(scene)
  if (hit) return hit
  scene.updateMatrixWorld(true)
  const byRole = new Map<string, THREE.BufferGeometry[]>()
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const role = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name || '_defaultMat'
    let g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    if (g.index) g = g.toNonIndexed()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    byRole.set(role, [...(byRole.get(role) ?? []), g])
  })
  const parts = [...byRole].map(([role, gs]) => ({ role, geo: gs.length === 1 ? gs[0]! : mergeGeometries(gs)! }))
  const box = new THREE.Box3()
  for (const p of parts) {
    p.geo.computeBoundingBox()
    box.union(p.geo.boundingBox!)
  }
  for (const p of parts) {
    p.geo.translate(0, -box.min.y, 0)
    p.geo.computeBoundingSphere()
  }
  const out = { parts, height: Math.max(0.01, box.max.y - box.min.y) }
  PREPARED.set(scene, out)
  return out
}

function PartInstances({ part, colour, items, height }: { part: Part; colour: string; items: Placement[]; height: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    items.forEach((p, i) => {
      const s = p.h / height
      o.position.set(p.x, p.y, p.z)
      o.rotation.set(0, p.ry, 0)
      o.scale.set(s * p.sx, s, s * p.sx)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.setScalar(p.tint))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [items, height])
  return <instancedMesh key={items.length} ref={ref} args={[part.geo, materialFor(colour), items.length]} />
}

/** Mọi bản đặt của một model: một InstancedMesh cho mỗi vật liệu. Model không tải được thì vẽ `fallback`. */
function KitInstances({ id, items, theme, fallback }: { id: ModelId; items: Placement[]; theme: Theme; fallback: ReactNode }) {
  const gltf = useModel(MODELS[id])
  if (!gltf) return <>{fallback}</>
  return <KitParts id={id} scene={gltf.scene} items={items} theme={theme} />
}

function KitParts({ id, scene, items, theme }: { id: ModelId; scene: THREE.Object3D; items: Placement[]; theme: Theme }) {
  const prep = useMemo(() => prepare(scene), [scene])
  return (
    <>
      {prep.parts.map((part) => (
        <PartInstances key={part.role} part={part} colour={MODEL_TINT[id]?.[part.role] ?? PALETTE[theme][part.role] ?? '#8a8c86'} items={items} height={prep.height} />
      ))}
    </>
  )
}

/** Model hỏng hoặc không tải được (mất mạng, chưa lưu sẵn): hiện `fallback` thay vì làm sập cả Canvas. */
export class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.warn('can-thu: 3D model failed to build, using primitive fallback', e) // log cho dev, không hiện cho người chơi
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function groupByModel(items: Placement[]) {
  const m = new Map<ModelId, Placement[]>()
  for (const p of items) m.set(p.m, [...(m.get(p.m) ?? []), p])
  return [...m]
}

/**
 * Cảnh vật bằng model, mỗi model một chốt riêng: model nào hỏng thì riêng nhóm đó vẽ bằng khối (`fallback`).
 * Tải hỏng trả null (vẽ fallback); ModelBoundary chỉ còn để đỡ lỗi bất ngờ lúc dựng hình.
 */
export function ModelGroups({ items, theme, fallback }: { items: Placement[]; theme: Theme; fallback: (id: ModelId, items: Placement[]) => ReactNode }) {
  const groups = useMemo(() => groupByModel(items), [items])
  return (
    <>
      {groups.map(([id, list]) => (
        <ModelBoundary key={id} fallback={fallback(id, list)}>
          <Suspense fallback={null}>
            <KitInstances id={id} items={list} theme={theme} fallback={fallback(id, list)} />
          </Suspense>
        </ModelBoundary>
      ))}
    </>
  )
}

/** Một bộ model đi chung (chỗ ngồi): hỏng một là cả bộ về hình khối cũ, khỏi lẫn lộn hai kiểu. */
export function ModelSet({ items, theme, fallback }: { items: Placement[]; theme: Theme; fallback: ReactNode }) {
  if (!items.length) return null
  return (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={null}>
        <ModelSetInner items={items} theme={theme} fallback={fallback} />
      </Suspense>
    </ModelBoundary>
  )
}

function ModelSetInner({ items, theme, fallback }: { items: Placement[]; theme: Theme; fallback: ReactNode }) {
  const groups = useMemo(() => groupByModel(items), [items])
  // tải hết cả bộ cùng lúc (Promise.all qua cache), thiếu một là về hình khối
  const loaded = use(loadSet(groups.map(([id]) => id)))
  if (loaded.some((g) => !g)) return <>{fallback}</>
  return (
    <>
      {groups.map(([id, list], i) => (
        <KitParts key={id} id={id} scene={loaded[i]!.scene} items={list} theme={theme} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------- trâu, nai (Quaternius, có hoạt hình)

export type AnimalKind = 'buffalo' | 'deer'
export type AnimalAction = 'Walk' | 'Eating' | 'Idle'

/** Đầu model hướng +z. height: chiều cao tới đỉnh đầu (m); màu: tô lại theo tên vật liệu. */
const ANIMALS: Record<AnimalKind, { url: string; height: number; colours: Record<string, string> }> = {
  // từ model bò: tô xám đen như trâu nước, sừng màu sừng trâu
  buffalo: {
    url: ANIMAL_MODELS.buffalo,
    height: 1.55,
    colours: { Main: '#565c63', Main_Light: '#6a7078', Muzzle: '#33363a', Hooves: '#2a2622', Horns: '#6f6658', Eye_Black: '#111111', Eye_White: '#d8d8d8' },
  },
  // nai: giữ màu nâu gốc, chỉ dịu bớt cho hợp cảnh
  deer: {
    url: ANIMAL_MODELS.deer,
    height: 1.5,
    colours: { Main: '#8a5a32', Main_Light: '#b9a17c', Main_Dark: '#5a3a22', Hooves: '#3a2e28', Eye_Lighter: '#9a6a3a', Eye_Black: '#111111', Eye_White: '#d8d8d8' },
  },
}
for (const a of Object.values(ANIMALS)) void loadModel(a.url)

/**
 * Trâu/nai có xương: nhân bản bằng SkeletonUtils, chơi Walk khi đi, Eating/Idle khi dừng (đọc từ `action`).
 * `usingModelRef` cho Visitor biết đang vẽ model (đặt chân xuống nước, quay theo hướng đi) hay khối hộp `fallback`.
 */
export function AnimalModel({ kind, action, usingModelRef, fallback }: { kind: AnimalKind; action: RefObject<AnimalAction>; usingModelRef: RefObject<boolean>; fallback: ReactNode }) {
  const gltf = useModel(ANIMALS[kind].url)
  useFrame(() => {
    usingModelRef.current = !!gltf
  })
  if (!gltf) return <>{fallback}</>
  return <AnimalRig kind={kind} gltf={gltf} action={action} />
}

function AnimalRig({ kind, gltf, action }: { kind: AnimalKind; gltf: GLTF; action: RefObject<AnimalAction> }) {
  const spec = ANIMALS[kind]
  const root = useMemo(() => {
    const c = cloneSkinned(gltf.scene)
    const mats = new Map<string, THREE.MeshStandardMaterial>()
    c.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled = false // khối bao theo tư thế gốc, đi lại thì lệch
      const src = mesh.material as THREE.Material
      let m = mats.get(src.name)
      if (!m) mats.set(src.name, (m = new THREE.MeshStandardMaterial({ name: src.name, color: spec.colours[src.name] ?? (src as THREE.MeshStandardMaterial).color ?? '#777777', flatShading: true })))
      mesh.material = m
    })
    c.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(c)
    const s = spec.height / Math.max(0.01, box.max.y - box.min.y)
    const g = new THREE.Group()
    c.scale.multiplyScalar(s)
    c.position.y = -box.min.y * s
    g.add(c)
    return g
  }, [gltf.scene, spec])
  const { actions } = useAnimations(gltf.animations, root)
  const current = useRef<AnimalAction | null>(null)
  useFrame(() => {
    const want = action.current
    if (want === current.current) return
    const prev = current.current ? actions[current.current] : null
    const next = actions[want]
    if (!next) return
    next.reset().fadeIn(prev ? 0.35 : 0).play()
    prev?.fadeOut(0.35)
    current.current = want
  })
  return <primitive object={root} />
}

export const isAnimal = (v: string): v is AnimalKind => v === 'buffalo' || v === 'deer'
