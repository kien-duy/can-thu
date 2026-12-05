import type { Location, Species } from '../content'
import { between, createRng, type Rng, weighted } from './rng'
import { chumFit, chumLevelsOf, DROP_BITE_SEC, dropBiteChance, NO_CHUM } from './chum'
import { baitOffsetCm, dissolveMs, floodWeight, giantMul, giantWeight, lakeWeightMul, type Setup, signalScale, speciesWeight, waitFactor } from './setup'
import { planStrip, type Strip } from './piranha'
import { planBaitTake } from './caiman'
import { huntFactor, normalMaxG, rollTrophy } from './rarity'
import { rodFit } from './rodFit'

/**
 * Kế hoạch một lượt cá cắn câu, tính ngay lúc quăng.
 *
 *   cast ── mồi chìm ── chờ cá ──▶ nibbleStart ── rỉa ──▶ strikeOpen ─ cửa sổ giật ─▶ strikeClose ─▶ cá bỏ đi
 *
 * Cửa sổ rỉa dài (10–40 s) là chủ ý: người đang làm việc nhận báo động lúc cá bắt đầu rỉa,
 * quay lại kịp xem phao trước khi tới cửa sổ giật.
 *
 * Với loài cá thật (planSpeciesBite), cá không giật kịp thì chưa bỏ đi ngay: nhả mồi, lượn một lúc rồi
 * rỉa lại, thành nhiều "đợt" (rounds), mỗi đợt có pha rỉa và cửa sổ giật riêng. Mỗi lần quay lại cá có thể
 * hoảng mà bỏ đi; mồi rã hết thì không còn đợt nào nữa. Cửa sổ giật vẫn ngắn, giật sớm vẫn hỏng:
 * chỉ người vắng mặt lúc đợt đầu là có thêm cơ hội.
 */
export interface BiteParams {
  waitSec: readonly [number, number]
  nibbleSec: readonly [number, number]
  strikeWindowSec: number
}

export const DEFAULT_BITE: BiteParams = {
  waitSec: [20, 120],
  nibbleSec: [10, 40],
  strikeWindowSec: 1.0,
}

export interface Twitch {
  at: number
  durMs: number
  /** nấc, dương = phao chìm xuống */
  amp: number
}

/** Một đợt cá rỉa: pha rỉa thử rồi cửa sổ ăn thật. */
export interface BiteRound {
  nibbleStart: number
  strikeOpen: number
  strikeClose: number
}

/**
 * Cá ăn theo nhịp (diếc): trong cửa sổ giật phao nâng rồi khựng `count` lần, mỗi nhịp dài periodMs.
 * Chỉ lúc khựng, pauseMs đầu mỗi nhịp kể từ strikeOpen, cá mới ngậm chắc; giật lúc phao đang nhún là hụt.
 */
export interface Beat {
  periodMs: number
  pauseMs: number
  count: number
}

/** nibbleStart, strikeOpen, strikeClose là của đợt đầu tiên. */
export interface BitePlan extends BiteRound {
  castAt: number
  /** mọi đợt rỉa theo thứ tự thời gian, đợt đầu trùng các mốc ở trên; không có = chỉ một đợt */
  rounds?: readonly BiteRound[]
  /** có = cá ăn theo nhịp, cửa sổ giật chia thành các lần phao khựng */
  beat?: Beat
}

/**
 * Cá rỉa lại sau khi nhả mồi. Không giật kịp đợt trước thì cá lượn quanh pauseSec giây rồi rỉa đợt mới
 * (pha rỉa dài như đợt đầu, cùng cỡ cửa sổ giật). Mỗi lần quay lại có spookChance cá bỏ đi hẳn.
 * Tối đa maxRounds đợt, kể cả đợt đầu.
 */
export const REBITE = {
  maxRounds: 4,
  pauseSec: [6, 16] as const,
  spookChance: 0.25,
  /** khoảng lặng tối thiểu giữa hai đợt (ms, cả ở chế độ nhanh): đủ cho phao trả về nấc cũ */
  minPauseMs: 3_000,
}

export interface SpeciesBitePlan extends BitePlan {
  speciesId: string
  weightG: number
  signal: Species['bite']['signal']
  twitches: Twitch[]
  /** lúc mồi rã hết khỏi lưỡi; sau mốc này không còn cá nào ăn */
  dissolveAt: number
  /** true = mồi rã trước khi có cá tới (hoặc bị piranha rỉa sạch, xem `strip`): lượt này không có cá */
  empty: boolean
  rounds: readonly BiteRound[]
  /** đàn piranha rỉa mồi ở lần quăng này (sim/piranha.ts); không có = không có đàn */
  strip?: Strip
}

export function planBite(rng: Rng, castAt: number, p: BiteParams = DEFAULT_BITE): BitePlan {
  const nibbleStart = castAt + between(rng, p.waitSec[0], p.waitSec[1]) * 1000
  const strikeOpen = nibbleStart + between(rng, p.nibbleSec[0], p.nibbleSec[1]) * 1000
  return { castAt, nibbleStart, strikeOpen, strikeClose: strikeOpen + p.strikeWindowSec * 1000 }
}

/** Hệ số "giờ ăn": loài đang trong giờ ăn mạnh thì dễ tới hơn. */
export function hourFactor(s: Species, hour: number): number {
  return s.activeHours.includes(hour) ? 1.8 : 1
}

/** Loài này ở một hồ: trọng số và (tuỳ chọn) khoảng cân, cỡ thường riêng của hồ (content/locations.json). */
export type LakeSpecies = Location['species'][number]

/**
 * Khoảng cân và cỡ thường của loài ở một hồ: hồ ghi weightG thì dùng khoảng đó (nằm trong khoảng của loài), không thì
 * khoảng của loài. Cỡ thường: typicalG của hồ, hoặc cỡ thường của loài kẹp vào khoảng (loài nhỏ hơn cả sàn của hồ thì
 * lấy 1/4 khoảng). max là cân tối đa của cỡ thường (dưới hạng khủng, sim/rarity.ts).
 */
export function weightRange(s: Species, entry?: Pick<LakeSpecies, 'weightG' | 'typicalG'>): { min: number; typical: number; max: number } {
  const [lo, hi] = entry?.weightG ?? s.weightG
  const max = Math.min(hi, normalMaxG(s))
  const typical = entry?.typicalG ?? (s.typicalG < lo ? lo + 0.25 * (max - lo) : Math.min(s.typicalG, max))
  return { min: lo, typical, max }
}

/** Cân nặng lệch về phía cỡ thường gặp, thỉnh thoảng mới có con lớn. `entry` = loài ở hồ đang câu (có thể có khoảng cân riêng). */
export function sampleWeight(rng: Rng, s: Species, entry?: Pick<LakeSpecies, 'weightG' | 'typicalG'>): number {
  // loài có hạng cỡ khủng (trắm đen): cỡ thường chặn dưới mốc khủng, con khủng rút riêng (sim/rarity.ts rollTrophy)
  const { min, typical, max } = weightRange(s, entry)
  const u = rng()
  const skewed = u < 0.85 ? (u / 0.85) * (typical - min) * 1.4 + min : typical + ((u - 0.85) / 0.15) * (max - typical)
  return Math.round(Math.min(max, Math.max(min, skewed)))
}

export interface PlanOptions {
  /** Thời điểm mồi chạm đáy (sau khi chìm). */
  settledAt: number
  castAt: number
  hour: number
  /** Thu nhỏ thời gian chờ và rỉa: ms thật = ms giờ game × timeScale. Game chạy TIME_SCALE (sim/speed.ts), ?fast=1 nhỏ hơn nữa. 1 = giờ game. */
  timeScale?: number
  /** Đồ nghề, mồi, cân phao, nhiệt độ nước. Không có thì coi như mọi thứ trung tính. */
  setup?: Setup
}

/**
 * Trọng số từng loài của hồ ở lượt quăng này: `base` = trọng số hồ × giờ ăn (× điều kiện săn), `weight` = base sau khi
 * tính mồi, tầng, nhiệt độ, dây, lưỡi, ổ mồi. Xác suất loài cắn = weight / tổng weight.
 */
export function speciesWeights(loc: Location, speciesList: readonly Species[], hour: number, setup?: Setup): { item: Species; base: number; weight: number }[] {
  const byId = new Map(speciesList.map((s) => [s.id, s]))
  return loc.species.map((ls) => {
    const s = byId.get(ls.id)!
    // cá huyền thoại: đủ điều kiện săn thì nhân trọng số ở hồ (tính cả vào base, để không làm cá tới nhanh hơn);
    // hồ nhiều huyền thoại (legendaryMul) và ngày lũ cũng vậy
    // mồi cá sống: cá khủng (rất hiếm, huyền thoại) nhân thêm (sim/setup.ts giantMul)
    const lakeW = ls.weight * huntFactor(s, hour, loc, setup) * lakeWeightMul(s, loc, setup?.flood) * giantMul(s, setup)
    const base = lakeW * hourFactor(s, hour)
    return { item: s, base, weight: setup ? speciesWeight(s, lakeW, hourFactor(s, hour), loc, setup) : base }
  })
}

/** Xác suất từng loài cắn ở lượt quăng này (tổng = 1). */
export function biteOdds(loc: Location, speciesList: readonly Species[], hour: number, setup?: Setup): Map<string, number> {
  const ws = speciesWeights(loc, speciesList, hour, setup)
  const total = ws.reduce((a, w) => a + w.weight, 0)
  return new Map(ws.map((w) => [w.item.id, w.weight / total]))
}

export function planSpeciesBite(
  rng: Rng,
  loc: Location,
  speciesList: readonly Species[],
  o: PlanOptions,
): SpeciesBitePlan {
  const scale = o.timeScale ?? 1
  const weights = speciesWeights(loc, speciesList, o.hour, o.setup)
  const species = weighted(rng, weights)
  const attract = weights.reduce((a, w) => a + w.weight, 0) / weights.reduce((a, w) => a + w.base, 0)
  const offsetCm = o.setup ? baitOffsetCm(loc, o.setup) : 0
  const chum = o.setup ? chumLevelsOf(o.setup) : NO_CHUM
  const waitMul = o.setup ? waitFactor(attract, o.setup.bait !== null, chumFit(chum, offsetCm)) : 1
  const amp = o.setup ? signalScale(loc, o.setup) : 1
  const falseBites = o.setup?.rig.falseBites ?? 1
  // hồ cá ăn mạnh (biteRateMul): cá tới nhanh hơn
  let nibbleStart = o.settledAt + (between(rng, loc.waitSec[0], loc.waitSec[1]) * 1000 * scale * waitMul) / (loc.biteRateMul ?? 1)
  // cột sương: cá tầng giữa đứng sẵn trong cột đớp mồi lúc mồi vừa rơi tới, không phải chờ (chỉ rút thêm số khi có cột)
  const drop = o.setup?.bait ? dropBiteChance(species, chum, offsetCm) : 0
  if (drop > 0 && rng() < drop) nibbleStart = o.settledAt + between(rng, DROP_BITE_SEC[0], DROP_BITE_SEC[1]) * 1000 * scale
  const rawOpen = nibbleStart + between(rng, species.bite.nibbleSec[0], species.bite.nibbleSec[1]) * 1000 * scale
  // nhịp phao rỉa rút từ một dòng số ngẫu nhiên riêng: chỉnh tập tính rỉa của loài nào không xáo cân nặng, số đợt của cả ván
  const decoyRng = createRng(Math.floor(rng() * 0x1_0000_0000))
  const style = species.bite.decoy.style ?? 'twitch'
  const [eMin, eMax] = species.bite.decoy.everySec
  // dung dinh: một nhịp cố định cho cả lượt (không thu theo chế độ nhanh, như cửa sổ giật), để người câu bắt được nhịp
  const periodMs = style === 'sway' ? between(decoyRng, eMin, eMax) * 1000 : 0
  const beats = species.bite.signal.beats
  const beat: Beat | undefined = beats ? { periodMs, pauseMs: species.bite.windowSec * 1000 * Math.max(scale, 1), count: beats } : undefined
  const liftMs = beat ? beat.periodMs - beat.pauseMs : 0
  /** ăn theo nhịp: dời mốc ăn thật cho khớp nhịp dung dinh của đợt (đủ số nhịp tròn rồi một lần nâng) */
  const onBeat = (start: number, open: number) =>
    beat ? start + liftMs + Math.max(0, Math.ceil((open - start - liftMs) / beat.periodMs)) * beat.periodMs : open
  const strikeOpen = onBeat(nibbleStart, rawOpen)
  const windowMs = beat ? (beat.count - 1) * beat.periodMs + beat.pauseMs : species.bite.windowSec * 1000 * Math.max(scale, 1)
  const twitches: Twitch[] = []
  const every = (x: number) => (x * 1000 * Math.max(scale, 0.25)) / Math.max(0.3, falseBites)
  const addTwitches = (from: number, open: number) => {
    if (style === 'sway') {
      // dung dinh: phao nhô lên rồi nhún xuống đều đặn, nửa nhịp mỗi chiều, tới lúc cá ngậm mồi
      const half = periodMs / 2
      const end = open - liftMs
      for (let t = from, up = true; t + half <= end + 1; t += half, up = !up) {
        twitches.push({ at: t, durMs: half, amp: (up ? -1 : 1) * species.bite.decoy.amp * amp })
      }
      return
    }
    let t = from
    while (true) {
      t += between(decoyRng, every(eMin), every(eMax))
      if (t > open - 700) break
      const durMs = between(decoyRng, 250, 500)
      const a = species.bite.decoy.amp * amp * between(decoyRng, 0.6, 1.2)
      // nhấp nhô: cá rỉa kéo mồi xuống rồi đẩy lên, phao lúc chìm lúc nhô
      const sign = style === 'bob' && decoyRng() < 0.45 ? -1 : 1
      twitches.push({ at: t, durMs, amp: sign * a })
    }
    if (species.bite.signal.kind === 'slow_sink') {
      // chép, trắm: "chớp đầu" ngay trước khi ăn thật. Phao tụt rồi bật về, cá mới ngậm hờ.
      twitches.push({ at: open - 650, durMs: 380, amp: 0.55 * amp })
    }
  }
  addTwitches(nibbleStart, strikeOpen)
  // chế độ nhanh không thu mồi rã nhỏ bằng thời gian chờ, kẻo lượt nào cũng rã trước khi cá tới
  const dissolveAt = o.settledAt + (o.setup ? dissolveMs(o.setup.bait) : 600_000) * Math.max(scale, 0.25)
  const empty = nibbleStart >= dissolveAt
  // cân nặng rút trước các đợt rỉa lại, để cùng seed vẫn ra đúng con cá như trước khi có nhiều đợt
  const entry = loc.species.find((x) => x.id === species.id)
  const normalG = sampleWeight(rng, species, entry)
  // chỉ loài có hạng cỡ khủng mới rút thêm một số: cùng seed, các loài khác ra y như trước
  // ngày lũ: cá to vào bờ, cân lệch lên (chỉ đổi số đã rút, không rút thêm)
  // mồi cá sống: cân lệch lên nữa (chỉ đổi số đã rút)
  const maxG = weightRange(species, entry).max
  const weightG = rollTrophy(rng, species, o.hour, loc, o.setup, entry?.weightG?.[1]) ?? giantWeight(floodWeight(normalG, maxG, loc, o.setup?.flood), maxG, o.setup)
  // cần quá cứng so với con cá: phao báo nhỏ đi (sim/rodFit.ts). Áp sau khi rút số, nên cùng seed vẫn ra đúng con cá
  const stiff = o.setup?.ratingH ? rodFit(o.setup.ratingH, weightG).signalMul : 1
  if (stiff !== 1) for (const w of twitches) w.amp *= stiff
  const rounds: BiteRound[] = [{ nibbleStart, strikeOpen, strikeClose: strikeOpen + windowMs }]
  while (!empty && rounds.length < REBITE.maxRounds) {
    if (rng() < REBITE.spookChance) break
    const prev = rounds[rounds.length - 1]!
    const start = prev.strikeClose + Math.max(REBITE.minPauseMs, between(rng, REBITE.pauseSec[0], REBITE.pauseSec[1]) * 1000 * scale)
    const open = onBeat(start, start + between(rng, species.bite.nibbleSec[0], species.bite.nibbleSec[1]) * 1000 * scale)
    // cá chỉ ăn được khi trên lưỡi còn mồi
    if (open + windowMs > dissolveAt) break
    addTwitches(start, open)
    rounds.push({ nibbleStart: start, strikeOpen: open, strikeClose: open + windowMs })
  }
  // đàn piranha (chỉ hồ có `piranha`): rút số sau cùng, từ một dòng số riêng, nên hồ khác ra y như trước
  const pir = loc.piranha ? speciesList.find((x) => x.id === loc.piranha!.speciesId) : undefined
  const sw = pir
    ? planStrip(createRng(Math.floor(rng() * 0x1_0000_0000)), loc, pir, {
        settledAt: o.settledAt,
        scale,
        live: !!o.setup?.live,
        hasBait: !!o.setup?.bait,
        fishAt: empty ? Infinity : nibbleStart,
        dissolveAt,
        amp: amp * stiff,
      })
    : undefined
  // cá sấu đớp mồi cá sống (chỉ khi móc cá mồi ở hồ có caiman.baitTake): dòng số riêng, rút sau cùng, nên mồi khác,
  // hồ khác ra y như trước. Cá sấu tới trước cá thật và trước đàn piranha thì nó lấy mồi, đàn piranha không còn gì rỉa
  const take = o.setup?.live?.fish && loc.caiman?.baitTake
    ? planBaitTake(createRng(Math.floor(rng() * 0x1_0000_0000)), loc, { settledAt: o.settledAt, scale, fishAt: empty ? Infinity : nibbleStart, dissolveAt, amp: amp * stiff })
    : undefined
  const theft = take && (!sw || take.strip.start < sw.strip.start) ? take : sw
  if (theft) {
    twitches.push(...theft.twitches)
    twitches.sort((a, b) => a.at - b.at)
  }
  const stripped = !!theft?.strip.cleaned
  return {
    // rỉa sạch: lượt thành lưỡi trống lúc đàn rỉa xong (như mồi rã sớm)
    dissolveAt: stripped ? theft!.strip.end : dissolveAt,
    empty: empty || stripped,
    ...(theft ? { strip: theft.strip } : {}),
    castAt: o.castAt,
    nibbleStart,
    strikeOpen,
    strikeClose: strikeOpen + windowMs,
    rounds,
    speciesId: species.id,
    weightG,
    signal: { kind: species.bite.signal.kind, amp: species.bite.signal.amp * amp * stiff },
    twitches,
    ...(beat ? { beat } : {}),
  }
}

/** Các đợt rỉa của kế hoạch (kế hoạch cũ không có rounds thì coi như một đợt). */
export function roundsOf(plan: BitePlan): readonly BiteRound[] {
  return plan.rounds && plan.rounds.length > 0 ? plan.rounds : [plan]
}

/** Đợt rỉa đã bắt đầu gần nhất tại t (đang rỉa, đang mở cửa sổ, hoặc vừa nhả mồi); trước đợt đầu thì là đợt đầu. */
export function roundAt(plan: BitePlan, t: number): BiteRound {
  const rs = roundsOf(plan)
  let r = rs[0]!
  for (const x of rs) if (x.nibbleStart <= t) r = x
  return r
}

/** Đợt cuối: qua cửa sổ này là cá bỏ đi hẳn. */
export function lastRound(plan: BitePlan): BiteRound {
  const rs = roundsOf(plan)
  return rs[rs.length - 1]!
}

export type StrikeResult = 'hooked' | 'too_early' | 'too_late' | 'nothing'

/** Cá ăn theo nhịp: t (đã trong cửa sổ giật của đợt r) có rơi vào lúc phao khựng không. Không có nhịp thì luôn đúng. */
export function onBeatAt(plan: BitePlan, r: BiteRound, t: number): boolean {
  if (!plan.beat) return true
  return (t - r.strikeOpen) % plan.beat.periodMs <= plan.beat.pauseMs
}

/**
 * Chấm cú giật tại thời điểm t. Giật lúc cá vừa nhả mồi, giữa hai đợt, cũng là muộn: cá hoảng bỏ đi.
 * Cá ăn theo nhịp: giật trong cửa sổ nhưng lúc phao đang nhún (cá chưa ngậm chắc) cũng là sớm.
 */
export function judgeStrike(plan: BitePlan & { empty?: boolean }, t: number): StrikeResult {
  if (plan.empty || t < plan.nibbleStart) return 'nothing'
  const r = roundAt(plan, t)
  if (t < r.strikeOpen) return 'too_early'
  if (t <= r.strikeClose) return onBeatAt(plan, r, t) ? 'hooked' : 'too_early'
  return 'too_late'
}

export type BiteEventKind = 'nibble_start' | 'strike_open' | 'strike_close'

/** Mốc của mọi đợt rỉa, theo thứ tự thời gian: mỗi đợt một bộ rỉa / mở cửa sổ / đóng cửa sổ. */
export function biteEvents(plan: BitePlan): { at: number; kind: BiteEventKind }[] {
  return roundsOf(plan).flatMap((r) => [
    { at: r.nibbleStart, kind: 'nibble_start' as const },
    { at: r.strikeOpen, kind: 'strike_open' as const },
    { at: r.strikeClose, kind: 'strike_close' as const },
  ])
}

/** Chiều phao báo ăn thật: 1 = chìm xuống, -1 = nâng lên. */
export function signalDir(kind: Species['bite']['signal']['kind']): 1 | -1 {
  return kind === 'rise' || kind === 'slow_rise' ? -1 : 1
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/**
 * Phao lệch bao nhiêu nấc so với nấc câu ở thời điểm t (dương = chìm, âm = nổi).
 * Hàm thuần theo thời gian: cảnh 3D, khung phao và test đều gọi chung.
 */
export function floatOffset(plan: SpeciesBitePlan, t: number): number {
  if (plan.empty && plan.strip?.cleaned) {
    // đàn piranha giật phao lắt nhắt, rỉa sạch rồi thì lưỡi nhẹ hẳn: phao nổi vọt về nấc cân
    let off = 0
    for (const w of plan.twitches) {
      const x = (t - w.at) / w.durMs
      if (x > 0 && x < 1 && w.at < plan.strip.end) off += w.amp * Math.sin(Math.PI * x)
    }
    return off - 1.5 * ease((t - plan.strip.end) / 1200)
  }
  if (plan.empty) {
    // mồi rã dần, lưỡi nhẹ đi: phao nổi lên từng chút về nấc cân
    const x = (t - (plan.dissolveAt - 20_000)) / 20_000
    return x <= 0 ? 0 : -1.5 * Math.min(1, x)
  }
  let off = 0
  for (const w of plan.twitches) {
    const x = (t - w.at) / w.durMs
    if (x > 0 && x < 1) off += w.amp * Math.sin(Math.PI * x)
  }
  const r = roundAt(plan, t)
  const { kind, amp } = plan.signal
  const dir = signalDir(kind)
  if (plan.beat) return off + dir * beatLift(plan.beat, amp, r, t)
  if (t >= r.strikeOpen) {
    const sinceOpen = t - r.strikeOpen
    const windowMs = r.strikeClose - r.strikeOpen
    // chìm vụt rồi trả ngay lúc cá nhả; các kiểu khác giữ thêm một lúc rồi mới trả về nấc cũ
    const fade = kind === 'dart' ? 1 - ease((t - r.strikeClose) / 300) : 1 - ease((t - (r.strikeClose + 1200)) / 1500)
    const shape = kind === 'slow_sink' || kind === 'slow_rise' ? ease(sinceOpen / windowMs) : ease(sinceOpen / (kind === 'dart' ? 120 : 180))
    off += dir * amp * shape * fade
  }
  return off
}

/** phao nhún xuống bao nhiêu (phần của amp) giữa hai lần khựng */
const BEAT_DIP = 0.35

/**
 * Cá ăn theo nhịp: ngay trước strikeOpen phao nâng lên (một nhịp trừ lần khựng), khựng pauseMs, nhún xuống rồi
 * nâng cao hơn chút, khựng tiếp... đủ count lần. Trả về độ lệch theo chiều báo (dương = theo hướng signal).
 */
function beatLift(b: Beat, amp: number, r: BiteRound, t: number): number {
  const liftMs = b.periodMs - b.pauseMs
  const level = (k: number) => amp * (0.7 + (0.3 * Math.min(k, b.count - 1)) / (b.count - 1))
  if (t < r.strikeOpen - liftMs) return 0
  if (t < r.strikeOpen) return level(0) * ease((t - (r.strikeOpen - liftMs)) / liftMs)
  if (t > r.strikeClose) return level(b.count - 1) * (1 - ease((t - (r.strikeClose + 1200)) / 1500))
  const since = t - r.strikeOpen
  const k = Math.floor(since / b.periodMs)
  const ph = since - k * b.periodMs
  if (ph <= b.pauseMs) return level(k)
  const u = (ph - b.pauseMs) / liftMs
  return level(k) + (level(k + 1) - level(k)) * ease(u) - BEAT_DIP * amp * Math.sin(Math.PI * u)
}
