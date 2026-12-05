import type { ReactNode } from 'react'
import { LOCATIONS, speciesOf } from '../content'
import { type Panel, useGame } from '../game/store'
import { sendTutorial } from '../game/tutorial'
import { type Key, nm, tc, useT } from '../i18n'
import { localHour } from '../sim/world'
import { FishArt } from './art/FishArt'
import { LocationArt } from './art/LocationArt'
import { ChumIcon, FloatIcon, HookIcon, RodIcon } from './HudIcons'
import { BowlArt, IconBook, IconKeepnet, IconLineTension, IconOffice, IconPrep } from './icons'
import { Sheet } from './Sheet'
import '../styles/tutorial.css'

/** Một nút dưới mục: mở bảng tương ứng, hoặc làm một việc (chế độ văn phòng). */
type LinkKey = Extract<Key, `help.go${string}`>
type Link = { label: LinkKey; panel: Panel } | { label: LinkKey; run: () => void }
/** chữ của mục (không có tham số) */
type TextKey = Extract<Key, `help.s${number}.${'title' | 'body' | 'temp'}`>

interface Section {
  id: string
  art: ReactNode
  title: TextKey
  body: TextKey[]
  links?: Link[]
  extra?: ReactNode
}

/**
 * Trang "Cách chơi": cả vòng một ca câu, mỗi mục vài câu kèm hình có sẵn trong game và nút mở đúng chỗ.
 * Mục đọc phao liệt kê cách phao báo của các loài ở hồ đang câu (hoặc hồ đầu tiên khi chưa vào ca).
 */
export function HowToPlay() {
  const t = useT()
  const loc = useGame((s) => (s.session ? s.cfg.location : LOCATIONS[0]!))
  const view = useGame((s) => s.view)
  const hour = useGame((s) => localHour(Math.floor(s.now / 3_600_000) * 3_600_000))
  const open = (p: Panel) => useGame.getState().openPanel(p, 'push')
  const office: Link =
    view === 'office'
      ? { label: 'help.goScene', run: () => (useGame.getState().setView('3d'), open(null)) }
      : { label: 'help.goOffice', run: () => (useGame.getState().setView('office'), open(null)) }
  const tells = [...loc.species].sort((a, b) => b.weight - a.weight).map((x) => speciesOf(x.id))
  const sections: Section[] = [
    { id: 'lake', art: <LocationArt theme={LOCATIONS[0]!.theme} label="" hour={hour} weather="sunny" />, title: 'help.s1.title', body: ['help.s1.body'] },
    { id: 'rig', art: <FloatIcon />, title: 'help.s2.title', body: ['help.s2.body'], links: [{ label: 'help.goTray', panel: 'tray' }] },
    { id: 'bait', art: <BowlArt />, title: 'help.s3.title', body: ['help.s3.body', 'help.s3.temp'], links: [{ label: 'help.goTray', panel: 'tray' }, { label: 'help.goShop', panel: 'shop' }] },
    { id: 'gear', art: <IconPrep size={28} />, title: 'help.s4.title', body: ['help.s4.body'], links: [{ label: 'help.goTray', panel: 'tray' }, { label: 'help.goShop', panel: 'shop' }] },
    { id: 'chum', art: <ChumIcon />, title: 'help.s5.title', body: ['help.s5.body'] },
    { id: 'cast', art: <RodIcon />, title: 'help.s6.title', body: ['help.s6.body'] },
    {
      id: 'float',
      art: <FloatIcon />,
      title: 'help.s7.title',
      body: ['help.s7.body'],
      links: [
        { label: 'help.goBook', panel: 'handbook' },
        { label: 'help.goSettings', panel: 'settings' },
      ],
      extra: (
        <>
          <p className="muted">{t('help.s7.here', { loc: nm(loc) })}</p>
          <ul className="howto__tells" data-testid="howto-tells">
            {tells.map((s) => (
              <li key={s.id}>
                <FishArt speciesId={s.id} className="howto__fish" />
                <span>
                  <strong>{nm(s)}</strong>: {tc(s, 'floatTell')}
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
    },
    { id: 'strike', art: <HookIcon />, title: 'help.s8.title', body: ['help.s8.body'], links: [{ label: 'help.goBook', panel: 'handbook' }] },
    { id: 'fight', art: <IconLineTension size={28} />, title: 'help.s9.title', body: ['help.s9.body'], links: [{ label: 'help.goSettings', panel: 'settings' }] },
    { id: 'land', art: <IconKeepnet size={28} />, title: 'help.s10.title', body: ['help.s10.body'] },
    {
      id: 'sell',
      art: <IconBook size={28} />,
      title: 'help.s11.title',
      body: ['help.s11.body'],
      links: [
        { label: 'help.goBook', panel: 'handbook' },
        { label: 'help.goQuests', panel: 'quests' },
        { label: 'help.goShop', panel: 'shop' },
      ],
    },
    { id: 'office', art: <IconOffice size={28} />, title: 'help.s12.title', body: ['help.s12.body'], links: [office, { label: 'help.goSettings', panel: 'settings' }] },
  ]
  return (
    <Sheet title={t('help.title')}>
      <div className="stack" data-testid="howto">
        <div className="howto__tour">
          <p>{t('help.tourNote')}</p>
          <button
            type="button"
            className="primary"
            data-testid="start-tutorial"
            onClick={() => {
              sendTutorial({ type: 'start' })
              open(null)
            }}
          >
            {t('help.tour')}
          </button>
        </div>
        <p className="muted">{t('help.intro')}</p>
        <ol className="howto__list">
          {sections.map((s, i) => (
            <li key={s.id} className="howto__sec" data-testid={`howto-${s.id}`}>
              <span className="howto__art" aria-hidden="true">
                {s.art}
              </span>
              <h3>
                <span className="howto__num">{i + 1}.</span>
                {t(s.title)}
              </h3>
              <div className="howto__body">
                {s.body.map((k, j) => (
                  <p key={k} className={j > 0 ? 'muted' : undefined}>
                    {t(k)}
                  </p>
                ))}
                {s.extra}
                {s.links && (
                  <div className="howto__links">
                    {s.links.map((l) => (
                      <button key={l.label} type="button" className="ghost" onClick={'panel' in l ? () => open(l.panel) : l.run}>
                        {t(l.label)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  )
}
