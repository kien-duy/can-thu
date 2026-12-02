/* eslint-disable react-hooks/immutability -- R3F: cập nhật đối tượng three trong useFrame là cách dùng chuẩn */
/**
 * Diễn cảnh đổi chỗ ngồi trong cảnh 3D (toán ở seatWalk.ts, trạng thái ở game/seatWalk.ts):
 * - `SeatWalkDirector`: thấy đổi chỗ thì xin diễn (máy yếu, giảm chuyển động thì thôi, nhảy thẳng như trước); đóng sơ đồ
 *   hồ thì bắt đầu; mỗi khung hình tính chỗ người chơi, camera, đò, sương rồi ghi vào `WALK_RT` cho CameraRig (Scene3D),
 *   PlayerRig (people3d.tsx) và các nhóm đồ đọc.
 * - `WhileSeated`: nhóm đồ ẩn đi lúc người chơi ôm đồ đi (cần, dây, phao: cả lần đi; thùng đá, xô mồi, món ở quán: lúc
 *   đang ôm), để không có gì hiện sẵn ở chỗ mới trước khi người tới.
 *
 * Cảnh xoay cả hồ theo chỗ đang hiện (`APPLIED`, LakeWorld ghi lại mỗi lần đổi): mọi thứ ở đây tính trong hệ hồ rồi đổi
 * về hệ nhìn của chỗ đang hiện, nên lúc cảnh chuyển từ chỗ cũ sang chỗ mới (một lần, đầu lần đi) không giật hình.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import * as THREE from 'three'
import { fovFor } from '../../game/camera'
import { prefersReducedMotion, useCamView } from '../../game/cameraView'
import { useSeatWalk } from '../../game/seatWalk'
import { useGame } from '../../game/store'
import { locationOf } from '../../content'
import { seatOf } from '../../sim/seat'
import { BOAT, boatSpan, camAt, camFrom, type CamParams, camLift, camPos, camUp, type HudBands, overSeat, pointAt, type Route, seatRoute, type Timeline, topView, walkerAt, walkerScale, walkTimeline } from './seatWalk'
import { PLAYER_SPOT } from './people'
import { NEAR_BANK_Y, type SeatKind, seatPose, type Theme, toLake, toView } from './terrain'

/** Chỗ đang hiện: cảnh (LakeWorld) đang xoay theo chỗ ngồi này. */
export const APPLIED: { theme: Theme; kind: SeatKind } = { theme: 'fee_pond', kind: 'open' }

/** Kết quả mỗi khung hình (hệ nhìn của chỗ đang hiện). */
export const WALK_RT = {
  active: false,
  /** gót chân người chơi, hướng mặt (rotation.y), các trạng thái như Walker trong seatWalk.ts */
  pos: new THREE.Vector3(),
  yaw: 0,
  standing: false,
  carrying: false,
  swing: 0,
  boost: 1,
  boat: false,
  /** đồ ôm theo hiện dần (0..1) lúc vừa đứng dậy */
  pop: 1,
  cam: { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) },
  /** camera đang bay lên hay ở trên cao: góc nhìn rộng (zoom 1); hạ xuống thì về zoom của góc mặc định */
  wideZoom: false,
  /** CameraRig: về ngay góc mặc định (bỏ qua giữa chừng) */
  snap: false,
}

/** Phần màn hình thanh trên và thanh hành động che (App ghi --hud-bottom, --action-top lên khung app). */
function hudBands(height: number): HudBands {
  const app = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('[data-testid=app]') : null
  const px = (name: string) => parseFloat(app?.style.getPropertyValue(name) ?? '')
  const top = px('--hud-bottom')
  const action = px('--action-top')
  if (!(height > 0) || !Number.isFinite(top) || !Number.isFinite(action)) return { top: 0.1, bottom: 0.2 }
  return { top: Math.min(0.3, Math.max(0, top / height)), bottom: Math.min(0.45, Math.max(0, 1 - action / height)) }
}

const seatKindOf = (s: ReturnType<typeof useGame.getState>): SeatKind | null => (s.session ? seatOf(locationOf(s.session.locationId), s.player.seats[s.session.locationId]).kind : null)

/**
 * Lần đi đang diễn: để ngoài component, vì cây cảnh trong Canvas có thể bị dựng lại (model đang tải thì cả cây treo
 * chờ) mà lần đi vẫn phải chạy tiếp.
 */
const RUN: { current: Plan | null } = { current: null }

/**
 * Nghe đổi chỗ (store.changeSeat) suốt lúc Scene3D còn gắn: xin diễn, trừ máy yếu và giảm chuyển động (nhảy thẳng như
 * trước); đổi hồ, hết ca thì thôi. Gọi từ Scene3D (ngoài Canvas, gắn ngay), không từ trong Canvas: cây cảnh trong
 * Canvas chỉ gắn khi model tải xong, đổi chỗ lúc đó thì lỡ mất. Trả về hàm gỡ (thôi diễn luôn).
 */
export function watchSeatChanges(): () => void {
  const unsub = useGame.subscribe((s, p) => {
    const walk = useSeatWalk.getState()
    if (!s.session || !p.session || s.session.locationId !== p.session.locationId) {
      walk.reset()
      return
    }
    const a = seatKindOf(p)
    const b = seatKindOf(s)
    if (!a || !b || a === b) return
    if (s.prefs.quality === 'low' || prefersReducedMotion()) walk.reset()
    else walk.request(a, b)
  })
  return () => {
    unsub()
    RUN.current = null
    WALK_RT.active = false
    WALK_RT.snap = false
    useSeatWalk.getState().reset()
  }
}

type Plan = { boost: number; seq: number; skipSeq: number; route: Route; tl: Timeline; start: CamParams; top: CamParams; over0: CamParams; t0: number; boat: [number, number] | null }

const v = { a: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3() }
const toLake3 = (theme: Theme, kind: SeatKind, p: THREE.Vector3): [number, number, number] => {
  const [x, z] = toLake(seatPose(theme, kind), p.x, p.z)
  return [x, p.y, z]
}
const toView3 = (theme: Theme, kind: SeatKind, p: readonly [number, number, number], out: THREE.Vector3) => {
  const [x, z] = toView(seatPose(theme, kind), p[0], p[2])
  return out.set(x, p[1], z)
}

/**
 * `defaultCam`: góc camera mặc định lúc này (hệ nhìn), như CameraRig dùng; `fog`: sương gốc (đẩy xa ra theo độ cao
 * camera lúc nhìn từ trên trời, không thì cả hồ trắng xoá trong sương). `covered`: có bảng che cảnh (chờ đóng mới đi).
 */
export function SeatWalkDirector({
  theme,
  covered,
  fog,
  defaultCam,
}: {
  theme: Theme
  covered: boolean
  fog: { near: number; far: number }
  defaultCam: (out: { pos: THREE.Vector3; look: THREE.Vector3; zoom: number }) => void
}) {
  const { camera, scene, size } = useThree()
  const plan = RUN
  const pendingFor = useRef(0)
  const def = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), zoom: 1 })
  const boat = useRef<THREE.Group>(null)

  const end = (snap: boolean) => {
    plan.current = null
    WALK_RT.active = false
    WALK_RT.wideZoom = false
    WALK_RT.snap = snap
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = fog.near
      scene.fog.far = fog.far
    }
    if (boat.current) boat.current.visible = false
  }

  useFrame(({ clock }, delta) => {
    const walk = useSeatWalk.getState()
    const el = clock.elapsedTime
    if (plan.current && (walk.phase !== 'walking' || walk.seq !== plan.current.seq)) end(true)
    if (!plan.current && walk.phase === 'pending' && !covered) {
      if (walk.from && walk.to && APPLIED.kind === walk.from && APPLIED.theme === theme && walk.from !== walk.to) {
        // bắt đầu: camera từ đúng chỗ đang đứng (góc ngồi câu ở chỗ cũ, hay đang lơ lửng nếu vừa đổi chỗ lần nữa)
        const route = seatRoute(theme, walk.from, walk.to)
        const tl = walkTimeline(route.len)
        camera.getWorldDirection(v.d)
        const start = camFrom(toLake3(theme, walk.from, camera.position), toLake3(theme, walk.from, v.a.copy(camera.position).addScaledVector(v.d, 10)))
        const aspect = size.width / Math.max(1, size.height)
        const top = topView(route, aspect, fovFor(aspect), start.yaw, hudBands(size.height))
        const boost = walkerScale(camPos(top)[1] - top.target[1], fovFor(aspect), size.height)
        plan.current = { boost, seq: walk.seq, skipSeq: walk.skipSeq, route, tl, start, top, over0: overSeat(theme, walk.from, start.yaw), t0: el, boat: boatSpan(route) }
        pendingFor.current = 0
        WALK_RT.snap = false
        useCamView.getState().setMode('default')
        walk.begin()
      } else {
        // không bắt đầu được (vd. cảnh chưa kịp dựng lại): đừng để nút quăng bị chặn mãi, nhảy thẳng như trước
        pendingFor.current += delta
        if (pendingFor.current > 1.5) {
          pendingFor.current = 0
          walk.reset()
        }
      }
    }
    const p = plan.current
    if (!p) return
    let t = el - p.t0
    // chụp ảnh kiểm (Playwright): globalThis.__canThuWalkHold = số giây thì đứng hình ở đúng lúc đó
    const hold = (globalThis as { __canThuWalkHold?: unknown }).__canThuWalkHold
    if (typeof hold === 'number') {
      t = Math.min(hold, p.tl.total - 1e-3)
      p.t0 = el - t
    }
    if (walk.skipSeq !== p.skipSeq) t = p.tl.total
    if (t >= p.tl.total) {
      const skipped = walk.skipSeq !== p.skipSeq
      end(skipped)
      walk.finish()
      return
    }
    const kind = APPLIED.kind
    const pose = seatPose(theme, kind)
    // người chơi
    const w = walkerAt(p.route, p.tl, t, p.boost)
    const [x, z] = toView(pose, w.x, w.z)
    WALK_RT.active = true
    WALK_RT.pos.set(x, w.y, z)
    WALK_RT.yaw = w.yaw - pose.ry
    WALK_RT.standing = w.standing
    WALK_RT.carrying = w.carrying
    WALK_RT.swing = w.swing
    WALK_RT.boost = w.boost
    WALK_RT.boat = w.boat
    WALK_RT.pop = Math.min(1, t / 0.3)
    // camera: hạ về góc mặc định ở chỗ mới (đọc lại mỗi khung hình)
    defaultCam(def.current)
    const endCam = camFrom(toLake3(theme, kind, def.current.pos), toLake3(theme, kind, def.current.look))
    const c = camAt(p.tl, t, p.start, p.top, endCam, p.over0, overSeat(theme, p.route.to, endCam.yaw))
    toView3(theme, kind, camPos(c), WALK_RT.cam.pos)
    toView3(theme, kind, c.target, WALK_RT.cam.look)
    {
      // hướng lên của khung hình: đổi từ hệ hồ sang hệ nhìn (chỉ xoay quanh trục đứng)
      const [ux, uy, uz] = camUp(c)
      const cs = Math.cos(pose.ry)
      const sn = Math.sin(pose.ry)
      WALK_RT.cam.up.set(ux * cs - uz * sn, uy, ux * sn + uz * cs)
    }
    const lift = camLift(p.tl, t)
    WALK_RT.wideZoom = lift.phase === 'up' || lift.phase === 'top'
    // sương: đẩy ra xa theo quãng camera đã bay lên
    if (scene.fog instanceof THREE.Fog) {
      const k = lift.phase === 'top' ? 1 : lift.phase === 'up' ? lift.u : lift.phase === 'down' ? 1 - lift.u : 0
      const extra = k * p.top.dist
      scene.fog.near = fog.near + extra
      scene.fog.far = fog.far + extra
    }
    // đò (bến sông, sang bờ bên kia): đậu ở bậc câu cũ, chở người qua sông, đậu lại ở bậc câu mới
    const g = boat.current
    if (g) {
      g.visible = !!p.boat && w.stage === 'walk'
      if (g.visible && p.boat) {
        const [s0, s1] = p.boat
        const s = Math.min(s1, Math.max(s0, w.s))
        const at = pointAt(p.route, s)
        const ahead = pointAt(p.route, Math.min(s1, Math.max(s0 + 0.3, s + 0.3)))
        const back = pointAt(p.route, Math.max(s0, Math.min(s1 - 0.3, s - 0.3)))
        const [bx, bz] = toView(pose, at.x, at.z)
        // đò phóng to theo người (người đứng trên đò cũng đang phóng to cho dễ thấy)
        g.scale.setScalar(w.boost)
        g.position.set(bx, BOAT.deckY - 0.1 * w.boost, bz)
        g.rotation.y = Math.atan2(ahead.x - back.x, ahead.z - back.z) - pose.ry
      }
    }
  })

  return (
    <group ref={boat} visible={false}>
      {/* đò nan: lòng đò, hai mạn, mũi lái nhọn, một tấm ván ngồi; dựng bằng khối */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[BOAT.w * 0.8, 0.12, BOAT.len * 0.82]} />
        <meshStandardMaterial color="#5d4630" flatShading />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * BOAT.w) / 2, 0.1, 0]}>
          <boxGeometry args={[0.06, 0.16, BOAT.len * 0.86]} />
          <meshStandardMaterial color="#6f5638" flatShading />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} position={[0, 0.08, (s * BOAT.len) / 2 - s * 0.06]} rotation={[0, Math.PI / 4, 0]}>
          <boxGeometry args={[BOAT.w * 0.5, 0.14, BOAT.w * 0.5]} />
          <meshStandardMaterial color="#5d4630" flatShading />
        </mesh>
      ))}
      <mesh position={[0, 0.13, -BOAT.len * 0.22]}>
        <boxGeometry args={[BOAT.w * 0.9, 0.04, 0.22]} />
        <meshStandardMaterial color="#8a6a44" flatShading />
      </mesh>
    </group>
  )
}

/** Đồ bày ra ghế mới hiện dần trong chừng này giây (to dần từ chỗ người ngồi) */
const SET_OUT_S = 0.35

/**
 * Đồ của chỗ ngồi người chơi (hệ nhìn): ẩn lúc người chơi ôm đồ đi đổi chỗ. `gear`: cần, dây, phao, cá (ẩn cả lần
 * đi; trên tay người chơi có cần rút gọn thay); không thì thùng đá, xô mồi, ô dù, món ở quán, đèn lồng: rời ghế cũ
 * lúc người đứng dậy, tới nơi thì bày ra ghế mới (to dần từ chỗ người ngồi, SET_OUT_S).
 */
export function WhileSeated({ gear = false, children }: { gear?: boolean; children: ReactNode }) {
  const outer = useRef<THREE.Group>(null)
  const shownAt = useRef<number | null>(0)
  useFrame(({ clock }) => {
    const g = outer.current
    if (!g) return
    const hidden = WALK_RT.active && (gear || WALK_RT.carrying)
    g.visible = !hidden
    if (gear) return
    if (hidden) {
      shownAt.current = null
      g.scale.setScalar(1)
      return
    }
    if (shownAt.current === null) shownAt.current = clock.elapsedTime
    const u = Math.min(1, (clock.elapsedTime - shownAt.current) / SET_OUT_S)
    g.scale.setScalar(u >= 1 ? 1 : Math.max(0.01, u * u * (3 - 2 * u)))
  })
  return (
    <group ref={outer} position={[PLAYER_SPOT[0], NEAR_BANK_Y, PLAYER_SPOT[1]]}>
      <group position={[-PLAYER_SPOT[0], -NEAR_BANK_Y, -PLAYER_SPOT[1]]}>{children}</group>
    </group>
  )
}
