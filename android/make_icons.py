"""Draw the app icon and splash: an inked globe on map paper with a red route and pin.
Run from the repo root: python3 android/make_icons.py"""
import math, pathlib
from PIL import Image, ImageDraw

RES = pathlib.Path(__file__).parent / 'app/src/main/res'
PAPER, SHEET, INK, RED = (235, 219, 178), (242, 230, 200), (58, 42, 24), (156, 59, 42)

def mark(size, radius_frac, bg=None):
    """Globe mark centred on a square canvas; radius as a fraction of the canvas."""
    S = size * 4                                     # draw large, then downsample for clean edges
    im = Image.new('RGBA', (S, S), bg + (255,) if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = cy = S / 2; R = S * radius_frac; w = max(2, int(S * 0.012))
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=SHEET + (255,), outline=INK + (255,), width=w * 2)
    thin = max(1, int(w * 0.8))
    for k in (0.35, 0.72):                           # meridians
        d.ellipse([cx - R * k, cy - R, cx + R * k, cy + R], outline=INK + (150,), width=thin)
    d.line([cx, cy - R, cx, cy + R], fill=INK + (150,), width=thin)
    for lat in (-50, -20, 20, 50):                   # parallels
        y = cy + R * math.sin(math.radians(lat)); half = R * math.cos(math.radians(lat))
        d.line([cx - half, y, cx + half, y], fill=INK + (120,), width=thin)
    d.line([cx - R, cy, cx + R, cy], fill=INK + (170,), width=thin)
    # a dashed red route arcing over the globe, from a dot to a pin
    a = (cx - R * 0.62, cy + R * 0.30); b = (cx + R * 0.50, cy - R * 0.28); c = (cx - R * 0.05, cy - R * 0.75)
    pts = [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]) for t in [i / 60 for i in range(61)]]
    for i in range(0, 60, 4):
        d.line(pts[i:i + 3], fill=RED + (255,), width=int(w * 1.6))
    r0 = w * 2.2; d.ellipse([a[0] - r0, a[1] - r0, a[0] + r0, a[1] + r0], fill=RED + (255,))
    pr = w * 3.6                                     # pin head and point
    d.polygon([(b[0] - pr * 0.8, b[1] - pr * 0.6), (b[0] + pr * 0.8, b[1] - pr * 0.6), (b[0], b[1] + pr * 1.4)], fill=RED + (255,))
    d.ellipse([b[0] - pr, b[1] - pr * 2.2, b[0] + pr, b[1] - pr * 0.2], fill=RED + (255,))
    d.ellipse([b[0] - pr * 0.38, b[1] - pr * 1.58, b[0] + pr * 0.38, b[1] - pr * 0.82], fill=SHEET + (255,))
    return im.resize((size, size), Image.LANCZOS)

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for name, k in DENS.items():
    folder = RES / f'mipmap-{name}'
    n = int(48 * k)
    sq = mark(n, 0.40, PAPER); sq.save(folder / 'ic_launcher.png')
    rd = Image.new('RGBA', (n, n)); m = Image.new('L', (n, n)); ImageDraw.Draw(m).ellipse([0, 0, n - 1, n - 1], fill=255)
    rd.paste(sq, (0, 0), m); rd.save(folder / 'ic_launcher_round.png')
    mark(int(108 * k), 0.27).save(folder / 'ic_launcher_foreground.png')   # adaptive: inside the 72dp safe zone
(RES / 'values/ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#EBDBB2</color>\n</resources>\n')

for f in RES.glob('drawable*/splash.png'):
    w, h = Image.open(f).size
    im = Image.new('RGB', (w, h), PAPER)
    m = mark(int(min(w, h) * 0.42), 0.48)
    im.paste(m, ((w - m.width) // 2, (h - m.height) // 2), m)
    im.save(f)
print('icons and splash written')
