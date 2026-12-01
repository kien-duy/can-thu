import { AXES, GEAR, type Axes, type FloatGear, type Hook, type Line, type Rig, type Rod, rodOf } from '../content'
import { isFreeRod, type PlayerState, rodCondition, repairCost } from '../game/player'
import { nm, num, t, useT, xu } from '../i18n'
import { LOW_DURABILITY } from '../sim/wear'
import { FloatArt, HookArt, LineArt, RigArt, RodArt } from './icons'
import { Chip, Stat } from './ItemRow'

/** Hình và chỉ số ngắn của đồ nghề, dùng chung cho Cửa hàng và khay Chuẩn bị. */
export type GearKind = 'rods' | 'lines' | 'floats' | 'hooks'
type Item = Rod | Line | FloatGear | Hook

const maxOf = (xs: readonly number[]) => Math.max(...xs)
const MAX = {
  strength: maxOf([...GEAR.rods, ...GEAR.lines].map((i) => i.strength)),
  floatSens: maxOf(GEAR.floats.map((i) => i.sensitivity)),
  rigSens: maxOf(GEAR.rigs.map((i) => i.sensitivity)),
  rigFalse: maxOf(GEAR.rigs.map((i) => i.falseBites)),
}

const pct = (v: number) => `${num(Math.round(v * 100))}%`
const grams = (g: number) => (g < 1000 ? `${num(g)} g` : `${num(g / 1000, { max: 1 })} kg`)

export function GearArt({ kind, item, checked }: { kind: GearKind; item: Item; checked?: boolean }) {
  if (kind === 'rods') return <RodArt rod={item as Rod} checked={checked} />
  if (kind === 'lines') return <LineArt line={item as Line} checked={checked} />
  if (kind === 'floats') return <FloatArt float={item as FloatGear} checked={checked} />
  return <HookArt hook={item as Hook} checked={checked} />
}

export function GearStats({ kind, item }: { kind: GearKind; item: Item }) {
  useT()
  if (kind === 'rods') {
    const r = item as Rod
    return (
      <>
        <Stat label={t('item.strength')} value={r.strength} max={MAX.strength} text={pct(r.strength)} />
        {r.castBonusM > 0 && <Chip>{t('item.cast', { m: num(r.castBonusM, { max: 1 }) })}</Chip>}
      </>
    )
  }
  if (kind === 'lines') {
    const l = item as Line
    return (
      <>
        <Stat label={t('item.strength')} value={l.strength} max={MAX.strength} text={pct(l.strength)} />
        <Stat label={t('item.shy')} value={l.shyFactor} max={1} text={pct(l.shyFactor)} />
      </>
    )
  }
  if (kind === 'floats') {
    const f = item as FloatGear
    return <Stat label={t('item.sensitivity')} value={f.sensitivity} max={MAX.floatSens} text={pct(f.sensitivity)} />
  }
  const h = item as Hook
  return <Chip>{t('item.fishRange', { range: `${grams(h.bestForG[0])}–${grams(h.bestForG[1])}` })}</Chip>
}

export function RigStats({ rig }: { rig: Rig }) {
  useT()
  return (
    <>
      <Stat label={t('item.signal')} value={rig.sensitivity} max={MAX.rigSens} text={pct(rig.sensitivity)} />
      <Stat label={t('item.falseBites')} value={rig.falseBites} max={MAX.rigFalse} text={pct(rig.falseBites)} />
    </>
  )
}

export { RigArt }

/** Mùi vị của nguyên liệu mồi: chỉ các trục khác 0, mỗi trục một thanh nhỏ. */
export function AxisStats({ axes }: { axes: Axes }) {
  useT()
  return (
    <>
      {AXES.filter((a) => axes[a] > 0).map((a) => (
        <Stat key={a} label={t(`axis.${a}`)} value={axes[a]} max={1} text={pct(axes[a])} />
      ))}
    </>
  )
}

/**
 * Độ bền còn lại của một cần trong túi: thanh ngắn kèm phần trăm (còn ít thì tô màu cảnh báo).
 * Cành tre vốn chỉ bền vài con cá nên không tô cảnh báo.
 */
export function RodDurability({ player, rodId }: { player: PlayerState; rodId: string }) {
  useT()
  const c = rodCondition(player, rodId)
  const p = Math.round(c * 100)
  const low = c < LOW_DURABILITY && !isFreeRod(rodId)
  return (
    <span className={`ico-dur${low ? ' ico-dur--low' : ''}`} data-testid={`dur-${rodId}`} data-pct={p}>
      <Stat label={t('item.durability')} value={Math.max(c, 0.001)} max={1} text={`${num(p)}%`} />
      <span className="ico-dur__pct small" aria-hidden="true">
        {num(p)}%
      </span>
    </span>
  )
}

/** Nút sửa cần (giá theo phần đã mòn). Không cần sửa hoặc là cành tre thì không hiện gì. */
export function RepairButton({ player, rodId, onRepair }: { player: PlayerState; rodId: string; onRepair: () => void }) {
  useT()
  const cost = repairCost(player, rodId)
  if (cost <= 0) return null
  return (
    <button type="button" className="ghost" data-testid={`repair-${rodId}`} disabled={player.coins < cost} aria-label={t('shop.repairLabel', { rod: nm(rodOf(rodId)), price: xu(cost) })} onClick={onRepair}>
      {t('shop.repair', { price: xu(cost) })}
    </button>
  )
}
