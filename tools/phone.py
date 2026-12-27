# Makes the lighter copy of everything a phone needs: public/phone/{tex,props,charlie}.   uv run --with pillow --with numpy python tools/phone.py
# Memory is what counts on an iPhone. A 2048 px picture takes 21 MB on the graphics chip however small its file is, so sizes are halved or quartered.
import json, os, shutil
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public"))
OUT = "phone"
SHARP = {
    "tile",
    "oak",
    "slate",
    "turf",
    "marble",
    "aggregate",
    "timber",
    "brick",
    "gallery",
    "art",
    "fol_heart",
    "fol_paddle",
    "fol_lance",
}  # seen from a dog's nose away
BUMPY = {"tile", "oak", "turf"}
UNUSED = {"searsia_lucida", "othonna_cerarioides"}  # big, and no longer planted anywhere
HAIRS = 220000


def shrink(src, dst, size, q=86):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im = Image.open(src)
    if max(im.size) > size:
        k = size / max(im.size)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    im.save(dst, quality=q, **({"subsampling": 0} if "_n" in src or "nor" in src else {})) if dst.endswith(
        ".jpg"
    ) else im.save(dst)


def texture(f):
    if f.endswith(".hdr"):
        return shutil.copy("tex/" + f, f"{OUT}/tex/{f}")
    n = f[:-4]
    base = n[:-2] if n[-2:] in ("_n", "_r") else n
    size = (
        256
        if n.endswith("_r")
        else (1024 if base in BUMPY else 512)
        if n.endswith("_n")
        else 1024
        if base in SHARP
        else 512
    )
    shrink("tex/" + f, f"{OUT}/tex/{f}", size)


def prop(id):
    d, o = f"props/{id}", f"{OUT}/props/{id}"
    g = json.load(open(f"{d}/{id}.gltf"))
    for im in g.get("images", []):
        shrink(f"{d}/{im['uri']}", f"{o}/{im['uri']}", 512 if "_diff" in im["uri"] else 256)
    for f in [f"{id}.gltf"] + [b["uri"] for b in g["buffers"]]:
        shutil.copy(f"{d}/{f}", f"{o}/{f}")


def coat():
    m = json.load(open("charlie/charlie.json"))
    raw = np.memmap("charlie/charlie.bin", np.uint8, "r")
    T = {"Float32Array": np.float32, "Uint32Array": np.uint32, "Uint16Array": np.uint16, "Uint8Array": np.uint8}
    get = lambda k: np.frombuffer(raw, T[m["parts"][k]["type"]], m["parts"][k]["length"], m["parts"][k]["offset"])
    N, P = min(HAIRS, m["strands"]), m["points"]
    c = get("curves")[: N * P * 3].reshape(-1, 3)
    lo, size = c.min(0), np.ptp(c, 0)
    q = np.empty((N * P, 4), np.uint16)
    q[:, :3] = np.round((c - lo) / size * 65535)
    q[:, 3] = get("ao")[: N * P].astype(np.uint16) * 257  # 16 bits a side is finer than a hundredth of a millimetre
    n = np.zeros((N, 4), np.int8)
    n[:, :3] = np.round(get("rootN")[: N * 3].reshape(-1, 3) * 127)
    out = {k: get(k) for k in m["parts"] if k.startswith(("skin", "nose"))} | {
        "curves": q,
        "rootN": n,
        "bi": get("bi")[: N * 4],
        "bw": get("bw")[: N * 4],
        "col": get("col")[: N * 4],
        "misc": get("misc")[: N * 2],
    }
    names = {
        "float32": "Float32Array",
        "uint32": "Uint32Array",
        "uint16": "Uint16Array",
        "uint8": "Uint8Array",
        "int8": "Int8Array",
    }
    parts, off, os_ = {}, 0, []
    for k, a in out.items():
        b = a.tobytes()
        parts[k] = {"type": names[a.dtype.name], "offset": off, "length": a.size}
        b += b"\0" * (-len(b) % 4)
        os_.append(b)
        off += len(b)
    os.makedirs(f"{OUT}/charlie", exist_ok=True)
    open(f"{OUT}/charlie/charlie.bin", "wb").write(b"".join(os_))
    json.dump(
        {**m, "strands": N, "full": m["strands"], "box": [lo.tolist(), size.tolist()], "parts": parts},
        open(f"{OUT}/charlie/charlie.json", "w"),
    )
    print(f"coat: {N} hairs, {off / 1e6:.1f} MB")


shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(f"{OUT}/tex")
with ThreadPoolExecutor(8) as ex:
    list(ex.map(texture, sorted(f for f in os.listdir("tex") if f.endswith((".jpg", ".png", ".hdr")))))
    list(ex.map(prop, sorted(d for d in os.listdir("props") if os.path.isdir("props/" + d) and d not in UNUSED)))
    coat()
