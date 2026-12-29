class_name Studio
extends Node3D
## A plain photo studio for comparing Charlie with his photos: godot --path godot -- --studio out.png [options]
## cam=x,y,z at=x,y,z fov=28 pose=sit light=sun|soft|back head=yaw outfit=1 frames=40 all=1
var opt := {}
var charlie := Charlie.new()
var anim: Animator
var cam := Camera3D.new()
var n := 0

func vec(k: String, d: Vector3) -> Vector3:
	if not opt.has(k): return d
	var a: PackedStringArray = opt[k].split(",")
	return Vector3(float(a[0]), float(a[1]), float(a[2]))

func _ready() -> void:
	add_child(charlie)
	anim = Animator.new(charlie)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(.18, .185, .19)
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = float(opt.get("ex", "1.0"))
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var fl := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(6, 6)
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color(.36, .37, .38)
	pm.material = fm
	fl.mesh = pm
	add_child(fl)
	cam.fov = float(opt.get("fov", "28"))
	cam.near = .02
	add_child(cam)
	cam.look_at_from_position(vec("cam", Vector3(.45, .55, 1.1)), vec("at", Vector3(0, .2, 0)))
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.look_at_from_position(sun_dir(), Vector3.ZERO)
	sun.light_energy = (2.4 if opt.get("light", "sun") != "soft" else 0.0) * .9
	sun.shadow_enabled = true
	sun.light_angular_distance = .5
	sun.directional_shadow_max_distance = 4
	charlie.dress(int(opt.get("outfit", "0")))
	charlie.layers_all(2)
	sun.light_cull_mask = 1
	sun.shadow_caster_mask = 1 | 2 | 4
	var own := sun.duplicate() as DirectionalLight3D
	add_child(own)
	own.light_cull_mask = 2
	own.shadow_caster_mask = 1
	if opt.has("pose"): anim.want = {opt.pose: 1.0}
	if opt.has("all"): charlie.coat.want_all = true

func sun_dir() -> Vector3:
	return (Vector3(-.5, .7, -.9) if opt.get("light", "sun") == "back" else Vector3(.45, 1, .75)).normalized()

func _process(_dt: float) -> void:
	n += 1
	var last := int(opt.get("frames", "90"))
	anim.next_look = 9
	anim.look_t = Vector2(float(opt.get("head", "0")), 0)
	anim.tilt = float(opt.get("tilt", "0"))
	anim.gaze = false
	anim.blink_t = 5
	anim.update(1 / 60.0, {"speed": 0.0, "turn": 0.0, "air": false, "vy": 0.0, "portrait": false, "cam_yaw": 0.0, "cam_pitch": 0.0, "height": func(_x, _z): return 0.0})
	var k := float(opt.get("amb", "1.6"))
	var amb := PackedVector3Array()
	for v: float in [1.2, .9, 2.2, .8, 1.5, .9]: amb.append(Vector3(v, v * .98, v * .95) * k)
	charlie.commit(1 / 60.0, sun_dir(), 0, Vector3.ZERO, n / 60.0, amb, cam)
	if n == last and opt.has("debug"): charlie.coat.debug()
	if n == last:
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(opt.out)
		print("saved ", opt.out)
		get_tree().quit()
