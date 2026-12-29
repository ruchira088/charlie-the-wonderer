class_name Doors
extends Node3D
## Doors that open and close: hinged leaves, the sliding glass door and the garage roller. Shapes come from the browser
## game; this moves them, and says where their leaves are for Charlie, the ball and the camera to bump into.

class Door:
	var d: Dictionary
	var k := 0.0
	var want := 0
	var wait := 0.0
	var side := 1
	var parts: Array[Node3D] = []
	var leaves: Array[Dictionary] = []
	var mats: Array[ShaderMaterial] = []
	var mid: Vector3

var list: Array[Door] = []

func _init(pack: Pack, world: World) -> void:
	for d: Dictionary in pack.meta.doors:
		var D := Door.new()
		D.d = d
		D.k = d.open
		D.want = int(d.open)
		D.side = int(d.side)
		D.mid = Vector3((d.a + d.b) / 2, d.fl, d.c) if d.X else Vector3(d.c, d.fl, (d.a + d.b) / 2)
		for p: Dictionary in d.parts:
			var g := Node3D.new()
			g.position = Pack.v3(p.at)
			add_child(g)
			D.parts.append(g)
			for m: Dictionary in p.meshes:
				var i := MeshInstance3D.new()
				i.mesh = pack.mesh(m)
				if m.mat == "glass": i.material_override = world.glass
				else:
					i.material_override = world.material(m.mat, "CUBE", d.type + d.name + str(D.mid))
					if not D.mats.has(i.material_override): D.mats.append(i.material_override)
				if m.mat == "glass": i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				g.add_child(i)
		for l: Dictionary in d.leaves: D.leaves.append({"th": l.th, "y0": l.y0, "y1": l.y1, "ax": 0.0, "az": 0.0, "bx": 0.0, "bz": 0.0})
		list.append(D)
		_pose(D)
		_light(D)

static func ss(x: float) -> float:
	return x * x * (3 - 2 * x)

static func near(l: Dictionary, x: float, z: float) -> Vector3: # distance, x, z of the nearest point
	var a := Vector2(l.ax, l.az)
	var q := Geometry2D.get_closest_point_to_segment(Vector2(x, z), a, Vector2(l.bx, l.bz))
	return Vector3(q.distance_to(Vector2(x, z)), q.x, q.y)

func _pose(D: Door) -> void:
	var d := D.d
	var k := ss(D.k)
	if d.type == "swing":
		for i in D.parts.size():
			var p: Dictionary = d.parts[i]
			var a: float = k * d.max[0 if D.side < 0 else 1]
			var r: float = p.base + a * (-D.side if d.X else D.side) * (signf(cos(p.base)) if d.X else -signf(sin(p.base)))
			var o := D.parts[i].position
			D.parts[i].rotation.y = r
			D.leaves[i].merge({"ax": o.x, "az": o.z, "bx": o.x + cos(r) * p.L, "bz": o.z - sin(r) * p.L}, true)
	elif d.type == "slide":
		var u: float = lerpf(d.a, d.park, k)
		D.parts[0].position = Vector3(u, d.y0, d.c) if d.X else Vector3(d.c, d.y0, u)
		D.leaves[0].merge({"ax": u, "az": d.c, "bx": u + d.W, "bz": d.c} if d.X else {"ax": d.c, "az": u, "bx": d.c, "bz": u + d.W}, true)
	else: # sections run up the track, round a bend and back under the ceiling
		var H: float = d.y1 - d.y0
		var R := .3
		var bend := H - .16
		var q := R * PI / 2
		for i in D.parts.size():
			var p: Dictionary = d.parts[i]
			var s: float = p.h * (p.i + .5) + k * (H + .12)
			var y := s
			var z := 0.0
			var a := 0.0
			if s > bend:
				a = minf(1, (s - bend) / q) * PI / 2
				y = bend + R * sin(a)
				z = -R * (1 - cos(a)) - maxf(0, s - bend - q)
			D.parts[i].position = Vector3(d.a + .005, d.y0 + y, d.c + z)
			D.parts[i].rotation.x = -a
		D.leaves[0].merge({"ax": d.a, "az": d.c, "bx": d.b, "bz": d.c, "y0": d.y0 - .1 + k * (H + .12)}, true)

func _light(D: Door) -> void: # each face takes the light of the room it looks into
	var d := D.d
	if d.light[0] == null or d.light[1] == null: return
	var out := PackedVector3Array()
	var k := ss(D.k)
	for i in 6:
		var a := Vector3(d.light[0][i * 3], d.light[0][i * 3 + 1], d.light[0][i * 3 + 2])
		var b := Vector3(d.light[1][i * 3], d.light[1][i * 3 + 1], d.light[1][i * 3 + 2])
		var mix := (a + b) / 2
		var axis: bool = (i >> 1) == (2 if d.X else 0)
		out.append((a if i % 2 else b).lerp(mix, 0.0 if d.type == "slide" else k) if axis else mix)
	for m in D.mats: m.set_shader_parameter("cube", out)

## the nearest door he could work from here, or an empty answer
func find(p: Vector3) -> Dictionary:
	var best: Door
	var bd := .62
	for D in list:
		var d := D.d
		if absf(p.y - d.fl) > .6: continue
		var o := {"ax": d.a, "az": d.c, "bx": d.b, "bz": d.c} if d.X else {"ax": d.c, "az": d.a, "bx": d.c, "bz": d.b}
		var q := near(o, p.x, p.z).x
		if d.type == "roll": q -= .4
		else:
			for l in D.leaves: q = minf(q, near(l, p.x, p.z).x + .15)
		if q < bd:
			bd = q
			best = D
	if not best: return {}
	var d := best.d
	return {"door": best, "d": maxf(0, bd), "x": clampf(p.x, d.a, d.b) if d.X else d.c, "z": d.c if d.X else clampf(p.z, d.a, d.b)}

func toggle(D: Door, p: Vector3, delay := 0.0) -> void:
	D.want = 0 if D.want else 1
	D.wait = delay
	if D.want and D.d.type == "swing" and D.k < .02: # it opens away from him, unless something is in the way
		var away := -1 if (p.z - D.d.c if D.d.X else p.x - D.d.c) > 0 else 1
		var m: Array = D.d.max
		var a: float = m[0 if away < 0 else 1]
		D.side = away if a > .95 or a >= m[1 if away < 0 else 0] else -away

## returns the doors that have just finished moving
func update(dt: float, pts: Array, y: float, r: float, pushing := false) -> Array[Door]:
	var done: Array[Door] = []
	for D in list:
		if D.k == D.want: continue
		D.wait -= dt
		if D.wait > 0: continue
		var was := D.k
		var before := D.leaves.duplicate(true)
		var T := 2.6 if D.d.type == "roll" else 1.3 if D.d.type == "slide" else .95
		D.k = minf(1, D.k + dt / T) if D.want else maxf(0, D.k - dt / T)
		_pose(D)
		if not D.want and absf(y - D.d.fl) < 1: # never shut on Charlie
			var hit := false
			for i in D.leaves.size():
				var l := D.leaves[i]
				if l.y0 >= y + .45: continue
				for q: Vector2 in pts:
					var n := near(l, q.x, q.y).x
					if n < r + l.th + .03 and (D.d.type == "roll" or n < near(before[i], q.x, q.y).x): hit = true
			if hit:
				if pushing and D.d.type=="swing" and was>.05: D.want = 1
				D.k = was
				_pose(D)
				continue
		_light(D)
		if D.k == D.want: done.append(D)
	return done

func collide(p: Vector3, y: float, r: float, h: float, step: float) -> Vector3:
	for D in list:
		if absf(D.mid.x - p.x) > 4 or absf(D.mid.z - p.z) > 4: continue
		for l in D.leaves:
			if l.y0 >= y + h or l.y1 <= y + step: continue
			var n := near(l, p.x, p.z)
			var R: float = r + l.th
			if n.x >= R: continue
			if n.x > 1e-5:
				p.x += (p.x - n.y) * (R - n.x) / n.x
				p.z += (p.z - n.z) * (R - n.x) / n.x
			elif D.d.X: p.z += R
			else: p.x += R
	return p

func cast(o: Vector3, d: Vector3, t: float) -> float:
	for D in list:
		for l in D.leaves:
			var ex: float = l.bx - l.ax
			var ez: float = l.bz - l.az
			var det := d.x * ez - d.z * ex
			if absf(det) < 1e-6: continue
			var qx: float = l.ax - o.x
			var qz: float = l.az - o.z
			var a := (qx * ez - qz * ex) / det
			var b := (qx * d.z - qz * d.x) / det
			if a <= 0 or a >= t or b < 0 or b > 1: continue
			var Y := o.y + d.y * a
			if Y > l.y0 and Y < l.y1: t = maxf(0, a - .03)
	return t
