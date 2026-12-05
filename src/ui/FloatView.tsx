import { floatPose, type FloatPose } from '../game/pose'
import { useGame } from '../game/store'
import { t as tr, useT } from '../i18n'
import { waitStatus } from '../sim/game'
import { baitOffsetCm } from '../sim/setup'
import { setupFor } from '../game/player'
import { DEFAULT_LOOK, lookOf } from '../game/cosmetics'
import { setTips, useTips } from '../game/tips'
import type { ReactNode } from 'react'
import { FishOnIcon, FloatIcon, RodIcon } from './HudIcons'

/** Cận cảnh phao bằng SVG: khung phao trong chế độ 3D, cả màn hình ở chế độ văn phòng, và kho nhịp phao. */
const SEGMENTS = 10
const SEG = 22 // px mỗi nấc
const ABOVE = 2 // nấc câu: 2 nấc nổi trên mặt nước (vạch nấc bên trái khung)

export interface XRay {
  /** mồi cách đáy bao nhiêu cm (âm = treo lửng) */
  baitOffsetCm: number
  /** có cá đang quanh mồi */
  fishNear: boolean
}

export function FloatSvg({
  pose,
  label,
  labelIcon,
  alert,
  xray,
  width = 120,
  height = 320,
  colours = DEFAULT_LOOK.floatColours,
  skin = 'mac_dinh',
  fit = 'meet',
  lineColour,
}: {
  pose: FloatPose
  label?: string
  /** biểu tượng trạng thái (khi phao chưa quăng hoặc cá đang kéo); chữ `label` chỉ ở tooltip và cho trình đọc màn hình */
  labelIcon?: ReactNode
  alert?: boolean
  xray?: XRay
  width?: number
  height?: number
  /** màu các nấc phao (đồ trang trí "Màu phao"), lặp từ ngọn xuống */
  colours?: readonly string[]
  /** id đồ trang trí đang dùng, cho data-float-skin */
  skin?: string
  /** 'slice': phủ kín khung, cắt bớt trên dưới quanh mặt nước (cửa sổ nổi, ui/PipView.tsx); mặc định giữ trọn hình */
  fit?: 'meet' | 'slice'
  /** đang thử màu dây (Cửa hàng → Thử): vẽ dây trên phao bằng màu đó, đậm hơn cho dễ thấy; không có thì nét mờ như cũ */
  lineColour?: string
}) {
  const waterY = 150
  const topY = waterY - (ABOVE - pose.sink) * SEG
  const floatBottom = topY + SEGMENTS * SEG + 70
  // dưới nước: đáy cách chân phao một khoảng cố định trên hình; mồi lệch theo baitOffsetCm (1 cm = 1,4 px, có kẹp)
  const bottomY = height - 14
  const baitY = Math.min(bottomY, Math.max(floatBottom + 20, bottomY + (xray ? -Math.max(-40, Math.min(40, -xray.baitOffsetCm)) * 1.4 : 0)))
  const cx = width / 2
  return (
    <figure className="float-view" data-alert={alert ? 'on' : 'off'} data-float-skin={skin} aria-label={tr('float.aria')} title={tr('float.marksTitle', { n: ABOVE })}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio={fit === 'slice' ? 'xMidYMid slice' : undefined} role="img" aria-hidden="true" style={{ width: '100%', height: '100%' }}>
        <defs>
          <linearGradient id="fv-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--water-deep)" stopOpacity="0.55" />
            <stop offset="1" stopColor="var(--water-deep)" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={width} height={waterY} fill="var(--sky, #dfe9ee)" />
        <rect x="0" y={waterY} width={width} height={height - waterY} fill="url(#fv-water)" />
        {xray && <rect x="0" y={bottomY} width={width} height={height - bottomY} fill="#5b4630" opacity="0.8" />}
        {pose.visible ? (
          <g transform={`rotate(${(pose.tilt * 180) / Math.PI} ${cx} ${waterY})`}>
            <line x1={cx} x2={cx} y1={0} y2={topY} stroke={lineColour ?? 'var(--text-muted)'} strokeWidth={lineColour ? 2 : 0.8} />
            {Array.from({ length: SEGMENTS }, (_, i) => (
              <rect key={i} x={cx - 4} y={topY + i * SEG} width={8} height={SEG - 2} rx={2} fill={colours[i % colours.length]} opacity={topY + i * SEG > waterY ? 0.55 : 1} />
            ))}
            <rect x={cx - 6} y={topY + SEGMENTS * SEG} width={12} height={70} rx={6} fill="#E8DCC3" opacity={0.6} />
            {xray && (
              <g>
                <line x1={cx} x2={cx} y1={floatBottom} y2={baitY - 18} stroke="#ECE6DA" strokeWidth="0.8" />
                <rect x={cx - 3} y={baitY - 24} width={6} height={6} fill="#8a8f96" />
                <line x1={cx} x2={cx - 10} y1={baitY - 18} y2={baitY} stroke="#ECE6DA" strokeWidth="0.6" />
                <line x1={cx} x2={cx + 10} y1={baitY - 18} y2={baitY - 6} stroke="#ECE6DA" strokeWidth="0.6" />
                <circle cx={cx - 10} cy={baitY} r={3.5} fill="#E8B86B" />
                <circle cx={cx + 10} cy={baitY - 6} r={3.5} fill="#E8B86B" />
              </g>
            )}
          </g>
        ) : null}
        {xray && pose.visible && xray.fishNear && <ellipse className="fish-shadow" cx={cx + 22} cy={baitY - 8} rx={22} ry={7} fill="#0f1a1f" opacity="0.55" />}
        <line x1="0" x2={width} y1={waterY} y2={waterY} stroke="var(--on-water)" strokeOpacity="0.6" />
        {/* vạch nấc câu (cố định theo mặt nước): lúc yên ngọn phao nổi đúng ABOVE nấc; ngọn lệch khỏi vạch là cá động mồi */}
        <g className="float-view__marks" stroke="var(--text-muted)" strokeWidth="1.2">
          <path d={`M10 ${waterY - ABOVE * SEG} h6 M10 ${waterY - ABOVE * SEG} V${waterY} M10 ${waterY - SEG} h4`} fill="none" />
          <text x="19" y={waterY - ABOVE * SEG + 9} fontSize="9" fill="var(--text-muted)" stroke="none">
            {tr('float.marks', { n: ABOVE })}
          </text>
        </g>
      </svg>
      {/* trạng thái khung phao chỉ bằng icon (chưa quăng: cần; cá đang kéo: cá); chữ ở tooltip và trình đọc màn hình */}
      {!pose.visible && label && (
        <figcaption className="float-view__status" data-testid="float-status" title={label}>
          {labelIcon}
          <span className="sr-only">{label}</span>
        </figcaption>
      )}
    </figure>
  )
}

export function FloatView({ size = 'inset' }: { size?: 'inset' | 'full' }) {
  const game = useGame((s) => s.game)
  const now = useGame((s) => s.now)
  const prefs = useGame((s) => s.prefs)
  const t = useT()
  const player = useGame((s) => s.player)
  const tryOn = useGame((s) => s.tryOn)
  const loc = useGame((s) => s.cfg.location)
  // đang thử phao hay dây ở Cửa hàng mà chưa quăng: vẽ phao đứng yên để xem món đang thử
  const pose0 = floatPose(game, now)
  const trying = tryOn?.slot === 'float' || tryOn?.slot === 'line'
  const pose = trying && !pose0.visible ? { ...pose0, visible: true, sink: 0, tilt: 0 } : pose0
  const look = lookOf(player, tryOn)
  const w = waitStatus(game, now)
  const collapsed = useTips((s) => s.floatCollapsed)
  const fishOn = game.phase === 'fighting' || game.phase === 'landable'
  // cá đang quanh mồi (rỉa, cửa sổ giật, giữa hai đợt rỉa): điện thoại phóng to khung phao cho dễ đọc, xong lượt thì thu lại
  const zoom = size === 'inset' && (w === 'nibbling' || w === 'window' || w === 'after')
  const xray: XRay | undefined = prefs.xray ? { baitOffsetCm: baitOffsetCm(loc, setupFor(player, loc, 27)), fishNear: w === 'nibbling' || w === 'window' } : undefined
  return (
    <div data-testid="float-view" className={`float-frame float-frame--${size} float-frame--${prefs.floatSize}${collapsed && size === 'inset' ? ' is-collapsed' : ''}`} data-alert={w === 'nibbling' || w === 'window' ? 'on' : 'off'} data-zoom={zoom ? 'on' : 'off'}>
      {/* điện thoại: thu khung phao thành một nút tròn nhỏ (nút nhấp nháy khi cá động phao); máy tính không có nút này */}
      {size === 'inset' && (
        <button
          type="button"
          className="ghost float-frame__toggle"
          data-testid="float-toggle"
          aria-expanded={!collapsed}
          aria-label={collapsed ? t('float.expand') : t('float.collapse')}
          title={collapsed ? t('float.expand') : t('float.collapse')}
          onClick={() => setTips({ floatCollapsed: !collapsed })}
        >
          {collapsed ? <FloatIcon /> : <span aria-hidden="true">–</span>}
        </button>
      )}
      <FloatSvg
        pose={pose}
        alert={w === 'nibbling' || w === 'window'}
        xray={xray}
        colours={look.floatColours}
        skin={look.floatId}
        lineColour={tryOn?.slot === 'line' ? look.line2d : undefined}
        label={fishOn ? t('float.fighting') : t('float.notCast')}
        labelIcon={fishOn ? <FishOnIcon /> : <RodIcon />}
      />
    </div>
  )
}
