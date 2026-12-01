# Bóc quầng trắng ở mép ảnh đã tách nền (ảnh Gemini nền trắng hay để lại viền sáng quanh cá).
# Chỉ bóc điểm gần trắng nối với mép, tối đa N lớp (mặc định 8); cá màu trắng bạc (mương) nên dùng N nhỏ.
# Dùng: python3 scripts/fish-dehalo.py <vào.png> <ra.png> [N]   (cần Pillow, numpy)
import sys, numpy as np
from PIL import Image, ImageFilter
src, dst, layers = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 8
im = np.asarray(Image.open(src).convert('RGBA')).astype(np.int16)
rgb, a = im[..., :3], im[..., 3].copy()
mn, mx = rgb.min(-1), rgb.max(-1)
whiteish = (mn > 200) & (mx - mn < 30)
for _ in range(layers):
    solid = a > 0
    # điểm mép: còn hiện, có hàng xóm 4 phía trong suốt
    p = np.pad(solid, 1)
    edge = solid & ~(p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])
    kill = edge & whiteish
    if not kill.any(): break
    a[kill] = 0
# mép mềm 1 px
al = Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
out = np.dstack([rgb.astype(np.uint8), np.minimum(np.asarray(al), a).astype(np.uint8)])
Image.fromarray(out).save(dst)
