class_name World
extends Node3D
## Builds the house, the garden and the street from the files tools/godot/export.mjs writes.

const HOUSE := 1 ## layers: the house and everything in it
const CHARLIE := 2
const SHADE := 4 ## the sparse coat that only casts his shadow
const GHOST := 16 ## what only the floor mirror shows: his body and a sparse coat
const SUN := 32 ## the suns themselves, which the floor mirror does without
const SOFT := 8 ## pile and grass: too fine for reflections
const SHELLS := 18

var pack := Pack.new("world")
var data: Dictionary = pack.meta
var mats := {}
var shaders := {}
var pics := {}
var lightmap: ImageTexture
var glass := ShaderMaterial.new()
var doors: Doors
var space: Space
var env := Environment.new()
var sun := DirectionalLight3D.new() ## lights the house, with his shadow in it
var own_sun := DirectionalLight3D.new() ## lights Charlie, whose coat works out its own shade
var sun_dir: Vector3
var furniture: Array = [] ## [mesh, zone]
var outer: Array = [] ## trees that can't be seen from some rooms
var lawns: Array = []
var occ := Image.create_empty(8, 1, false, Image.FORMAT_RGBAF)
var occ_tex: ImageTexture
var probes: Array[ReflectionProbe] = []

signal progress(part: float)

func pic(n: String) -> Texture2D:
	if not pics.has(n): pics[n] = load("res://assets/tex/" + n)
	return pics[n]

func shader(base: String, mode: String, defs: Array) -> Shader:
	defs.sort()
	var key := base + mode + "".join(defs)
	if not shaders.has(key):
		var s := Shader.new()
		var code := "shader_type spatial;\nrender_mode %s;\n" % mode
		for d: String in defs: code += "#define %s\n" % d
		if base == "room": code += data.effects + "\n"
		s.code = code + "#include \"res://shaders/%s.gdshaderinc\"\n" % base
		shaders[key] = s
	return shaders[key]

static func linear(c: Array) -> Vector3:
	if maxf(c[0], maxf(c[1], c[2])) > 1: return Vector3(c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2)
	var k := Color(c[0], c[1], c[2]).srgb_to_linear()
	return Vector3(k.r, k.g, k.b)

func material(name: String, kind: String, own := "", pile := false) -> ShaderMaterial:
	var key := name + kind + own + str(pile)
	if mats.has(key): return mats[key]
	var d: Dictionary = data.mats[name]
	var defs := [kind, "SHINE " + (".24" if d.out else ".55")]
	if data.responses[name] != "": defs.append(data.responses[name])
	if d.out: defs.append("OUTSIDE")
	if d.get("floor"): defs.append("POLISHED")
	if not d.solid and kind != "CUBE": defs.append("CUTS")
	if d.get("leafy"): defs.append("LEAFY")
	if d.get("ds"): defs.append("TWO_SIDED")
	if d.get("vary"): defs.append("VARY")
	if d.get("tint"): defs.append("TINT")
	if d.get("sheen"): defs.append("SHEEN")
	if name == "parkgrass": defs.append("MEADOW")
	if name.begins_with("brick") or name.begins_with("render"): defs.append("SPLASHED")
	if pile: defs.append("PILE")
	var m := ShaderMaterial.new()
	m.shader = shader("room", "cull_disabled" if d.get("ds") else "cull_back", defs)
	var set := func(k: String, v: Variant) -> void: m.set_shader_parameter(k, v)
	set.call("color", linear(d.color))
	set.call("rough", d.rough)
	set.call("metal", d.get("metal", 0))
	if d.get("tex"):
		set.call("has_tex", true)
		set.call("tex", pic(d.tex + ".jpg"))
		if d.get("n") and not pile:
			set.call("bumpy", d.n)
			set.call("tex_n", pic(d.tex + "_n.jpg"))
		if d.rmap:
			set.call("has_rough", true)
			set.call("tex_r", pic(d.tex + "_r.jpg"))
	if d.get("emit"):
		set.call("emit", Vector3(d.emit[0], d.emit[1], d.emit[2]) * d.e)
		set.call("emit_map", bool(d.get("emitMap", 0)))
	set.call("vary_amount", d.get("vary", 0))
	set.call("tint", d.get("tint", 0))
	if d.get("coat"): set.call("lacquer", .2)
	if kind == "MAP": set.call("lightmap", lightmap)
	if pile:
		set.call("pile", d.fuzz)
		set.call("cell", d.cell)
		set.call("metres", d.s)
		set.call("shells", SHELLS)
	mats[key] = m
	return m

func _add(mesh: Mesh, m: Material, shadow := true, layer := HOUSE) -> MeshInstance3D:
	var i := MeshInstance3D.new()
	i.mesh = mesh
	i.material_override = m
	i.layers = layer
	if not shadow: i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(i)
	return i

func _many(mesh: Mesh, m: Material, buffer: PackedFloat32Array, n: int, shadow: bool, layer: int, colours := false) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = colours
	mm.mesh = mesh
	mm.instance_count = n
	mm.buffer = buffer
	var i := MultiMeshInstance3D.new()
	i.multimesh = mm
	i.material_override = m
	i.layers = layer
	if not shadow: i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(i)
	return i

static func same(n: int) -> PackedFloat32Array: # n copies standing in the same place
	var b := PackedFloat32Array()
	b.resize(n * 12)
	for i in n:
		b[i * 12] = 1
		b[i * 12 + 5] = 1
		b[i * 12 + 10] = 1
	return b

func build() -> void:
	sun_dir = Pack.v3(data.sun.dir)
	occ_tex = ImageTexture.create_from_image(occ)
	RenderingServer.global_shader_parameter_set("occluders", occ_tex)
	var lm := FileAccess.get_file_as_bytes("res://assets/lightmap.bin")
	lightmap = ImageTexture.create_from_image(Image.create_from_data(int(data.lightmap[0]), int(data.lightmap[1]), false, Image.FORMAT_RGBAH, lm))
	glass.shader = load("res://shaders/glass.gdshader")
	_sky()
	await _step(.1)
	var n := 0
	for s: Dictionary in data.surfaces:
		var d: Dictionary = data.mats[s.mat]
		var mesh := pack.mesh(s)
		var corners: bool = s.has("b")
		var i := _add(mesh, material(s.mat, "CORNERS" if corners else "MAP"), not d.has("emit"))
		if corners: furniture.append([i, s.zone])
		if d.get("fuzz"):
			var p := _many(mesh, material(s.mat, "CORNERS", "", true), same(SHELLS), SHELLS, false, SOFT)
			var box := mesh.get_aabb()
			p.visibility_range_end = 3.6 + box.size.length() / 2
			furniture.append([p, s.zone])
		n += 1
		if n % 24 == 0: await _step(.1 + .4 * n / data.surfaces.size())
	_panes()
	doors = Doors.new(pack, self)
	add_child(doors)
	space = Space.new(pack)
	space.doors = doors
	await _step(.55)
	_trees()
	await _step(.65)
	_props()
	await _step(.8)
	_lawns()
	_probes()
	await _step(.9)

func _step(p: float) -> void:
	progress.emit(p)
	await get_tree().process_frame

func _sky() -> void:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/sky.gdshader")
	m.set_shader_parameter("pano", pic("sky.hdr"))
	m.set_shader_parameter("spin", data.sky.spin)
	var h := Pack.v3(data.sky.horizon)
	m.set_shader_parameter("horizon", h)
	m.set_shader_parameter("sun_dir", sun_dir)
	h *= 1.15
	RenderingServer.global_shader_parameter_set("haze", Vector4(h.x, h.y, h.z, .0042))
	var sky := Sky.new()
	sky.sky_material = m
	sky.radiance_size = Sky.RADIANCE_SIZE_512
	sky.process_mode = Sky.PROCESS_MODE_QUALITY
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	# no screen-space shading: corners are already dark in the baked light
	env.ssr_enabled = true
	env.ssr_max_steps = 96
	env.ssr_fade_in = .05
	env.ssr_fade_out = 3.0
	env.ssr_depth_tolerance = .25
	env.glow_enabled = true
	env.glow_intensity = .35
	env.glow_bloom = .02
	env.glow_hdr_threshold = 1.6
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.1
	env.adjustment_saturation = 1.12
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var e := Pack.v3(data.sun.E)
	for l: DirectionalLight3D in [sun, own_sun]:
		add_child(l)
		l.look_at_from_position(sun_dir, Vector3.ZERO)
		l.light_color = Color(e.x / e.x, e.y / e.x, e.z / e.x).linear_to_srgb()
		l.light_energy = e.x / PI
		l.light_angular_distance = .53
		l.shadow_enabled = true
		l.layers = SUN
		l.shadow_bias = .03
		l.shadow_normal_bias = 1.0
	sun.light_cull_mask = HOUSE | SOFT
	sun.shadow_caster_mask = HOUSE | SHADE | CHARLIE
	sun.directional_shadow_max_distance = 34
	sun.directional_shadow_split_1 = .06
	sun.directional_shadow_split_2 = .18
	sun.directional_shadow_split_3 = .45
	sun.directional_shadow_blend_splits = true
	own_sun.light_cull_mask = CHARLIE | GHOST
	own_sun.shadow_caster_mask = HOUSE
	own_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	own_sun.directional_shadow_max_distance = 7
	own_sun.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	sun.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY

func _panes() -> void:
	var p := pack.bytes(data.panes).to_vector3_array()
	var n := PackedVector3Array()
	for i in range(0, p.size(), 3):
		var k := (p[i + 1] - p[i]).cross(p[i + 2] - p[i]).normalized()
		n.append_array([k, k, k])
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = p
	a[Mesh.ARRAY_NORMAL] = n
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	_add(m, glass, false)

func _instanced(t: Dictionary, m: Material, shadow: bool) -> MultiMeshInstance3D:
	var n := int(t.count)
	var M := pack.floats(t.m)
	var C := pack.floats(t.c)
	var b := PackedFloat32Array()
	for i in n:
		b.append_array(M.slice(i * 12, i * 12 + 12))
		b.append_array(C.slice(i * 4, i * 4 + 4))
	return _many(pack.mesh(t), m, b, n, shadow, HOUSE, true)

func _thing(defs: Array, two: bool) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader("things", ("cull_disabled" if two else "cull_back") + (", alpha_to_coverage" if "SCISSOR" in defs else ""), defs)
	return m

func _lit(m: ShaderMaterial, l: Array) -> void:
	m.set_shader_parameter("up_light", Vector3(l[0], l[1], l[2]))
	m.set_shader_parameter("down_light", Vector3(l[3], l[4], l[5]))
	m.set_shader_parameter("side_light", Vector3(l[6], l[7], l[8]))

func _trees() -> void:
	for t: Dictionary in data.trees:
		var m := _thing(["SWAY", "OUTSIDE", "CUTS", "LEAFY"] if t.leaf else ["SWAY", "OUTSIDE", "CUTS"], t.leaf)
		m.set_shader_parameter("color", Pack.v3(t.col))
		m.set_shader_parameter("has_tex", true)
		m.set_shader_parameter("tex", pic(t.tex))
		m.set_shader_parameter("rough", .55 if t.leaf else .95)
		if not t.leaf:
			m.set_shader_parameter("bumpy", 1.0)
			m.set_shader_parameter("tex_n", pic("bark_n.jpg"))
		m.set_shader_parameter("tall", data.treeHeights[t.kind])
		_lit(m, t.light)
		var i := _instanced(t, m, t.shadow)
		i.extra_cull_margin = .5
		outer.append(i)
	for s: Dictionary in data.stones:
		var m := _thing(["OUTSIDE"], false)
		m.set_shader_parameter("rough", .82)
		_lit(m, s.light)
		_instanced(s, m, false)

func _props() -> void:
	var made := {}
	for p: Dictionary in data.props:
		var path := "res://assets/props/%s/%s.gltf" % [p.id, p.id]
		if not made.has(path): made[path] = (load(path) as PackedScene).instantiate()
		var root: Node3D = made[path]
		var rx := RegEx.create_from_string(p.pick)
		var parts: Array = [] # [mesh node, its place]
		var o := Vector3.INF
		var todo: Array = [[root, Transform3D.IDENTITY, null]]
		while todo.size():
			var it: Array = todo.pop_front()
			var node: Node = it[0]
			var xf: Transform3D = it[1]
			var hit: Variant = it[2]
			if node is Node3D:
				if node != root: xf = xf * node.transform
				if node != root and hit == null and rx.search(node.name): hit = xf.origin
				if node is MeshInstance3D and (hit != null or p.pick == "."):
					if o == Vector3.INF: o = hit if hit != null else xf.origin
					parts.append([node, xf])
			for c in node.get_children(): todo.append([c, xf, hit])
		if parts.is_empty(): push_warning("prop not found: " + p.id)
		var holder := Node3D.new()
		holder.position = Vector3(p.x, p.y, p.z)
		holder.rotation = Vector3(p.get("rx", 0), p.get("ry", 0), p.get("rz", 0))
		var s: Variant = p.get("s", 1)
		holder.scale = Pack.v3(s) if s is Array else Vector3.ONE * float(s if s else 1)
		add_child(holder)
		var l: Array = p.light
		var side := []
		for c in 3: side.append((l[c] + l[3 + c] + l[12 + c] + l[15 + c]) / 4)
		for it: Array in parts:
			var src: MeshInstance3D = it[0]
			var i := MeshInstance3D.new()
			i.mesh = src.mesh
			i.transform = Transform3D(Basis.IDENTITY, Vector3(-o.x, 0, -o.z)) * (it[1] as Transform3D)
			for k in src.mesh.get_surface_count():
				var was: StandardMaterial3D = src.mesh.surface_get_material(k)
				if was == null: continue
				var clear := was.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED
				if clear and "lass" in was.resource_name:
					i.set_surface_override_material(k, glass)
					continue
				var defs := ["CUTS"]
				if not p.get("in"): defs.append("OUTSIDE")
				if clear: defs.append_array(["SCISSOR", "LEAFY"])
				var m := _thing(defs, clear or was.cull_mode == BaseMaterial3D.CULL_DISABLED)
				var c := was.albedo_color.srgb_to_linear()
				if p.get("tint"): c = Color(p.tint).srgb_to_linear()
				m.set_shader_parameter("color", Vector3(c.r, c.g, c.b))
				if was.albedo_texture:
					m.set_shader_parameter("has_tex", true)
					m.set_shader_parameter("tex", was.albedo_texture)
				if was.normal_texture and was.normal_enabled:
					m.set_shader_parameter("bumpy", was.normal_scale)
					m.set_shader_parameter("tex_n", was.normal_texture)
				if was.roughness_texture:
					m.set_shader_parameter("has_rough", true)
					m.set_shader_parameter("orm", true)
					m.set_shader_parameter("tex_r", was.roughness_texture)
				m.set_shader_parameter("rough", p.get("rough", was.roughness))
				m.set_shader_parameter("metal", was.metallic)
				_lit(m, [l[6], l[7], l[8], l[9], l[10], l[11]] + side)
				i.set_surface_override_material(k, m)
			if p.get("in"): i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF # the bake already grounds them
			holder.add_child(i)
	for k: String in made: made[k].free()

func _lawns() -> void:
	var sp := space
	var rects := [
		[-7.63, -16.65, 6.55, -13.35, -.116, 0], [sp.gx(1040), sp.gz(2175), 6.95, 12.6, -.116, 0],
		[-2.1, 14.1, 15.1, 15.8, -.14, 1], [-16.2, 14.1, -7.7, 15.8, -.14, 1],
		[7.4, 8.4, 14.6, 12.6, -.126, 1], [-13, 8.6, -8.4, 12.6, -.126, 1],
	]
	var v := PackedVector3Array()
	var ix := PackedInt32Array()
	for b in 64:
		var o := v.size()
		v.append_array([Vector3(-1, 0, b), Vector3(1, 0, b), Vector3(-.85, .5, b), Vector3(.85, .5, b), Vector3(0, 1, b)])
		for k: int in [0, 1, 2, 1, 3, 2, 2, 3, 4]: ix.append(o + k)
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_INDEX] = ix
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	for c: Array in [[768, .0086, .0013, false], [704, .03, .0036, true]]:
		var m := ShaderMaterial.new()
		m.shader = load("res://shaders/turf.gdshader")
		m.set_shader_parameter("across", c[0])
		m.set_shader_parameter("spacing", c[1])
		m.set_shader_parameter("wide", c[2])
		m.set_shader_parameter("outer", c[3])
		var R := []
		var K := []
		for r: Array in rects:
			R.append(Vector4(r[0], r[1], r[2], r[3]))
			K.append(Vector2(r[4], r[5]))
		m.set_shader_parameter("rects", R)
		m.set_shader_parameter("kinds", K)
		var n: int = c[0] * c[0] / 64
		var i := _many(mesh, m, same(n), n, false, SOFT)
		i.multimesh.custom_aabb = AABB(Vector3(-30, -1, -30), Vector3(60, 3, 60))
		lawns.append(i)

func _probes() -> void: # every room mirrors its own walls
	for r: Array in data.rooms:
		var p := ReflectionProbe.new()
		var lo := Vector3(r[0], r[1], r[2])
		var hi := Vector3(r[3], r[4], r[5])
		p.position = (lo + hi) / 2
		p.size = hi - lo + Vector3.ONE * .04
		p.origin_offset = Vector3(r[6], r[1] + 1.45, r[7]) - p.position
		p.box_projection = true
		p.interior = true
		p.ambient_mode = ReflectionProbe.AMBIENT_DISABLED
		p.enable_shadows = true
		p.cull_mask = HOUSE
		p.reflection_mask = HOUSE | CHARLIE | SOFT | GHOST
		p.max_distance = 40
		p.blend_distance = .1
		p.update_mode = ReflectionProbe.UPDATE_ONCE
		add_child(p)
		probes.append(p)

## leave out what can't be seen from here
func cull(me: Vector3, cam: Vector3) -> void:
	var up := me.y > 2.4
	var indoors := space.inside(me)
	var low := me.y < 1 and indoors
	for f: Array in furniture: f[0].visible = not ((low and f[1][0] == "u") or (up and f[1][0] == "b"))
	for l: Node3D in lawns: l.visible = not space.inside(me) and (cam.z < -11 or cam.z > 5)
	for l: MultiMeshInstance3D in lawns: (l.material_override as ShaderMaterial).set_shader_parameter("middle", Vector2(me.x, me.z))

func shade_by(spots: Array) -> void: # where Charlie blocks light: 8 balls, as Color(x, y, z, radius)
	for i in 8: occ.set_pixel(i, 0, spots[i])
	occ_tex.update(occ)
