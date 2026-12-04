import type { SceneLayout } from '../game/crossSection'
import { river2d } from '../game/riverLife'

/**
 * Sông Amazon trên mặt cắt 2D: gỗ trôi theo dòng và cá sấu bơi qua lại trên mặt nước (game/riverLife.ts river2d, cùng
 * nhịp với cảnh 3D). Chỉ vẽ phía ngoài phao một chút trở ra cho khỏi lẫn với phao, dây.
 */
export function River2D({ l, t, flood, calm, surfaceAt }: { l: SceneLayout; t: number; flood: boolean; calm: boolean; surfaceAt: (x: number) => number }) {
  const { logs, caimans } = river2d(t / 1000, flood, false, calm)
  const x0 = l.bankX + 30 * l.k
  const span = l.w - x0
  const at = (u: number) => x0 + u * span
  const inView = (x: number) => x > x0 - 10 * l.k && x < l.w + 30 * l.k
  return (
    <g data-testid="river-2d" data-logs={logs.length} data-caimans={caimans.length}>
      {logs.map((g, i) => {
        const x = at(g.u)
        if (!inView(x)) return null
        const s = l.k * g.size * 1.6
        const len = g.len * 14
        const y = surfaceAt(x) + g.bob * 40 * l.k
        return (
          <g key={`l${i}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`}>
            <rect x={-len / 2} y={-3.2} width={len} height={5.5} rx={2.6} fill="#5a4630" />
            <ellipse cx={len / 2} cy={-0.5} rx={1.4} ry={2.6} fill="#a08460" />
            <path d={`M${(-len * 0.2).toFixed(1)} -3 l-3 -6`} stroke="#4a3a28" strokeWidth={1.4} strokeLinecap="round" />
          </g>
        )
      })}
      {caimans.map((c, i) => {
        if (c.dive > 0.95) return null
        const x = at(c.u)
        if (!inView(x)) return null
        const s = l.k * c.size * 1.5
        const y = surfaceAt(x) + c.dive * 6 * l.k
        return (
          <g key={`c${i}`} data-testid="river-caiman-2d" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(c.face * s).toFixed(3)} ${s.toFixed(3)})`} opacity={(1 - c.dive).toFixed(2)}>
            {/* chỉ lưng gồ ghề, đỉnh đầu, mắt nhô khỏi mặt nước */}
            <path d="M-22 0 q 4 -3 10 -3 l 2 -1.5 l 2 1.5 l 3 -1.5 l 2 1.5 l 3 -1.5 l 2 1.5 q 6 0 10 1 q 4 -2 8 0 l 3 2 Z" fill="#3e4a2c" />
            <circle cx={12} cy={-2.6} r={1.3} fill="#c8b43a" />
          </g>
        )
      })}
    </g>
  )
}
