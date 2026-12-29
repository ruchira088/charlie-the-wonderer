extends Node3D
## Starts the game, or, with words after `--`, a studio picture or a scripted run:
##   godot --path godot -- --studio out.png cam=.4,.4,.9 pose=sit
##   godot --path godot -- --shot out.png pos=1,-5 yaw=0 cam=.5,.27,1.25 pose=sit frames=60
##   godot --path godot -- --shot out.png start=1                      the start screen
##   godot --path godot -- --play folder                        plays a whole round by itself, see tour.gd
##   godot --path godot -- --shot out.png eye=x,y,z look=x,y,z fov=70      (metres; Charlie stays at pos)

var opt := {}
var game := Game.new()
var ui := UI.new()
var world := World.new()
var pace := Pace.new()
var n := 0
var drift := 0.0
var clock := 0 ## for timing the last forty frames of a scripted run
var ready_t := false

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	for w in a:
		if w.contains("="): opt[w.get_slice("=", 0)] = w.get_slice("=", 1)
		elif w.begins_with("--"): opt.mode = w.substr(2)
		else: opt.out = w
	Save.off = opt.has("mode")
	if opt.get("mode") == "studio":
		var s := Studio.new()
		s.opt = opt
		add_child(s)
		set_process(false)
		return
	if not opt.has("mode") and not OS.has_feature("editor"): get_window().mode = Window.MODE_FULLSCREEN
	add_child(ui)
	await get_tree().process_frame
	await get_tree().process_frame
	var t0 := Time.get_ticks_msec()
	game.charlie = Charlie.new()
	add_child(game.charlie)
	game.anim = Animator.new(game.charlie)
	ui.bar.value = .1
	ui.msg.text = "Tidying the house…"
	add_child(world)
	world.progress.connect(func(v: float) -> void: ui.bar.value = .1 + v * .85)
	await world.build()
	game.world = world
	game.ui = ui
	game.snd = Sound.new()
	add_child(game.snd)
	game.test = opt.has("mode")
	add_child(game)
	game.setup()
	print("ready in %d ms" % (Time.get_ticks_msec() - t0))
	pace.coat = game.charlie.coat
	ui.pace = pace
	if opt.has("mode"): _scripted()
	else: game.resume()
	pace.step = int(opt.get("step", "0"))
	if not opt.has("mode") or opt.has("pace") or opt.mode == "play": add_child(pace)
	game.step(1 / 60.0)
	ready_t = true
	ui.go.connect(func() -> void:
		if game.started: return
		game.started = true
		game.view_mode = 0
		game.view_dist = Game.VIEWS[0][0]
		game.view_pitch = Game.VIEWS[0][1]
		game.view_yaw = game.yaw + PI
		ui.begin())
	ui.new_day.connect(game.new_day)
	if not opt.has("mode"): ui.ready_to_go()

func _nums(k: String) -> PackedFloat64Array:
	return opt[k].split_floats(",")

func _scripted() -> void:
	if opt.has("start"): return ui.ready_to_go()
	game.started = true
	ui.load_box.queue_free()
	if opt.get("mode") == "shot": ui.visible = opt.has("ui")
	ui.hud.modulate.a = 1
	if opt.get("mode") == "play":
		var t := Tour.new()
		t.game = game
		t.ui = ui
		t.dir = opt.out
		add_child(t)
		t.run.call_deferred()
		return
	seed(3)
	if opt.has("pos"):
		var q := _nums("pos")
		var y := q[2] if q.size() > 2 else 0.0
		game.p = Vector3(q[0], game.space.ground(q[0], q[1], y + .1), q[1])
		game.sm = game.p
	if opt.has("yaw"): game.yaw = float(opt.yaw)
	if opt.has("front"): game.view_mode = 1
	if opt.has("cam"):
		var q := _nums("cam")
		game.view_yaw = q[0]
		game.view_pitch = q[1]
		game.view_dist = q[2]
	if opt.has("pose"): game.pose(opt.pose)
	if opt.has("outfit"):
		game.outfit = int(opt.outfit)
		game.charlie.dress(game.outfit)
	if opt.has("scale"):
		get_viewport().scaling_3d_mode = Viewport.SCALING_3D_MODE_METALFX_SPATIAL
		get_viewport().scaling_3d_scale = float(opt.scale)
	if opt.has("share"): game.charlie.coat.share = float(opt.share)
	for k: String in opt.get("off", "").split(",", false):
		if k == "msaa": get_viewport().msaa_3d = Viewport.MSAA_2X
		elif k == "fur": game.charlie.coat.hide()
		elif k == "sim": game.charlie.coat.paused = true
		elif k == "dof": game.no_dof = true
		elif k == "furshadow": game.charlie.coat.shadow.hide()
		else: world.env.set(k, false)
	if opt.has("fast"): DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	if opt.has("hold"):
		for k: String in opt.hold.split(","): game.keys[k] = true

func _process(dt: float) -> void:
	if not ready_t: return
	if pace.is_inside_tree() and game.started: pace.frame(dt)
	if opt.has("mode"): dt = 1 / 60.0
	if not game.started:
		# his portrait, while the camera drifts slowly from side to side
		drift += dt * .25
		game.touched = 9
		game.view_mode = 1
		game.view_dist = .62
		game.view_pitch = .1
		game.view_yaw = game.yaw + .32 + .22 * sin(drift)
	if opt.get("mode") == "shot": game.touched = 9
	if n == 5 and opt.has("act"):
		for action: String in opt.act.split(",",false): game.press(action)
	game.step(minf(dt, .05))
	n += 1
	if opt.has("eye"):
		var e := _nums("eye")
		var l := _nums("look")
		game.cam.fov = float(opt.get("fov", "70"))
		game.cam.look_at_from_position(Vector3(e[0], e[1], e[2]), Vector3(l[0], l[1], l[2]))
		RenderingServer.global_shader_parameter_set("cut_a", Vector4.ZERO)
	var last := int(opt.get("frames", "70"))
	if n == last - 40: clock = Time.get_ticks_usec()
	if opt.get("mode") == "shot" and n == last:
		print("whole frame ms ", snappedf((Time.get_ticks_usec() - clock) / 40000.0, .1))
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(opt.out)
		if opt.has("mirror"): game.mirror.get_texture().get_image().save_png(opt.mirror)
		print("saved ", opt.out, "  charlie at ", game.p, "  exposure ", snappedf(game.expo, .01), "  scale ", snappedf(get_viewport().scaling_3d_scale, .01), "  hairs ", game.charlie.coat.draw_count,
			"  gpu ms ", snappedf(RenderingServer.viewport_get_measured_render_time_gpu(get_viewport().get_viewport_rid()), .1))
		get_tree().quit()
	elif opt.get("mode") == "shot" and n == 5: RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
