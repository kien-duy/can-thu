import { useId, useMemo } from 'react'
import { drawFish } from './fish'

/**
 * Hình một loài cá (SVG phẳng, low-poly). `silhouette`: chỉ bóng mờ đúng dáng loài (sổ tay, loài chưa câu),
 * màu theo `currentColor`. `label` rỗng thì hình chỉ để trang trí (aria-hidden).
 */
export function FishArt({ speciesId, silhouette = false, label, className }: { speciesId: string; silhouette?: boolean; label?: string; className?: string }) {
  const d = useMemo(() => drawFish(speciesId), [speciesId])
  const clip = `art-fish-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const }
  const cls = `art-fish${silhouette ? ' art-fish--shadow' : ''}${className ? ` ${className}` : ''}`
  if (silhouette)
    return (
      <svg viewBox="0 0 200 100" className={cls} data-species={speciesId} {...a11y}>
        <g fill="currentColor">
          {d.fins.map((f, i) => (
            <polygon key={i} points={f.points} />
          ))}
          <polygon points={d.body} />
          <polygon points={d.pectoral.points} opacity={0.6} />
        </g>
        {d.barbels.map((b, i) => (
          <polyline key={i} points={b} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" />
        ))}
      </svg>
    )
  return (
    <svg viewBox="0 0 200 100" className={cls} data-species={speciesId} {...a11y}>
      <defs>
        <clipPath id={clip}>
          <polygon points={d.body} />
        </clipPath>
      </defs>
      {d.fins.map((f, i) => (
        <polygon key={i} points={f.points} fill={f.fill} stroke={d.line} strokeWidth={0.6} strokeOpacity={0.35} strokeLinejoin="round" />
      ))}
      <g clipPath={`url(#${clip})`}>
        {d.facets.map((f, i) => (
          <polygon key={i} points={f.points} fill={f.fill} stroke={f.fill} strokeWidth={0.4} />
        ))}
        {d.marks.map((m, i) =>
          m.kind === 'circle' ? (
            <circle key={i} cx={m.cx} cy={m.cy} r={m.r} fill={m.fill} opacity={m.opacity} />
          ) : m.p.fill === 'none' ? (
            <polyline key={i} points={m.p.points} fill="none" stroke={d.line} strokeWidth={0.8} opacity={m.p.opacity} />
          ) : (
            <polygon key={i} points={m.p.points} fill={m.p.fill} opacity={m.p.opacity} />
          ),
        )}
      </g>
      <polygon points={d.body} fill="none" stroke={d.line} strokeWidth={0.8} strokeOpacity={0.5} strokeLinejoin="round" />
      <polyline points={d.gill} fill="none" stroke={d.line} strokeWidth={1} strokeOpacity={0.55} strokeLinejoin="round" />
      <polygon points={d.pectoral.points} fill={d.pectoral.fill} opacity={d.pectoral.opacity} />
      {d.barbels.map((b, i) => (
        <polyline key={i} points={b} fill="none" stroke={d.line} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <circle cx={d.eye.cx} cy={d.eye.cy} r={d.eye.r + 1.1} fill={d.eye.ring} />
      <circle cx={d.eye.cx} cy={d.eye.cy} r={d.eye.r * 0.72} fill="#141a1c" />
      <circle cx={d.eye.cx - d.eye.r * 0.3} cy={d.eye.cy - d.eye.r * 0.3} r={Math.max(0.7, d.eye.r * 0.22)} fill="#ffffff" />
    </svg>
  )
}
