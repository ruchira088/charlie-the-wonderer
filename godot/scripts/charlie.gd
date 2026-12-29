class_name Charlie
extends Node3D
## Charlie's body: skeleton, skin, face, collar and clothes. His hair is in coat.gd, the way he moves in animator.gd.

var pack := Pack.new("charlie")
var names := {} ## bone name -> number
var parent := PackedInt32Array()
var home: Array[Vector3] = [] ## where each bone sits in the standing pose, in his space
var at: Array[Vector3] = [] ## offset from its parent
var q: Array[Quaternion] = [] ## turn relative to its parent
var gq: Array[Quaternion] = [] ## turn in his space
var gp: Array[Vector3] = [] ## place in his space
var joints: Array[Node3D] = []
var parts := {} ## named pieces: eyes, lids, tongue, tag...
var mats: Array[ShaderMaterial] = []
var coat: Coat
var cloth: MeshInstance3D
var knit: ShaderMaterial
var plaid: ShaderMaterial
var tongue_home := Vector3(0, -.0022, .029)
var outfit := 0
var rows := PackedFloat32Array()
var sum := PackedVector4Array()

## his body as rounded cones, for hair to lie on and for light to stop at: bone, from, to, thickness at both ends
const H := Vector3(0, .3, .165)
var CONES := [
	["chest", Vector3(0, .185, .045), Vector3(0, .180, .092), .058, .050],
	["spine", Vector3(0, .19, .05), Vector3(0, .19, -.08), .056, .052],
	["hips", Vector3(0, .187, -.085), Vector3(0, .187, -.115), .053, .050],
	["neck", Vector3(0, .205, .085), Vector3(0, .268, .135), .046, .038],
	["head", H + Vector3(0, .006, -.012), H + Vector3(0, .012, .010), .043, .039],
	["head", H + Vector3(0, -.012, .012), H + Vector3(0, -.018, .046), .028, .016],
	["jaw", H + Vector3(0, -.033, .012), H + Vector3(0, -.036, .046), .014, .009],
]

func _init() -> void:
	for b: Dictionary in pack.meta.bones:
		var i := names.size()
		names[b.n] = i
		var p := Pack.v3(b.p)
		home.append(p)
		parent.append(names[b.parent] if b.parent else -1)
		at.append(p - home[parent[i]] if b.parent else p)
		q.append(Quaternion.IDENTITY)
		gq.append(Quaternion.IDENTITY)
		gp.append(p)
		var j := Node3D.new()
		j.position = p
		add_child(j)
		joints.append(j)
	for s: String in ["L", "R"]:
		var x := 1.0 if s == "L" else -1.0
		CONES.append(["fUp" + s, Vector3(x * .04, .17, .075), Vector3(x * .044, .105, .06), .030, .020])
		CONES.append(["fLo" + s, Vector3(x * .044, .105, .06), Vector3(x * .044, .035, .07), .019, .014])
		CONES.append(["hUp" + s, Vector3(x * .036, .17, -.115), Vector3(x * .044, .108, -.088), .038, .024])
		CONES.append(["hLo" + s, Vector3(x * .044, .105, -.088), Vector3(x * .045, .052, -.142), .022, .0135])
	rows.resize(names.size() * 12)
	_skin()
	_pieces()
	coat = Coat.new(pack)
	add_child(coat)

func flesh(part: int, tint := Color.WHITE, rough := .6, shine := 0.0, deep := .3, metal := 0.0) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/flesh.gdshader")
	for k: Array in [["part", part], ["tint", tint], ["rough", rough], ["shine", shine], ["deep", deep], ["metal", metal]]:
		m.set_shader_parameter(k[0], k[1])
	mats.append(m)
	return m

func _skinned(g: Dictionary, m: ShaderMaterial) -> MeshInstance3D:
	var a := pack.arrays(g)
	a[Mesh.ARRAY_CUSTOM0] = pack.bytes(g.bi)
	a[Mesh.ARRAY_CUSTOM1] = pack.floats(g.bw)
	if g.has("col"):
		var raw := pack.bytes(g.col)
		var c := PackedColorArray()
		c.resize(raw.size() / 4)
		for i in c.size(): c[i] = Color8(raw[i * 4], raw[i * 4 + 1], raw[i * 4 + 2])
		a[Mesh.ARRAY_COLOR] = c
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT))
	mesh.custom_aabb = AABB(Vector3(-.4, -.15, -.5), Vector3(.8, .9, 1))
	m.set_shader_parameter("skinned", true)
	var i := MeshInstance3D.new()
	i.mesh = mesh
	i.material_override = m
	add_child(i)
	return i

func _skin() -> void:
	_skinned(pack.meta.body, flesh(0, Color.WHITE, .62, 0, .16))
	knit = flesh(3, Color("841a20"), .95, 0, .12)
	plaid = flesh(4, Color.WHITE, 1.0, 0, .12)
	plaid.set_shader_parameter("skinned", true)
	cloth = _skinned(pack.meta.cloth, knit)
	cloth.visible = false

func _pieces() -> void:
	var look := {
		"ballL": [1, Color.WHITE, .32, 1.0, .10], "ballR": [1, Color.WHITE, .32, 1.0, .10],
		"lid": [5, Color("100b0a"), 1.0, 0.0, .3], "nose": [2, Color("382d2b"), .5, .5, .06],
		"lip": [5, Color("2b1c1b"), .45, .5, .10], "tongue": [5, Color("a8434c"), .6, .25, .10],
		"strap": [5, Color("1d3434"), .6, 0.0, .30], "metal": [5, Color("b8b2a8"), .22, 0.0, .10, 1.0],
		"brass": [5, Color("b0946a"), .36, 0.0, .10, .85],
	}
	var made := {}
	var nodes: Array[Node3D] = []
	for d: Dictionary in pack.meta.nodes:
		var o: Node3D
		if d.has("p"):
			var mi := MeshInstance3D.new()
			mi.mesh = pack.mesh(d)
			var n: String = d.name
			if not made.has(n): made[n] = flesh.callv(look[n])
			mi.material_override = made[n]
			o = mi
		else: o = Node3D.new()
		o.position = Pack.v3(d.pos)
		o.quaternion = Quaternion(d.rot[0], d.rot[1], d.rot[2], d.rot[3])
		o.scale = Pack.v3(d.scale)
		if d.parent is String: joints[names[d.parent]].add_child(o)
		else: nodes[int(d.parent)].add_child(o)
		nodes.append(o)
		if d.get("name"): parts[d.name] = o

func dress(i: int) -> void:
	outfit = i
	cloth.visible = i > 0
	cloth.material_override = plaid if i == 2 else knit

func blink(v: float) -> void:
	for s: String in ["L", "R"]:
		var x := 1.0 if s == "L" else -1.0
		parts["up" + s].rotation = Vector3(-.64 + v * .84, 0, -x * .12)
		parts["lo" + s].rotation = Vector3(.98 - v * .73, 0, 0)

## works out where every bone is, from the hips outwards
func pose() -> void:
	for i in at.size():
		var p := parent[i]
		if p < 0:
			gq[i] = q[i]
			gp[i] = at[i]
		else:
			gq[i] = gq[p] * q[i]
			gp[i] = gp[p] + gq[p] * at[i]

func layers_all(mask: int, o: Node = self) -> void:
	if o is Coat: return o.layers_all(mask)
	if o is GeometryInstance3D: o.layers = mask
	for c in o.get_children(): layers_all(mask, c)

## hands the finished pose to the graphics chip
func commit(dt: float, sun: Vector3, floor_y: float, wind: Vector3, time: float, amb: PackedVector3Array, cam: Camera3D) -> void:
	pose()
	sum.resize(names.size() * 3)
	for i in at.size():
		joints[i].transform = Transform3D(Basis(gq[i]), gp[i])
		var b := Basis(gq[i])
		var o := gp[i] - b * home[i]
		for r in 3:
			var k := (i * 3 + r) * 4
			var v := Vector4(b.x[r], b.y[r], b.z[r], o[r])
			sum[i * 3 + r] = v
			for c in 4: rows[k + c] = v[c]
	var cones := PackedFloat32Array()
	for c: Array in CONES:
		var i: int = names[c[0]]
		var a: Vector3 = gp[i] + gq[i] * (c[1] - home[i])
		var b: Vector3 = gp[i] + gq[i] * (c[2] - home[i])
		cones.append_array([a.x, a.y, a.z, c[3], b.x, b.y, b.z, c[4]])
	var back := Projection(global_transform.affine_inverse())
	for m in mats:
		m.set_shader_parameter("amb", amb)
		m.set_shader_parameter("vis_a", coat.vis_a)
		m.set_shader_parameter("vis_b", coat.vis_b)
		m.set_shader_parameter("to_charlie", back)
		m.set_shader_parameter("bones", sum)
	coat.commit(dt, global_transform, rows, cones, sun, floor_y - global_position.y, wind, time, outfit > 0, amb, cam)

func bone_world(n: String) -> Vector3:
	return global_transform * gp[names[n]]
