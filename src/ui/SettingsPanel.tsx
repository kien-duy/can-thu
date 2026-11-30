import { deviceNote, readDevice } from '../game/prefs'
import { type Prefs, useGame } from '../game/store'
import { type Lang, LANGS, useT } from '../i18n'
import { Sheet } from './Sheet'

function Choice<K extends keyof Prefs>({ label, k, options, testId }: { label: string; k: K; options: { v: Prefs[K]; label: string; note?: string }[]; testId?: string }) {
  const value = useGame((s) => s.prefs[k])
  const set = useGame((s) => s.setPrefs)
  return (
    <fieldset className="fieldset" data-testid={testId}>
      <legend>{label}</legend>
      <div className="row">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            className={`choice choice--inline${value === o.v ? ' is-active' : ''}`}
            aria-pressed={value === o.v}
            data-value={String(o.v)}
            onClick={() => set({ [k]: o.v } as Partial<Prefs>)}
          >
            <strong>{o.label}</strong>
            {o.note && <span className="muted small">{o.note}</span>}
          </button>
        ))}
      </div>
    </fieldset>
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
    <Sheet title={t('app.settings')} aside={t('set.thisDevice')}>
      <div className="stack">
        <Choice label={LANG_LABEL} k="lang" testId="set-lang" options={LANGS.map((l) => ({ v: l, label: LANG_NAME[l] }))} />
        {note && (
          <p className="muted small" data-testid="device-note">
            {note}
          </p>
        )}
        <Choice
          label={t('set.scene')}
          k="scene"
          options={[
            { v: '3d', label: '3D', note: t('set.scene3d') },
            { v: '2d', label: t('app.view2d'), note: t('set.scene2d') },
          ]}
        />
        <Choice
          label={t('set.quality')}
          k="quality"
          options={[
            { v: 'low', label: t('set.low'), note: t('set.lowNote') },
            { v: 'medium', label: t('set.medium') },
            { v: 'high', label: t('set.high'), note: t('set.highNote') },
          ]}
        />
        <Choice
          label={t('set.floatSize')}
          k="floatSize"
          options={[
            { v: 's', label: t('set.small') },
            { v: 'm', label: t('set.medium') },
            { v: 'l', label: t('set.large') },
          ]}
        />
        <Choice
          label={t('set.fight')}
          k="fightStyle"
          options={[
            { v: 'keys', label: t('set.keys'), note: t('set.keysNote') },
            { v: 'drag', label: t('set.drag'), note: t('set.dragNote') },
          ]}
        />
        <Choice
          label={t('set.sound')}
          k="sound"
          options={[
            { v: true, label: t('set.on') },
            { v: false, label: t('set.off'), note: t('set.soundOffNote') },
          ]}
        />
        <Choice
          label={t('set.xray')}
          k="xray"
          options={[
            { v: false, label: t('set.off') },
            { v: true, label: t('set.on'), note: t('set.xrayNote') },
          ]}
        />
      </div>
    </Sheet>
  )
}
