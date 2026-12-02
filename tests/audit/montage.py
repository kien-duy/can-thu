# Ghép ảnh chụp kiểm bố cục để xem nhanh: python3 tests/audit/montage.py <thư mục ui-audit> <thư mục ra> [màn,...]
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

src, out = Path(sys.argv[1]), Path(sys.argv[2])
only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
out.mkdir(parents=True, exist_ok=True)


def pages(d: Path, tag: str):
    files = [f for f in d.glob(f'{tag}*.png') if re.fullmatch(re.escape(tag) + r'(-\d+)?\.png', f.name)]
    return sorted(files, key=lambda f: int(m.group(1)) if (m := re.search(r'-(\d+)\.png$', f.name)) else 1)


def strip(imgs, scale, label):
    imgs = [Image.open(i).convert('RGB') for i in imgs]
    imgs = [i.resize((int(i.width * scale), int(i.height * scale))) for i in imgs]
    w = sum(i.width for i in imgs) + 8 * (len(imgs) - 1)
    h = max(i.height for i in imgs) + 18
    canvas = Image.new('RGB', (w, h), (255, 0, 255))
    x = 0
    for i in imgs:
        canvas.paste(i, (x, 18))
        x += i.width + 8
    ImageDraw.Draw(canvas).text((4, 3), label, fill=(0, 0, 0))
    return canvas


def stack(strips):
    w = max(s.width for s in strips)
    h = sum(s.height for s in strips) + 8 * (len(strips) - 1)
    c = Image.new('RGB', (w, h), (80, 80, 80))
    y = 0
    for s in strips:
        c.paste(s, (0, y))
        y += s.height + 8
    return c


for d in sorted(p for p in src.iterdir() if p.is_dir() and not p.name.startswith('_')):
    if only and not any(d.name.startswith(o) for o in only):
        continue
    for lang in ('vi', 'en'):
        phone = [s for s in (pages(d, f'360x740-{lang}'),) if s]
        if phone:
            stack([strip(phone[0][:4], 1.0, f'{d.name} 360 {lang}')]).save(out / f'{d.name}-360-{lang}.png')
        rest = []
        for tag, sc in ((f'390x844-{lang}', 0.6), (f'768x1024-{lang}', 0.5), (f'1280x800-{lang}', 0.5)):
            p = pages(d, tag)
            if p:
                rest.append(strip(p[:1], sc, f'{d.name} {tag}'))
        if rest:
            # một hàng: 390, 768, 1280 (trang đầu)
            imgs = rest
            w = sum(i.width for i in imgs) + 8 * (len(imgs) - 1)
            h = max(i.height for i in imgs)
            c = Image.new('RGB', (w, h), (80, 80, 80))
            x = 0
            for i in imgs:
                c.paste(i, (x, 0))
                x += i.width + 8
            c.save(out / f'{d.name}-big-{lang}.png')
