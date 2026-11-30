import { type CSSProperties, useEffect, useState } from 'react'
import { activeTitle } from '../game/achievements'
import { actionFor, announceFor, hintIsAnnounced } from '../game/hints'
import { chumLevel, levelOf } from '../game/player'
import { readDevice } from '../game/prefs'
import { bowlLabel, clockLabel, dayPart, weatherLabel } from '../game/labels'
import { kg, useGame } from '../game/store'
import { setTips, showKeys, soundTipDue, useTips } from '../game/tips'
import { nm, num, t as tr, useT } from '../i18n'
import { CHARGE_FULL_MS, chargePower, MIN_POWER } from '../sim/game'
import { localHour } from '../sim/world'
import { primaryDown, primaryUp, steer } from './controls'
import { BaitIcon, ChumIcon, FishDirIcon, HookIcon } from './HudIcons'
import { xu } from '../i18n'
import { shiftRemaining } from './Shift'

export function StatusCard() {
  const t = useT()
  const minute = useGame((s) => Math.floor(s.now / 1000)) // vẽ lại mỗi giây là đủ
  const session = useGame((s) => s.session)
  const loc = useGame((s) => s.cfg.location)
  const keepnet = useGame((s) => s.keepnet)
  const coins = useGame((s) => s.player.coins)
  const xp = useGame((s) => s.player.xp)
  const title = useGame((s) => activeTitle(s.player))
  const repoKind = useGame((s) => s.repo.kind)
  // điện thoại: thẻ gọn một hàng (giờ, hồ, ca còn, xu); chạm vào thẻ để xem thời tiết, rọng, cấp (máy tính luôn hiện đủ)
  const [open, setOpen] = useState(false)
  const at = minute * 1000
  const w = session?.weather
  const totalG = keepnet.reduce((a, c) => a + c.weightG, 0)
  return (
    <section className={`card status${open ? ' is-open' : ''}`} aria-label={t('hud.status')}>
      <button type="button" className="status__toggle" data-testid="status-toggle" aria-expanded={open} aria-label={t('hud.statusMore')} onClick={() => setOpen(!open)} />
      <div className="status__time">
        <strong>{clockLabel(at)}</strong> <span className="status__more">{dayPart(localHour(at))}</span>
      </div>
      <div>
        {nm(loc)}
        {session?.plannedEndAt && (
          <span className="muted">
            {' · '}
            {t('hud.left')} <span data-testid="shift-left">{shiftRemaining(session.plannedEndAt, at)}</span>
          </span>
        )}
        {session && !session.plannedEndAt && <span className="muted"> · {t('hud.free')}</span>}
      </div>
      {w && (
        <div className="muted status__more">
          {t('hud.weather', { sky: weatherLabel(w.kind), air: num(w.tempC, { max: 1 }), water: num(w.waterTempC, { max: 1 }) })}
        </div>
      )}
      <div className="muted status__more">{t('hud.keepnet', { n: keepnet.length, kg: kg(totalG) })}</div>
      <div className="muted">
        <span data-testid="hud-coins">{xu(coins)}</span>
        <span className="status__more">
          {' · '}
          {t('hud.level', { n: levelOf(xp) })}
          {title && (
            <>
              {' · '}
              <span className="status__title" data-testid="hud-title">
                {title}
              </span>
            </>
          )}
        </span>
      </div>
      <div className="muted small status__save">{repoKind === 'server' ? t('hud.saveServer') : t('hud.saveLocal')}</div>
    </section>
  )
}

/** Tên mồi ngắn cho chip (bỏ phần mô tả trong ngoặc). */
const shortBait = (name: string) => name.replace(/\s*\(.*\)\s*$/, '')

export function ActionBar() {
  const t = useT()
  const game = useGame((s) => s.game)
  const now = useGame((s) => s.now)
  const hasBait = useGame((s) => !!s.player.bowl && s.player.bowl.uses > 0)
  const soundTip = useSoundTip()
  const bowl = useGame((s) => s.player.bowl)
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const chum = useGame((s) => chumLevel(s.player, s.cfg.location.id, Math.floor(s.now / 5000) * 5000))
  const tips = useTips()
  const canChum = game.phase === 'ready' || game.phase === 'result'
  // nút xả mồi đứng yên chỗ cũ (chỉ mờ đi) lúc đang nạp, đang chờ phao, để nút chính không nhảy chỗ
  const a = actionFor(game, now, { hasBait, sounded: !soundTip, fightStyle, touch: TOUCH })
  const charging = game.phase === 'charging'
  const power = charging && game.chargeStartedAt ? chargePower(game.chargeStartedAt, now) : 0
  const fighting = game.phase === 'fighting' || game.phase === 'landable'
  // lần đầu thả vội: hiện hình bàn tay giữ nút cho tới khi quăng được một lần
  const coach = !tips.castCoached && game.phase === 'result' && game.result?.kind === 'short_cast'
  // mở Chuẩn bị một lần là thôi nhắc dò đáy; quăng được một lần là thôi hướng dẫn giữ nút
  useEffect(
    () =>
      useGame.subscribe((s, p) => {
        if (s.panel === 'tray' && p.panel !== 'tray') setTips({ prepOpened: true })
        if (coachSeen && s.game.phase === 'sinking' && p.game.phase === 'charging') setTips({ castCoached: true })
      }),
    [],
  )
  const baitName = bowl ? bowlLabel(bowl.label) : ''
  const baitFull = bowl ? t('hud.bait', { name: baitName, n: bowl.uses }) : ''
  return (
    <section className={`action${fighting ? ' action--fight' : ''}`}>
      {coach && <CastCoach />}
      <div className="action__hint-row">
        {/* lời gợi ý đổi liên tục trong trận kéo nên không đặt trong vùng aria-live; trình đọc màn hình nghe Announcer.
            Ngoài trận kéo Announcer đọc đúng câu này, nên bản trên màn hình ẩn khỏi trình đọc để không gặp hai lần. */}
        <p className={`action__hint${a.urgent ? ' is-urgent' : ''}`} data-testid="hint" aria-hidden={hintIsAnnounced(game) || undefined}>
          {a.hint}
        </p>
        {soundTip && game.phase === 'ready' && hasBait && (
          <button type="button" className="ghost action__hint-x" data-testid="sound-tip-off" aria-label={t('hud.soundTipOff')} title={t('hud.soundTipOff')} onClick={() => setTips({ soundTipOff: true })}>
            ×
          </button>
        )}
      </div>
      <Announcer />
      {fighting && game.fight && <FightBars />}
      <div className="action__main">
        <button
          type="button"
          className={`action__button${a.urgent ? ' is-urgent' : ''}${charging ? ' is-charging' : ''}`}
          data-testid="primary"
          data-power={charging ? power.toFixed(2) : undefined}
          style={charging ? ({ '--power': power } as CSSProperties) : undefined}
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId) // giữ nút dù ngón tay trượt ra ngoài
            } catch {
              /* thiết bị không hỗ trợ */
            }
            primaryDown()
          }}
          onPointerUp={primaryUp}
          onPointerCancel={primaryUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {charging && <span className="action__charge" />}
          <span className="action__label">{a.label}</span>
          {/* thanh lực: hiện sẵn (rỗng) lúc chờ quăng để người mới thấy đây là nút giữ; đoạn đỏ = thả là hỏng */}
          {(game.phase === 'ready' || charging) && (
            <span className={`action__gauge${power >= MIN_POWER ? ' is-ok' : ''}`} data-testid="power-gauge" aria-hidden="true">
              <span className="action__gauge-bad" style={{ width: `${MIN_POWER * 100}%` }} />
              <span className="action__power" style={{ width: `${power * 100}%` }} />
            </span>
          )}
        </button>
        {!fighting && (
          <button type="button" className="ghost action__chum" data-testid="chum" disabled={!canChum} onClick={() => useGame.getState().throwChum()} title={t('hud.chumTitle')} aria-label={t('hud.chumBtn')}>
            <ChumIcon />
            <span className="action__chum-text">{t('hud.chumBtn')}</span>
          </button>
        )}
      </div>
      <div className="action__secondary">
        {bowl && bowl.uses > 0 ? (
          <span className="chip" data-testid="bait-chip" title={baitFull}>
            <span aria-hidden="true" className="chip__part">
              <BaitIcon /> {shortBait(baitName)}
            </span>
            <span aria-hidden="true" className="chip__part chip__uses">
              <HookIcon />
              {num(bowl.uses)}
            </span>
            <span className="sr-only">{baitFull}</span>
          </span>
        ) : (
          <span className="chip chip--warn" data-testid="bait-chip">
            <BaitIcon /> {t('hud.noBait')}
          </span>
        )}
        <span className="chip" data-testid="chum-level">
          <ChumIcon /> {t('hud.chum', { v: chum < 0.05 ? t('hud.chumNone') : `${Math.round(chum * 100)}%` })}
        </span>
        {/* phím tắt chỉ có nghĩa trên máy có bàn phím; quen tay (bấm đủ vài lần) thì ẩn */}
        {!TOUCH && fightStyle === 'drag' && (
          <span className="muted small" data-testid="controls-hint">
            {t('hud.ctlDrag')}
          </span>
        )}
        {!TOUCH && fightStyle === 'keys' && showKeys(tips) && (
          <span className="kbd-hints small" data-testid="controls-hint" role="note" aria-label={t('hud.kbdAria')}>
            <span>
              <kbd>Space</kbd> {t('hud.kbdCast')}
            </span>
            <span>
              <kbd>A</kbd>
              <kbd>D</kbd> {t('hud.kbdSteer')}
            </span>
            <span>
              <kbd>E</kbd> {t('hud.kbdNet')}
            </span>
          </span>
        )}
      </div>
    </section>
  )
}

/** Nhắc dò đáy còn hiệu lực không (App dùng cho chấm sáng trên nút Chuẩn bị). */
export function useSoundTip(): boolean {
  const sounded = useGame((s) => s.player.depthCm[s.cfg.location.id] !== undefined)
  const caught = useGame((s) => s.handbook.reduce((a, h) => a + h.totalCaught, 0))
  const tips = useTips()
  return soundTipDue(tips, sounded, caught)
}

/** đã hiện hướng dẫn giữ nút trong lần mở trang này: lần quăng được kế tiếp mới tính là "đã học" */
let coachSeen = false

/** Hướng dẫn giữ nút sau lần thả vội đầu tiên: ngón tay ấn giữ, vòng lực nạp đầy dần (cùng nhịp CHARGE_FULL_MS). */
function CastCoach() {
  const t = useT()
  const C = 2 * Math.PI * 26
  useEffect(() => {
    coachSeen = true
  }, [])
  return (
    <div className="cast-coach" data-testid="cast-coach" role="note">
      <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true" className="cast-coach__art" style={{ '--charge-ms': `${CHARGE_FULL_MS}ms`, '--ring': C } as CSSProperties}>
        <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="6" />
        {/* đầu vòng (dưới MIN_POWER) tô đỏ: thả trong đoạn này là hỏng */}
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--alert)" strokeWidth="6" strokeDasharray={`${C * MIN_POWER} ${C}`} transform="rotate(-90 32 32)" />
        <circle className="cast-coach__ring" cx="32" cy="32" r="26" fill="none" stroke="var(--leaf)" strokeWidth="6" strokeDasharray={C} strokeDashoffset={C} transform="rotate(-90 32 32)" />
        <g className="cast-coach__hand">
          <path
            d="M29 14a3 3 0 0 1 6 0v14l7 1.5a3.5 3.5 0 0 1 2.8 3.9L43.5 44a5 5 0 0 1-5 4.4H31a5 5 0 0 1-4-2l-6-8a2.6 2.6 0 0 1 3.9-3.4L29 38z"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      </svg>
      <div>
        <strong>{t('coach.title')}</strong>
        <p className="small">{t('coach.body')}</p>
      </div>
    </div>
  )
}

/** Vùng đọc ẩn: chỉ nhận lời khi có chuyện (đổi hướng cá, cá đuối, dây sắp đứt, kết quả), xem announceFor. */
function Announcer() {
  const game = useGame((s) => s.game)
  const now = useGame((s) => s.now)
  const hasBait = useGame((s) => !!s.player.bowl && s.player.bowl.uses > 0)
  const sounded = !useSoundTip() // cùng điều kiện với ActionBar: lời đọc trùng đúng lời gợi ý trên màn hình
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const unlock = useGame((s) => s.unlockSay)
  const [said, setSaid] = useState('')
  const next = announceFor(game, now, { hasBait, sounded, fightStyle, touch: TOUCH }, said)
  if (next !== said) setSaid(next) // nhớ lời vừa đọc (cập nhật trong lúc vẽ, không cần effect)
  // thành tích mới: thêm một đoạn riêng (aria-atomic mặc định false nên chỉ đoạn mới được đọc, không đọc lại lời gợi ý)
  return (
    <p className="sr-only" aria-live="polite" data-testid="announce">
      <span>{next}</span>
      {unlock && <span key={unlock.id} data-testid="announce-unlock">{` ${unlock.text}`}</span>}
    </p>
  )
}

/** Máy cảm ứng (điện thoại, máy tính bảng): gợi ý không nhắc chuột và phím. */
const TOUCH = readDevice().coarse

function FightBars() {
  const f = useGame((s) => s.game.fight)!
  const t = useT()
  return (
    <div className="fight" data-testid="fight">
      <Meter label={t('fight.stamina')} value={f.stamina} tone="leaf" />
      <Meter label={t('fight.tension')} value={f.tension} tone={f.tension > 0.8 ? 'alert' : 'primary'} />
      <div className="muted small">{t('fight.distance', { m: num(f.distanceM, { min: 1, max: 1 }) })}</div>
      <div className="fight__steer">
        <SteerButton side={-1} active={f.rodSide === -1} />
        {/* hướng cá chạy bằng hình: chữ đã có ở lời gợi ý, trình đọc màn hình nghe Announcer */}
        <span
          className="fight__dir"
          data-testid="fish-dir"
          data-dir={f.fishDir}
          title={f.fishDir === -1 ? t('fight.dirLeft') : f.fishDir === 1 ? t('fight.dirRight') : t('fight.dirStraight')}
          aria-hidden="true"
        >
          <FishDirIcon dir={f.fishDir} />
        </span>
        <SteerButton side={1} active={f.rodSide === 1} />
      </div>
    </div>
  )
}

/** Nút dòng cá: giữ để nghiêng cần, nhả ra cần về thẳng. */
function SteerButton({ side, active }: { side: -1 | 1; active: boolean }) {
  const release = () => steer(0)
  return (
    <button
      type="button"
      className={`ghost fight__steer-btn${active ? ' is-active' : ''}`}
      data-testid={side < 0 ? 'steer-left' : 'steer-right'}
      aria-label={side < 0 ? tr('fight.steerLeft') : tr('fight.steerRight')}
      aria-pressed={active}
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* thiết bị không hỗ trợ */
        }
        steer(side)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {side < 0 ? '◀' : '▶'}
    </button>
  )
}

function Meter({ label, value, tone }: { label: string; value: number; tone: 'leaf' | 'primary' | 'alert' }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <span className="meter__track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
        <span className={`meter__fill meter__fill--${tone}`} style={{ width: `${Math.min(1, value) * 100}%` }} />
      </span>
    </div>
  )
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts)
  const err = useGame((s) => s.repoError)
  const chat = useGame((s) => s.chat)
  useT()
  return (
    <div className="toasts">
      <div className="toasts__live" aria-live="polite">
        {toasts.map((m) => (
          <div key={m.id} className={`toast${m.tone === 'error' ? ' toast--error' : m.tone === 'ach' ? ' toast--ach' : ''}`} data-testid={m.tone === 'ach' ? 'toast-ach' : undefined}>
            {m.text}
          </div>
        ))}
        {err && <div className="toast toast--error">{err}</div>}
      </div>
      {/* lời hàng xóm: chỉ hiện trên màn hình, không đặt trong vùng aria-live để trình đọc màn hình không đọc chuyện phiếm */}
      {chat && (
        <div key={chat.id} className="npc-chat" data-testid="npc-chat">
          <strong>{chat.who}:</strong> {chat.text}
        </div>
      )}
    </div>
  )
}

/** Service worker đã tải bản mới: hỏi trước khi tải lại (đang dắt cá thì người chơi tự chọn lúc). */
export function UpdateToast() {
  const apply = useGame((s) => s.updateReady)
  const t = useT()
  if (!apply) return null
  return (
    <div className="toast update-toast" role="status" data-testid="update-toast">
      <span>{t('hud.updateReady')}</span>
      <button type="button" className="primary" onClick={apply}>
        {t('hud.reload')}
      </button>
      <button type="button" className="ghost" onClick={() => useGame.setState({ updateReady: undefined })}>
        {t('common.later')}
      </button>
    </div>
  )
}

export function NotifyPrompt() {
  const show = useGame((s) => s.notifyPrompt)
  const t = useT()
  if (!show) return null
  const { enableNotifications, dismissNotifyPrompt } = useGame.getState()
  return (
    <div className="card notify-prompt" role="dialog" aria-label={t('notify.enable')}>
      <p>
        <strong>{t('notify.first')}</strong> {t('notify.ask')}
      </p>
      <div className="row">
        <button type="button" className="primary" onClick={() => void enableNotifications()}>
          {t('notify.enable')}
        </button>
        <button type="button" className="ghost" onClick={dismissNotifyPrompt}>
          {t('common.later')}
        </button>
      </div>
    </div>
  )
}
