/**
 * Số đo cho thẻ tiêu bản (thẻ "Câu được!" và Sổ tay): chiều dài ước tính, vạch thước, kim cân. Hàm thuần, tất định;
 * chỉ để hiển thị, không ảnh hưởng cân bằng game.
 *
 * Chiều dài ước từ cân nặng theo quan hệ dài–nặng W = a·L^b (W gam, L cm tổng chiều dài), nên L = (W / a)^(1/b).
 * Hệ số a, b từng loài nằm ở `lengthWeight` trong content/species.json, chép từ dòng "Bayesian length-weight" trên
 * trang tóm tắt FishBase (fishbase.se/summary/<Chi>-<loài>.html, Froese, Thorson & Reyes 2014), lấy 2026-12-01.
 * Đều theo tổng chiều dài (TL) và tính riêng cho loài đó, trừ:
 * - điêu hồng (Oreochromis sp., rô phi đỏ lai): dùng số của rô phi vằn Oreochromis niloticus
 * - lăng (Hemibagrus sp.): dùng số của lăng nha Hemibagrus wyckioides (FishBase gộp loài với họ phụ cùng dáng)
 * - ngạnh (Cranoglanis henrici): FishBase chưa có số đo của loài, chỉ có số ước theo dáng thân
 *
 * Loài hiếm thêm 2026-12-02, cùng nguồn (fishbase.se/summary, đọc 2026-12-02). Số của chính loài: cá lóc
 * (Channa striata), cá hồi vân (Oncorhynchus mykiss); lăng chấm (Hemibagrus guttatus) và cá tầm (Acipenser baerii) gộp
 * loài với chi/họ phụ cùng dáng. Chỉ có số ước theo dáng thân của chi hoặc họ phụ: cá trê (Clarias fuscus), cá chình
 * hoa (Anguilla marmorata), cá bỗng (Spinibarbus denticulatus), cá anh vũ (Semilabeo obscurus), cá chiên (Bagarius
 * rutilus). Dùng số của loài gốc: chép koi, chép kính (Cyprinus carpio), rô phi bạch tạng (Oreochromis niloticus).
 *
 * Loài thêm 2026-12-03 (cá hồng vỹ, cá tra, mè vinh, tai tượng): số ghi theo trí nhớ về trang FishBase của từng loài,
 * chưa mở lại trang để đối chiếu. Chỉ ảnh hưởng chiều dài in trên thẻ; cần thì kiểm lại.
 * Loài thêm 2026-12-05 (jaú, dourada, surubim, rô sông Nile): số ước theo dáng thân và cỡ tối đa ghi nhận (jaú ~1,6 m
 * 100 kg, dourada ~1,9 m, surubim ~1,3 m 25 kg, rô sông Nile ~2 m 200 kg), chưa đối chiếu FishBase.
 */

/** Hệ số quan hệ dài–nặng W = a·L^b của một loài (content/species.json). */
export interface LengthWeight {
  a: number
  b: number
}

/** Chiều dài ước tính (cm, tổng chiều dài) của con cá nặng `weightG` gam. */
export function estimateLengthCm(lw: LengthWeight, weightG: number): number {
  if (!(weightG > 0)) return 0
  return (weightG / lw.a) ** (1 / lw.b)
}

/** Chiều dài để ghi lên thẻ ("dài khoảng N cm"): làm tròn tới cm, ít nhất 1. */
export const lengthLabelCm = (lengthCm: number): number => Math.max(1, Math.round(lengthCm))

export interface RulerMark {
  /** vạch thứ mấy cm tính từ mõm cá */
  cm: number
  /** hoành độ, cùng đơn vị với `width` */
  x: number
  kind: 'minor' | 'major'
  /** có ghi số dưới vạch không */
  label: boolean
}

const STEPS = [1, 2, 5, 10, 20, 50]

/**
 * Vạch thước nằm dưới ảnh cá. Số 0 ở mõm cá (`x0`), con cá dài `lengthCm` thì đuôi ở `x1`, nên khoảng cách một cm là
 * (x1 − x0) / lengthCm. Vạch nhỏ cách nhau ít nhất `minGap`, vạch lớn là mỗi 5 hoặc 10 vạch nhỏ, số ghi ở vạch lớn cách
 * nhau ít nhất `labelGap`. Thước kéo hết bề rộng `width` (không vẽ vạch âm bên trái mõm).
 */
export function rulerMarks(o: { lengthCm: number; x0: number; x1: number; width: number; minGap: number; labelGap: number }): RulerMark[] {
  const perCm = (o.x1 - o.x0) / o.lengthCm
  if (!(perCm > 0) || !Number.isFinite(perCm)) return []
  const minor = STEPS.find((s) => s * perCm >= o.minGap) ?? 100
  const major = minor * (minor === 2 || minor === 20 ? 5 : minor === 5 || minor === 50 ? 2 : 5)
  const label = [major, major * 2, major * 5, major * 10].find((s) => s * perCm >= o.labelGap) ?? major * 10
  const out: RulerMark[] = []
  for (let cm = 0; o.x0 + cm * perCm <= o.width + 1e-9; cm += minor) {
    out.push({ cm, x: o.x0 + cm * perCm, kind: cm % major === 0 ? 'major' : 'minor', label: cm % label === 0 })
  }
  return out
}

/** Mức cân của chiếc cân đồng hồ (g): chiếc nhỏ nhất còn dư ít nhất 15% so với con cá. */
const CAPACITIES_G = [1000, 2000, 5000, 10_000, 20_000, 30_000, 50_000, 100_000, 200_000]
export function scaleCapacityG(weightG: number): number {
  return CAPACITIES_G.find((c) => c >= weightG * 1.15) ?? 200_000
}

/** Mặt cân quay 270°: kim ở −135° là 0, ở +135° là đầy mức cân. */
export const DIAL_SWEEP_DEG = 270
/** Góc kim (độ, 0 là thẳng đứng lên trên, dương là theo chiều kim đồng hồ) khi cân con cá nặng `weightG`. */
export function needleDeg(weightG: number, capacityG: number): number {
  const f = Math.min(1, Math.max(0, weightG / capacityG))
  return -DIAL_SWEEP_DEG / 2 + f * DIAL_SWEEP_DEG
}
