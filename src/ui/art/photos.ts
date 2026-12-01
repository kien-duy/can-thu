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
}
