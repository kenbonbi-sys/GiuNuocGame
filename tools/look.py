"""How far apart two folders of pictures from look.mjs are, and a sheet with old, new and the difference (x8)."""
import sys, os
import numpy as np
from PIL import Image

old, new = sys.argv[1], sys.argv[2]
rows = []
for f in sorted(os.listdir(new)):
    if not f.endswith('.png') or f.startswith('_') or not os.path.exists(f'{old}/{f}'): continue
    a, b = (Image.open(f'{d}/{f}').convert('RGB') for d in (old, new))
    if a.size != b.size: b = b.resize(a.size, Image.BICUBIC)
    A, B = np.asarray(a, np.float32), np.asarray(b, np.float32)
    d = np.abs(A - B); mse = float(((A - B) ** 2).mean())
    print(f'{f:24s} mean difference {d.mean():6.3f} of 255   PSNR {99 if mse < 1e-6 else 10 * np.log10(65025 / mse):5.1f} dB   pixels off by more than 24: {100 * float((d.max(2) > 24).mean()):.2f}%')
    diff = Image.fromarray(np.clip(d * 8, 0, 255).astype(np.uint8))
    h = 360; w = round(a.width * h / a.height); s = Image.new('RGB', (w * 3 + 8, h))
    for i, im in enumerate((a, b, diff)): s.paste(im.resize((w, h), Image.LANCZOS), (i * (w + 4), 0))
    rows.append(s)
if rows:
    s = Image.new('RGB', (max(r.width for r in rows), sum(r.height + 4 for r in rows)))
    y = 0
    for r in rows: s.paste(r, (0, y)); y += r.height + 4
    s.save(f'{new}/_so-sanh.png')
