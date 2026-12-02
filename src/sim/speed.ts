/**
 * Tốc độ game (chủ dự án chốt 2026-12-02: giờ thật thấy chậm quá). Một chỗ duy nhất; mọi chỗ khác suy ra từ đây.
 *
 * Nhanh gấp GAME_SPEED: mọi thứ người chơi phải chờ (cá tới rỉa, các đợt rỉa, mồi trên lưỡi rã, ổ đáy và cột lửng
 * nhạt dần, cá đớp mồi rơi, sinh vật ghé, đồ ăn uống ở quán), và vé hồ dịch vụ ("1 giờ" vé = GAME_HOUR_MS thật).
 * Theo giờ thật, không đổi: giờ trong ngày (cá ăn theo giờ, nhiệt độ nước theo giờ, ngày đêm), thời tiết, hàng xóm
 * đổi chỗ, nhiệm vụ ngày, lịch. Cửa sổ giật và trận kéo cá cũng theo giờ thật (là phản xạ, không phải chờ).
 */
export const GAME_SPEED = 2

/** cfg.timeScale mặc định: thời gian chờ trong sim (tính theo giờ game) nhân số này ra ms thật. */
export const TIME_SCALE = 1 / GAME_SPEED

/** Một giờ game (một giờ vé, ...) dài ngần này ms thật. */
export const GAME_HOUR_MS = 3_600_000 / GAME_SPEED

/** Vé `hours` giờ game kéo dài bao lâu (ms thật). */
export const ticketMs = (hours: number) => hours * GAME_HOUR_MS
