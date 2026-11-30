/**
 * Dựng phông xa (scene3d/backdrop.ts) thành vài mesh gộp cho Scene3D: một mesh cho mọi khối (nhà, cây, núi…),
 * một cho mây, một cho mặt đất nối dài, một cho dây điện, một cho sông chảy tiếp. Mỗi tam giác một pháp tuyến
 * (low-poly, phẳng mặt) và một màu. Ánh sáng, sương phủ trong shader theo bảng màu trời (skyPalette), đổi giờ hay
 * thời tiết chỉ đổi uniform, không dựng lại hình.
 */
import * as THREE from 'three'
import { type Backdrop, type Cloud, type Part, SHEET_Y, WORLD_R } from './backdrop'
import { LAND_BOTTOM } from './terrain'

type V = readonly [number, number, number]

/** Gom tam giác: vị trí, pháp tuyến mặt, màu. */
class Builder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  private c = new THREE.Color()
  tri(a: V, b: V, d: V, colour: THREE.Color) {
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = d[0] - a[0]
    const vy = d[1] - a[1]
    const vz = d[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const n = Math.hypot(nx, ny, nz) || 1
    nx /= n
    ny /= n
    nz /= n
    for (const p of [a, b, d]) {
      this.pos.push(p[0], p[1], p[2])
      this.nor.push(nx, ny, nz)
      this.col.push(colour.r, colour.g, colour.b)
    }
  }
  quad(a: V, b: V, d: V, e: V, colour: THREE.Color, flip = false) {
    if (flip) {
      this.tri(a, b, e, colour)
      this.tri(b, d, e, colour)
    } else {
      this.tri(a, b, d, colour)
      this.tri(a, d, e, colour)
    }
  }
  /** Thêm một hình của three (đã biến đổi bằng m), cả hình một màu, mỗi mặt một sắc hơi khác cho rõ khối. */
  shape(g: THREE.BufferGeometry, m: THREE.Matrix4, hex: string, vary = 0.08) {
    const flat = g.index ? g.toNonIndexed() : g
    flat.applyMatrix4(m)
    const p = flat.attributes.position!
    const base = new THREE.Color(hex)
    for (let i = 0; i < p.count; i += 3) {
      const k = 1 - vary / 2 + vary * hash(i + p.getX(i) * 7.3)
      this.c.copy(base).multiplyScalar(k)
      this.tri([p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)], [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)], this.c)
    }
    flat.dispose()
    if (flat !== g) g.dispose()
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

// hình mẫu dùng lại (không dispose: dùng chung cho mọi lần dựng)
const ICO = new THREE.IcosahedronGeometry(1, 0)
const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const sc = new THREE.Vector3()
const tr = new THREE.Vector3()
const compose = (x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => m4.compose(tr.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc.set(sx, sy, sz))

function roof(b: Builder, p: Extract<Part, { k: 'roof' }>) {
  const col = new THREE.Color(p.c)
  const dark = col.clone().multiplyScalar(0.82)
  const w = p.w / 2
  const d = p.d / 2
  // nóc chạy dọc cạnh dài; mái bốn mái thì nóc ngắn lại (bằng cạnh dài trừ cạnh ngắn)
  const alongX = p.w >= p.d
  const half = alongX ? (p.style === 'hip' ? Math.max(0, w - d) : w) : p.style === 'hip' ? Math.max(0, d - w) : d
  const cos = Math.cos(p.ry)
  const sin = Math.sin(p.ry)
  const at = (lx: number, ly: number, lz: number): V => [p.x + lx * cos + lz * sin, p.y + ly, p.z - lx * sin + lz * cos]
  const c00 = at(-w, 0, -d)
  const c10 = at(w, 0, -d)
  const c11 = at(w, 0, d)
  const c01 = at(-w, 0, d)
  if (alongX) {
    const r0 = at(-half, p.h, 0)
    const r1 = at(half, p.h, 0)
    b.quad(c00, c10, r1, r0, col)
    b.quad(c11, c01, r0, r1, dark)
    b.tri(c01, c00, r0, dark)
    b.tri(c10, c11, r1, col)
  } else {
    const r0 = at(0, p.h, -half)
    const r1 = at(0, p.h, half)
    b.quad(c10, c11, r1, r0, col)
    b.quad(c01, c00, r0, r1, dark)
    b.tri(c00, c10, r0, col)
    b.tri(c11, c01, r1, dark)
  }
}

function ridge(b: Builder, p: Extract<Part, { k: 'ridge' }>) {
  const low = new THREE.Color(p.low)
  const high = new THREE.Color(p.high)
  const maxH = Math.max(...p.top.map((t) => t[2])) - SHEET_Y
  const c = new THREE.Color()
  const foot = SHEET_Y - 0.5
  const n = p.top.length
  const tone = (ys: number[], i: number) => {
    const f = Math.min(1, Math.max(0, (ys.reduce((s, y) => s + y, 0) / ys.length - SHEET_Y) / maxH))
    return c.copy(low).lerp(high, f * f).multiplyScalar(0.94 + 0.12 * hash(i * 3.1))
  }
  for (let i = 0; i < (p.closed ? n : n - 1); i++) {
    const j = (i + 1) % n
    const A = [p.inner[i]![0], foot, p.inner[i]![1]] as const
    const B = [p.inner[j]![0], foot, p.inner[j]![1]] as const
    const M0 = [p.mid[i]![0], p.mid[i]![2], p.mid[i]![1]] as const
    const M1 = [p.mid[j]![0], p.mid[j]![2], p.mid[j]![1]] as const
    const T0 = [p.top[i]![0], p.top[i]![2], p.top[i]![1]] as const
    const T1 = [p.top[j]![0], p.top[j]![2], p.top[j]![1]] as const
    const O0 = [p.outer[i]![0], foot, p.outer[i]![1]] as const
    const O1 = [p.outer[j]![0], foot, p.outer[j]![1]] as const
    const flip = i % 2 === 1
    b.quad(A, B, M1, M0, tone([foot, M0[1], M1[1]], i), flip)
    b.quad(M0, M1, T1, T0, tone([M0[1], T0[1], T1[1]], i + 0.5), !flip)
    b.quad(T0, T1, O1, O0, tone([T0[1], foot, foot], i + 0.7).multiplyScalar(0.92), flip)
  }
  if (p.closed) return
  // dải đứt đoạn (sông chảy qua): bịt hai đầu bằng lát cắt chân trong – sườn – đỉnh – chân ngoài
  for (const i of [0, n - 1]) {
    const A = [p.inner[i]![0], foot, p.inner[i]![1]] as const
    const M = [p.mid[i]![0], p.mid[i]![2], p.mid[i]![1]] as const
    const T = [p.top[i]![0], p.top[i]![2], p.top[i]![1]] as const
    const O = [p.outer[i]![0], foot, p.outer[i]![1]] as const
    const col = tone([foot, M[1], T[1]], i + 0.3)
    b.tri(A, M, O, col)
    b.tri(M, T, O, col)
  }
}

/** Mọi khối của phông xa thành một hình (màu gốc trong thuộc tính color). */
export function backdropGeometry(bd: Backdrop): THREE.BufferGeometry {
  const b = new Builder()
  const c = new THREE.Color()
  for (const p of bd.parts) {
    switch (p.k) {
      case 'ridge':
        ridge(b, p)
        break
      case 'roof':
        roof(b, p)
        break
      case 'box': {
        const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
        b.shape(g, compose(p.x, p.y, p.z, p.ry, p.w, p.h, p.d), p.c, 0.1)
        break
      }
      case 'blob':
        b.shape(ICO.clone(), compose(p.x, p.y, p.z, p.ry, p.r * p.sx, p.r * p.sy, p.r), p.c, 0.16)
        break
      case 'cone':
        // nghiêng: quay quanh trục đứng theo ry rồi ngả ra ngoài `lean` (thứ tự YXZ)
        e.order = 'YXZ'
        b.shape(new THREE.ConeGeometry(1, 1, p.lean ? 5 : 7, 1).translate(0, 0.5, 0), compose(p.x, p.y, p.z, p.ry ?? hash(p.x) * 3, p.r, p.h, p.r, p.lean ?? 0), p.c, 0.14)
        e.order = 'XYZ'
        break
      case 'cyl': {
        const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1)
        if (!p.ax) g.translate(0, 0.5, 0)
        b.shape(g, compose(p.x, p.y, p.z, 0, p.r, p.h, p.r, p.ax === 'z' ? Math.PI / 2 : 0, p.ax === 'x' ? Math.PI / 2 : 0), p.c, 0.06)
        break
      }
      case 'patch': {
        c.set(p.c)
        const [a, ...rest] = p.pts.map(([x, z]) => [x, p.y, z] as const)
        for (let i = 0; i + 1 < rest.length; i++) b.tri(a!, rest[i]!, rest[i + 1]!, c)
        break
      }
      case 'streak': {
        c.set(p.c)
        for (let i = 0; i + 1 < p.pts.length; i++) {
          const [ax, ay, az] = p.pts[i]!
          const [bx, by, bz] = p.pts[i + 1]!
          // bề ngang của dải nằm ngang, vuông góc hướng chảy
          let sx = -(bz - az)
          let sz = bx - ax
          const n = Math.hypot(sx, sz) || 1
          sx = (sx / n) * (p.w / 2)
          sz = (sz / n) * (p.w / 2)
          b.quad([ax - sx, ay, az - sz], [ax + sx, ay, az + sz], [bx + sx, by, bz + sz], [bx - sx, by, bz - sz], c)
        }
        break
      }
    }
  }
  return b.build()
}

/** Mây: mỗi cụm vài khối hai mươi mặt dẹt, cùng một màu (màu mây nhân trong shader). */
export function cloudGeometry(clouds: Cloud[]): THREE.BufferGeometry {
  const b = new Builder()
  for (const cl of clouds) for (const p of cl.puffs) b.shape(ICO.clone(), compose(p.x, p.y, p.z, hash(p.x) * 3, p.r * p.sx, p.r * p.sy, p.r), '#ffffff', 0.12)
  return b.build()
}

/**
 * Mặt đất nối dài: đĩa bán kính WORLD_R có lỗ đúng bằng khu chơi (và lòng sông chảy tiếp), thêm vách đất dọc mép
 * lỗ cho khỏi hở (bờ sông chảy tiếp). Toạ độ thế giới; màu theo thuộc tính color (mặt: đất, vách: đất bùn).
 */
export function sheetGeometry(hole: Backdrop['hole'], ground: string, bank: string): THREE.BufferGeometry {
  const outer = new THREE.Shape()
  const N = 64
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2
    // vẽ trên mặt phẳng (x, -z) rồi xoay nằm xuống như khối đất ở Scene3D
    const x = Math.cos(a) * WORLD_R
    const z = -19 + Math.sin(a) * WORLD_R
    if (i === 0) outer.moveTo(x, -z)
    else outer.lineTo(x, -z)
  }
  outer.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))))
  const top = new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2).translate(0, SHEET_Y, 0)
  const b = new Builder()
  b.shape(top, new THREE.Matrix4(), ground, 0)
  const c = new THREE.Color(bank)
  for (let i = 0, j = hole.length - 1; i < hole.length; j = i++) {
    const [ax, az] = hole[j]!
    const [bx, bz] = hole[i]!
    b.quad([ax, SHEET_Y, az], [bx, SHEET_Y, bz], [bx, LAND_BOTTOM, bz], [ax, LAND_BOTTOM, az], c)
  }
  return b.build()
}

/** Sông chảy tiếp: các đa giác nằm ở mặt nước (dùng chung shader nước với hồ). */
export function reachGeometry(water: Backdrop['water']): THREE.BufferGeometry | null {
  if (!water.length) return null
  const shapes = water.map((poly) => new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z))))
  // để toạ độ "position" của shader nước giống mặt hồ (mặt phẳng nằm trong x–y trước khi xoay): không xoay ở đây
  return new THREE.ShapeGeometry(shapes)
}

/** Dây điện: đoạn thẳng nối các điểm của mỗi dây. */
export function wireGeometry(wires: Backdrop['wires']): THREE.BufferGeometry | null {
  if (!wires.length) return null
  const pts: number[] = []
  for (const w of wires)
    for (let i = 0; i + 1 < w.length; i++) {
      pts.push(...w[i]!, ...w[i + 1]!)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}

// ---------------------------------------------------------------- shader

/** Uniform chung của phông xa và mây (Scene3D cập nhật theo skyPalette). */
export function backdropUniforms() {
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSun: { value: new THREE.Color('#ffffff') },
    uAmb: { value: new THREE.Color('#888888') },
    uFog: { value: new THREE.Color('#dfe9ee') },
    uFogNear: { value: 25 },
    uFogFar: { value: 260 },
    /** độ cao (m) mà từ đó trở lên sương mỏng hẳn: đỉnh núi nổi trên nền trời, chân núi chìm như mặt đất */
    uLift: { value: 120 },
    /** mây: màu nhân thêm */
    uTint: { value: new THREE.Color('#ffffff') },
  }
}
export type BackdropUniforms = ReturnType<typeof backdropUniforms>

const vert = /* glsl */ `
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vCol = color;
    vN = mat3(modelMatrix) * normal;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const frag = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uSun;
  uniform vec3 uAmb;
  uniform vec3 uFog;
  uniform vec3 uTint;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uLift;
  varying vec3 vCol;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec3 v = cameraPosition - vW;
    float d = length(v);
    vec3 n = normalize(vN);
    if (dot(n, v) < 0.0) n = -n;
    vec3 col = vCol * uTint * (uAmb + uSun * max(dot(n, uSunDir), 0.0));
    // sương như sương của cảnh (tuyến tính theo khoảng cách), mỏng dần lên cao
    float f = clamp((d - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
    f *= 1.0 - 0.55 * smoothstep(4.0, uLift, vW.y);
    gl_FragColor = vec4(mix(col, uFog, f), 1.0);
    #include <colorspace_fragment>
  }
`

export function backdropMaterial(u: BackdropUniforms) {
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, vertexColors: true, side: THREE.DoubleSide, fog: false })
}

const domeVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const domeFrag = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  uniform float uGlowAmt;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.55, up), 0.5));
    float s = max(dot(dir, uSunDir), 0.0);
    // quầng sáng quanh mặt trời và đĩa mặt trời (chỉ phía trên chân trời)
    col += uGlow * uGlowAmt * (0.35 * pow(s, 6.0) + 0.9 * smoothstep(0.9993, 0.9996, s)) * smoothstep(-0.02, 0.04, dir.y);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export function domeUniforms() {
  return {
    uZenith: { value: new THREE.Color('#5f9fd0') },
    uHorizon: { value: new THREE.Color('#dfe9ee') },
    uGlow: { value: new THREE.Color('#ffffff') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uGlowAmt: { value: 0 },
  }
}
export type DomeUniforms = ReturnType<typeof domeUniforms>

/** Vòm trời: mặt cầu quay mặt vào trong, đi theo camera, vẽ trước mọi thứ, không ghi độ sâu. */
export function domeMaterial(u: DomeUniforms) {
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: domeVert, fragmentShader: domeFrag, side: THREE.BackSide, depthWrite: false, fog: false })
}
