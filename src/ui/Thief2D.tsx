import { box2d, duck2d, thief2d } from '../game/crossSectionThieves'
import type { SceneLayout } from '../game/crossSection'
import type { TakePose } from '../game/caimanTake'
import { type ThiefRun, thiefPhase } from '../sim/thieves'
import type { FishTint } from './scene3d/fish'
import { carryLook } from './scene3d/thieves'

/**
 * Mặt cắt 2D: thùng cá sau lưng người câu, kẻ trộm cá (mèo, cò, gấu, gấu mèo, cá sấu) và vịt trên mặt hồ. Hình đơn giản bằng
 * SVG, vị trí ở game/crossSectionThieves.ts. Hình vẽ trong đơn vị gốc (nhân k), gốc ở chỗ chân chạm đất.
 */
export function FishBox2D({ l, locked, lidded }: { l: SceneLayout; locked: boolean; lidded: boolean }) {
  const b = box2d(l)
  return (
    <g data-testid="fish-box-2d" transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) scale(${l.k.toFixed(3)})`}>
      <rect x={-13} y={-16} width={26} height={16} rx={2} fill="#eef1ec" stroke="#9aa39a" strokeWidth={1} />
      <rect x={-14} y={lidded ? -19 : -20} width={28} height={4} rx={1.5} fill="#dfe4de" stroke="#9aa39a" strokeWidth={1} transform={lidded ? undefined : 'rotate(-8 -14 -18)'} />
      {locked && <rect x={-3} y={-12} width={6} height={5} rx={1} fill="#6b6b6b" />}
    </g>
  )
}

/** Con cá đang tha: thân hai màu (lưng, bụng) và đuôi màu vây, đúng loài bị lấy (scene3d/fish.ts). Đầu cá hướng +x. */
function CarriedFish({ x, y, s, tint }: { x: number; y: number; s: number; tint: FishTint }) {
  return (
    <g data-testid="thief-fish-2d" data-back={tint.back} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-7 0 L-11 -3.6 L-11 3.6 Z" fill={tint.fin} />
      <ellipse cx={0} cy={0} rx={7.5} ry={2.9} fill={tint.belly} stroke={tint.back} strokeWidth={0.5} />
      <path d="M-7 -0.4 Q 0 -3.8 7.4 -0.4 Z" fill={tint.back} />
      <circle cx={4.6} cy={-0.6} r={0.7} fill="#111" />
    </g>
  )
}

function Shape({ kind, step, dig, flying, carry, calm, tint }: { kind: string; step: number; dig: number; flying: boolean; carry: boolean; calm: boolean; tint: FishTint }) {
  const fish = (x: number, y: number, s = 1) => carry && <CarriedFish x={x} y={y} s={s} tint={tint} />
  const lift = -step * 2
  switch (kind) {
    case 'meo':
      return (
        <g transform={`translate(0 ${lift})`}>
          <path d="M-12 -9 q -8 -6 -6 -14" stroke="#8a6c48" strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <ellipse cx={0} cy={-9} rx={11} ry={5.5} fill="#9a7b55" />
          <g transform={`rotate(${dig * 25} 9 -12)`}>
            <circle cx={11} cy={-13} r={4.6} fill="#9a7b55" />
            <path d="M8 -16 l1 -5 l3 4 M12 -17 l2 -4 l1.5 4.5" fill="#9a7b55" stroke="#9a7b55" strokeWidth={1} />
            {fish(16, -11, 0.7)}
          </g>
          {[-7, -3, 4, 8].map((x, i) => (
            <rect key={x} x={x} y={-5} width={2} height={5 + (i % 2 ? step : -step) * 1.2} fill="#7d6243" />
          ))}
        </g>
      )
    case 'gau_meo':
      return (
        <g transform={`translate(0 ${lift})`}>
          {[0, 1, 2, 3].map((j) => (
            <ellipse key={j} cx={-14 - j * 3.2} cy={-11 - j * 2} rx={2.6} ry={3.2} fill={j % 2 ? '#1d1d1b' : '#a5a59e'} />
          ))}
          <ellipse cx={0} cy={-10} rx={12} ry={6.5} fill="#7c7c76" />
          <g transform={`rotate(${dig * 20} 10 -13)`}>
            <circle cx={12} cy={-14} r={5.2} fill="#7c7c76" />
            <rect x={8} y={-16} width={9} height={3} fill="#161616" />
            <circle cx={15.5} cy={-12} r={2} fill="#e9e7df" />
            <path d="M9 -18 l1 -4 l2.5 3.5" fill="#7c7c76" />
          </g>
          {/* hai tay cầm cá */}
          {fish(17, -6, 0.8)}
          {[-7, -3, 4, 8].map((x, i) => (
            <rect key={x} x={x} y={-5} width={2.2} height={5 + (i % 2 ? step : -step) * 1.2} fill="#3a3a36" />
          ))}
        </g>
      )
    case 'gau':
      return (
        <g transform={`translate(0 ${lift})`}>
          <ellipse cx={0} cy={-22} rx={30} ry={17} fill="#3d2b1f" />
          <g transform={`rotate(${dig * 18} 26 -26)`}>
            <circle cx={30} cy={-28} r={11} fill="#3d2b1f" />
            <circle cx={24} cy={-38} r={4} fill="#3d2b1f" />
            <ellipse cx={39} cy={-25} rx={5} ry={4} fill="#6b4c34" />
            {fish(42, -20, 1.4)}
          </g>
          {[-20, -10, 10, 20].map((x, i) => (
            <rect key={x} x={x - 3} y={-9} width={7} height={9 + (i % 2 ? step : -step) * 2} fill="#2f2118" />
          ))}
        </g>
      )
    case 'ca_sau': {
      // cá sấu: thân dài sát đất, vảy lưng gồ, mõm dài quay sang phải (+x), đuôi quẫy theo step; đớp thì há mõm
      const wag = step * 10
      const jaw = dig * 9
      return (
        <g>
          <path d={`M-14 -4 Q -30 ${-5 + wag * 0.3} -46 ${-2 + wag}`} stroke="#4c553a" strokeWidth={5} fill="none" strokeLinecap="round" />
          <ellipse cx={0} cy={-5} rx={16} ry={5} fill="#4c553a" />
          <path d="M-12 -9 l2 -3 l2 3 M-5 -10 l2 -3 l2 3 M2 -10 l2 -3 l2 3 M9 -9 l2 -3 l2 3" stroke="#39412b" strokeWidth={1.2} fill="none" />
          <g transform={`rotate(${-jaw} 14 -5)`}>
            <path d="M12 -9 L30 -6 L31 -4 L12 -4 Z" fill="#4c553a" />
            <circle cx={16} cy={-9} r={2} fill="#4c553a" />
            <circle cx={16.4} cy={-9.4} r={0.8} fill="#d8b84a" />
            {fish(28, -3, 0.8)}
          </g>
          <path d="M12 -4 L30 -4 L29 -2 L12 -2 Z" fill="#8a8460" />
          {[-10, -5, 6, 11].map((x, i) => (
            <rect key={x} x={x} y={-1.5} width={3} height={2 + (i % 2 ? step : -step) * 0.8} fill="#3f4630" />
          ))}
        </g>
      )
    }
    case 'co':
      return flying ? (
        <g>
          <ellipse cx={0} cy={0} rx={10} ry={4} fill="#f4f4f4" />
          <path d={`M-4 -1 L-10 ${calm ? -12 : -14} L4 -2 Z`} fill="#ffffff" stroke="#d6d6d6" strokeWidth={0.6} />
          <path d="M9 -1 l8 -3" stroke="#f4f4f4" strokeWidth={2.4} strokeLinecap="round" />
          <path d="M17 -4 l6 1" stroke="#d9a42b" strokeWidth={1.4} />
          {fish(22, -1, 0.6)}
          <path d="M-9 1 l-9 2" stroke="#2c2a24" strokeWidth={1} />
        </g>
      ) : (
        <g>
          <path d="M-2 0 L-3 -16 M3 0 L2 -16" stroke="#2c2a24" strokeWidth={1.1} />
          <ellipse cx={0} cy={-19} rx={9} ry={4.5} fill="#f4f4f4" />
          <g transform={`rotate(${dig * 55} 6 -20)`}>
            <path d="M6 -21 q 3 -10 1 -16" stroke="#f4f4f4" strokeWidth={2.4} fill="none" strokeLinecap="round" />
            <circle cx={7} cy={-37} r={2.6} fill="#f4f4f4" />
            <path d="M9 -37 l8 1" stroke="#d9a42b" strokeWidth={1.4} />
            {fish(15, -35, 0.6)}
          </g>
        </g>
      )
    default:
      return null
  }
}

const GREY: FishTint = { back: '#7d8a7d', belly: '#c9d2c8', fin: '#9aa79a' }

export function Thieves2D({ runs, l, t, calm }: { runs: readonly ThiefRun[]; l: SceneLayout; t: number; calm: boolean }) {
  const order = new Map<number, number>()
  return (
    <g data-testid="thieves-2d">
      {runs.map((r) => {
        const i = order.get(r.wave) ?? 0
        order.set(r.wave, i + 1)
        const p = thief2d(r, i, l, t, calm)
        if (!p) return null
        return (
          <g key={r.id} data-testid="thief-2d" data-kind={r.kind} data-state={r.state} data-phase={thiefPhase(r, t).phase} opacity={p.alpha.toFixed(2)} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(p.face * l.k).toFixed(3)} ${l.k.toFixed(3)})`}>
            <Shape kind={r.kind} step={p.step} dig={p.dig} flying={p.flying} carry={p.carry} calm={calm} tint={carryLook(r)?.tint ?? GREY} />
          </g>
        )
      })}
    </g>
  )
}

export function Ducks2D({ n, l, t, floatX, surfaceAt, calm }: { n: number; l: SceneLayout; t: number; floatX: number; surfaceAt: (x: number) => number; calm: boolean }) {
  if (n <= 0) return null
  return (
    <g data-testid="ducks-2d" data-n={n}>
      {Array.from({ length: n }, (_, i) => {
        const d = duck2d(i, n, l, t, floatX, calm)
        const y = surfaceAt(d.x)
        const white = i % 3 === 0
        return (
          <g key={i} transform={`translate(${d.x.toFixed(1)} ${y.toFixed(1)}) scale(${(d.face * l.k * 1.3).toFixed(3)} ${(l.k * 1.3).toFixed(3)}) rotate(${(d.dive * 60).toFixed(1)})`}>
            <path d="M-9 0 q 0 -7 9 -7 q 7 0 9 4 l -2 3 Z" fill={white ? '#f1efe8' : '#7a6243'} />
            {d.dive < 0.5 && (
              <>
                <circle cx={6} cy={-9} r={3.6} fill={white ? '#f1efe8' : '#2f5a3a'} />
                <path d="M9 -9 l4 1 l-4 1 Z" fill="#e0a030" />
              </>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** Cỡ cá sấu mắc câu so với cá sấu trộm cá. */
const HOOKED_CAIMAN_2D = 1.2

/**
 * Mắc phải cá sấu (FightState.hookedCaiman): vẽ con cá sấu ở đầu dây thay cho bóng cá, mõm (lưỡi câu) quay về bờ
 * (bên trái, phía người câu), đuôi quẫy, mõm há ngoạm. Giảm chuyển động: nằm yên.
 */
export function HookedCaiman2D({ x, y, l, t, calm }: { x: number; y: number; l: SceneLayout; t: number; calm: boolean }) {
  const s = l.k * HOOKED_CAIMAN_2D
  const step = calm ? 0 : Math.sin(t / 90)
  const dig = calm ? 0 : Math.max(0, Math.sin(t / 160))
  const tilt = calm ? 0 : Math.sin(t / 420) * 8
  // gốc hình ở chân, mõm ở x = +31: lật hình (mõm sang trái) rồi lùi gốc sang phải cho mõm nằm đúng đầu dây
  return (
    <g data-testid="hooked-caiman-2d" transform={`translate(${(x + 31 * s).toFixed(1)} ${(y + 5 * s).toFixed(1)}) rotate(${tilt.toFixed(2)} ${(-31 * s).toFixed(1)} 0) scale(${(-s).toFixed(3)} ${s.toFixed(3)})`}>
      <Shape kind="ca_sau" step={step} dig={dig} flying={false} carry={false} calm={calm} tint={GREY} />
    </g>
  )
}

/** Cỡ cá sấu đớp mồi ở 2D (cá sấu mắc câu: HOOKED_CAIMAN_2D) */
export const CAIMAN_TAKE_2D = 2.4

/** Con cá mồi cá sấu ngậm đi: cá nhỏ màu bạc */
const BAIT_FISH: FishTint = { back: '#6f7f86', belly: '#dfe6e8', fin: '#8f9ca2' }

/**
 * Cá sấu đớp mồi cá sống (game/caimanTake.ts): mõm ở (x, y) là chỗ lưỡi câu; lao tới từ sâu phía xa, há mõm, đớp, lắc
 * đầu giằng mồi, rồi ngậm con cá mồi lặn đi. To gấp đôi cá sấu mắc câu (chủ dự án muốn thấy rõ, 2026-12-06).
 */
export function CaimanTake2D({ x, y, pose, l, calm }: { x: number; y: number; pose: TakePose; l: SceneLayout; calm: boolean }) {
  const s = l.k * CAIMAN_TAKE_2D
  // lao tới, lặn đi: chúi mũi theo hướng bơi
  const tilt = pose.stage === 'approach' ? -18 * pose.depth : pose.stage === 'dive' ? 22 * pose.depth : pose.shake * 7
  const fade = pose.stage === 'dive' ? 1 - pose.depth * 0.85 : 1
  return (
    <g data-testid="caiman-take-2d" data-stage={pose.stage} opacity={fade.toFixed(2)} transform={`translate(${(x + 31 * s).toFixed(1)} ${(y + 5 * s).toFixed(1)}) rotate(${tilt.toFixed(2)} ${(-31 * s).toFixed(1)} 0) scale(${(-s).toFixed(3)} ${s.toFixed(3)})`}>
      <Shape kind="ca_sau" step={calm ? 0 : pose.shake} dig={pose.jaw * 1.6} flying={false} carry={pose.carry} calm={calm} tint={BAIT_FISH} />
    </g>
  )
}
