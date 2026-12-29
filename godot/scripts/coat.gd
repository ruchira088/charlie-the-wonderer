class_name Coat
extends Node3D
## Charlie's hair on the graphics chip: a million strands that swing, lie on his body and shade each other.
## Each frame runs swing -> strands -> density -> gather -> shade -> light (shaders/*.glsl), then fur.gdshader draws the result.

const HAIR := 0.000072 ## half the thickness of a hair before its own variation
const BUNDLE := 64 ## hairs per drawn instance
const DIM := Vector3i(96, 128, 160)
const NB := 30

var wet := 0.0
var pack: Pack
var strands: int
var guides: int
var rd: RenderingDevice
var buf := {}
var tex := {}
var pipes := {}
var sets := {}
var mat := ShaderMaterial.new()
var shadow_mat := ShaderMaterial.new()
var ghost_mat := ShaderMaterial.new()
var fine: MultiMeshInstance3D
var plain: MultiMeshInstance3D
var shadow: MultiMeshInstance3D
var ghost: MultiMeshInstance3D ## a sparse coat for the floor mirror
var points := Texture2DRD.new()
var roots := Texture2DRD.new()
var lit_room := Texture2DRD.new()
var lit_sun := Texture2DRD.new()
var vis_a := Texture3DRD.new()
var vis_b := Texture3DRD.new()
var frame := PackedByteArray()
var reset := 3
var turn := 0
var was_dt := 1 / 60.0
var was_rows := PackedFloat32Array()
var fresh := 0 ## frames for which all of the light is worked out anew
var last_xf: Transform3D
var draw_count := 0
var share := 1.0
var close := false ## near enough to draw each hair with all its bends
var want_all := false
var paused := false ## for measuring only

func _init(p: Pack) -> void:
	pack = p
	strands = int(p.meta.strands)
	guides = int(p.meta.guides)

func _ready() -> void:
	rd = RenderingServer.get_rendering_device()
	_buffers()
	_draws()

func _storage(name: String, data: PackedByteArray, size := 0) -> void:
	if data.is_empty(): data.resize(size)
	buf[name] = rd.storage_buffer_create(data.size(), data)

func _image(name: String, fmt: int, w: int, h: int, d := 1) -> void:
	var f := RDTextureFormat.new()
	f.format = fmt
	f.width = w
	f.height = h
	f.depth = d
	f.texture_type = RenderingDevice.TEXTURE_TYPE_3D if d > 1 else RenderingDevice.TEXTURE_TYPE_2D
	f.usage_bits = RenderingDevice.TEXTURE_USAGE_STORAGE_BIT | RenderingDevice.TEXTURE_USAGE_SAMPLING_BIT | RenderingDevice.TEXTURE_USAGE_CAN_COPY_FROM_BIT
	tex[name] = rd.texture_create(f, RDTextureView.new())

func _buffers() -> void:
	var strand := pack.bytes(pack.meta.strand)
	_storage("curve", pack.bytes(pack.meta.curve))
	_storage("strand", strand)
	_storage("guide", pack.bytes(pack.meta.guide))
	for n in ["pos", "old", "delta"]: _storage(n, PackedByteArray(), guides * 10 * 16)
	_storage("count", PackedByteArray(), DIM.x * DIM.y * DIM.z * 4)
	frame.resize((NB * 3 + 4 + 48 + 2 + 2 + 3 + 1 + 2 + 7) * 16)
	_storage("frame", frame)
	var rows := ceili(strands / 400.0)
	_image("points", RenderingDevice.DATA_FORMAT_R32G32B32A32_SFLOAT, 4000, rows)
	_image("roots", RenderingDevice.DATA_FORMAT_R16G16B16A16_SFLOAT, 4000, ceili(strands / 4000.0))
	_image("density", RenderingDevice.DATA_FORMAT_R16_SFLOAT, DIM.x, DIM.y, DIM.z)
	_image("vis_a", RenderingDevice.DATA_FORMAT_R16G16B16A16_SFLOAT, DIM.x, DIM.y, DIM.z)
	_image("vis_b", RenderingDevice.DATA_FORMAT_R16G16B16A16_SFLOAT, DIM.x, DIM.y, DIM.z)
	for n in ["lit_room", "lit_sun"]: _image(n, RenderingDevice.DATA_FORMAT_R16G16B16A16_SFLOAT, 4000, rows)
	points.texture_rd_rid = tex.points
	lit_room.texture_rd_rid = tex.lit_room
	lit_sun.texture_rd_rid = tex.lit_sun
	roots.texture_rd_rid = tex.roots
	vis_a.texture_rd_rid = tex.vis_a
	vis_b.texture_rd_rid = tex.vis_b
	_storage("look", pack.bytes(pack.meta.look)) # colour, and how far the tip is stained

	var st := RDSamplerState.new()
	st.min_filter = RenderingDevice.SAMPLER_FILTER_LINEAR
	st.mag_filter = RenderingDevice.SAMPLER_FILTER_LINEAR
	var smp := rd.sampler_create(st)
	var need := {
		"swing": ["curve", "strand", "guide", "frame", "pos", "old", "delta"],
		"strands": ["curve", "strand", "guide", "frame", "delta", "points", "roots"],
		"density": ["curve", "strand", "guide", "frame", "points", "count"],
		"gather": ["curve", "strand", "guide", "frame", "count", "density"],
		"shade": ["curve", "strand", "guide", "frame", "density_s", "vis_a", "vis_b"],
		"light": ["curve", "strand", "guide", "frame", "points", "roots", "vis_a_s", "vis_b_s", "look", "lit_room", "lit_sun"],
	}
	var slot := {"curve": 0, "strand": 1, "guide": 2, "frame": 3, "pos": 4, "old": 5, "delta": 6, "points": 7, "roots": 8, "count": 9, "density": 10, "density_s": 11, "vis_a": 12, "vis_b": 13, "vis_a_s": 14, "vis_b_s": 15, "look": 16, "lit_room": 17, "lit_sun": 18}
	for n: String in need:
		var file: RDShaderFile = load("res://shaders/%s.glsl" % n)
		var spirv := file.get_spirv()
		if spirv.compile_error_compute != "": push_error(n + ": " + spirv.compile_error_compute)
		var sh := rd.shader_create_from_spirv(spirv)
		var list: Array[RDUniform] = []
		for u: String in need[n]:
			var r := RDUniform.new()
			r.binding = slot[u]
			if u.ends_with("_s"):
				r.uniform_type = RenderingDevice.UNIFORM_TYPE_SAMPLER_WITH_TEXTURE
				r.add_id(smp)
				r.add_id(tex[u.trim_suffix("_s")])
			elif buf.has(u):
				r.uniform_type = RenderingDevice.UNIFORM_TYPE_STORAGE_BUFFER
				r.add_id(buf[u])
			else:
				r.uniform_type = RenderingDevice.UNIFORM_TYPE_IMAGE
				r.add_id(tex[u])
			list.append(r)
		pipes[n] = rd.compute_pipeline_create(sh)
		sets[n] = rd.uniform_set_create(list, sh, 0)

## a flat bundle of hairs: x = side, y = point along the hair, z = which hair of the bundle
func _bundle(steps: Array) -> ArrayMesh:
	var v := PackedVector3Array()
	var ix := PackedInt32Array()
	for s in BUNDLE:
		for k in steps.size():
			var b := v.size()
			v.append(Vector3(-1, steps[k], s))
			v.append(Vector3(1, steps[k], s))
			if k: ix.append_array([b - 2, b - 1, b, b - 1, b + 1, b])
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, 0)
	return m

func _draws() -> void:
	mat.shader = load("res://shaders/fur.gdshader")
	shadow_mat.shader = load("res://shaders/fur_shadow.gdshader")
	ghost_mat.shader = mat.shader
	ghost_mat.set_shader_parameter("half_width", HAIR * strands / 60000)
	for m: ShaderMaterial in [mat, shadow_mat, ghost_mat]:
		m.set_shader_parameter("points", points)
		m.set_shader_parameter("roots", roots)
	for m: ShaderMaterial in [mat, ghost_mat]:
		m.set_shader_parameter("lit_room", lit_room)
		m.set_shader_parameter("lit_sun", lit_sun)
	fine = _multi(_bundle(range(10)), mat, strands / BUNDLE)
	plain = _multi(_bundle([0, 2, 4, 6, 8, 9]), mat, strands / BUNDLE)
	shadow = _multi(_bundle([0, 3, 6, 9]), shadow_mat, strands / BUNDLE / 10)
	ghost = _multi(_bundle([0, 4, 9]), ghost_mat, 60000 / BUNDLE)
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY

func _multi(mesh: Mesh, m: Material, n: int) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = n
	var b := PackedFloat32Array()
	b.resize(n * 12)
	for i in n:
		b[i * 12] = 1
		b[i * 12 + 5] = 1
		b[i * 12 + 10] = 1
	mm.buffer = b
	mm.custom_aabb = AABB(Vector3(-.4, -.15, -.5), Vector3(.8, .9, 1))
	var i := MultiMeshInstance3D.new()
	i.multimesh = mm
	i.material_override = m
	i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	i.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(i)
	return i

## which pictures and lights each copy of the coat takes part in
func layers_all(mask: int) -> void:
	fine.layers = World.CHARLIE
	plain.layers = World.CHARLIE
	shadow.layers = World.SHADE
	ghost.layers = World.GHOST
	ghost.visible = mask & World.GHOST

## rows: 3 per bone; cones: pairs of Vector4; everything in Charlie's space, whose place in the world is xf
func commit(dt: float, xf: Transform3D, rows: PackedFloat32Array, cones: PackedFloat32Array, sun: Vector3, floor_y: float, wind: Vector3, time: float, coat: bool, amb: PackedVector3Array, cam: Camera3D) -> void:
	# how many hairs, and how wide: far away they are finer than a pixel, so fewer and wider ones cover the same area
	var h := float(get_viewport().get_visible_rect().size.y) * get_viewport().scaling_3d_scale
	var far := maxf(.2, cam.global_position.distance_to(xf * Vector3(0, .2, 0)) - .12)
	var px := 2.0 * tan(deg_to_rad(cam.fov) / 2) / h * far
	var part := 1.0 if want_all else clampf(HAIR * 2 / (px * .28), .3, 1.0) * share
	var n := maxi(1, int(strands * part) / BUNDLE)
	draw_count = n * BUNDLE
	close = want_all or far < .75
	fine.visible = close
	plain.visible = not close
	(fine if close else plain).multimesh.visible_instance_count = n
	var k := 1e6 / draw_count
	mat.set_shader_parameter("half_width", HAIR * k)
	shadow_mat.set_shader_parameter("half_width", HAIR * 1e6 / (shadow.multimesh.instance_count * BUNDLE) * .75)

	# half of the light at a time is too slow for a shake of the head
	if was_rows.size() == rows.size():
		for i in rows.size():
			if absf(rows[i] - was_rows[i]) > .07:
				fresh = maxi(fresh, 2)
				break
	was_rows = rows
	var inv := xf.affine_inverse()
	if last_xf == Transform3D(): last_xf = xf
	# most of his movement carries the hair along, the rest is felt as a pull
	var keep := xf.origin.lerp(last_xf.origin, .45)
	if xf.origin.distance_to(last_xf.origin) > .4: reset = 2
	var carry := inv * Transform3D(xf.basis.slerp(last_xf.basis, .8), keep)
	last_xf = xf
	var f := PackedFloat32Array()
	f.append_array(rows)
	for c in 3: f.append_array([carry.basis[c].x, carry.basis[c].y, carry.basis[c].z, 0])
	f.append_array([carry.origin.x, carry.origin.y, carry.origin.z, 1])
	var A := PackedFloat32Array()
	var B := PackedFloat32Array()
	A.resize(96)
	B.resize(96)
	for i in cones.size() / 8:
		for j in 4:
			A[i * 4 + j] = cones[i * 8 + j]
			B[i * 4 + j] = cones[i * 8 + 4 + j]
	f.append_array(A)
	f.append_array(B)
	var bx: Array = pack.meta.box
	f.append_array([bx[0][0], bx[0][1], bx[0][2], clampf(dt / was_dt, .4, 2.5), bx[1][0], bx[1][1], bx[1][2], 0])
	was_dt = maxf(dt, .001)
	var ib := inv.basis
	var g := ib * Vector3(0, -9.8, 0)
	f.append_array([g.x, g.y, g.z, clampf(dt, 0, 1.0 / 30)])
	var w := ib * wind
	f.append_array([w.x, w.y, w.z, time])
	for a: Vector3 in [Vector3.RIGHT, Vector3.UP, Vector3.BACK]:
		var q := ib * a
		f.append_array([q.x, q.y, q.z, 0])
	var s := ib * sun
	f.append_array([s.x, s.y, s.z, wet, floor_y, -1.0 if reset > 0 or fresh > 0 or paused else float(turn), 1.0 if reset > 0 else 0.0, 1.0 if coat else 0.0])
	var half := reset == 0 and fresh == 0 and not paused
	fresh = maxi(0, fresh - 1)
	turn = 1 - turn
	reset = maxi(0, reset - 1)
	var bytes := f.to_byte_array()
	var splat := strands / 5
	bytes.append_array(PackedInt32Array([draw_count, guides, strands, splat]).to_byte_array())
	var last := PackedFloat32Array()
	for a in amb: last.append_array([a.x, a.y, a.z, 0])
	var eye := inv * cam.global_position
	last.append_array([eye.x, eye.y, eye.z, 1.0 if close else 0.0])
	bytes.append_array(last.to_byte_array())
	if not paused or reset > 0: RenderingServer.call_on_render_thread(_run.bind(bytes, maxi(draw_count, splat), splat, draw_count, half))

func _run(bytes: PackedByteArray, n: int, splat: int, lit: int, half: bool) -> void:
	rd.buffer_update(buf.frame, 0, bytes.size(), bytes)
	_pass("swing", ceili(guides / 64.0), 1, 1)
	_pass("strands", 1024, ceili(n / 65536.0), 1)
	_pass("density", 1024, ceili(splat / 65536.0), 1)
	_pass("gather", DIM.x / 8, DIM.y / 8, DIM.z / 4)
	_pass("shade", DIM.x / 8, DIM.y / 8, DIM.z / (8 if half else 4))
	_pass("light", 1024, ceili(lit / 65536.0), 1)

func _pass(n: String, x: int, y: int, z: int) -> void:
	var l := rd.compute_list_begin()
	rd.compute_list_bind_compute_pipeline(l, pipes[n])
	rd.compute_list_bind_uniform_set(l, sets[n], 0)
	rd.compute_list_dispatch(l, x, y, z)
	rd.compute_list_end()

func debug() -> void:
	RenderingServer.call_on_render_thread(func():
		var p := rd.texture_get_data(tex.points, 0).to_float32_array()
		for s in [0, 1, 400, 100000, 199999]:
			var o: int = int(s) * 40
			if o + 40 <= p.size(): print(s, " ", p.slice(o, o + 4), p.slice(o + 36, o + 40))
		var d := rd.buffer_get_data(buf.delta).to_float32_array()
		print("delta ", d.slice(0, 40))
		var r := rd.texture_get_data(tex.roots, 0)
		print("root ", [r.decode_half(0), r.decode_half(2), r.decode_half(4), r.decode_half(6)])
		var v := rd.texture_get_data(tex.density, 0)
		var m := 0.0
		for i in range(0, v.size(), 2): m = maxf(m, v.decode_half(i))
		print("density max ", m)
		print("frame ", rd.buffer_get_data(buf.frame).slice(-32).to_int32_array(), rd.buffer_get_data(buf.frame).size())
		print("curve ", rd.buffer_get_data(buf.curve, 0, 32), rd.buffer_get_data(buf.guide, 0, 32), pipes, sets))
