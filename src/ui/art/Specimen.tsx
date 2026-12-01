import type { CSSProperties } from 'react'
import { DIAL_SWEEP_DEG, needleDeg, rulerMarks, scaleCapacityG } from '../../game/specimen'
import { kgShort } from '../../i18n'
import { fishSpan } from './photos'

/** Bề ngang ảnh cá (đơn vị SVG của thước = điểm ảnh của ảnh 640 × 320, nên thước khớp đúng bề ngang ảnh). */
const W = 640

/**
 * Thước đo nằm ngay dưới ảnh cá trên thẻ tiêu bản: số 0 ở mõm, vạch có chấm màu ở chóp đuôi đúng bằng chiều dài
 * ước tính (src/game/specimen.ts), nên thước khớp với dòng "dài khoảng N cm". Chỉ để nhìn (aria-hidden): chiều dài đã
 * có bằng chữ. `compact`: bản nhỏ trong Sổ tay, vạch thưa và số to hơn để còn đọc được khi ảnh chỉ rộng ~120 px.
 */
export function SpecimenRuler({ speciesId, lengthCm, compact = false }: { speciesId: string; lengthCm: number; compact?: boolean }) {
  const span = fishSpan(speciesId)
  const x0 = span.x0 * W
  const x1 = span.x1 * W
  const font = compact ? 40 : 24
  const h = compact ? 74 : 46
  const marks = rulerMarks({ lengthCm, x0, x1, width: W - 4, minGap: compact ? 18 : 9, labelGap: compact ? 120 : 70 })
  const major = compact ? 24 : 16
  const minor = compact ? 12 : 8
  return (
    <svg className={`spec-ruler${compact ? ' spec-ruler--compact' : ''}`} viewBox={`0 0 ${W} ${h}`} aria-hidden="true" data-length-cm={lengthCm.toFixed(1)}>
      <rect x={1} y={1} width={W - 2} height={h - 2} rx={compact ? 8 : 5} className="spec-ruler__bar" />
      {marks.map((m) => (
        <g key={m.cm}>
          <line x1={m.x} x2={m.x} y1={1} y2={m.kind === 'major' ? major : minor} className="spec-ruler__tick" strokeWidth={compact ? 3 : 1.6} />
          {m.label && (
            <text x={m.x} y={major + font * 0.95} fontSize={font} textAnchor={m.cm === 0 ? 'start' : 'middle'} dx={m.cm === 0 ? -1 : 0}>
              {m.cm}
            </text>
          )}
        </g>
      ))}
      <path d={`M${x1} ${major + 2}l${compact ? 9 : 6} ${compact ? 13 : 9}h-${compact ? 18 : 12}z`} className="spec-ruler__tail" />
      <line x1={x1} x2={x1} y1={1} y2={major + 2} className="spec-ruler__tail-line" strokeWidth={compact ? 4 : 2.4} />
    </svg>
  )
}

/**
 * Cân đồng hồ nhỏ: kim quay từ 0, vượt quá một chút rồi lắc về đúng cân nặng con cá (CSS, tắt khi giảm chuyển động).
 * Mức cân chọn theo con cá (1, 2, 5, 10… kg). Chỉ để nhìn (aria-hidden): cân nặng đã có bằng chữ ngay bên cạnh.
 */
export function ScaleDial({ weightG }: { weightG: number }) {
  const cap = scaleCapacityG(weightG)
  const deg = needleDeg(weightG, cap)
  const ticks = 21
  const cx = 32
  const cy = 32
  return (
    <svg className="spec-dial" viewBox="0 0 64 64" aria-hidden="true" data-capacity-g={cap} style={{ '--deg': `${deg}deg`, '--deg0': `${-DIAL_SWEEP_DEG / 2}deg` } as CSSProperties}>
      <circle cx={cx} cy={cy} r={30} className="spec-dial__rim" />
      <circle cx={cx} cy={cy} r={26.5} className="spec-dial__face" />
      {Array.from({ length: ticks }, (_, i) => {
        const a = ((-DIAL_SWEEP_DEG / 2 + (i * DIAL_SWEEP_DEG) / (ticks - 1)) * Math.PI) / 180
        const big = i % 5 === 0
        const r1 = big ? 19.5 : 22
        return <line key={i} x1={cx + Math.sin(a) * r1} y1={cy - Math.cos(a) * r1} x2={cx + Math.sin(a) * 25} y2={cy - Math.cos(a) * 25} className="spec-dial__tick" strokeWidth={big ? 1.6 : 0.8} />
      })}
      <text x={cx} y={cy + 15} fontSize={7.5} textAnchor="middle" className="spec-dial__cap">
        {kgShort(cap, 0)} kg
      </text>
      <g className="spec-dial__needle">
        <path d={`M${cx - 1.6} ${cy + 4}L${cx} ${cy - 23}L${cx + 1.6} ${cy + 4}z`} />
      </g>
      <circle cx={cx} cy={cy} r={2.8} className="spec-dial__pin" />
    </svg>
  )
}
