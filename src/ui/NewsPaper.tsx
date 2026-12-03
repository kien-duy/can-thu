import { useEffect, useId, useRef } from 'react'
import { speciesOf } from '../content'
import { issueNo, newsFor, type NewsItem, weekdayOf } from '../game/news'
import { dayKey, useGame } from '../game/store'
import { useTutorial } from '../game/tutorial'
import { nm, tc, useT } from '../i18n'
import { FishArt } from './art/FishArt'
import { useDialogFocus } from './dialog'
import '../styles/news.css'

/** Ngày đã tự mở báo gần nhất ("YYYY-MM-DD"): mỗi ngày chỉ tự mở một lần. */
const SEEN_KEY = 'can-thu:news-seen'

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

function writeSeen(day: string) {
  try {
    if ((localStorage.getItem(SEEN_KEY) ?? '') >= day) return
    localStorage.setItem(SEEN_KEY, day)
  } catch {
    /* chế độ riêng tư: chỉ nhớ trong phiên (lần tải sau tự mở lại) */
  }
}

/**
 * Tự mở báo một lần mỗi ngày, lúc vào game ở màn chọn chỗ câu. Không mở khi: đang dở ca (vào thẳng HUD), có bảng
 * khác đang mở, chưa câu được con nào (người mới, hướng dẫn đang chạy), hay hôm nay đã mở rồi (tự mở hay tự bấm).
 * Chỉ xét một lần lúc khởi động, không bật ra giữa chừng khi vừa xong ca đầu.
 */
export function useNewsAutoOpen() {
  const booted = useGame((s) => s.booted)
  useEffect(() => {
    if (!booted) return
    const st = useGame.getState()
    if (st.session || st.panel !== null || st.handbook.length === 0 || useTutorial.getState().t.status === 'on') return
    // đã mở hôm nay hay một ngày sau hôm nay (đồng hồ máy bị chỉnh lùi): thôi
    if ((readSeen() ?? '') >= dayKey(Date.now())) return
    st.openPanel('news')
  }, [booted])
}

const WEEKDAYS = ['news.wd0', 'news.wd1', 'news.wd2', 'news.wd3', 'news.wd4', 'news.wd5', 'news.wd6'] as const
const pct = (mul: number) => Math.round(Math.abs(mul - 1) * 100)

/**
 * "Báo Chợ Cá": tờ báo giấy nhỏ với 1–3 tin chợ cá trong ngày (game/news.ts). Trong ca thì là báo của ngày mở ca
 * (giá cá trong ca theo ngày đó); ngoài ca là báo hôm nay. Giấy giữ màu giấy ở cả giao diện tối (styles/news.css).
 */
export function NewsPaper() {
  const t = useT()
  const day = useGame((s) => dayKey(s.session ? s.session.startedAt : Date.now()))
  const close = () => useGame.getState().openPanel(null)
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  useEffect(() => writeSeen(dayKey(Date.now())), [])
  const items = newsFor(day)
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const date = t('news.date', { wd: t(WEEKDAYS[weekdayOf(day)]!), d: String(d), m: String(m), y: String(y) })
  return (
    <div className="overlay news-overlay" onClick={close}>
      <article className="news" role="dialog" aria-modal="true" aria-labelledby={id} data-testid="news" data-day={day} onClick={(e) => e.stopPropagation()}>
        <header className="news__mast">
          <p className="news__kicker">{t('news.kicker')}</p>
          <h2 id={id} ref={head} tabIndex={-1} className="news__title">
            {t('news.title')}
          </h2>
          <p className="news__issue" data-testid="news-issue">
            {t('news.issue', { n: issueNo(day), date })}
          </p>
        </header>
        <div className={`news__cols news__cols--${items.length}`}>
          {items.map((it, i) => (
            <Article key={it.id} item={it} lead={i === 0} />
          ))}
        </div>
        <footer className="news__foot">
          <p className="news__note">{t('news.note')}</p>
          <button type="button" className="news__close" data-testid="news-close" onClick={close}>
            {t('news.close')}
          </button>
        </footer>
      </article>
    </div>
  )
}

function Article({ item, lead }: { item: NewsItem; lead: boolean }) {
  const t = useT()
  const up = item.priceMul > 1
  const sp = item.species[0]!
  return (
    <section className={`news__item${lead ? ' news__item--lead' : ''}`} data-testid={`news-${item.id}`} data-dir={up ? 'up' : 'down'}>
      <h3 className="news__headline">{tc(item, 'headline')}</h3>
      <p className="news__effect">
        {item.species.map((s) => (
          <span key={s} className={`news__chip news__chip--${up ? 'up' : 'down'}`} data-testid={`news-chip-${s}`}>
            <span aria-hidden="true">{up ? '▲' : '▼'}</span> {nm(speciesOf(s))}: {t(up ? 'news.up' : 'news.down', { pct: pct(item.priceMul) })}
          </span>
        ))}
        {item.biteMul && <span className="news__chip news__chip--bite">{t('news.bites')}</span>}
      </p>
      <p className="news__body">
        <span className="news__pic">
          <FishArt speciesId={sp} />
        </span>
        {tc(item, 'body')}
      </p>
    </section>
  )
}
