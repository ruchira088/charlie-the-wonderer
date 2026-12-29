class_name Pack
## Reads the files written by tools/godot/export.mjs: a table (json) and one block of numbers (bin).
var meta: Dictionary
var file: FileAccess

func _init(name: String) -> void:
	meta = JSON.parse_string(FileAccess.get_file_as_string("res://assets/%s.json" % name))
	file = FileAccess.open("res://assets/%s.bin" % name, FileAccess.READ)

func bytes(at: Array) -> PackedByteArray:
	file.seek(int(at[0]))
	return file.get_buffer(int(at[1]))

func floats(at: Array) -> PackedFloat32Array:
	return bytes(at).to_float32_array()

func arrays(g: Dictionary) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = bytes(g.p).to_vector3_array()
	a[Mesh.ARRAY_NORMAL] = bytes(g.n).to_vector3_array()
	if g.has("uv"): a[Mesh.ARRAY_TEX_UV] = bytes(g.uv).to_vector2_array()
	if g.has("l"): a[Mesh.ARRAY_TEX_UV2] = bytes(g.l).to_vector2_array()
	a[Mesh.ARRAY_INDEX] = bytes(g.i).to_int32_array()
	return a

func mesh(g: Dictionary) -> ArrayMesh:
	var m := ArrayMesh.new()
	var a := arrays(g)
	var flags := 0
	if g.has("b"): # baked light in every corner
		a[Mesh.ARRAY_CUSTOM0] = floats(g.b)
		flags = Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	if g.has("vc"):
		var c := floats(g.vc)
		var n: int = a[Mesh.ARRAY_VERTEX].size()
		var k := c.size() / n
		var out := PackedColorArray()
		out.resize(n)
		for i in n: out[i] = Color(c[i * k], c[i * k + 1], c[i * k + 2])
		a[Mesh.ARRAY_COLOR] = out
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, flags)
	return m

static func v3(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])
