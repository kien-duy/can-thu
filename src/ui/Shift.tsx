import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { LOCATIONS, locationOf, rodOf, speciesOf } from '../content'
import { lakeFitText, rodNote, rodTitle } from '../game/lakeFit'
import { canFishAt, levelOf } from '../game/player'
import { type Fate, fateOf, isRare, isTrophy, mustRelease, pickAll, priceList, releaseXpOf, saleValueAt, settle, xpToXuAt } from '../game/keepnet'
import { canResumeShift, dayKey, HOUR_MS, kg, useGame } from '../game/store'
import { GAME_HOUR_MS } from '../sim/speed'
import { weatherNow } from '../game/labels'
import { weatherLook } from '../game/crossSection'
import { missedOf, shiftVerdict } from '../game/shiftStats'
import { linkPromptDue, setTips, useTips } from '../game/tips'
import { nm, num, tc, ticketLength, useT, xu } from '../i18n'
import { localHour, weatherFor } from '../sim/world'
import { FishArt } from './art/FishArt'
import { LocationArt, LockBadge } from './art/LocationArt'
import { CoinBadge } from './CoinBadge'
import { RarityBadge } from './RarityBadge'
import { useGoogleEnabled } from './AccountPanel'
import { useDialogFocus } from './dialog'
import { LangSwitch } from './SettingsPanel'

/**
 * Thay thanh nút câu khi đang xem đồ (đã đóng màn chọn hồ, chưa vào ca): các nút trên (Chuẩn bị, Sổ tay, Nhiệm vụ,
 * Cửa hàng, Thêm → bảng xếp hạng, tài khoản) dùng được như thường; nút này mở lại màn chọn hồ.
 */
export function BrowseBar() {
  const t = useT()
  return (
    <div className="action action--browse">
      <p className="action__hint" data-testid="browse-note">
        {t('pick.browseNote')}
      </p>
      <button type="button" className="action__button" data-testid="browse-go" onClick={() => useGame.getState().setBrowsing(false)}>
        {t('pick.browseGo')}
      </button>
    </div>
  )
}

/** Chọn chỗ câu (S03 làm lại): mỗi địa điểm một thẻ, vé theo giờ ở cả ba chỗ (chỗ nào không bán vé thì câu tự do). */
export function ShiftPicker() {
  const player = useGame((s) => s.player)
  const now = useGame((s) => Math.floor(s.now / 60_000) * 60_000)
  const start = useGame((s) => s.startShift)
  const guest = useGame((s) => s.account?.mode === 'guest')
  const repo = useGame((s) => s.repo)
  const google = useGoogleEnabled(repo)
  // lời mời liên kết Google (một lần): sau ca đầu có tiến độ thật, tới khi khách bấm "Không hỏi lại"
  const shifts = useTips((s) => s.shifts)
  const linkOff = useTips((s) => s.linkPromptOff)
  const invite = linkPromptDue({ guest, google, shifts, xp: player.xp, off: linkOff })
  const [pick, setPick] = useState(LOCATIONS[0]!.id)
  const level = levelOf(player.xp)
  const loc = locationOf(pick)
  const w = weatherFor(now, loc)
  const open = canFishAt(player, loc)
  const cheapest = Math.min(...loc.tickets.map((x) => x.priceXu))
  const t = useT()
  // bảng mở từ đây (Cách chơi) nằm đè lên: màn chọn chỗ phía sau thôi nhận Tab, chạm
  const covered = useGame((s) => s.panel !== null)
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  // nhóm radio: Tab vào thẻ đang chọn, mũi tên đổi thẻ (như radio thật), Home/End về thẻ đầu, cuối
  const onCardKey = (e: KeyboardEvent, i: number) => {
    const n = LOCATIONS.length
    const to = ({ ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    const j = (to + n) % n
    setPick(LOCATIONS[j]!.id)
    cards.current[j]?.focus()
  }
  return (
    <div className="overlay" inert={covered}>
      <section
        className="dialog dialog--wide"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={id}
        onKeyDown={(e) => {
          // Esc: đóng màn chọn hồ, chỉ xem đồ (chưa vào ca); nút "Chọn hồ câu" ở dưới mở lại
          if (e.key === 'Escape' && !e.defaultPrevented) useGame.getState().setBrowsing(true)
        }}
      >
        <div className="dialog__head">
          <h2 id={id} ref={head} tabIndex={-1}>
            {t('pick.title')}
          </h2>
          <button type="button" className="link" data-testid="picker-help" onClick={() => useGame.getState().openPanel('help')}>
            {t('help.open')}
          </button>
          <LangSwitch compact />
        </div>
        <p className="muted">
          {t('pick.have')} <CoinBadge coins={player.coins} testId="coins" /> · {t('hud.level', { n: level })}
          {' · '}
          {/* chỉ ghé xem đồ nghề, cửa hàng, nhiệm vụ, bảng xếp hạng mà không mua vé (góp ý 2026-12-04) */}
          <button type="button" className="link" data-testid="picker-browse" onClick={() => useGame.getState().setBrowsing(true)}>
            {t('pick.browse')}
          </button>
          {guest && google && (
            <>
              {' · '}
              <button
                type="button"
                className="link"
                data-testid="picker-login"
                onClick={() => void repo.linkGoogle()}
              >
                {t('pick.login')}
              </button>
            </>
          )}
        </p>
        {/* Google đó đã có bản lưu thì hỏi giữ bản nào (ui/GoogleConflict.tsx), không tự xoá bản khách (issue #3) */}
        {guest && google && (
          <p className="muted small" data-testid="picker-login-warn">
            {t('pick.loginWarn')}
          </p>
        )}
        {invite && (
          <div className="link-prompt" role="note" data-testid="link-prompt">
            <p className="small">
              <strong>{t('link.title')}</strong> {t('link.body')}
            </p>
            <div className="link-prompt__actions">
              <button type="button" className="primary" data-testid="link-prompt-go" onClick={() => void repo.linkGoogle()}>
                {t('acc.linkGoogle')}
              </button>
              <button type="button" className="ghost" data-testid="link-prompt-off" onClick={() => setTips({ linkPromptOff: true })}>
                {t('link.never')}
              </button>
            </div>
          </div>
        )}
        <div className="loc-row" role="radiogroup" aria-label={t('pick.locations')}>
          {LOCATIONS.map((l, i) => {
            const locked = !canFishAt(player, l)
            return (
              <button
                key={l.id}
                ref={(el) => {
                  cards.current[i] = el
                }}
                type="button"
                role="radio"
                aria-checked={pick === l.id}
                tabIndex={pick === l.id ? 0 : -1}
                onKeyDown={(e) => onCardKey(e, i)}
                className={`loc-card loc-card--${l.theme} art-loc${pick === l.id ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                data-testid={`loc-${l.id}`}
                onClick={() => setPick(l.id)}
              >
                <span className="art-loc__img">
                  <LocationArt theme={l.theme} label={t(`art.${l.theme}`)} hour={localHour(now)} weather={weatherLook(weatherFor(now, l))} />
                  {locked && (
                    <span className="art-loc__lock" title={t('art.locked')}>
                      <LockBadge />
                    </span>
                  )}
                </span>
                <span className="art-loc__text">
                  <span className="loc-card__kind">{t(`kind.${l.kind}`)}</span>
                  <strong>{nm(l)}</strong>
                  <span className="small loc-card__fit" data-testid={`fit-${l.id}`}>
                    {lakeFitText(l)}
                  </span>
                  <span className="small">{locked ? t('pick.locked', { n: l.minLevel }) : l.tickets.length ? (l.tickets.every((x) => x.priceXu === 0) ? t('pick.free') : t('pick.from', { price: xu(Math.min(...l.tickets.map((x) => x.priceXu))) })) : t('pick.freeNote')}</span>
                </span>
              </button>
            )
          })}
        </div>
        {!open ? (
          <p className="warn">{t('pick.needLevel', { n: loc.minLevel, level })}</p>
        ) : loc.tickets.length > 0 ? (
          <>
            <div className="ticket-row">
              {loc.tickets.map((x) => (
                <button key={x.hours} type="button" className="ticket" data-testid={`ticket-${x.hours}`} disabled={player.coins < x.priceXu} onClick={() => void start(loc.id, x.hours)}>
                  {/* "(giờ thật)" một dòng nhỏ riêng: trên điện thoại ba nút vé hẹp, gộp chung thì thời lượng xuống dòng */}
                  <strong>{ticketLength(x.hours)}</strong>{' '}
                  <span className="ticket__real">{t('pick.ticketReal')}</span>{' '}
                  <span>{x.priceXu === 0 ? t('pick.free') : xu(x.priceXu)}</span>
                </button>
              ))}
            </div>
            <p className="muted small">{t('pick.realTime')}</p>
            {player.coins < cheapest && (
              <div className="stack">
                <p className="warn">{t('pick.broke')}</p>
                {/* chỉ chủ hồ dịch vụ cho ghi sổ; ở sông, hồ núi thì chỉ về hồ dịch vụ */}
                {loc.kind === 'fee_pond' ? (
                  <button type="button" className="ghost" data-testid="ticket-credit" onClick={() => void start(loc.id, 1, true)}>
                    {t('pick.credit', { d: ticketLength(1) })}
                  </button>
                ) : (
                  <p className="muted small" data-testid="credit-elsewhere">
                    {t('pick.creditElsewhere', { loc: nm(LOCATIONS.find((l) => l.kind === 'fee_pond') ?? LOCATIONS[0]!) })}
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <button type="button" className="primary" data-testid="go-free" onClick={() => void start(loc.id, null)}>
            {t('pick.go', { loc: nm(loc) })}
          </button>
        )}
        {/* mô tả hồ, thời tiết hôm nay nằm dưới nút vé: màn điện thoại thấp (360×640) có thẻ hướng dẫn bước 1
            thì nút vé vẫn ở màn đầu, không phải cuộn mới thấy việc chính */}
        <Blurb text={tc(loc, 'summary')} name={nm(loc)} />
        <p className="muted">{t('pick.today', { ...weatherNow(w, localHour(now)), water: num(w.waterTempC, { max: 1 }), n: loc.species.length })}</p>
        <RodHint locId={loc.id} rodId={player.equipped.rod} />
        <PriceTable key={loc.id} locId={loc.id} />
      </section>
    </div>
  )
}

/** Cỡ cá, cần nên dùng của hồ đang chọn và cần đang lắp; cần không hợp thì nhắc (không chặn, vẫn mua vé được). */
function RodHint({ locId, rodId }: { locId: string; rodId: string }) {
  const t = useT()
  const loc = locationOf(locId)
  const rod = rodOf(rodId)
  const note = rodNote(rod, loc)
  return (
    <p className={note ? 'warn small' : 'muted small'} data-testid="pick-rod">
      {lakeFitText(loc)}. {t('pick.rodNow', { rod: rodTitle(rod) })}
      {note && <> {note}</>}
    </p>
  )
}

/**
 * Bảng giá cá của hồ đang chọn: giá bán mỗi kg và kinh nghiệm thả mỗi kg (game/keepnet.ts priceList). Loài chưa có
 * trong Sổ tay chỉ có tên và bóng đen, không lộ giá.
 */
function PriceTable({ locId }: { locId: string }) {
  const t = useT()
  const caught = useGame((s) => s.handbook)
  // giá hôm nay theo tin chợ cá (game/news.ts); đổi ngày lúc đang mở màn này thì bảng đổi theo
  const day = useGame((s) => dayKey(s.now))
  const known = new Set(caught.map((e) => e.speciesId))
  const rows = priceList(locId, day)
  return (
    <section className="price-list" aria-labelledby={`${locId}-prices`} data-testid="price-list">
      <div className="price-list__head">
        <h3 id={`${locId}-prices`}>{t('pick.prices')}</h3>
        <button type="button" className="link small" data-testid="picker-news" onClick={() => useGame.getState().openPanel('news')}>
          {t('news.open')}
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('pick.priceFish')}</th>
            <th scope="col">{t('pick.priceSell')}</th>
            <th scope="col">{t('pick.priceRelease')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const s = speciesOf(r.speciesId)
            const seen = known.has(r.speciesId)
            return (
              <tr key={r.speciesId} data-testid={`price-${r.speciesId}`} data-known={seen ? 'yes' : 'no'} data-news={r.newsMul > 1 ? 'up' : r.newsMul < 1 ? 'down' : undefined}>
                <th scope="row">
                  <span className={`price-list__pic${seen ? '' : ' price-list__pic--shadow'}`}>
                    <FishArt speciesId={r.speciesId} silhouette={!seen} />
                  </span>
                  <span className="price-list__name">
                    {nm(s)} {seen && <RarityBadge rarity={s.rarity} />}
                  </span>
                </th>
                {seen ? (
                  <>
                    <td>
                      {r.xuPerKg === null ? <span className="muted">{t('pick.priceNoSale')}</span> : t('pick.perKg', { v: xu(r.xuPerKg) })}
                      {r.newsMul !== 1 && <NewsArrow mul={r.newsMul} />}
                    </td>
                    <td>
                      {t('pick.perKg', { v: t('sum.xp', { n: num(r.xpPerKg) }) })}
                      {r.bonusXp > 0 && <span className="muted small"> {t('sum.xp', { n: r.bonusXp })}</span>}
                    </td>
                  </>
                ) : (
                  <>
                    <td aria-label={t('book.unknown')}>?</td>
                    <td aria-label={t('book.unknown')}>?</td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="muted small">{t('pick.priceNote')}</p>
    </section>
  )
}

/** Mũi tên lên, xuống cạnh giá có tin chợ cá hôm nay; số phần trăm ở tooltip và cho trình đọc màn hình. */
function NewsArrow({ mul }: { mul: number }) {
  const t = useT()
  const label = t(mul > 1 ? 'news.up' : 'news.down', { pct: Math.round(Math.abs(mul - 1) * 100) })
  return (
    <span className={`price-list__news price-list__news--${mul > 1 ? 'up' : 'down'}`} role="img" aria-label={label} title={label}>
      {mul > 1 ? '▲' : '▼'}
    </span>
  )
}

/**
 * Mô tả chỗ câu, rút gọn: câu đầu luôn hiện, phần còn lại ẩn sau nút "thêm" (nội dung content/ giữ nguyên).
 * Câu đầu dừng ở dấu chấm đầu tiên có khoảng trắng theo sau.
 */
function Blurb({ text, name }: { text: string; name: string }) {
  // mở rộng gắn với đúng đoạn mô tả đang hiện: đổi hồ thì tự thu gọn lại. Không dùng key đổi theo hồ: thẻ <p> cũ có lúc
  // không được gỡ khỏi trang, đổi hồ mấy lần là chồng mấy đoạn mô tả (thấy khi chụp màn chọn hồ 2026-12-03)
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === text
  const setOpen = (v: boolean) => setOpenFor(v ? text : null)
  const t = useT()
  const cut = text.search(/[.!?](\s|$)/)
  const head = cut < 0 ? text : text.slice(0, cut + 1)
  const rest = cut < 0 ? '' : text.slice(cut + 1).trim()
  return (
    <p className="art-blurb" data-testid="loc-blurb">
      {head}
      {rest && open && <> {rest}</>}
      {rest && (
        <>
          {' '}
          <button type="button" className="link" aria-expanded={open} aria-label={open ? undefined : t('pick.moreAria', { loc: name })} onClick={() => setOpen(!open)}>
            {open ? t('pick.less') : t('pick.more')}
          </button>
        </>
      )}
    </p>
  )
}

/**
 * Tổng kết cuối ca (S24): rọng có gì, bán hay thả từng con, lãi lỗ so với vé. Mặc định bán hết (như trước): người
 * chơi nửa idle bấm nút là xong, thu nhập không đổi; "Tự chọn" chọn cho từng con thứ đáng giá hơn (game/keepnet.ts).
 * Loài Sách Đỏ khoá ở "Thả". Tổng và nút chốt nằm dưới cùng, không cuộn theo bảng.
 */
export function ShiftSummary() {
  const keepnet = useGame((s) => s.keepnet)
  const session = useGame((s) => s.session)!
  const finish = useGame((s) => s.finishShift)
  const stats = useGame((s) => s.shiftStats)
  // lỡ bấm "Kết thúc ca sớm": vé còn giờ thì quay lại câu được (nút "Câu tiếp", phím Esc); hết vé thật thì không
  const resumable = useGame((s) => canResumeShift(s.session, s.now))
  const resume = useGame((s) => s.resumeShift)
  const id = useId()
  const head = useRef<HTMLHeadingElement>(null)
  useDialogFocus(head)
  useEffect(() => {
    if (!resumable) return
    const down = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && useGame.getState().panel === null) resume()
    }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [resumable, resume])
  const locId = session.locationId
  // giá theo tin chợ cá của ngày mở ca, kể cả ca qua nửa đêm (game/news.ts)
  const day = dayKey(session.startedAt)
  const [fates, setFates] = useState<Record<string, Fate>>(() => pickAll(keepnet, 'sell', locId, day))
  const verdict = shiftVerdict(stats, keepnet.length)
  const factor = locationOf(locId).saleFactor
  const paid = session.kind === 'paid_shift'
  const total = keepnet.reduce((a, c) => a + c.weightG, 0)
  const r = settle(keepnet, fates, locId, day)
  const coins = useGame((s) => s.player.coins)
  const net = r.earned - session.ticketCoins
  const t = useT()
  const presets: [Fate | 'auto', string][] = [
    ['sell', t('sum.allSell')],
    ['release', t('sum.allRelease')],
    ['auto', t('sum.auto')],
  ]
  const same = (how: Fate | 'auto') => {
    const want = pickAll(keepnet, how, locId, day)
    return keepnet.every((c) => fateOf(c, fates[c.id]) === want[c.id])
  }
  return (
    <div className="overlay">
      <section className="dialog keep" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={id}>
        <div className="keep__body">
          <h2 id={id} ref={head} tabIndex={-1}>
            {paid ? t('sum.over') : t('sum.home')}
          </h2>
          <p>
            {t('sum.keepnet1')} <strong>{t('sum.fish', { n: keepnet.length })}</strong>, {kg(total)}&nbsp;kg.{keepnet.length > 0 && ` ${t('sum.ask')}`}
          </p>
          {keepnet.length > 0 && (
            <>
              <div className="seg keep__presets" role="group" aria-label={t('sum.presetsAria')}>
                {presets.map(([how, label]) => (
                  <button key={how} type="button" className={`seg__opt${same(how) ? ' is-active' : ''}`} aria-pressed={same(how)} data-testid={`keep-${how}`} onClick={() => setFates(pickAll(keepnet, how, locId, day))}>
                    {label}
                  </button>
                ))}
              </div>
              <p className="muted small">{t('sum.autoNote', { rate: num(xpToXuAt(locId), { max: 1 }) })}</p>
              <table className="table keep__table">
                <tbody>
                  {keepnet.map((c) => {
                    const sp = speciesOf(c.speciesId)
                    const red = mustRelease(c.speciesId)
                    const fate = fateOf(c, fates[c.id])
                    const tags = [isRare(c.speciesId, locId) && !red ? t('sum.rare') : '', isTrophy(c.speciesId, c.weightG, locId) ? t('sum.trophy') : ''].filter(Boolean)
                    const choose = (f: Fate) => setFates((x) => ({ ...x, [c.id]: f }))
                    return (
                      <tr key={c.id} data-testid="keep-row" data-fate={fate} data-species={c.speciesId}>
                        <td>
                          <div className="keep__name">{nm(sp)}</div>
                          <div className="muted small">
                            {kg(c.weightG)}&nbsp;kg{tags.map((x) => ` · ${x}`).join('')}
                          </div>
                          {red && <div className="warn small" data-testid="keep-redbook">{t('sum.redBook')}</div>}
                        </td>
                        <td className="keep__pick">
                          <div className="seg" role="group" aria-label={t('sum.pickAria', { name: nm(sp), kg: kg(c.weightG) })}>
                            <button type="button" className={`seg__opt keep__opt${fate === 'sell' ? ' is-active' : ''}`} aria-pressed={fate === 'sell'} disabled={red} data-testid="row-sell" onClick={() => choose('sell')}>
                              <span className="keep__verb">{t('sum.optSell')}</span>
                              <span>{red ? t('sum.noSale') : xu(saleValueAt(c, locId, day))}</span>
                            </button>
                            <button type="button" className={`seg__opt keep__opt${fate === 'release' ? ' is-active' : ''}`} aria-pressed={fate === 'release'} data-testid="row-release" onClick={() => choose('release')}>
                              <span className="keep__verb">{t('sum.optRelease')}</span>
                              <span>{t('sum.xp', { n: releaseXpOf(c, locId) })}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          )}
          {verdict && (
            <p className="muted" data-testid="shift-verdict">
              {verdict.key === 'sum.blank' ? t('sum.blank') : t(verdict.key, { n: verdict.n })}
            </p>
          )}
          <p className="muted small" data-testid="shift-stats">
            {t('sum.stats', { bites: stats.bites, hooked: stats.hooked, missed: missedOf(stats) })}
          </p>
        </div>
        <div className="keep__foot">
          {keepnet.length > 0 &&
            (paid ? (
              <p>
                {factor < 1 ? t('sum.paidDealer', { value: xu(r.earned), pct: Math.round(factor * 100), ticket: xu(session.ticketCoins) }) : t('sum.paid', { value: xu(r.earned), ticket: xu(session.ticketCoins) })} <strong className={net >= 0 ? 'good' : 'warn'}>{net >= 0 ? t('sum.profit', { v: xu(net) }) : t('sum.loss', { v: xu(-net) })}</strong>
              </p>
            ) : (
              <p>{t('sum.dealer', { value: xu(r.earned), pct: Math.round(factor * 100) })}</p>
            ))}
          {/* số dư sau ca: xu đang có + tiền bán theo lựa chọn hiện tại (vé đã trừ lúc vào ca) */}
          <p className="keep__balance" data-testid="balance-after">
            <CoinBadge coins={coins + r.earned} label={t('sum.balanceAfter')} testId="coins-after" />
          </p>
          <div className="keep__actions">
            {resumable && (
              <button type="button" className="ghost keep__resume" data-testid="resume-shift" onClick={resume}>
                {t('sum.resume')}
              </button>
            )}
            <button type="button" className="primary keep__go" data-testid="sell" onClick={() => void finish(fates)}>
              {keepnet.length === 0 ? (
                t('sum.tomorrow')
              ) : (
                <>
                  {r.sold.length > 0 && <span>{t('sum.confirmSell', { n: r.sold.length, xu: xu(r.earned) })}</span>}
                  {r.sold.length > 0 && r.released.length > 0 && <span aria-hidden="true"> · </span>}
                  {r.released.length > 0 && <span>{t('sum.confirmRelease', { n: r.released.length, xp: r.xp })}</span>}
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

/**
 * Ca còn bao lâu, giờ:phút thật (vé 1 giờ lúc mới vào ca: "0:30", vì game nhanh gấp GAME_SPEED). Ở ?fast=1 (một giờ
 * vé chỉ 60 s) thì hiện như ở tốc độ thường, để chữ trên màn hình giống bản thật.
 */
export function shiftRemaining(plannedEndAt: number | undefined, now: number): string {
  if (!plannedEndAt) return ''
  const ms = (Math.max(0, plannedEndAt - now) * GAME_HOUR_MS) / HOUR_MS
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return `${h}:${String(m).padStart(2, '0')}`
}
