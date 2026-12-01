import type { ReactNode } from 'react'
import { type AnglerFigure, HAT, type Leg, type Pt } from '../game/anglerFigure'
import type { AnglerColours } from './anglerColours'

/**
 * Người câu trong mặt cắt 2D, vẽ theo nhân vật 3D (low-poly, đầu to, nón lá rộng vành, ghế nhựa đỏ thấp).
 * Khớp xương tính ở game/anglerFigure.ts; ở đây chỉ vẽ, theo thứ tự từ xa tới gần: ghế, chân và tay bên kia (sẫm hơn),
 * thân, chân bên này, cần (`rod`), đầu, tay bên này nắm cần.
 */
const pt = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
const lerp = (a: Pt, b: Pt, u: number): Pt => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })
const at = (p: Pt, deg: number, k: number) => `translate(${pt(p)}) rotate(${deg.toFixed(2)}) scale(${k.toFixed(3)})`

function LegShape({ leg, k, pants, shoe }: { leg: Leg; k: number; pants: string; shoe: string }) {
  const a = leg.ankle
  // giày: gót sau cổ chân, mũi chân ra trước, đế nằm trên mặt đất (cổ chân cao hơn đất 3 đơn vị)
  const toe = [
    [-3.5, -2],
    [3, -2.6],
    [8.5, 0.4],
    [9.2, 3],
    [-4, 3],
  ]
    .map(([x, y]) => pt({ x: a.x + x! * k, y: a.y + y! * k }))
    .join(' L')
  return (
    <g>
      <path d={`M${pt(leg.hip)} L${pt(leg.knee)} L${pt(a)}`} stroke={pants} strokeWidth={9 * k} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={`M${toe} Z`} fill={shoe} />
    </g>
  )
}

function Arm({ shoulder, elbow, hand, k, skin, sleeve }: { shoulder: Pt; elbow: Pt; hand: Pt; k: number; skin: string; sleeve: string }) {
  return (
    <g>
      <path d={`M${pt(shoulder)} L${pt(elbow)} L${pt(hand)}`} stroke={skin} strokeWidth={4.6 * k} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* tay áo ngắn: phủ hơn nửa bắp tay */}
      <path d={`M${pt(shoulder)} L${pt(lerp(shoulder, elbow, 0.6))}`} stroke={sleeve} strokeWidth={7.6 * k} strokeLinecap="round" />
      <circle cx={hand.x} cy={hand.y} r={3.1 * k} fill={skin} />
    </g>
  )
}

export function AnglerBody({ f, k, c, rod, cushion }: { f: AnglerFigure; k: number; c: AnglerColours; rod: ReactNode; cushion: { colour: string; stripe: string } | null }) {
  return (
    <g data-testid="angler-body">
      {/* ghế nhựa thấp (như ghế 3D): mặt ghế dày, diềm, bốn chân choãi, thanh giằng gần đất */}
      <g data-testid="stool-2d" data-colour={c.stool} transform={at(f.hip, 0, k)}>
        <path d="M-11 10 L-12.6 24 M5 10 L6.6 24" stroke={c.stoolShade} strokeWidth={2.6} />
        <rect x={-14.5} y={8} width={23} height={3.2} fill={c.stoolShade} />
        <path d="M-14 10 L-16.2 24 M8 10 L10.2 24" stroke={c.stool} strokeWidth={3.2} />
        <path d="M-15.4 19.2 L9.4 19.2" stroke={c.stool} strokeWidth={1.6} />
        <rect x={-16} y={5} width={26} height={3.6} rx={1.1} fill={c.stool} />
        <path d="M-15.4 5.4 L9.4 5.4" stroke={c.stoolLight} strokeWidth={0.9} />
      </g>
      {/* bên kia người: chân, tay nắm cần (tay sau; cầm cành tre một tay thì tay này đặt trên gối) */}
      <LegShape leg={f.far} k={k} pants={c.pantsShade} shoe={c.shoe} />
      <Arm shoulder={f.shoulder} elbow={f.elbowRear} hand={f.rear} k={k} skin={c.skinShade} sleeve={c.shirtShade} />
      {/* mông, hông ngồi trên ghế (không xoay theo lưng) */}
      <rect x={f.hip.x - 10 * k} y={f.hip.y - 4 * k} width={19 * k} height={9 * k} rx={4 * k} fill={c.pants} />
      {/* đệm ghế (đồ trang trí): kẹp giữa mông và mặt ghế, thấy mép đệm dưới đùi */}
      {cushion && (
        <g data-testid="seat-cushion" transform={at(f.hip, 0, k)}>
          <rect x={-16.5} y={3.4} width={27} height={3.4} rx={1.6} fill={cushion.colour} />
          <path d="M-12 3.4 v3.4 M-6 3.4 v3.4 M0 3.4 v3.4 M6 3.4 v3.4" stroke={cushion.stripe} strokeWidth={1.4} />
        </g>
      )}
      {/* cổ */}
      <path d={`M${pt(f.neck)} L${pt(lerp(f.neck, f.head, 0.6))}`} stroke={c.skinShade} strokeWidth={7 * k} strokeLinecap="round" />
      {/* thân: áo, lưng cúi; mặt lưng sẫm hơn; thắt lưng */}
      <g transform={at(f.hip, f.torsoDeg, k)}>
        <path d="M-9.6 1 L-10.8 -12 L-9.8 -23 L-6.4 -28.4 L4 -29.6 L9.4 -26 L11.2 -14 L10.2 -1 L7.4 1.4 Z" fill={c.shirt} />
        <path d="M-9.6 1 L-10.8 -12 L-9.8 -23 L-6.4 -28.4 L-4.2 -28.2 L-7 -22 L-7.8 -12 L-6.8 1 Z" fill={c.shirtShade} />
        <path d="M-9.8 -2.8 L10.4 -2.8 L10.2 0.8 L-9.6 0.8 Z" fill={c.belt} />
      </g>
      {/* bên này người: chân */}
      <LegShape leg={f.near} k={k} pants={c.pants} shoe={c.shoe} />
      {rod}
      {/* đầu to kiểu chibi, tóc đen, nón lá rộng vành */}
      <g data-testid="angler-head" transform={at(f.head, f.headDeg, k)}>
        <rect x={-12} y={-13} width={24} height={26} rx={7} fill={c.skin} />
        <path d="M12 -1 L13.8 2.4 L12 3.6 Z" fill={c.skin} />
        <path d="M-11.2 6.6 L-12.8 3 L-13 -6 L-10 -12 L-2 -14 L8 -13 L12.6 -8 L12.4 -6 L6 -6.8 L1.6 -5 L-2.4 -6.4 L-5.4 -2.6 L-7 4 Z" fill={c.hair} />
        <ellipse cx={-3} cy={1.4} rx={2.4} ry={3.2} fill={c.skinShade} />
        <rect x={6.2} y={-2.4} width={2.6} height={4.4} rx={1} fill={c.eyes} />
        <path d="M8.4 7.4 L11 7" stroke={c.skinShade} strokeWidth={1.1} strokeLinecap="round" />
        <path d="M5 -4.4 L9.6 -4" stroke={c.hair} strokeWidth={1.3} strokeLinecap="round" />
        <path d={`M${-HAT.halfW} ${HAT.brimY} L0 ${HAT.apexY} L${HAT.halfW} ${HAT.brimY} Z`} fill={c.hat} data-testid="hat" />
        <path d={`M${-HAT.halfW} ${HAT.brimY} L0 ${HAT.apexY} L-5 ${HAT.brimY} Z`} fill={c.hatShade} opacity={0.7} />
        <path d={`M${-HAT.halfW - 0.5} ${HAT.brimY} L${HAT.halfW + 0.5} ${HAT.brimY}`} stroke={c.hatRim} strokeWidth={2.2} strokeLinecap="round" />
      </g>
      {/* bên này người: tay trước nắm cần */}
      <Arm shoulder={f.shoulder} elbow={f.elbowFront} hand={f.front} k={k} skin={c.skin} sleeve={c.shirtLight} />
    </g>
  )
}
