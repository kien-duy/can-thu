import { useEffect, useState } from 'react'
import { useT } from '../i18n'

/** Quá lâu vẫn chưa thấy khung hình nào (máy rất chậm, lỗi lạ): thôi che, để khỏi treo màn chờ mãi. */
const GIVE_UP_MS = 30_000

/**
 * Màn chờ lúc tải cảnh 3D: phủ chỗ cảnh (dưới thanh trên và thanh hành động, không chặn chuột) tới khi canvas
 * của Scene3D vẽ xong khung đầu tiên. Không đụng vào Scene3D: canvas xuất hiện trong `.scene` rồi qua thêm hai
 * khung requestAnimationFrame (khung đầu của react-three-fiber vẽ trong rAF kế tiếp lúc gắn canvas; dựng shader
 * chặn luồng chính nên rAF sau đó chỉ chạy khi khung đã vẽ). Cảnh lỗi (`.scene-fallback`) cũng là xong.
 */
export function SceneLoader() {
  const t = useT()
  const [done, setDone] = useState(false)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    let raf = 0
    let after = -1
    const started = performance.now()
    const look = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('.scene canvas')
      if (after < 0 && ((canvas && canvas.width > 0) || document.querySelector('.scene-fallback'))) after = 2
      if (after === 0 || performance.now() - started > GIVE_UP_MS) return setDone(true)
      if (after > 0) after--
      raf = requestAnimationFrame(look)
    }
    raf = requestAnimationFrame(look)
    return () => cancelAnimationFrame(raf)
  }, [])
  if (gone) return null
  return (
    <div className={`scene-loader${done ? ' is-done' : ''}`} data-testid="scene-loader" data-state={done ? 'done' : 'loading'} role="status" aria-hidden={done || undefined} onTransitionEnd={() => done && setGone(true)}>
      <div className="scene-loader__box">
        <svg className="scene-loader__logo" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true">
          <path d="M8 40L36 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 6c3 10 3 20 0 28" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <rect x="34" y="30" width="4" height="10" rx="2" fill="var(--primary)" />
          <path d="M22 41c4-2 8-2 12 0s8 2 12 0" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
        </svg>
        <strong className="scene-loader__brand">{t('brand')}</strong>
        <span className="scene-loader__spin" aria-hidden="true" />
        <span className="small">{t('app.loading')}</span>
      </div>
    </div>
  )
}
