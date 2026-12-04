import { type ReactElement, useId } from 'react'
import type { WeatherLook } from '../../game/crossSection'
import { type LocTheme, THEMES } from '../../content'
import { artLook, type ArtLook } from './look'

type Pt = readonly [x: number, y: number]
/** Phần trời và ánh sáng riêng từng cảnh: màu trời ngày nắng, chỗ mặt trời / trăng, mây, đèn, vệt trăng trên nước. */
interface SkySpec {
  day: readonly [string, string]
  sun: { at: Pt; r: number; fill: string; opacity?: number }
  lowSun: Pt
  moon: Pt
  clouds: readonly (readonly [x: number, y: number, s: number])[]
  lamps: readonly Pt[]
  /** Vệt trăng trên mặt nước: x giữa, các y từ gần chân trời ra. */
  glint: { x: number; ys: readonly number[] }
}

const SKY: Record<LocTheme, SkySpec> = {
  fee_pond: {
    day: ['#8fc3d6', '#d9ecef'],
    sun: { at: [200, 24], r: 10, fill: '#f7d27a' },
    lowSun: [206, 50],
    moon: [190, 22],
    clouds: [
      [30, 16, 1],
      [130, 28, 0.7],
    ],
    lamps: [
      [32, 72],
      [198, 72],
    ],
    glint: { x: 172, ys: [88, 94, 102, 112] },
  },
  river: {
    day: ['#f2c987', '#f6e6c4'],
    sun: { at: [56, 30], r: 11, fill: '#f9e2a4' },
    lowSun: [118, 54],
    moon: [150, 22],
    clouds: [
      [110, 14, 0.85],
      [176, 30, 0.6],
    ],
    lamps: [
      [92, 56],
      [100, 57],
      [160, 54],
    ],
    glint: { x: 150, ys: [70, 74, 79] },
  },
  mountain: {
    day: ['#b9cfd8', '#f2dcc8'],
    sun: { at: [170, 40], r: 9, fill: '#fbe3c4', opacity: 0.9 },
    lowSun: [118, 56],
    moon: [104, 18],
    clouds: [
      [30, 12, 0.7],
      [150, 8, 0.6],
    ],
    lamps: [[129, 89]],
    glint: { x: 100, ys: [90, 97, 106, 118] },
  },
  lotus: {
    day: ['#9fcad6', '#e6f0e4'],
    sun: { at: [52, 26], r: 10, fill: '#f7d27a' },
    lowSun: [150, 52],
    moon: [62, 20],
    clouds: [
      [120, 14, 0.9],
      [196, 26, 0.6],
    ],
    lamps: [
      [206, 70],
      [30, 74],
    ],
    glint: { x: 70, ys: [86, 92, 100, 110] },
  },
  quarry: {
    day: ['#a9bcc4', '#e4e0d6'],
    sun: { at: [196, 22], r: 8, fill: '#fbe8c4', opacity: 0.9 },
    lowSun: [120, 44],
    moon: [180, 16],
    clouds: [
      [20, 10, 0.8],
      [110, 6, 0.6],
    ],
    lamps: [[52, 70]],
    glint: { x: 150, ys: [84, 92, 102, 116] },
  },
  amazon: {
    day: ['#a7c4b8', '#e8ead2'],
    sun: { at: [128, 22], r: 9, fill: '#fbe6b0', opacity: 0.9 },
    lowSun: [124, 50],
    moon: [132, 18],
    clouds: [
      [96, 12, 0.8],
      [150, 26, 0.6],
    ],
    lamps: [[200, 104]],
    glint: { x: 126, ys: [76, 82, 90, 100] },
  },
}

const STARS: readonly Pt[] = [
  [14, 10],
  [36, 24],
  [58, 8],
  [80, 30],
  [96, 12],
  [124, 26],
  [138, 8],
  [162, 34],
  [176, 12],
  [212, 30],
  [228, 10],
  [8, 38],
  [70, 42],
  [230, 44],
]

/** Mây thêm khi trời u ám, mưa: trời kín hơn ngày nắng. */
const MORE_CLOUDS = [
  [70, 4, 1.1],
  [186, 10, 1],
  [-6, 26, 0.9],
] as const

/**
 * Ảnh bìa từng chỗ câu ở màn "Hôm nay câu ở đâu?": tranh SVG phẳng, low-poly, cùng bảng màu với cảnh 3D.
 * Trời, ánh sáng và mưa theo giờ và thời tiết hiện tại của hồ (`artLook`, cùng nguồn với thanh trạng thái);
 * phong cảnh vẽ một lần, phủ bộ lọc màu cho chiều tà, đêm, trời u ám.
 * Các phần có lớp `art-anim-*` (mây trôi, nước gợn, phao nhấp nhô, sương bay, tre đưa, mưa rơi) chỉ chạy khi rê chuột
 * hoặc focus vào thẻ (xem khối `.art-` trong app.css), tắt hẳn khi người chơi chọn giảm chuyển động.
 */
export function LocationArt({ theme, label, hour = 9, weather = 'sunny' }: { theme: string; label?: string; hour?: number; weather?: WeatherLook }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const }
  const look = artLook(hour, weather)
  const id = `art-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const key: LocTheme = (THEMES as readonly string[]).includes(theme) ? (theme as LocTheme) : 'fee_pond'
  const spec = SKY[key]
  const g = look.grade
  const sky = look.sky ?? spec.day
  const clouds = look.weather === 'fair' ? spec.clouds : [...spec.clouds, ...MORE_CLOUDS]
  return (
    <svg
      viewBox="0 0 240 140"
      preserveAspectRatio="xMidYMid slice"
      className={`art-scene art-scene--${theme}`}
      data-art={theme}
      data-art-time={look.time}
      data-art-weather={look.weather}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#ffd88a" stopOpacity={0.75} />
          <stop offset="1" stopColor="#ffd88a" stopOpacity={0} />
        </radialGradient>
        {look.weather === 'fog' && (
          <filter id={`${id}-soft`} x="-20%" y="-100%" width="140%" height="300%">
            <feGaussianBlur stdDeviation="2.5" />
          </filter>
        )}
        {g && (
          <filter id={`${id}-grade`} colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values={String(g.sat)} />
            <feComponentTransfer>
              <feFuncR type="linear" slope={g.r[0]} intercept={g.r[1]} />
              <feFuncG type="linear" slope={g.g[0]} intercept={g.g[1]} />
              <feFuncB type="linear" slope={g.b[0]} intercept={g.b[1]} />
            </feComponentTransfer>
          </filter>
        )}
      </defs>
      <rect width="240" height="140" fill={`url(#${id}-sky)`} />
      {look.stars && (
        <g className="art-anim-twinkle" fill="#f6f1e7">
          {STARS.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 0.6 : 0.9} opacity={i % 2 ? 0.6 : 0.95} />
          ))}
        </g>
      )}
      <Orb look={look} spec={spec} />
      {look.cloud && clouds.map(([x, y, s], i) => <Cloud key={i} x={x} y={y} s={s} fill={look.cloud!} />)}
      <g filter={g ? `url(#${id}-grade)` : undefined}>{SCENE[key]()}</g>
      {look.weather === 'fog' && (
        <g className="art-anim-mist" fill={look.time === 'night' ? '#6b757b' : '#ffffff'} filter={`url(#${id}-soft)`}>
          <rect x="-30" y="50" width="170" height="10" rx="5" opacity={0.6} />
          <rect x="100" y="62" width="170" height="9" rx="4.5" opacity={0.55} />
          <rect x="-20" y="84" width="160" height="8" rx="4" opacity={0.45} />
          <rect x="120" y="102" width="150" height="7" rx="3.5" opacity={0.35} />
        </g>
      )}
      {look.orb === 'moon' && look.weather === 'fair' && (
        <g stroke="#f3ecd2" strokeLinecap="round" className="art-anim-shimmer">
          {spec.glint.ys.map((y, i) => (
            <line key={y} x1={spec.glint.x - 3 - i * 2} y1={y} x2={spec.glint.x + 3 + i * 2} y2={y} strokeWidth={0.9} opacity={0.75 - i * 0.12} />
          ))}
        </g>
      )}
      {look.lamps &&
        spec.lamps.map(([x, y], i) => (
          <g key={i}>
            <circle className="art-anim-flicker" cx={x} cy={y} r={key === 'river' ? 5 : 8} fill={`url(#${id}-glow)`} style={{ animationDelay: `${-i * 0.6}s` }} />
            {key === 'river' ? <rect x={x - 0.9} y={y - 0.9} width={1.8} height={1.8} fill="#ffcf6e" /> : <Lantern x={x} y={y} />}
          </g>
        ))}
      {look.rain > 0 && <Rain n={look.rain} night={look.time === 'night'} />}
    </svg>
  )
}

function Orb({ look, spec }: { look: ArtLook; spec: SkySpec }) {
  if (look.orb === 'sun') return <circle cx={spec.sun.at[0]} cy={spec.sun.at[1]} r={spec.sun.r} fill={spec.sun.fill} opacity={spec.sun.opacity} />
  if (look.orb === 'low-sun') {
    const [x, y] = spec.lowSun
    return (
      <g>
        <circle cx={x} cy={y} r={22} fill="#ffcf8a" opacity={0.35} />
        <circle cx={x} cy={y} r={12} fill="#f59a4f" />
      </g>
    )
  }
  if (look.orb === 'moon') {
    const [x, y] = spec.moon
    return (
      <g opacity={look.weather === 'fair' ? 1 : 0.4}>
        <circle cx={x} cy={y} r={14} fill="#f3ecd2" opacity={0.12} />
        <circle cx={x} cy={y} r={7.5} fill="#f3ecd2" />
        <circle cx={x + 2.5} cy={y - 1.5} r={1.6} fill="#ddd3b4" />
        <circle cx={x - 2.2} cy={y + 2.4} r={1.1} fill="#ddd3b4" />
      </g>
    )
  }
  return null
}

function Cloud({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: { top: string; base: string } }) {
  return (
    <g className="art-anim-cloud">
      <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill.top} opacity={0.92}>
        <polygon points="0,10 8,3 18,4 24,-2 34,2 40,10" />
        <polygon points="6,10 40,10 36,13 10,13" fill={fill.base} />
      </g>
    </g>
  )
}

/** Đèn lồng đỏ treo dưới mái chòi / mũi thuyền, thắp khi trời tối. */
function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x} y1={y - 3.5} x2={x} y2={y - 2} stroke="#3b2f25" strokeWidth={0.5} />
      <rect x={x - 1.6} y={y - 2} width={3.2} height={4} rx={1.2} fill="#e2602a" />
      <rect x={x - 0.9} y={y - 1.2} width={1.8} height={2.4} rx={0.6} fill="#ffd27a" />
    </g>
  )
}

/** Vệt mưa xiên: vị trí tất định (không ngẫu nhiên), hai lớp lệch nhau cho dày. */
function Rain({ n, night }: { n: number; night: boolean }) {
  const drops = Array.from({ length: n }, (_, i) => [(i * 53 + 17) % 250, (i * 29 + 7) % 130] as const)
  return (
    <g className="art-anim-rain" stroke={night ? '#9fb0ba' : '#eef3f5'} strokeWidth={0.8} strokeLinecap="round" opacity={night ? 0.5 : 0.7}>
      {drops.map(([x, y], i) => (
        <line key={i} x1={x} y1={y - 10} x2={x - 3} y2={y} />
      ))}
      {drops.map(([x, y], i) => (
        <line key={`b${i}`} x1={x - 14} y1={y + 6} x2={x - 17} y2={y + 16} opacity={0.6} />
      ))}
    </g>
  )
}

/** Phao câu đài: thân mảnh, đầu đỏ cam, kèm hai vòng gợn lan ra. */
function Float({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <ellipse className="art-anim-ripple" cx={x} cy={y + 1} rx={9} ry={2.4} fill="none" stroke="#ffffff" strokeWidth={0.9} opacity={0.7} />
      <ellipse className="art-anim-ripple art-anim-ripple--late" cx={x} cy={y + 1} rx={9} ry={2.4} fill="none" stroke="#ffffff" strokeWidth={0.9} opacity={0.7} />
      <g className="art-anim-bob">
        <rect x={x - 0.9} y={y - 12} width={1.8} height={6} fill="#c2410c" />
        <rect x={x - 0.9} y={y - 7} width={1.8} height={3} fill="#f6f1e7" />
        <polygon points={`${x - 2},${y - 4} ${x + 2},${y - 4} ${x + 1},${y + 1} ${x - 1},${y + 1}`} fill="#3f6b3a" />
      </g>
    </g>
  )
}

/** Hồ dịch vụ: ao vuông bờ xi măng, chòi câu mái lá, ô dù, ruộng lúa và luỹ tre xa. */
function FeePond() {
  return (
    <>
      {/* đồi và luỹ tre xa */}
      <polygon points="0,58 30,44 62,52 96,40 130,50 170,42 206,50 240,44 240,64 0,64" fill="#6d9a5a" />
      <polygon points="0,62 40,50 80,58 120,48 160,56 200,49 240,56 240,66 0,66" fill="#557f45" />
      {/* ruộng lúa: các dải xanh */}
      <polygon points="0,64 240,64 240,74 0,76" fill="#9cc26a" />
      <polygon points="0,70 240,68 240,72 0,74" fill="#b4d47e" />
      {/* bờ xi măng và ao */}
      <polygon points="12,78 228,78 240,140 0,140" fill="#c9c2b4" />
      <polygon points="22,82 218,82 230,140 10,140" fill="#2b6f86" />
      <polygon points="22,82 218,82 222,96 18,96" fill="#3a83a0" />
      <polygon points="40,104 120,100 150,112 60,118" fill="#1d5c73" opacity={0.5} />
      <g className="art-anim-shimmer" stroke="#d9ecef" strokeWidth={1} strokeLinecap="round" opacity={0.6}>
        <line x1="40" y1="92" x2="58" y2="92" />
        <line x1="150" y1="98" x2="172" y2="98" />
        <line x1="96" y1="124" x2="116" y2="124" />
      </g>
      {/* chòi câu mái lá bên trái */}
      <polygon points="18,62 46,62 52,70 12,70" fill="#b08442" />
      <polygon points="18,62 32,54 46,62" fill="#c89a52" />
      <rect x="16" y="70" width="2.5" height="12" fill="#6b4a2a" />
      <rect x="45" y="70" width="2.5" height="12" fill="#6b4a2a" />
      <polygon points="12,80 54,80 56,84 10,84" fill="#8a6234" />
      {/* chòi bên phải nhỏ hơn */}
      <polygon points="186,64 210,64 214,70 182,70" fill="#b08442" />
      <polygon points="186,64 198,57 210,64" fill="#c89a52" />
      <rect x="185" y="70" width="2" height="10" fill="#6b4a2a" />
      <rect x="209" y="70" width="2" height="10" fill="#6b4a2a" />
      {/* ô dù đỏ cam và ghế nhựa */}
      <polygon points="124,66 140,60 156,66" fill="#c2410c" />
      <polygon points="132,63 140,60 148,63 140,66" fill="#e2602a" />
      <rect x="139.3" y="66" width="1.4" height="14" fill="#55636a" />
      <rect x="134" y="75" width="8" height="5" fill="#b91c1c" />
      {/* cần câu đài vươn ra ao */}
      <line x1="138" y1="76" x2="96" y2="96" stroke="#1e2a2f" strokeWidth={0.9} />
      <line x1="96" y1="96" x2="96" y2="110" stroke="#ece6da" strokeWidth={0.4} opacity={0.8} />
      <Float x={96} y={112} />
    </>
  )
}

/** Bến sông làng: sông uốn chảy qua bờ tre, bãi cỏ, trâu cúi uống nước. */
function River() {
  return (
    <>
      {/* bờ xa */}
      <polygon points="0,60 50,54 100,58 150,52 200,57 240,53 240,70 0,70" fill="#7a8a55" />
      {/* sông uốn từ xa lại gần */}
      <polygon points="0,70 240,66 240,84 170,92 120,108 60,124 0,128" fill="#3d7e8f" />
      <polygon points="0,70 240,66 240,74 140,80 60,88 0,90" fill="#5598a6" />
      <g className="art-anim-flow" stroke="#d6ecef" strokeWidth={1} strokeLinecap="round" fill="none" opacity={0.7} strokeDasharray="10 14">
        <path d="M0 80 Q120 72 240 72" />
        <path d="M0 98 Q110 88 240 80" />
        <path d="M0 114 Q90 104 200 90" />
      </g>
      {/* bãi cỏ gần */}
      <polygon points="0,128 60,124 120,108 170,92 240,84 240,140 0,140" fill="#6f9a4e" />
      <polygon points="120,108 170,92 240,84 240,100 190,108 140,122" fill="#86ad5c" />
      {/* luỹ tre bên trái: các nhánh lá nhọn, đưa nhẹ */}
      {[
        [14, 70, 1],
        [30, 66, 1.2],
        [46, 70, 0.9],
        [204, 64, 1.1],
        [222, 62, 0.95],
      ].map(([x, y, s], i) => (
        <g key={i} className="art-anim-sway" style={{ animationDelay: `${-i * 0.7}s` }}>
          {/* bụi tre: mấy cây thân vàng lục cong ra ngoài, ngọn rủ, lá mác thành chùm */}
          <g transform={`translate(${x} ${y}) scale(${s})`}>
            {[-1, -0.4, 0.3, 1].map((k, j) => {
              const tx = k * 16
              const ty = -40 + Math.abs(k) * 6
              return (
                <g key={j}>
                  <path d={`M${k * 2} 0 Q${k * 4} ${ty * 0.6} ${tx} ${ty}`} stroke="#9aa24a" strokeWidth={1.4} fill="none" />
                  <polygon points={`${tx},${ty} ${tx + k * 9 - 3},${ty + 6} ${tx + k * 2},${ty + 3}`} fill="#4f7a34" />
                  <polygon points={`${tx},${ty} ${tx + k * 6 + 4},${ty + 9} ${tx + k * 3},${ty + 4}`} fill="#5f8f3e" />
                  <polygon points={`${tx - k * 4},${ty + 8} ${tx - k * 4 - 6},${ty + 15} ${tx - k * 4 + 1},${ty + 12}`} fill="#3f6b3a" />
                  <polygon points={`${tx - k * 6},${ty + 14} ${tx - k * 6 + 6},${ty + 22} ${tx - k * 6},${ty + 19}`} fill="#4f7a34" />
                </g>
              )
            })}
            <polygon points="-10,-22 -2,-30 8,-24 12,-12 0,-8 -12,-12" fill="#4f7a34" opacity={0.9} />
            <polygon points="-2,-30 8,-24 2,-18" fill="#5f8f3e" />
          </g>
        </g>
      ))}
      {/* trâu cúi đầu uống nước bên bãi cỏ */}
      <g transform="translate(176 96)">
        <polygon points="0,-12 26,-14 30,-4 26,4 2,4 -4,-4" fill="#4a4844" />
        <polygon points="0,-12 26,-14 22,-8 4,-7" fill="#5c5a55" />
        <polygon points="-4,-6 -14,-2 -16,6 -8,7 -2,2" fill="#3e3c39" />
        <path d="M-12 -2 Q-20 -8 -14 -10 M-8 -4 Q-4 -12 -10 -12" stroke="#d8cfbd" strokeWidth={1.3} fill="none" />
        <rect x="2" y="3" width="3" height="9" fill="#3e3c39" />
        <rect x="9" y="3" width="3" height="9" fill="#3e3c39" />
        <rect x="19" y="3" width="3" height="9" fill="#3e3c39" />
        <rect x="25" y="2" width="3" height="10" fill="#3e3c39" />
        <line x1="30" y1="-6" x2="33" y2="4" stroke="#3e3c39" strokeWidth={1.2} />
      </g>
      {/* cần câu từ bờ gần */}
      <line x1="34" y1="140" x2="90" y2="94" stroke="#1e2a2f" strokeWidth={1} />
      <line x1="90" y1="94" x2="92" y2="104" stroke="#f6f1e7" strokeWidth={0.4} opacity={0.8} />
      <Float x={92} y={106} />
    </>
  )
}

/** Hồ núi Mây: núi xếp lớp kiểu low-poly, sương sớm bay ngang, rặng thông, nước sâu và trong. */
function Mountain() {
  return (
    <>
      {/* núi xa */}
      <polygon points="0,70 30,34 56,52 84,20 118,58 150,28 186,56 214,30 240,48 240,76 0,76" fill="#8aa3ad" />
      <polygon points="84,20 96,40 84,48 70,36" fill="#a5bbc3" />
      <polygon points="150,28 160,44 148,50 138,40" fill="#a5bbc3" />
      <polygon points="214,30 224,42 214,46 204,40" fill="#a5bbc3" />
      {/* sương phủ lưng núi */}
      <g className="art-anim-mist" fill="#ffffff">
        <rect x="-20" y="50" width="120" height="7" rx="3.5" opacity={0.55} />
        <rect x="120" y="58" width="140" height="6" rx="3" opacity={0.5} />
      </g>
      {/* núi gần */}
      <polygon points="0,84 20,58 48,74 76,50 110,80 0,86" fill="#4f6f68" />
      <polygon points="20,58 34,70 20,76 10,68" fill="#5f8178" />
      <polygon points="130,82 168,52 196,70 222,56 240,66 240,86 130,86" fill="#45645e" />
      <polygon points="168,52 180,66 166,72 156,62" fill="#57776f" />
      {/* hồ sâu */}
      <polygon points="0,84 240,82 240,140 0,140" fill="#123c52" />
      <polygon points="0,84 240,82 240,92 0,96" fill="#1d5c73" />
      <polygon points="60,96 100,94 92,108 52,112" fill="#2b6f86" opacity={0.6} />
      <polygon points="150,104 196,100 190,116 144,118" fill="#2b6f86" opacity={0.45} />
      <g className="art-anim-mist art-anim-mist--low" fill="#ffffff">
        <rect x="40" y="86" width="110" height="5" rx="2.5" opacity={0.45} />
      </g>
      {/* rặng thông bờ phải */}
      {[
        [196, 86, 1.1],
        [210, 88, 0.85],
        [224, 86, 1.25],
        [12, 90, 0.9],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-1" y="-4" width="2" height="5" fill="#4a3a2a" />
          <polygon points="0,-30 -7,-14 7,-14" fill="#2f5a3a" />
          <polygon points="0,-22 -9,-4 9,-4" fill="#28503a" />
          <polygon points="0,-30 7,-14 0,-16" fill="#3f6b3a" />
        </g>
      ))}
      {/* thuyền nan ngoài xa */}
      <polygon points="120,92 134,92 131,95 123,95" fill="#3b2f25" />
      <line x1="40" y1="140" x2="104" y2="104" stroke="#0f1a1f" strokeWidth={1} />
      <line x1="104" y1="104" x2="106" y2="114" stroke="#ece6da" strokeWidth={0.4} opacity={0.7} />
      <Float x={106} y={116} />
    </>
  )
}

/** Hồ Đầm Sen: hồ rộng, bãi sen hồng kín một góc, gốc bàng, chòi mái ngói xa, bờ kè đá. */
function LotusLake() {
  const pads: readonly (readonly [number, number, number])[] = [
    [14, 98, 1.2], [30, 104, 1], [48, 100, 1.1], [22, 116, 1.3], [44, 120, 1.1], [64, 110, 0.9], [8, 126, 1.2], [58, 128, 1],
    [80, 120, 0.8], [36, 132, 1.2], [180, 96, 0.8], [200, 100, 0.9],
  ]
  return (
    <>
      {/* đồi thấp, rặng cây làng */}
      <polygon points="0,62 40,52 90,58 130,48 180,56 240,50 240,70 0,70" fill="#79a466" />
      <polygon points="0,68 60,58 110,64 170,56 240,62 240,74 0,74" fill="#5f8a4c" />
      {/* chòi mái ngói đỏ bên phải */}
      <polygon points="190,62 222,62 228,70 184,70" fill="#b5523a" />
      <polygon points="192,62 206,54 220,62" fill="#c8664a" />
      <rect x="188" y="70" width="2" height="9" fill="#6b4a2a" />
      <rect x="222" y="70" width="2" height="9" fill="#6b4a2a" />
      {/* bờ kè đá xa và mặt hồ */}
      <polygon points="0,74 240,72 240,78 0,80" fill="#b9b3a4" />
      <polygon points="0,80 240,78 240,140 0,140" fill="#3f7a7a" />
      <polygon points="0,80 240,78 240,90 0,92" fill="#5a9490" />
      <g className="art-anim-shimmer" stroke="#e0efe8" strokeWidth={1} strokeLinecap="round" opacity={0.6}>
        <line x1="120" y1="94" x2="140" y2="94" />
        <line x1="170" y1="112" x2="190" y2="112" />
      </g>
      {/* bãi sen: lá tròn xanh, hoa hồng */}
      {pads.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <ellipse cx="0" cy="0" rx="9" ry="3" fill={i % 3 ? '#4f8a3e' : '#5f9a46'} />
          <path d="M0 0 L7 -1" stroke="#3f6b3a" strokeWidth={0.6} />
          {i % 2 === 0 && <polygon points="-3,-1 -2,-6 0,-3 1,-8 2,-3 4,-6 3,-1" fill="#f08fb0" />}
        </g>
      ))}
      {/* gốc bàng già bên trái, tán xoè */}
      <rect x="8" y="58" width="4" height="22" fill="#5b4630" />
      <polygon points="-8,60 4,40 26,38 40,52 30,62 0,64" fill="#3f6b3a" />
      <polygon points="4,40 26,38 18,48" fill="#4f7d43" />
      {/* cần câu từ bờ kè gần */}
      <line x1="236" y1="140" x2="150" y2="100" stroke="#1e2a2f" strokeWidth={1} />
      <line x1="150" y1="100" x2="150" y2="112" stroke="#ece6da" strokeWidth={0.4} opacity={0.8} />
      <Float x={150} y={114} />
    </>
  )
}

/** Hồ Vực Rồng: moong đá cũ, vách đá xám dựng đứng hai bên, nước sâu xanh đen, cây thông bám ghềnh. */
function Quarry() {
  return (
    <>
      {/* núi xa sau vách */}
      <polygon points="0,50 40,30 80,44 120,24 160,40 200,26 240,40 240,60 0,60" fill="#93a6ac" />
      {/* vách đá sau: các khối đá cắt thẳng (dấu khai thác) */}
      <polygon points="0,44 34,40 60,48 96,42 140,46 176,38 214,44 240,40 240,86 0,88" fill="#8a877e" />
      <polygon points="0,56 240,52 240,58 0,62" fill="#77746b" />
      <polygon points="0,70 240,66 240,72 0,76" fill="#77746b" />
      <polygon points="96,42 112,44 108,86 92,86" fill="#9d9a90" />
      <polygon points="176,38 192,40 190,86 172,86" fill="#9d9a90" />
      {/* vách gần hai bên, tối hơn */}
      <polygon points="0,30 36,36 48,60 40,96 0,104" fill="#66635b" />
      <polygon points="0,30 36,36 24,48 0,46" fill="#7a776e" />
      <polygon points="240,34 206,42 198,64 210,98 240,104" fill="#5f5c55" />
      <polygon points="240,34 206,42 220,52 240,50" fill="#757269" />
      {/* nước sâu */}
      <polygon points="40,86 210,86 240,104 240,140 0,140 0,104" fill="#0f3442" />
      <polygon points="40,86 210,86 222,94 26,96" fill="#1c5262" />
      <polygon points="80,104 140,100 132,114 72,118" fill="#1f5a6a" opacity={0.6} />
      {/* thông bám trên ghềnh */}
      {[
        [30, 36, 0.8],
        [212, 42, 0.9],
        [140, 46, 0.6],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-1" y="-4" width="2" height="5" fill="#4a3a2a" />
          <polygon points="0,-28 -7,-12 7,-12" fill="#2f5a3a" />
          <polygon points="0,-20 -9,-3 9,-3" fill="#28503a" />
        </g>
      ))}
      {/* phiến đá câu gần, cần to vươn ra */}
      <polygon points="0,124 70,118 96,128 100,140 0,140" fill="#7c7c74" />
      <polygon points="0,124 70,118 74,122 0,128" fill="#8e8e86" />
      <line x1="40" y1="122" x2="128" y2="96" stroke="#0f1a1f" strokeWidth={1.3} />
      <line x1="128" y1="96" x2="129" y2="108" stroke="#ece6da" strokeWidth={0.5} opacity={0.7} />
      <Float x={129} y={110} />
    </>
  )
}

/** Cây rừng mưa: thân cao thẳng, tán rộng nhiều tầng, dây leo rủ xuống từ tán. */
function JungleTree({ x, y, s, tone }: { x: number; y: number; s: number; tone: number }) {
  const leaf = ['#2f5a34', '#3a6b3a', '#28502f'][tone % 3]
  const lit = ['#4a7d42', '#558a48', '#3f7038'][tone % 3]
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon points="-1.6,0 1.6,0 1,-34 -1,-34" fill="#5a4630" />
      <polygon points="-1.6,0 -5,2 -1,-6" fill="#4a3826" />
      <polygon points="1.6,0 5,2 1,-6" fill="#4a3826" />
      <polygon points="-18,-34 -10,-46 6,-50 20,-42 22,-32 4,-28 -14,-28" fill={leaf} />
      <polygon points="-10,-46 6,-50 2,-40 -8,-38" fill={lit} />
      <polygon points="-14,-38 -24,-30 -10,-26" fill={leaf} />
      <path d="M-12 -30 Q-13 -18 -11 -8 M8 -29 Q9 -16 7 -4 M16 -32 Q18 -24 16 -16" stroke="#3f6b2e" strokeWidth={0.8} fill="none" />
    </g>
  )
}

/** Cọ lá to: thân mảnh, tàu lá xoè rủ. */
function Palm({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 Q2 -12 -1 -24" stroke="#6b5a3a" strokeWidth={1.6} fill="none" />
      <polygon points="-1,-24 -16,-20 -10,-26" fill="#3f7a3a" />
      <polygon points="-1,-24 14,-19 9,-26" fill="#4a8a40" />
      <polygon points="-1,-24 -8,-14 -4,-24" fill="#356a34" />
      <polygon points="-1,-24 6,-13 3,-24" fill="#3f7a3a" />
      <polygon points="-1,-24 -3,-34 2,-30" fill="#4a8a40" />
    </g>
  )
}

/** Sông Amazon: sông rộng nước nâu đục, rừng mưa rậm và dây leo kín hai bờ, khúc gỗ trôi, cá sấu nổi mắt, bến gỗ. */
function Amazon() {
  const far: readonly (readonly [number, number, number])[] = [
    [10, 66, 0.7], [34, 64, 0.85], [60, 66, 0.65], [86, 63, 0.8], [112, 66, 0.6], [138, 64, 0.75], [164, 66, 0.7], [190, 63, 0.85], [216, 65, 0.7], [238, 64, 0.8],
  ]
  return (
    <>
      {/* rừng xa trong hơi nước */}
      <polygon points="0,58 20,50 44,54 70,46 96,52 124,44 150,50 178,45 204,52 240,46 240,70 0,70" fill="#6f8f6a" />
      {/* bờ bên kia: rặng cây rừng mưa kín bờ */}
      {far.map(([x, y, s], i) => (
        <JungleTree key={i} x={x} y={y} s={s} tone={i} />
      ))}
      <polygon points="0,64 240,62 240,70 0,72" fill="#3a5a30" />
      {/* sông rộng nước nâu đục */}
      <polygon points="0,70 240,68 240,140 0,140" fill="#7a5f3c" />
      <polygon points="0,70 240,68 240,78 0,80" fill="#8f7550" />
      <polygon points="40,96 120,92 140,102 60,106" fill="#6a5133" opacity={0.6} />
      <g className="art-anim-flow" stroke="#c9b48a" strokeWidth={0.9} strokeLinecap="round" fill="none" opacity={0.55} strokeDasharray="10 16">
        <path d="M0 84 Q120 80 240 80" />
        <path d="M0 100 Q120 94 240 92" />
        <path d="M0 118 Q110 110 240 106" />
      </g>
      {/* khúc gỗ trôi */}
      <g className="art-anim-bob">
        <polygon points="70,86 104,84 106,88 72,90" fill="#4e3a26" />
        <polygon points="70,86 104,84 103,85.5 71,87.5" fill="#6b5236" />
        <circle cx="104.5" cy="86" r="2" fill="#8a6c46" />
      </g>
      {/* cá sấu: lưng gồ, mắt và mũi nhô trên mặt nước */}
      <g transform="translate(150 98)">
        <polygon points="-16,1 18,0 22,2 -14,3" fill="#3f4630" />
        {[-10, -5, 0, 5, 10].map((dx) => (
          <polygon key={dx} points={`${dx - 1.5},1 ${dx},-1.5 ${dx + 1.5},1`} fill="#4c553a" />
        ))}
        <circle cx="16" cy="-0.5" r="1.4" fill="#4c553a" />
        <circle cx="16.3" cy="-0.9" r="0.5" fill="#e0c060" />
        <ellipse cx="0" cy="3.5" rx="22" ry="1.6" fill="none" stroke="#c9b48a" strokeWidth={0.6} opacity={0.6} />
      </g>
      {/* bờ bên này: cây to, dây leo rủ, cọ lá to, bụi rậm */}
      <polygon points="0,30 0,140 30,140 26,104 18,80 12,56" fill="#2a4a2c" />
      <polygon points="0,20 30,26 40,40 26,52 6,48 0,40" fill="#2f5a34" />
      <polygon points="8,24 30,26 22,36" fill="#3f7038" />
      <path d="M14 40 Q16 70 12 100 M24 44 Q27 66 25 88 M34 42 Q36 56 33 70" stroke="#3f6b2e" strokeWidth={1} fill="none" />
      <polygon points="240,24 240,140 214,140 220,100 226,70 230,44" fill="#2a4a2c" />
      <polygon points="240,16 206,24 198,40 214,50 236,46" fill="#2f5a34" />
      <polygon points="232,20 206,24 216,34" fill="#3f7038" />
      <path d="M222 40 Q220 68 224 96 M210 44 Q207 60 210 78" stroke="#3f6b2e" strokeWidth={1} fill="none" />
      <Palm x={36} y={128} s={1.1} />
      <Palm x={206} y={124} s={0.9} />
      <polygon points="0,120 22,112 44,120 52,140 0,140" fill="#355f30" />
      <polygon points="190,124 214,114 240,118 240,140 196,140" fill="#355f30" />
      {/* bến gỗ người chơi ngồi, cần vươn ra sông */}
      <polygon points="150,132 222,126 230,140 146,140" fill="#7a5a38" />
      <polygon points="150,132 222,126 222,128 150,134" fill="#9a7650" />
      <rect x="156" y="132" width="2" height="8" fill="#4e3a26" />
      <rect x="214" y="127" width="2" height="13" fill="#4e3a26" />
      <line x1="196" y1="130" x2="124" y2="100" stroke="#1e2a2f" strokeWidth={1} />
      <line x1="124" y1="100" x2="124" y2="110" stroke="#ece6da" strokeWidth={0.4} opacity={0.8} />
      <Float x={124} y={112} />
    </>
  )
}

const SCENE: Record<LocTheme, () => ReactElement> = { fee_pond: FeePond, river: River, mountain: Mountain, lotus: LotusLake, quarry: Quarry, amazon: Amazon }

/** Ổ khoá đặt lên ảnh bìa của chỗ chưa mở. */
export function LockBadge() {
  return (
    <svg viewBox="0 0 24 24" className="art-lock" aria-hidden="true">
      <circle cx="12" cy="12" r="11.5" fill="rgb(15 26 31 / 0.72)" />
      <path d="M8.5 10.5V8.5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="#f6f1e7" strokeWidth={1.8} strokeLinecap="round" />
      <rect x="7" y="10.5" width="10" height="7.5" rx="1.5" fill="#f6f1e7" />
      <circle cx="12" cy="14" r="1.3" fill="#1e2a2f" />
    </svg>
  )
}
