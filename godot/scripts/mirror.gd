class_name Mirror
extends SubViewport
## What the polished floor reflects: the house seen by a second camera, as far below the floor as the real one is
## above it. The sun is left out here (its shadows are costly); the shaders add the baked sunlight instead.

const DIM := .2 ## stored darker, so bright windows keep their light

var eye := Camera3D.new()
var main: Camera3D
var on := false

func _init(m: Camera3D) -> void:
	main = m
	size = Vector2i(800, 500)
	use_hdr_2d = true
	msaa_3d = Viewport.MSAA_DISABLED
	positional_shadow_atlas_size = 0
	render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(eye)
	eye.cull_mask = World.HOUSE | World.GHOST

func look(sky: Environment) -> void:
	var e := Environment.new()
	e.background_mode = sky.background_mode
	e.sky = sky.sky
	e.sky_rotation = sky.sky_rotation
	e.background_energy_multiplier = sky.background_energy_multiplier
	e.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	e.tonemap_exposure = DIM
	eye.environment = e
	RenderingServer.global_shader_parameter_set("floor_mirror", get_texture())

func follow(want: bool, level: float) -> void:
	on = want and main.position.y > level+.02 and main.position.y < level+2.95
	RenderingServer.global_shader_parameter_set("mirror_level",level)
	render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	RenderingServer.global_shader_parameter_set("mirror_on", 1.0 / DIM if on else 0.0)
	if not on: return
	var v := main.get_viewport()
	var s := Vector2i(v.get_visible_rect().size * v.scaling_3d_scale * .5)
	if s != size: size = s
	var b := main.global_transform.basis
	var flip := func(a: Vector3) -> Vector3: return Vector3(a.x, -a.y, a.z)
	# turned over left to right, because a mirrored camera would be left-handed; the floor shader turns it back
	eye.global_transform = Transform3D(Basis(-flip.call(b.x), flip.call(b.y), flip.call(b.z)), flip.call(main.position)+Vector3.UP*2*level)
	eye.fov = main.fov
	eye.near = main.near
	eye.far = main.far
