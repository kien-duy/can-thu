// Nội dung game: đọc JSON trong /content và kiểm tra bằng zod ngay khi nạp module.
// Thêm loài, địa điểm, nguyên liệu, đồ nghề = thêm dữ liệu, không phải sửa code.
import { z } from 'zod'
import achievementsJson from '../../content/achievements.json'
import baitJson from '../../content/bait.json'
import cosmeticsJson from '../../content/cosmetics.json'
import creaturesJson from '../../content/creatures.json'
import gearJson from '../../content/gear.json'
import locationsJson from '../../content/locations.json'
import newsJson from '../../content/news.json'
import questsJson from '../../content/quests.json'
import speciesJson from '../../content/species.json'
import stallJson from '../../content/stall.json'
import thievesJson from '../../content/thieves.json'

const range = z.tuple([z.number(), z.number()]).refine(([a, b]) => b > a, 'range: max phải > min')
const id = z.string().regex(/^[a-z0-9_]{2,40}$/)
const unit = z.number().min(0).max(1)
const text = z.string().min(1)
/**
 * Bản tiếng Anh của một mục: khối `en` cạnh các trường tiếng Việt, cùng tên trường bỏ hậu tố Vi
 * (`nameVi` → `en.name`, `textVi` → `en.text`, `moodVi` → `en.mood`). Bắt buộc: thiếu là lỗi lúc nạp nội dung.
 * Đọc bằng `tc()` / `nm()` trong src/i18n/content.ts.
 */
const en = <S extends z.ZodRawShape>(shape: S) => z.object(shape)
const enName = en({ name: text })
const enNameNote = en({ name: text, note: text })

export const AxesSchema = z.object({ fishy: unit, sweet: unit, sour: unit, loose: unit })
export type Axes = z.infer<typeof AxesSchema>
export const AXES = ['fishy', 'sweet', 'sour', 'loose'] as const

/** Độ hiếm của loài (src/sim/rarity.ts). Thường gặp không ghi; hiếm ~1 %, rất hiếm ~0,1 %, huyền thoại ≤ 0,01 % số lượt cá cắn ở hồ. */
export const RARITIES = ['common', 'rare', 'very_rare', 'legendary'] as const
export type Rarity = (typeof RARITIES)[number]
const weatherKind = z.enum(['sunny', 'cloudy', 'rain', 'storm', 'fog'])
/** Cách ăn của loài (SpeciesSchema.diet). */
export const DIETS = ['omnivore', 'predator', 'grazer'] as const
export type Diet = (typeof DIETS)[number]

/**
 * Điều kiện "săn" một con huyền thoại (src/sim/rarity.ts huntMet): phải đủ mọi điều kiện có ghi. Thiếu trường nào
 * thì trường đó không đòi. hours: giờ trong ngày; seats: id chỗ ngồi; layer: mồi nằm đáy ('bottom') hay treo lửng
 * ('mid'); minBaitMatch: mồi hợp khẩu vị loài ít nhất ngần này (baitMatch, 0..1); weather: thời tiết của ngày.
 * hint: gợi ý hiện trong Sổ tay khi chưa câu được.
 */
export const HuntSchema = z.object({
  hours: z.array(z.number().int().min(0).max(23)).min(1).optional(),
  seats: z.array(id).min(1).optional(),
  layer: z.enum(['bottom', 'mid']).optional(),
  minBaitMatch: unit.optional(),
  weather: z.array(weatherKind).min(1).optional(),
  hint: text,
  en: en({ hint: text }),
})
export type Hunt = z.infer<typeof HuntSchema>

export const SpeciesSchema = z.object({
  id,
  rarity: z.enum(RARITIES).default('common'),
  /** Loài trong Sách Đỏ: câu được thì ghi sổ tay rồi bắt buộc thả, không bán */
  mustRelease: z.boolean().optional(),
  /** huyền thoại: đủ điều kiện thì trọng số loài ở hồ nhân `boost` (không đủ thì gần như không bao giờ cắn) */
  hunt: HuntSchema.extend({ boost: z.number().min(1).max(200) }).optional(),
  /**
   * Hạng cỡ huyền thoại của một loài thường (trắm đen khủng): con từ `minG` trở lên chỉ ra khi rút trúng `chance`
   * (đủ điều kiện `hunt` thì `huntChance`), tính trên các lượt loài này cắn. Cỡ thường bị chặn dưới `minG`.
   */
  trophy: z
    .object({ minG: z.number().int().positive(), nameVi: text, chance: unit, huntChance: unit, hunt: HuntSchema, en: enName })
    .optional(),
  nameVi: z.string().min(1),
  scientific: z.string().min(1),
  weightG: range,
  typicalG: z.number().positive(),
  /**
   * Quan hệ dài–nặng W = a·L^b (W gam, L cm tổng chiều dài), chỉ để ước chiều dài trên thẻ tiêu bản
   * (src/game/specimen.ts), không ảnh hưởng cân bằng game. Số "Bayesian length-weight" trên FishBase
   * (Froese, Thorson & Reyes 2014), lấy 2026-12-01; nguồn từng loài: ghi chú đầu src/game/specimen.ts.
   */
  lengthWeight: z.object({ a: z.number().positive().max(0.1), b: z.number().min(2.5).max(3.5) }),
  summary: z.string().min(1),
  facts: z.array(z.string().min(1)).min(1),
  depth: z.string().min(1),
  layer: z.enum(['bottom', 'mid']),
  /**
   * Cách ăn (src/sim/setup.ts baitFactor): 'omnivore' ăn tạp, ăn mồi trộn như thường và ăn mồi sống ở mức vừa;
   * 'predator' săn mồi, ăn mồi sống rất mạnh, gần như không đụng mồi trộn; 'grazer' ăn thực vật, ăn lọc (trắm cỏ, mè),
   * không đụng mồi sống. Không ghi = 'omnivore'.
   */
  diet: z.enum(DIETS).default('omnivore'),
  /**
   * Cắn thẻo (src/sim/fight.ts): trong trận kéo, thẻo mòn dần theo thời gian với tốc độ tỉ lệ với số này (răng, hàm
   * ráp, lắc đầu). 0 = không mòn (mọi loài không săn mồi).
   */
  leaderWear: unit.default(0),
  /**
   * Ưa đớp mồi đang rơi qua cột sương (src/sim/chum.ts dropBiteChance), 0..1. Chỉ cá tầng giữa (`layer: 'mid'`);
   * cá đáy luôn 0.
   */
  dropFeeder: unit.default(0),
  /**
   * Văng lưỡi (src/sim/fight.ts): mỗi nhịp cá vùng chạy có ngần này cơ hội cá nhảy văng lưỡi (cá miệng cứng toàn xương,
   * hay nhảy như cá ma cà rồng). 0 = không.
   */
  shakeOff: unit.default(0),
  floatTell: z.string().min(1),
  activeHours: z.array(z.number().int().min(0).max(23)),
  waterTempC: range,
  prefs: AxesSchema,
  /**
   * Khẩu vị đổi theo nhiệt độ nước mạnh tới đâu, nhân với luật chung `tempShift` trong bait.json
   * (0 = không đổi, 1 = như luật chung). Không ghi = 1.
   */
  tempSensitivity: z.number().min(0).max(2).default(1),
  priceXuPerKg: z.number().int().positive(),
  fight: z.object({
    power: unit,
    stamina: z.number().positive().max(1),
    surge: unit,
  }),
  /**
   * Tập tính ăn mồi (src/sim/bite.ts). decoy.style: 'twitch' = nháy chìm lác đác (mặc định), 'bob' = nhấp nhô
   * lên xuống dày (cá rỉa nhiều), 'sway' = dung dinh đều nhịp (everySec là chu kỳ một nhịp, rút một lần mỗi lượt).
   * signal.kind: 'sink'/'rise' = đè/nâng gọn rồi đứng, 'slow_sink'/'slow_rise' = lún/nâng dần hết cửa sổ,
   * 'dart' = chìm vụt rồi trả ngay khi cửa sổ đóng. signal.beats (chỉ với 'sway'): cá ăn theo nhịp, phao nâng
   * rồi khựng `beats` lần; chỉ giật lúc phao khựng mới dính, windowSec khi đó là độ dài mỗi lần khựng.
   */
  bite: z
    .object({
      nibbleSec: range,
      windowSec: z.number().positive().max(5),
      decoy: z.object({ amp: unit, everySec: range, style: z.enum(['twitch', 'bob', 'sway']).optional() }),
      signal: z.object({
        kind: z.enum(['sink', 'rise', 'slow_sink', 'slow_rise', 'dart']),
        amp: z.number().positive().max(3),
        beats: z.number().int().min(2).max(5).optional(),
      }),
    })
    .refine((b) => b.signal.beats === undefined || (b.decoy.style === 'sway' && (b.signal.kind === 'sink' || b.signal.kind === 'rise')), {
      message: 'signal.beats chỉ dùng với decoy.style "sway" và signal sink/rise',
    })
    .refine((b) => b.signal.beats === undefined || b.windowSec * 1.5 <= b.decoy.everySec[0], {
      message: 'ăn theo nhịp: mỗi lần khựng (windowSec) phải ngắn hơn nhiều so với một nhịp (everySec)',
    }),
  en: en({ name: text, summary: text, facts: z.array(text).min(1), depth: text, floatTell: text, scientific: text.optional() }),
})
  .refine((s) => !s.hunt || s.rarity === 'legendary', { message: 'hunt chỉ dành cho loài huyền thoại' })
  .refine((s) => s.layer === 'mid' || s.dropFeeder === 0, { message: 'dropFeeder chỉ dành cho cá tầng giữa' })
  .refine((s) => !s.trophy || (s.trophy.minG > s.typicalG && s.trophy.minG < s.weightG[1] && s.trophy.huntChance >= s.trophy.chance), {
    message: 'trophy: minG phải nằm giữa typicalG và cân tối đa; huntChance ≥ chance',
  })

const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/** Cảnh của địa điểm (3D, 2D, tranh): hồ dịch vụ, sông, hồ núi, hồ sen (Đầm Sen), hồ đá (Vực Rồng). */
export const THEMES = ['fee_pond', 'river', 'mountain', 'lotus', 'quarry', 'amazon'] as const
export type LocTheme = (typeof THEMES)[number]
const themeField = z.enum(THEMES)

/**
 * Chỗ ngồi quanh hồ. Mỗi chỗ chỉ lệch nhẹ so với hồ: đáy sâu nông (dò đáy ra số khác), cá tới nhanh chậm,
 * trọng số loài (chỉ trong số loài sẵn có của hồ, nên server vẫn nhận cá), bóng mát làm nước mát hơn lúc trưa nắng.
 * Chỗ của chỗ ngồi trên bờ (theo kind, mỗi kind một chỗ ở mỗi hồ) nằm trong hình hồ ui/scene3d/terrain.ts: cảnh 3D
 * và sơ đồ hồ dùng chung, không ghi toạ độ ở đây.
 */
export const SeatSchema = z.object({
  id,
  nameVi: z.string().min(1),
  kind: z.enum(['open', 'inlet', 'shade', 'deep', 'reeds']),
  note: z.string().min(1),
  bottomDepthCm: z.number().int().positive(),
  /** nhân thời gian chờ cá của hồ (nhỏ hơn 1 = cá tới nhanh hơn) */
  waitMul: z.number().min(0.7).max(1.4),
  /** bóng mát: nước mát hơn ngần này °C lúc 10–15 h trời nắng hoặc nhiều mây */
  shadeC: z.number().min(0).max(4).default(0),
  /** nhân trọng số loài của hồ; loài không ghi = 1 */
  tilt: z.record(id, z.number().positive().max(3)).default({}),
  en: enNameNote,
})

/** Hàng xóm câu quanh hồ: chỉ để ngắm và trò chuyện, không ảnh hưởng sim. */
export const NpcSchema = z.object({
  id,
  nameVi: z.string().min(1),
  note: z.string().min(1),
  shirt: hexColour,
  hat: hexColour,
  en: enNameNote,
})

export const LocationSchema = z.object({
  id,
  nameVi: z.string().min(1),
  kind: z.enum(['fee_pond', 'river', 'mountain_lake']),
  summary: z.string().min(1),
  bottomDepthCm: z.number().int().positive(),
  castDistanceM: range,
  waitSec: range,
  /** vé theo giờ game (chủ dự án chốt 2026-12-02: hồ nào cũng mất vé, hết vé là hết ca) */
  tickets: z.array(z.object({ hours: z.number().positive().max(8), priceXu: z.number().int().nonnegative() })).min(1),
  /** cấp tối thiểu để mở địa điểm */
  minLevel: z.number().int().positive(),
  /** hệ số giá bán so với giá thu của hồ dịch vụ (sông, hồ tự nhiên bán cho lái cá rẻ hơn) */
  saleFactor: z.number().positive().max(1),
  /** cảnh 3D, mặt cắt 2D, tranh thẻ chọn hồ: mỗi địa điểm một theme (ui/scene3d/terrain.ts LAKES) */
  theme: themeField,
  /**
   * Loài của hồ. weightG (tuỳ chọn): khoảng cân của loài ở riêng hồ này (nằm trong khoảng của loài), để chia hồ theo cỡ cá
   * (hồ cá nhỏ, hồ cá khủng); typicalG: cỡ thường gặp ở hồ này (không ghi thì lấy cỡ của loài kẹp vào khoảng). Xem sim/bite.ts sampleWeight.
   */
  species: z.array(z.object({ id, weight: z.number().positive(), weightG: range.optional(), typicalG: z.number().positive().optional() })).min(1),
  /** độ H của cần nên dùng ở hồ này [thấp, cao] (sim/rodFit.ts); không có = cần nào cũng được. Chỉ để gợi ý, không chặn */
  rodH: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  /** chỗ ngồi; chỗ đầu tiên là chỗ mặc định (giữ nguyên số đo kinh tế cũ). Không có = một chỗ duy nhất theo số của hồ */
  seats: z.array(SeatSchema).min(2).optional(),
  /** hàng xóm câu quanh hồ; không có hoặc mảng rỗng = hồ không có người (Sông Amazon) */
  npcs: z.array(NpcSchema).max(4).optional(),
  /** quán nước (không có = hồ không có quán, vd. Sông Amazon); chỗ của quán trên bờ nằm trong hình hồ (ui/scene3d/terrain.ts), cảnh 3D và sơ đồ hồ dùng chung */
  stall: z.object({ nameVi: z.string().min(1), en: enName }).optional(),
  /**
   * Khoảng cân hiện ở màn chọn hồ ("Cá 1–150 kg"), khi khoảng tính từ loài thường gặp (game/lakeFit.ts lakeSizeG) không
   * nói đúng hồ (Sông Amazon: piranha 0,2 kg là cá rỉa mồi, cá đáng câu từ 1 kg, huyền thoại tới 150 kg). Chỉ để hiển thị.
   */
  fishRangeG: range.optional(),
  /**
   * Kiểu báo động (src/alerts/plan.ts): 'normal' = "lóc tóc" lúc cá vờn, chuông lúc cá cắn; 'wild' = tiếng vây cá quẫy
   * nước lúc cá vờn, lúc cá cắn không báo gì (không tiếng, không đổi tiêu đề tab, không thông báo) và nút chính không
   * hiện "Giờ!": người chơi tự đọc phao (Sông Amazon, chủ dự án chốt 2026-12-04). Không ghi = 'normal'.
   */
  alertStyle: z.enum(['normal', 'wild']).optional(),
  /** cá ăn mạnh hơn: thời gian chờ cá tới chia số này (src/sim/bite.ts planSpeciesBite). Không ghi = 1 */
  biteRateMul: z.number().min(1).max(4).optional(),
  /** nhân trọng số ở hồ của loài huyền thoại (src/sim/setup.ts lakeWeightMul). Không ghi = 1 */
  legendaryMul: z.number().min(1).max(50).optional(),
  /** nhân độ mòn cần sau mỗi trận kéo (src/sim/wear.ts fightWear): nước chảy, cá giật mạnh. Không ghi = 1 */
  wearMul: z.number().min(1).max(5).optional(),
  /** nhân tốc độ cá cắn mòn thẻo (Species.leaderWear, src/sim/fight.ts initFight): răng cá Amazon. Không ghi = 1 */
  leaderWearMul: z.number().min(1).max(5).optional(),
  /** xu buộc lại thẻo và lưỡi mới sau mỗi lần đứt thẻo, đứt dây hay bị cá cắn đứt (src/game/player.ts snapCost). Không ghi = 0 */
  snapCostXu: z.number().int().nonnegative().max(1000).optional(),
  /**
   * Đàn piranha rỉa mồi (src/sim/piranha.ts): mỗi lần quăng có `chance` (mồi sống nhân `liveMul`, có trần 0,95) một đàn
   * tới sau `arriveSec` giây (giờ game) kể từ lúc mồi chìm, rỉa `stripSec` giây. Hết đợt mà cá thật chưa tới thì mồi
   * trên lưỡi mất (kết quả "Piranha rỉa sạch mồi"); cá thật tới giữa đợt thì đàn tản ra. Giật giữa đợt: `hookChance`
   * dính một con `speciesId` (loài phải có ở hồ), không thì hụt.
   */
  piranha: z
    .object({
      speciesId: id,
      chance: unit,
      liveMul: z.number().min(1).max(3),
      arriveSec: range,
      stripSec: range,
      hookChance: unit,
    })
    .optional(),
  /**
   * Cá to xé cá đang mắc (src/sim/predation.ts): đang kéo con nhẹ hơn `maxPreyG`, có `chance` một con săn mồi to của
   * hồ (`predators`, theo trọng số loài ở hồ) đớp, vào giây `atSec` của trận kéo. `swallowShare` số lần nó dính luôn
   * lưỡi (trận chuyển sang con to), còn lại cá trên lưỡi mất (thẻo đứt hoặc chỉ còn cái đầu).
   */
  predation: z
    .object({
      maxPreyG: z.number().int().positive(),
      chance: unit,
      atSec: range,
      swallowShare: unit,
      predators: z.array(id).min(1),
    })
    .optional(),
  /**
   * Mưa lũ mùa nước (src/sim/world.ts weatherFor): `chance` số ngày (tất định theo ngày) là ngày lũ (`Weather.flood`,
   * trời mưa: cảnh và chữ dùng lại mưa tới khi có cảnh nước lũ riêng). Ngày lũ cá to
   * vào bờ: cân rút ra kéo về phía cân tối đa `sizeShift` phần đường; huyền thoại nhân thêm `legendaryMul`; nước đục,
   * phao báo nhỏ đi (`signalMul`).
   */
  flood: z
    .object({
      chance: unit,
      sizeShift: unit,
      legendaryMul: z.number().min(1).max(10),
      signalMul: z.number().min(0.3).max(1),
    })
    .optional(),
  /**
   * Mắc phải cá sấu (src/sim/caiman.ts, Sông Amazon): mỗi lần giật dính có `chance` con trên lưỡi là cá sấu (không phải
   * loài cá, không bán, không vào sổ tay). Dây căng cứng, không thu được dây; phải "Cắt dây" (mất thẻo, lưỡi, mồi, cần
   * mòn thêm `cutWear` độ bền như một trận kéo). Ghì quá `holdSec` giây (cộng dồn) thì quá tải nặng: gãy cần hoặc đứt
   * dây; thả tay thì nó kéo đi, `dragSec` giây là hết dây, đứt.
   */
  caiman: z
    .object({
      chance: unit,
      holdSec: z.number().min(0.5).max(20),
      dragSec: z.number().min(2).max(60),
      cutWear: z.number().min(0).max(500),
      /**
       * Cá sấu đớp mồi cá sống (mồi sống có `fish`, src/sim/caiman.ts planBaitTake): mỗi lần quăng có `chance` một con
       * tới sau `atSec` giây (giờ game) kể từ lúc mồi chìm, nếu cá thật chưa tới trước: phao bị lôi chìm một cái rồi
       * nổi lên, mồi mất, lưỡi trống. Giật lúc đó cũng hụt.
       */
      baitTake: z.object({ chance: unit, atSec: range }).optional(),
    })
    .optional(),
  en: en({ name: text, summary: text }),
})

/** Quán nước: đồ ăn uống chỉ để vui (hiện cốc cạnh người câu, một câu cảm thán), không có tác dụng gì tới câu. */
const StallSchema = z.object({
  note: z.string().min(1),
  items: z
    .array(
      z.object({
        id,
        nameVi: z.string().min(1),
        priceXu: z.number().int().positive().max(100),
        icon: z.enum(['glass', 'cup', 'corn', 'bread']),
        colour: hexColour,
        moodVi: z.string().min(1),
        en: en({ name: text, mood: text }),
      }),
    )
    .min(1),
  tips: z.array(z.string().min(1)).min(1),
  en: en({ note: text, tips: z.array(text).min(1) }),
})

export const IngredientSchema = z.object({
  id,
  nameVi: z.string().min(1),
  note: z.string().min(1),
  axes: z.object({ fishy: unit, sweet: unit, sour: unit, loose: z.number().min(-1).max(1) }),
  packScoops: z.number().int().positive(),
  packXu: z.number().int().positive(),
  en: enNameNote,
})

export const RecipeSchema = z.object({
  id,
  nameVi: z.string().min(1),
  for: z.array(id),
  scoops: z.record(id, z.number().int().positive()),
  en: enName,
})

/**
 * Luật chung: nước ấm hơn `neutralC` thì cá thèm mồi tanh, chua, tơi hơn; nước mát thì thèm ngọt, mịn hơn.
 * Lệch `fullAtC` độ trở lên thì khẩu vị lệch hết cỡ `warm` (nước mát: lệch ngược dấu).
 */
const TempShiftSchema = z.object({
  neutralC: z.number().min(10).max(40),
  fullAtC: z.number().positive().max(20),
  warm: z.object({ fishy: z.number().min(-0.5).max(0.5), sweet: z.number().min(-0.5).max(0.5), sour: z.number().min(-0.5).max(0.5), loose: z.number().min(-0.5).max(0.5) }),
})

/**
 * Mồi sống móc riêng (giun, tôm sống...): mua theo hộp, mỗi lần quăng móc một con, không trộn trong chậu, không xả ổ.
 * axes: vị của mồi (cho điều kiện săn `minBaitMatch` và thời gian rã, như mồi trộn). appeal: hệ số mồi
 * (src/sim/setup.ts baitFactor) với cá săn mồi và cá ăn tạp; cá ăn thực vật không đụng mồi sống.
 * Để so: mồi trộn đúng ý hoàn toàn là 2, chậu hợp ~80 % là ~1,4.
 */
export const LiveBaitSchema = z.object({
  id,
  nameVi: z.string().min(1),
  note: z.string().min(1),
  priceXu: z.number().int().positive(),
  hooksPerBox: z.number().int().positive(),
  axes: AxesSchema,
  appeal: z.object({ predator: z.number().min(0).max(3), omnivore: z.number().min(0).max(3) }),
  /** chỉ móc được ở các hồ này (cá mồi sống: Sông Amazon); hồ khác thì lưỡi quay về mồi chậu. Không ghi = mọi hồ */
  onlyAt: z.array(id).min(1).optional(),
  /**
   * Mồi là con cá còn sống (src/sim/setup.ts giantMul, giantWeight): cá rất hiếm và huyền thoại của hồ nhân trọng số
   * `rareMul`; cân rút ra kéo về phía cân tối đa `sizeShift` phần đường (như ngày lũ). Hồ có `caiman.baitTake` thì
   * cá sấu có khi đớp mất con cá mồi (src/sim/caiman.ts planBaitTake).
   */
  fish: z.object({ rareMul: z.number().min(1).max(10), sizeShift: unit }).optional(),
  /** cá trong rọng làm mồi được (một con = một lần móc, con nhẹ nhất trước): con nặng tới `maxG` (src/game/player.ts netBaits) */
  fromCatch: z.object({ maxG: z.number().int().positive() }).optional(),
  en: enNameNote,
})

const BaitSchema = z.object({
  usesPerBowl: z.number().int().positive(),
  tempShift: TempShiftSchema,
  ingredients: z.array(IngredientSchema),
  liveBaits: z.array(LiveBaitSchema).min(1),
  recipes: z.array(RecipeSchema),
  starterStock: z.record(id, z.number().int().nonnegative()),
})

const priced = { id, nameVi: z.string().min(1), note: z.string().min(1), priceXu: z.number().int().nonnegative(), minLevel: z.number().int().positive(), en: enNameNote }
export const RigSchema = z.object({
  id,
  nameVi: z.string().min(1),
  tag: z.string().min(1),
  note: z.string().min(1),
  bottomOffsetCm: z.number(),
  sensitivity: z.number().positive(),
  falseBites: z.number().nonnegative(),
  en: en({ name: text, tag: text, note: text }),
})
const GearSchema = z.object({
  rigs: z.array(RigSchema),
  /** durability = độ bền tối đa (điểm; một trận kéo cá vừa sức mòn chừng 1 điểm, xem src/sim/wear.ts) */
  /** ratingH = độ H của cần (cành tre 1H … 50H); strength phải tăng theo ratingH (content.test.ts) */
  rods: z.array(z.object({ ...priced, ratingH: z.number().int().positive().max(60), strength: z.number().positive(), castBonusM: z.number().nonnegative(), durability: z.number().positive() })),
  lines: z.array(z.object({ ...priced, strength: z.number().positive(), shyFactor: z.number().positive().max(1) })),
  floats: z.array(z.object({ ...priced, sensitivity: z.number().positive() })),
  /** lưỡi câu: bestForG = khoảng cân nặng cá (g) mà cỡ lưỡi này hợp */
  hooks: z.array(z.object({ ...priced, sizeNo: z.number().int().positive(), bestForG: range })).min(1),
  /** rod = cần tặng người mới; freeRod = cần miễn phí luôn có trong túi (cành tre), hết cần thì dùng cái này */
  starter: z.object({ rod: id, line: id, float: id, rig: id, hook: id, freeRod: id }),
})

export const CreatureSchema = z.object({
  id,
  nameVi: z.string().min(1),
  visual: z.enum(['butterfly', 'dragonfly', 'firefly', 'bird', 'kingfisher', 'buffalo', 'duck', 'deer', 'monkey', 'frog']),
  locations: z.array(id).min(1),
  hours: z.array(z.number().int().min(0).max(23)).min(1),
  weathers: z.array(weatherKind).min(1),
  weight: z.number().positive(),
  note: z.string().min(1),
  en: enNameNote,
})

/** Kẻ trộm cá (mèo, cò, gấu, gấu mèo), thùng đựng cá và vịt bơi cho đẹp: xem src/sim/thieves.ts. Phút, giây là giờ thật. */
const minMax = z.tuple([z.number().positive(), z.number().positive()]).refine(([a, b]) => b >= a, 'range: max phải >= min')
const ThievesSchema = z.object({
  rules: z.object({
    /** phút thật giữa hai đợt bình thường (tính từ con cá đầu tiên vào thùng, hoặc từ lúc đuổi hết đợt trước) */
    firstGapMin: minMax,
    /** phút thật tới đợt sau khi đợt trước trộm được cá (đợt sau thêm một con) */
    escalateGapMin: minMax,
    /** giây kẻ trộm đi (bay) từ lúc hiện ra tới thùng */
    approachSec: minMax,
    /** nhân thời gian tới thùng khi tab ẩn, chế độ văn phòng hay đang mở bảng */
    awayMul: z.number().min(1),
    /** đợt đông nhất */
    maxWave: z.number().int().min(1),
    /** giây giữa hai con trong cùng một đợt */
    staggerSec: minMax,
    fleeSec: z.number().positive(),
    grabSec: z.number().positive(),
  }),
  kinds: z.array(z.object({ id, nameVi: text, note: text, en: enNameNote })).min(1),
  /** địa điểm → loại kẻ trộm; địa điểm không có trong danh sách thì không có trộm */
  locations: z.record(z.string(), id),
  boxes: z.array(z.object({ ...priced, openSec: z.number().nonnegative(), resists: z.array(id) })).min(1),
  starterBox: id,
  /** địa điểm → số vịt bơi trên mặt hồ (chỉ để ngắm) */
  ducks: z.record(z.string(), z.number().int().min(0).max(8)),
})

const QuestTemplateSchema = z.object({
  id,
  /** catch_recipe = "bài mồi": câu được loài `species` ở `location` bằng chậu trộn đúng bài `recipe` (xem src/game/quests.ts) */
  kind: z.enum(['catch_count', 'catch_species', 'catch_weight', 'sighting', 'profit_shift', 'catch_at', 'catch_recipe']),
  textVi: z.string().min(1),
  n: range.or(z.tuple([z.number(), z.number()])).optional(),
  kg: z.tuple([z.number(), z.number()]).optional(),
  species: id.optional(),
  location: id.optional(),
  recipe: id.optional(),
  minLevel: z.number().int().positive().optional(),
  rewardXu: z.tuple([z.number().int(), z.number().int()]),
  rewardXp: z.number().int().nonnegative(),
  en: en({ text }),
})
const QuestsSchema = z.object({
  perDay: z.number().int().positive(),
  /** số nhiệm vụ bài mồi (catch_recipe) thêm vào bộ ngày, ngoài perDay nhiệm vụ thường */
  recipePerDay: z.number().int().nonnegative().default(0),
  templates: z.array(QuestTemplateSchema).min(1) })

/**
 * Tin chợ cá (src/game/news.ts): mỗi ngày 1–3 mẫu, làm giá một loài hay một nhóm loài thường gặp lên xuống ở mọi hồ.
 * priceMul từ 0,7 (−30 %) tới 1,5 (+50 %); biteMul (tuỳ chọn) làm loài đó cắn nhiều hơn chút. months: chỉ ra tin vào
 * các tháng này (theo lịch dương), không ghi = quanh năm.
 */
const NewsTemplateSchema = z.object({
  id,
  species: z.array(id).min(1).max(3),
  priceMul: z.number().min(0.7).max(1.5).refine((x) => x !== 1, 'priceMul: tin phải làm giá đổi'),
  biteMul: z.number().min(1).max(1.2).optional(),
  months: z.array(z.number().int().min(1).max(12)).min(1).optional(),
  headline: text,
  body: text,
  en: en({ headline: text, body: text }),
})
const NewsSchema = z.object({
  /** số tin mỗi ngày: từ, tới */
  perDay: z.tuple([z.number().int().min(1), z.number().int().max(3)]),
  templates: z.array(NewsTemplateSchema).min(1),
})

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)

/** Thành tích: mỗi bậc (đồng, bạc, vàng theo thứ tự) là một mốc `n` của một chỉ số; bậc có thể tặng danh hiệu hoặc đồ trang trí. */
const AchievementSchema = z.object({
  id,
  nameVi: z.string().min(1),
  /** {n} = mốc của bậc kế tiếp; {kg} = mốc tính bằng kg (chỉ số theo gam); {h} = mốc tính bằng giờ (chỉ số theo phút) */
  textVi: z.string().min(1),
  metric: z.enum(['catches', 'species', 'species_catches', 'best_at', 'night', 'rain', 'flood', 'caiman', 'sightings', 'starter_best', 'minutes', 'xu_earned', 'late_round', 'view_2d', 'profit_shifts', 'quests', 'released', 'level', 'locations', 'rarity_species', 'species_record']),
  /** loài (species_catches, species_record: kỷ lục cân nặng, gam), địa điểm (best_at) hoặc độ hiếm (rarity_species: số loài đã câu của bậc đó) */
  param: id.optional(),
  tiers: z
    .array(z.object({ n: z.number().int().positive(), title: z.object({ id, nameVi: z.string().min(1), en: enName }).optional(), cosmetic: id.optional() }))
    .min(1)
    .max(3)
    .refine((ts) => ts.every((t, i) => i === 0 || t.n > ts[i - 1]!.n), 'tiers: mốc phải tăng dần'),
  en: en({ name: text, text }),
})

/**
 * Đồ trang trí: chỉ đổi hình thức. Không có priceXu = chỉ mở bằng thành tích. `premium`: món trả tiền thật (issue
 * #2): không bao giờ mua bằng xu, chỉ có khi server cấp quyền (bảng entitlements, sku trùng id); chưa món nào có.
 */
const CosmeticSchema = z.object({
  id,
  slot: z.enum(['float', 'outfit', 'line', 'seat', 'shade']),
  nameVi: z.string().min(1),
  note: z.string().min(1),
  priceXu: z.number().int().positive().optional(),
  premium: z.literal(true).optional(),
  /** phao: màu các nấc, lặp lại từ ngọn xuống */
  colours: z.array(hex).length(4).optional(),
  /** người câu (mặt cắt 2D): áo, nón, viền nón */
  shirt: hex.optional(),
  hat: hex.optional(),
  hatRim: hex.optional(),
  /** dây, đệm ghế, ô */
  colour: hex.optional(),
  stripe: hex.optional(),
  en: enNameNote,
})

export type Achievement = z.infer<typeof AchievementSchema>
export type AchievementMetric = Achievement['metric']
export type Cosmetic = z.infer<typeof CosmeticSchema>
export type CosmeticSlot = Cosmetic['slot']
export type Creature = z.infer<typeof CreatureSchema>
export type QuestTemplate = z.infer<typeof QuestTemplateSchema>
export type NewsTemplate = z.infer<typeof NewsTemplateSchema>
export type Species = z.infer<typeof SpeciesSchema>
export type Seat = z.infer<typeof SeatSchema>
export type Npc = z.infer<typeof NpcSchema>
export type StallItem = z.infer<typeof StallSchema>['items'][number]
export type Location = z.infer<typeof LocationSchema>
export type Ingredient = z.infer<typeof IngredientSchema>
export type LiveBait = z.infer<typeof LiveBaitSchema>
export type Recipe = z.infer<typeof RecipeSchema>
export type Rig = z.infer<typeof RigSchema>
export type Gear = z.infer<typeof GearSchema>
export type Rod = Gear['rods'][number]
export type Line = Gear['lines'][number]
export type FloatGear = Gear['floats'][number]
export type Hook = Gear['hooks'][number]
export type Thieves = z.infer<typeof ThievesSchema>
export type ThiefKind = Thieves['kinds'][number]
export type FishBox = Thieves['boxes'][number]

export const SPECIES: readonly Species[] = z.array(SpeciesSchema).parse(speciesJson)
export const LOCATIONS: readonly Location[] = z.array(LocationSchema).parse(locationsJson)
export const BAIT = BaitSchema.parse(baitJson)
export const GEAR = GearSchema.parse(gearJson)
export const CREATURES: readonly Creature[] = z.array(CreatureSchema).parse(creaturesJson)
export const QUESTS = QuestsSchema.parse(questsJson)
export const NEWS = NewsSchema.parse(newsJson)
export const ACHIEVEMENTS: readonly Achievement[] = z.object({ achievements: z.array(AchievementSchema).min(1) }).parse(achievementsJson).achievements
export const STALL = StallSchema.parse(stallJson)
/** Đọc và kiểm content/cosmetics.json (tách hàm để test thử được món premium giả, chưa có món thật nào). */
export function parseCosmetics(json: unknown): Cosmetic[] {
  const items = z.object({ items: z.array(CosmeticSchema).min(1) }).parse(json).items
  for (const c of items) if (c.premium && c.priceXu !== undefined) throw new Error(`content: đồ trang trí ${c.id} trả tiền thật (premium) không được có giá xu`)
  return items
}
export const COSMETICS: readonly Cosmetic[] = parseCosmetics(cosmeticsJson)
export const THIEVES: Thieves = ThievesSchema.parse(thievesJson)

const speciesById = new Map(SPECIES.map((s) => [s.id, s]))
const ingredientIds = new Set(BAIT.ingredients.map((i) => i.id))

// Kiểm tra chéo: mọi id trỏ tới phải có thật.
for (const loc of LOCATIONS) {
  for (const s of loc.species) if (!speciesById.has(s.id)) throw new Error(`content: ${loc.id} trỏ tới loài không có: ${s.id}`)
  // chỗ ngồi chỉ được lệch trọng số loài sẵn có của hồ: server kiểm cá theo danh sách loài của hồ
  const here = new Set(loc.species.map((s) => s.id))
  const seatIds = new Set<string>()
  for (const seat of loc.seats ?? []) {
    if (seatIds.has(seat.id)) throw new Error(`content: ${loc.id} trùng chỗ ngồi ${seat.id}`)
    seatIds.add(seat.id)
    for (const k of Object.keys(seat.tilt)) if (!here.has(k)) throw new Error(`content: chỗ ${seat.id} ở ${loc.id} lệch về loài không có ở hồ: ${k}`)
  }
  for (const ls of loc.species) {
    const sp = speciesById.get(ls.id)!
    if (ls.weightG && (ls.weightG[0] < sp.weightG[0] || ls.weightG[1] > sp.weightG[1])) throw new Error(`content: cỡ ${sp.id} ở ${loc.id} vượt khoảng cân của loài`)
    if (ls.typicalG && ls.weightG && (ls.typicalG < ls.weightG[0] || ls.typicalG > ls.weightG[1])) throw new Error(`content: typicalG ${sp.id} ở ${loc.id} nằm ngoài khoảng cân`)
  }
  if (loc.rodH && loc.rodH[1] < loc.rodH[0]) throw new Error(`content: rodH của ${loc.id} ngược`)
  if (loc.seats && loc.npcs && loc.npcs.length >= loc.seats.length) throw new Error(`content: ${loc.id} có nhiều hàng xóm hơn chỗ ngồi trống`)
  if (loc.piranha && !here.has(loc.piranha.speciesId)) throw new Error(`content: piranha của ${loc.id} trỏ tới loài không có ở hồ: ${loc.piranha.speciesId}`)
  for (const k of loc.predation?.predators ?? []) if (!here.has(k)) throw new Error(`content: cá săn mồi ${k} không có ở ${loc.id}`)
  if (loc.fishRangeG && loc.fishRangeG[1] > Math.max(...loc.species.map((x) => (x.weightG ?? speciesById.get(x.id)!.weightG)[1]))) throw new Error(`content: fishRangeG của ${loc.id} vượt cân lớn nhất của hồ`)
}
for (const r of BAIT.recipes) {
  for (const k of Object.keys(r.scoops)) if (!ingredientIds.has(k)) throw new Error(`content: bài ${r.id} dùng nguyên liệu không có: ${k}`)
  for (const s of r.for) if (!speciesById.has(s)) throw new Error(`content: bài ${r.id} trỏ tới loài không có: ${s}`)
}
const locationIds = new Set(LOCATIONS.map((l) => l.id))
// điều kiện săn trỏ tới chỗ ngồi: chỗ đó phải có ở ít nhất một hồ có loài này (ở hồ khác thì điều kiện không bao giờ đủ)
for (const sp of SPECIES) {
  const seats = new Set(LOCATIONS.filter((l) => l.species.some((x) => x.id === sp.id)).flatMap((l) => (l.seats ?? []).map((x) => x.id)))
  for (const h of [sp.hunt, sp.trophy?.hunt]) for (const k of h?.seats ?? []) if (!seats.has(k)) throw new Error(`content: điều kiện săn ${sp.id} trỏ tới chỗ ngồi không có: ${k}`)
}
if (new Set(LOCATIONS.map((l) => l.theme)).size !== LOCATIONS.length) throw new Error('content: mỗi địa điểm phải có theme riêng (mỗi theme một hình hồ)')
for (const c of CREATURES) for (const l of c.locations) if (!locationIds.has(l)) throw new Error(`content: sinh vật ${c.id} ở địa điểm không có: ${l}`)
for (const q of QUESTS.templates) {
  if (q.species && !speciesById.has(q.species)) throw new Error(`content: nhiệm vụ ${q.id} trỏ tới loài không có`)
  // nhiệm vụ ngày không được đòi cá hiếm (chủ dự án chốt 2026-12-02)
  if (q.species && speciesById.get(q.species)!.rarity !== 'common') throw new Error(`content: nhiệm vụ ${q.id} đòi loài hiếm ${q.species}`)
  if (q.location && !locationIds.has(q.location)) throw new Error(`content: nhiệm vụ ${q.id} trỏ tới địa điểm không có`)
  if (q.kind === 'catch_recipe') {
    const r = BAIT.recipes.find((x) => x.id === q.recipe)
    if (!r || !q.species || !q.location) throw new Error(`content: nhiệm vụ bài mồi ${q.id} cần recipe, species, location có thật`)
    if (!r.for.includes(q.species)) throw new Error(`content: nhiệm vụ ${q.id}: bài ${r.id} không dành cho ${q.species}`)
    if (!LOCATIONS.find((l) => l.id === q.location)!.species.some((s) => s.id === q.species)) throw new Error(`content: nhiệm vụ ${q.id}: ${q.species} không có ở ${q.location}`)
  }
}
{
  const newsIds = new Set<string>()
  for (const n of NEWS.templates) {
    if (newsIds.has(n.id)) throw new Error(`content: tin ${n.id} bị trùng id`)
    newsIds.add(n.id)
    for (const s of n.species) {
      if (!speciesById.has(s)) throw new Error(`content: tin ${n.id} trỏ tới loài không có: ${s}`)
      // tin chợ chỉ đụng loài thường gặp, để cá hiếm không thành mỏ vàng (kế hoạch bước 9, 2026-12-03)
      if (speciesById.get(s)!.rarity !== 'common' || speciesById.get(s)!.mustRelease) throw new Error(`content: tin ${n.id} đụng loài hiếm ${s}`)
    }
  }
  if (NEWS.perDay[0] > NEWS.perDay[1]) throw new Error('content: news.perDay từ > tới')
}
{
  const cosmeticIds = new Set<string>()
  const need: Record<CosmeticSlot, (keyof Cosmetic)[]> = { float: ['colours'], outfit: ['shirt', 'hat', 'hatRim'], line: ['colour'], seat: ['colour', 'stripe'], shade: ['colour', 'stripe'] }
  for (const c of COSMETICS) {
    if (cosmeticIds.has(c.id)) throw new Error(`content: đồ trang trí ${c.id} bị trùng id`)
    cosmeticIds.add(c.id)
    for (const k of need[c.slot]) if (c[k] === undefined) throw new Error(`content: đồ trang trí ${c.id} thiếu ${k}`)
  }
  const achIds = new Set<string>()
  const titleIds = new Set<string>()
  const rewarded = new Set<string>()
  for (const a of ACHIEVEMENTS) {
    if (achIds.has(a.id)) throw new Error(`content: thành tích ${a.id} bị trùng id`)
    achIds.add(a.id)
    if (a.metric === 'species_catches' && !(a.param && speciesById.has(a.param))) throw new Error(`content: thành tích ${a.id} cần loài`)
    if (a.metric === 'best_at' && !(a.param && locationIds.has(a.param))) throw new Error(`content: thành tích ${a.id} cần địa điểm`)
    if (a.metric === 'species_record' && !(a.param && speciesById.has(a.param))) throw new Error(`content: thành tích ${a.id} cần loài`)
    if (a.metric === 'rarity_species' && !(RARITIES as readonly string[]).includes(a.param ?? '')) throw new Error(`content: thành tích ${a.id} cần độ hiếm`)
    // bậc cao nhất phải đạt được: không đòi nhiều loài hơn số loài có độ hiếm đó
    if (a.metric === 'rarity_species' && a.tiers[a.tiers.length - 1]!.n > SPECIES.filter((s) => s.rarity === a.param).length) throw new Error(`content: thành tích ${a.id} đòi nhiều loài hơn số loài ${a.param}`)
    for (const t of a.tiers) {
      if (t.title) {
        if (titleIds.has(t.title.id)) throw new Error(`content: danh hiệu ${t.title.id} bị trùng`)
        titleIds.add(t.title.id)
      }
      if (t.cosmetic) {
        if (!cosmeticIds.has(t.cosmetic)) throw new Error(`content: thành tích ${a.id} tặng đồ không có: ${t.cosmetic}`)
        if (COSMETICS.find((c) => c.id === t.cosmetic)?.premium) throw new Error(`content: thành tích ${a.id} tặng đồ trả tiền thật: ${t.cosmetic}`)
        rewarded.add(t.cosmetic)
      }
    }
  }
  // đồ không bán thì phải có thành tích nào đó tặng, không thì không ai có được
  for (const c of COSMETICS) if (c.priceXu === undefined && !c.premium && !rewarded.has(c.id)) throw new Error(`content: đồ trang trí ${c.id} không bán mà cũng không thành tích nào tặng`)
}
{
  // mọi hồ có một loại kẻ trộm; địa điểm trong THIEVES.locations và ducks phải là hồ có thật
  const locIds = new Set(LOCATIONS.map((l) => l.id))
  for (const id of Object.keys(THIEVES.locations)) if (!locIds.has(id)) throw new Error(`content: thieves.json có hồ lạ ${id}`)
  for (const l of LOCATIONS) if (!THIEVES.locations[l.id]) throw new Error(`content: hồ ${l.id} chưa có kẻ trộm trong thieves.json`)
  const kindIds = new Set(THIEVES.kinds.map((k) => k.id))
  for (const k of Object.values(THIEVES.locations)) if (!kindIds.has(k)) throw new Error(`content: kẻ trộm ${k} không có trong thieves.json kinds`)
  for (const b of THIEVES.boxes) for (const k of b.resists) if (!kindIds.has(k)) throw new Error(`content: thùng ${b.id} chống kẻ trộm không có: ${k}`)
  if (!THIEVES.boxes.some((b) => b.id === THIEVES.starterBox)) throw new Error('content: starterBox không có trong boxes')
}
for (const k of Object.keys(BAIT.starterStock)) if (!ingredientIds.has(k)) throw new Error(`content: starterStock có ${k}`)
{
  // mồi sống dùng chung chỗ lưu với lựa chọn mồi móc ('bowl' = chậu trộn), và chung hình với nguyên liệu
  const liveIds = new Set<string>()
  for (const l of BAIT.liveBaits) {
    if (l.id === 'bowl' || liveIds.has(l.id) || ingredientIds.has(l.id)) throw new Error(`content: mồi sống ${l.id} trùng id`)
    liveIds.add(l.id)
    for (const loc of l.onlyAt ?? []) if (!LOCATIONS.some((x) => x.id === loc)) throw new Error(`content: mồi sống ${l.id} trỏ tới hồ không có: ${loc}`)
  }
}
{
  const s = GEAR.starter
  if (!GEAR.rods.some((x) => x.id === s.rod) || !GEAR.lines.some((x) => x.id === s.line) || !GEAR.floats.some((x) => x.id === s.float) || !GEAR.rigs.some((x) => x.id === s.rig) || !GEAR.hooks.some((x) => x.id === s.hook)) {
    throw new Error('content: đồ khởi đầu không có trong gear.json')
  }
  const hookIds = new Set<string>()
  for (const h of GEAR.hooks) {
    if (hookIds.has(h.id)) throw new Error(`content: lưỡi ${h.id} bị trùng id`)
    hookIds.add(h.id)
  }
}

export function speciesOf(speciesId: string): Species {
  const s = speciesById.get(speciesId)
  if (!s) throw new Error(`Không có loài ${speciesId}`)
  return s
}

export function locationOf(locationId: string): Location {
  const l = LOCATIONS.find((x) => x.id === locationId)
  if (!l) throw new Error(`Không có địa điểm ${locationId}`)
  return l
}

export function ingredientOf(ingredientId: string): Ingredient {
  const i = BAIT.ingredients.find((x) => x.id === ingredientId)
  if (!i) throw new Error(`Không có nguyên liệu ${ingredientId}`)
  return i
}

export const liveBaitOf = (x: string): LiveBait | undefined => BAIT.liveBaits.find((l) => l.id === x)

export const rodOf =(x: string) => GEAR.rods.find((r) => r.id === x) ?? GEAR.rods.find((r) => r.id === GEAR.starter.rod)!
export const lineOf = (x: string) => GEAR.lines.find((r) => r.id === x) ?? GEAR.lines[0]!
export const floatOf = (x: string) => GEAR.floats.find((r) => r.id === x) ?? GEAR.floats[0]!
export const rigOf = (x: string) => GEAR.rigs.find((r) => r.id === x) ?? GEAR.rigs[0]!
export const hookOf = (x: string) => GEAR.hooks.find((r) => r.id === x) ?? GEAR.hooks.find((r) => r.id === GEAR.starter.hook)!

export const thiefKindOf = (x: string): ThiefKind | undefined => THIEVES.kinds.find((k) => k.id === x)
export const boxOf = (x: string | undefined): FishBox => THIEVES.boxes.find((b) => b.id === x) ?? THIEVES.boxes.find((b) => b.id === THIEVES.starterBox)!
