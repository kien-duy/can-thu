/**
 * Ảnh cá thật cho thẻ "Câu được!" và Sổ tay: ảnh đã tách nền, khung 2:1 trong suốt, đầu quay trái (public/fish).
 * Nguồn và giấy phép từng ảnh: ASSETS.md. Đường dẫn viết đủ từng file để service worker thấy tên file trong bundle
 * và lưu sẵn (src/pwa/precache.ts), chơi được khi mất mạng.
 */
export const FISH_PHOTOS: Record<string, string> = {
  ro_phi_den: '/fish/ro_phi_den.webp',
  dieu_hong: '/fish/dieu_hong.webp',
  chep: '/fish/chep.webp',
  diec: '/fish/diec.webp',
  tram_co: '/fish/tram_co.webp',
  me_hoa: '/fish/me_hoa.webp',
  troi: '/fish/troi.webp',
  chim_trang: '/fish/chim_trang.webp',
  muong: '/fish/muong.webp',
  ro_dong: '/fish/ro_dong.webp',
  chay_mat_do: '/fish/chay_mat_do.webp',
  nganh: '/fish/nganh.webp',
  lang: '/fish/lang.webp',
  tram_den: '/fish/tram_den.webp',
  me_trang: '/fish/me_trang.webp',
  loc: '/fish/loc.webp',
  tre: '/fish/tre.webp',
  chep_koi: '/fish/chep_koi.webp',
  ro_phi_bach_tang: '/fish/ro_phi_bach_tang.webp',
  chinh_hoa: '/fish/chinh_hoa.webp',
  bong: '/fish/bong.webp',
  lang_cham: '/fish/lang_cham.webp',
  anh_vu: '/fish/anh_vu.webp',
  chien: '/fish/chien.webp',
  hoi_van: '/fish/hoi_van.webp',
  chep_kinh: '/fish/chep_kinh.webp',
  tam: '/fish/tam.webp',
  hong_vy: '/fish/hong_vy.webp',
  tra: '/fish/tra.webp',
  me_vinh: '/fish/me_vinh.webp',
  tai_tuong: '/fish/tai_tuong.webp',
  hai_tuong: '/fish/hai_tuong.webp',
  piraiba: '/fish/piraiba.webp',
  ngan_long: '/fish/ngan_long.webp',
  hoang_de: '/fish/hoang_de.webp',
  piranha: '/fish/piranha.webp',
  ma_ca_rong: '/fish/ma_ca_rong.webp',
  tambaqui: '/fish/tambaqui.webp',
  duoi_motoro: '/fish/duoi_motoro.webp',
  jau: '/fish/jau.webp',
  dourada: '/fish/dourada.webp',
  surubim: '/fish/surubim.webp',
  ro_song_nile: '/fish/ro_song_nile.webp',
}

/**
 * Mõm và chóp đuôi nằm ở đâu trên bề ngang ảnh (0–1), để thước trên thẻ tiêu bản đặt số 0 ở mõm và vạch chiều dài
 * ở đuôi. Đo bằng khung bao phần không trong suốt (alpha > 40) của từng file ở public/fish, 2026-12-01. Phần lớn ảnh
 * cá chạm lề 3% hai bên; cá thân cao (rô phi, điêu hồng, chim trắng) chạm lề trên dưới nên hẹp hơn. Đổi ảnh thì đo lại.
 */
const SPAN_DEFAULT = { x0: 0.03, x1: 0.97 }
export const FISH_SPAN: Record<string, { x0: number; x1: number }> = {
  ro_phi_den: { x0: 0.056, x1: 0.942 },
  dieu_hong: { x0: 0.055, x1: 0.942 },
  chim_trang: { x0: 0.08, x1: 0.92 },
  tai_tuong: { x0: 0.036, x1: 0.961 },
  // râu dài chĩa ra trước mõm: đo mõm ở cột đầu tiên dày quá 6 px (2026-12-05)
  surubim: { x0: 0.095, x1: 0.969 },
}
export const fishSpan = (speciesId: string): { x0: number; x1: number } => FISH_SPAN[speciesId] ?? SPAN_DEFAULT
