# lays the pictures of tools/loa-close.mjs side by side:  python tools/loa-close-sheet.py .shots/loa/gan
import glob, os, sys
from PIL import Image
d = sys.argv[1]
fire = sorted(f for f in glob.glob(d + '/lua-*.jpg'))
if fire:
    w = Image.new('RGB', (1500, 350 * ((len(fire) + 2) // 3)))
    for i, f in enumerate(fire):
        m = Image.open(f); m.thumbnail((500, 350)); w.paste(m, ((i % 3) * 500, (i // 3) * 350))
    w.save(d + '/tam-lua.png')
for n in ('lam', 'vac', 'be'):
    f = [f'{d}/{n}-{i}.jpg' for i in range(8)]
    if all(map(os.path.exists, f)):
        w = Image.new('RGB', (1600, 800))
        for i, q in enumerate(f): w.paste(Image.open(q), ((i % 4) * 400, (i // 4) * 400))
        w.save(f'{d}/tam-{n}.png')
