/**
 * Hình nhỏ cho món đồ (cần, dây, phao, lưỡi, kiểu cân, nguyên liệu mồi, đồ trang trí). Cùng phong cách với Icon.tsx:
 * nét `currentColor` bo tròn, lưới 40×40; chỉ đồ trang trí tô màu thật của món (lấy từ content/cosmetics.json).
 * Hình thuần trang trí (`aria-hidden`): tên món luôn nằm cạnh bằng chữ.
 */
import type { ReactNode } from 'react'
import type { Cosmetic, FishBox, FloatGear, Hook, Line, Rig, Rod } from '../../content'
import { IconCheck } from './Icon'

const SOFT = { fill: 'currentColor', fillOpacity: 0.14 } as const

function Art({ children, checked, size = 44 }: { children: ReactNode; checked?: boolean; size?: number }) {
  return (
    <span className="ico-tile" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="100%" height="100%" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {children}
      </svg>
      {checked && (
        <span className="ico-tile__tick">
          <IconCheck size={12} strokeWidth={3} />
        </span>
      )}
    </span>
  )
}

/* ------------------------------------------------------------------ cần */

function rodStyle(r: Rod): 'twig' | 'bamboo' | 'carbon' | 'stiff' {
  if (r.id.startsWith('canh_')) return 'twig'
  if (r.id.startsWith('can_tre')) return 'bamboo'
  if (r.id.startsWith('can_cung') || r.strength >= 1.6) return 'stiff'
  return 'carbon'
}

function RodShape({ rod }: { rod: Rod }) {
  const style = rodStyle(rod)
  // cần dài hơn thì ngọn vươn xa hơn (3m6 → 4m5 → 5m4); cành tre ngắn hẳn
  const reach = style === 'twig' ? 0.6 : Math.min(1, 0.8 + rod.castBonusM * 0.08)
  const tx = 6 + 30 * reach
  const ty = 34 - 30 * reach
  const at = (k: number) => [6 + (tx - 6) * k, 34 - (34 - ty) * k] as const
  const [hx, hy] = at(0.22)
  const w = style === 'stiff' ? 3.2 : style === 'carbon' ? 1.9 : 2.5
  if (style === 'twig') {
    // cành tre: một que hơi cong, không có cán, vài mắt tre và một chiếc lá
    const [mx, my] = at(0.5)
    const [lx, ly] = at(0.68)
    return (
      <>
        <path d={`M6 34 Q ${mx + 2} ${my + 2} ${tx} ${ty}`} strokeWidth={2.2} />
        {[0.3, 0.55, 0.8].map((k) => {
          const [x, y] = at(k)
          return <path key={k} d={`M${x - 1.6} ${y - 1.6} L${x + 1.6} ${y + 1.6}`} strokeWidth={1.2} />
        })}
        <path d={`M${lx} ${ly} q 5 -1 7 -5 q -5 0 -7 5 z`} {...SOFT} fillOpacity={0.35} strokeWidth={1} />
        <path d={`M${tx} ${ty} q 1.2 5 0 9`} strokeWidth={0.9} strokeDasharray="1.6 1.8" />
      </>
    )
  }
  return (
    <>
      <path d={`M${hx} ${hy} L${tx} ${ty}`} strokeWidth={w} />
      <path d={`M6 34 L${hx} ${hy}`} strokeWidth={5} stroke="currentColor" strokeOpacity={0.8} />
      {style === 'bamboo' &&
        [0.38, 0.55, 0.72, 0.86].map((k) => {
          const [x, y] = at(k)
          return <path key={k} d={`M${x - 1.8} ${y - 1.8} L${x + 1.8} ${y + 1.8}`} strokeWidth={1.3} />
        })}
      {style !== 'bamboo' &&
        [0.5, 0.75].map((k) => {
          const [x, y] = at(k)
          return <circle key={k} cx={x} cy={y} r={style === 'stiff' ? 1.9 : 1.3} {...SOFT} fillOpacity={0.5} strokeWidth={1.1} />
        })}
      <path d={`M${tx} ${ty} q 1.5 8 0 14`} strokeWidth={0.9} strokeDasharray="1.6 1.8" />
    </>
  )
}

export const RodArt = ({ rod, checked }: { rod: Rod; checked?: boolean }) => (
  <Art checked={checked}>
    <RodShape rod={rod} />
  </Art>
)

/* ------------------------------------------------------------------ dây: cuộn dây, nét to theo độ dày */

function Spool({ thick, colour }: { thick: number; colour?: string }) {
  const n = thick > 2 ? 4 : thick > 1.3 ? 5 : 6
  const gap = 16 / n
  return (
    <>
      <rect x="7" y="9" width="4" height="22" rx="2" {...SOFT} />
      <rect x="29" y="9" width="4" height="22" rx="2" {...SOFT} />
      {Array.from({ length: n }, (_, i) => {
        const y = 12 + gap * (i + 0.5)
        return <path key={i} d={`M11 ${y} H29`} strokeWidth={thick} stroke={colour ?? 'currentColor'} />
      })}
      <path d="M29 28c3 2 4 4 3 8" strokeWidth={Math.max(0.9, thick * 0.7)} stroke={colour ?? 'currentColor'} />
    </>
  )
}

export function LineArt({ line, checked }: { line: Line; checked?: boolean }) {
  // dây 1.0 → nét mảnh, 2.5 → nét dày
  const thick = 0.7 + (line.strength - 1) * 2.2
  return (
    <Art checked={checked}>
      <Spool thick={thick} />
    </Art>
  )
}

/* ------------------------------------------------------------------ phao */

/** `stem`: bề ngang cán phao (đồ trang trí vẽ cán to hơn cho thấy rõ hoạ tiết nấc màu). */
function FloatShape({ slim, bands, body, stem = 2.4 }: { slim: number; bands?: string[]; body?: string; stem?: number }) {
  const w = 5 * slim
  const top = bands ?? []
  const x = 20 - stem / 2
  return (
    <>
      <path d="M6 15c2-1.2 4-1.2 6 0s4 1.2 6 0M22 15c2-1.2 4-1.2 6 0s4 1.2 6 0" strokeWidth={1.1} strokeOpacity={0.6} />
      <rect x={x} y="3" width={stem} height="13" rx="1.2" fill={top.length ? 'none' : 'var(--primary)'} stroke="currentColor" strokeWidth={1.1} />
      {top.slice(0, 4).map((c, i) => (
        <rect key={i} x={x} y={3 + i * 3.25} width={stem} height="3.25" fill={c} stroke="none" />
      ))}
      {top.length > 0 && <rect x={x} y="3" width={stem} height="13" rx="1.2" stroke="currentColor" strokeWidth={1.1} />}
      <path d={`M20 16c${w} 3 ${w} 10 0 14c-${w}-4-${w}-11 0-14Z`} fill={body ?? 'currentColor'} fillOpacity={body ? 1 : 0.14} />
      <path d="M20 30v7" />
    </>
  )
}

export function FloatArt({ float, checked }: { float: FloatGear; checked?: boolean }) {
  // phao nhạy hơn (cỏ lau) thì thân mảnh hơn
  const slim = Math.max(0.45, 1.25 - (float.sensitivity - 1) * 1.6)
  return (
    <Art checked={checked}>
      <FloatShape slim={slim} />
    </Art>
  )
}

/* ------------------------------------------------------------------ lưỡi: to theo cỡ số */

export function HookArt({ hook, checked }: { hook: Hook; checked?: boolean }) {
  const s = Math.min(1.1, 0.55 + hook.sizeNo * 0.065)
  return (
    <Art checked={checked}>
      <g transform={`translate(20 20) scale(${s}) translate(-20 -20)`} strokeWidth={1.6 + hook.sizeNo * 0.08}>
        <circle cx="24" cy="6.5" r="2.2" />
        <path d="M24 8.7V26a6.5 6.5 0 0 1-13 0v-4" />
        <path d="m11 22 3.2 3" />
      </g>
    </Art>
  )
}

/* ------------------------------------------------------------------ kiểu cân phao: mồi nằm đâu so với đáy */

export function RigArt({ rig, checked }: { rig: Rig; checked?: boolean }) {
  const off = rig.bottomOffsetCm
  const lying = off > 0
  const hang = off < 0
  const lead = rig.sensitivity > 1.2 ? 2.4 : 1.6
  const lowY = hang ? 27 : 32
  return (
    <Art checked={checked}>
      <path d="M4 35c4-1.5 8 1.5 12 0s8 1.5 12 0 6 1 8 0" strokeOpacity={0.7} />
      <path d="M4 9c3-1 5 1 8 0s5 1 8 0 5 1 8 0 5 1 8 0" strokeWidth={1.1} strokeOpacity={0.6} />
      <rect x="18.9" y="3" width="2.2" height="6" rx="1.1" fill="var(--primary)" strokeWidth={1} />
      <path d="M20 9v9" strokeWidth={1} />
      <ellipse cx="20" cy="19.5" rx={lead * 0.8} ry={lead} fill="currentColor" stroke="none" />
      {lying ? (
        <>
          <path d="M20 21c-3 5-7 6-9 11M20 21c3 5 7 6 10 11" strokeWidth={1} />
          <circle cx="11" cy="32.6" r="2.6" {...SOFT} fillOpacity={0.45} />
          <circle cx="30" cy="32.6" r="2.6" {...SOFT} fillOpacity={0.45} />
        </>
      ) : (
        <>
          <path d={`M20 21l-5 ${hang ? 4 : 5}M20 21l3 ${lowY - 23}`} strokeWidth={1} />
          <circle cx="14.5" cy={hang ? 25.5 : 26.5} r="2.6" {...SOFT} fillOpacity={0.45} />
          <circle cx="23" cy={lowY} r="2.6" {...SOFT} fillOpacity={0.45} />
          {hang && <path d="M30 29v4M28.8 30.2 30 29l1.2 1.2M28.8 31.8 30 33l1.2-1.2" strokeWidth={1} />}
        </>
      )}
    </Art>
  )
}

/* ------------------------------------------------------------------ nguyên liệu mồi */

const INGREDIENT: Record<string, ReactNode> = {
  // bao bột
  bot_nen: (
    <>
      <path d="M13 12c-3 5-4 13-2 19 1.5 3 16.5 3 18 0 2-6 1-14-2-19Z" {...SOFT} />
      <path d="M13 12c2 1.2 12 1.2 14 0M15 9.5l2 2.5M25 9.5l-2 2.5M14 9c3-1 9-1 12 0" />
    </>
  ),
  // con tôm cong
  bot_tom: (
    <>
      <path d="M26 10c-8-1-15 4-15 11 0 5 4 9 9 9 2.5 0 4-1 5-2.5" {...SOFT} />
      <path d="M25 28c-2-1-4-1-5 1M15 13.5l4 4M12 19h5M12.5 24.5l4.5-2M26 10l6-3M26 10l7 1" />
      <circle cx="23.5" cy="12.5" r=".9" fill="currentColor" />
      <path d="M25 27.5l4 1.5-1.5 3.5" />
    </>
  ),
  // bắp ngô có lá
  bot_sua_ngo: (
    <>
      <ellipse cx="21" cy="17" rx="5.5" ry="11" transform="rotate(25 21 17)" {...SOFT} />
      <path d="M17 10l9 4M15.5 15l9.5 4.5M14.5 20.5l8 4M20.5 7l-4 18" strokeWidth={1.1} strokeOpacity={0.8} />
      <path d="M13 34c-2-7 0-13 4-15M15 35c6-2 11-7 12-12" />
    </>
  ),
  // bát cám rang
  cam_rang: (
    <>
      <path d="M8 21h24c0 7-5 11-12 11S8 28 8 21Z" {...SOFT} />
      <path d="M10 21c1-4 5-6 10-6s9 2 10 6" />
      {[
        [14, 18],
        [18, 16.5],
        [22, 17],
        [26, 18.5],
        [16, 19.5],
        [21, 19.5],
        [25, 20],
      ].map(([x, y]) => (
        <ellipse key={`${x}${y}`} cx={x} cy={y} rx="1.2" ry=".7" fill="currentColor" stroke="none" />
      ))}
    </>
  ),
  // hũ ngô ủ
  ngo_u_chua: (
    <>
      <rect x="12" y="11" width="16" height="22" rx="3" {...SOFT} />
      <path d="M13 7h14v4H13Z" />
      {[
        [16, 20],
        [20, 18],
        [24, 20],
        [18, 24],
        [22, 24],
        [16, 28],
        [20, 28],
        [24, 28],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1.5" fill="currentColor" fillOpacity={0.55} stroke="none" />
      ))}
      <path d="M30 9c1.5-2 3-2 4 0M31 14c1.5-2 3-2 4 0" strokeWidth={1.1} />
    </>
  ),
  // lọ tinh chua có giọt
  tinh_chua: (
    <>
      <path d="M17 14h6v4l3 4v9a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-9l3-4Z" {...SOFT} />
      <path d="M16 8h8v6h-8Z" />
      <path d="M14 25h12" strokeOpacity={0.6} />
      <path d="M31 13c0 0-3 3.5-3 5.5a3 3 0 0 0 6 0c0-2-3-5.5-3-5.5Z" />
    </>
  ),
  // bột rã: viên mồi tan thành mây
  bot_ra: (
    <>
      <circle cx="17" cy="26" r="6" {...SOFT} />
      <path d="M22 16a4 4 0 0 1 7.5-1 3.5 3.5 0 0 1 1 6.8H21a3 3 0 0 1 1-5.8Z" />
      {[
        [26, 27],
        [30, 25],
        [28, 31],
        [10, 18],
        [13, 14],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill="currentColor" stroke="none" />
      ))}
    </>
  ),
  // bột kéo sợi: viên mồi và sợi kéo dài
  bot_keo: (
    <>
      <circle cx="13" cy="20" r="6" {...SOFT} />
      <path d="M18 17c4-3 8 1 14-2M19 20c4-1 7 2 13 1M18 23c4 2 8-1 13 3" />
    </>
  ),
  // giun đất
  giun_dat: (
    <>
      <path d="M7 27c3-7 8-7 11-2s8 5 10-1 5-7 6-4" strokeWidth={4.2} strokeOpacity={0.22} />
      <path d="M7 27c3-7 8-7 11-2s8 5 10-1 5-7 6-4" />
      <path d="M12 21.5v2.5M16 22.5l-1.5 2M22 27.5v-2.5M26 26l1.5 1.5" strokeWidth={1.1} />
    </>
  ),
  // mồi sống (bait.json liveBaits): hộp giun, tôm, tép
  giun: (
    <>
      <path d="M8 24h24v8a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Z" {...SOFT} />
      <path d="M11 24c2-6 6-6 8-2s6 4 8-1 3-6 4-4" />
      <path d="M14 13c2-3 5-3 6 0s4 3 6 0" strokeWidth={1.4} />
    </>
  ),
  tom_song: (
    <>
      <path d="M28 12c-9-1-17 4-18 12 3 4 8 5 12 3 5-2 8-7 6-15Z" {...SOFT} />
      <path d="M28 12c2 5 1 10-3 13M22 27l-3 5 5-2M28 12l6-4M27 13l7-1" />
      <path d="M14 22l-2 4M18 24l-1 4M22 23l1 4" strokeWidth={1.1} />
    </>
  ),
  tep: (
    <>
      <path d="M24 15c-6 0-11 3-12 8 2 3 6 3 9 1 3-2 4-5 3-9Z" {...SOFT} />
      <path d="M24 15l5-3M24 16l6 0M20 26l-2 4 4-1" />
      <path d="M27 24c-3 0-5 2-5 4 1 2 3 2 5 1 1-1 2-3 0-5Z" strokeWidth={1.2} />
    </>
  ),
  // cá mồi sống (Sông Amazon): xô nước, con cá nhỏ nhô đầu
  ca_moi: (
    <>
      <path d="M9 18h22l-2 14a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2Z" {...SOFT} />
      <path d="M9 18h22M12 23h16" strokeWidth={1.1} />
      <path d="M14 13c3-4 9-4 12 0-3 4-9 4-12 0ZM26 13l4-3v6Z" />
      <circle cx="17" cy="12.6" r="0.9" />
    </>
  ),
  // ốc
  oc_xay: (
    <>
      <path d="M8 30h20c3 0 5-2 5-4" />
      <circle cx="19" cy="21" r="8.5" {...SOFT} />
      <path d="M19 21m-4.5 0a4.5 4.5 0 1 0 4.5-4.5M19 21a1.8 1.8 0 1 1 1.8 1.8" />
      <path d="M31 25l2-5M33 26l3-4" strokeWidth={1.1} />
    </>
  ),
}

const BOWL = (
  <>
    <path d="M7 19h26c0 8-6 13-13 13S7 27 7 19Z" {...SOFT} />
    <circle cx="16" cy="15.5" r="3.5" />
    <circle cx="23.5" cy="14.5" r="4" />
  </>
)

export const IngredientArt = ({ id, checked, size }: { id: string; checked?: boolean; size?: number }) => (
  <Art checked={checked} size={size}>
    {INGREDIENT[id] ?? BOWL}
  </Art>
)

/** Chậu mồi trộn sẵn (bài gợi ý). */
export const BowlArt = ({ checked }: { checked?: boolean }) => <Art checked={checked}>{BOWL}</Art>

/** Icon nguyên liệu nhỏ, chèn giữa dòng chữ (bài mồi: "🥣 2 · 🦐 1"). */
export function IngredientGlyph({ id }: { id: string }) {
  return (
    <svg className="ico ico-glyph" viewBox="0 0 40 40" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {INGREDIENT[id] ?? BOWL}
    </svg>
  )
}

/* ------------------------------------------------------------------ đồ trang trí: tô màu thật */

/** `size`: cỡ ô (px), mặc định 44; tab Trang trí dùng 64 để phân biệt hoạ tiết phao. */
export function CosmeticArt({ c, checked, size }: { c: Cosmetic; checked?: boolean; size?: number }) {
  const main = c.colour ?? c.shirt ?? c.colours?.[0] ?? 'currentColor'
  const stripe = c.stripe ?? main
  let body: ReactNode
  if (c.slot === 'float') {
    const bands = c.colours ?? [main, stripe, main, stripe]
    // cán to, thân tô màu chính của phao: ở cỡ danh sách vẫn phân biệt được các phao (issue #7)
    body = <FloatShape slim={0.9} bands={bands} body={bands[0]} stem={4.4} />
  } else if (c.slot === 'line') {
    body = <Spool thick={1.8} colour={main} />
  } else if (c.slot === 'outfit') {
    body = (
      <>
        <path d="M13 19l-5 3 2 5 3-1v10h14V26l3 1 2-5-5-3c-1 2-3 3-7 3s-6-1-7-3Z" fill={c.shirt ?? main} />
        <path d="M20 4L9 15h22Z" fill={c.hat ?? stripe} />
        <path d="M8 15h24" stroke={c.hatRim ?? 'currentColor'} strokeWidth={2} />
      </>
    )
  } else if (c.slot === 'seat') {
    body = (
      <>
        <path d="M13 22l-3 13M27 22l3 13M12 30h16" />
        <rect x="7" y="15" width="26" height="7" rx="3.5" fill={main} />
        <path d="M13 15v7M20 15v7M27 15v7" stroke={stripe} strokeWidth={2} />
        <rect x="7" y="15" width="26" height="7" rx="3.5" />
      </>
    )
  } else {
    // ô che nắng: tán chia múi, múi xen kẽ màu sọc
    body = (
      <>
        <path d="M4 20C5 11 12 6 20 6s15 5 16 14Z" fill={main} />
        <path d="M12 20c0-7 4-14 8-14-2 3-3 8-3 14ZM28 20c0-7-4-14-8-14 2 3 3 8 3 14Z" fill={stripe} strokeWidth={1} />
        <path d="M4 20C5 11 12 6 20 6s15 5 16 14Z" />
        <path d="M20 20v12c0 2-3 2-3 0" />
      </>
    )
  }
  return (
    <Art checked={checked} size={size}>
      {body}
    </Art>
  )
}

/* ------------------------------------------------------------------ thùng đựng cá: nắp hờ, nắp gài, có khoá */

export function BoxArt({ box, checked }: { box: Pick<FishBox, 'openSec' | 'resists'>; checked?: boolean }) {
  const locked = box.resists.length > 0
  const lidded = box.openSec > 0
  return (
    <Art checked={checked}>
      <rect x="7" y="16" width="26" height="17" rx="2" {...SOFT} />
      {/* nắp: thùng xốp nắp hờ (lệch, hé), thùng có nắp đậy kín */}
      {lidded ? <rect x="6" y="12" width="28" height="4.5" rx="1.5" /> : <path d="M6 13.5 L33 10.5 L33.6 14 L6.6 17" />}
      {!lidded && <path d="M14 16 q 4 -3 9 0" strokeWidth={1.2} />}
      {lidded && !locked && (
        <>
          <path d="M11 14 v5" strokeWidth={2} />
          <path d="M29 14 v5" strokeWidth={2} />
        </>
      )}
      {locked && (
        <>
          <rect x="16.5" y="20" width="7" height="6" rx="1" fill="currentColor" fillOpacity={0.5} />
          <path d="M18 20 v-2.5 a2 2 0 0 1 4 0 V20" />
        </>
      )}
    </Art>
  )
}
