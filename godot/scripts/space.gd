class_name Space
extends RefCounted
## What is solid: where Charlie can stand, what he bumps into and what the camera may not pass. The same rules as
## src/world/world.js. Boxes near him are kept in a short list, because GDScript can't look at two thousand every time.

const PLAIN := 0
const STAIR := 1
const SOLID := 2
const RAIL := 3
const FAR := 6.0 ## how far around him the camera's list reaches
const NEAR := 1.3 ## and the body's

var data: Dictionary
var all: PackedFloat32Array
var body := PackedFloat32Array() ## boxes close enough to touch
var view := PackedFloat32Array() ## boxes the camera could meet
var middle := Vector3(1e9, 0, 0)
var doors: Doors
var cloth := {}
var near8: PackedByteArray
var probes: PackedFloat32Array

func _init(pack: Pack) -> void:
	data = pack.meta
	data.bed = {"R": .36, "w": .07, "h": .065, "y": .125, "top": .1} # Charlie's round beds, as in house.js
	all = pack.floats(data.colliders)
	near8 = FileAccess.get_file_as_bytes("res://assets/near.bin")
	probes = FileAccess.get_file_as_bytes("res://assets/probes.bin").to_float32_array()
	var c := pack.floats(data.cloth)
	for i in range(0, c.size(), 3):
		var y := c[i + 1]
		var k := Vector3i(floori(c[i] / .05), floori(c[i + 2] / .05), 1 if y > 2.8 else 0)
		if y > (3.35 if y > 2.8 else .35) and y > cloth.get(k, -9.0): cloth[k] = y

static func _pick(from: PackedFloat32Array, x: float, z: float, r: float, camera: bool) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	for i in range(0, from.size(), 7):
		if from[i] > x + r or from[i + 3] < x - r or from[i + 2] > z + r or from[i + 5] < z - r: continue
		var tag := int(from[i + 6])
		if camera and (tag == STAIR or tag == SOLID): continue
		out.append_array(from.slice(i, i + 7))
	return out

## call this when he may have moved
func around(p: Vector3) -> void:
	if Vector2(p.x - middle.x, p.z - middle.z).length() < .4: return
	middle = p
	body = _pick(all, p.x, p.z, NEAR, false)
	view = _pick(all, p.x, p.z, FAR, true)

func boxes(x: float, z: float) -> PackedFloat32Array:
	return body if absf(x - middle.x) < NEAR - .5 and absf(z - middle.z) < NEAR - .5 else _pick(all, x, z, .4, false)

static func bed_height(r: float, bed: Dictionary) -> float:
	var k: float = (r - bed.R) / bed.w
	var rim: float = bed.y + bed.h * sqrt(1 - k * k) if absf(k) < 1 else 0.0
	return 0.0 if r > bed.R + bed.w else maxf(rim, bed.top if r < bed.R else 0.0)

## the highest thing under (x, z) that can be stepped onto from height y
func ground(x: float, z: float, y: float, r := 0.0, step := .235) -> float:
	var g := -5.0
	var c := boxes(x, z)
	for i in range(0, c.size(), 7):
		if x > c[i] - r and x < c[i + 3] + r and z > c[i + 2] - r and z < c[i + 5] + r:
			var top := c[i + 4]
			if top > g and top <= y + (minf(step, .04) if c[i + 6] == SOLID else step): g = top
	if y <= 1:
		for b: Dictionary in data.beds:
			var d := Vector2(x - b.x, z - b.z).length()
			if d >= .43: continue
			var h := bed_height(d, data.bed)
			if h > g and h <= y + step: g = h
	g = maxf(g, base(x, z, y))
	var f := folds(x, z, g)
	return g + f if f > 0 and g + f <= y + step + .1 else g

## how far rumpled cloth stands above what it lies on
func folds(x: float, z: float, g: float) -> float:
	var up := 1 if g > 2.8 else 0
	var h := g - up * 3
	if h < .3 or h > .9: return 0
	var u := x / .05 - .5
	var v := z / .05 - .5
	var i0 := floori(u)
	var j0 := floori(v)
	var s := 0.0
	var w := 0.0
	for i in range(-1, 3):
		for j in range(-1, 3):
			var k := maxf(0, 1 - Vector2(u - i0 - i, v - j0 - j).length() / 2.2)
			var y: float = cloth.get(Vector3i(i0 + i, j0 + j, up), -99.0)
			w += k
			if y > -90: s += k * clampf(y - g, 0, .24)
	return s / w * .95 if w > 0 else 0.0

## the staircase as a smooth slope; NAN away from it or underneath
func ramp(x: float, z: float, y: float) -> float:
	var s: Dictionary = data.stair
	if x < s.x0 or x > s.x1 or z > s.zs + s.run / 2 or z < s.ze: return NAN
	var h := minf(s.top, s.y + s.rise * ((s.zs - z) / s.run + .5))
	return h if y > h - .45 else NAN

func headroom(x: float, z: float, y: float) -> float:
	var s: Dictionary = data.stair
	if x < s.x0 - .1 or x > s.x1 + .1 or z > s.zs or z < s.ze: return INF
	var h: float = s.y + s.rise * (s.zs - z) / s.run
	return maxf(0, h - .62) if y < h - .45 else INF

func gx(p: float) -> float: return data.plan.gx[0] * p + data.plan.gx[1]
func gz(p: float) -> float: return data.plan.gz[0] * p + data.plan.gz[1]
func ux(p: float) -> float: return data.plan.ux[0] * p + data.plan.ux[1]
func uz(p: float) -> float: return data.plan.uz[0] * p + data.plan.uz[1]

static func _in(x: float, z: float, a: float, b: float, c: float, d: float) -> bool:
	return x > a and x < c and z > b and z < d

func base(x: float, z: float, y: float) -> float:
	if y > 2.6 and (_in(x, z, ux(93), uz(20), ux(1370), uz(1268)) or _in(x, z, ux(634), uz(1268), ux(1370), uz(2243)) or _in(x, z, ux(441), uz(1268), ux(640), uz(1427))): return 3
	if _in(x, z, gx(76), gz(1255), gx(686), gz(1910)): return 0
	if (_in(x, z, gx(379), gz(222), gx(1444), gz(2023)) and not _in(x, z, gx(900), gz(200), gx(1444), gz(338))) or _in(x, z, gx(301), gz(597), gx(379), gz(1250)) or _in(x, z, gx(1005), gz(2000), gx(1444), gz(2081)): return 0
	if _in(x, z, gx(700), gz(2020), gx(995), gz(2145)): return -.02
	if _in(x, z, gx(857), -12.95, gx(1444), gz(345)): return -.09
	return -.12

func surface(x: float, z: float, y: float) -> String:
	if absf(y)<.06 and ((absf(x-gx(917))<.43 and absf(z-gz(1962))<.25) or (absf(x-gx(470))<.31 and absf(z-gz(905))<.17)): return "mat"
	if y > 2.5: return "wood"
	if y < -.05: return "grass" if _in(x, z, -7.6, -16.65, 6.55, -13.35) or _in(x, z, gx(1040), gz(2175), 6.95, 12.6) else "stone"
	return "tile"

func inside(p: Vector3) -> bool:
	if p.y > 2.4: return true
	return p.y > -.5 and (_in(p.x, p.z, gx(90), gz(1253), gx(684), gz(1897)) or (_in(p.x, p.z, gx(379), gz(222), gx(1444), gz(2023)) and not _in(p.x, p.z, gx(900), -20, 9, gz(345))) or _in(p.x, p.z, gx(301), gz(597), gx(379), gz(1250)) or _in(p.x, p.z, gx(1005), gz(2000), gx(1444), gz(2081)))

## pushes a circle out of everything it touches; returns where it ends up
func collide(p: Vector3, y: float, r: float, h := .26, step := .235) -> Vector3:
	var c := boxes(p.x, p.z)
	for it in 3:
		var moved := false
		for i in range(0, c.size(), 7):
			if p.x < c[i] - r or p.x > c[i + 3] + r or p.z < c[i + 2] - r or p.z > c[i + 5] + r: continue
			var tag := c[i + 6]
			if c[i + 4] <= y + (step * 2 if tag == STAIR else minf(step, .04) if tag == SOLID else step) or c[i + 1] >= y + h: continue
			var dx := p.x - clampf(p.x, c[i], c[i + 3])
			var dz := p.z - clampf(p.z, c[i + 2], c[i + 5])
			var d2 := dx * dx + dz * dz
			if d2 >= r * r: continue
			moved = true
			if d2 > 1e-9:
				var d := sqrt(d2)
				p.x += dx * (r - d) / d
				p.z += dz * (r - d) / d
			else:
				var e := [p.x - c[i] + r, c[i + 3] - p.x + r, p.z - c[i + 2] + r, c[i + 5] - p.z + r]
				var m: float = e.min()
				match e.find(m):
					0: p.x -= m
					1: p.x += m
					2: p.z -= m
					3: p.z += m
		if not moved: break
	return doors.collide(p, y, r, h, step)

## distance along a ray to the first solid thing, for keeping the camera out of walls
func cast(o: Vector3, d: Vector3, most: float, pad := 0.0, tall := 0.0, wide := false) -> float:
	var t := most
	var c := all if wide else view
	var inv := Vector3(1 / (d.x if absf(d.x) > 1e-7 else 1e-7), 1 / (d.y if absf(d.y) > 1e-7 else 1e-7), 1 / (d.z if absf(d.z) > 1e-7 else 1e-7))
	for i in range(0, c.size(), 7):
		var y0 := c[i + 1]
		var y1 := c[i + 4]
		if (y1 < .3 and y1 > -.2) or y1 - y0 < tall: continue
		if wide and (c[i + 6] == STAIR or c[i + 6] == SOLID): continue
		var u := (c[i] - pad - o.x) * inv.x
		var v := (c[i + 3] + pad - o.x) * inv.x
		var a := minf(u, v)
		var b := minf(t, maxf(u, v))
		if a > b or b <= 0: continue
		u = (c[i + 2] - pad - o.z) * inv.z
		v = (c[i + 5] + pad - o.z) * inv.z
		a = maxf(a, minf(u, v))
		b = minf(b, maxf(u, v))
		if a > b: continue
		u = (y0 - pad - o.y) * inv.y
		v = (y1 + pad - o.y) * inv.y
		a = maxf(a, minf(u, v))
		b = minf(b, maxf(u, v))
		if a <= b and a > 0 and a < t: t = a
	return doors.cast(o, d, t)

func _cell(i: int, h: int, k: int, up: int) -> int:
	if i < 0 or k < 0 or h < 0 or i >= 183 or k >= 370 or h >= 33: return 0
	var n := ((up * 370 + k) * 183 + i) * 33 + h
	return (near8[n >> 3] >> (n & 7)) & 1

## would a camera at p touch or be inside something?
func buried(p: Vector3, r := .05) -> bool:
	for i in range(0, view.size(), 7):
		if view[i + 6] != RAIL and p.x > view[i] - .02 and p.x < view[i + 3] + .02 and p.z > view[i + 2] - .02 and p.z < view[i + 5] + .02 and p.y > view[i + 1] - .02 and p.y < view[i + 4] + .02: return true
	var up := 1 if p.y > 2.8 else 0
	var x := (p.x + 7.6) / .08
	var y := (p.y - up * 3 - .04) / .08
	var z := (p.z + 16.6) / .08
	var R := r / .08
	for i in range(floori(x - R), floori(x + R) + 1):
		for k in range(floori(z - R), floori(z + R) + 1):
			for h in range(floori(y - R), floori(y + R) + 1):
				if _cell(i, h, k, up): return true
	return false

## how much visible stuff lies between him and the camera
func veil(o: Vector3, d: Vector3, L: float) -> int:
	var n := 0
	var t := .28
	while t < L - .1:
		var p := o + d * t
		var up := 1 if p.y > 2.8 else 0
		n += _cell(floori((p.x + 7.6) / .08), floori((p.y - up * 3 - .04) / .08), floori((p.z + 16.6) / .08), up)
		t += .08
	return n

## baked light around a point: +x -x +y -y +z -z; empty where the bake knows nothing
func ambient(p: Vector3) -> PackedVector3Array:
	var P: Dictionary = data.probe
	var nx := int(P.nx)
	var nz := int(P.nz)
	var fx: float = (p.x - P.x0) / P.step
	var fz: float = (p.z - P.z0) / P.step
	var ix := floori(fx)
	var iz := floori(fz)
	var fl := 2 if p.y > 2.4 else 0
	var ty := clampf((p.y - P.ys[fl]) / (P.ys[fl + 1] - P.ys[fl]), 0, 1)
	var out := PackedVector3Array()
	out.resize(6)
	var W := 0.0
	for r in 2:
		if W >= .02: break
		for j in range(-r, 2 + r):
			for i in range(-r, 2 + r):
				for k in 2:
					var X := ix + i
					var Z := iz + j
					if X < 0 or Z < 0 or X >= nx or Z >= nz: continue
					var o := (X + nx * (Z + nz * (fl + k))) * 19
					if probes[o + 18] == 0: continue
					var w := maxf(.001, 1 - absf(fx - X)) * maxf(.001, 1 - absf(fz - Z)) * (ty if k else 1 - ty)
					W += w
					for a in 6: out[a] += Vector3(probes[o + a * 3], probes[o + a * 3 + 1], probes[o + a * 3 + 2]) * w
	if W <= 0: return PackedVector3Array()
	for a in 6: out[a] /= W
	return out
