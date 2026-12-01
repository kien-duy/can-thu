import type { Visitor2D, Visual } from '../game/crossSectionVisitors'

/**
 * Sinh vật ghé qua trong mặt cắt 2D, vẽ phẳng cùng kiểu với cảnh và người câu (AnglerBody.tsx): mảng màu đơn, ít
 * nét. Mỗi hình vẽ theo đơn vị, đầu quay sang phải (+x), y hướng xuống; gốc toạ độ là chân chạm đất / mặt nước với
 * con đứng (cò, nai, khỉ, ếch, vịt, trâu), tâm thân với con bay (bướm, chuồn chuồn, bói cá).
 * Vị trí, dáng tính ở game/crossSectionVisitors.ts; ở đây chỉ vẽ.
 */

const f1 = (n: number) => n.toFixed(1)
const lerp = (a: number, b: number, u: number) => a + (b - a) * u

function Butterfly({ flap }: { flap: number }) {
  // nhìn ngang: hai cặp cánh dựng trên lưng, khép lại rồi mở ra (dẹt đi) theo nhịp vỗ
  const open = 0.15 + 0.85 * (0.5 + 0.5 * flap)
  return (
    <g>
      <g transform={`translate(1.5 -0.5) scale(0.92 ${f1(open * 0.92)})`}>
        <path d="M0 0 C2 -10 12 -16 14 -12 C14 -6 8 -2 0 0 Z" fill="#d4a52c" />
        <path d="M-1 0 C-6 -6 -12 -10 -11 -4 C-10 0 -4 1 -1 0 Z" fill="#d4a52c" />
      </g>
      <g transform={`scale(1 ${f1(open)})`}>
        <path d="M0 0 C2 -10 12 -16 14 -12 C14 -6 8 -2 0 0 Z" fill="#f2c94c" stroke="#8a6a1a" strokeWidth={0.6} />
        <path d="M-1 0 C-6 -6 -12 -10 -11 -4 C-10 0 -4 1 -1 0 Z" fill="#f2c94c" stroke="#8a6a1a" strokeWidth={0.6} />
        <circle cx={9} cy={-9} r={1.4} fill="#8a6a1a" />
      </g>
      <ellipse cx={0} cy={0.5} rx={5} ry={1.6} fill="#333" />
      <path d="M4.5 0 L8 -5 M4.5 0 L9 -4" stroke="#333" strokeWidth={0.5} fill="none" />
    </g>
  )
}

function Dragonfly({ flap }: { flap: number }) {
  // thân đỏ ớt mảnh dài, bốn cánh trong; đậu thì cánh xoè phẳng
  return (
    <g>
      <g transform={`rotate(${f1(flap * 18 - 6)} 0 0)`} opacity={0.75}>
        <ellipse cx={-1} cy={-4.5} rx={11} ry={2} transform="rotate(-10 -1 -4.5)" fill="#e8f1f4" stroke="#9fb3bb" strokeWidth={0.4} />
        <ellipse cx={-4} cy={-3.5} rx={10} ry={2} transform="rotate(-2 -4 -3.5)" fill="#e8f1f4" stroke="#9fb3bb" strokeWidth={0.4} />
      </g>
      <path d="M-2 0 L-26 1" stroke="#c2410c" strokeWidth={2.2} strokeLinecap="round" />
      <ellipse cx={0} cy={0} rx={3.6} ry={2.4} fill="#a8340a" />
      <circle cx={4.2} cy={-0.3} r={2.4} fill="#c2410c" />
      <circle cx={5} cy={-1} r={1} fill="#4a1a08" />
    </g>
  )
}

function Kingfisher({ flap }: { flap: number }) {
  return (
    <g>
      <path d="M-6 1 L-14 4 L-13 0 Z" fill="#1f6f9e" />
      <ellipse cx={0} cy={0} rx={8} ry={4.6} fill="#1f7fb5" />
      <ellipse cx={1} cy={2.2} rx={6} ry={2.4} fill="#e8823a" />
      <circle cx={6} cy={-3} r={4} fill="#1f7fb5" />
      <circle cx={7.6} cy={-1.4} r={1.2} fill="#f4f4f4" />
      <circle cx={7} cy={-3.8} r={0.8} fill="#111" />
      <path d="M9 -3.8 L17 -2.6 L9 -1.6 Z" fill="#1a1a1a" />
      <path d="M-4 -2 Q2 -6 6 -2 Q1 0 -4 -2 Z" fill="#2a9fd6" transform={`rotate(${f1(-flap * 55)} 0 -2)`} />
    </g>
  )
}

function Egret({ flap, dip, flying }: { flap: number; dip: number; flying: boolean }) {
  // cò trắng: chân đen dài, cổ chữ S, mỏ vàng; bay thì chân duỗi ra sau, cổ rụt
  const head = flying ? { x: 14, y: -50 } : { x: lerp(12, 26, dip), y: lerp(-68, -30, dip) }
  const ctrl = flying ? { x: 14, y: -44 } : { x: lerp(15, 21, dip), y: lerp(-56, -50, dip) }
  return (
    <g>
      {flying ? (
        <path d="M-10 -42 L-30 -40 M-10 -43 L-29 -43" stroke="#2c2a24" strokeWidth={1.3} />
      ) : (
        <path d="M0 0 L-1 -37 M3 0 L1 -37" stroke="#2c2a24" strokeWidth={1.3} />
      )}
      {flying && <path d="M-2 -45 Q6 -68 20 -62 Q10 -52 -2 -45 Z" fill="#e4e4dc" transform={`translate(0 -45) scale(1 ${f1(flap * 0.8)}) translate(0 45)`} />}
      <path d="M-12 -40 L-19 -38 L-12 -44 Z" fill="#f6f6f2" />
      <ellipse cx={0} cy={-42} rx={13} ry={6.5} transform="rotate(-12 0 -42)" fill="#f6f6f2" stroke="#d6d6cc" strokeWidth={0.6} />
      <path d={`M9 -46 Q${f1(ctrl.x)} ${f1(ctrl.y)} ${f1(head.x)} ${f1(head.y)}`} stroke="#f6f6f2" strokeWidth={3.2} strokeLinecap="round" fill="none" />
      <circle cx={head.x} cy={head.y} r={3} fill="#f6f6f2" />
      <circle cx={head.x + 0.8} cy={head.y - 0.8} r={0.7} fill="#111" />
      <path d={`M${f1(head.x + 2)} ${f1(head.y)} L${f1(head.x + 11)} ${f1(head.y + 1 + dip * 6)}`} stroke="#d9a42b" strokeWidth={1.6} strokeLinecap="round" />
      {flying && <path d="M-2 -44 Q8 -70 22 -64 Q10 -52 -2 -44 Z" fill="#ffffff" stroke="#d6d6cc" strokeWidth={0.5} transform={`translate(0 -44) scale(1 ${f1(flap)}) translate(0 44)`} />}
    </g>
  )
}

function Duck() {
  return (
    <g>
      <path d="M-16 -1 Q-18 -9 -8 -10 L6 -10 Q12 -10 13 -6 L13 -2 Q8 2 -12 2 Z" fill="#6b5a3a" />
      <path d="M-16 -6 L-21 -8 L-16 -3 Z" fill="#4e4128" />
      <ellipse cx={-3} cy={-6} rx={8} ry={3} fill="#4e4128" />
      <rect x={-6} y={-6.5} width={5} height={1.6} fill="#2f5fa8" />
      <path d="M9 -8 Q11 -13 12 -15" stroke="#5a4a32" strokeWidth={4} strokeLinecap="round" fill="none" />
      <circle cx={13} cy={-15} r={4.6} fill="#5a4a32" />
      <path d="M10 -15.5 L17 -15.5" stroke="#d8c8a0" strokeWidth={1} />
      <circle cx={14.5} cy={-16.5} r={0.8} fill="#111" />
      <path d="M17 -15 L23 -13.4 L17 -12.4 Z" fill="#d9b13a" />
    </g>
  )
}

function Buffalo({ dip }: { dip: number }) {
  // trâu đầm mình: chỉ thấy lưng, đầu, sừng trên mặt nước (phần dưới bị nước che)
  const hy = lerp(-12, -4, dip)
  return (
    <g>
      <ellipse cx={0} cy={-10} rx={28} ry={13} fill="#3a3a3a" />
      <ellipse cx={-8} cy={-20} rx={12} ry={5} fill="#444" />
      <ellipse cx={27} cy={hy} rx={9} ry={7} transform={`rotate(20 27 ${f1(hy)})`} fill="#3a3a3a" />
      <path d={`M25 ${f1(hy - 5)} Q14 ${f1(hy - 16)} 5 ${f1(hy - 8)}`} stroke="#cfc8b4" strokeWidth={3} strokeLinecap="round" fill="none" />
      <circle cx={30} cy={hy - 1.5} r={1} fill="#111" />
    </g>
  )
}

function Deer({ dip, hop }: { dip: number; hop: number }) {
  const head = { x: lerp(18, 24, dip), y: lerp(-37, -7, dip) }
  const step = hop * 3
  return (
    <g>
      <path d={`M10 -16 L${f1(11 + step)} 0 M7 -16 L${f1(6 - step)} 0 M-9 -16 L${f1(-8 - step)} 0 M-12 -16 L${f1(-13 + step)} 0`} stroke="#6e4526" strokeWidth={1.8} strokeLinecap="round" />
      <ellipse cx={0} cy={-20} rx={15} ry={6.5} fill="#8a5a32" />
      <ellipse cx={-15} cy={-22} rx={2.2} ry={1.6} fill="#f1e9d8" />
      <path d={`M10 -23 L${f1(head.x - 2)} ${f1(head.y + 2)}`} stroke="#8a5a32" strokeWidth={4.6} strokeLinecap="round" />
      <ellipse cx={head.x} cy={head.y} rx={5} ry={3.2} transform={`rotate(${f1(dip * 60)} ${f1(head.x)} ${f1(head.y)})`} fill="#8a5a32" />
      <path d={`M${f1(head.x - 2)} ${f1(head.y - 2)} l-3 -3`} stroke="#7a4c28" strokeWidth={1.8} strokeLinecap="round" />
      {dip < 0.5 && <path d={`M${f1(head.x - 1)} ${f1(head.y - 3)} l-1 -7 m1 3 l3 -3`} stroke="#5b3a1e" strokeWidth={1} fill="none" />}
    </g>
  )
}

function Monkey({ hop }: { hop: number }) {
  return (
    <g transform={hop > 0 ? 'rotate(35 0 -8)' : undefined}>
      <path d="M-5 -4 Q-16 -2 -14 -14 Q-13 -20 -9 -18" stroke="#6a4c30" strokeWidth={2} fill="none" strokeLinecap="round" />
      <ellipse cx={0} cy={-9} rx={6} ry={8} fill="#7a5a3a" />
      <path d="M3 -12 L8 -6" stroke="#6a4c30" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={2} cy={-20} r={5.2} fill="#7a5a3a" />
      <ellipse cx={4.2} cy={-19.5} rx={3.2} ry={3} fill="#d9b48a" />
      <circle cx={4.8} cy={-20.6} r={0.7} fill="#111" />
    </g>
  )
}

function Frog({ dip, hop }: { dip: number; hop: number }) {
  // ếch cốm ngồi: lưng xanh, bụng vàng nhạt, mắt lồi; giữa cú nhảy thì duỗi chân sau
  return (
    <g>
      {hop > 0.25 && <path d="M-7 -3 L-20 3 L-23 1" stroke="#5f9a35" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
      <path d="M-9 0 Q-11 -8 -3 -10 Q5 -12 9 -6 Q11 -2 9 0 Z" fill="#74b043" />
      <ellipse cx={2} cy={-1.6} rx={6} ry={2} fill="#d8e6a0" />
      {hop <= 0.25 && <ellipse cx={-5} cy={-4} rx={5} ry={4} fill="#5f9a35" />}
      <ellipse cx={7.5} cy={-3} rx={2 + dip * 2} ry={1.4 + dip * 1.6} fill="#e6edb8" />
      <circle cx={5} cy={-10} r={2.6} fill="#74b043" />
      <circle cx={5.6} cy={-10.4} r={1.2} fill="#1a1a1a" />
      <path d="M6 -5 Q9 -4.6 10 -5.4" stroke="#3f6a26" strokeWidth={0.6} fill="none" />
    </g>
  )
}

/** Hình của một con ở tư thế `v`. Đom đóm vẽ riêng (Fireflies2D). */
export function VisitorShape({ visual, v }: { visual: Exclude<Visual, 'firefly'>; v: Visitor2D }) {
  const shape = (() => {
    switch (visual) {
      case 'butterfly':
        return <Butterfly flap={v.flap} />
      case 'dragonfly':
        return <Dragonfly flap={v.flap} />
      case 'kingfisher':
        return <Kingfisher flap={v.flap} />
      case 'bird':
        return <Egret flap={v.flap} dip={v.dip} flying={v.stage !== 'stay'} />
      case 'duck':
        return <Duck />
      case 'buffalo':
        return <Buffalo dip={v.dip} />
      case 'deer':
        return <Deer dip={v.dip} hop={v.hop} />
      case 'monkey':
        return <Monkey hop={v.hop} />
      case 'frog':
        return <Frog dip={v.dip} hop={v.hop} />
    }
  })()
  return (
    <g transform={`translate(${f1(v.x)} ${f1(v.y)}) scale(${(v.face * v.s).toFixed(3)} ${v.s.toFixed(3)}) rotate(${f1(v.tilt)})`} opacity={v.alpha.toFixed(2)}>
      {shape}
    </g>
  )
}

/** Lá sen (ếch ra ngồi): mảng xanh dẹt trên mặt nước, khuyết một góc. */
export function LilyPad2D({ x, y, rx, k, alpha }: { x: number; y: number; rx: number; k: number; alpha: number }) {
  const ry = 3.2 * k
  return (
    <g data-testid="lily-pad-2d" opacity={alpha.toFixed(2)}>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#3f7a3a" />
      <path d={`M${f1(x)} ${f1(y)} L${f1(x + rx)} ${f1(y - ry * 0.4)} L${f1(x + rx)} ${f1(y + ry * 0.5)} Z`} fill="#5d7652" />
      <ellipse cx={x - rx * 0.2} cy={y - ry * 0.3} rx={rx * 0.55} ry={ry * 0.45} fill="#52914a" />
    </g>
  )
}

/** Đom đóm: quầng sáng mờ và chấm sáng lập loè. */
export function Fireflies2D({ dots, k }: { dots: { x: number; y: number; glow: number }[]; k: number }) {
  return (
    <g>
      {dots.map((d, i) => (
        <g key={i} opacity={d.glow.toFixed(2)}>
          <circle cx={f1(d.x)} cy={f1(d.y)} r={(5.5 * k).toFixed(2)} fill="#e8ff7a" opacity={0.25} />
          <circle cx={f1(d.x)} cy={f1(d.y)} r={(1.8 * k).toFixed(2)} fill="#f4ffb0" />
        </g>
      ))}
    </g>
  )
}

/** Tia nước khi bói cá chạm mặt nước. */
export function DiveSplash({ x, y, k, u }: { x: number; y: number; k: number; u: number }) {
  if (u <= 0) return null
  return (
    <g fill="#eef5ec" opacity={(0.85 * u).toFixed(2)}>
      {[-1, -0.4, 0.3, 1].map((d, i) => (
        <circle key={i} cx={f1(x + d * 10 * k)} cy={f1(y - (6 + Math.abs(d) * 4) * k * u)} r={(1.8 * k).toFixed(2)} />
      ))}
    </g>
  )
}
