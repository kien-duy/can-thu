import { type CSSProperties, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { speciesOf } from '../content'
import { actionFor, steerCue } from '../game/hints'
import { lookOf } from '../game/cosmetics'
import { hasHookBait } from '../game/player'
import { pipCanAct, pipStatus, type PipStatus, pipTone, pipWindow } from '../game/pip'
import { floatPose } from '../game/pose'
import { useGame } from '../game/store'
import { nm, t as tr, useLang, useT } from '../i18n'
import { chargePower, type GameState, waitStatus } from '../sim/game'
import { bindGameKeys, primaryDown, primaryUp } from './controls'
import { FloatSvg } from './FloatView'
import { CutLineButton, PowerGauge, SteerButton } from './Hud'
import { Meter } from './Meter'
import { FishOnIcon, RodIcon } from './HudIcons'
import { IconBack, IconFish, IconLineTension } from './icons'
import { comingThieves, ThiefChase } from './ThiefChase'
import '../styles/pip.css'

/**
 * Cửa sổ nổi (game/pip.ts): vẽ bằng portal vào tài liệu của cửa sổ Picture-in-Picture, dùng chung store với trang
 * chính. Chỉ có phao (SVG như khung phao, không 3D), một dòng trạng thái, nút chính, nút đuổi kẻ trộm và nút "Về game".
 */
export function PipView() {
  const open = useGame((s) => s.pipOpen)
  const win = open ? pipWindow() : null
  if (!win) return null
  return createPortal(<PipBody win={win} />, win.document.body)
}

/** Dòng trạng thái theo pha (chữ ngắn, đọc được khi liếc qua). */
export function pipText(st: PipStatus, g: GameState): string {
  switch (st) {
    case 'noShift':
      return tr('pip.noShift')
    case 'over':
      return tr('pip.over')
    case 'noBait':
      return tr('hint.noBaitShort')
    case 'ready':
      return tr('pip.ready')
    case 'charging':
      return tr('pip.charging')
    case 'sinking':
      return tr('hint.sinkingShort')
    case 'quiet':
      return tr('pip.quiet')
    case 'nibbling':
      return tr('pip.nibbling')
    case 'strike':
      return tr('pip.strike')
    case 'fighting':
      return (g.fight?.tension ?? 0) > 0.8 ? tr('say.tight') : tr('pip.fighting')
    case 'caiman':
      return tr('pip.caiman')
    case 'landable':
      return tr('hint.landableShort')
    case 'result': {
      const r = g.result
      if (r?.kind === 'landed') return tr('pip.landed', { name: nm(speciesOf(r.fish.speciesId)) })
      if (r?.kind === 'bait_gone') return tr('res.baitGoneShort')
      if (r?.kind === 'stripped') return tr('res.strippedShort')
      if (r?.kind === 'caiman_cut') return tr('pip.caimanCut')
      return tr('pip.missed')
    }
  }
}

function PipBody({ win }: { win: Window }) {
  const t = useT()
  const lang = useLang()
  const game = useGame((s) => s.game)
  const now = useGame((s) => s.now)
  const hasBait = useGame((s) => hasHookBait(s.player))
  const shiftOn = useGame((s) => !!s.session)
  const shiftOver = useGame((s) => s.shiftOver)
  const player = useGame((s) => s.player)
  const look = lookOf(player)
  const cue = useGame((s) => steerCue(s.game))
  const wait = waitStatus(game, now)
  const wild = useGame((s) => s.cfg.location.alertStyle === 'wild')
  const st = pipStatus({ shiftOn, shiftOver, phase: game.phase, wait, hasBait, wild, caiman: !!game.fight?.hookedCaiman })
  const tone = pipTone(st)
  const can = pipCanAct(st)
  const fighting = st === 'fighting' || st === 'landable' || st === 'caiman'
  const charging = game.phase === 'charging'
  const power = charging && game.chargeStartedAt ? chargePower(game.chargeStartedAt, now) : 0
  const a = actionFor(game, now, { hasBait, sounded: true, fightText: false, wild })
  // cột bên phải chỉ có khi có gì để hiện (thanh căng dây, nút đuổi kẻ trộm, lời nhắc về game); không thì phao rộng hết khung
  const thief = useGame((s) => comingThieves(s, Math.floor(s.now / 100) * 100).length > 0)
  const side = (fighting && !!game.fight) || thief || !can

  // phím game trong cửa sổ nổi (Space, A/D, E, Q) và vòng lặp: tab chính ẩn thì requestAnimationFrame của nó dừng,
  // cửa sổ nổi vẫn hiện nên chạy vòng lặp ở đây (không "paused": người chơi đang nhìn và cầm cần)
  useEffect(() => {
    const unbind = bindGameKeys(win, { pip: true })
    let raf = 0
    const frame = () => {
      if (document.hidden) useGame.getState().tick(Date.now())
      raf = win.requestAnimationFrame(frame)
    }
    raf = win.requestAnimationFrame(frame)
    return () => {
      unbind()
      win.cancelAnimationFrame(raf)
    }
  }, [win])
  useEffect(() => {
    win.document.documentElement.setAttribute('lang', lang)
  }, [win, lang])

  const back = () => {
    // window.focus() của cửa sổ chính: Chrome đưa tab game lên trước (cửa sổ nổi vẫn mở)
    window.focus()
  }
  const text = pipText(st, game)
  return (
    <div className="pip" data-testid="pip" data-status={st} data-tone={tone}>
      <header className="pip__top">
        <p className="pip__status" data-testid="pip-status" role="status">
          {text}
        </p>
        <button type="button" className="ghost pip__back" data-testid="pip-back" title={t('pip.back')} aria-label={t('pip.back')} onClick={back}>
          <IconBack size={18} />
        </button>
      </header>
      <div className="pip__body" data-side={side ? 'on' : 'off'}>
        <div className="pip__float">
          <FloatSvg
            pose={floatPose(game, now)}
            alert={wait === 'nibbling' || wait === 'window'}
            colours={look.floatColours}
            skin={look.floatId}
            width={300}
            height={250}
            fit="slice"
            label={fighting ? t('float.fighting') : t('float.notCast')}
            labelIcon={fighting ? <FishOnIcon /> : <RodIcon />}
          />
        </div>
        <div className="pip__side" hidden={!side}>
          <ThiefChase />
          {fighting && game.fight && (
            <div className="pip__meters" data-testid="pip-fight">
              <Meter label={t('fight.tension')} icon={<IconLineTension size={16} />} value={game.fight.tension} tone={game.fight.tension > 0.8 ? 'alert' : 'primary'} iconSize={16} />
              <Meter label={t('fight.stamina')} icon={<IconFish size={16} />} value={game.fight.stamina} tone="leaf" />
            </div>
          )}
          {!can && <p className="pip__note small muted">{t('pip.goBack')}</p>}
        </div>
      </div>
      <footer className="pip__actions">
        {st === 'fighting' && game.fight && <SteerButton side={-1} active={game.fight.rodSide === -1} cue={cue === -1} />}
        {a.cut ? (
          <CutLineButton className="pip__primary" />
        ) : can ? (
          <button
            type="button"
            className={`action__button pip__primary${a.urgent ? ' is-urgent' : ''}${charging ? ' is-charging' : ''}`}
            data-testid="primary"
            data-power={charging ? power.toFixed(2) : undefined}
            style={charging ? ({ '--power': power } as CSSProperties) : undefined}
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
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
            {(game.phase === 'ready' || charging) && <PowerGauge power={power} />}
          </button>
        ) : (
          <button type="button" className="action__button pip__primary" data-testid="pip-back-main" onClick={back}>
            <span className="action__label">{t('pip.back')}</span>
          </button>
        )}
        {st === 'fighting' && game.fight && <SteerButton side={1} active={game.fight.rodSide === 1} cue={cue === 1} />}
      </footer>
    </div>
  )
}
