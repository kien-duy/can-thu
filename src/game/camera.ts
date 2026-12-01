/**
 * Góc nhìn dọc (độ) của camera 3D theo tỉ lệ khung (rộng / cao). Màn ngang giữ 50°; điện thoại cầm dọc thì mở rộng
 * dần tới 66°, để bề ngang vẫn thấy cả phao lẫn ngọn cần (fov của three là góc dọc, khung hẹp thì góc ngang co rất nhanh).
 */
export function fovFor(aspect: number): number {
  if (!(aspect > 0) || aspect >= 1) return 50
  return Math.min(66, 50 + (1 - aspect) * 30)
}

// ---------------------------------------------------------------- xoay camera quanh người câu

/**
 * Camera xoay quanh người câu (ngoài trận kéo): toạ độ cầu quanh tâm ORBIT_PIVOT.
 * yaw: góc quanh trục đứng, 0 là sau lưng người câu (+z, phía bờ), π là trước mặt (phía hồ), dương về phía +x
 * (bên tay phải người câu); pitch: góc ngẩng so với mặt phẳng ngang qua tâm; radius: khoảng cách tới tâm (m).
 * Hàm thuần, không dùng three, để test được.
 */
export interface Orbit {
  yaw: number
  pitch: number
  radius: number
}

export type Vec3 = readonly [number, number, number]

/**
 * Tâm xoay: giữa thân người câu đang ngồi. Người ngồi ở (0,04; 0,2; 1,5) (bờ gần cao 0,2 m; PLAYER_SPOT trong
 * scene3d/people.ts), hông lùi về sau ~0,2 m, lưng cúi về trước, đầu đội nón cao ~1,3 m.
 */
export const ORBIT_PIVOT: Vec3 = [0.08, 0.65, 1.6]
/** Đầu (dưới nón): camera gần hơn chừng này là đang ở chỗ mắt người câu (góc ngồi câu), không vẽ thân. */
export const ANGLER_HEAD: Vec3 = [0.04, 1.05, 1.54]
export const FIRST_PERSON_M = 1.4

/**
 * Giới hạn: gần nhất 1,9 m (không chui vào người, ghế; vẫn xa đầu hơn FIRST_PERSON_M nên thân không biến mất), xa nhất 12 m (vẫn còn trên bờ, góc rộng cách ~10 m);
 * ngẩng ít nhất ~6° nên camera luôn cao hơn tâm (0,7 m), tức là trên bờ (0,2 m) và mặt nước (0 m); cao nhất ~77°.
 */
export const ORBIT_LIMITS = { minRadius: 1.9, maxRadius: 12, minPitch: 0.1, maxPitch: 1.35 } as const

const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Đưa góc về (-π, π]. */
export function wrapAngle(a: number): number {
  const w = (((a + Math.PI) % TAU) + TAU) % TAU - Math.PI
  return w === -Math.PI ? Math.PI : w
}

/** Giữ góc xoay trong giới hạn (dùng cho đích người chơi kéo tới, không dùng cho đường quay về góc mặc định). */
export function clampOrbit(o: Orbit): Orbit {
  const L = ORBIT_LIMITS
  return {
    yaw: wrapAngle(Number.isFinite(o.yaw) ? o.yaw : 0),
    pitch: clamp(Number.isFinite(o.pitch) ? o.pitch : L.minPitch, L.minPitch, L.maxPitch),
    radius: clamp(Number.isFinite(o.radius) ? o.radius : L.minRadius, L.minRadius, L.maxRadius),
  }
}

/** Vị trí camera (thế giới) từ toạ độ cầu. */
export function orbitPosition(o: Orbit, pivot: Vec3 = ORBIT_PIVOT): Vec3 {
  const h = o.radius * Math.cos(o.pitch)
  return [pivot[0] + h * Math.sin(o.yaw), pivot[1] + o.radius * Math.sin(o.pitch), pivot[2] + h * Math.cos(o.yaw)]
}

/** Ngược lại: toạ độ cầu của một vị trí camera (không kẹp giới hạn). */
export function orbitFrom(pos: Vec3, pivot: Vec3 = ORBIT_PIVOT): Orbit {
  const dx = pos[0] - pivot[0]
  const dy = pos[1] - pivot[1]
  const dz = pos[2] - pivot[2]
  const radius = Math.hypot(dx, dy, dz)
  if (radius < 1e-6) return { yaw: 0, pitch: 0, radius: 0 }
  return { yaw: Math.atan2(dx, dz), pitch: Math.asin(clamp(dy / radius, -1, 1)), radius }
}

/**
 * Điểm camera nhìn vào: lệch từ tâm về phía giữa cần (LOOK_LEAN) để khung hình chứa cả người lẫn cần chĩa ra hồ,
 * và thấp hơn một chút (tỉ lệ theo khoảng cách) để người câu nằm ở phần trên–giữa khung hình, không chui xuống
 * sau thanh hành động và lời gợi ý ở mép dưới.
 */
export const ROD_MID: Vec3 = [0.35, 1.0, 0.4]
export const LOOK_LEAN = 0.4
export const LOOK_DROP = 0.1
export function orbitLook(o: Orbit, pivot: Vec3 = ORBIT_PIVOT): Vec3 {
  const w = LOOK_LEAN
  return [pivot[0] + w * (ROD_MID[0] - pivot[0]), pivot[1] - o.radius * LOOK_DROP + w * (ROD_MID[1] - pivot[1]), pivot[2] + w * (ROD_MID[2] - pivot[2])]
}

/**
 * Góc "Xem người câu": 3/4 phía trước bên phải người câu (bên tay cầm cần; bên trái có tán cây ở chỗ ngồi bóng mát),
 * hơi cao hơn đầu. Khung hẹp (điện thoại dọc) thì xoay về gần chính diện hơn (cần chĩa về phía camera, ngắn lại trên
 * màn hình) và lùi xa hơn, để bề ngang vẫn chứa cả người, ghế, nón lẫn cần.
 */
export const ANGLER_PRESET = { wide: { side: 0.7, radius: 5.5 }, narrow: { side: 0.25, radius: 5.5 }, pitch: 0.28 } as const
export function anglerPreset(aspect: number): Orbit {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1
  const t = clamp((1.2 - a) / 0.7, 0, 1) // 0: màn ngang, 1: điện thoại dọc
  const P = ANGLER_PRESET
  return clampOrbit({ yaw: Math.PI - (P.wide.side + (P.narrow.side - P.wide.side) * t), pitch: P.pitch, radius: P.wide.radius + (P.narrow.radius - P.wide.radius) * t })
}

/** Rê chuột, ngón tay: ngang thì xoay quanh người câu, dọc thì ngẩng lên/cúi xuống. Cả chiều cao khung = nửa vòng. */
export function dragOrbit(o: Orbit, dxPx: number, dyPx: number, heightPx: number): Orbit {
  const k = Math.PI / Math.max(1, heightPx)
  return clampOrbit({ yaw: o.yaw - dxPx * k, pitch: o.pitch + dyPx * k, radius: o.radius })
}

/** Lăn chuột, véo hai ngón: factor > 1 là lùi ra xa. */
export function zoomOrbit(o: Orbit, factor: number): Orbit {
  return clampOrbit({ ...o, radius: o.radius * (factor > 0 && Number.isFinite(factor) ? factor : 1) })
}

/** Trượt dần từ cur về goal (k trong 0..1 mỗi khung hình); yaw đi đường ngắn nhất quanh vòng tròn. */
export function approach(cur: Orbit, goal: Orbit, k: number): Orbit {
  const t = clamp(k, 0, 1)
  return {
    yaw: wrapAngle(cur.yaw + wrapAngle(goal.yaw - cur.yaw) * t),
    pitch: cur.pitch + (goal.pitch - cur.pitch) * t,
    radius: cur.radius + (goal.radius - cur.radius) * t,
  }
}

/** Đã tới gần đích (đủ để thay bằng đúng đích mà mắt không thấy nhảy). */
export function settled(a: Orbit, b: Orbit, eps = 0.01): boolean {
  return Math.abs(wrapAngle(a.yaw - b.yaw)) < eps && Math.abs(a.pitch - b.pitch) < eps && Math.abs(a.radius - b.radius) < eps * 2
}

/**
 * Có vẽ thân người chơi không: camera không ở chỗ mắt người câu (góc ngồi câu chính là mắt người chơi, thân nằm
 * ngay dưới camera) và thân nằm trong khung hình (`inView`, do cảnh 3D tính bằng frustum).
 */
export function seesAngler(cam: Vec3, inView: boolean): boolean {
  if (!inView) return false
  return Math.hypot(cam[0] - ANGLER_HEAD[0], cam[1] - ANGLER_HEAD[1], cam[2] - ANGLER_HEAD[2]) > FIRST_PERSON_M
}

/** Pha cho phép xoay camera: ngoài lúc quăng (đang lấy đà) và trận kéo (rê để dòng cần, phím A/D phải chạy như cũ). */
export function orbitAllowed(phase: string): boolean {
  return phase === 'ready' || phase === 'sinking' || phase === 'waiting' || phase === 'result'
}

/**
 * Góc mặc định có dùng góc rộng không: người chơi bật góc rộng thì dùng, trừ lúc kéo cá. Ở góc rộng cây cần nằm khuất
 * sau thanh hành động và bảng kéo cá, nên trong trận kéo camera về góc ngồi câu (thấy cần nghiêng, cần gãy, cá);
 * hết trận thì quay lại góc rộng.
 */
export function wideView(wide: boolean, phase: string): boolean {
  return wide && phase !== 'fighting' && phase !== 'landable'
}
