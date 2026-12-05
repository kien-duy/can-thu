import { useEffect, useRef, useState } from 'react'
import { activeTitle } from '../game/achievements'
import { cosmeticOf } from '../game/cosmetics'
import { levelOf, xpForLevel } from '../game/player'
import { routeOf, routePath } from '../game/route'
import { useGame } from '../game/store'
import { errorText, nm, num, useT } from '../i18n'
import type { GameRepository } from '../data/types'
import { Sheet } from './Sheet'
import { CoinBadge } from './CoinBadge'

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
      <button type="button" className="ghost ghost--small" onClick={() => useGame.getState().openPanel('leaderboard', 'push')}>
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
  // đồ đã mua bằng tiền thật (server cấp quyền): xoá tài khoản là mất, nói rõ từng món trong bước xác nhận
  const ents = useGame((s) => s.entitlements)
  const premium = ents.flatMap((id) => {
    const c = cosmeticOf(id)
    return c?.premium ? [nm(c)] : []
  })
  const google = useGoogleEnabled(repo)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // việc đang chờ server (liên kết Google, đăng xuất, xoá): các nút tài khoản tắt hết, nút đang chạy đổi chữ
  const [busy, setBusy] = useState<'link' | 'logout' | 'delete' | null>(null)
  const pending = useRef(false)
  const warn = useRef<HTMLParagraphElement>(null)
  const delBtn = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  // mở bước xác nhận thì nút "Xoá" biến mất: đưa focus vào lời cảnh báo (trình đọc màn hình đọc nó, Tab tiếp là
  // "Xoá vĩnh viễn", "Thôi"); thôi thì về lại nút "Xoá"
  useEffect(() => {
    if (confirmDelete) {
      asked.current = true
      warn.current?.focus({ preventScroll: true })
    } else if (asked.current) delBtn.current?.focus({ preventScroll: true })
  }, [confirmDelete])
  const t = useT()
  const level = levelOf(player.xp)
  const run = async (key: NonNullable<typeof busy>, f: () => Promise<void>, okText: string, refresh = true) => {
    // ref thay vì state: hai lần bấm sát nhau trước khi React vẽ lại vẫn chỉ gửi một yêu cầu. Nút đang chạy chỉ
    // aria-disabled (không `disabled`) để focus không rơi về <body>; các nút khác tắt hẳn
    if (pending.current) return
    pending.current = true
    setBusy(key)
    try {
      await f()
      toast(okText)
      if (refresh) await useGame.getState().refreshAccount()
    } catch (e) {
      toast(errorText(e), 'error')
    } finally {
      pending.current = false
      setBusy(null)
    }
  }
  const working = t('acc.working')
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
            <CoinBadge coins={player.coins} />
          </div>
          <div>
            <div className="muted small">{t('ach.titles')}</div>
            <strong data-testid="account-title">{activeTitle(player) ?? t('acc.noTitle')}</strong>{' '}
            <button type="button" className="ghost ghost--small" onClick={() => useGame.getState().openPanel('achievements', 'push')}>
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
                <button
                  type="button"
                  className="primary"
                  data-testid="link-google"
                  disabled={busy !== null && busy !== 'link'}
                  aria-disabled={busy === 'link' || undefined}
                  aria-busy={busy === 'link' || undefined}
                  onClick={() => void run('link', () => repo.linkGoogle(linkReturnTo()), t('acc.toGoogle'), false)}
                >
                  {busy === 'link' ? working : t('acc.linkGoogle')}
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
              data-testid="logout"
              disabled={busy !== null && busy !== 'logout'}
              aria-disabled={busy === 'logout' || undefined}
              aria-busy={busy === 'logout' || undefined}
              onClick={() =>
                void run('logout', async () => {
                  await repo.logout()
                  location.reload()
                }, t('acc.signedOut'))
              }
            >
              {busy === 'logout' ? working : t('acc.logout')}
            </button>
          </>
        )}
        <h3>{t('acc.delete')}</h3>
        {!confirmDelete ? (
          <button type="button" className="danger" data-testid="delete-account" ref={delBtn} disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
            {account?.mode === 'local' ? t('acc.deleteLocal') : t('acc.deleteAccount')}
          </button>
        ) : (
          <div className="stack">
            <p className="warn" ref={warn} tabIndex={-1} data-testid="delete-warn">
              {t('acc.deleteWarn')}
              {premium.length > 0 && (
                <>
                  {' '}
                  <strong data-testid="delete-premium">{t('acc.deletePremium', { names: premium.join(', ') })}</strong>
                </>
              )}
            </p>
            <div className="row">
              <button
                type="button"
                className="danger"
                data-testid="delete-forever"
                disabled={busy !== null && busy !== 'delete'}
                aria-disabled={busy === 'delete' || undefined}
                aria-busy={busy === 'delete' || undefined}
                onClick={() =>
                  void run('delete', async () => {
                    await repo.deleteAccount()
                    location.reload()
                  }, t('acc.deleted'))
                }
              >
                {busy === 'delete' ? working : t('acc.deleteForever')}
              </button>
              <button type="button" className="ghost" data-testid="delete-cancel" disabled={busy !== null} onClick={() => setConfirmDelete(false)}>
                {t('acc.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/**
 * Liên kết Google xong thì quay về đâu: bảng nằm ngay dưới Tài khoản nếu có (vd. đang ở Cửa hàng thì mở Tài khoản để
 * liên kết: về lại Cửa hàng, đúng thẻ), không thì về Tài khoản.
 */
function linkReturnTo(): string {
  const g = useGame.getState()
  return routePath(routeOf(g.panelStack.at(-1) ?? null, { shop: g.shopTab, tray: g.trayTab })) || 'account'
}
