import type { CSSProperties } from 'react'
import { readDevice } from '../game/prefs'
import { useGame } from '../game/store'
import { useT } from '../i18n'
import type { ThiefRun } from '../sim/thieves'
import { IconAlert } from './icons'
import '../styles/thieves.css'

const TOUCH = readDevice().coarse

/** Con đang tới thùng (đã hiện ra, chưa bị đuổi, chưa lấy cá) lúc `t`. */
export function comingThieves(s: { thieves: readonly ThiefRun[] }, t: number): ThiefRun[] {
  return s.thieves.filter((r) => r.state === 'coming' && r.spawnAt <= t)
}

/**
 * Nút "Đuổi mèo" / "Đuổi 3 con mèo" (kẻ trộm cá, sim/thieves.ts): một hàng riêng trên cùng thanh hành động, nên không
 * đè nút chính, nút dòng ◀ ▶ hay mặt kéo cá; hiện cả trong trận kéo. Mỗi lần bấm đuổi một con (con gần lấy cá nhất):
 * trên điện thoại một cú chạm là xong, đợt đông thì chạm thêm. Phím Q (controls.ts) làm như bấm nút.
 * Thanh nhỏ dưới chữ: còn bao lâu con gần nhất lấy cá.
 */
export function ThiefChase() {
  const t = useT()
  const now = useGame((s) => Math.floor(s.now / 100) * 100)
  const thieves = useGame((s) => s.thieves)
  const coming = comingThieves({ thieves }, now)
  if (coming.length === 0) return null
  const first = [...coming].sort((a, b) => a.deadline - b.deadline)[0]!
  const kind = first.kind
  const label = coming.length > 1 ? t(`thief.chaseN.${kind}` as 'thief.chaseN.meo', { n: coming.length }) : t(`thief.chase.${kind}` as 'thief.chase.meo')
  const left = Math.max(0, Math.min(1, (first.deadline - now) / Math.max(1, first.deadline - first.spawnAt)))
  const chase = () => useGame.getState().chaseThief()
  return (
    <div className="thief-row">
      <button
        type="button"
        className={`thief-chase${left < 0.3 ? ' is-late' : ''}`}
        data-testid="chase-thief"
        data-kind={kind}
        data-count={coming.length}
        aria-label={TOUCH ? label : t('thief.chaseKey', { label })}
        title={TOUCH ? undefined : t('thief.chaseKey', { label })}
        // chạm: bắt ngay lúc ngón tay xuống (ngón kia có thể đang giữ nút kéo cá); bàn phím (Enter, Space) qua onClick
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return
          e.preventDefault()
          chase()
        }}
        onClick={(e) => {
          if (e.detail === 0) chase()
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <IconAlert size={18} />
        <span className="thief-chase__label">{label}</span>
        {!TOUCH && (
          <kbd className="thief-chase__key" aria-hidden="true">
            Q
          </kbd>
        )}
        <span className="thief-chase__time" aria-hidden="true" style={{ '--left': left } as CSSProperties} />
      </button>
    </div>
  )
}
