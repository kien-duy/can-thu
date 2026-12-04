/**
 * Hết ca: bán hay thả từng con trong rọng. Toàn hàm thuần, chỉ đọc content/ (server/game.ts cũng dùng để kiểm).
 *
 * Giá bán (`salePrice`) theo bảng giá loài, nhân giá lái cá của hồ và hệ số tin chợ cá của ngày (game/news.ts; `day`
 * là ngày bắt đầu ca, không ghi = không có tin). Thả thì không có xu mà được kinh nghiệm (`releaseXpOf`), nhiều hơn với loài hiếm ở
 * hồ đó và với cá khủng (gần cỡ lớn nhất của loài). Loài Sách Đỏ (`mustRelease` trong content/species.json) luôn
 * phải thả: không đường nào bán được, kể cả "Bán hết" (xem `fateOf`).
 *
 * Nút "Tự chọn" chọn cho từng con thứ đáng giá hơn, đổi kinh nghiệm ra xu theo tỉ giá của hồ (`XP_TO_XU`, cách tính ở dưới);
 * bằng nhau thì bán.
 */
import { LOCATIONS, speciesOf } from '../content'
import { priceMulOf } from './news'

/**
 * Tỉ giá cho "Tự chọn": ở hồ này 1 điểm kinh nghiệm coi như đáng ngần này xu. Là số xu người chơi bán được cho mỗi
 * điểm kinh nghiệm câu cá kiếm được ở chính hồ đó (catchXp, chưa tính thưởng loài mới), đo bằng
 * `npm run economy -- --release` (người chơi chăm, vé 2 giờ; ba kiểu người chơi ra cùng tỉ lệ): Hồ Đồng Xanh 779 xu
 * và 363 kinh nghiệm mỗi giờ thật (2,1), Bến sông làng 524 và 207 (2,5), Hồ núi Mây 886 và 1126 (0,8: cá nặng nên
 * nhiều kinh nghiệm, lái cá trả rẻ). Nghĩa là thả một con bình thường không bao giờ lợi hơn bán; chỉ cá rẻ so với cân
 * (cá con, loài rẻ) hoặc được thưởng (hiếm, khủng) mới đáng thả. Sông Amazon 2.193 xu và 827 kinh nghiệm (2,7; đo
 * 2026-12-04). Đo lại sau khi cân bằng lại 6 hồ (2026-12-04, giá chủ hồ mua lại và nhịp cá ăn đổi): Bến sông làng 662 xu
 * và 239 kinh nghiệm (2,8; trước 2,5), Hồ Đầm Sen 1.233 và 2.516 (0,49; trước 0,36), Hồ núi Mây 1.028 và 1.198 (0,86;
 * trước 0,8), Hồ Vực Rồng 1.659 và 9.001 (0,18; trước 0,15). Hồ chưa đo: 2. Xem mục 🙋 trong TODO.md.
 */
export const XP_TO_XU: Readonly<Record<string, number>> = { ho_dong_xanh: 2, ben_song_lang: 2.8, ho_dam_sen: 0.49, ho_nui_may: 0.86, ho_vuc_rong: 0.18, song_amazon: 2.7 }
export const xpToXuAt = (locId: string): number => XP_TO_XU[locId] ?? 2

/** Kinh nghiệm khi thả một con (`releaseXpOf`). Trước 2026-12-02: max(1, round(gam / 300)), không thưởng gì thêm. */
export const RELEASE = {
  /** gam cho mỗi điểm kinh nghiệm gốc */
  gPerXp: 250,
  /** loài hiếm ở hồ: trọng số loài dưới ngần này phần tổng trọng số các loài của hồ (content/locations.json) */
  rareShare: 0.06,
  rareMul: 2,
  /** cá khủng: nặng từ ngần này phần cân lớn nhất của loài */
  trophyFrac: 0.5,
  trophyMul: 2,
} as const

export type Fate = 'sell' | 'release'
export interface KeptFish {
  speciesId: string
  weightG: number
}

const saleFactorOf = (locId: string) => LOCATIONS.find((l) => l.id === locId)?.saleFactor ?? 1

/**
 * Giá bán một con. factor < 1 ở sông, hồ tự nhiên (bán cho lái cá ở chợ). `day`: ngày bắt đầu ca ("YYYY-MM-DD"), để
 * nhân hệ số tin chợ cá hôm đó (game/news.ts); `newsMul` thay hẳn hệ số đó (server dùng hệ số cao nhất quanh giờ mở
 * ca). Loài Sách Đỏ: 0 (không ai được mua).
 */
export function salePrice(speciesId: string, weightG: number, factor = 1, day?: string, newsMul = priceMulOf(speciesId, day)): number {
  if (mustRelease(speciesId)) return 0
  return Math.round((speciesOf(speciesId).priceXuPerKg * weightG * factor * newsMul) / 1000)
}

/** Loài Sách Đỏ: phải thả, không bán. Loài lạ (không có trong content) thì không. */
export function mustRelease(speciesId: string): boolean {
  try {
    return speciesOf(speciesId).mustRelease === true
  } catch {
    return false
  }
}

/** Phần trọng số của loài trong số loài của hồ (0 = hồ không có loài này). */
export function speciesShare(speciesId: string, locId: string): number {
  const loc = LOCATIONS.find((l) => l.id === locId)
  if (!loc) return 0
  const total = loc.species.reduce((a, s) => a + s.weight, 0)
  return (loc.species.find((s) => s.id === speciesId)?.weight ?? 0) / total
}

/** Loài hiếm ở hồ này (loài Sách Đỏ luôn tính là hiếm). */
export function isRare(speciesId: string, locId: string): boolean {
  if (mustRelease(speciesId)) return true
  const share = speciesShare(speciesId, locId)
  return share > 0 && share < RELEASE.rareShare
}

/**
 * Cá khủng: từ RELEASE.trophyFrac cân lớn nhất của loài trở lên. Hồ có khoảng cân riêng cho loài (hồ cá nhỏ, hồ cá
 * khủng, content/locations.json) thì tính theo cân lớn nhất ở hồ đó: chép 2 kg là khủng ở Hồ Đồng Xanh (tối đa 3 kg).
 */
export function isTrophy(speciesId: string, weightG: number, locId?: string): boolean {
  const lake = locId ? LOCATIONS.find((l) => l.id === locId)?.species.find((s) => s.id === speciesId)?.weightG : undefined
  return weightG >= RELEASE.trophyFrac * (lake ?? speciesOf(speciesId).weightG)[1]
}

/** Thả một con cá Sách Đỏ về nước: thưởng thêm ngần này kinh nghiệm (ngoài kinh nghiệm thả thường). */
export const RED_BOOK_RELEASE_XP = 150

/**
 * Kinh nghiệm khi thả một con ở hồ `locId`: max(1, round(gam / 250)), nhân 2 nếu loài hiếm ở hồ, nhân 2 nếu cá khủng;
 * loài Sách Đỏ cộng thêm RED_BOOK_RELEASE_XP.
 */
export function releaseXpOf(f: KeptFish, locId: string): number {
  const base = Math.max(1, Math.round(f.weightG / RELEASE.gPerXp))
  const xp = base * (isRare(f.speciesId, locId) ? RELEASE.rareMul : 1) * (isTrophy(f.speciesId, f.weightG, locId) ? RELEASE.trophyMul : 1)
  return xp + (mustRelease(f.speciesId) ? RED_BOOK_RELEASE_XP : 0)
}

export function releaseXp(fish: readonly KeptFish[], locId: string): number {
  return fish.reduce((a, f) => a + releaseXpOf(f, locId), 0)
}

/** Xu nếu bán con này ở hồ `locId`, theo tin chợ cá ngày `day` (loài Sách Đỏ: 0, không bán được). */
export function saleValueAt(f: KeptFish, locId: string, day?: string): number {
  return mustRelease(f.speciesId) ? 0 : salePrice(f.speciesId, f.weightG, saleFactorOf(locId), day)
}

/** Số phận thật của một con theo lựa chọn: loài Sách Đỏ luôn thả, mọi lựa chọn khác giữ nguyên. */
export function fateOf(f: KeptFish, choice: Fate | undefined): Fate {
  return mustRelease(f.speciesId) ? 'release' : (choice ?? 'sell')
}

/** "Tự chọn": thứ đáng giá hơn, kinh nghiệm đổi ra xu theo tỉ giá của hồ (XP_TO_XU); bằng nhau thì bán. */
export function autoFate(f: KeptFish, locId: string, day?: string): Fate {
  if (mustRelease(f.speciesId)) return 'release'
  return saleValueAt(f, locId, day) >= releaseXpOf(f, locId) * xpToXuAt(locId) ? 'sell' : 'release'
}

/** Lựa chọn cho cả rọng: 'sell' = bán hết, 'release' = thả hết, 'auto' = tự chọn. Loài Sách Đỏ luôn thả. */
export function pickAll<F extends KeptFish & { id: string }>(fish: readonly F[], how: Fate | 'auto', locId: string, day?: string): Record<string, Fate> {
  return Object.fromEntries(fish.map((f) => [f.id, how === 'auto' ? autoFate(f, locId, day) : fateOf(f, how)]))
}

export interface Settlement<F> {
  sold: F[]
  released: F[]
  earned: number
  xp: number
}

/** Chốt rọng: con nào bán, con nào thả, được bao nhiêu xu và kinh nghiệm. Con không có lựa chọn thì bán (như trước). */
export function settle<F extends KeptFish & { id: string }>(fish: readonly F[], fates: Readonly<Record<string, Fate>>, locId: string, day?: string): Settlement<F> {
  const sold: F[] = []
  const released: F[] = []
  for (const f of fish) (fateOf(f, fates[f.id]) === 'sell' ? sold : released).push(f)
  return { sold, released, earned: sold.reduce((a, f) => a + saleValueAt(f, locId, day), 0), xp: releaseXp(released, locId) }
}

/** Một dòng bảng giá cá ở màn chọn chỗ câu: giá bán mỗi kg ở hồ đó và kinh nghiệm thả mỗi kg. */
export interface PriceRow {
  speciesId: string
  /** xu mỗi kg ở hồ này (đã nhân giá lái cá và tin chợ cá); null = loài Sách Đỏ, không bán được */
  xuPerKg: number | null
  /** hệ số tin chợ cá hôm đó (1 = không có tin) */
  newsMul: number
  /** kinh nghiệm thả mỗi kg, cá thường (cá khủng gấp đôi), đã tính thưởng loài hiếm ở hồ */
  xpPerKg: number
  /** kinh nghiệm cộng thêm mỗi con khi thả (loài Sách Đỏ) */
  bonusXp: number
}

/**
 * Bảng giá cá của hồ `locId` trong ngày `day` (tin chợ cá), cùng công thức với `salePrice` và `releaseXpOf`; loài
 * nhiều trước, loài hiếm sau.
 */
export function priceList(locId: string, day?: string): PriceRow[] {
  const loc = LOCATIONS.find((l) => l.id === locId)
  if (!loc) return []
  const factor = saleFactorOf(locId)
  return [...loc.species]
    .sort((a, b) => b.weight - a.weight)
    .map(({ id }) => {
      const red = mustRelease(id)
      const newsMul = red ? 1 : priceMulOf(id, day)
      return {
        speciesId: id,
        xuPerKg: red ? null : Math.round(speciesOf(id).priceXuPerKg * factor * newsMul),
        newsMul,
        xpPerKg: (1000 / RELEASE.gPerXp) * (isRare(id, locId) ? RELEASE.rareMul : 1),
        bonusXp: red ? RED_BOOK_RELEASE_XP : 0,
      }
    })
}
