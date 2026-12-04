/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Kẻ trộm cá (mèo, cò, gấu, gấu mèo, cá sấu) và vịt bơi trong cảnh 3D: dựng bằng khối như các sinh vật khác (Scene3D.tsx),
 * không tải model mới. Đường đi, dáng ở thieves.ts (hàm thuần, có test); ở đây chỉ đặt hình mỗi khung hình.
 * Hệ nhìn của chỗ ngồi: Scene3D đặt cả hai trong WhileSeated, nên lúc ôm đồ đổi chỗ thì ẩn đi như thùng cá.
 */
import { useFrame } from '@react-three/fiber'
import { type ReactNode, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { locationOf, THIEVES } from '../../content'
import { prefersReducedMotion } from '../../game/cameraView'
import { useGame } from '../../game/store'
import { seatOf } from '../../sim/seat'
import type { ThiefRun } from '../../sim/thieves'
import { localHour } from '../../sim/world'
import { NEAR_BANK_Y, type SeatKind, type Theme, WATER_Y } from './terrain'
import { liftAt, WATER_LEVEL } from './water'
import type { FishTint } from './fish'
import { CAIMAN_FLOAT, carryLook, duckAt, duckSpots, GAIT, isThiefLook, type ThiefLook, thiefPose } from './thieves'

const box = (size: [number, number, number], colour: string, pos: [number, number, number] = [0, 0, 0], rot?: [number, number, number]) => (
  <mesh position={pos} rotation={rot}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={colour} flatShading />
  </mesh>
)

/** Chân: nhóm xoay quanh hông (gốc ở đỉnh chân), để đung đưa khi đi. */
function Leg({ at, len, w, colour, legRef }: { at: [number, number, number]; len: number; w: number; colour: string; legRef: (g: THREE.Group | null) => void }) {
  return (
    <group position={at} ref={legRef}>
      {box([w, len, w], colour, [0, -len / 2, 0])}
    </group>
  )
}

type Parts = { legs: THREE.Group[]; head: THREE.Group | null; tail: THREE.Group | null; wings: THREE.Group[]; fish: THREE.Group | null }

/** Thân từng loài (đầu hướng +z, gốc ở chỗ chân chạm đất). */
function Body({ kind, parts, tint, len }: { kind: ThiefLook; parts: Parts; tint: FishTint; len: number }) {
  const leg = (i: number) => (g: THREE.Group | null) => {
    if (g) parts.legs[i] = g
  }
  const head = (g: THREE.Group | null) => void (parts.head = g)
  const tail = (g: THREE.Group | null) => void (parts.tail = g)
  const fish = (g: THREE.Group | null) => void (parts.fish = g)
  const wing = (i: number) => (g: THREE.Group | null) => {
    if (g) parts.wings[i] = g
  }
  // con cá đang tha: khối cá nằm ngang trong miệng (tay), màu lưng, bụng, vây đúng loài bị lấy (fish.ts)
  const fishMesh = (at: [number, number, number], s: number) => {
    const k = s * len
    return (
      <group ref={fish} position={at} visible={false}>
        {box([0.2 * k, 0.045 * k, 0.05 * k], tint.back, [0, 0.022 * k, 0])}
        {box([0.19 * k, 0.04 * k, 0.048 * k], tint.belly, [0, -0.02 * k, 0])}
        {box([0.05 * k, 0.03 * k, 0.052 * k], tint.back, [0.08 * k, 0.012 * k, 0])}
        {box([0.06 * k, 0.1 * k, 0.02 * k], tint.fin, [-0.12 * k, 0, 0])}
        {box([0.06 * k, 0.025 * k, 0.015 * k], tint.fin, [0, 0.055 * k, 0])}
        {box([0.012 * k, 0.012 * k, 0.054 * k], '#111111', [0.075 * k, 0.025 * k, 0])}
      </group>
    )
  }
  switch (kind) {
    case 'meo': {
      const fur = '#9a7b55'
      return (
        <>
          {box([0.17, 0.15, 0.4], fur, [0, 0.24, 0])}
          {/* sọc mướp */}
          {box([0.175, 0.02, 0.05], '#5e4a33', [0, 0.32, 0.05])}
          {box([0.175, 0.02, 0.05], '#5e4a33', [0, 0.32, -0.08])}
          <group ref={head} position={[0, 0.34, 0.22]}>
            {box([0.15, 0.13, 0.13], fur)}
            {box([0.04, 0.06, 0.03], fur, [-0.05, 0.09, 0], [0, 0, 0.2])}
            {box([0.04, 0.06, 0.03], fur, [0.05, 0.09, 0], [0, 0, -0.2])}
            {box([0.03, 0.02, 0.01], '#e8d25a', [-0.035, 0.02, 0.066])}
            {box([0.03, 0.02, 0.01], '#e8d25a', [0.035, 0.02, 0.066])}
          </group>
          <group ref={tail} position={[0, 0.3, -0.2]}>
            {box([0.035, 0.035, 0.3], fur, [0, 0.1, -0.12], [0.8, 0, 0])}
          </group>
          {(
            [
              [-0.06, 0.17, 0.14],
              [0.06, 0.17, 0.14],
              [-0.06, 0.17, -0.14],
              [0.06, 0.17, -0.14],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.17} w={0.04} colour={fur} legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.3, 0.32], 1)}
        </>
      )
    }
    case 'gau': {
      const fur = '#3d2b1f'
      return (
        <>
          {box([0.7, 0.62, 1.25], fur, [0, 0.75, 0])}
          {/* gù vai: gấu cao nhất ở vai, mông thấp */}
          {box([0.66, 0.3, 0.55], fur, [0, 1.05, 0.3])}
          <group ref={head} position={[0, 0.95, 0.75]}>
            {box([0.42, 0.38, 0.36], fur)}
            {box([0.2, 0.15, 0.16], '#6b4c34', [0, -0.06, 0.24])}
            {box([0.07, 0.05, 0.03], '#111111', [0, -0.02, 0.33])}
            {box([0.1, 0.1, 0.06], fur, [-0.17, 0.22, -0.04])}
            {box([0.1, 0.1, 0.06], fur, [0.17, 0.22, -0.04])}
            {box([0.04, 0.04, 0.01], '#111111', [-0.1, 0.06, 0.18])}
            {box([0.04, 0.04, 0.01], '#111111', [0.1, 0.06, 0.18])}
          </group>
          {(
            [
              [-0.22, 0.5, 0.42],
              [0.22, 0.5, 0.42],
              [-0.22, 0.5, -0.42],
              [0.22, 0.5, -0.42],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.5} w={0.2} colour={fur} legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.82, 1.1], 2)}
        </>
      )
    }
    case 'gau_meo': {
      // gấu mèo: thân xám, mặt nạ đen viền trắng, đuôi xù khoanh đen xám, đi bằng bốn chân, cầm cá bằng hai tay
      const fur = '#7c7c76'
      return (
        <>
          {box([0.26, 0.22, 0.46], fur, [0, 0.3, 0])}
          <group ref={head} position={[0, 0.4, 0.27]}>
            {box([0.2, 0.17, 0.16], fur)}
            {box([0.21, 0.06, 0.02], '#161616', [0, 0.01, 0.08])}
            {box([0.07, 0.03, 0.02], '#f2f2ee', [-0.06, 0.06, 0.081])}
            {box([0.07, 0.03, 0.02], '#f2f2ee', [0.06, 0.06, 0.081])}
            {box([0.08, 0.07, 0.08], '#e9e7df', [0, -0.04, 0.11])}
            {box([0.03, 0.025, 0.02], '#111111', [0, -0.02, 0.16])}
            {box([0.05, 0.06, 0.03], fur, [-0.07, 0.11, -0.02])}
            {box([0.05, 0.06, 0.03], fur, [0.07, 0.11, -0.02])}
          </group>
          <group ref={tail} position={[0, 0.34, -0.23]}>
            {[0, 1, 2, 3, 4].map((k) => box([0.09, 0.09, 0.07], k % 2 ? '#1d1d1b' : '#a5a59e', [0, 0.02 + k * 0.025, -0.04 - k * 0.065]))}
          </group>
          {(
            [
              [-0.08, 0.2, 0.16],
              [0.08, 0.2, 0.16],
              [-0.08, 0.2, -0.16],
              [0.08, 0.2, -0.16],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.2} w={0.05} colour="#3a3a36" legRef={leg(i)} />
          ))}
          {fishMesh([0, 0.28, 0.36], 1.2)}
        </>
      )
    }
    case 'ca_sau': {
      // cá sấu caiman: thân dài thấp, vảy lưng gồ thành hàng, mõm dài, mắt vàng nhô; gốc ở sau đầu, thân đuôi về -z
      const hide = '#4c553a'
      const ridge = '#39412b'
      const belly = '#8a8460'
      return (
        <>
          {box([0.38, 0.15, 0.82], hide, [0, 0.1, -0.5])}
          {box([0.3, 0.04, 0.78], belly, [0, 0.03, -0.5])}
          {[-0.18, -0.36, -0.54, -0.72].map((z) => (
            <group key={z}>
              {box([0.05, 0.05, 0.08], ridge, [-0.08, 0.2, z])}
              {box([0.05, 0.05, 0.08], ridge, [0.08, 0.2, z])}
            </group>
          ))}
          <group ref={head} position={[0, 0.12, -0.06]}>
            {box([0.26, 0.12, 0.2], hide, [0, 0, 0.04])}
            {box([0.17, 0.07, 0.34], hide, [0, -0.02, 0.3])}
            {box([0.16, 0.03, 0.32], belly, [0, -0.065, 0.29])}
            {box([0.04, 0.02, 0.02], '#2a2e20', [0, 0.02, 0.46])}
            {box([0.06, 0.06, 0.06], ridge, [-0.08, 0.075, 0.04])}
            {box([0.06, 0.06, 0.06], ridge, [0.08, 0.075, 0.04])}
            {box([0.02, 0.025, 0.01], '#d8b84a', [-0.08, 0.085, 0.075])}
            {box([0.02, 0.025, 0.01], '#d8b84a', [0.08, 0.085, 0.075])}
            {fishMesh([0, -0.03, 0.4], 1.1)}
          </group>
          <group ref={tail} position={[0, 0.09, -0.9]}>
            {box([0.22, 0.11, 0.34], hide, [0, 0, -0.16])}
            {box([0.15, 0.09, 0.34], hide, [0, -0.01, -0.48])}
            {box([0.08, 0.07, 0.3], hide, [0, -0.02, -0.78])}
            {[-0.1, -0.3, -0.5, -0.7].map((z) => box([0.04, 0.06, 0.07], ridge, [0, 0.06, z]))}
          </group>
          {(
            [
              [-0.21, 0.08, -0.22],
              [0.21, 0.08, -0.22],
              [-0.21, 0.08, -0.76],
              [0.21, 0.08, -0.76],
            ] as [number, number, number][]
          ).map((at, i) => (
            <Leg key={i} at={at} len={0.08} w={0.08} colour={hide} legRef={leg(i)} />
          ))}
        </>
      )
    }
    case 'co': {
      return (
        <group position={[0, 0.62, 0]}>
          {box([0.15, 0.15, 0.45], '#f4f4f4')}
          <group ref={head} position={[0, 0.05, 0.2]}>
            {box([0.05, 0.3, 0.05], '#f4f4f4', [0, 0.14, 0.03], [0.25, 0, 0])}
            {box([0.07, 0.07, 0.11], '#f4f4f4', [0, 0.29, 0.08])}
            {box([0.025, 0.025, 0.17], '#d9a42b', [0, 0.28, 0.2])}
            {fishMesh([0, 0.27, 0.3], 0.8)}
          </group>
          {[-1, 1].map((s, i) => (
            <group key={s} ref={wing(i)} position={[s * 0.07, 0.04, 0]}>
              {box([0.5, 0.02, 0.22], '#ffffff', [s * 0.25, 0, 0])}
            </group>
          ))}
          {[-0.04, 0.04].map((x, i) => (
            <Leg key={x} at={[x, -0.07, -0.02]} len={0.55} w={0.018} colour="#2c2a24" legRef={leg(i)} />
          ))}
        </group>
      )
    }
  }
}

const NO_FISH: FishTint = { back: '#6f7a78', belly: '#d6dad6', fin: '#7f8684' }

function Thief({ run, index, theme, seat }: { run: ThiefRun; index: number; theme: Theme; seat: SeatKind }) {
  const g = useRef<THREE.Group>(null)
  const parts = useMemo<Parts>(() => ({ legs: [], head: null, tail: null, wings: [], fish: null }), [])
  const mats = useRef<{ list: THREE.Material[]; alpha: number } | null>(null)
  const calm = useMemo(() => prefersReducedMotion(), [])
  const kind = run.kind as ThiefLook
  // con cá bị lấy: Thieves3D vẽ lại khi run đổi sang stealing (có fish), nên tô màu theo loài ngay lúc đó
  const carried = carryLook(run)
  const len = carried ? Math.min(1.5, Math.max(0.85, carried.lengthM / 0.24)) : 1
  const gait = GAIT[kind]
  useFrame(({ clock }) => {
    const grp = g.current
    if (!grp) return
    // đọc bản mới nhất trong store (đuổi, lấy cá đổi run mà component không cần vẽ lại)
    const r = useGame.getState().thieves.find((x) => x.id === run.id) ?? run
    const pose = thiefPose(r, Date.now(), index, theme, seat, calm)
    grp.visible = !!pose && pose.alpha > 0.01
    if (!pose) return
    const el = clock.elapsedTime
    const moving = pose.action === 'walk' || pose.action === 'run'
    const pace = pose.action === 'run' ? gait.run : gait.walk
    const bob = !calm && moving ? Math.abs(Math.sin(el * pace)) * (pose.action === 'run' ? gait.bob : gait.bob * 0.8) : 0
    // mưa lũ: con dưới nước (cá sấu) nổi theo mặt nước dâng, lên bờ thì thôi
    grp.position.set(pose.x, pose.y + bob + liftAt(pose.y, NEAR_BANK_Y, WATER_LEVEL.y), pose.z)
    // gấu chạy lạch bạch: thân lắc qua lắc lại
    const roll = !calm && moving && kind === 'gau' ? Math.sin(el * pace) * 0.07 : 0
    grp.rotation.set(0, pose.ry, roll)
    grp.scale.setScalar(Math.max(0.01, pose.scale))
    // mờ dần lúc đi khuất: mỗi khối có vật liệu riêng (box), chỉ bật trong suốt khi cần
    if (!mats.current) {
      const list: THREE.Material[] = []
      grp.traverse((o) => {
        if (o instanceof THREE.Mesh) list.push(o.material as THREE.Material)
      })
      mats.current = { list, alpha: 1 }
    }
    if (Math.abs(mats.current.alpha - pose.alpha) > 0.005) {
      for (const m of mats.current.list) {
        if (m.transparent !== pose.alpha < 1) {
          m.transparent = pose.alpha < 1
          m.needsUpdate = true
        }
        m.opacity = pose.alpha
      }
      mats.current.alpha = pose.alpha
    }
    parts.legs.forEach((l, i) => {
      l.rotation.x = calm || !moving ? 0 : Math.sin(el * pace + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * (kind === 'gau' ? 0.45 : kind === 'ca_sau' ? 0.9 : 0.6)
    })
    if (parts.head) {
      // cào thùng: đầu cúi nhấp nhô; lấy cá: cúi hẳn vào thùng; chạy mang cá: ngẩng lên cho thấy con cá
      const dip = pose.action === 'grab' ? 0.6 : pose.action === 'fiddle' && !calm ? 0.25 + Math.sin(el * 6) * 0.2 : pose.carry ? -0.15 : 0
      // cá sấu: không cúi đầu (sát đất sẵn) mà ngóc mõm lên, đớp xuống
      parts.head.rotation.x = kind === 'ca_sau' ? (pose.action === 'grab' ? -0.35 + Math.sin(el * 18) * 0.15 : pose.action === 'fiddle' && !calm ? -0.12 + Math.sin(el * 3) * 0.1 : 0) : dip
    }
    // cá sấu bị đuổi: quẫy đuôi mạnh lúc trườn xuống nước; bò thì đuôi đung đưa chậm
    if (parts.tail && !calm) parts.tail.rotation.y = kind === 'ca_sau' ? Math.sin(el * (pose.action === 'run' && !pose.carry ? 14 : moving ? 4 : 1.5)) * (pose.action === 'run' && !pose.carry ? 0.7 : 0.25) : Math.sin(el * (moving ? 10 : 3)) * 0.4
    for (const [i, w] of parts.wings.entries()) w.rotation.z = (i ? -1 : 1) * (pose.flying ? (calm ? 0.4 : Math.sin(el * (pose.carry ? 9 : 7)) * 0.8) : 1.35)
    if (parts.fish) {
      parts.fish.visible = pose.carry
      // cá giãy trong miệng
      if (pose.carry && !calm) parts.fish.rotation.z = Math.sin(el * 11) * 0.25
    }
  })
  return (
    <group ref={g} visible={false}>
      <Body kind={kind} parts={parts} tint={carried?.tint ?? NO_FISH} len={len} />
    </group>
  )
}

/** Mọi kẻ trộm đang trong cảnh (đang tới, đang chạy, đang tha cá). */
export function Thieves3D({ theme }: { theme: Theme }) {
  const thieves = useGame((s) => s.thieves)
  const seat = useGame((s) => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]).kind : 'open'))
  if (thieves.length === 0) return null
  const order = new Map<number, number>()
  const nodes: ReactNode[] = []
  for (const r of thieves) {
    if (!isThiefLook(r.kind)) continue
    const i = order.get(r.wave) ?? 0
    order.set(r.wave, i + 1)
    nodes.push(<Thief key={r.id} run={r} index={i} theme={theme} seat={seat} />)
  }
  return <>{nodes}</>
}

/**
 * Vịt bơi cho đẹp (content/thieves.json `ducks`): vài con khối hộp bơi vòng chậm trên mặt hồ trước mặt, thỉnh thoảng
 * một con chúi đầu lặn rồi nổi lên. Ban đêm vịt về chuồng. Một useFrame cho cả đàn, mỗi con 4 khối.
 */
export function Ducks3D({ theme }: { theme: Theme }) {
  const n = useGame((s) => (s.session ? (THIEVES.ducks[s.session.locationId] ?? 0) : 0))
  const seat = useGame((s) => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]).kind : 'open'))
  const day = useGame((s) => {
    const h = localHour(Math.floor(s.now / 600_000) * 600_000)
    return h >= 5 && h < 19
  })
  const spots = useMemo(() => duckSpots(theme, seat, n), [theme, seat, n])
  const refs = useRef<(THREE.Group | null)[]>([])
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    spots.forEach((d, i) => {
      const g = refs.current[i]
      if (!g) return
      const p = duckAt(d, clock.elapsedTime, calm)
      g.position.set(p.x, p.y, p.z)
      g.rotation.set(p.dive * 1.3, p.ry, 0, 'YXZ')
    })
  })
  if (!day || spots.length === 0) return null
  return (
    <group>
      {spots.map((_, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g
          }}
        >
          {box([0.22, 0.14, 0.36], i % 3 === 0 ? '#f1efe8' : '#7a6243', [0, 0.04, 0])}
          {box([0.12, 0.12, 0.12], i % 3 === 0 ? '#f1efe8' : '#2f5a3a', [0, 0.17, 0.17])}
          {box([0.06, 0.03, 0.08], '#e0a030', [0, 0.15, 0.27])}
          {box([0.1, 0.06, 0.08], i % 3 === 0 ? '#e6e3da' : '#5e4a33', [0, 0.1, -0.2], [0.5, 0, 0])}
        </group>
      ))}
    </group>
  )
}

/** Chỗ, hướng của cá sấu mắc câu: Scene3D ghi mỗi khung hình (đầu dây lúc kéo), HookedCaiman3D đọc. */
export type HookedCaimanAt = { active: boolean; x: number; z: number }

/** Cỡ cá sấu mắc câu so với khối cá sấu trộm cá (ở xa bờ hơn nên phóng to chút cho thấy rõ). */
const HOOKED_CAIMAN_SCALE = 1.7

/**
 * Mắc phải cá sấu (FightState.hookedCaiman, src/sim/caiman.ts): dùng lại khối cá sấu của kẻ trộm, nổi lưng ở đầu dây,
 * mõm (lưỡi câu) quay về phía người câu, lắc đầu, quẫy đuôi, xoay mình. Giảm chuyển động: nằm yên.
 */
export function HookedCaiman3D({ at }: { at: HookedCaimanAt }) {
  const g = useRef<THREE.Group>(null)
  const parts = useMemo<Parts>(() => ({ legs: [], head: null, tail: null, wings: [], fish: null }), [])
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    const grp = g.current
    if (!grp) return
    grp.visible = at.active
    if (!at.active) return
    const el = clock.elapsedTime
    const yaw = calm ? 0 : Math.sin(el * 2.3) * 0.45
    // mõm ở đầu dây: gốc thân lùi ra sau theo hướng đầu
    const nose = 0.46 * HOOKED_CAIMAN_SCALE
    grp.position.set(at.x - Math.sin(yaw) * nose, WATER_Y + CAIMAN_FLOAT + 0.03 + WATER_LEVEL.y + (calm ? 0 : Math.sin(el * 5) * 0.03), at.z - Math.cos(yaw) * nose)
    grp.rotation.set(0, yaw, calm ? 0 : Math.sin(el * 6.5) * 0.18)
    if (parts.head) parts.head.rotation.set(calm ? 0 : -0.2 + Math.sin(el * 9) * 0.18, calm ? 0 : Math.sin(el * 4.1) * 0.3, 0)
    if (parts.tail) parts.tail.rotation.y = calm ? 0 : Math.sin(el * 10) * 0.75
    parts.legs.forEach((l, i) => (l.rotation.x = calm ? 0 : Math.sin(el * 8 + i * 1.6) * 0.8))
  })
  return (
    <group ref={g} visible={false} scale={HOOKED_CAIMAN_SCALE}>
      <Body kind="ca_sau" parts={parts} tint={NO_FISH} len={1} />
    </group>
  )
}
