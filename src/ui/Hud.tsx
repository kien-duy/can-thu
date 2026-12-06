import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { liveBaitOf, rodOf, speciesOf } from '../content'
import { activeTitle } from '../game/achievements'
import { actionFor, announceFor, hintIsAnnounced, steerCue } from '../game/hints'
import { chumSpotsOf } from '../game/chum'
import { chumLevels, hasHookBait, levelOf, liveOnHook, netBaitOnHook, netBaits } from '../game/player'
import { readDevice } from '../game/prefs'
import { bowlLabel, clockLabel, dayPart, weatherNow } from '../game/labels'
import { kg, useGame } from '../game/store'
import { setTips, showFightText, showKeys, soundTipDue, useTips } from '../game/tips'
import { nm, num, t as tr, useT } from '../i18n'
import { CHUM, type ChumMode, chumHit, chumReachRadiusM, chumTarget, isHanging } from '../sim/chum'
import { CHARGE_FULL_MS, chargePower, MIN_POWER, powerForDistance } from '../sim/game'
import { localHour, type SkyLook, skyAt } from '../sim/world'
import { primaryDown, primaryTap, primaryUp, steer } from './controls'
import { BaitIcon, ChumBottomIcon, ChumColumnIcon, ChumIcon, FishDirIcon, HookIcon } from './HudIcons'
import {
  IconAlert,
  IconArrowUp,
  IconClock,
  IconCloud,
  IconCloudOff,
  IconCreature,
  IconDistance,
  IconFace,
  IconFish,
  IconFog,
  IconHourglass,
  IconInfo,
  IconKeepnet,
  IconLevel,
  IconLineTension,
  IconMoon,
  IconPrep,
  IconQuest,
  IconRain,
  IconStorm,
  IconSun,
  IconTrophy,
} from './icons'
import type { Toast } from '../game/store'
import { CoinBadge } from './CoinBadge'
import { shiftRemaining } from './Shift'
import { ThiefChase } from './ThiefChase'
import { Meter } from './Meter'
import { THIEVES } from '../content'

/** Icon trời theo cái nhìn thấy lúc này (đêm của ngày nắng là trời quang: vẽ trăng). */
function SkyIcon({ look }: { look: SkyLook | 'flood' }) {
  switch (look) {
    case 'sunny':
      return <IconSun size={16} />
    case 'clear':
      return <IconMoon size={16} />
    case 'cloudy':
      return <IconCloud size={16} />
    case 'rain':
      return <IconRain size={16} />
    case 'storm':
      return <IconStorm size={16} />
    case 'fog':
      return <IconFog size={16} />
    case 'flood':
      return <IconStorm size={16} />
  }
}

/** Trình duyệt đang có mạng không (để chỉ hiện dòng "đang lưu…" khi có chuyện). */
function useOnline(): boolean {
  const [on, setOn] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false)
  useEffect(() => {
    const up = () => setOn(true)
    const down = () => setOn(false)
    addEventListener('online', up)
    addEventListener('offline', down)
    return () => {
      removeEventListener('online', up)
      removeEventListener('offline', down)
    }
  }, [])
  return on
}

/**
 * Thẻ trạng thái: một hàng tên hồ (chỉ trên máy tính) + icon + số (giờ, ca còn, rọng, xu, trời và nhiệt độ, cấp). Rê chuột hoặc bấm (chạm) vào
 * thẻ thì mở phần chi tiết: nơi câu, buổi, thời tiết đủ chữ (cả nhiệt độ nước), rọng có kg, cấp và danh hiệu, nơi lưu.
 * Dòng nơi lưu chỉ hiện ngoài phần chi tiết khi đang lỗi lưu hoặc mất mạng.
 */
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
  const repoError = useGame((s) => s.repoError)
  const saveFailed = useGame((s) => s.saveFailed)
  const source = useGame((s) => s.playerSource)
  const booted = useGame((s) => s.booted)
  const online = useOnline()
  const notReal = booted && source !== 'repo'
  const saveTrouble = !!repoError || saveFailed || notReal || !online
  // nói đúng chuyện đang xảy ra: chưa tải được tiến độ, đang chơi bản sao trên máy, có việc chưa lưu được (kèm Thử
  // lại); chỉ mất mạng mà chưa có gì phải lưu thì nói mất mạng
  const trouble = notReal ? t(source === 'cache' ? 'hud.cache' : 'hud.notLoaded') : repoError || saveFailed ? t('hud.saveFail') : t('hud.offline')
  const [open, setOpen] = useState(false)
  const at = minute * 1000
  const w = session?.weather
  const hour = localHour(at)
  const totalG = keepnet.reduce((a, c) => a + c.weightG, 0)
  const keepnetText = t('hud.keepnet', { n: keepnet.length, kg: kg(totalG) })
  const weather = w ? t('hud.weather', { ...weatherNow(w, hour), water: num(w.waterTempC, { max: 1 }) }) : ''
  const left = session?.plannedEndAt ? shiftRemaining(session.plannedEndAt, at) : ''
  const save = repoKind === 'server' ? t('hud.saveServer') : t('hud.saveLocal')
  const level = levelOf(xp)
  return (
    <section className={`card status${open ? ' is-open' : ''}`} aria-label={t('hud.status')}>
      <button
        type="button"
        className="status__toggle"
        data-testid="status-toggle"
        aria-expanded={open}
        aria-controls="status-details"
        aria-label={t('hud.statusMore')}
        title={t('hud.statusMore')}
        onClick={() => setOpen(!open)}
      />
      <div className="status__row">
        {/* tên hồ: chỉ hiện ở hàng chính trên máy tính (≥ 641 px); điện thoại để trong phần chi tiết cho gọn */}
        <span className="stat stat--loc" data-testid="hud-loc">
          <strong>{nm(loc)}</strong>
        </span>
        <span className="stat stat--time">
          <IconClock size={16} />
          <strong>{clockLabel(at)}</strong>
        </span>
        {left && (
          <span className="stat">
            <IconHourglass size={16} />
            <span className="sr-only">{t('hud.left')}</span>
            <span data-testid="shift-left">{left}</span>
          </span>
        )}
        <span className="stat">
          <IconKeepnet size={16} />
          <span className="sr-only">{keepnetText}</span>
          <span aria-hidden="true" data-testid="hud-keepnet">
            {num(keepnet.length)}
          </span>
        </span>
        <span className="stat">
          <CoinBadge coins={coins} compact testId="hud-coins" />
        </span>
        {w && (
          <span className="stat" data-testid="hud-sky" data-sky={skyAt(w.kind, hour)}>
            <SkyIcon look={w.flood ? 'flood' : skyAt(w.kind, hour)} />
            <span className="sr-only">{weather}</span>
            <span aria-hidden="true">{t('hud.airTemp', { air: weatherNow(w, hour).air })}</span>
          </span>
        )}
        <span className="stat">
          <IconLevel size={16} />
          <span className="sr-only">{t('hud.level', { n: level })}</span>
          <span aria-hidden="true">{num(level)}</span>
        </span>
      </div>
      {saveTrouble && (
        <div className="status__warn small" data-testid="save-warn">
          <IconCloudOff size={16} />
          <span>{trouble}</span>
          {(repoError || saveFailed || notReal) && online && <RetryButton />}
        </div>
      )}
      <div className="status__details card" id="status-details" data-testid="status-details">
        <div>
          <strong>{nm(loc)}</strong> · {dayPart(hour)}
          {session && !session.plannedEndAt && <span className="muted"> · {t('hud.free')}</span>}
          {left && (
            <span className="muted">
              {' · '}
              {t('hud.left')} {left}
            </span>
          )}
        </div>
        {w && <div className="muted">{weather}</div>}
        <div className="muted">{keepnetText}</div>
        <div className="muted">
          {t('hud.level', { n: level })}
          {title && (
            <>
              {' · '}
              <span className="status__title" data-testid="hud-title">
                {title}
              </span>
            </>
          )}
        </div>
        <div className="muted small status__save">{saveTrouble ? trouble : save}</div>
      </div>
    </section>
  )
}

/** Phao vừa rơi trúng ổ hay lệch ổ bao xa (dương = xa hơn ổ). */
function ChumHit({ offM }: { offM: number }) {
  const t = useT()
  // "trúng" khi còn hưởng ≥ 90 % ổ (lệch dưới chừng 1,6 m), để số mét báo lệch luôn là chỗ đã thiệt thật;
  // cùng ngưỡng với đoạn ổ trên thanh lực (chumReachRadiusM)
  const hit = chumHit(offM)
  const text = hit ? t('hud.chumHit') : t(offM > 0 ? 'hud.chumMissFar' : 'hud.chumMissNear', { m: num(Math.abs(offM), { max: 1 }) })
  return (
    <span className={`chip chip--chum-hit${hit ? ' is-hit' : ''}`} data-testid="chum-hit" data-hit={hit ? 'yes' : 'no'} role="status">
      <ChumIcon />
      {text}
    </span>
  )
}

/** Tên mồi ngắn cho chip (bỏ phần mô tả trong ngoặc). */
const shortBait = (name: string) => name.replace(/\s*\(.*\)\s*$/, '')

/**
 * Vạch ổ trên thanh lực: lực để phao rơi giữa ổ, và đoạn quanh đó mà phao rơi vào thì chip báo "Trúng ổ"
 * (hưởng ≥ 90 % ổ, ±~1,6 m). Không có ổ thì undefined. Selector trả chuỗi để ổn định.
 */
function useChumBand(): { at: number; lo: number; hi: number } | undefined {
  const band = useGame((s) => {
    const loc = s.cfg.location
    const off = (s.player.depthCm[loc.id] ?? loc.bottomDepthCm - 30) - loc.bottomDepthCm
    const target = chumTarget(chumLevels(s.player, loc.id, Math.floor(s.now / 5000) * 5000), chumSpotsOf(s.player.chum[loc.id]), off)
    if (!target) return ''
    const bonus = rodOf(s.player.equipped.rod).castBonusM
    const at = (m: number) => powerForDistance(loc.castDistanceM, m, bonus).toFixed(3)
    const r = chumReachRadiusM()
    return `${at(target.atM)} ${at(target.atM - r)} ${at(target.atM + r)}`
  })
  if (!band) return undefined
  const [at, lo, hi] = band.split(' ').map(Number) as [number, number, number]
  return { at, lo, hi }
}

/**
 * Thanh lực trong nút quăng (HUD chính và cửa sổ nổi): hiện sẵn (rỗng) lúc chờ quăng để người mới thấy đây là nút giữ;
 * đoạn đỏ = thả là hỏng; vạch ổ = lực để phao rơi vào ổ đã xả.
 */
export function PowerGauge({ power }: { power: number }) {
  const chum = useChumBand()
  return (
    <span className={`action__gauge${power >= MIN_POWER ? ' is-ok' : ''}`} data-testid="power-gauge" aria-hidden="true">
      <span className="action__gauge-bad" style={{ width: `${MIN_POWER * 100}%` }} />
      <span className="action__power" style={{ width: `${power * 100}%` }} />
      {chum && (
        <span className="action__gauge-chum" data-testid="chum-mark" data-power={chum.at.toFixed(2)} style={{ left: `${chum.lo * 100}%`, width: `${(chum.hi - chum.lo) * 100}%` }}>
          <span style={{ left: `${((chum.at - chum.lo) / Math.max(0.001, chum.hi - chum.lo)) * 100}%` }} />
        </span>
      )}
    </span>
  )
}

/**
 * Cách bấm nút chính (HUD và cửa sổ nổi): giữ chuột/ngón tay hay giữ Enter để nạp lực, nhả là quăng; Space đã có phím
 * tắt toàn cục (controls.ts). `click` không đi kèm lần nhấn nào (trình đọc màn hình, switch access) là một lần bấm
 * trọn: quăng ngay, nhắm vạch ổ mồi nếu có (primaryTap).
 */
export function usePrimaryPress() {
  const chum = useChumBand()
  // lần nhấn chuột/ngón tay hay Enter đang được xử lý: `click` trình duyệt bắn theo sau nó không tính thêm lần nữa
  const pressed = useRef(false)
  const enter = useRef(false)
  const up = () => {
    if (!enter.current) return
    enter.current = false
    primaryUp()
  }
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      pressed.current = true
      try {
        e.currentTarget.setPointerCapture(e.pointerId) // giữ nút dù ngón tay trượt ra ngoài
      } catch {
        /* thiết bị không hỗ trợ */
      }
      primaryDown()
    },
    onPointerUp: primaryUp,
    onPointerCancel: () => {
      pressed.current = false
      primaryUp()
    },
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
      // Enter bấm nút ngay lúc nhấn: chặn để không thành một `click` nữa; Space do phím tắt toàn cục lo
      if (e.key !== 'Enter') return
      e.preventDefault()
      if (e.repeat || enter.current) return
      enter.current = true
      primaryDown()
    },
    onKeyUp: (e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      up()
    },
    // giữ Enter mà focus rời nút thì không nhận được keyup: coi như nhả
    onBlur: up,
    onClick: () => {
      if (pressed.current) {
        pressed.current = false
        return
      }
      primaryTap(chum?.at)
    },
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  }
}

/**
 * Nút "Cắt dây" thay nút chính khi mắc phải cá sấu (sim/caiman.ts), ở HUD và cửa sổ nổi. Bấm là cắt: mất thẻo, lưỡi,
 * mồi, thoát nạn. Phím Space vẫn là ghì (cố kéo: quá lâu là gãy cần), nên nút này phải bấm bằng chuột, chạm hoặc
 * Enter khi có focus; phím C cũng cắt (controls.ts).
 */
export function CutLineButton({ className = '' }: { className?: string }) {
  const t = useT()
  return (
    <button type="button" className={`action__button action__cut ${className}`.trim()} data-testid="cut-line" onClick={() => useGame.getState().dispatch({ type: 'cut', t: Date.now() })}>
      <span className="action__label">{t('act.cut')}</span>
    </button>
  )
}

export function ActionBar() {
  const t = useT()
  const game = useGame((s) => s.game)
  const now = useGame((s) => s.now)
  const press = usePrimaryPress()
  const hasBait = useGame((s) => hasHookBait(s.player, s.session?.locationId ?? s.cfg.location.id, s.keepnet))
  const soundTip = useSoundTip()
  const bowl = useGame((s) => s.player.bowl)
  // mồi sống đang móc (thay cho chậu): tên và số lần móc còn trong hộp
  const liveId = useGame((s) => liveOnHook(s.player, s.session?.locationId ?? s.cfg.location.id, s.keepnet)?.id)
  // móc cá trong rọng (Sông Amazon): tên loài và số con loài đó còn làm mồi được
  const netFish = useGame((s) => netBaitOnHook(s.player, s.session?.locationId ?? s.cfg.location.id, s.keepnet))
  const netLeft = useGame((s) => (netFish ? (netBaits(s.keepnet, s.session?.locationId ?? s.cfg.location.id).find((b) => b.speciesId === netFish.speciesId)?.fish.length ?? 0) : 0))
  const liveLeft = useGame((s) => (netFish ? netLeft : liveId ? (s.player.liveStock[liveId] ?? 0) : 0))
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const thiefHere = useGame((s) => !!s.session && !!THIEVES.locations[s.session.locationId])
  const chumB = useGame((s) => chumLevels(s.player, s.cfg.location.id, Math.floor(s.now / 5000) * 5000).bottom)
  const chumC = useGame((s) => chumLevels(s.player, s.cfg.location.id, Math.floor(s.now / 5000) * 5000).column)
  const chum = Math.min(1, chumB + chumC)
  // kiểu xả hợp tầng mồi đang câu (chưa dò đáy thì mồi đang treo lửng ~30 cm, như sim)
  const fitMode = useGame((s): ChumMode => {
    const loc = s.cfg.location
    return isHanging((s.player.depthCm[loc.id] ?? loc.bottomDepthCm - 30) - loc.bottomDepthCm) ? 'column' : 'bottom'
  })
  const [chumInfo, setChumInfo] = useState(false)
  const tips = useTips()
  const canChum = game.phase === 'ready' || game.phase === 'result'
  // nút xả mồi đứng yên chỗ cũ (chỉ mờ đi) lúc đang nạp, đang chờ phao, để nút chính không nhảy chỗ
  // Sông Amazon (alertStyle 'wild'): không có "Giờ!", người chơi tự đọc phao
  const wild = useGame((s) => s.cfg.location.alertStyle === 'wild')
  const a = actionFor(game, now, { hasBait, sounded: !soundTip, fightStyle, touch: TOUCH, fightText: showFightText(tips), wild })
  const shown = a.quiet ? null : (a.short ?? a.hint)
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
  const pct = (x: number) => `${Math.round(x * 100)}%`
  const chumText = t('hud.chum', { v: chum < 0.05 ? t('hud.chumNone') : t('hud.chumParts', { b: pct(chumB), c: pct(chumC) }) })
  const chumBtn = (mode: ChumMode) => {
    const label = t(mode === 'bottom' ? 'hud.chumBtnBottom' : 'hud.chumBtnColumn')
    const fits = mode === fitMode
    const title = `${t(mode === 'bottom' ? 'hud.chumTitleBottom' : 'hud.chumTitleColumn', { n: CHUM[mode].uses })}${fits ? ` ${t('hud.chumFits')}` : ''}`
    return (
      <button
        type="button"
        className={`ghost action__chum${fits ? ' is-fit' : ''}`}
        data-testid={mode === 'bottom' ? 'chum-bottom' : 'chum-column'}
        data-fit={fits ? 'yes' : undefined}
        disabled={!canChum}
        onClick={() => useGame.getState().throwChum(mode)}
        title={title}
        aria-label={fits ? t('hud.chumFitsAria', { label }) : label}
        aria-describedby={chumInfo ? 'chum-note' : undefined}
      >
        {mode === 'bottom' ? <ChumBottomIcon /> : <ChumColumnIcon />}
        <span className="action__chum-text">{label}</span>
      </button>
    )
  }
  const live = liveId ? liveBaitOf(liveId) : undefined
  const hookUses = live ? liveLeft : (bowl?.uses ?? 0)
  const baitName = netFish ? nm(speciesOf(netFish.speciesId)) : live ? nm(live) : bowl ? bowlLabel(bowl.label) : ''
  const baitFull = live || bowl ? t('hud.bait', { name: baitName, n: hookUses }) : ''
  return (
    <section className={`action${fighting ? ' action--fight' : ''}`}>
      <ThiefChase />
      {coach && <CastCoach />}
      <div className="action__hint-row">
        {/* lời gợi ý đổi liên tục trong trận kéo nên không đặt trong vùng aria-live; trình đọc màn hình nghe Announcer.
            Ngoài trận kéo Announcer đọc đúng câu này, nên bản trên màn hình ẩn khỏi trình đọc để không gặp hai lần. */}
        {shown && (
          <p className={`action__hint${a.urgent ? ' is-urgent' : ''}`} data-testid="hint" aria-hidden={hintIsAnnounced(game) || undefined}>
            {a.point === 'prep' && (
              <span className="action__hint-point" title={t('app.prep')}>
                <IconArrowUp size={16} />
                <IconPrep size={18} />
              </span>
            )}
            {shown}
          </p>
        )}
        {soundTip && game.phase === 'ready' && hasBait && (
          <button type="button" className="ghost action__hint-x" data-testid="sound-tip-off" aria-label={t('hud.soundTipOff')} title={t('hud.soundTipOff')} onClick={() => setTips({ soundTipOff: true })}>
            ×
          </button>
        )}
      </div>
      <Announcer />
      {fighting && game.fight && <FightBars />}
      <div className="action__main">
        {a.cut ? (
          <CutLineButton />
        ) : (
          <button
            type="button"
            className={`action__button${a.urgent ? ' is-urgent' : ''}${charging ? ' is-charging' : ''}`}
            data-testid="primary"
            data-power={charging ? power.toFixed(2) : undefined}
            style={charging ? ({ '--power': power } as CSSProperties) : undefined}
            {...press}
          >
            {charging && <span className="action__charge" />}
            <span className="action__label">{a.label}</span>
            {(game.phase === 'ready' || charging) && <PowerGauge power={power} />}
          </button>
        )}
        {!fighting && (
          <div className="action__chums" role="group" aria-label={t('hud.chumGroup')}>
            {chumBtn('bottom')}
            {chumBtn('column')}
          </div>
        )}
      </div>
      <div className="action__secondary">
        {hookUses > 0 ? (
          <span className="chip" data-testid="bait-chip" data-live={live?.id} title={baitFull}>
            <span aria-hidden="true" className="chip__part">
              <BaitIcon /> {shortBait(baitName)}
            </span>
            <span aria-hidden="true" className="chip__part chip__uses">
              <HookIcon />
              {num(hookUses)}
            </span>
            <span className="sr-only">{baitFull}</span>
          </span>
        ) : (
          <span className="chip chip--warn" data-testid="bait-chip">
            <BaitIcon /> {t('hud.noBait')}
          </span>
        )}
        {/* ổ mồi: icon mờ khi chưa có ổ, có ổ thì icon đậm kèm độ đậm; chữ đầy đủ ở tooltip và trình đọc màn hình */}
        <span className={`chip chip--chum${chum < 0.05 ? ' is-empty' : ''}`} data-testid="chum-level" data-chum={chum < 0.05 ? 'none' : 'on'} data-bottom={pct(chumB)} data-column={pct(chumC)} title={chumText}>
          {chum < 0.05 && <ChumIcon />}
          {chumB >= 0.05 && (
            <span aria-hidden="true" className="chip__part">
              <ChumBottomIcon />
              {pct(chumB)}
            </span>
          )}
          {chumC >= 0.05 && (
            <span aria-hidden="true" className="chip__part">
              <ChumColumnIcon />
              {pct(chumC)}
            </span>
          )}
          <span className="sr-only">{chumText}</span>
        </span>
        <button type="button" className="ghost chip-info" data-testid="chum-info" aria-expanded={chumInfo} aria-controls="chum-note" aria-label={t('hud.chumInfo')} title={t('hud.chumInfo')} onClick={() => setChumInfo((v) => !v)}>
          i
        </button>
        {(game.phase === 'sinking' || game.phase === 'waiting') && game.cast?.chumOffM !== undefined && <ChumHit offM={game.cast.chumOffM} />}
        {chumInfo && (
          <div className="chum-note-row">
            <div className="chum-note small" id="chum-note" role="note" data-testid="chum-note">
              <p>
                <ChumBottomIcon /> {t('hud.chumTitleBottom', { n: CHUM.bottom.uses })}
              </p>
              <p>
                <ChumColumnIcon /> {t('hud.chumTitleColumn', { n: CHUM.column.uses })}
              </p>
              <p className="muted">{t('hud.chumInfoSpot')}</p>
              <p className="muted">{t('hud.chumInfoWrong')}</p>
            </div>
          </div>
        )}
        {/* phím tắt chỉ có nghĩa trên máy có bàn phím; chỉ hiện ở ca đầu tiên, quen tay (bấm đủ vài lần) thì ẩn sớm hơn */}
        {!TOUCH && fightStyle === 'drag' && showKeys(tips) && (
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
            {thiefHere && (
              <span>
                <kbd>Q</kbd> {t('hud.kbdChase')}
              </span>
            )}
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
  const hasBait = useGame((s) => hasHookBait(s.player, s.session?.locationId ?? s.cfg.location.id, s.keepnet))
  const sounded = !useSoundTip() // cùng điều kiện với ActionBar: lời đọc trùng đúng lời gợi ý trên màn hình
  const fightStyle = useGame((s) => s.prefs.fightStyle)
  const unlock = useGame((s) => s.unlockSay)
  const [said, setSaid] = useState('')
  const wild = useGame((s) => s.cfg.location.alertStyle === 'wild')
  const next = announceFor(game, now, { hasBait, sounded, fightStyle, touch: TOUCH, wild }, said)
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
export const TOUCH = readDevice().coarse

function FightBars() {
  const f = useGame((s) => s.game.fight)!
  const cue = useGame((s) => steerCue(s.game))
  const t = useT()
  const dist = num(f.distanceM, { min: 1, max: 1 })
  return (
    <div className="fight" data-testid="fight">
      <Meter label={t('fight.stamina')} icon={<IconFish size={18} />} value={f.stamina} tone="leaf" />
      <Meter label={t('fight.tension')} icon={<IconLineTension size={18} />} value={f.tension} tone={f.tension > 0.8 ? 'alert' : 'primary'} />
      <div className="fight__dist small" title={t('fight.distance', { m: dist })} data-testid="fight-distance">
        <IconDistance size={16} />
        <span className="sr-only">{t('fight.distance', { m: dist })}</span>
        <span aria-hidden="true">{t('fight.metres', { m: dist })}</span>
      </div>
      <div className="fight__steer">
        <SteerButton side={-1} active={f.rodSide === -1} cue={cue === -1} />
        {/* hướng cá chạy bằng hình: nút cần bấm sáng lên; trình đọc màn hình nghe Announcer */}
        <span
          className="fight__dir"
          data-testid="fish-dir"
          data-dir={f.fishDir}
          title={f.fishDir === -1 ? t('fight.dirLeft') : f.fishDir === 1 ? t('fight.dirRight') : t('fight.dirStraight')}
          aria-hidden="true"
        >
          <FishDirIcon dir={f.fishDir} />
        </span>
        <SteerButton side={1} active={f.rodSide === 1} cue={cue === 1} />
      </div>
    </div>
  )
}

/** Nút dòng cá: giữ để nghiêng cần, nhả ra cần về thẳng. `cue`: đây là nút cần bấm lúc này (viền sáng nhấp nháy). */
export function SteerButton({ side, active, cue }: { side: -1 | 1; active: boolean; cue: boolean }) {
  // như nút chính: lần nhấn chuột/ngón tay hay phím đang xử lý thì `click` theo sau không tính
  const pressed = useRef(false)
  const key = useRef(false)
  const release = () => steer(0)
  const isKey = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' '
  const label = side < 0 ? tr('fight.steerLeft') : tr('fight.steerRight')
  return (
    <button
      type="button"
      className={`ghost fight__steer-btn${active ? ' is-active' : ''}${cue ? ' is-cue' : ''}`}
      data-testid={side < 0 ? 'steer-left' : 'steer-right'}
      data-cue={cue ? 'on' : undefined}
      aria-label={label}
      title={label}
      aria-pressed={active}
      onPointerDown={(e) => {
        pressed.current = true
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* thiết bị không hỗ trợ */
        }
        steer(side)
      }}
      onPointerUp={release}
      onPointerCancel={() => {
        pressed.current = false
        release()
      }}
      onKeyDown={(e) => {
        // Enter/Space giữ để nghiêng cần, nhả ra về thẳng (Space ở đây không phải phím game: controls.ts spaceIsGameKey)
        if (!isKey(e)) return
        e.preventDefault()
        if (e.repeat || key.current) return
        key.current = true
        steer(side)
      }}
      onKeyUp={(e) => {
        if (!isKey(e)) return
        e.preventDefault()
        if (!key.current) return
        key.current = false
        release()
      }}
      onBlur={() => {
        if (!key.current) return
        key.current = false
        release()
      }}
      onClick={() => {
        if (pressed.current) {
          pressed.current = false
          return
        }
        // một lần bấm trọn (trình đọc màn hình, switch access): bật/tắt nghiêng cần, đúng nghĩa aria-pressed
        steer(active ? 0 : side)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {side < 0 ? '◀' : '▶'}
    </button>
  )
}

/** Nút "Thử lại" khi chưa lưu được: gửi lại ngay, không đợi lần tự thử 30 s; đang gửi thì chờ, không gửi trùng. */
function RetryButton({ className = 'link small' }: { className?: string }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={className}
      data-testid="save-retry"
      aria-busy={busy || undefined}
      onClick={() => {
        if (busy) return
        setBusy(true)
        void useGame
          .getState()
          .retrySync()
          .finally(() => setBusy(false))
      }}
    >
      {t('hud.retry')}
    </button>
  )
}

/** Thanh đo có icon thay nhãn chữ; tên thanh nằm ở aria-label (trình đọc màn hình) và title (tooltip). */
/** Hình bên trái thông báo. */
function ToastArt({ m }: { m: Toast }) {
  if (m.icon === 'creature') return <IconCreature size={22} />
  if (m.icon === 'trophy' || m.tone === 'ach') return <IconTrophy size={22} />
  if (m.icon === 'quest') return <IconQuest size={22} />
  if (m.tone === 'error') return <IconAlert size={22} />
  return <IconInfo size={22} />
}

/**
 * Nút trong thông báo: dải thông báo không nhận chạm (chạm xuyên xuống cảnh), chỉ nút nhận. Dải không bị `inert` khi
 * có bảng mở (App.tsx) và nằm trước các bảng trong trang, nên đang mở bảng thì Shift+Tab từ tiêu đề bảng là tới nút.
 */
function ToastButtons({ m }: { m: Toast }) {
  const t = useT()
  const dismiss = useGame((s) => s.dismissToast)
  return (
    <>
      {m.action && (
        <button
          type="button"
          className="toast__btn toast__action"
          data-testid="toast-action"
          onClick={() => {
            dismiss(m.id)
            m.action!.run()
          }}
        >
          {m.action.label}
        </button>
      )}
      {m.sticky && (
        <button type="button" className="toast__btn toast__x" data-testid="toast-dismiss" aria-label={t('toast.dismiss')} title={t('toast.dismiss')} onClick={() => dismiss(m.id)}>
          ×
        </button>
      )}
    </>
  )
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts)
  const err = useGame((s) => s.repoError)
  const chat = useGame((s) => s.chat)
  // × trên lời báo lỗi lưu chỉ ẩn lời báo này (HUD vẫn báo "Chưa lưu được"); lỗi khác thì hiện lại
  const [errHidden, setErrHidden] = useState<string>()
  const t = useT()
  return (
    <div className="toasts">
      <div className="toasts__live" aria-live="polite">
        {toasts.map((m) => (
          <div key={m.id} className={`toast${m.tone === 'error' ? ' toast--error' : m.tone === 'ach' ? ' toast--ach' : ''}`} data-testid={m.tone === 'ach' ? 'toast-ach' : undefined} data-icon={m.icon} data-toast-id={m.id}>
            <span className="toast__art">
              <ToastArt m={m} />
            </span>
            {m.short && m.short !== m.text ? (
              <>
                <span className="toast__text" aria-hidden="true">
                  {m.short}
                </span>
                <span className="sr-only">{m.text}</span>
              </>
            ) : (
              <span className="toast__text">{m.text}</span>
            )}
            <ToastButtons m={m} />
          </div>
        ))}
        {err && err !== errHidden && (
          <div className="toast toast--error" data-testid="repo-error">
            <span className="toast__art">
              <IconAlert size={22} />
            </span>
            <span className="toast__text">{err}</span>
            <RetryButton className="toast__btn toast__action" />
            <button type="button" className="toast__btn toast__x" aria-label={t('toast.dismiss')} title={t('toast.dismiss')} onClick={() => setErrHidden(err)}>
              ×
            </button>
          </div>
        )}
      </div>
      {/* lời hàng xóm: chỉ hiện trên màn hình, không đặt trong vùng aria-live để trình đọc màn hình không đọc chuyện phiếm */}
      {chat && (
        <div key={chat.id} className="npc-chat" data-testid="npc-chat">
          <span className="toast__art">
            <IconFace size={20} />
          </span>
          <span className="toast__text">
            <strong className="npc-chat__who">{chat.who}:</strong> {chat.text}
          </span>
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
