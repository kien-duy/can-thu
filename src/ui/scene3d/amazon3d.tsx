/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Cảnh riêng của Sông Amazon (3D): gỗ trôi và cá sấu bơi ngoài xa, thú ra uống nước ở bờ bên kia, dây leo và bạnh rễ
 * của rừng mưa, bến gỗ chỗ ngồi mặc định, và mưa lũ (mưa nặng hạt). Vị trí đều tính ở hàm thuần (game/riverLife.ts,
 * layout.ts jungleExtras); ở đây chỉ dựng khối, gộp InstancedMesh để máy yếu (WebKit CI vẽ bằng CPU) vẫn nhẹ.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../game/cameraView'
import { driftLogs, farPose, type FarAnimal, farVisitAt, logCount, swimmingCaimans } from '../../game/riverLife'
import { type Quality, useGame } from '../../game/store'
import { localHour } from '../../sim/world'
import type { WeatherLook } from '../../game/crossSection'
import { JETTY, jungleExtras } from './layout'
import { groundAt, lakeAnchors, NEAR_BANK_Y, NEAR_EDGE_Z, type SeatKind, seatPose, visitorAnchor } from './terrain'
import { WATER_LEVEL } from './water'

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

// ---------------------------------------------------------------- gỗ trôi, cá sấu bơi (hệ nhìn)

/** Số cá sấu bơi ngoài xa: máy yếu một con. */
const caimanCount = (q: Quality) => (q === 'low' ? 1 : 3)

/**
 * Bảng "chỗ này có phải nước không" dọc một làn (z cố định, x từ -44 tới 44, mỗi mét một ô): gỗ, cá sấu tới chỗ sông
 * uốn vào bờ thì ẩn đi thay vì trôi trên đất. Cách mép đất 0,6 m mới tính là nước.
 */
function laneMask(seat: SeatKind, z: number): boolean[] {
  return Array.from({ length: 89 }, (_, i) => {
    const x = i - 44
    return groundAt('amazon', x, z, seat).kind === 'water' && groundAt('amazon', x, z - 0.6, seat).kind === 'water' && groundAt('amazon', x, z + 0.6, seat).kind === 'water'
  })
}
const wet = (mask: boolean[], x: number) => mask[Math.round(x) + 44] ?? false

export function RiverLife3D({ seat, weather, quality, covered }: { seat: SeatKind; weather: WeatherLook; quality: Quality; covered: boolean }) {
  const flood = weather === 'flood'
  const low = quality === 'low'
  const nLogs = logCount(flood, low)
  const nCaimans = caimanCount(quality)
  // làn xa nhất: cách bờ bên kia chừng 3 m; sông chảy về +x hệ hồ, đổi sang hệ nhìn của chỗ ngồi
  const { zFar, dir } = useMemo(() => {
    const a = lakeAnchors('amazon', seat)
    return { zFar: NEAR_EDGE_Z - a.across + 3, dir: (Math.cos(seatPose('amazon', seat).ry) >= 0 ? 1 : -1) as 1 | -1 }
  }, [seat])
  const calm = useMemo(() => prefersReducedMotion(), [])
  const logMasks = useMemo(() => driftLogs(0, nLogs, flood, dir, zFar).map((l) => laneMask(seat, l.z)), [nLogs, flood, dir, zFar, seat])
  const caimanMasks = useMemo(() => swimmingCaimans(0, nCaimans, zFar).map((c) => laneMask(seat, c.z)), [nCaimans, zFar, seat])
  const logs = useRef<THREE.InstancedMesh>(null)
  const ends = useRef<THREE.InstancedMesh>(null)
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const eyes = useRef<THREE.InstancedMesh>(null)
  useFrame(({ clock }) => {
    if (covered) return
    const el = clock.elapsedTime
    const y0 = WATER_LEVEL.y
    const L = logs.current
    const C = ends.current
    if (L && C) {
      driftLogs(el, nLogs, flood, dir, zFar, calm).forEach((l, i) => {
        if (!wet(logMasks[i]!, l.x)) {
          L.setMatrixAt(i, HIDDEN)
          C.setMatrixAt(i, HIDDEN)
          return
        }
        // thân gỗ nằm ngang (trụ dựng đứng xoay nằm xuống), nổi lấp ló nửa thân
        Q.setFromEuler(E.set(Math.PI / 2, l.ry, 0, 'YXZ'))
        M.compose(P.set(l.x, y0 + 0.02 + l.bob, l.z), Q, S.set(1, l.len, 1))
        L.setMatrixAt(i, M)
        // một cành gãy chĩa lên ở đầu gỗ
        const hx = l.x + Math.sin(l.ry) * l.len * 0.35
        const hz = l.z + Math.cos(l.ry) * l.len * 0.35
        Q.setFromEuler(E.set(0.5, l.ry, 0, 'YXZ'))
        M.compose(P.set(hx, y0 + 0.2 + l.bob, hz), Q, S.set(0.5, 0.45, 0.5))
        C.setMatrixAt(i, M)
      })
      L.instanceMatrix.needsUpdate = true
      C.instanceMatrix.needsUpdate = true
    }
    const B = bodies.current
    const H = heads.current
    const Y = eyes.current
    if (B && H && Y) {
      swimmingCaimans(el, nCaimans, zFar, calm).forEach((c, i) => {
        if (!wet(caimanMasks[i]!, c.x) || c.dive > 0.98) {
          B.setMatrixAt(i, HIDDEN)
          H.setMatrixAt(i, HIDDEN)
          Y.setMatrixAt(i, HIDDEN)
          return
        }
        // nổi: chỉ lưng gồ ghề, đầu, mắt nhô khỏi mặt nước; lặn: chìm dần
        const y = y0 - 0.04 - c.dive * 0.35
        const sx = Math.sin(c.ry)
        const sz = Math.cos(c.ry)
        Q.setFromEuler(E.set(0, c.ry, 0))
        M.compose(P.set(c.x, y, c.z), Q, S.set(1, 1, 1))
        B.setMatrixAt(i, M)
        M.compose(P.set(c.x + sx * 1.55, y + 0.01, c.z + sz * 1.55), Q, S.set(1, 1, 1))
        H.setMatrixAt(i, M)
        M.compose(P.set(c.x + sx * 1.3, y + 0.09, c.z + sz * 1.3), Q, S.set(1, 1, 1))
        Y.setMatrixAt(i, M)
      })
      B.instanceMatrix.needsUpdate = true
      H.instanceMatrix.needsUpdate = true
      Y.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group>
      <instancedMesh ref={logs} args={[undefined, undefined, nLogs]} key={`l${nLogs}`} frustumCulled={false}>
        <cylinderGeometry args={[0.16, 0.2, 1, 7]} />
        <meshStandardMaterial color="#5a4630" flatShading />
      </instancedMesh>
      <instancedMesh ref={ends} args={[undefined, undefined, nLogs]} key={`e${nLogs}`} frustumCulled={false}>
        <cylinderGeometry args={[0.03, 0.06, 1, 4]} />
        <meshStandardMaterial color="#4a3a28" flatShading />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, nCaimans]} key={`b${nCaimans}`} frustumCulled={false}>
        <boxGeometry args={[0.62, 0.2, 2.5]} />
        <meshStandardMaterial color="#3e4a2c" flatShading />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, nCaimans]} key={`h${nCaimans}`} frustumCulled={false}>
        <boxGeometry args={[0.38, 0.15, 0.75]} />
        <meshStandardMaterial color="#4a5634" flatShading />
      </instancedMesh>
      <instancedMesh ref={eyes} args={[undefined, undefined, nCaimans]} key={`y${nCaimans}`} frustumCulled={false}>
        <boxGeometry args={[0.36, 0.1, 0.1]} />
        <meshStandardMaterial color="#c8b43a" emissive="#5a4a10" emissiveIntensity={0.4} flatShading />
      </instancedMesh>
      <FarBankAnimal3D seat={seat} covered={covered} />
    </group>
  )
}

// ---------------------------------------------------------------- thú ra bờ bên kia

type AnimalSpec = { fur: string; dark: string; body: [number, number, number]; legH: number; head: [number, number, number]; neck: number; tail: number }
/** Kích thước thật xấp xỉ (m): hươu (hươu đuôi trắng vùng Amazon), báo đốm, khỉ, chuột lang nước, heo vòi. */
const ANIMALS: Record<FarAnimal, AnimalSpec> = {
  deer: { fur: '#9a6a3c', dark: '#5a3a22', body: [0.32, 0.38, 0.95], legH: 0.62, head: [0.18, 0.2, 0.32], neck: 0.4, tail: 0.12 },
  jaguar: { fur: '#c8963c', dark: '#3a2a1a', body: [0.36, 0.36, 1.15], legH: 0.38, head: [0.26, 0.24, 0.3], neck: 0.08, tail: 0.75 },
  monkey: { fur: '#6a4a30', dark: '#3a2a1c', body: [0.24, 0.36, 0.24], legH: 0.16, head: [0.2, 0.2, 0.2], neck: 0.02, tail: 0.6 },
  capybara: { fur: '#8a6440', dark: '#5a4028', body: [0.42, 0.4, 0.85], legH: 0.18, head: [0.24, 0.26, 0.36], neck: 0.02, tail: 0 },
  tapir: { fur: '#3a3634', dark: '#d8d2c8', body: [0.5, 0.55, 1.15], legH: 0.42, head: [0.26, 0.3, 0.42], neck: 0.06, tail: 0.05 },
}
/** Phóng to cho thấy được từ bờ bên này (cách 30–40 m), như MONKEY_SCALE của thú ghé qua. */
const FAR_SCALE = 2.1

function AnimalBody({ kind, legs, head }: { kind: FarAnimal; legs: React.RefObject<(THREE.Group | null)[]>; head: React.RefObject<THREE.Group | null> }) {
  const a = ANIMALS[kind]
  const [bw, bh, bd] = a.body
  const sit = kind === 'monkey'
  const by = a.legH + bh / 2
  const fur = <meshStandardMaterial color={a.fur} flatShading />
  const dark = <meshStandardMaterial color={a.dark} flatShading />
  return (
    <>
      <mesh position={[0, by, 0]} rotation={[sit ? -0.25 : 0, 0, 0]}>
        <boxGeometry args={[bw, bh, bd]} />
        {fur}
      </mesh>
      {/* chân: khỉ ngồi xổm thì chỉ hai chân trước chống */}
      {(sit ? [[-1, 1]] : [[-1, 1], [1, 1], [-1, -1], [1, -1]]).flatMap(([sx, sz], i) =>
        (sit ? [[-1, 1], [1, 1]] : [[sx, sz]]).map(([lx, lz], j) => (
          <group key={`${i}${j}`} ref={(g) => void (legs.current[sit ? j : i] = g)} position={[(lx! * bw) / 2.6, a.legH, (lz! * bd) / 2.6]}>
            <mesh position={[0, -a.legH / 2, 0]}>
              <boxGeometry args={[bw * 0.22, a.legH, bw * 0.22]} />
              {kind === 'tapir' ? <meshStandardMaterial color={a.fur} flatShading /> : dark}
            </mesh>
          </group>
        )),
      )}
      <group ref={head} position={[0, by + bh * 0.3 + a.neck * 0.7, (sit ? 0 : bd / 2) + a.head[2] * 0.2]}>
        {a.neck > 0.1 && (
          <mesh position={[0, -a.neck * 0.35, 0]} rotation={[0.5, 0, 0]}>
            <boxGeometry args={[bw * 0.4, a.neck, bw * 0.4]} />
            {fur}
          </mesh>
        )}
        <mesh position={[0, 0, a.head[2] * 0.4]}>
          <boxGeometry args={a.head} />
          {fur}
        </mesh>
        {kind === 'tapir' && (
          <mesh position={[0, -0.06, a.head[2] * 0.95]} rotation={[0.6, 0, 0]}>
            <boxGeometry args={[0.1, 0.1, 0.22]} />
            {fur}
          </mesh>
        )}
        {kind === 'deer' && (
          <>
            <mesh position={[-0.08, 0.18, 0.02]} rotation={[0, 0, 0.4]}>
              <boxGeometry args={[0.03, 0.28, 0.03]} />
              <meshStandardMaterial color="#d8c8a0" flatShading />
            </mesh>
            <mesh position={[0.08, 0.18, 0.02]} rotation={[0, 0, -0.4]}>
              <boxGeometry args={[0.03, 0.28, 0.03]} />
              <meshStandardMaterial color="#d8c8a0" flatShading />
            </mesh>
          </>
        )}
        {/* tai */}
        <mesh position={[0, a.head[1] * 0.55, a.head[2] * 0.15]}>
          <boxGeometry args={[a.head[0] * 1.2, 0.06, 0.04]} />
          {dark}
        </mesh>
      </group>
      {/* báo đốm: đốm sẫm trên lưng; heo vòi: vạt lưng bạc (con non thì sọc, ở đây là con lớn) */}
      {kind === 'jaguar' &&
        [-0.35, -0.1, 0.15, 0.38].map((z, i) => (
          <mesh key={z} position={[(i % 2 ? 1 : -1) * 0.06, by + bh / 2 + 0.005, z]}>
            <boxGeometry args={[0.1, 0.02, 0.1]} />
            {dark}
          </mesh>
        ))}
      {kind === 'tapir' && (
        <mesh position={[0, by + 0.02, -0.12]}>
          <boxGeometry args={[bw + 0.02, bh * 0.75, bd * 0.4]} />
          {dark}
        </mesh>
      )}
      {a.tail > 0 && (
        <mesh position={[0, by + (sit ? -bh * 0.4 : bh * 0.1), -bd / 2 - a.tail / 2 + 0.02]} rotation={[kind === 'jaguar' ? 0.5 : sit ? -0.4 : -0.8, 0, 0]}>
          <boxGeometry args={[0.06, 0.06, a.tail]} />
          {kind === 'deer' ? <meshStandardMaterial color="#efe8d8" flatShading /> : fur}
        </mesh>
      )}
    </>
  )
}

/**
 * Một con thú ra bờ bên kia (riverLife.farVisitAt): đi từ bìa rừng ra mép nước, cúi uống (khỉ ngồi ngó quanh), rồi
 * quay vào rừng. Giờ theo đồng hồ của trò chơi; ai mở cùng lúc cũng thấy như nhau.
 */
function FarBankAnimal3D({ seat, covered }: { seat: SeatKind; covered: boolean }) {
  const kind = useGame((s) => farVisitAt(s.now, localHour)?.kind ?? null)
  if (!kind) return null
  return <FarAnimalOne key={kind} kind={kind} seat={seat} covered={covered} />
}

function FarAnimalOne({ kind, seat, covered }: { kind: FarAnimal; seat: SeatKind; covered: boolean }) {
  const g = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const head = useRef<THREE.Group>(null)
  const mats = useRef<THREE.Material[] | null>(null)
  const anchor = useMemo(() => visitorAnchor('amazon', seat), [seat])
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    const grp = g.current
    if (!grp || covered) return
    const v = farVisitAt(useGame.getState().now, localHour)
    grp.visible = !!v && v.kind === kind
    if (!v || v.kind !== kind) return
    const pose = farPose(v, v.p, calm)
    const z = anchor.farEdge(pose.x) - pose.back - 0.3
    grp.position.set(pose.x, anchor.surface(pose.x, z), z)
    grp.rotation.set(0, pose.ry, 0)
    const el = clock.elapsedTime
    const walking = pose.action === 'walk'
    legs.current.forEach((l, i) => {
      if (l) l.rotation.x = walking && !calm ? Math.sin(el * 7 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.5 : 0
    })
    if (head.current) head.current.rotation.x = pose.action === 'drink' ? 0.9 + (calm ? 0 : Math.sin(el * 2.2) * 0.08) : pose.action === 'look' && !calm ? Math.sin(el * 0.7) * 0.15 : 0
    if (head.current && pose.action === 'look' && !calm) head.current.rotation.y = Math.sin(el * 0.5) * 0.6
    if (!mats.current) {
      const list: THREE.Material[] = []
      grp.traverse((o) => {
        if (o instanceof THREE.Mesh) list.push(o.material as THREE.Material)
      })
      mats.current = list
    }
    for (const m of mats.current) {
      const t = pose.alpha < 0.999
      if (m.transparent !== t) {
        m.transparent = t
        m.needsUpdate = true
      }
      m.opacity = pose.alpha
    }
  })
  return (
    <group ref={g} visible={false} scale={FAR_SCALE}>
      <AnimalBody kind={kind} legs={legs} head={head} />
    </group>
  )
}

// ---------------------------------------------------------------- dây leo, bạnh rễ, bến gỗ (hệ hồ)

/** Dây leo rủ từ tán, bạnh rễ chân cây cao (layout.ts jungleExtras): mỗi loại một InstancedMesh. */
export function JungleExtras({ quality }: { quality: Quality }) {
  const { vines, roots } = useMemo(() => jungleExtras('amazon', quality), [quality])
  const vineRef = useRef<THREE.InstancedMesh>(null)
  const rootRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const V = vineRef.current
    if (V) {
      vines.forEach((v, i) => {
        Q.setFromEuler(E.set(0, v.ry, 0))
        V.setMatrixAt(i, M.compose(P.set(v.x, v.top - v.len / 2, v.z), Q, S.set(1, v.len, 1)))
      })
      V.instanceMatrix.needsUpdate = true
      V.computeBoundingSphere()
    }
    const R = rootRef.current
    if (R) {
      roots.forEach((r, i) => {
        Q.setFromEuler(E.set(0, r.ry, 0))
        R.setMatrixAt(i, M.compose(P.set(r.x, r.y + r.h / 2 - 0.08, r.z), Q, S.set(1, r.h, r.len)))
      })
      R.instanceMatrix.needsUpdate = true
      R.computeBoundingSphere()
    }
  }, [vines, roots])
  return (
    <>
      {vines.length > 0 && (
        <instancedMesh ref={vineRef} args={[undefined, undefined, vines.length]} key={`v${vines.length}`}>
          <boxGeometry args={[0.05, 1, 0.05]} />
          <meshStandardMaterial color="#3f6b2e" flatShading />
        </instancedMesh>
      )}
      {roots.length > 0 && (
        <instancedMesh ref={rootRef} args={[undefined, undefined, roots.length]} key={`r${roots.length}`}>
          <boxGeometry args={[0.08, 1, 1]} />
          <meshStandardMaterial color="#5a4a36" flatShading />
        </instancedMesh>
      )}
    </>
  )
}

/** Bến gỗ ở chỗ ngồi mặc định (layout.ts JETTY). */
export function Jetty() {
  const p = seatPose('amazon', 'open')
  const n = Math.round((JETTY.zBack - JETTY.zFront) / JETTY.plank)
  const w = JETTY.x1 - JETTY.x0
  const cx = (JETTY.x0 + JETTY.x1) / 2
  return (
    <group position={[p.x, 0, p.z]} rotation={[0, p.ry, 0]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[cx, NEAR_BANK_Y + 0.015, JETTY.zFront + (i + 0.5) * JETTY.plank]} receiveShadow>
          <boxGeometry args={[w, 0.05, JETTY.plank * 0.92]} />
          <meshStandardMaterial color={i % 3 === 1 ? '#7a5e3c' : '#86684a'} flatShading />
        </mesh>
      ))}
      {[JETTY.x0 + 0.1, JETTY.x1 - 0.1].flatMap((x) =>
        [JETTY.zFront + 0.1, NEAR_EDGE_Z - 0.1].map((z) => (
          <mesh key={`${x}${z}`} position={[x, NEAR_BANK_Y - 0.35, z]}>
            <cylinderGeometry args={[0.07, 0.08, 0.9, 6]} />
            <meshStandardMaterial color="#5a4630" flatShading />
          </mesh>
        )),
      )}
    </group>
  )
}

// ---------------------------------------------------------------- mưa lũ

const RAIN_VERT = /* glsl */ `
  attribute float aEnd;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uH;
  uniform float uLen;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * uSpeed, uH);
    p.y -= aEnd * uLen;
    p.x += aEnd * uLen * 0.18;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`
const RAIN_FRAG = /* glsl */ `
  uniform float uAlpha;
  void main() { gl_FragColor = vec4(0.82, 0.86, 0.9, uAlpha); }
`

/** Mưa nặng hạt quanh chỗ ngồi (hệ nhìn): các vệt mưa rơi xiên, một lần vẽ. Giảm chuyển động: rơi chậm, vệt ngắn. */
export function Rain3D({ quality }: { quality: Quality }) {
  const n = quality === 'low' ? 350 : quality === 'medium' ? 800 : 1400
  const calm = useMemo(() => prefersReducedMotion(), [])
  const geo = useMemo(() => {
    const pos = new Float32Array(n * 6)
    const end = new Float32Array(n * 2)
    let s = 7
    const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    for (let i = 0; i < n; i++) {
      const x = -18 + r() * 36
      const y = r() * 12
      const z = 6 - r() * 34
      pos.set([x, y, z, x, y, z], i * 6)
      end[i * 2 + 1] = 1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, -11), 30)
    return g
  }, [n])
  useEffect(() => () => geo.dispose(), [geo])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uSpeed: { value: calm ? 2.5 : 11 }, uH: { value: 12 }, uLen: { value: calm ? 0.25 : 0.55 }, uAlpha: { value: 0.32 } }), [calm])
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })
  return (
    <lineSegments geometry={geo} frustumCulled={false}>
      <shaderMaterial vertexShader={RAIN_VERT} fragmentShader={RAIN_FRAG} uniforms={uniforms} transparent depthWrite={false} />
    </lineSegments>
  )
}
