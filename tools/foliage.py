# Straightens single scanned leaves (CC0, Poly Haven) into texture strips: stalk at the bottom, tip at the top, midrib up the middle.
#   uv run --with pillow --with numpy --with scipy python tools/foliage.py <folder with the Poly Haven models at 2k>
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], "public/tex/"
K = 2048 / 553
H = 1024


def load(m, part=""):
    p = f"{SRC}/{m}/textures/{m}{part}_"
    rd = lambda n: np.asarray(Image.open(p + n + "_2k.jpg").convert("RGB"), np.float32) / 255
    try:
        r = rd("arm")[..., 1]
    except FileNotFoundError:
        r = rd("rough")[..., 0]
    d, n = rd("diff"), rd("nor_gl")
    hole = d.max(2) < 0.035
    if hole.mean() > 0.02:
        hole = nd.binary_dilation(hole, iterations=7)
        ix = nd.distance_transform_edt(hole, return_indices=True)[1]
        d, n, r = d[ix[0], ix[1]], n[ix[0], ix[1]], r[ix[0], ix[1]]
    return d, n, r


def fit(at, to):
    return np.repeat(
        nd.gaussian_filter1d(np.interp(1 - (np.arange(H) + 0.5) / H, at, to), 25)[:, None], 2, 1
    )  # how wide the scanned leaf is on its way up, as a share of the strip: rows are stretched to fill it, so no background shows


def strip(src, base, mid, tip, hw, W, median=0, E=None):
    d, n, r = src
    b, m, t = [np.array(p, float) * K for p in (base, mid, tip)]
    c = 2 * m - (b + t) / 2
    v = (1 - (np.arange(H) + 0.5) / H)[:, None]
    s = ((np.arange(W) + 0.5) / W * 2 - 1)[None, :]
    s = s if E is None else np.where(s < 0, s * E[:, :1], s * E[:, 1:])
    pt = lambda q: (1 - q) ** 2 * b[:, None, None] + 2 * q * (1 - q) * c[:, None, None] + q * q * t[:, None, None]
    P = pt(v)
    T = 2 * (1 - v) * (c - b)[:, None, None] + 2 * v * (t - c)[:, None, None]
    T = T / np.hypot(*T)
    R = np.stack([-T[1], T[0]])
    X = P + R * s * hw * K
    co = [np.clip(X[1], 0, 2047), np.clip(X[0], 0, 2047)]
    g = lambda a: nd.map_coordinates(a, co, order=1)
    D = np.stack([nd.median_filter(g(d[..., i]), median) if median else g(d[..., i]) for i in range(3)], -1)
    N = np.stack([g(n[..., i]) for i in range(3)], -1) * 2 - 1
    # turn the normals with the leaf: image right = R, image up = T (y down in the picture)
    nx, ny = N[..., 0], -N[..., 1]
    N = np.stack([nx * R[0] + ny * R[1], nx * T[0] + ny * T[1], N[..., 2]], -1)
    return D, N / np.linalg.norm(N, axis=-1, keepdims=True), g(r)


def save(name, parts, mean, sat=1.0, con=1.0):
    D = np.concatenate([p[0] for p in parts], 1)
    N = np.concatenate([p[1] for p in parts], 1)
    r = np.concatenate([p[2] for p in parts], 1)
    L = D.mean(2, keepdims=True)
    D = L + (D - L) * sat
    w = D.shape[1] // len(parts)
    for i in range(len(parts)):
        q = D[:, i * w : (i + 1) * w]
        m = q[H // 5 : -H // 5, w // 4 : -w // 4].mean((0, 1))
        D[:, i * w : (i + 1) * w] = np.clip((q / m - 1) * con + 1, 0, 3) * np.array(mean)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    im(D).save(f"{OUT}{name}.jpg", quality=93)
    im(N * 0.5 + 0.5).save(f"{OUT}{name}_n.jpg", quality=93)
    im(np.repeat(np.clip(r, 0.2, 1)[..., None], 3, 2)).save(f"{OUT}{name}_r.jpg", quality=90)
    avg[name] = [float(x) for x in (np.clip(D, 0, 1) ** 2.2).mean((0, 1))]
    print(name, D.shape, "rough", r.mean().round(2))


avg = json.load(open(OUT + "avg.json"))
a = load("anthurium_botany_01")
PD = fit([0, 0.10, 0.30, 0.42, 0.75, 1], [0.24, 0.30, 0.42, 0.80, 0.85, 0.6])
save(
    "fol_paddle",
    [
        strip(a, (72, 487), (240, 468), (398, 480), 52, 512, 0, PD),
        strip(a, (345, 308), (180, 325), (12, 345), 58, 512, 0, PD),
        strip(a, (288, 92), (420, 76), (545, 86), 40, 512, 0, PD),
        strip(a, (345, 308), (180, 325), (12, 345), 58, 512, 0, PD),
    ],
    (0.155, 0.26, 0.125),
    0.95,
    1.25,
)
a = load("potted_plant_02", "_leaves")
ax = lambda tip, j, hw: (
    (j[0] + (j[0] - tip[0]) * 0.5625, j[1] + (j[1] - tip[1]) * 0.5625),
    j,
    tip,
    hw,
)  # the stalk joins at .36 of the height


def heart(tip, j, hw):
    b = np.array(j) + (np.array(j) - np.array(tip)) * 0.5625
    return strip(a, b, (b + np.array(tip)) / 2, tip, hw, 512)


save(
    "fol_heart",
    [
        heart((133, 5), (125, 222), 98),
        heart((344, 252), (340, 468), 118),
        heart((326, 10), (314, 205), 68),
        heart((120, 308), (131, 456), 70),
    ],
    (0.17, 0.315, 0.125),
    0.8,
    0.9,
)
a = load("pachira_aquatica_01", "_leaves")
LN = fit([0, 0.15, 0.32, 0.8, 1], [0.45, 0.55, 0.85, 0.8, 0.5])
save(
    "fol_lance",
    [
        strip(a, (160, 200), (140, 112), (110, 27), 23, 256, 0, LN),
        strip(a, (163, 193), (206, 142), (252, 90), 21, 256, 0, LN),
        strip(a, (406, 163), (374, 95), (340, 26), 18, 256, 0, LN),
        strip(a, (408, 160), (438, 105), (475, 53), 19, 256, 0, LN),
    ],
    (0.30, 0.43, 0.17),
    0.9,
    1.1,
)
a = load("shrub_02")
OL = fit([0, 0.12, 0.3, 0.7, 1], [0.40, 0.55, 0.80, 0.70, 0.35])
save(
    "fol_olive",
    [
        strip(a, (317, 463), (313, 325), (310, 180), 25, 256, 17, OL),
        strip(a, (142, 462), (134, 315), (129, 166), 27, 256, 17, OL),
        strip(a, (430, 453), (400, 340), (379, 222), 17, 256, 17, OL),
        strip(a, (511, 452), (478, 340), (463, 222), 16, 256, 17, OL),
    ],
    (0.33, 0.42, 0.25),
    1.35,
    1.1,
)
a = load("shrub_04")
SM = fit([0, 0.15, 0.35, 0.5, 0.85, 1], [0.20, 0.28, 0.55, 0.82, 0.80, 0.6])
save(
    "fol_small",
    [
        strip(a, (165, 500), (160, 430), (158, 357), 21, 256, 0, SM),
        strip(a, (336, 485), (331, 430), (324, 379), 20, 256, 0, SM),
        strip(a, (336, 485), (331, 430), (324, 379), 20, 256, 0, SM),
        strip(a, (165, 500), (160, 430), (158, 357), 21, 256, 0, SM),
    ],
    (0.26, 0.42, 0.15),
    1.5,
    1.15,
)
# petals: fine veins fanning out from a deeper base, paler rim
rg = np.random.default_rng(4)
parts = []
for i in range(4):
    y = 1 - (np.arange(H) + 0.5) / H
    x = (np.arange(256) + 0.5) / 128 - 1
    X, Y = np.meshgrid(x, y)
    f = X / (0.25 + 0.75 * np.sin(np.clip(Y, 0, 1) * 1.6))
    nz = nd.gaussian_filter(rg.standard_normal((H, 256)), (40, 14))
    nz /= nz.std()
    v = nd.gaussian_filter1d(rg.standard_normal(4096), 9)
    v /= v.std()
    vein = v[np.clip((f * 0.33 + 0.5) * 4095 + nz * 14, 0, 4095).astype(int)]
    h = vein * 0.5 + nz * 0.5
    L = 0.86 + 0.035 * vein + 0.03 * nz + 0.10 * Y - 0.34 * np.exp(-((Y / 0.22) ** 2))
    D = np.stack([L, L**1.12, L**1.06], -1)
    gx = np.gradient(nd.gaussian_filter(h, 1.2), axis=1) * 1.6
    gy = -np.gradient(nd.gaussian_filter(h, 1.2), axis=0) * 1.6
    N = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    parts.append((D, N / np.linalg.norm(N, axis=-1, keepdims=True), np.full((H, 256), 0.55)))
D = np.concatenate([p[0] for p in parts], 1)
im = lambda q: Image.fromarray((np.clip(q, 0, 1) * 255).astype(np.uint8))
im(D).save(OUT + "fol_petal.jpg", quality=93)
im(np.concatenate([p[1] for p in parts], 1) * 0.5 + 0.5).save(OUT + "fol_petal_n.jpg", quality=93)
avg["fol_petal"] = [float(x) for x in (np.clip(D, 0, 1) ** 2.2).mean((0, 1))]
json.dump(avg, open(OUT + "avg.json", "w"))
