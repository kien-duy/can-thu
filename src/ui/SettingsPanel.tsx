import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { deviceNote, readDevice } from '../game/prefs'
import { type Prefs, useGame } from '../game/store'
import { type Lang, LANGS, useT } from '../i18n'
import { IconInfo } from './icons/Icon'
import { Sheet } from './Sheet'
import { wakeLockSupported } from '../game/wakeLock'
import { pipSupported } from '../game/pip'

type Opt<K extends keyof Prefs> = { v: Prefs[K]; label: string; note?: string }

/**
 * Một mục cài đặt: tên bên trái, thanh chọn liền khối bên phải. Lời giải thích từng lựa chọn không chiếm chỗ:
 * nằm trong nút (i), rê chuột, focus bàn phím hoặc chạm vào thì hiện (`hint` thêm một câu chung cho cả mục).
 */
function Choice<K extends keyof Prefs>({ label, k, options, testId, hint }: { label: string; k: K; options: Opt<K>[]; testId?: string; hint?: string }) {
  const value = useGame((s) => s.prefs[k])
  const set = useGame((s) => s.setPrefs)
  const notes = options.filter((o) => o.note)
  const lid = useId()
  return (
    <div className="setting" data-testid={testId}>
      <div className="setting__label">
        <span id={lid}>{label}</span>
        {(hint || notes.length > 0) && (
          <InfoTip label={label}>
            {hint && <p>{hint}</p>}
            {notes.length > 0 && (
              <dl>
                {notes.map((o) => (
                  <div key={String(o.v)}>
                    <dt>{o.label}</dt>
                    <dd>{o.note}</dd>
                  </div>
                ))}
              </dl>
            )}
          </InfoTip>
        )}
      </div>
      <div className="seg" role="group" aria-labelledby={lid}>
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            className={`seg__opt${value === o.v ? ' is-active' : ''}`}
            aria-pressed={value === o.v}
            data-value={String(o.v)}
            onClick={() => set({ [k]: o.v } as Partial<Prefs>)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Nút (i): hiện lời giải thích khi rê chuột hoặc focus; máy cảm ứng thì chạm để mở/đóng, Esc hoặc chạm ra ngoài để đóng. */
function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  return (
    <span ref={ref} className={`info${open ? ' is-open' : ''}`} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className="info__btn"
        aria-label={t('set.info', { name: label })}
        aria-expanded={open}
        aria-describedby={id}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation()
            setOpen(false)
          }
        }}
      >
        <IconInfo size={16} />
      </button>
      <span role="tooltip" id={id} className="info__tip">
        {children}
      </span>
    </span>
  )
}

/** Tên ngôn ngữ viết bằng chính ngôn ngữ đó (không dịch), để ai cũng nhận ra. */
export const LANG_NAME: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English' }
/** Nhãn mục chọn ngôn ngữ: luôn song ngữ, người lạc vào ngôn ngữ không đọc được vẫn tìm ra. */
const LANG_LABEL = 'Ngôn ngữ / Language'

/** Nút đổi nhanh ngôn ngữ (màn chọn chỗ câu): bấm là sang ngôn ngữ kia. */
export function LangSwitch({ compact }: { compact?: boolean }) {
  const lang = useGame((s) => s.prefs.lang)
  const other = LANGS.find((l) => l !== lang)!
  return (
    <button
      type="button"
      className={`ghost${compact ? ' ghost--small' : ''}`}
      data-testid="lang-switch"
      lang={other}
      aria-label={`${LANG_LABEL}: ${LANG_NAME[other]}`}
      onClick={() => useGame.getState().setPrefs({ lang: other })}
    >
      {LANG_NAME[other]}
    </button>
  )
}

export function SettingsPanel() {
  const note = deviceNote(readDevice())
  const t = useT()
  return (
    <Sheet
      title={t('app.settings')}
      aside={
        <span className="settings__aside">
          {t('set.thisDevice')}
          {note && (
            <InfoTip label={t('set.thisDevice')}>
              <p data-testid="device-note">{note}</p>
            </InfoTip>
          )}
        </span>
      }
    >
      <div className="settings">
        <Choice label={LANG_LABEL} k="lang" testId="set-lang" options={LANGS.map((l) => ({ v: l, label: LANG_NAME[l] }))} />
        <Choice
          label={t('set.scene')}
          k="scene"
          testId="set-scene"
          options={[
            { v: '3d', label: '3D', note: t('set.scene3d') },
            { v: '2d', label: '2D', note: t('set.scene2d') },
          ]}
        />
        <Choice
          label={t('set.quality')}
          k="quality"
          testId="set-quality"
          options={[
            { v: 'low', label: t('set.low'), note: t('set.lowNote') },
            { v: 'medium', label: t('set.medium') },
            { v: 'high', label: t('set.high'), note: t('set.highNote') },
          ]}
        />
        <Choice
          label={t('set.floatSize')}
          k="floatSize"
          testId="set-float-size"
          options={[
            { v: 's', label: t('set.small') },
            { v: 'm', label: t('set.medium') },
            { v: 'l', label: t('set.large') },
          ]}
        />
        <Choice
          label={t('set.fight')}
          k="fightStyle"
          testId="set-fight"
          options={[
            { v: 'keys', label: t('set.keys'), note: t('set.keysNote') },
            { v: 'drag', label: t('set.drag'), note: t('set.dragNote') },
          ]}
        />
        <Choice
          label={t('set.sound')}
          k="sound"
          testId="set-sound"
          options={[
            { v: true, label: t('set.on') },
            { v: false, label: t('set.off'), note: t('set.soundOffNote') },
          ]}
        />
        {wakeLockSupported() && (
          <Choice
            label={t('set.awake')}
            hint={t('set.awakeHint')}
            k="keepAwake"
            testId="set-awake"
            options={[
              { v: true, label: t('set.on') },
              { v: false, label: t('set.off') },
            ]}
          />
        )}
        {pipSupported() && (
          <Choice
            label={t('set.pipAuto')}
            hint={t('set.pipAutoHint')}
            k="pipAuto"
            testId="set-pip-auto"
            options={[
              { v: true, label: t('set.on') },
              { v: false, label: t('set.off') },
            ]}
          />
        )}
        <Choice
          label={t('set.xray')}
          hint={t('set.xrayHint')}
          k="xray"
          testId="set-xray"
          options={[
            { v: false, label: t('set.off') },
            { v: true, label: t('set.on'), note: t('set.xrayNote') },
          ]}
        />
      </div>
    </Sheet>
  )
}
