/**
 * Góc nhìn dọc (độ) của camera 3D theo tỉ lệ khung (rộng / cao). Màn ngang giữ 50°; điện thoại cầm dọc thì mở rộng
 * dần tới 66°, để bề ngang vẫn thấy cả phao lẫn ngọn cần (fov của three là góc dọc, khung hẹp thì góc ngang co rất nhanh).
 */
export function fovFor(aspect: number): number {
  if (!(aspect > 0) || aspect >= 1) return 50
  return Math.min(66, 50 + (1 - aspect) * 30)
}
