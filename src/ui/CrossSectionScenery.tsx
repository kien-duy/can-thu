import { memo, useMemo } from 'react'
import type { Npc } from '../content'
import type { WeatherLook } from '../game/crossSection'
import { clouds, crossSectionScenery, farSlotX, moonAt, rainStreaks, type SceneryFrame, stars, sunAt } from '../game/crossSectionScenery'
import type { SkylineTheme } from '../game/crossSection'
import { sceneryPalette, skyStops } from './sceneryPalette'

/**
 * Cảnh vật của mặt cắt 2D: trời theo giờ và thời tiết, phông xa, bờ xa, hàng xóm. Nằm dưới mọi thứ khác (nước,
 * bờ, cá, phao, người câu, thú ghé của CrossSection.tsx). Hình lấy từ game/crossSectionScenery.ts, màu từ sceneryPalette.ts.
 *
 * Nhẹ máy: vẽ ở SVG riêng nằm dưới SVG chính (CrossSection vẽ lại SVG chính mỗi khung hình; lớp này chỉ vẽ lại khi
 * đổi khung, địa điểm, giờ (10 phút một lần), thời tiết hay hàng xóm), không có chuyển động; chỉ đèn lồng đêm lập loè và
 * mưa rơi, ở một lớp nhỏ riêng phía trên, tắt khi giảm chuyển động. Trên WebKit, cảnh vật nằm chung SVG có chuyển động
 * từng khung làm trang chậm hẳn (e2e quăng nhẹ/mạnh không phân biệt được), nên tách lớp.
 */

export interface FarNeighbour {
  npc: Pick<Npc, 'id' | 'shirt' | 'hat'>
  slot: number
}

interface Props {
  theme: SkylineTheme
  frame: SceneryFrame
  hour: number
  weather: WeatherLook
  calm: boolean
  stallSide: -1 | 1 | null
  /** tên quán nước (biển tên ở bờ xa); không có quán thì bỏ trống */
  stallName?: string
  neighbours: readonly FarNeighbour[]
}

const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`

const CSS = `
.css-glow{animation:css-glow 2.8s ease-in-out infinite alternate}
.css-rain{animation:css-rain .9s linear infinite}
@keyframes css-glow{from{opacity:.55}to{opacity:.95}}
@keyframes css-rain{from{transform:translateY(0)}to{transform:translateY(var(--css-fall))}}
@media (prefers-reduced-motion: reduce){.css-glow,.css-rain{animation:none}}
`

/** Lớp SVG riêng, nằm dưới SVG chính của mặt cắt: trình duyệt vẽ một lần rồi giữ, không vẽ lại theo từng khung. */
const LAYER = { position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', willChange: 'transform' } as const

function SceneryImpl({ theme, frame, hour, weather, calm, stallSide, stallName, neighbours }: Props) {
  const { w, h, waterY, k } = frame
  const scene = useMemo(() => crossSectionScenery(theme, frame, stallSide, weather === 'flood'), [theme, frame, stallSide, weather])
  const pal = useMemo(() => sceneryPalette(theme, hour, weather), [theme, hour, weather])
  const cloudPaths = useMemo(() => clouds(theme, frame, pal.overcast), [theme, frame, pal.overcast])
  const starPath = useMemo(() => (pal.clearNight ? stars(frame) : ''), [frame, pal.clearNight])
  const rainPath = useMemo(() => (pal.rain ? rainStreaks(frame, pal.rain) : ''), [frame, pal.rain])
  const { sky } = pal
  const sun = pal.night || sky.glowAmt <= 0 ? null : sunAt(hour, frame)
  const moon = pal.clearNight ? moonAt(frame) : null
  const lights = pal.night && scene.lights.length > 0
  const box = `0 0 ${w} ${h}`
  return (
    <>
      <svg viewBox={box} width={w} height={h} style={LAYER} aria-hidden="true" data-testid="scenery-2d" data-theme={theme} data-phase={sky.phase}>
        <defs>
          <linearGradient id="css-sky" x1="0" y1="0" x2="0" y2="1">
            {skyStops(sky.zenith, sky.horizon).map((s) => (
              <stop key={s.offset} offset={s.offset} stopColor={s.colour} />
            ))}
          </linearGradient>
          {moon && (
            <radialGradient id="css-halo-moon">
              <stop offset="0.4" stopColor="#dfe8f4" stopOpacity="0.25" />
              <stop offset="1" stopColor="#dfe8f4" stopOpacity="0" />
            </radialGradient>
          )}
          {sun && (
            <radialGradient id="css-sun">
              <stop offset="0" stopColor={sky.glow} stopOpacity={sky.glowAmt} />
              <stop offset="1" stopColor={sky.glow} stopOpacity="0" />
            </radialGradient>
          )}
        </defs>

        {/* trời: màu theo giờ, thời tiết (cùng bảng màu cảnh 3D); mặt trời, trăng, sao, mây */}
        <rect x="0" y="0" width={w} height={waterY + 6 * k} fill="url(#css-sky)" />
        {starPath && <path d={starPath} fill="#e8eef6" fillOpacity="0.8" data-testid="stars-2d" />}
        {moon && (
          <g data-testid="moon-2d">
            <circle cx={moon.x} cy={moon.y} r={moon.r * 2.4} fill="url(#css-halo-moon)" />
            <circle cx={moon.x} cy={moon.y} r={moon.r} fill="#f6f8f0" />
          </g>
        )}
        {sun && (
          <g data-testid="sun-2d">
            <circle cx={sun.x} cy={sun.y} r={70 * k} fill="url(#css-sun)" />
            <circle cx={sun.x} cy={sun.y} r={8 * k} fill={sky.phase === 'dusk' ? '#ffd9a8' : '#fff8e6'} fillOpacity={0.5 + sky.glowAmt * 0.5} />
          </g>
        )}
        <path d={cloudPaths.join('')} fill={sky.cloud} fillOpacity={pal.overcast ? 0.75 : 0.85} />

        {/* phông xa → bờ xa → đồ trên bờ → sát mặt nước; mỗi nhóm cùng màu là một path */}
        <g data-testid="skyline-2d" data-theme={theme}>
          {scene.batches.map((b, i) =>
            b.stroke ? (
              <path key={i} d={b.d} fill="none" stroke={pal.paint(b.paint, b.depth)} strokeWidth={b.stroke} strokeLinecap="round" strokeOpacity={b.opacity} data-paint={b.paint} />
            ) : (
              <path key={i} d={b.d} fill={pal.paint(b.paint, b.depth)} fillOpacity={b.paint === 'hi' && pal.night ? (b.opacity ?? 1) * 0.25 : b.opacity} data-paint={b.paint} />
            ),
          )}
        </g>

        {/* biển tên quán (tên theo địa điểm, theo ngôn ngữ): bảng gỗ trên mái bạt, cùng sương với quán */}
        {scene.sign && stallName && (
          <g data-testid="stall-sign-2d">
            <rect x={scene.sign.x - scene.sign.w / 2} y={scene.sign.y} width={scene.sign.w} height={scene.sign.h} rx={1.2 * k} fill={pal.paint('counter', scene.sign.depth)} />
            <text
              x={scene.sign.x}
              y={scene.sign.y + scene.sign.h * 0.72}
              textAnchor="middle"
              fontSize={scene.sign.font}
              fontWeight={700}
              fontFamily="system-ui, sans-serif"
              fill={pal.paint('houseD', scene.sign.depth)}
              textLength={stallName.length * scene.sign.font * 0.52 > scene.sign.w * 0.92 ? scene.sign.w * 0.92 : undefined}
              lengthAdjust="spacingAndGlyphs"
            >
              {stallName}
            </text>
          </g>
        )}

        {/* hàng xóm câu ở bờ xa: dáng ngồi nhỏ, áo theo màu từng người (hồ dịch vụ thì ngồi dưới ô dù) */}
        <g data-testid="neighbours-2d">
          {neighbours.map(({ npc, slot }) => {
            const x = farSlotX(frame, slot)
            const y = scene.groundY + 0.5 * k
            const s = k * 0.55
            return (
              <g key={npc.id} data-npc={npc.id} transform={`translate(${pt(x, y)}) scale(${s.toFixed(3)})`}>
                <path d="M-6 0 L-6 -10 L6 -10" stroke="#2f2a24" strokeWidth={2} fill="none" />
                <rect x={-4} y={-30} width={9} height={18} rx={3} fill={npc.shirt} />
                <circle cx={0} cy={-35} r={5} fill="#d9a77c" />
                <path d="M-10 -36 L0 -46 L10 -36 Z" fill={npc.hat} />
                <path d="M4 -22 L44 -52" stroke="#5b4630" strokeWidth={1.6} />
                <path d={`M44 -52 Q50 -20 52 ${(((waterY - y) / s) | 0) + 2}`} stroke="#e6dfc8" strokeWidth={0.6} fill="none" />
              </g>
            )
          })}
        </g>
      </svg>

      {/* chuyển động nhẹ ở lớp riêng (đèn lồng đêm, mưa), để lớp cảnh vật bên dưới không phải vẽ lại */}
      {(lights || rainPath) && (
        <svg viewBox={box} width={w} height={h} style={LAYER} aria-hidden="true">
          {!calm && <style>{CSS}</style>}
          {lights && (
            <>
              <defs>
                <radialGradient id="css-halo">
                  <stop offset="0" stopColor="#ffc46a" stopOpacity="0.7" />
                  <stop offset="1" stopColor="#ffb24a" stopOpacity="0" />
                </radialGradient>
              </defs>
              <g data-testid="lanterns-2d" fill="url(#css-halo)">
                {scene.lights.map((l, i) => (
                  <circle key={i} cx={l.x} cy={l.y} r={l.r * 4} className={calm ? undefined : 'css-glow'} />
                ))}
              </g>
            </>
          )}
          {rainPath && (
            <g style={{ ['--css-fall' as string]: `${waterY.toFixed(0)}px` }}>
              <path d={rainPath} className={calm ? undefined : 'css-rain'} stroke="#dfe8ee" strokeWidth={Math.max(0.8, 0.9 * k)} strokeLinecap="round" strokeOpacity="0.35" fill="none" data-testid="rain-2d" />
            </g>
          )}
        </svg>
      )}
    </>
  )
}

export const CrossSectionScenery = memo(SceneryImpl)
