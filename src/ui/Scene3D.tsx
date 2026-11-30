/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Cảnh 3D low-poly (M3): mỗi địa điểm một cảnh riêng, nước bằng shader, trời theo giờ thật,
 * sinh vật ghé qua, camera tự lại gần phao khi cá rỉa. Cây cỏ, đá, sen súng dùng model CC0 của Kenney; trâu, nai,
 * hàng xóm và thân người chơi (góc rộng) dùng model có hoạt hình của Quaternius (scene3d/kit.tsx, scene3d/people3d.tsx,
 * nguồn ghi trong ASSETS.md); cần, dây, phao, ô dù, cầu tre, thú nhỏ vẫn dựng bằng khối. Model tải hỏng thì nhóm đó
 * quay về hình khối cũ bên dưới.
 */
import { Stars } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { lazy, type ReactNode, type RefObject, Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { type Creature, CREATURES, locationOf, type Npc, type Seat } from '../content'
import { anglerPreset, approach, clampOrbit, dragOrbit, fovFor, type Orbit, orbitAllowed, orbitFrom, orbitLook, orbitPosition, settled, type Vec3, zoomOrbit } from '../game/camera'
import { prefersReducedMotion, useCamView } from '../game/cameraView'
import { cosmeticOf, DEFAULT_LOOK, lookOf } from '../game/cosmetics'
import { npcCatchesBetween, npcPlaces } from '../game/neighbours'
import { snackNow } from '../game/player'
import { floatPose } from '../game/pose'
import { type Quality, SNACK_MS, useGame, worldClock } from '../game/store'
import { waitStatus } from '../sim/game'
import { createRng } from '../sim/rng'
import { seatOf } from '../sim/seat'
import { localHour } from '../sim/world'
import { riverReaches, skyPalette, type SkyPalette } from './scene3d/backdrop'
import { SkyAndBackdrop } from './scene3d/backdrop3d'
import { reachGeometry } from './scene3d/backdropMesh'
import { LandedFish3D, LIFT } from './scene3d/fish3d'
import { liftedFish } from './scene3d/fish'
import { AnimalModel, type AnimalAction, isAnimal, ModelBoundary, ModelGroups, ModelSet, PropGroups } from './scene3d/kit'
import { BRIDGE, baseLayout, CULVERT, densityOf, ICE_BOX, type Placement, playerSeatProps, ROD, sceneryModels, seatModels, STAKE_H, STAKE_Y, STAKES, type Theme } from './scene3d/layout'
import type { ModelId, PropId } from './scene3d/models'
import { npcTarget } from './scene3d/people'
import { NpcCharacter, PlayerAngler, VICTORY_MS } from './scene3d/people3d'
import { type PropPlacement, SNACK_MODEL, stallLayout, stallSideOf } from './scene3d/stall'
import { Stall3D } from './scene3d/stall3d'
import { FAR_BANK_Y, type Land, LAND_BOTTOM, landOf, NEAR_BANK_Y, type SeatKind, type Surface, WATER_Y } from './scene3d/terrain'
import { visitorPose } from './scene3d/visitors'

/**
 * ?debug=scene: vẽ viền đất, vòng chân mỗi vật (xanh: đúng chỗ, đỏ: sai theo scene3d/audit.ts) và hành lang dây,
 * phao. Chỉ để dev soát cảnh; không bật thì không tải file, không thêm hình nào, không tốn gì.
 */
const DEBUG_SCENE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === 'scene'
const SceneDebug = lazy(() => import('./scene3d/debug'))

const SEG = 0.06 // m mỗi nấc, phóng to so với thật để nhìn rõ từ bờ

const THEME = {
  fee_pond: { deep: '#1f5a6b', shallow: '#3f8a8f', ground: '#6f8f4e', fog: '#dfe9ee' },
  river: { deep: '#2f5a5a', shallow: '#5f8a7a', ground: '#6b8f45', fog: '#e6ead8' },
  mountain: { deep: '#123c52', shallow: '#2f6f86', ground: '#3f6b3a', fog: '#cfdbe0' },
} as const

const isNight = (h: number) => h < 5 || h >= 19

function sunPosition(hour: number): [number, number, number] {
  const a = ((hour - 6) / 12) * Math.PI // 6h mọc, 18h lặn
  return [Math.cos(a) * 100, Math.sin(a) * 60, -80]
}

// ---------------------------------------------------------------- nước

const waterVert = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vec3 p = position;
    float a = p.x * 0.35 + uTime * 0.9 + p.y * 0.2;
    float b = p.y * 0.6 - uTime * (1.3 + uFlow);
    p.z += sin(a) * 0.05 + sin(b) * 0.03;
    vNormal = normalize(normalMatrix * vec3(-cos(a) * 0.0175, -cos(b) * 0.018, 1.0));
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
const waterFrag = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSunDir;
  uniform float uNight;
  varying vec3 vWorld;
  varying vec3 vNormal;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vNormal);
    float fres = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
    float depthMix = smoothstep(-2.0, -40.0, vWorld.z);
    vec3 col = mix(mix(uShallow, uDeep, depthMix), uSky, fres * 0.65);
    vec3 h = normalize(uSunDir + viewDir);
    col += vec3(1.0, 0.95, 0.8) * pow(max(dot(n, h), 0.0), 120.0) * 0.8 * (1.0 - uNight);
    col *= mix(1.0, 0.55, uNight);
    gl_FragColor = vec4(col, 1.0);
  }
`

function Water({ theme, hour, quality, palette }: { theme: Theme; hour: number; quality: Quality; palette: SkyPalette }) {
  const t = THEME[theme]
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFlow: { value: theme === 'river' ? 1 : 0 },
      uDeep: { value: new THREE.Color(t.deep) },
      uShallow: { value: new THREE.Color(t.shallow) },
      // mặt nước phản chiếu chân trời (cùng màu sương, scene3d/backdrop.ts)
      uSky: { value: new THREE.Color(isNight(hour) ? '#1b2c35' : palette.horizon) },
      uSunDir: { value: new THREE.Vector3(...sunPosition(hour)).normalize() },
      uNight: { value: isNight(hour) ? 1 : 0 },
    }),
    [t, theme, hour, palette],
  )
  // bến sông: sông chảy tiếp ra ngoài khu chơi, uốn đi hai phía (cùng shader, ít đỉnh)
  const reach = useMemo(() => reachGeometry(riverReaches(theme)), [theme])
  useEffect(() => () => reach?.dispose(), [reach])
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })
  const segs = quality === 'low' ? 24 : quality === 'medium' ? 64 : 128
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -25]}>
        <planeGeometry args={[160, 70, segs, segs / 2]} />
        <shaderMaterial vertexShader={waterVert} fragmentShader={waterFrag} uniforms={uniforms} />
      </mesh>
      {reach && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} geometry={reach}>
          <shaderMaterial vertexShader={waterVert} fragmentShader={waterFrag} uniforms={uniforms} />
        </mesh>
      )}
    </>
  )
}

// ---------------------------------------------------------------- cảnh vật theo địa điểm

/** Cây dựng bằng khối: chỉ còn dùng khi model không tải được. */
function Tree({ x, y = 0.4, z, h, kind, colour }: { x: number; y?: number; z: number; h: number; kind: 'cone' | 'round' | 'bamboo'; colour: string }) {
  if (kind === 'bamboo') {
    return (
      <group position={[x, y, z]}>
        {[-0.3, 0, 0.35, 0.15].map((dx, i) => (
          <mesh key={i} position={[dx, h / 2, (i % 2) * 0.3]} rotation={[0, 0, dx * 0.15]}>
            <cylinderGeometry args={[0.06, 0.08, h, 5]} />
            <meshStandardMaterial color={i % 2 ? '#7fa04a' : '#6b8f3a'} flatShading />
          </mesh>
        ))}
        <mesh position={[0, h, 0]}>
          <dodecahedronGeometry args={[h * 0.25, 0]} />
          <meshStandardMaterial color="#5f8a3a" flatShading />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, h * 0.2, 0]}>
        <cylinderGeometry args={[0.12, 0.18, h * 0.4, 5]} />
        <meshStandardMaterial color="#5b4630" flatShading />
      </mesh>
      <mesh position={[0, h * 0.6, 0]}>
        {kind === 'cone' ? <coneGeometry args={[h * 0.28, h * 0.8, 7]} /> : <icosahedronGeometry args={[h * 0.32, 0]} />}
        <meshStandardMaterial color={colour} flatShading />
      </mesh>
    </group>
  )
}

/** Hình khối thay cho một nhóm model không tải được (giống cảnh cũ: cây khối, đĩa sen, cọng lau); đá, cỏ thì bỏ. */
function primitiveFor(id: ModelId, items: Placement[]): ReactNode {
  if (id.startsWith('tree_') || id.startsWith('crops_bamboo')) {
    const kind = id.startsWith('crops_bamboo') ? 'bamboo' : id.startsWith('tree_pine') ? 'cone' : 'round'
    return items.map((p, i) => <Tree key={i} x={p.x} y={p.y} z={p.z} h={p.h} kind={kind} colour={i % 3 ? '#3F6B3A' : '#507d3f'} />)
  }
  if (id === 'lily_large' || id === 'lily_small') {
    return items.map((p, i) => (
      <group key={i} position={[p.x, 0.03, p.z]}>
        <mesh rotation={[-Math.PI / 2, 0, p.ry]}>
          <circleGeometry args={[id === 'lily_large' ? 0.6 : 0.4, 7]} />
          <meshStandardMaterial color="#4f8a46" side={THREE.DoubleSide} flatShading />
        </mesh>
        {id === 'lily_large' && (
          <mesh position={[0.1, 0.18, 0]}>
            <coneGeometry args={[0.12, 0.25, 6]} />
            <meshStandardMaterial color="#e89ab0" flatShading />
          </mesh>
        )}
      </group>
    ))
  }
  if (id === 'plant_flatTall') {
    return items.map((p, i) => (
      <mesh key={i} position={[p.x, p.h / 2, p.z]} rotation={[0.1, 0, (i % 5) * 0.06 - 0.12]}>
        <cylinderGeometry args={[0.01, 0.02, p.h, 3]} />
        <meshStandardMaterial color="#8a9a4a" />
      </mesh>
    ))
  }
  return null
}

/** Màu khối đất theo kiểu mặt đất (scene3d/terrain.ts). */
function surfaceColour(theme: Theme, s: Surface) {
  if (s === 'paved') return '#9a968c' // bờ đắp lát đá của hồ dịch vụ
  if (s === 'rock') return '#5f6b58' // bờ đá lẫn cỏ của hồ núi
  return THEME[theme].ground
}

/** Một mảnh đất: hình chữ nhật thành khối hộp, đa giác thì đùn lên từ đáy tới mặt đất. */
function LandBlock({ land, colour }: { land: Land; colour: string }) {
  const geo = useMemo(() => {
    const h = land.top - LAND_BOTTOM
    if (land.kind === 'rect') return new THREE.BoxGeometry(land.x1 - land.x0, h, land.z1 - land.z0).translate((land.x0 + land.x1) / 2, h / 2, (land.z0 + land.z1) / 2)
    // hình vẽ trên mặt phẳng (x, -z), đùn theo trục z rồi xoay nằm xuống: (x, y, z) → (x, z, -y)
    const shape = new THREE.Shape(land.pts.map(([x, z]) => new THREE.Vector2(x, -z)))
    return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2)
  }, [land])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[0, LAND_BOTTOM, 0]} receiveShadow>
      <meshStandardMaterial color={colour} flatShading />
    </mesh>
  )
}

/** Đất của cảnh: dựng đúng từ mô tả trong scene3d/terrain.ts (bài kiểm tra cảnh đọc cùng mô tả đó). */
function Ground({ theme, seat }: { theme: Theme; seat: SeatKind }) {
  return (
    <>
      {landOf(theme, seat).map((l) => (
        <LandBlock key={l.id} land={l} colour={surfaceColour(theme, l.surface)} />
      ))}
    </>
  )
}

const SEAT_PROPS = playerSeatProps()
function seatPropFallback(id: PropId): ReactNode {
  if (id !== 'box') return null
  return (
    <mesh position={[ICE_BOX.x, NEAR_BANK_Y + ICE_BOX.h / 2, ICE_BOX.z]} castShadow>
      <boxGeometry args={[ICE_BOX.w, ICE_BOX.h, ICE_BOX.d]} />
      <meshStandardMaterial color="#e4e8e2" />
    </mesh>
  )
}

function Scenery({ theme, quality, night, seat }: { theme: Theme; quality: Quality; night: boolean; seat: SeatKind }) {
  // ô dù vẫn dựng bằng khối; cây cỏ đá là model (scene3d/layout.ts); núi xa, phông xa ở scene3d/backdrop.ts
  const items = useMemo(() => baseLayout(theme, densityOf(quality)), [theme, quality])
  const models = useMemo(() => sceneryModels(theme, quality, seat), [theme, quality, seat])
  return (
    <>
      <Ground theme={theme} seat={seat} />
      {/* thùng xốp đựng đá và xô mồi cạnh ghế (model Kenney); tải hỏng thì thùng về khối hộp cũ, xô thì bỏ */}
      <PropGroups items={SEAT_PROPS} theme={theme} fallback={seatPropFallback} />
      <ModelGroups items={models} theme={theme} fallback={primitiveFor} />
      {items.umbrellas.map((p, i) => (
        <group key={`u${i}`} position={[p.x, FAR_BANK_Y, p.z]}>
          <mesh position={[0, 1, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 2, 4]} />
            <meshStandardMaterial color="#444" />
          </mesh>
          <mesh position={[0, 2, 0]}>
            <coneGeometry args={[1.1, 0.5, 8]} />
            <meshStandardMaterial color={['#2f7a8a', '#C2410C', '#3F6B3A', '#d9a441'][i % 4]} flatShading />
          </mesh>
          <mesh position={[0.6, 1.6, 0]}>
            <sphereGeometry args={[0.12, 8, 6]} />
            <meshStandardMaterial color="#d23a2a" emissive="#ff6a3a" emissiveIntensity={night ? 1.5 : 0} />
          </mesh>
        </group>
      ))}
      {theme === 'river' && (
        <group position={[BRIDGE.x, BRIDGE.y, BRIDGE.z]}>
          {Array.from({ length: BRIDGE.planks }, (_, i) => (
            <mesh key={i} position={[0, 0, -i * BRIDGE.step]}>
              <boxGeometry args={[BRIDGE.w, 0.12, BRIDGE.d]} />
              <meshStandardMaterial color="#7a5b3a" flatShading />
            </mesh>
          ))}
        </group>
      )}
    </>
  )
}

// ---------------------------------------------------------------- phao, cần, dây, gợn nước

function Float() {
  const group = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const last = useRef({ off: 0, ringAt: -10 })
  // đồ trang trí "Màu phao": chỉ đổi màu nấc
  const skin = useGame((s) => lookOf(s.player).floatId)
  const colours = cosmeticOf(skin)?.colours ?? DEFAULT_LOOK.floatColours
  useFrame(({ clock }) => {
    const { game, now } = useGame.getState()
    const g = group.current
    if (!g) return
    const pose = floatPose(game, now)
    g.visible = pose.visible
    const d = game.cast?.distanceM ?? 7
    g.position.set(0.2, (2 - pose.sink) * SEG - 10 * SEG, -d)
    g.rotation.z = pose.tilt
    // phao động mạnh thì nổi một vòng gợn nước
    if (pose.visible && Math.abs(pose.sink - last.current.off) > 0.08 && clock.elapsedTime - last.current.ringAt > 0.6) last.current.ringAt = clock.elapsedTime
    last.current.off = pose.sink
    const r = ring.current
    if (r) {
      const age = clock.elapsedTime - last.current.ringAt
      r.visible = pose.visible && age < 1.2
      r.position.set(0.2, 0.02, -d)
      r.scale.setScalar(0.2 + age * 1.6)
      ;(r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - age * 0.5)
    }
  })
  return (
    <>
      <group ref={group}>
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[0, (9.5 - i) * SEG, 0]}>
            <cylinderGeometry args={[0.018, 0.018, SEG * 0.92, 8]} />
            <meshStandardMaterial color={colours[i % colours.length]} emissive={i < 2 ? colours[i] : '#000000'} emissiveIntensity={0.25} />
          </mesh>
        ))}
      </group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.18, 0.22, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.5} />
      </mesh>
    </>
  )
}

/** Cần tay 3 khúc, gốc ở tay người ngồi câu (xoay quanh gốc, không quanh giữa cần). */
const ROD_BUTT = new THREE.Vector3(...ROD.butt)
const ROD_PITCH = ROD.pitch // nghiêng về phía hồ
const ROD_PIECE = 1.2 // m mỗi khúc, 3 khúc = cần 3m6
const ROD_RADII = [0.022, 0.016, 0.011, 0.006] // gốc → ngọn
/** dòng cần sang một bên: góc xoay quanh gốc (rad) */
const ROD_STEER_TILT = 0.32
/**
 * Khúc ngọn gãy rũ xuống theo dây, chúi về phía hồ (góc tuyệt đối so với phương thẳng đứng) và lệch sang phải:
 * từ chỗ ngồi, rũ thẳng hay lệch trái thì khúc ngọn nằm chồng lên khúc gốc trên màn hình, không ai thấy gãy.
 */
const BROKEN_TIP_HANG = -2.2
const BROKEN_TIP_SWING = -0.6
const LINE_POINTS = 16

function RodPiece({ i }: { i: number }) {
  return (
    <mesh position={[0, ROD_PIECE / 2, 0]}>
      <cylinderGeometry args={[ROD_RADII[i + 1] ?? 0.006, ROD_RADII[i] ?? 0.02, ROD_PIECE, 6]} />
      <meshStandardMaterial color={i === 2 ? '#4a3826' : '#5b4630'} />
    </mesh>
  )
}

/** dằm tre sáng màu ở vết gãy (cả khúc gốc lẫn khúc ngọn) */
function Splinters() {
  return (
    <>
      {[-0.006, 0.005, 0].map((dx, i) => (
        <mesh key={i} position={[dx, 0.03 + i * 0.01, dx * 0.5]} rotation={[0, 0, dx * 20]}>
          <coneGeometry args={[0.008, 0.07 + i * 0.03, 4]} />
          <meshStandardMaterial color="#e8d3a2" flatShading />
        </mesh>
      ))}
    </>
  )
}

/** rootRef: gốc cần (để người câu ở góc rộng đặt tay lên cần); chỉ đọc, không đổi cách cần chạy. */
function RodAndLine({ rootRef }: { rootRef: RefObject<THREE.Group | null> }) {
  const line = useMemo(() => {
    const geo = new LineGeometry()
    geo.setPositions(new Array(LINE_POINTS * 3).fill(0))
    // dây mặc định vàng huỳnh quang (nổi trên cả trời sáng lẫn nước xanh); đồ trang trí "Màu dây" đổi màu, đổi trong useFrame
    const l = new Line2(geo, new LineMaterial({ color: lookOf(useGame.getState().player).line3d, linewidth: 2, transparent: true, opacity: 0.9 }))
    l.frustumCulled = false // điểm dây đổi mỗi khung hình, khối bao không cập nhật
    return l
  }, [])
  const root = rootRef
  const piece0 = useRef<THREE.Group>(null)
  const piece1 = useRef<THREE.Group>(null)
  const piece2 = useRef<THREE.Group>(null)
  const tipAnchor = useRef<THREE.Object3D>(null)
  const splinter = useRef<THREE.Group>(null)
  const tipSplinter = useRef<THREE.Group>(null)
  const wake = useRef<THREE.Group>(null)
  const wakeRing = useRef<THREE.Mesh>(null)
  // vị trí ngang của đầu dây và độ nghiêng cần, trượt dần về đích cho mượt
  const lineX = useRef(0)
  const rodTilt = useRef(0)
  const brokenFold = useRef(0)
  /** cần nhấc lên thêm lúc vớt cá (rad), trượt dần */
  const landedLift = useRef(0)
  /** chỗ cá lúc cuối trận: cần gãy thì dây chùng từ khúc ngọn rũ về đó */
  const lastFish = useRef(new THREE.Vector3(0.2, 0, -7))
  const tmp = useMemo(() => ({ start: new THREE.Vector3(), p: new THREE.Vector3() }), [])
  const lineColour = useRef('')
  useFrame(({ clock }, delta) => {
    const { game, now, player } = useGame.getState()
    const colour = lookOf(player).line3d
    if (colour !== lineColour.current) {
      lineColour.current = colour
      ;(line.material as LineMaterial).color.set(colour)
    }
    const fighting = (game.phase === 'fighting' || game.phase === 'landable') && !!game.fight
    const broken = game.phase === 'result' && game.result?.kind === 'rod_broke'
    // cá đã lên bờ: nhấc cá khỏi nước, treo dưới ngọn cần (scene3d/fish.ts); lúc này lời báo kết quả cũng đã nói cá gì
    const landed = game.phase === 'result' && game.result?.kind === 'landed' ? game.result.fish : null
    const tension = fighting ? Math.min(1.2, game.fight?.tension ?? 0) : 0
    const k = Math.min(1, delta * 6)

    // ---- cần: nhấc theo độ căng, cong dần về phía cá, xoay quanh gốc khi dòng
    let sideBend = 0
    let end: THREE.Vector3
    if (fighting && game.fight) {
      const f = game.fight
      // cá chạy về phía nào thì đầu dây kéo về phía đó; ghì thẳng thì chỉ đung đưa nhẹ
      const reach = Math.min(1, f.distanceM / 6)
      const goal = f.fishDir * 2.4 * reach + Math.sin(clock.elapsedTime * 1.3) * 0.25 * reach
      lineX.current += (goal - lineX.current) * Math.min(1, delta * 2.5)
      end = tmp.p.set(lineX.current, -0.05, -f.distanceM)
      lastFish.current.copy(end)
      sideBend = -(lineX.current / Math.max(2, f.distanceM)) * tension * 0.4
    } else if (broken || landed) {
      end = tmp.p.copy(lastFish.current)
    } else {
      const pose = floatPose(game, now)
      end = tmp.p.set(0.2, (2 - pose.sink) * SEG + 0.02, -(game.cast?.distanceM ?? 7))
      lineX.current = end.x
    }
    const r = root.current
    if (r) {
      landedLift.current += ((landed ? 0.06 : 0) - landedLift.current) * k
      const lift = tension * 0.35 + landedLift.current
      const charge = game.phase === 'charging' && game.chargeStartedAt ? Math.min(1, (now - game.chargeStartedAt) / 1200) * 0.6 : 0
      r.rotation.x = ROD_PITCH + lift + charge
      const side = fighting && game.fight ? game.fight.rodSide : 0
      rodTilt.current += (-side * ROD_STEER_TILT - rodTilt.current) * k
      r.rotation.z = rodTilt.current
      // cá kéo thì ngọn cong xuống và về phía cá; khúc gốc nằm trong tay nên không cong, khúc ngọn cong nhiều nhất
      const curve = broken ? 0 : tension * 0.14
      ;[piece1.current, broken ? null : piece2.current].forEach((pc, i) => {
        if (!pc) return
        pc.rotation.x = -curve * (0.6 + i * 0.6)
        pc.rotation.z = sideBend * (0.6 + i * 0.6)
      })
      // gãy cần: khúc ngọn gập ở chỗ nối, rũ xuống theo dây; vết gãy lộ lõi sáng màu
      const top = piece2.current
      if (top) {
        if (broken) {
          brokenFold.current = Math.min(1, brokenFold.current + delta * 3)
          const above = r.rotation.x + (piece1.current?.rotation.x ?? 0)
          const hang = BROKEN_TIP_HANG - above + Math.sin(clock.elapsedTime * 1.7) * 0.06
          // rơi nhanh dần như bị bẻ gập
          top.rotation.x = hang * brokenFold.current * brokenFold.current
          top.rotation.z = BROKEN_TIP_SWING * brokenFold.current
          // tuột khỏi chỗ gãy một chút: hai khúc không còn liền nhau
          top.position.set(0.035 * brokenFold.current, ROD_PIECE - 0.06 * brokenFold.current, 0)
        } else {
          brokenFold.current = 0
          top.position.set(0, ROD_PIECE, 0)
        }
      }
      if (splinter.current) splinter.current.visible = broken
      if (tipSplinter.current) tipSplinter.current.visible = broken
    }

    // ---- cá vớt lên: miệng cá theo đường nhấc từ chỗ cá cuối trận lên dưới ngọn cần; đầu dây ở miệng cá
    LIFT.active = !!landed
    if (landed && tipAnchor.current) {
      root.current?.updateMatrixWorld(true)
      tipAnchor.current.getWorldPosition(tmp.start)
      const f = lastFish.current
      const pose = liftedFish([f.x, Math.max(0, f.y), f.z], [tmp.start.x, tmp.start.y, tmp.start.z], Math.max(0, now - landed.caughtAt))
      LIFT.mouth.set(...pose.mouth)
      LIFT.swing = pose.swing
      LIFT.flop = pose.flop
      end = tmp.p.copy(LIFT.mouth)
    }

    // ---- dây: từ đúng ngọn cần tới phao hoặc chỗ cá, võng khi chùng; gãy cần thì chùng hẳn từ khúc ngọn rũ
    line.visible = game.phase !== 'ready' && game.phase !== 'charging' && (broken || !(game.phase === 'result' && game.result?.kind !== 'landed'))
    if (line.visible && tipAnchor.current) {
      root.current?.updateMatrixWorld(true)
      tipAnchor.current.getWorldPosition(tmp.start)
      const sag = broken ? 0.9 : landed ? 0.02 : fighting ? 0.4 * Math.max(0, 1 - tension) : 0.25
      const arr = (line.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.array as Float32Array
      for (let i = 0; i < LINE_POINTS; i++) {
        const u = i / (LINE_POINTS - 1)
        const x = tmp.start.x + (end.x - tmp.start.x) * u
        const y = tmp.start.y + (end.y - tmp.start.y) * u - sag * 4 * u * (1 - u)
        const z = tmp.start.z + (end.z - tmp.start.z) * u
        // LineGeometry lưu theo từng đoạn: [điểm đầu, điểm cuối] nối tiếp
        if (i < LINE_POINTS - 1) arr.set([x, y, z], i * 6)
        if (i > 0) arr.set([x, y, z], (i - 1) * 6 + 3)
      }
      ;(line.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data.needsUpdate = true
    }

    // ---- chỗ cá vùng vẫy: vệt bọt và vòng gợn chạy theo đầu dây
    const w = wake.current
    if (w) {
      w.visible = fighting
      if (fighting) {
        w.position.set(end.x, 0.09, end.z)
        const t = (clock.elapsedTime * 1.4) % 1
        if (wakeRing.current) {
          wakeRing.current.scale.setScalar(0.4 + t * 1.4)
          ;(wakeRing.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t)
        }
      }
    }
  })
  return (
    <>
      <primitive object={line} />
      <group ref={root} position={ROD_BUTT} rotation={[ROD_PITCH, 0, 0]}>
        <group ref={piece0}>
          <RodPiece i={0} />
          <group ref={piece1} position={[0, ROD_PIECE, 0]}>
            <RodPiece i={1} />
            <group ref={splinter} position={[0, ROD_PIECE, 0]} visible={false}>
              <Splinters />
            </group>
            <group ref={piece2} position={[0, ROD_PIECE, 0]}>
              <RodPiece i={2} />
              <group ref={tipSplinter} rotation={[Math.PI, 0, 0]} visible={false}>
                <Splinters />
              </group>
              <object3D ref={tipAnchor} position={[0, ROD_PIECE, 0]} />
            </group>
          </group>
        </group>
      </group>
      <group ref={wake} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.3, 16]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>
        <mesh ref={wakeRing} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.38, 0.46, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
        </mesh>
      </group>
    </>
  )
}

// ---------------------------------------------------------------- sinh vật ghé qua

type Look = { size: [number, number, number]; colour: string; wings?: [number, number]; wingColour?: string }
const LOOKS: Record<Exclude<Creature['visual'], 'firefly'>, Look> = {
  butterfly: { size: [0.02, 0.02, 0.08], colour: '#333333', wings: [0.12, 0.1], wingColour: '#F2C94C' },
  dragonfly: { size: [0.02, 0.02, 0.18], colour: '#c2410c', wings: [0.16, 0.04], wingColour: '#dfe9ee' },
  bird: { size: [0.15, 0.15, 0.5], colour: '#f4f4f4', wings: [0.6, 0.2], wingColour: '#ffffff' },
  kingfisher: { size: [0.08, 0.08, 0.2], colour: '#1f7fb5', wings: [0.18, 0.08], wingColour: '#2a9fd6' },
  duck: { size: [0.25, 0.2, 0.45], colour: '#6b5a3a' },
  buffalo: { size: [1.0, 0.9, 2.0], colour: '#3a3a3a' },
  deer: { size: [0.5, 0.7, 1.2], colour: '#8a5a32' },
  monkey: { size: [0.35, 0.45, 0.35], colour: '#7a5a3a' },
  frog: { size: [0.12, 0.08, 0.15], colour: '#4f8a3a' },
}

/** Mỗi kiểu sinh vật một quỹ đạo theo tiến độ lượt ghé (0..1). */
function Visitor({ creature, startedAt, untilMs }: { creature: Creature; startedAt: number; untilMs: number }) {
  const g = useRef<THREE.Group>(null)
  /** trâu, nai bằng model: đang đi hay đứng ăn (AnimalModel đọc để đổi hoạt hình) */
  const action = useRef<AnimalAction>('Walk')
  const usingModel = useRef(false)
  const wingL = useRef<THREE.Mesh>(null)
  const wingR = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const p = Math.min(1, (Date.now() - startedAt) / untilMs)
    const el = clock.elapsedTime
    const grp = g.current
    if (!grp) return
    const flap = creature.visual === 'duck' ? 0 : Math.sin(el * 18) * 0.9
    if (wingL.current) wingL.current.rotation.z = flap
    if (wingR.current) wingR.current.rotation.z = -flap
    const d = useGame.getState().game.cast?.distanceM ?? 7
    switch (creature.visual) {
      case 'butterfly':
      case 'dragonfly':
        grp.position.set(Math.sin(p * 6) * 2.5 + 0.5, 0.6 + Math.sin(el * 3) * 0.2 + p * 0.4, -2 - p * (d - 2))
        break
      case 'bird':
      case 'kingfisher':
        if (creature.visual === 'kingfisher' && p > 0.45 && p < 0.65) {
          const k = (p - 0.45) / 0.2
          grp.position.set(1.5, 3 * (1 - Math.sin(k * Math.PI)) - 0.2, -d + 1) // lao xuống bắt cá
        } else grp.position.set(-30 + p * 60, 6 + Math.sin(p * Math.PI) * 3, -14)
        grp.rotation.y = -Math.PI / 2
        break
      case 'duck':
      case 'frog':
      case 'buffalo':
      case 'deer':
      case 'monkey': {
        // đường đi ở scene3d/visitors.ts (bài kiểm tra cảnh lấy mẫu đúng đường này)
        const pose = visitorPose(creature.visual, p, el)
        if (isAnimal(creature.visual) && usingModel.current) {
          // model có chân: đầu model hướng +z, quay theo hướng đi
          grp.position.set(pose.x, pose.y, pose.z)
          grp.rotation.set(0, pose.ry, 0)
          action.current = pose.action
        } else {
          // hình khối: tâm khối ở nửa chiều cao trên chỗ chân chạm
          grp.position.set(pose.x, pose.y + (creature.visual === 'duck' || creature.visual === 'frog' ? 0 : LOOKS[creature.visual].size[1] / 2), pose.z)
          if (creature.visual !== 'duck' && creature.visual !== 'frog') grp.rotation.x = pose.action === 'Eating' ? 0.25 : 0 // cúi xuống uống nước
        }
        break
      }
      case 'firefly':
        grp.children.forEach((c, i) => {
          c.position.set(Math.sin(el * 0.7 + i) * 6, 0.8 + Math.sin(el * 1.3 + i * 2) * 0.5, -3 - (i % 7) * 2)
          ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.6 * Math.abs(Math.sin(el * 2 + i))
        })
        break
    }
  })
  if (creature.visual === 'firefly') {
    return (
      <group ref={g}>
        {Array.from({ length: 24 }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.04, 6, 4]} />
            <meshBasicMaterial color="#e8ff7a" transparent opacity={0.8} />
          </mesh>
        ))}
      </group>
    )
  }
  const b = LOOKS[creature.visual]
  const body = (
    <>
      <mesh>
        <boxGeometry args={b.size} />
        <meshStandardMaterial color={b.colour} flatShading />
      </mesh>
      {(creature.visual === 'buffalo' || creature.visual === 'deer') && (
        <mesh position={[0, b.size[1] * 0.3, -b.size[2] * 0.6]}>
          <boxGeometry args={[b.size[0] * 0.6, b.size[1] * 0.6, b.size[2] * 0.35]} />
          <meshStandardMaterial color={b.colour} flatShading />
        </mesh>
      )}
      {b.wings && (
        <>
          <mesh ref={wingL} position={[b.wings[0] / 2, 0, 0]}>
            <planeGeometry args={b.wings} />
            <meshStandardMaterial color={b.wingColour} side={THREE.DoubleSide} transparent opacity={0.9} />
          </mesh>
          <mesh ref={wingR} position={[-b.wings[0] / 2, 0, 0]}>
            <planeGeometry args={b.wings} />
            <meshStandardMaterial color={b.wingColour} side={THREE.DoubleSide} transparent opacity={0.9} />
          </mesh>
        </>
      )}
    </>
  )
  if (isAnimal(creature.visual)) {
    // model trâu/nai; tải hỏng thì về khối hộp cũ
    return (
      <group ref={g}>
        <ModelBoundary fallback={body}>
          <Suspense fallback={null}>
            <AnimalModel kind={creature.visual} action={action} usingModelRef={usingModel} fallback={body} />
          </Suspense>
        </ModelBoundary>
      </group>
    )
  }
  return <group ref={g}>{body}</group>
}

// ---------------------------------------------------------------- chỗ ngồi, hàng xóm, món ở quán

/**
 * Nét riêng của chỗ đang ngồi, nhìn thấy từ góc ngồi câu: tán cây trên đầu, lau trước mặt, cống bên trái, cọc tre.
 * Cây và lau là model (theo địa điểm: cây sanh, bụi tre, thông); cống và cọc tre vẫn dựng bằng khối.
 */
function SeatProps({ kind, theme }: { kind: Seat['kind']; theme: Theme }) {
  const items = useMemo(() => seatModels(kind, theme), [kind, theme])
  const built = kind === 'shade' || kind === 'reeds'
  return (
    <>
      {!built && <SeatPropsPrimitive kind={kind} />}
      <ModelSet items={items} theme={theme} fallback={built ? <SeatPropsPrimitive kind={kind} /> : null} />
    </>
  )
}

/** Chỗ ngồi dựng bằng khối: cống, cọc tre luôn dùng; tán cây và lau chỉ khi model không tải được. */
function SeatPropsPrimitive({ kind }: { kind: Seat['kind'] }) {
  if (kind === 'shade') {
    return (
      <group>
        <mesh position={[-2.6, 1.6, -0.4]}>
          <cylinderGeometry args={[0.16, 0.24, 3.4, 6]} />
          <meshStandardMaterial color="#5b4630" flatShading />
        </mesh>
        {[
          [-2.2, 3.4, -1.2, 1.7],
          [-0.8, 3.7, -2.4, 1.4],
          [-3.2, 3.1, -2.6, 1.3],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x!, y!, z!]}>
            <icosahedronGeometry args={[r!, 0]} />
            <meshStandardMaterial color={i % 2 ? '#4f7d43' : '#3f6b3a'} flatShading />
          </mesh>
        ))}
      </group>
    )
  }
  if (kind === 'reeds') {
    const rng = createRng(77)
    const stalks = Array.from({ length: 36 }, () => {
      const left = rng() < 0.5
      return { x: left ? -3.5 + rng() * 3 : 1.6 + rng() * 2.6, z: -1.2 - rng() * 2.6, h: 0.7 + rng() * 0.8, lean: (rng() - 0.5) * 0.3 }
    })
    return (
      <group>
        {stalks.map((s, i) => (
          <group key={i} position={[s.x, 0, s.z]} rotation={[0, 0, s.lean]}>
            <mesh position={[0, s.h / 2, 0]}>
              <cylinderGeometry args={[0.012, 0.02, s.h, 4]} />
              <meshStandardMaterial color="#8a9a4a" />
            </mesh>
            <mesh position={[0, s.h, 0]}>
              <capsuleGeometry args={[0.03, 0.12, 2, 4]} />
              <meshStandardMaterial color="#7a5a2e" />
            </mesh>
          </group>
        ))}
      </group>
    )
  }
  if (kind === 'inlet') {
    return (
      <group position={[CULVERT.x, CULVERT.y, CULVERT.z]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[CULVERT.r, CULVERT.r, CULVERT.len, 10, 1, true]} />
          <meshStandardMaterial color="#8f949a" side={THREE.DoubleSide} flatShading />
        </mesh>
        <mesh position={[CULVERT.foamX, WATER_Y + 0.05 - CULVERT.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[CULVERT.foamR, 16]} />
          <meshBasicMaterial color="#eef5ec" transparent opacity={0.55} />
        </mesh>
      </group>
    )
  }
  if (kind === 'deep') {
    return (
      <group>
        {STAKES.map(([x, z], i) => (
          <mesh key={i} position={[x, STAKE_Y, z]} rotation={[0.05 * i, 0, 0.08 * (i - 1)]}>
            <cylinderGeometry args={[0.05, 0.06, STAKE_H, 5]} />
            <meshStandardMaterial color="#7a6a3a" flatShading />
          </mesh>
        ))}
      </group>
    )
  }
  return null
}

/** Hàng xóm dựng bằng khối (như trước khi có model người): chỉ còn dùng khi model không tải được, chỉ vẽ lúc đang ngồi. */
function ProceduralNpc({ npc, at }: { npc: Npc; at: readonly [number, number] }) {
  return (
    <group position={[at[0], FAR_BANK_Y, at[1]]} scale={1.6}>
      <mesh position={[0, 0.25, 0]}>
        <boxGeometry args={[0.4, 0.5, 0.4]} />
        <meshStandardMaterial color="#3b2f22" flatShading />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <boxGeometry args={[0.38, 0.6, 0.28]} />
        <meshStandardMaterial color={npc.shirt} flatShading />
      </mesh>
      <mesh position={[0, 1.22, 0]}>
        <sphereGeometry args={[0.14, 8, 6]} />
        <meshStandardMaterial color="#d9a77c" flatShading />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <coneGeometry args={[0.32, 0.18, 10]} />
        <meshStandardMaterial color={npc.hat} flatShading />
      </mesh>
      {/* cần chĩa ra mặt nước (về phía người chơi) */}
      <mesh position={[0, 1.2, 1.1]} rotation={[Math.PI / 2.6, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.025, 2.6, 4]} />
        <meshStandardMaterial color="#5b4630" />
      </mesh>
    </group>
  )
}

/**
 * Hàng xóm ở bờ xa (model người của Quaternius, scene3d/people3d.tsx): ngồi câu ở chỗ của mình, hết ca thì đứng dậy
 * đi sang chỗ khác, ra quán hoặc về (đi khuất khỏi khung hình), lên cá thì đứng dậy mừng. Ai ngồi đâu và lúc nào lên
 * cá đều tính từ neighbours.ts (tất định theo giờ), nên khớp với bản đồ hồ và lời khoe cá ở quán.
 */
function Neighbours3D({ theme, quality }: { theme: Theme; quality: Quality }) {
  const session = useGame((s) => s.session)
  const mySeat = useGame((s) => (s.session ? s.player.seats[s.session.locationId] : undefined))
  const cfg = useGame((s) => s.cfg)
  const t5 = useGame((s) => Math.floor(s.now / 5000) * 5000)
  const people = useMemo(() => {
    if (!session) return []
    const base = locationOf(session.locationId)
    const seats = base.seats ?? []
    const clock = worldClock(cfg)
    // lên cá trong khoảng đang vẽ (5 s tới) và vừa xong (còn đang mừng)
    const catches = npcCatchesBetween(base, t5 - VICTORY_MS, t5 + 6000, clock)
    // ra quán: ngồi ghế khách còn trống của quán trong cảnh (scene3d/stall.ts); quán hết ghế thì đi khuất về phía quán
    const stallSeats = base.stall ? stallLayout(stallSideOf(base.stall.map.x)).seats : []
    let atStall = 0
    return npcPlaces(base, t5, seatOf(base, mySeat).id, clock).map((p) => {
      const where = p.where.kind === 'seat' ? { kind: 'seat' as const, slot: seats.findIndex((s) => s.id === (p.where as { seatId: string }).seatId) } : p.where
      const stallSeat = where.kind === 'stall' ? stallSeats[atStall++] : undefined
      return { npc: p.npc, target: npcTarget(where, base.stall?.map.x, stallSeat), wins: catches.filter((c) => c.npcId === p.npc.id).map((c) => c.at) }
    })
  }, [session, mySeat, cfg, t5])
  return (
    <group>
      {people.map(({ npc, target, wins }) => {
        const fallback = target.seated && !target.atStall ? <ProceduralNpc npc={npc} at={target.at} /> : null
        return (
          <ModelBoundary key={npc.id} fallback={fallback}>
            <Suspense fallback={null}>
              <NpcCharacter npc={npc} target={target} wins={wins} theme={theme} quality={quality} fallback={fallback} />
            </Suspense>
          </ModelBoundary>
        )
      })}
    </group>
  )
}

/** Món mua ở quán nước: để trên nắp thùng đá, sát bên ghế người chơi (thấy ở góc rộng và khi xoay camera). */
function Snack3D({ theme }: { theme: Theme }) {
  const snack = useGame((s) => snackNow(s.player, Math.floor(s.now / 10_000) * 10_000, SNACK_MS))
  const spec = snack ? (SNACK_MODEL[snack.icon] ?? SNACK_MODEL.glass!) : null
  const items = useMemo<PropPlacement[]>(() => (spec ? [{ m: spec.m, x: ICE_BOX.x - ICE_BOX.w * 0.22, y: NEAR_BANK_Y + ICE_BOX.h, z: ICE_BOX.z + 0.04, ry: spec.ry, size: spec.size, look: `snack-${snack!.id}` }] : []), [spec, snack])
  // đồ uống: màu nước trong ly, cốc (cà phê) thì màu cà phê trong cốc
  const colours = useMemo(() => (snack && (snack.icon === 'glass' || snack.icon === 'cup') ? { c_d5d5e4: snack.colour, c_845442: snack.colour } : undefined), [snack])
  if (!snack) return null
  return <PropGroups items={items} theme={theme} colours={colours} />
}

/** Quán nước của địa điểm (scene3d/stall.ts), ở bờ xa về phía quán trên bản đồ hồ. */
function Stall({ theme, night }: { theme: Theme; night: boolean }) {
  const mapX = useGame((s) => s.cfg.location.stall?.map.x)
  const stall = useMemo(() => (mapX === undefined ? null : stallLayout(stallSideOf(mapX))), [mapX])
  if (!stall) return null
  return <Stall3D stall={stall} theme={theme} night={night} />
}

function Wildlife() {
  const visitor = useGame((s) => s.visitor)
  if (!visitor) return null
  const c = CREATURES.find((x) => x.id === visitor.creatureId)
  if (!c) return null
  return <Visitor key={`${visitor.creatureId}${visitor.at}`} creature={c} startedAt={visitor.at} untilMs={visitor.untilMs} />
}

// ---------------------------------------------------------------- camera

const SEAT = new THREE.Vector3(0.9, 1.55, 2.2)
const WIDE = new THREE.Vector3(0, 7, 9)

/** Góc mặc định lúc này: ngồi câu; lúc cá rỉa thì ghé lại gần phao; góc rộng thì lùi xa và cao. */
function defaultPose(out: { pos: THREE.Vector3; look: THREE.Vector3 }) {
  const { game, now, prefs } = useGame.getState()
  const d = game.cast?.distanceM ?? 7
  const w = waitStatus(game, now)
  const close = !prefs.wide && (w === 'nibbling' || w === 'window')
  if (prefs.wide) out.pos.copy(WIDE)
  else if (close) out.pos.set(0.5, 1.0, -d + 3.2)
  else out.pos.copy(SEAT)
  if (prefs.wide) out.look.set(0, 0, -16)
  else out.look.set(0.2, close ? 0.05 : 0.3, -d)
  return out
}

const v3 = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z]
/** lượn về góc mặc định quá lâu (khung hình thưa) thì thôi, đặt thẳng vào chỗ */
const RETURN_MAX_S = 4

/**
 * Camera: góc mặc định chuyển mượt bằng lerp như trước. Ngoài trận kéo, rê chuột/ngón tay trên cảnh để xoay quanh
 * người câu, lăn chuột hay véo hai ngón để lại gần/ra xa, chạm hai lần để về (xem game/camera.ts, game/cameraView.ts).
 * Lúc xoay và lúc lượn về, camera đi trên mặt cầu quanh người câu, không đi đường thẳng xuyên qua người.
 */
function CameraRig() {
  const { camera, gl } = useThree()
  const look = useRef(new THREE.Vector3(0, 0.3, -7))
  const pose = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), orbitLook: new THREE.Vector3() }), [])
  const orbit = useRef({ cur: { yaw: 0, pitch: 0, radius: 2 } as Orbit, goal: { yaw: 0, pitch: 0, radius: 2 } as Orbit, dragging: false, returnFor: 0 })
  const seen = useRef(useCamView.getState().request?.seq ?? 0)

  // rê, véo, lăn chuột, chạm hai lần: lắng nghe thẳng trên canvas (mặt kéo cá, thanh trên, thanh hành động nằm đè
  // lên trên nên sự kiện ở đó không bao giờ tới đây)
  useEffect(() => {
    const el = gl.domElement
    const pointers = new Map<number, { x: number; y: number }>()
    let start: { x: number; y: number; at: number } | null = null
    let moved = false
    let pinch = 0
    let lastTap = { at: -1e9, x: 0, y: 0 }
    const allowed = () => orbitAllowed(useGame.getState().game.phase)
    /** bắt đầu xoay từ đúng chỗ camera đang đứng */
    const grab = () => {
      const o = orbit.current
      const cam = useCamView.getState()
      if (cam.mode !== 'orbit') {
        o.cur = orbitFrom(v3(camera.position))
        o.goal = clampOrbit(o.cur)
        cam.setMode('orbit')
      }
    }
    const down = (e: PointerEvent) => {
      if (!allowed() || (e.pointerType === 'mouse' && e.button !== 0)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        /* thiết bị không hỗ trợ */
      }
      if (pointers.size === 1) {
        start = { x: e.clientX, y: e.clientY, at: performance.now() }
        moved = false
      } else {
        moved = true // hai ngón: véo, không phải chạm
        const [a, b] = [...pointers.values()]
        pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      }
    }
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      if (!allowed()) return
      const p = { x: e.clientX, y: e.clientY }
      pointers.set(e.pointerId, p)
      const o = orbit.current
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
        if (pinch > 0 && dist > 0) {
          grab()
          o.goal = zoomOrbit(o.goal, pinch / dist)
        }
        pinch = dist
        return
      }
      if (!moved && start && Math.hypot(p.x - start.x, p.y - start.y) < 6) return
      moved = true
      grab()
      o.dragging = true
      o.goal = dragOrbit(o.goal, p.x - prev.x, p.y - prev.y, el.clientHeight)
    }
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      if (pointers.size < 2) pinch = 0
      if (pointers.size > 0) return
      orbit.current.dragging = false
      const now = performance.now()
      if (!moved && start && now - start.at < 350 && e.type === 'pointerup') {
        // chạm hai lần (hoặc nháy đúp chuột) thì về góc câu
        if (now - lastTap.at < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
          useCamView.getState().goBack()
          lastTap = { at: -1e9, x: 0, y: 0 }
        } else lastTap = { at: now, x: e.clientX, y: e.clientY }
      }
      start = null
    }
    const wheel = (e: WheelEvent) => {
      if (!allowed()) return
      e.preventDefault()
      grab()
      const o = orbit.current
      o.goal = zoomOrbit(o.goal, Math.exp(THREE.MathUtils.clamp(e.deltaY, -200, 200) * 0.0015))
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl, camera])

  useFrame(({ size }, dt) => {
    const fov = fovFor(size.width / size.height)
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const def = defaultPose(pose)
    const o = orbit.current
    const cam = useCamView.getState()
    const still = prefersReducedMotion()
    const req = cam.request
    if (req && req.seq !== seen.current) {
      seen.current = req.seq
      if (req.kind === 'angler') {
        if (!o.dragging) o.cur = orbitFrom(v3(camera.position))
        o.goal = anglerPreset(size.width / size.height)
        if (still) {
          o.cur = { ...o.goal }
          look.current.set(...orbitLook(o.cur))
        }
      } else if (req.kind === 'return') {
        o.cur = orbitFrom(v3(camera.position))
        o.returnFor = 0
        if (still) {
          camera.position.copy(def.pos)
          look.current.copy(def.look)
          cam.setMode('default')
        }
      } else {
        camera.position.copy(def.pos)
        look.current.copy(def.look)
      }
    }
    const mode = useCamView.getState().mode
    if (mode === 'default') {
      const k = 1 - Math.exp(-dt * 2.2)
      camera.position.lerp(def.pos, k)
      look.current.lerp(def.look, k)
    } else {
      // xoay: bám tay nhanh; tới góc "Xem người câu" hay lượn về thì chậm hơn cho êm
      const k = o.dragging ? 1 - Math.exp(-dt * 20) : 1 - Math.exp(-dt * 3)
      const goal = mode === 'orbit' ? o.goal : orbitFrom(v3(def.pos))
      o.cur = approach(o.cur, goal, k)
      camera.position.set(...orbitPosition(o.cur))
      if (mode === 'orbit') look.current.lerp(pose.orbitLook.set(...orbitLook(o.cur)), k)
      else look.current.lerp(def.look, k)
      if (mode === 'returning') {
        o.returnFor += dt
        if ((settled(o.cur, goal) && look.current.distanceTo(def.look) < 0.05) || o.returnFor > RETURN_MAX_S) {
          camera.position.copy(def.pos)
          look.current.copy(def.look)
          cam.setMode('default')
        }
      }
    }
    camera.lookAt(look.current)
  })
  return null
}

// ---------------------------------------------------------------- cảnh

export function Scene3D() {
  const hour = useGame((s) => localHour(Math.floor(s.now / 600_000) * 600_000)) // đổi trời mỗi 10 phút
  const theme = useGame((s) => s.cfg.location.theme)
  const seatKind = useGame((s) => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]).kind : 'open'))
  const quality = useGame((s) => s.prefs.quality)
  const covered = useGame((s) => s.panel !== null || s.shiftOver || !s.session) // có bảng che: vẽ thưa lại
  const weather = useGame((s) => s.session?.weather.kind ?? 'sunny')
  const night = isNight(hour)
  // trời, sương theo giờ và thời tiết (cùng cách chia ngày/hoàng hôn/đêm với mặt cắt 2D)
  const palette = useMemo(() => skyPalette(theme, hour, weather), [theme, hour, weather])
  const sunDir = useMemo(() => sunPosition(night ? 12 : hour), [night, hour])
  const grey = weather !== 'sunny'
  const rodRoot = useRef<THREE.Group>(null)
  return (
    <Canvas
      className="scene"
      camera={{ position: SEAT.toArray(), fov: 50, near: 0.05, far: 500 }}
      dpr={quality === 'low' ? 1 : quality === 'medium' ? [1, 1.5] : [1, 2]}
      shadows={quality === 'high'}
      frameloop={covered ? 'demand' : 'always'}
      gl={{ antialias: quality !== 'low', powerPreference: quality === 'low' ? 'low-power' : 'default' }}
    >
      <color attach="background" args={[palette.horizon]} />
      {night && (
        <>
          {/* sao, trăng ở sau dãy núi xa nhất (phông xa tới ~380 m), trong vòm trời */}
          {!grey && <Stars radius={400} depth={30} count={quality === 'low' ? 800 : 2500} factor={10} fade />}
          <mesh position={[-120, 190, -380]}>
            <sphereGeometry args={[13, 16, 12]} />
            <meshBasicMaterial color="#f3efd8" fog={false} />
          </mesh>
          <pointLight position={[-40, 35, -60]} intensity={0.6} distance={400} decay={0} color="#c8d4ff" />
        </>
      )}
      <SkyAndBackdrop theme={theme} quality={quality} palette={palette} sunDir={sunDir} ground={THEME[theme].ground} bank="#6b5a40" />
      <hemisphereLight args={[night ? '#4a5a80' : palette.horizon, '#3f6b3a', night ? 0.5 : 0.8]} />
      <directionalLight position={sunDir} intensity={night ? 0.25 : grey ? 1.15 : palette.phase === 'dusk' ? 1.3 : 1.6} color={night ? '#ffffff' : palette.sunColour} castShadow={quality === 'high'} />
      <ambientLight intensity={night ? 0.15 : grey ? 0.42 : 0.35} />
      <fog attach="fog" args={[palette.horizon, palette.fogNear, palette.fogFar]} />
      <Water theme={theme} hour={hour} quality={quality} palette={palette} />
      <Scenery theme={theme} quality={quality} night={night} seat={seatKind} />
      <SeatProps kind={seatKind} theme={theme} />
      <Neighbours3D theme={theme} quality={quality} />
      <Stall theme={theme} night={night} />
      <Snack3D theme={theme} />
      <Float />
      <RodAndLine rootRef={rodRoot} />
      <LandedFish3D theme={theme} />
      <PlayerAngler rodRoot={rodRoot} theme={theme} quality={quality} />
      <Wildlife />
      <CameraRig />
      {DEBUG_SCENE && (
        <Suspense fallback={null}>
          <SceneDebug theme={theme} seat={seatKind} quality={quality} />
        </Suspense>
      )}
    </Canvas>
  )
}
