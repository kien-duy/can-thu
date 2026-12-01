import { useEffect, useMemo, useState } from 'react'
import { type Location, SPECIES, speciesOf } from '../content'
import { floatOffset, judgeStrike, onBeatAt, planSpeciesBite, roundAt, type SpeciesBitePlan, type StrikeResult } from '../sim/bite'
import { createRng } from '../sim/rng'
import { nm, tc, useT } from '../i18n'
import { FloatSvg } from './FloatView'

/**
 * Kho nhịp phao (S12): xem thử cách ăn phao của từng loài, bấm "Giật" để tập tay.
 * Mỗi lần xem là một mô phỏng riêng, chạy nhanh hơn thật, không ảnh hưởng ca đang câu.
 */
const DEMO_SCALE = 0.3

function demoPlan(speciesId: string, seed: number, t0: number): SpeciesBitePlan {
  const loc: Location = {
    id: 'demo',
    nameVi: 'demo',
    kind: 'fee_pond',
    summary: '-',
    bottomDepthCm: 150,
    castDistanceM: [5, 6],
    waitSec: [8, 12],
    tickets: [],
    minLevel: 1,
    saleFactor: 1,
    theme: 'fee_pond',
    species: [{ id: speciesId, weight: 1 }],
    en: { name: 'demo', summary: '-' },
  }
  return planSpeciesBite(createRng(seed), loc, SPECIES, { castAt: t0, settledAt: t0, hour: 12, timeScale: DEMO_SCALE })
}

const VERDICT = { hooked: 'lab.hooked', too_early: 'lab.early', too_late: 'lab.late', nothing: 'lab.nothing' } as const satisfies Record<StrikeResult, string>

export function RhythmLab({ unlocked }: { unlocked: Set<string> }) {
  const list = SPECIES.filter((s) => unlocked.has(s.id))
  const [speciesId, setSpecies] = useState(list[0]?.id ?? 'ro_phi_den')
  const [run, setRun] = useState(() => ({ seed: 1, t0: Date.now() }))
  const [now, setNow] = useState(() => Date.now())
  const [verdict, setVerdict] = useState<StrikeResult>()
  const t = useT()
  const plan = useMemo(() => demoPlan(speciesId, run.seed, run.t0), [speciesId, run])
  useEffect(() => {
    let raf = 0
    const f = () => {
      setNow(Date.now())
      raf = requestAnimationFrame(f)
    }
    raf = requestAnimationFrame(f)
    return () => cancelAnimationFrame(raf)
  }, [])
  if (list.length === 0) return <p className="muted">{t('lab.locked')}</p>
  const sp = speciesOf(speciesId)
  const round = roundAt(plan, now)
  // cá ăn theo nhịp (diếc): trong cửa sổ, lúc phao đang nhún vẫn là "đang rỉa"
  const inWindow = now >= round.strikeOpen && now <= round.strikeClose && onBeatAt(plan, round, now)
  const phase = now < plan.nibbleStart ? t('lab.waiting') : inWindow ? t('lab.window') : now <= round.strikeClose ? t('lab.nibbling') : t('lab.gone')
  const restart = (sid = speciesId) => {
    setSpecies(sid)
    setRun((r) => ({ seed: r.seed + 1, t0: Date.now() }))
    setVerdict(undefined)
  }
  return (
    <div className="lab">
      <div className="row">
        {list.map((s) => (
          <button key={s.id} type="button" className={`choice choice--inline${s.id === speciesId ? ' is-active' : ''}`} aria-pressed={s.id === speciesId} onClick={() => restart(s.id)}>
            {nm(s)}
          </button>
        ))}
      </div>
      <div className="lab__body">
        <div className="lab__float">
          <FloatSvg pose={{ visible: true, sink: floatOffset(plan, now), tilt: 0 }} alert={inWindow} />
        </div>
        <div className="stack">
          <p>
            <strong>{nm(sp)}:</strong> {tc(sp, 'floatTell')}
          </p>
          <p className="muted" aria-live="polite">
            {phase}
          </p>
          <div className="row">
            <button type="button" className="primary" data-testid="lab-strike" onClick={() => setVerdict(judgeStrike(plan, Date.now()))}>
              {t('lab.strike')}
            </button>
            <button type="button" className="ghost" onClick={() => restart()}>
              {t('lab.replay')}
            </button>
          </div>
          {verdict && <p data-testid="lab-verdict">{t(VERDICT[verdict])}</p>}
          <p className="muted small">{t('lab.note')}</p>
        </div>
      </div>
    </div>
  )
}
