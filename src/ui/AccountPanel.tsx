import { useEffect, useState } from 'react'
import { activeTitle } from '../game/achievements'
import { levelOf, xpForLevel } from '../game/player'
import { useGame } from '../game/store'
import { errorText, num, useT, xu } from '../i18n'
import type { GameRepository } from '../data/types'
import { Sheet } from './Sheet'

/** Tên hiện trên bảng xếp hạng và "Ẩn tôi khỏi bảng xếp hạng". Email không bao giờ hiện trên bảng. */
function BoardProfile() {
  const account = useGame((s) => s.account)!
  const repo = useGame((s) => s.repo)
  const toast = useGame((s) => s.toast)
  const t = useT()
  const [name, setName] = useState(account.displayName ?? '')
  const [busy, setBusy] = useState(false)
  // ô đánh dấu đổi ngay khi bấm; server từ chối thì trả lại như cũ
  const [hide, setHide] = useState(!!account.hideFromBoards)
  const save = async (patch: Parameters<typeof repo.updateProfile>[0], okText: string) => {
    setBusy(true)
    if (patch.hideFromBoards !== undefined) setHide(patch.hideFromBoards)
    try {
      const acc = await repo.updateProfile(patch)
      useGame.setState({ account: acc })
      setHide(!!acc.hideFromBoards)
      toast(okText)
    } catch (e) {
      setHide(!!useGame.getState().account?.hideFromBoards)
      toast(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const changed = name.trim().replace(/\s+/g, ' ') !== (account.displayName ?? '')
  return (
    <section className="stack" data-testid="board-profile">
      <h3>{t('acc.boardName')}</h3>
      <p className="muted small">{t('acc.boardNote')}</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (changed) void save({ displayName: name }, t('acc.renamed'))
        }}
      >
        <input aria-label={t('acc.boardName')} data-testid="display-name" value={name} maxLength={24} minLength={3} required onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="primary" data-testid="save-name" disabled={busy || !changed}>
          {t('acc.saveName')}
        </button>
      </form>
      <label className="check">
        <input
          type="checkbox"
          data-testid="hide-from-boards"
          checked={hide}
          disabled={busy}
          onChange={(e) => void save({ hideFromBoards: e.target.checked }, e.target.checked ? t('acc.hidden') : t('acc.shown'))}
        />
        <span>{t('acc.hide')}</span>
      </label>
      <button type="button" className="ghost ghost--small" onClick={() => useGame.getState().openPanel('leaderboard')}>
        {t('acc.seeBoard')}
      </button>
    </section>
  )
}

/** Server có bật đăng nhập Google không (bảng Tài khoản, lối đăng nhập ở màn chọn vé). Chưa biết, lỗi: coi như tắt. */
export function useGoogleEnabled(repo: GameRepository): boolean {
  const [google, setGoogle] = useState(false)
  useEffect(() => {
    let live = true
    repo
      .authConfig()
      .then((c) => live && setGoogle(c.google))
      .catch(() => live && setGoogle(false))
    return () => {
      live = false
    }
  }, [repo])
  return google
}

export function AccountPanel() {
  const account = useGame((s) => s.account)
  const repo = useGame((s) => s.repo)
  const player = useGame((s) => s.player)
  const toast = useGame((s) => s.toast)
  const google = useGoogleEnabled(repo)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const t = useT()
  const level = levelOf(player.xp)
  const run = async (f: () => Promise<void>, okText: string, refresh = true) => {
    try {
      await f()
      toast(okText)
      if (refresh) await useGame.getState().refreshAccount()
    } catch (e) {
      toast(errorText(e), 'error')
    }
  }
  return (
    <Sheet title={t('app.account')}>
      <div className="stack">
        <section className="card-row">
          <div>
            <div className="muted small">{t('acc.level')}</div>
            <strong>{level}</strong> <span className="muted small">{t('acc.xp', { xp: num(player.xp), next: num(xpForLevel(level + 1)) })}</span>
          </div>
          <div>
            <div className="muted small">{t('acc.coins')}</div>
            <strong>{xu(player.coins)}</strong>
          </div>
          <div>
            <div className="muted small">{t('ach.titles')}</div>
            <strong data-testid="account-title">{activeTitle(player) ?? t('acc.noTitle')}</strong>{' '}
            <button type="button" className="ghost ghost--small" onClick={() => useGame.getState().openPanel('achievements')}>
              {t('acc.change')}
            </button>
          </div>
        </section>
        {account?.mode === 'local' && (
          <p>{t('acc.local')}</p>
        )}
        {account && account.mode !== 'local' && <BoardProfile key={account.displayName ?? ''} />}
        {account?.mode === 'guest' && (
          <>
            <p>{t('acc.guest')}</p>
            {google ? (
              <>
                <button type="button" className="primary" data-testid="link-google" onClick={() => void run(() => repo.linkGoogle(), t('acc.toGoogle'), false)}>
                  {t('acc.linkGoogle')}
                </button>
                <p className="muted small">{t('acc.loginWarn')}</p>
              </>
            ) : (
              <p className="muted small" data-testid="google-off">
                {t('apierr.google_off')}
              </p>
            )}
          </>
        )}
        {account?.mode === 'linked' && (
          <>
            <p data-testid="linked">
              {account.email ? t('acc.linkedWith', { email: account.email }) : t('acc.linked')}
            </p>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                void run(async () => {
                  await repo.logout()
                  location.reload()
                }, t('acc.signedOut'))
              }
            >
              {t('acc.logout')}
            </button>
          </>
        )}
        <h3>{t('acc.delete')}</h3>
        {!confirmDelete ? (
          <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
            {account?.mode === 'local' ? t('acc.deleteLocal') : t('acc.deleteAccount')}
          </button>
        ) : (
          <div className="stack">
            <p className="warn">{t('acc.deleteWarn')}</p>
            <div className="row">
              <button
                type="button"
                className="danger"
                onClick={() =>
                  void run(async () => {
                    await repo.deleteAccount()
                    location.reload()
                  }, t('acc.deleted'))
                }
              >
                {t('acc.deleteForever')}
              </button>
              <button type="button" className="ghost" onClick={() => setConfirmDelete(false)}>
                {t('acc.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
