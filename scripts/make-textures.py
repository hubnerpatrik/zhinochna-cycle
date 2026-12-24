"""Bakes the garden's paint and paper textures (styles/spring/textures/*.webp).

Everything is procedural (seeded noise, dots and strokes), so the textures are our own art.
They are baked once because live SVG filters and blend modes made animations stutter.
Run: python3 scripts/make-textures.py   (needs numpy and Pillow)
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'styles', 'spring', 'textures')
INK = (23, 19, 28)
SNOW = (255, 253, 248)
rng = np.random.default_rng(20261222)
# Overall strength of every texture (Patrik 2026-12-22: 10 % less rough than the first round).
STRENGTH = 0.9


def tile_noise(size, sx, sy):
    """Seamless noise: white noise low-passed in the frequency domain (sx, sy = blur in px)."""
    n = rng.standard_normal((size, size))
    fy = np.fft.fftfreq(size)[:, None]
    fx = np.fft.fftfreq(size)[None, :]
    k = np.exp(-2 * (math.pi ** 2) * ((fx * sx) ** 2 + (fy * sy) ** 2))
    out = np.real(np.fft.ifft2(np.fft.fft2(n) * k))
    return (out - out.mean()) / (out.std() + 1e-9)


def layer(size):
    return Image.new('L', (size, size), 0)


def wrap_draw(size, draw_fn):
    """Draws on a 3x canvas and folds it back, so strokes cross the tile edge seamlessly."""
    big = Image.new('L', (size * 3, size * 3), 0)
    draw_fn(ImageDraw.Draw(big), size)
    a = np.asarray(big, dtype=np.float32)
    out = np.zeros((size, size), np.float32)
    for i in range(3):
        for j in range(3):
            out = np.maximum(out, a[i * size:(i + 1) * size, j * size:(j + 1) * size])
    return out / 255


def rgba(ink_alpha, snow_alpha):
    """One RGBA image from an ink alpha map and a snow alpha map (snow wins where both)."""
    h, w = ink_alpha.shape
    snow_alpha = np.clip(snow_alpha, 0, 1)
    ink_alpha = np.clip(ink_alpha, 0, 1) * (1 - snow_alpha)
    a = np.clip(ink_alpha + snow_alpha, 0, 1)
    wsn = np.divide(snow_alpha, a, out=np.zeros_like(a), where=a > 0)
    img = np.zeros((h, w, 4), np.uint8)
    for c in range(3):
        img[..., c] = (INK[c] * (1 - wsn) + SNOW[c] * wsn).astype(np.uint8)
    img[..., 3] = (a * STRENGTH * 255).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')


def scratches(d, size, count, length, width, angle, spread, value):
    for _ in range(count):
        x, y = rng.uniform(size, 2 * size, 2)
        ang = math.radians(angle + rng.normal(0, spread))
        ln = rng.uniform(*length)
        pts = []
        for k in range(8):
            t = k / 7
            pts.append((x + math.cos(ang) * ln * t + rng.normal(0, 0.6), y + math.sin(ang) * ln * t + rng.normal(0, 0.6)))
        d.line(pts, fill=int(value * rng.uniform(0.5, 1)), width=width)


def spatter(d, size, cx, cy, count, radius, rmax, value):
    for _ in range(count):
        dist = abs(rng.normal(0, radius))
        a = rng.uniform(0, 2 * math.pi)
        r = max(0.6, rmax * rng.power(0.25) * (1 - min(dist / (radius * 3), 0.9)))
        x, y = cx + math.cos(a) * dist, cy + math.sin(a) * dist
        d.ellipse((x - r, y - r, x + r, y + r), fill=value)
        if r > 2.5 and rng.random() < 0.35:  # a flung drop leaves a tail
            tl = r * rng.uniform(2, 5)
            d.line((x, y, x + math.cos(a) * tl, y + math.sin(a) * tl), fill=value, width=max(1, int(r * 0.6)))


def smooth_step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def paint_tile(size=512):
    """Dry-brush body for paint blots: crisp-edged streaks of thin and thick paint, bristle gaps."""
    streak = tile_noise(size, size / 9, 1.6)  # long horizontal streaks
    broad = tile_noise(size, size / 4, 10)
    mott = tile_noise(size, 30, 22)
    field = 0.45 * streak + 0.35 * broad + 0.45 * mott
    # crisp edges: paint is either thinned (lighter) or doubled up (darker), with a hard border
    light = smooth_step(0.75, 0.82, field) * 0.20 + smooth_step(1.25, 1.3, field) * 0.16
    dark = smooth_step(-0.9, -0.97, field) * 0.16 + smooth_step(-1.4, -1.45, field) * 0.12
    gaps = tile_noise(size, size / 8, 0.7)
    gaps = smooth_step(1.9, 2.05, gaps) * smooth_step(0.1, 0.3, field)
    snow = np.clip(light + 0.6 * gaps, 0, 0.75)
    pores = (rng.random((size, size)) > 0.997).astype(np.float32)
    pores = np.asarray(Image.fromarray((pores * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), np.float32) / 255
    ink = np.clip(dark + 0.16 * pores, 0, 0.5)
    return rgba(ink, snow)


def ink_tile(size=512):
    """Ink slab body (bars, ink buttons, chart dock): long, low-contrast dry-brush drags and a soft
    mottle, slightly lighter than the ink. Tonal only, no pale streaks (Patrik 2026-12-24: the
    pale scratch streaks of paint.webp looked odd on the black bars). Own seed: re-baking it
    leaves the other textures unchanged."""
    r = np.random.default_rng(20261224)

    def power_noise(beta, stretch):
        fy = np.fft.fftfreq(size)[:, None]
        fx = np.fft.fftfreq(size)[None, :] * stretch
        f = np.sqrt(fx ** 2 + fy ** 2)
        f[0, 0] = 1
        spectrum = (r.standard_normal((size, size)) + 1j * r.standard_normal((size, size))) / f ** beta
        spectrum[0, 0] = 0
        n = np.real(np.fft.ifft2(spectrum))
        return (n - n.mean()) / n.std()

    drags = power_noise(1.4, 6.0)  # stretched along x: brush drags
    mottle = power_noise(1.8, 1.0)
    alpha = np.clip((drags - 0.2) * 26, 0, 48) + np.clip(mottle * 10 + 8, 0, 20)
    img = np.zeros((size, size, 4), np.uint8)
    img[..., :3] = (70, 60, 68)
    img[..., 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')


def grit_tile(size=512):
    """Paper grit for panels and the meadow: speckle, fibres, scuffs; plain alpha, no blend mode."""
    mott = tile_noise(size, 40, 40)
    fine = tile_noise(size, 0.7, 0.7)
    ink = np.clip(fine - 2.2, 0, None) * 0.28 + np.clip(-mott - 0.8, 0, None) * 0.05
    speck = (rng.random((size, size)) > 0.9975).astype(np.float32) * rng.uniform(0.25, 0.7, (size, size))
    ink += speck
    fib = wrap_draw(size, lambda d, s: scratches(d, s, 60, (6, 34), 1, rng.uniform(0, 180), 90, 255))
    ink += fib * 0.10
    scuff = wrap_draw(size, lambda d, s: scratches(d, s, 22, (30, 140), 1, -18, 8, 255))
    snow = scuff * 0.55 + np.clip(mott - 1.2, 0, None) * 0.18
    return rgba(np.clip(ink, 0, 0.75), snow)


def grunge_sheet(w=1600, h=1000):
    """One stretched overlay for the meadow: distressed plaster stains, dry drags and ink spatter."""
    side = max(w, h)
    def grab(n):
        return np.asarray(Image.fromarray(((np.clip(n, -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 6 - 3
    fbm = grab(0.6 * tile_noise(1024, 70, 70) + 0.3 * tile_noise(1024, 14, 14) + 0.15 * tile_noise(1024, 3, 3))
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.clip(np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2)) - 0.45, 0, None)
    # crisp-edged stains, heavier towards the edges like a worn printed wall
    # Stains stay faint (broad grey patches read as fog on the pale sky); the wear comes from crisp
    # chips instead: small flecks of knocked-off paint, clustered where the coarse noise is high.
    ink = smooth_step(0.6 - edge * 0.7, 0.65 - edge * 0.7, fbm) * 0.02 + smooth_step(1.05 - edge, 1.1 - edge, fbm) * 0.03
    chip_noise = grab(tile_noise(1024, 1.2, 1.2))
    ink += smooth_step(2.45, 2.55, chip_noise) * smooth_step(0.2, 0.6, fbm + edge) * 0.42
    snow = smooth_step(-0.85, -0.9, fbm) * 0.30
    # dry-brush drags: anisotropic noise, thresholded, laid on a -24 degree diagonal
    drag_tile = tile_noise(1024, 160, 3)
    drag = Image.fromarray((smooth_step(1.55, 1.65, drag_tile) * 255).astype(np.uint8)).resize((side * 2, side * 2), Image.BICUBIC)
    drag = drag.rotate(24, resample=Image.BICUBIC).crop((side - w // 2, side - h // 2, side - w // 2 + w, side - h // 2 + h))
    dr = np.asarray(drag, np.float32) / 255
    img = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(img)
    for _ in range(16):  # hairline scratches
        x0, y0 = rng.uniform(0, w), rng.uniform(0, h)
        ang = math.radians(rng.uniform(0, 180))
        ln = rng.uniform(40, 260)
        d.line((x0, y0, x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln), fill=int(rng.uniform(40, 110)), width=1)
    for cx, cy, n in ((0.985, 0.5, 200), (0.95, 0.93, 300), (0.03, 0.96, 200), (0.58, 0.015, 90)):
        spatter(d, side, cx * w, cy * h, n, side * 0.07, 5.5, 255)
    marks = np.asarray(img, np.float32) / 255
    ink = np.clip(ink + dr * 0.07 + marks * 0.55, 0, 0.8)
    return rgba(ink, snow * (1 - marks))


def sheet_paper(w=1200, h=900):
    """Worn paper for dialogs and popovers (stretched to the box): faint stains, darker worn
    edges, grit, and a little spatter in two corners; the middle stays clean for text."""
    def grab(n):
        return np.asarray(Image.fromarray(((np.clip(n, -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 6 - 3
    fbm = grab(0.6 * tile_noise(1024, 60, 60) + 0.3 * tile_noise(1024, 12, 12) + 0.15 * tile_noise(1024, 3, 3))
    yy, xx = np.mgrid[0:h, 0:w]
    # distance to the nearest edge, 0 at the edge, 1 from 9 % inwards
    border = np.minimum(np.minimum(xx, w - 1 - xx) / (w * 0.09), np.minimum(yy, h - 1 - yy) / (h * 0.09))
    worn = np.clip(1 - border, 0, 1) ** 2
    ink = smooth_step(0.7, 0.75, fbm) * 0.035 + worn * smooth_step(-0.3, 0.2, fbm) * 0.16
    snow = smooth_step(-0.9, -0.95, fbm) * 0.5
    fine = np.asarray(Image.fromarray(((np.clip(tile_noise(1024, 0.8, 0.8), -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w, h)), np.float32) / 255 * 6 - 3
    ink += np.clip(fine - 2.3, 0, None) * 0.2
    speck = (rng.random((h, w)) > 0.9985).astype(np.float32) * rng.uniform(0.2, 0.55, (h, w))
    img = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(img)
    for _ in range(10):  # scuffs
        x0, y0 = rng.uniform(0, w), rng.uniform(0, h)
        ang = math.radians(rng.normal(-20, 10))
        ln = rng.uniform(30, 160)
        d.line((x0, y0, x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln), fill=255, width=1)
    scuff = np.asarray(img, np.float32) / 255
    sp = Image.new('L', (w, h), 0)
    spatter(ImageDraw.Draw(sp), max(w, h), w * 0.97, h * 0.05, 70, w * 0.05, 4, 255)
    spatter(ImageDraw.Draw(sp), max(w, h), w * 0.03, h * 0.96, 50, w * 0.04, 3.5, 255)
    spa = np.asarray(sp, np.float32) / 255
    ink = np.clip(ink + speck + spa * 0.5, 0, 0.7)
    return rgba(ink, np.clip(snow + scuff * 0.6, 0, 0.8) * (1 - spa))


def night_wall(w=1600, h=1000):
    """The dark look's wall (Patrik 2026-12-24, Metaphor's night): the black stage shows through,
    worn with pale scraped patches and dry-brush drags on a -24 degree diagonal, deeper ink stains,
    and pale spatter in the corners. Stretched over the meadow like grunge.webp. Own seed: baking
    it leaves the other textures unchanged."""
    r = np.random.default_rng(20261225)
    side = max(w, h)

    def noise(size, sx, sy):
        n = r.standard_normal((size, size))
        fy = np.fft.fftfreq(size)[:, None]
        fx = np.fft.fftfreq(size)[None, :]
        k = np.exp(-2 * (math.pi ** 2) * ((fx * sx) ** 2 + (fy * sy) ** 2))
        out = np.real(np.fft.ifft2(np.fft.fft2(n) * k))
        return (out - out.mean()) / (out.std() + 1e-9)

    def grab(n):
        return np.asarray(Image.fromarray(((np.clip(n, -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 6 - 3

    fbm = grab(0.6 * noise(1024, 80, 80) + 0.3 * noise(1024, 16, 16) + 0.15 * noise(1024, 3, 3))
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.clip(np.hypot((xx - w / 2) / (w / 2), (yy - h / 2) / (h / 2)) - 0.4, 0, None)
    # scraped plaster: soft pale clouds, stronger towards the edges, with crisp chips inside
    snow = smooth_step(0.5, 1.6, fbm + edge * 0.8) * 0.10
    chips = grab(noise(1024, 1.3, 1.3))
    snow += smooth_step(2.35, 2.5, chips) * smooth_step(0.0, 0.8, fbm + edge) * 0.30
    # dry-brush drags on the menu's diagonal
    drag_tile = noise(1024, 170, 3)
    drag = Image.fromarray((smooth_step(1.35, 1.6, drag_tile) * 255).astype(np.uint8)).resize((side * 2, side * 2), Image.BICUBIC)
    drag = drag.rotate(24, resample=Image.BICUBIC).crop((side - w // 2, side - h // 2, side - w // 2 + w, side - h // 2 + h))
    dr = np.asarray(drag, np.float32) / 255
    snow += dr * smooth_step(-0.4, 0.6, fbm) * 0.11
    ink = smooth_step(-0.6, -1.4, fbm) * 0.55
    img = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(img)
    for cx, cy, n in ((0.985, 0.5, 160), (0.95, 0.93, 240), (0.03, 0.96, 180), (0.58, 0.015, 80)):
        spatter(d, side, cx * w, cy * h, n, side * 0.07, 5, 255)
    marks = np.asarray(img, np.float32) / 255
    snow = np.clip(snow + marks * 0.32, 0, 0.6)
    return rgba(ink * (1 - marks), snow)


def night_mass(w=1400, h=1000):
    """Alpha mask of one big scraped paint mass (white, alpha only), coloured in CSS with mask-image:
    palette-knife strokes of thin and loaded paint, dark scrapes that let the black wall through,
    and a ragged, dragged edge. Own seed: baking it leaves the other textures unchanged."""
    r = np.random.default_rng(20261226)

    def noise(size, sx, sy):
        n = r.standard_normal((size, size))
        fy = np.fft.fftfreq(size)[:, None]
        fx = np.fft.fftfreq(size)[None, :]
        k = np.exp(-2 * (math.pi ** 2) * ((fx * sx) ** 2 + (fy * sy) ** 2))
        out = np.real(np.fft.ifft2(np.fft.fft2(n) * k))
        return (out - out.mean()) / (out.std() + 1e-9)

    def grab(n):
        return np.asarray(Image.fromarray(((np.clip(n, -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 * 6 - 3

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # envelope: an ellipse, its rim broken up by coarse noise and dragged along a -24 degree diagonal
    nx, ny = (xx - w / 2) / (w * 0.5), (yy - h / 2) / (h * 0.5)
    ang = math.radians(-24)
    u = nx * math.cos(ang) - ny * math.sin(ang)
    v = nx * math.sin(ang) + ny * math.cos(ang)
    dist = np.hypot(u / 1.0, v / 0.78)
    coarse = grab(0.7 * noise(1024, 60, 60) + 0.35 * noise(1024, 14, 14))
    drag_tile = noise(1024, 90, 2.5)
    drag = Image.fromarray(((np.clip(drag_tile, -3, 3) + 3) / 6 * 255).astype(np.uint8)).resize((w * 2, w * 2), Image.BICUBIC)
    drag = drag.rotate(24, resample=Image.BICUBIC).crop((w - w // 2, w - h // 2, w - w // 2 + w, w - h // 2 + h))
    drag = np.asarray(drag, np.float32) / 255 * 6 - 3
    edge_field = dist + coarse * 0.16 + drag * 0.07
    env = smooth_step(0.965, 0.94, edge_field)
    # body: palette-knife strokes, each a slanted quad of one value
    body = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(body)
    for _ in range(900):
        cx, cy = r.uniform(0, w), r.uniform(0, h)
        a = math.radians(r.normal(-24, 28) if r.random() < 0.75 else r.uniform(0, 180))
        ln = r.uniform(40, 260) * (1.6 if r.random() < 0.15 else 1)
        wd = r.uniform(10, 70)
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        skew = r.uniform(-0.4, 0.4) * wd
        pts = [
            (cx - ca * ln / 2 - px * wd / 2, cy - sa * ln / 2 - py * wd / 2),
            (cx + ca * ln / 2 - px * wd / 2 + ca * skew, cy + sa * ln / 2 - py * wd / 2 + sa * skew),
            (cx + ca * ln / 2 + px * wd / 2, cy + sa * ln / 2 + py * wd / 2),
            (cx - ca * ln / 2 + px * wd / 2 + ca * skew, cy - sa * ln / 2 + py * wd / 2 + sa * skew),
        ]
        d.polygon(pts, fill=int(r.choice([60, 150, 185, 210, 235, 255], p=[0.14, 0.14, 0.2, 0.2, 0.17, 0.15])))
    body = np.asarray(body.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
    base = 0.55 + 0.25 * smooth_step(-1, 1, grab(noise(1024, 30, 30)))
    paint = np.where(body > 0, body, base)
    # streaks inside the strokes: bristle drag
    streak = grab(noise(1024, 40, 1.2))
    streak_img = Image.fromarray(((np.clip(streak, -3, 3) + 3) / 6 * 255).astype(np.uint8)).rotate(24, resample=Image.BICUBIC, expand=False)
    st = np.asarray(streak_img, np.float32) / 255 * 6 - 3
    paint = paint * (1 - 0.25 * smooth_step(0.8, 1.6, st)) + 0.12 * smooth_step(1.4, 2.0, -st)
    # scrapes: dark gouges where the knife lifted the paint off
    sc = Image.new('L', (w, h), 0)
    ds = ImageDraw.Draw(sc)
    for _ in range(110):
        cx, cy = r.uniform(0, w), r.uniform(0, h)
        a = math.radians(r.normal(-24, 35))
        ln = r.uniform(10, 120)
        pts = [(cx + math.cos(a) * ln * t + r.normal(0, 1.2), cy + math.sin(a) * ln * t + r.normal(0, 1.2)) for t in np.linspace(0, 1, 6)]
        ds.line(pts, fill=int(r.uniform(120, 220)), width=int(r.uniform(1, 4)))
    sc = np.asarray(sc, np.float32) / 255
    hn = Image.fromarray(((np.clip(noise(1024, 26, 3), -3, 3) + 3) / 6 * 255).astype(np.uint8)).rotate(24, resample=Image.BICUBIC).resize((w, h), Image.BICUBIC)
    holes = smooth_step(1.75, 1.95, np.asarray(hn, np.float32) / 255 * 6 - 3)
    paint = paint * (1 - 0.85 * sc) * (1 - 0.9 * holes)
    # chips and flecks just outside the rim
    fl = Image.new('L', (w, h), 0)
    df = ImageDraw.Draw(fl)
    for _ in range(160):
        t = r.uniform(0, 2 * math.pi)
        rr = r.uniform(0.9, 1.12)
        x = w / 2 + math.cos(t) * rr * w * 0.5 * 0.95
        y = h / 2 + math.sin(t) * rr * h * 0.5 * 0.78
        s = r.uniform(1, 5) if r.random() < 0.9 else r.uniform(6, 14)
        df.ellipse((x - s, y - s, x + s, y + s), fill=int(r.uniform(140, 255)))
    fl = np.asarray(fl, np.float32) / 255 * (1 - env)
    alpha = np.clip(paint * env + fl, 0, 1)
    img = np.zeros((h, w, 4), np.uint8)
    img[..., :3] = 255
    img[..., 3] = (alpha * 255).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    paint_tile().save(os.path.join(OUT, 'paint.webp'), 'WEBP', quality=80, method=6)
    ink_tile().save(os.path.join(OUT, 'ink.webp'), 'WEBP', quality=90, method=6)
    grit_tile().save(os.path.join(OUT, 'grit.webp'), 'WEBP', quality=80, method=6)
    grunge_sheet().save(os.path.join(OUT, 'grunge.webp'), 'WEBP', quality=72, method=6)
    sheet_paper().save(os.path.join(OUT, 'sheet.webp'), 'WEBP', quality=76, method=6)
    night_wall(1200, 750).save(os.path.join(OUT, 'night.webp'), 'WEBP', quality=58, method=6)
    night_mass(1200, 860).save(os.path.join(OUT, 'mass.webp'), 'WEBP', quality=70, method=6)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))
