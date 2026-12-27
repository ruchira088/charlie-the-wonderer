"""Real-surface materials. Floor tile, wall tile and benchtop are straightened out of the listing photos; the rest are CC0 scans
from Poly Haven, colour-matched to the photos. Run from the project root:
  uv run --with numpy --with pillow --with scipy python tools/materials.py <listing photo dir> <poly haven dir>"""

import numpy as np, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc, zoom
from concurrent.futures import ProcessPoolExecutor

L, P = sys.argv[1:3] if len(sys.argv) > 2 else ("", "")
O = "public/tex/"
load = lambda p, n=0: (
    np.asarray((lambda i: i.resize((n, n), Image.LANCZOS) if n else i)(Image.open(p).convert("RGB"))).astype("f4") / 255
)
scan = lambda i, k, n=0: load(f"{P}/{i}/{k}.jpg", n)
lum = lambda c: c @ np.array([0.3, 0.59, 0.11], "f4")


def blur(a, s):
    return (
        np.stack([gf(a[..., i], s, mode="wrap") for i in range(a.shape[2])], -1)
        if a.ndim == 3
        else gf(a, s, mode="wrap")
    )


def put(a, name, q=92):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype("uint8")).save(O + name + ".jpg", quality=q, subsampling=0)


def nor(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def mean_to(c, t):
    """scale in linear light so the average colour is t (sRGB)"""
    l = c**2.2
    return np.clip(l * (np.array(t) ** 2.2) / l.mean((0, 1)), 0, 1) ** (1 / 2.2)


def grey(c, t=0.86, k=1.0):
    g = lum(c)
    g = (g / g.mean() - 1) * k + 1
    return np.repeat(np.clip(g * t, 0, 1)[..., None], 3, -1)


def rectify(im, q, n=512, inset=0.018):
    """perspective-correct a quad (tl,tr,br,bl)"""
    s = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float)
    A = []
    b = []
    for (u, v), (x, y) in zip(s, q):
        A += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]
        b += [x, y]
    h = np.append(np.linalg.solve(np.array(A, float), np.array(b, float)), 1).reshape(3, 3)
    t = np.linspace(inset, 1 - inset, n)
    U, V = np.meshgrid(t, t)
    w = h[2, 0] * U + h[2, 1] * V + 1
    X = (h[0, 0] * U + h[0, 1] * V + h[0, 2]) / w
    Y = (h[1, 0] * U + h[1, 1] * V + h[1, 2]) / w
    return np.stack([mc(im[..., c], [Y, X], order=3, mode="nearest") for c in range(3)], -1)


def tiles(name, src, mean, grout, rough, contrast, detail):
    """lay the photographed tiles out as a 4x4 sheet with fresh grout, even lighting and scanned fine grain"""
    n = 512
    r = np.random.default_rng(5)
    out = np.zeros((2048, 2048, 3), "f4")
    H = np.zeros((2048, 2048), "f4")
    T = []
    for t in src:
        l = t / np.maximum(np.stack([gf(t[..., c], 150, mode="nearest") for c in range(3)], -1), 0.02)
        l = (l - 1) * contrast + 1
        T.append(l)
    order = [r.permutation(len(T)) for _ in range(4)]
    d = lum(scan(detail, "d", 2048))
    d = d - gf(d, 6, mode="wrap")
    d /= d.std()
    for i in range(4):
        for j in range(4):
            t = T[order[i][j % len(T)]]
            k = r.integers(4)
            t = t[::-1, ::-1] if k & 1 else t
            t = t[:, ::-1] if k & 2 else t
            y, x = np.mgrid[0:n, 0:n] + 0.5
            e = np.minimum.reduce([x, n - x, y, n - y])
            g = np.clip((e - 1.6) / 1.6, 0, 1)[..., None]
            c = t * np.array(mean) * (1 + r.normal() * 0.022)
            out[i * n : i * n + n, j * n : j * n + n] = c * g + np.array(grout) * (1 - g)
            H[i * n : i * n + n, j * n : j * n + n] = np.clip((e - 1) / 3, 0, 1) * 1.6 + (lum(t) - 1) * 1.5
    m = np.clip((H - 1.2) * 5, 0, 1)
    out *= (1 + 0.028 * d * m)[..., None]
    put(out, name)
    put(nor(H + d * 0.05, 1.1), name + "_n")
    put(
        np.repeat(
            (rough + (1 - m) * 0.4 + (1 - lum(out) / np.mean(mean)).clip(-0.3, 0.3) * 0.18 + d * 0.012)[..., None],
            3,
            -1,
        ),
        name + "_r",
    )


def tile():
    a = load(f"{L}/c13.jpg")
    b = load(f"{L}/c15.jpg")
    q = lambda im, ox, oy, y0, y1, t0, t1, b0, b1: rectify(
        im, [(t0 + ox, y0 + oy), (t1 + ox, y0 + oy), (b1 + ox, y1 + oy), (b0 + ox, y1 + oy)]
    )
    s = [
        q(a, 0, 1300, 418, 624, *x) for x in [(665, 987, 393, 805), (987, 1307, 805, 1218), (1307, 1632, 1218, 1632)]
    ] + [q(b, 1200, 1300, 490, 672, *x) for x in [(250, 540, 213, 570), (540, 832, 570, 930), (832, 1118, 930, 1285)]]
    tiles("tile", s, (0.56, 0.535, 0.505), (0.66, 0.63, 0.59), 0.36, 1.25, "granite_tile")


def slate():
    c = load(f"{L}/c11.jpg")
    xs = [372, 590, 807, 1026, 1241]
    ys = [214, 431, 649]
    s = [
        rectify(
            c,
            [
                (750 + xs[i], 500 + ys[j]),
                (750 + xs[i + 1], 500 + ys[j]),
                (750 + xs[i + 1], 500 + ys[j + 1]),
                (750 + xs[i], 500 + ys[j + 1]),
            ],
        )
        for i in range(4)
        for j in range(2)
    ]
    tiles("slate", s, (0.30, 0.285, 0.27), (0.25, 0.24, 0.23), 0.34, 1.1, "granite_tile")


def marble():
    c = load(f"{L}/c14.jpg")[1050 + 246 : 1050 + 920, 250 + 74 : 250 + 1082]
    g = lum(c)
    d = (g / gf(g, 60, mode="nearest")) - 1
    d = zoom(d, 1.5, order=3)
    h, w = d.shape
    n = 2048
    r = np.random.default_rng(3)
    acc = np.zeros((n, n))
    W = np.full((n, n), 1e-4)
    y, x = np.mgrid[0:h, 0:w]
    m = np.clip(np.minimum.reduce([x, w - 1 - x, y, h - 1 - y]) / 110, 0, 1) ** 2
    for k in range(9):
        t = [d, d[::-1], d[:, ::-1], d[::-1, ::-1]][k % 4]
        oy, ox = (k // 3) * n // 3 + r.integers(-80, 80), (k % 3) * n // 3 + r.integers(-80, 80)
        yy = (oy + y) % n
        xx = (ox + x) % n
        pr = m * (1 + k % 2 * 0.0) * r.uniform(0.7, 1.3)
        keep = pr > W[yy, xx] * 0  # layered with soft edges
        a = m
        acc[yy, xx] = acc[yy, xx] * (1 - a) + t * a
        W[yy, xx] = 1
    v = acc
    out = np.array([0.90, 0.90, 0.885]) * (1 + np.clip(v, -1, 0.05) * 1.0)[..., None]
    put(out, "marble")


def brick():
    """230x76 smooth dark brick, 10 mm raked cream joint: 8 across by 24 up = 1.92 x 2.064 m, squeezed square"""
    n = 2048
    r = np.random.default_rng(9)
    y, x = np.mgrid[0:n, 0:n]
    W = n / 8
    Hh = n / 24
    row = (y // Hh).astype(int)
    xo = (x + (row % 2) * W / 2) % n
    col = (xo // W).astype(int)
    u = xo % W
    v = y % Hh
    jx = n / 1920 * 10 / 2
    jy = n / 2064 * 10 / 2
    wob = gf(r.standard_normal((n, n)), 5, mode="wrap") * 6
    e = np.minimum.reduce([(u - jx), (W - u - jx), (v - jy), (Hh - v - jy)]) + wob
    m = np.clip(e / 1.8 + 0.5, 0, 1)
    a = lum(scan("clean_asphalt", "d", n))
    a = a / gf(a, 40, mode="wrap") - 1
    g = lum(scan("plastered_wall", "d", n))
    g = g / gf(g, 60, mode="wrap") - 1
    tone = r.normal(0, 1, (24, 8))
    hue = r.random((24, 8))
    T = tone[row, col]
    Q = hue[row, col]
    sm = gf(r.standard_normal((n, n)), 26, mode="wrap")
    sm /= sm.std()
    base = (
        np.stack([0.235 + 0.018 * T + 0.045 * Q, 0.195 + 0.017 * T + 0.014 * Q, 0.18 + 0.017 * T], -1)
        * (1 + 0.05 * sm + 0.5 * a)[..., None]
    )
    mort = np.array([0.70, 0.62, 0.50]) * (1 + 0.7 * g)[..., None]
    put(base * m[..., None] + mort * (1 - m[..., None]), "brick")
    h = np.clip(e / 5 + 0.4, 0, 1) * 4 + a * 2.2 * m + g * 3 * (1 - m) + T * 0.35 * m
    put(nor(gf(h, 0.6, mode="wrap"), 1.1), "brick_n")
    put(np.repeat((0.93 - 0.36 * m + a * 0.4 * m)[..., None], 3, -1), "brick_r")


def wood(name, src, t, k, floor=False, rough=None, mix=None):
    c = scan(src, "d", 2048)
    g = lum(c)[..., None]
    m = c.mean((0, 1))
    c = (c / m - 1) * k + 1
    if mix is not None:
        o = scan(mix, "d", 2048)
        c *= (o / o.mean((0, 1)) - 1) * 0.9 + 1
    c = c * (1 - 0.55) + lum(c)[..., None] * 0.55 if floor else c
    put(mean_to(np.clip(c * 0.5, 0.01, 1), t), name)
    put(scan(src, "n", 2048), name + "_n")
    R = scan(src, "r", 2048)
    put(np.clip(R - R.mean() + rough, 0, 1), name + "_r")


def oak():
    wood("oak", "laminate_floor_02", (0.595, 0.535, 0.475), 1.25, True, 0.42)


def timber():
    wood("timber", "walnut_veneer_02", (0.36, 0.235, 0.155), 1.5, False, 0.40)


def wenge():
    wood("wenge", "flamed_black_veneer", (0.20, 0.165, 0.15), 2.0, False, 0.5)


def fabrics():
    for name, src, t, k, n in [
        ("cloth", "poly_wool_herringbone", 0.80, 1.5, 1024),
        ("linen", "rough_linen", 0.88, 1.0, 1024),
        ("waffle", "waffle_pique_cotton", 0.85, 1, 1024),
        ("fleece", "knitted_fleece", 0.8, 1.2, 1024),
        ("velvet", "velour_velvet", 0.85, 1, 1024),
    ]:
        put(grey(scan(src, "d", n), t, k), name)
        put(scan(src, "n", n), name + "_n")
        R = scan(src, "r", n)
        put(np.clip(R - R.mean() + 0.9, 0, 1), name + "_r")


def leather():
    def fix(a):
        """copy clean hide over the stitched seam"""
        n = a.shape[0]
        x = np.arange(n)
        w = np.exp(-((np.abs(x - 0.4 * n) / (0.05 * n)) ** 4))[None, :, None]
        return a * (1 - w) + np.roll(a, -int(0.33 * n), 1) * w

    d = fix(scan("fabric_leather_02", "d", 2048))
    l = lum(d)
    l = l / gf(l, 120, mode="wrap")
    put(np.repeat(np.clip((l - 1) * 0.8 + 0.84, 0, 1)[..., None], 3, -1), "leather")
    put(fix(scan("fabric_leather_02", "n", 2048)), "leather_n")
    r = fix(scan("fabric_leather_02", "r", 2048))
    put(np.clip((r - r.mean()) * 1.1 + 0.42, 0, 1), "leather_r")


def ground():
    for name, src, t, sat, k, rough in [
        ("aggregate", "gravel_concrete_02", (0.475, 0.445, 0.425), 0.45, 1.15, None),
        ("pebbles", "ganges_river_pebbles", (0.55, 0.53, 0.51), 0.5, 1.0, None),
        ("concrete", "garage_floor", (0.62, 0.595, 0.56), 0.25, 0.55, None),
        ("asphalt", "clean_asphalt", (0.30, 0.30, 0.31), 0.3, 1.6, None),
        ("meadow", "grass_ground", (0.36, 0.38, 0.20), 1.0, 1.0, None),
        ("render", "plastered_wall", (0.80, 0.79, 0.77), 0.4, 1.0, None),
        ("roof", "clean_asphalt", (0.80, 0.80, 0.80), 0.0, 0.6, None),
        ("bark", "palm_bark", (0.42, 0.37, 0.32), 0.8, 1.0, None),
    ]:
        c = scan(src, "d", 2048)
        c = c / c.mean((0, 1))
        f = np.stack([gf(c[..., i], 220, mode="wrap") for i in range(3)], -1) if name != "meadow" else 1
        c = c / f
        c = (c - 1) * k + 1
        c = c * sat + lum(c)[..., None] * (1 - sat)
        put(mean_to(np.clip(c * 0.5, 0.01, 1), t), name)
        put(scan(src, "n", 2048), name + "_n")
        put(scan(src, "r", 2048), name + "_r")


def rooftile():
    """flat concrete roof tiles: the slate scan without its moss and colour"""
    c = scan("grey_roof_tiles_02", "d", 2048)
    m = np.clip((c[..., 0] - c[..., 2] - 0.03) * 9, 0, 1)
    m = gf(m, 2, mode="wrap")[..., None]
    g = np.repeat(lum(c)[..., None], 3, -1)
    g = g * (1 - m * 0.7) + blur(g, 40) * m * 0.7
    put(mean_to(np.clip(g / g.mean() * 0.4, 0.01, 1), (0.40, 0.40, 0.41)), "rooftile")
    put(scan("grey_roof_tiles_02", "n", 2048), "rooftile_n")
    put(scan("grey_roof_tiles_02", "r", 2048), "rooftile_r")


def turf():
    """a real pile, drawn blade by blade from above"""
    from PIL import ImageDraw

    n = 2048
    r = np.random.default_rng(4)
    im = Image.new("RGB", (n, n), (20, 30, 12))
    D = ImageDraw.Draw(im)
    N = 150000
    xy = r.random((N, 2)) * n
    a = r.random(N) * 6.283
    l = 18 + r.random(N) * 26
    for i in range(N):
        k = 0.35 + 0.65 * (i / N)
        q = r.random()
        c = (
            (int((66 + 38 * q) * k), int((94 + 34 * r.random()) * k), int((36 + 22 * q) * k))
            if r.random() > 0.05
            else (int(120 * k), int(128 * k), int(56 * k))
        )
        x, y = xy[i]
        dx, dy = np.cos(a[i]) * l[i], np.sin(a[i]) * l[i]
        for ox in (0, -n) if x + dx > n else ((0, n) if x + dx < 0 else (0,)):
            for oy in (0, -n) if y + dy > n else ((0, n) if y + dy < 0 else (0,)):
                D.line([(x + ox, y + oy), (x + dx + ox, y + dy + oy)], fill=c, width=3)
    c = np.asarray(im).astype("f4") / 255
    put(c, "turf")
    put(nor(gf(lum(c), 1, mode="wrap") * 6, 1.0), "turf_n")


def paint():
    """rolled matt wall paint: flat colour, faint orange peel in the relief only"""
    n = 1024
    r = np.random.default_rng(12)
    h = gf(r.standard_normal((n, n)), 3.2, mode="wrap")
    h /= h.std()
    b = gf(r.standard_normal((n, n)), 90, mode="wrap")
    b /= b.std()
    put(np.array([0.875, 0.87, 0.86]) * (1 + 0.004 * h + 0.004 * b)[..., None], "paint", 94)
    put(nor(gf(np.tanh(h), 1, mode="wrap"), 1.3), "paint_n")


def leaf():
    """strap leaf: u across, v from base to tip"""
    r = np.random.default_rng(6)
    h, w = 1024, 512
    v, u = np.mgrid[0:h, 0:w]
    u = (u + 0.5) / w
    v = 1 - (v + 0.5) / h
    st = gf(r.standard_normal((h, w)), (60, 0.9))
    st /= st.std()
    bl = gf(r.standard_normal((h, w)), (50, 40))
    bl /= bl.std()
    c = np.array([0.30, 0.45, 0.17]) * (1 + 0.07 * st + 0.09 * bl)[..., None]
    e = np.abs(u * 2 - 1)
    c = c * (1 - 0.22 * np.exp(-((e / 0.25) ** 2)))[..., None]
    rib = np.exp(-((e / 0.035) ** 2))[..., None]
    c = c * (1 - rib * 0.5) + np.array([0.52, 0.60, 0.30]) * rib * 0.5
    b = np.exp(-v / 0.10)[..., None]
    c = c * (1 - b * 0.75) + np.array([0.70, 0.74, 0.50]) * b * 0.75
    t = np.clip((v - 0.93) / 0.07, 0, 1)[..., None]
    c = c * (1 - t * 0.6) + np.array([0.50, 0.42, 0.22]) * t * 0.6
    d = np.clip((e - 0.9) / 0.1, 0, 1)[..., None]
    put(c * (1 - d * 0.4) + np.array([0.55, 0.60, 0.32]) * d * 0.4, "leaf", 94)


def fbm(n, scale, seed, oct=6, ax=(1, 1), gain=0.5):
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    fx, fy = np.meshgrid(f / ax[0], f / ax[1])
    k = np.hypot(fx, fy)
    out = np.zeros((n, n))
    a = 1
    for o in range(oct):
        c = scale * 2**o
        s = np.exp(-(((k - c) / (c * 0.5)) ** 2))
        w = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * s).real
        out += a * w / (w.std() + 1e-9)
        a *= gain
    return out / out.std()


def patterns():
    n = 1024
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    li = scan("rough_linen", "d", n)
    w = grey(li, 1, 1.0)
    # damask doona cover: grey scrollwork on ivory
    a = fbm(n, 2.0, 11, 3)
    b = fbm(n, 2.0, 12, 3)
    y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
    f = np.sin(a * 3.2 + b * 1.1 + np.sin(x * 2) * 1.2) * np.cos(b * 2.9 - a * 0.8 + np.sin(y * 2) * 1.2)
    f = (f + f[:, ::-1]) / 2
    m = ss(0.10, 0.17, np.abs(f)) * (1 - ss(0.34, 0.40, np.abs(f))) + 0.8 * ss(0.52, 0.58, np.abs(f))
    c = np.array([0.925, 0.905, 0.865]) * (1 - m[..., None]) + np.array([0.62, 0.655, 0.665]) * m[..., None]
    put(c * w, "duvet")
    # Charlie's bed cover: linked squares
    q = n // 4
    v, u = np.mgrid[0:n, 0:n] % q
    R = lambda a, b: (
        (((np.abs(u - a) < 4) | (np.abs(u - b) < 4)) & (v > a - 4) & (v < b + 4))
        | (((np.abs(v - a) < 4) | (np.abs(v - b) < 4)) & (u > a - 4) & (u < b + 4))
    )
    k = (
        R(26, q - 26)
        | R(60, q - 60)
        | ((np.abs(u - q / 2) < 4) & ((v < 26) | (v > q - 26)))
        | ((np.abs(v - q / 2) < 4) & ((u < 26) | (u > q - 26)))
    )
    c = np.where(k[..., None], np.array([0.17, 0.17, 0.2]), np.array([0.88, 0.84, 0.77]))
    put(blur(c, 0.8) * w, "bedpat")
    # chevron quilt from the middle bedroom
    y, x = np.mgrid[0:n, 0:n] / n
    t = (y * 4 + np.abs((x * 3) % 1 * 2 - 1) * 0.8) % 1
    k = np.floor(t / 0.5 * 11)
    c = np.where(
        (t < 0.5)[..., None],
        np.where((k % 2 == 0)[..., None], np.array([0.10, 0.09, 0.09]), np.array([0.86, 0.80, 0.66])),
        np.array([0.62, 0.47, 0.31]),
    )
    put(c * w, "chevron")
    # two abstract canvases: dragged strokes in navy, sky, white, taupe
    from PIL import ImageDraw

    for k in range(2):
        r = np.random.default_rng(40 + k)
        N = 1024
        base = [(196, 206, 214), (120, 168, 204)][k]
        im = Image.new("RGB", (N, N), base)
        D = ImageDraw.Draw(im)
        pal = [
            (16, 38, 84),
            (28, 74, 130),
            (92, 150, 196),
            (216, 224, 228),
            (120, 122, 134),
            (20, 24, 40),
            (150, 186, 212),
            (238, 238, 234),
        ]
        z = gf(r.random((N, N)), 130, mode="wrap")
        z = (z - z.min()) / (z.max() - z.min())
        for i in range(1100):
            x, y = r.integers(-60, N, 2)
            h = r.random() < 0.6
            l = int(r.integers(70, 420) * (1 - i / 1500))
            t = int(r.integers(8, 95) * (1 - i / 1180)) + 2
            q = z[max(y, 0), max(x, 0)] + r.normal() * 0.13 + (0.12 if k else -0.05)
            c = pal[int(np.clip((q * 1.15) * 8, 0, 7))]
            j = r.normal(0, 9, 3)
            c = tuple(int(np.clip(v + o, 0, 255)) for v, o in zip(c, j))
            D.rectangle([x, y, x + l, y + t] if h else [x, y, x + t, y + l], fill=c)
        a = np.asarray(im).astype("f4") / 255
        s = r.standard_normal((N, N))
        st = gf(s, (0.7, 24)) * 3.2 + gf(s, (24, 0.7)) * 3.2
        put(np.clip(blur(a, 0.8) * (1 + st * 0.22)[..., None], 0, 1), f"art{k}")
    c = np.concatenate([load(O + "art0.jpg"), load(O + "art1.jpg")], 1)
    put(c, "art")


def job(f):
    globals()[f]()
    return f


J = [
    "tile",
    "slate",
    "marble",
    "brick",
    "oak",
    "timber",
    "wenge",
    "fabrics",
    "leather",
    "ground",
    "rooftile",
    "turf",
    "patterns",
    "leaf",
    "paint",
]
if __name__ == "__main__":
    want = sys.argv[3:] or J
    with ProcessPoolExecutor(min(6, len(want))) as p:
        for x in p.map(job, want):
            print(x)
    import json

    o = {}
    for f in sorted(os.listdir(O)):
        k = f[:-4]
        if f.endswith(".jpg") and not k.endswith(("_r", "_n")):
            o[k] = [float(v) for v in (load(O + f, 256) ** 2.2).mean((0, 1))]
    json.dump(o, open(O + "avg.json", "w"))
