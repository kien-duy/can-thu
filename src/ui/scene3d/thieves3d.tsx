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
import { caimanTakePose } from '../../game/caimanTake'
import { useGame } from '../../game/store'
import { seatOf } from '../../sim/seat'
import type { ThiefRun } from '../../sim/thieves'
import { localHour } from '../../sim/world'
import { NEAR_BANK_Y, type SeatKind, type Theme, WATER_Y } from './terrain'
import { liftAt, WATER_LEVEL } from './water'
import type { FishTint } from './fish'
import { Body, box, type Parts } from './thiefBody'
import { CAIMAN_FLOAT, carryLook, duckAt, duckSpots, GAIT, isThiefLook, type ThiefLook, thiefPose } from './thieves'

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

/** Con cá mồi cá sấu ngậm đi: cá nhỏ màu bạc */
const BAIT_FISH: FishTint = { back: '#6f7f86', belly: '#dfe6e8', fin: '#8f9ca2' }

/**
 * Cá sấu đớp mồi cá sống (game/caimanTake.ts, Sông Amazon): từ dưới sâu phía xa trồi lên chỗ phao, ngóc đầu há mõm,
 * phập xuống, lắc đầu giằng mồi (phao bị lôi chìm), rồi ngậm con cá mồi lặn đi. Cùng cỡ với cá sấu mắc câu. Chỗ phao:
 * đầu dây Scene3D vừa vẽ (`at`).
 */
/** Chỗ phao (đầu dây) lúc chờ cá: Scene3D ghi mỗi khung hình, CaimanTake3D đọc (lúc lặn đi giữ chỗ cũ). */
export type TakeAt = { x: number; z: number }

export function CaimanTake3D({ at }: { at: TakeAt }) {
  const g = useRef<THREE.Group>(null)
  const parts = useMemo<Parts>(() => ({ legs: [], head: null, tail: null, wings: [], fish: null }), [])
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    const grp = g.current
    if (!grp) return
    const { game, now } = useGame.getState()
    const pose = caimanTakePose(game.bite?.strip, now, calm)
    grp.visible = !!pose && !!game.cast
    grp.userData.stage = pose?.stage ?? ''
    if (!pose || !game.cast) return
    const el = clock.elapsedTime
    // mõm ở chỗ phao, thân lùi ra sau (về phía xa); lao tới và lặn đi thì lệch xa thêm, chìm xuống
    const nose = 0.46 * HOOKED_CAIMAN_SCALE
    const z = at.z - nose - pose.away * 1.4
    const rise = pose.stage === 'grab' ? 0.06 : 0
    grp.position.set(at.x + pose.shake * 0.05, WATER_Y + CAIMAN_FLOAT + 0.03 + WATER_LEVEL.y + rise - pose.depth * 0.75, z)
    // chúi mũi lên khi trồi tới, chúi xuống khi lặn
    grp.rotation.set(pose.stage === 'dive' ? 0.35 * pose.depth : -0.25 * (1 - pose.depth) * (pose.stage === 'approach' ? 1 : 0), pose.shake * 0.35, 0)
    if (parts.head) parts.head.rotation.set(-0.6 * pose.jaw, pose.shake * 0.4, 0)
    if (parts.tail) parts.tail.rotation.y = calm ? 0 : Math.sin(el * 10) * 0.6
    if (parts.fish) {
      parts.fish.visible = pose.carry
      if (pose.carry && !calm) parts.fish.rotation.z = Math.sin(el * 11) * 0.25
    }
  })
  return (
    <group ref={g} visible={false} scale={HOOKED_CAIMAN_SCALE} name="caiman-take">
      <Body kind="ca_sau" parts={parts} tint={BAIT_FISH} len={1} />
    </group>
  )
}
