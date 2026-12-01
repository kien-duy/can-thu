# Đóng gói ảnh cá đã tách nền (PNG trong suốt) thành ảnh dùng trong game: khung 2:1 trong suốt (như viewBox 200x100
# của hình SVG cũ), cá căn giữa, chừa lề 3%, WebP có kênh alpha.
# Dùng: python3 scripts/fish-webp.py <thư mục PNG> public/fish [rộng=640]   (cần Pillow)
import sys, os, glob
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
W = int(sys.argv[3]) if len(sys.argv) > 3 else 640
H = W // 2
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    im = Image.open(f).convert('RGBA')
    im = im.crop(im.getchannel('A').getbbox())  # bỏ lề trong suốt sẵn có
    s = min(W * 0.94 / im.width, H * 0.94 / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(im, ((W - im.width) // 2, (H - im.height) // 2))
    name = os.path.splitext(os.path.basename(f))[0] + '.webp'
    out.save(os.path.join(dst, name), 'WEBP', quality=82, method=6, exact=False)
    print(f'{name}: {os.path.getsize(os.path.join(dst, name)) // 1024} KB')
