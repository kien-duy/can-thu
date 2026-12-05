import { useEffect, useState } from 'react'
import { LOCATIONS, SPECIES, speciesOf } from '../content'
import { type BoardKind, boardKey, type BoardPeriod, type Leaderboard as Board, type LeaderboardRow } from '../data'
import { kg, useGame } from '../game/store'
import { clockLabel } from '../game/labels'
import { dateFmt, errorText, nm, num, useT } from '../i18n'
import { Sheet, Tabs } from './Sheet'

/**
 * Bảng xếp hạng thật (Thêm → Bảng xếp hạng): đọc từ server, chỉ tính cá server đã kiểm.
 * Bản lưu trên máy (?store=local) không có; mất mạng thì hiện bảng đã tải lần trước kèm giờ tải.
 */
const BOARD_IDS: readonly BoardKind[] = ['biggest', 'weight', 'species']

const ALL = ''

export function LeaderboardPanel() {
  const repo = useGame((s) => s.repo)
  const account = useGame((s) => s.account)
  const sessionLoc = useGame((s) => s.session?.locationId)
  const [board, setBoard] = useState<BoardKind>('biggest')
  const [period, setPeriod] = useState<BoardPeriod>('week')
  const [location, setLocation] = useState<string>(sessionLoc ?? ALL)
  const [species, setSpecies] = useState<string>(ALL)
  const [reload, setReload] = useState(0)
  const t = useT()
  const local = repo.kind === 'local'
  const query = { board, period, location: location || undefined, species: board === 'biggest' ? species || undefined : undefined }
  const key = `${boardKey(query)}#${reload}`
  // kết quả lần tải gần nhất (có thể của bộ lọc cũ trong lúc đang tải bộ lọc mới)
  const [got, setGot] = useState<{ key: string; data: Board | null; error: string | null } | null>(null)
  const loading = got?.key !== key
  const data = got?.data ?? null
  const error = loading ? null : (got?.error ?? null)

  useEffect(() => {
    if (local) return
    let live = true
    const q = { board, period, location: location || undefined, species: board === 'biggest' ? species || undefined : undefined }
    const k = `${boardKey(q)}#${reload}`
    repo
      .leaderboard(q)
      .then((b) => live && setGot({ key: k, data: b, error: null }))
      .catch((e: unknown) => live && setGot({ key: k, data: null, error: errorText(e) }))
    return () => {
      live = false
    }
  }, [repo, local, board, period, location, species, reload])

  const speciesHere = SPECIES.filter((s) => !location || LOCATIONS.find((l) => l.id === location)?.species.some((x) => x.id === s.id))
  const pickLocation = (id: string) => {
    setLocation(id)
    if (species && id && !LOCATIONS.find((l) => l.id === id)?.species.some((x) => x.id === species)) setSpecies(ALL)
  }

  if (local)
    return (
      <Sheet title={t('app.leaderboard')}>
        <p data-testid="board-needs-server">{t('board.needsServer')}</p>
      </Sheet>
    )

  return (
    <Sheet title={t('app.leaderboard')}>
      <div className="leaderboard" data-testid="leaderboard" data-loading={loading ? 'yes' : 'no'}>
        <Tabs value={board} onChange={setBoard} options={BOARD_IDS.map((id) => ({ id, label: t(`board.${id}`) }))}>
          <div className="board-filters">
            <label>
              <span className="muted small">{t('pick.locations')}</span>
              <select data-testid="board-location" value={location} onChange={(e) => pickLocation(e.target.value)}>
                <option value={ALL}>{t('board.everywhere')}</option>
                {LOCATIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {nm(l)}
                  </option>
                ))}
              </select>
            </label>
            {board === 'biggest' && (
              <label>
                <span className="muted small">{t('board.speciesFilter')}</span>
                <select data-testid="board-species" value={species} onChange={(e) => setSpecies(e.target.value)}>
                  <option value={ALL}>{t('board.allSpecies')}</option>
                  {speciesHere.map((s) => (
                    <option key={s.id} value={s.id}>
                      {nm(s)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span className="muted small">{t('board.period')}</span>
              <select data-testid="board-period" value={period} onChange={(e) => setPeriod(e.target.value as BoardPeriod)}>
                <option value="week">{t('board.week')}</option>
                <option value="all">{t('board.allTime')}</option>
              </select>
            </label>
          </div>

          {data?.offline && (
            <p className="warn small" data-testid="board-offline">
              {t('board.offline', { time: clockLabel(data.offline.fetchedAt), day: dayLabel(data.offline.fetchedAt) })}
            </p>
          )}
          {error && !data && (
            <div className="stack">
              <p className="warn" data-testid="board-error">
                {t('board.error', { error })}
              </p>
              <button type="button" className="ghost" onClick={() => setReload((x) => x + 1)}>
                {t('board.retry')}
              </button>
            </div>
          )}
          {!data && !error && <p className="muted">{t('board.loading')}</p>}
          {data && <Rows data={data} />}
          {data && (
            <p className="muted small" data-testid="board-updated">
              {t('board.updated', { n: data.total, time: clockLabel(data.updatedAt) })}
              {period === 'week' ? ` · ${t('board.weekFrom', { day: weekLabel(data.weekStart) })}` : ''}
            </p>
          )}

          <section className="board-me card">
            <p className="small">
              {t('board.myName')} <strong data-testid="board-my-name">{account?.displayName ?? '…'}</strong>
              {account?.hideFromBoards && <span className="muted"> {t('board.hiddenTag')}</span>}
            </p>
            <button type="button" className="ghost ghost--small" data-testid="board-rename" onClick={() => useGame.getState().openPanel('account', 'push')}>
              {t('board.rename')}
            </button>
          </section>
          <p className="muted small">
            {t('board.fair')}
          </p>
        </Tabs>
      </div>
    </Sheet>
  )
}

function Rows({ data }: { data: Board }) {
  const t = useT()
  const unit = (r: LeaderboardRow) => (data.board === 'species' ? t('board.nSpecies', { n: num(r.value) }) : `${kg(r.value)} kg`)
  const own = data.rows.some((r) => r.me) ? null : data.me
  if (data.rows.length === 0)
    return (
      <p className="muted" data-testid="board-empty">
        {t('board.empty')}
      </p>
    )
  return (
    <>
      <ol className="ranks" data-testid="board-rows">
        {data.rows.map((r, i) => (
          <Row key={`${r.rank}-${r.name}-${i}`} r={r} unit={unit(r)} board={data} />
        ))}
      </ol>
      {own && (
        <ol className="ranks ranks--own" data-testid="board-own">
          <li className="ranks__gap" aria-hidden="true">
            …
          </li>
          <Row r={own} unit={unit(own)} board={data} />
        </ol>
      )}
      {!own && !data.rows.some((r) => r.me) && (
        <p className="muted small" data-testid="board-not-ranked">
          {data.hidden ? t('board.youHidden') : t('board.notRanked')}
        </p>
      )}
    </>
  )
}

function Row({ r, unit, board }: { r: LeaderboardRow; unit: string; board: Board }) {
  const t = useT()
  return (
    <li className={`ranks__row${r.me ? ' is-me' : ''}`} data-me={r.me ? 'yes' : 'no'} aria-current={r.me ? 'true' : undefined}>
      <span className="ranks__rank">{r.rank}</span>
      <span className="ranks__name">
        {r.name}
        {r.me && <span className="ranks__you"> {t('board.youTag')}</span>}
        {board.board === 'biggest' && !board.species && r.speciesId && <span className="muted small"> · {nm(speciesOf(r.speciesId))}</span>}
      </span>
      <strong className="ranks__value">{unit}</strong>
    </li>
  )
}

function weekLabel(ms: number) {
  return dateFmt({ weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(ms)
}

function dayLabel(ms: number) {
  return dateFmt({ day: '2-digit', month: '2-digit' }).format(ms)
}
