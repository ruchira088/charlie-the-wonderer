class_name Game
extends Node3D
## Being Charlie: keys, movement, the ball, hidden treats, things to do and the camera. The same rules and numbers as
## src/main.js, so both games feel alike.

const BODY := [[.1, .09], [-.115, .098], [0.0, .08]] ## circles along his spine: chest, rump with the tail, belly
const VIEWS := [[1.25, .27], [.52, .1], [2.4, .42]]
const MAP := {
	KEY_1:"goroam", KEY_2:"cup",
	KEY_W: "up", KEY_UP: "up", KEY_S: "down", KEY_DOWN: "down", KEY_A: "left", KEY_LEFT: "left", KEY_D: "right",
	KEY_RIGHT: "right", KEY_SHIFT: "run", KEY_SPACE: "space", KEY_ENTER: "enter", KEY_ESCAPE: "escape",
}
## where treats hide: on the ground-floor plan (g), the upper plan (u) or in metres (m)
const HUNTS := [
	["g 545 330", "g 470 1180", "g 1330 1080", "g 1385 1470", "g 1330 2030", "g 800 1420", "m 5.9 -15.9", "m -7.2 -4", "g 1130 330 .1",
		"u 170 1000 3", "u 315 330 3", "u 1090 330 3", "u 1310 800 3", "u 1060 1180 3", "u 680 2110 3"],
	["m -2.9 10", "m -2.9 -15.8", "m 2.7 10.6", "m -4.9 3", "m 2 3.9 3", "m .5 -5.2 3", "m 1.3 -7.3 3", "m -2.5 -7.1", "m 4.7 1 3",
		"m 2.9 4.6", "m -.6 -4", "m -.7 5.7", "m -3.5 -5.1 3", "m 2.7 -3 3", "m 1.5 -7"],
	["m -7.2 8.3", "m -7.5 -12.6", "m 2.8 -15.2", "m -.6 -6.2 3", "m -3.5 5.4", "m 5.3 5.2", "m -6.5 0", "m -6 5.3", "m .1 -9.4",
		"m -.2 .1 3", "m 2.8 -5.8", "m 2 2", "m 4.8 -.5", "m 2.2 5.8", "m .3 1.6 3"],
]

var life := preload("res://scripts/living.gd").new()
var charlie: Charlie
var anim: Animator
var world: World
var space: Space
var ui: UI
var snd: Sound
var cam := Camera3D.new()
var mirror: Mirror
var optics := CameraAttributesPractical.new()
var started := false
var test := false ## a scripted run: no save file, no idle fidgeting
var keys := {}

var p := Vector3.ZERO
var yaw := PI
var vy := 0.0
var v := 0.0
var real := 0.0
var air := false
var mode := ""
var outfit := 0
var spin := 0.0
var sink := 0.0
var eating := 0.0
var sniff_t := 0.0
var target_spot: Variant = null
var target_name := ""
var stuck := 0.0
var side := 1
var idle_t := 0.0
var idle_at := 6.0
var idling := false
var settled := 0.0
var kerb := false
var on_stairs := false
var spot := {}

var view_yaw := .5
var view_pitch := .27
var view_dist := 1.25
var view_mode := 0
var touched := 0.0
var sm := Vector3.ZERO
var lift := 0.0
var back := 0.0
var rise := 0.0
var cam_d := 1.2
var tip := 0.0
var rel := Vector3.ZERO
var face := Vector3.ZERO
var shade := 1.0
var shade_t := 0.0
var expo := .8
var first := true
var amb := PackedVector3Array()
var clock := 0.0

var ball: MeshInstance3D
var bv := Vector3.ZERO
var held := false
var grab_wait := 0.0
var fetching := false
var treats: Array[MeshInstance3D] = []
var hunt := 0
var round_no := 0
var got := 0
var scent := 0.0
var walked := 0.0
var smell: Node3D
var mark: MeshInstance3D
var glints: Array[MeshInstance3D] = []
var wisp: Array[MeshInstance3D] = []
var save_t := 5.0

static func damp(a: float, b: float, k: float, dt: float) -> float:
	return lerpf(a, b, 1 - exp(-k * dt))

func setup() -> void:
	space = world.space
	p = Vector3(space.gx(935), 0, space.gz(1790))
	sm = p
	cam.near = .03
	cam.far = 420
	cam.fov = 44
	cam.attributes = optics
	optics.dof_blur_amount = .06
	add_child(cam)
	charlie.layers_all(World.CHARLIE | World.GHOST)
	cam.cull_mask = 0xfffff & ~World.GHOST
	mirror = Mirror.new(cam)
	add_child(mirror)
	mirror.look(world.env)
	amb.resize(6)
	amb.fill(Vector3.ONE)
	anim.on_play = func(n: String) -> void:
		if n == "bark": snd.play("bark%d" % (randi() % 3))
		if n == "shake": snd.play("shake")
	_things()
	add_child(life)
	life.setup(world)

func _things() -> void:
	ball = MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = .03
	s.height = .06
	ball.mesh = s
	var b := Color("c8d62a").srgb_to_linear()
	ball.material_override = charlie.flesh(6, b.linear_to_srgb(), .9, 0, 0)
	ball.layers = World.CHARLIE | World.GHOST
	add_child(ball)
	ball.position = Vector3(1.2, .03, -6.4)
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color("b0763a")
	bm.roughness = .85
	var bone := _biscuit()
	for i in HUNTS[0].size():
		var m := MeshInstance3D.new()
		m.mesh = bone
		m.material_override = charlie.flesh(5, Color("b0763a"), .85, 0, 0)
		m.rotation = Vector3(-PI / 2, 0, randf() * 6)
		m.scale = Vector3.ONE * 1.35
		m.layers = World.CHARLIE
		add_child(m)
		treats.append(m)
		glints.append(_glow())
	mark = _glow()
	for i in 9: wisp.append(_glow())
	hide_treats(0)

static func _biscuit() -> ArrayMesh: # a little bone: four balls and a bar, as one outline pulled up
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for q: Array in [[-.015, -.0065, .0072], [-.015, .0065, .0072], [.015, -.0065, .0072], [.015, .0065, .0072]]:
		var s := SphereMesh.new()
		s.radius = q[2]
		s.height = q[2] * 2
		s.radial_segments = 20
		s.rings = 10
		st.append_from(s, 0, Transform3D(Basis.from_scale(Vector3(1, 1, .62)), Vector3(q[0], q[1], .003)))
	var c := CapsuleMesh.new()
	c.radius = .0062
	c.height = .036
	st.append_from(c, 0, Transform3D(Basis(Vector3.BACK, PI / 2).scaled(Vector3(1, 1, .66)), Vector3(0, 0, .003)))
	return st.commit()

func _glow() -> MeshInstance3D: # a small glint that marks things worth finding
	var m := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	m.mesh = q
	var s := ShaderMaterial.new()
	s.shader = load("res://shaders/glint.gdshader")
	m.material_override = s
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.layers = World.SOFT
	m.visible = false
	add_child(m)
	return m

func _shine(m: MeshInstance3D, size: float, c: Vector3, a: float) -> void:
	m.scale = Vector3.ONE * size
	m.set_instance_shader_parameter("light", Color(c.x, c.y, c.z, a))

func hide_treats(n: int, eaten: Array = []) -> void:
	hunt = n
	round_no += 1
	for i in treats.size():
		var a: PackedStringArray = HUNTS[n][i].split(" ")
		var x := float(a[1])
		var z := float(a[2])
		if a[0] == "g":
			x = space.gx(x)
			z = space.gz(z)
		elif a[0] == "u":
			x = space.ux(x)
			z = space.uz(z)
		var y := float(a[3]) if a.size() > 3 else 0.0
		treats[i].position = Vector3(x, space.ground(x, z, y + .1) + .003, z)
		treats[i].visible = not (i in eaten or float(i) in eaten)
	got = eaten.size()
	ui.treats(got, treats.size())

func all_found() -> void:
	ui.did("treats")
	ui.toast("Every treat found. Good dog, Charlie!")
	get_tree().create_timer(1.3).timeout.connect(func() -> void:
		stand()
		spin = PI * 6
		snd.play("bark0")
		anim.play("rear", 2.2))
	var this := round_no
	get_tree().create_timer(7.5).timeout.connect(func() -> void:
		if round_no != this: return # a new day began in the meantime
		hide_treats((hunt + 1) % HUNTS.size())
		ui.toast("Someone has hidden more treats…"))

func new_day() -> void:
	ui.reset_day()
	life.dinner = 1
	life.meal = ""
	hide_treats((hunt + 1) % HUNTS.size())
	keep()
	ui.toast("A brand new day!")

func keep() -> void:
	if test: return
	var eaten := []
	for i in treats.size():
		if not treats[i].visible: eaten.append(i)
	Save.write("now", {"t": Time.get_unix_time_from_system(), "p": [p.x, p.y, p.z], "yaw": yaw, "outfit": outfit, "hunt": hunt, "eaten": eaten})

func resume() -> void:
	var was: Dictionary = Save.read("now", {})
	if was.is_empty() or Time.get_unix_time_from_system() - was.t > 12 * 3600: return
	hide_treats(int(was.hunt), was.eaten)
	if got == treats.size(): all_found()
	p = Vector3(was.p[0], was.p[1], was.p[2])
	sm = p
	yaw = was.yaw
	outfit = int(was.outfit)
	charlie.dress(outfit)

# ---------------------------------------------------------------- keys and mouse
func stand() -> void:
	mode = ""
	anim.want = {}

func pose(m: String) -> void:
	if mode == m: return stand()
	mode = m
	anim.want = {"lie": 1.0, "sleep": 1.0} if m == "sleep" else {m: 1.0}

func wake() -> void:
	life.goal = null
	life.rest = 4
	life.dash = 0
	idle_t = 0
	if idling:
		idling = false
		stand()

func press(k: String) -> void:
	wake()
	if ui.saving: return
	if k == "escape":
		if ui.photo: return ui.set_photo(false)
		if ui.todo_box.visible:
			ui.todo_box.visible = false
			return
		keep()
		get_tree().quit()
		return
	if ui.photo and k != "p":
		if k == "enter": ui.save_photo()
		return
	life.command(k,self)
	if k=="y" and mode=="sleep": stand()
	match k:
		"k":
			if held or ball.position.distance_to(p)<.58:
				held = false
				anim.hold = false
				fetching = false
				grab_wait = .62
				bv = Vector3(sin(yaw)*1.7,.55,cos(yaw)*1.7)
				anim.play("bow",.55)
				snd.at("bounce",ball.position,.45)
		"space":
			if not air:
				stand()
				vy = 3.55
				air = true
		"c": pose("sit")
		"z": pose("lie")
		"b":
			anim.play("bark", .62)
			if p.z > 7.6: ui.did("street")
		"x": anim.play("shake", 1.15)
		"f":
			stand()
			anim.play("rear", 2.6)
		"q":
			if spin == 0:
				stand()
				spin = PI * 4
				if p.z < -13.3: ui.did("lawn")
		"g":
			pose("sniff")
			sniff_t = 9
		"o":
			outfit = (outfit + 1) % 3
			charlie.dress(outfit)
			if outfit == 1: ui.did("jumper")
			ui.toast(["Just fluff", "The red jumper", "The plaid coat"][outfit])
		"v":
			view_mode = (view_mode + 1) % 3
			view_dist = VIEWS[view_mode][0]
			view_pitch = VIEWS[view_mode][1]
			if view_mode == 1: view_yaw = yaw + .55
			if view_mode == 2: view_yaw = yaw + PI
		"p": ui.set_photo(not ui.photo)
		"l": ui.todo_box.visible = not ui.todo_box.visible
		"h":
			walked = 3
			ui.quiet(ui.keys_box.visible)
		"t":
			held = false
			fetching = true
			if mode != "": stand()
			anim.hold = false
			grab_wait = 1
			var d := Vector3(-sin(view_yaw), 0, -cos(view_yaw))
			ball.position = p + d * .3 + Vector3(0, .45, 0)
			bv = d * 4.2 + Vector3(0, 2.1, 0)
		"e": _use()

func _use() -> void:
	var door: Doors.Door = spot.get("door")
	if held and door == null:
		held = false
		anim.hold = false
		grab_wait = 1.2
		bv = Vector3(sin(yaw) * .4, .3, cos(yaw) * .4)
	elif door:
		var opening := door.want == 0
		var up: bool = opening and door.d.type == "swing" and door.k < .02
		if mode != "": stand()
		if up:
			yaw = atan2(0.0 if door.d.X else door.d.c - p.x, door.d.c - p.z if door.d.X else 0.0)
			anim.play("rear", 1.05)
		world.doors.toggle(door, p, .45 if up else 0.0)
		if opening or door.d.type != "swing": snd.door(door.d.type, "move")
	elif not spot.is_empty():
		if spot.kind in ["eat", "drink"]:
			if eating>0: return
			stand()
			yaw = atan2(spot.p[0] - p.x, spot.p[2] - p.z)
			anim.play("eat", 3.2)
			life.meal = spot.kind
			eating = 3
			ui.did(spot.kind)
		elif mode == "sleep": stand()
		else:
			target_spot = Pack.v3(spot.p)
			target_name = spot.label
			mode = ""

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey:
		var k: String = MAP.get(e.physical_keycode, OS.get_keycode_string(e.physical_keycode).to_lower() if e.physical_keycode >= KEY_A and e.physical_keycode <= KEY_Z else "")
		if not e.pressed: keys.erase(k)
		if k == "" or e.meta_pressed or e.ctrl_pressed: return
		if e.pressed:
			if not e.echo and started: press(k)
			elif not e.echo and k in ["enter", "space"] and ui.go_b.visible: ui.go.emit()
			keys[k] = true
	elif e is InputEventMouseMotion and e.button_mask & MOUSE_BUTTON_MASK_LEFT:
		look(-e.relative.x * .0052 / ui.k, e.relative.y * .004 / ui.k)
	elif e is InputEventPanGesture: zoom(exp(e.delta.y * .03))
	elif e is InputEventMagnifyGesture: zoom(1 / e.factor)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: zoom(.92)
		if e.button_index == MOUSE_BUTTON_WHEEL_DOWN: zoom(1.08)

func look(x: float, y: float) -> void:
	view_yaw += x
	view_pitch = clampf(view_pitch + y, -.22, 1.35)
	touched = 2.5
	idle_t = 0

func zoom(k: float) -> void:
	view_dist = clampf(view_dist * k, .34, 4.5)

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT: keys.clear()
	if what == NOTIFICATION_WM_CLOSE_REQUEST and started: keep()

# ---------------------------------------------------------------- one moment
func _keep_out(o: float, r: float, h: float, step := .235) -> void:
	var a := Vector3(p.x + sin(yaw) * o, 0, p.z + cos(yaw) * o)
	var b := space.collide(a, p.y, r, h, step)
	p.x += b.x - a.x
	p.z += b.z - a.z

## nose to nose with a door frame or a table leg: slip round the nearer side instead of pushing at it
func _sidestep(x0: float, z0: float, dt: float) -> void:
	var s := sin(yaw)
	var c := cos(yaw)
	if (p.x - x0) * s + (p.z - z0) * c > v * dt * .35: return
	var free := func(f: float, o: float, r: float, h := .26) -> bool:
		var a := Vector3(p.x + s * f + c * o, 0, p.z + c * f - s * o)
		return space.collide(a, p.y, r, h) == a
	var o := .03
	while o < .24:
		for e: int in [side, -side]:
			if free.call(.2, o * e, .085) and free.call(.295, o * e, .055, .33) and free.call(0, o * e, .08) and free.call(.05, o * e * .5, .07):
				var k := minf(o, maxf(v, .5) * .8 * dt) * e
				side = e
				p.x += c * k
				p.z -= s * k
				return
		o += .03

## no backrest, arm or wall between him and the seat
func _way_up(q: Array) -> bool:
	var d := Vector2(q[0] - p.x, q[2] - p.z)
	var L := d.length()
	if L < .35: return true
	var y: float = q[1] + .1
	var c := space.body
	for i in range(0, c.size(), 7):
		if c[i + 1] > y or c[i + 4] < y: continue
		var a := 0.0
		var b := 1 - .3 / L
		for ax: Array in [[p.x, d.x, c[i], c[i + 3]], [p.z, d.y, c[i + 2], c[i + 5]]]:
			if absf(ax[1]) < 1e-6:
				if ax[0] < ax[2] or ax[0] > ax[3]: b = -1
				continue
			var s: float = (ax[2] - ax[0]) / ax[1]
			var t: float = (ax[3] - ax[0]) / ax[1]
			a = maxf(a, minf(s, t))
			b = minf(b, maxf(s, t))
		if a < b: return false
	return true

func step(dt: float) -> void:
	clock += dt
	space.around(p)
	var input := Vector3(float(keys.has("right")) - float(keys.has("left")), 0, float(keys.has("down")) - float(keys.has("up")))
	if ui.photo: input = Vector3.ZERO
	var running := keys.has("run")
	if input != Vector3.ZERO: wake()
	var want := 0.0
	var turn := 0.0
	if eating > 0:
		eating -= dt
		if randf() < dt * 7:
			if life.meal == "drink": snd.at("lap",p)
			else: snd.munch()
		input = Vector3.ZERO
	if mode == "sniff" and not idling:
		sniff_t -= dt
		if sniff_t < 0 or (running and input != Vector3.ZERO): stand()
	if input != Vector3.ZERO:
		if mode != "" and mode != "sniff": stand()
		target_spot = null
		input = input.normalized().rotated(Vector3.UP, view_yaw)
		want = (1.9 if on_stairs else 3.0) if running else .55 if mode == "sniff" else 1.05
		stuck = 0
	elif target_spot != null:
		var q: Vector3 = target_spot
		input = Vector3(q.x - p.x, 0, q.z - p.z)
		var d := input.length()
		if q.y - p.y > .2 and not air and d < 1.65:
			vy = 3.55
			air = true
		if d < .07:
			target_spot = null
			input = Vector3.ZERO
			pose("sleep")
			ui.toast("Zzz…")
			ui.did({"Charlie's bed": "bed", "The good couch": "couch", "Your bed": "big"}.get(target_name, ""))
		else:
			input = input.normalized()
			want = minf(.8, d * 3 + .15)
			stuck += dt
			if stuck > 6:
				target_spot = null
				stuck = 0
	else: stuck = 0
	if smell and mode == "sniff" and input == Vector3.ZERO: # nose down, he follows the scent the last bit by himself
		input = smell.position - p
		input.y = 0
		if input.length() > .05:
			input = input.normalized()
			want = .5
		else: input = Vector3.ZERO
	if fetching and input != Vector3.ZERO and not on_stairs: # close to the ball he slows and lines himself up
		var q := ball.position - p
		q.y = 0
		var d := q.length()
		if d < 1.1 and d > .02 and (q / d).dot(input) > .45:
			input = input.lerp(q / d, .7).normalized()
			want = minf(want, d * 2.6 + .5)
	if life.autonomous and started and not ui.photo and input==Vector3.ZERO and target_spot==null and mode=="" and not air and not spin and eating<=0 and not on_stairs:
		var aim := life.follow(self,dt)
		if aim != Vector3.ZERO:
			input = aim
			want = 1.8 if life.alert else 2.7 if life.dash else .9
	if input != Vector3.ZERO:
		var da := angle_difference(yaw, atan2(input.x, input.z))
		var rate := 7.0 if v > 1.6 else 8.5
		turn = clampf(da * 7, -rate, rate)
		yaw += turn * dt
		want *= clampf(cos(da) * 1.2, .12, 1)
	if spin > 0:
		var d := minf(spin, 11 * dt)
		spin -= d
		if spin < .01: spin = 0
		yaw += d
		turn = 8
		want = maxf(want, .55)
	if anim.action in ["rear", "shake"]: want = 0
	v = damp(v, want, 5.5 if want > v else 9.0, dt)
	var was := p
	p.x += sin(yaw) * v * dt
	p.z += cos(yaw) * v * dt
	var pts := []
	for o: float in [.1, -.1, .2]: pts.append(Vector2(p.x + sin(yaw) * o, p.z + cos(yaw) * o))
	for D in world.doors.update(dt, pts, p.y, .085, want>.25):
		if not D.want: snd.door(D.d.type, "shut")
	for b: Array in BODY: _keep_out(b[0], b[1], .31)
	if eating <= 0: _keep_out(.195, .062, .33, .5 if on_stairs else .2) # and the muzzle
	if want > .2 and eating <= 0: _sidestep(was.x, was.z, dt)
	var g := space.ramp(p.x, p.z, p.y)
	on_stairs = not is_nan(g)
	if not on_stairs: g = maxf(space.ground(p.x, p.z, p.y), space.ground(p.x + sin(yaw) * .07, p.z + cos(yaw) * .07, p.y))
	if air:
		vy -= 9.8 * dt
		var top := space.headroom(p.x, p.z, p.y)
		p.y += vy * dt
		if p.y > top and vy > 0:
			p.y = maxf(top, p.y - vy * dt)
			vy = 0
		if p.y <= g and vy < 0:
			p.y = g
			air = false
			vy = 0
			snd.step(space.surface(p.x, p.z, p.y), 2.5)
	elif g < p.y - .3:
		air = true
		vy = 0
	else: p.y = damp(p.y, g, 40.0 if on_stairs else 16.0 if g > p.y else 13.0, dt)
	p.x = clampf(p.x, -15, 15)
	p.z = minf(p.z, 17)
	life.bump(self,dt)
	var depth := 0.0
	if not air and anim.pose.lie>.1:
		for s: Dictionary in world.data.spots:
			if s.kind in ["nap","bed"] and p.distance_to(Pack.v3(s.p))<.42: depth = .018*anim.pose.lie
	sink = damp(sink,depth,10,dt)
	charlie.position = p-Vector3.UP*sink
	charlie.rotation.y = yaw
	_ball(dt)
	_treats()
	_nearby()
	_idle(dt)
	_camera(dt, was, turn)
	first = false
	save_t -= dt
	if save_t < 0 and started:
		save_t = 5
		keep()

func _ball(dt: float) -> void:
	grab_wait -= dt
	if held:
		var j: int = charlie.names.jaw
		ball.global_transform = charlie.global_transform * Transform3D(Basis(charlie.gq[j]).scaled(Vector3.ONE * .86), charlie.gp[j] + charlie.gq[j] * Vector3(0, -.019, .046))
		return
	ball.scale = Vector3.ONE
	# No more than a ball radius per collision check, even during a fast throw.
	var slices := clampi(ceili(bv.length()*dt/.025),1,16)
	var sub := dt/slices
	for i in slices:
		bv.y -= 9.8 * sub
		var q := ball.position + bv * sub
		var f := space.ground(q.x, q.z, q.y, 0, .02) + .03
		if q.y < f:
			q.y = f
			var surface := space.surface(q.x,q.z,f-.03)
			var soft := surface in ["grass","mat"]
			if bv.y<-.6: snd.at("bounce",q,minf(1,-bv.y*.32)*(.35 if soft else 1.))
			bv.y = -bv.y * (.31 if soft else .54 if surface=="wood" else .62) if absf(bv.y) > .5 else 0.0
			var k := exp(-sub * (4.8 if soft else 3.0 if bv.y else 1.65 if surface=="wood" else 1.3))
			bv.x *= k
			bv.z *= k
		var w := space.collide(q, q.y - .03, .03, .06, .02)
		if w.x != q.x: bv.x *= -.55
		if w.z != q.z: bv.z *= -.55
		ball.position = Vector3(w.x, q.y, w.z)
		life.rebound(self)
		var roll := Vector3(bv.z, 0, -bv.x)
		if roll.length() > .001: ball.basis = Basis(roll.normalized(), roll.length() * sub / .03) * ball.basis.orthonormalized()
	var mouth := p + Vector3(sin(yaw) * .17, .1, cos(yaw) * .17)
	if grab_wait < 0 and started and mouth.distance_to(ball.position) < .17 + minf(.08, v * .028):
		held = true
		anim.hold = true
		if fetching:
			fetching = false
			ui.did("fetch")
			ui.toast("Got it! Press T to go again")
		else: ui.toast("Got the ball!")

func _treats() -> void:
	var m := p + Vector3(sin(yaw) * .16, 0, cos(yaw) * .16)
	for t in treats:
		if t.visible and Vector2(t.position.x - m.x, t.position.z - m.z).length() < .32 and absf(t.position.y - p.y) < .25:
			t.visible = false
			got += 1
			ui.treats(got, treats.size())
			anim.play("eat", .9)
			snd.munch()
			get_tree().create_timer(.16).timeout.connect(snd.munch)
			if got == treats.size(): all_found()
			else: ui.toast("Yum!")

func _nearby() -> void: # things to do nearby
	spot = {}
	if target_spot == null and started:
		var best := 1.0
		var f := Vector2(sin(yaw), cos(yaw))
		var facing := func(x: float, z: float) -> float:
			var d := Vector2(x - p.x, z - p.z)
			return .3 * (1 - d.dot(f) / (d.length() + .12))
		for s: Dictionary in world.data.spots:
			var bowl := .15 if s.kind in ["eat", "drink"] else 0.0
			var q := Vector2(s.p[0] - p.x - f.x * bowl, s.p[2] - p.z - f.y * bowl).length() / float(s.r)
			if q >= 1: continue
			var d: float = q * .7 + facing.call(s.p[0], s.p[2]) * .9
			if d < best and absf(s.p[1] - p.y) < .75 and (s.kind != "nap" or _way_up(s.p)):
				best = d
				spot = s
		var n := {} if mode == "sleep" else world.doors.find(p)
		if n and n.d / .62 * .7 + facing.call(n.x, n.z) * .9 < best: spot = {"kind": "door", "door": n.door, "label": n.door.d.name}
	var ask := ""
	if held and spot.get("kind") != "door": ask = "Drop the ball"
	elif not spot.is_empty() and eating <= 0 and anim.action in ["", "eat"]:
		if mode == "sleep": ask = "Wake up"
		else:
			match spot.kind:
				"bed": ask = "Curl up: " + spot.label
				"nap": ask = "Nap: " + spot.label
				"eat": ask = "Eat " + spot.label.to_lower()
				"drink": ask = "Drink " + spot.label.to_lower()
				"door": ask = ("Close the " if spot.door.want else "Open the ") + spot.label
	ui.ask(ask)

## left alone, he finds something to do; any key brings him straight back
func _idle(dt: float) -> void:
	ui.mode_l.visible = mode == "sniff" and not idling
	if p.z > 13.72 and p.y < 1:
		if not kerb:
			kerb = true
			ui.toast("Too close to the road. Home is behind you.")
	elif p.z < 13.1: kerb = false
	if p.x < space.gx(686) and p.x > space.gx(80) and p.z > space.gz(1262) and p.z < space.gz(1890) and p.y < 1: ui.did("garage")
	if test or not started or target_spot != null or air or eating > 0 or v > .05 or (mode != "" and not idling) or (held and idle_t > 60):
		idle_t = 0
		idle_at = 6
		return
	idle_t += dt
	if idle_t < idle_at or anim.action != "": return
	idle_at = idle_t + 4 + randf() * 5
	if idling:
		if mode == "sleep" or idle_t < settled: return
		idling = false
		stand()
		return
	var rest := func(m: String, s: float) -> void:
		idling = true
		pose(m)
		settled = idle_t + s
	var r := randf()
	if idle_t > 34: rest.call("sleep" if idle_t > 70 else "lie", 22)
	elif r < .26: rest.call("sit", 7 + randf() * 6)
	elif r < .42 and not held: rest.call("sniff", 3)
	elif r < .58: anim.play("bow", 1.8)
	elif r < .72: anim.play("shake", 1.1)
	elif r < .9 and not held: anim.play("lick", .8)
	elif r>=.95 and not held:
		rest.call("sit",3.2)
		anim.play("scratch",2.5)
	elif not held: anim.play("yawn",2.1)

# ---------------------------------------------------------------- camera
static func _dir(y: float, a: float) -> Vector3:
	return Vector3(sin(y) * cos(a), sin(a), cos(y) * cos(a))

func _camera(dt: float, was: Vector3, turn: float) -> void:
	touched -= dt
	if v > .3 and touched < 0:
		var a := angle_difference(view_yaw, yaw + PI)
		view_yaw += a * (1 - exp(-dt * .9)) * maxf(0, 1 - pow(absf(a) / PI, 3))
	var head: Vector3 = charlie.bone_world("head")
	rise = damp(rise, clampf(head.y - p.y - .3, 0, .2), 6, dt)
	sm = Vector3(damp(sm.x, p.x, 16, dt), damp(sm.y, p.y, 9, dt), damp(sm.z, p.z, 16, dt))
	var low := maxf(anim.pose.lie, anim.pose.sleep) * .1
	var portrait := view_mode == 1
	var target := Vector3(sm.x, sm.y + (.27 if portrait else .235) + rise * .85 - low, sm.z)
	if portrait: # hold on the face wherever the head goes, and step back when he walks off or turns away
		var away := clampf(.25 - cos(view_yaw - yaw) * 1.4, 0, 1)
		back = damp(back, maxf(away, clampf((v - .15) * 3, 0, 1)), 5.0 if back < away or v > .15 else 2.0, dt)
		var f := head + Vector3(sin(yaw) * .035, -.005, cos(yaw) * .035)
		face = face.lerp(f, 1.0 if first else 1 - exp(-dt * 9))
		if face.distance_to(f) > .5: face = f
		target = target.lerp(face, 1 - back)
	else:
		back = 0
		face = target
	var pitch := view_pitch + (maxf(view_pitch, .27) - view_pitch) * back
	var dist := view_dist + (maxf(view_dist, 1.25) - view_dist) * back
	# when a wall or sofa is close behind, the camera climbs and looks down on him instead of being pushed into him
	var need := minf(dist, .8)
	var tall := 1.4 if space.cast(target, Vector3.UP, .9) < .85 else 0.0 # under a table only walls count
	var best := -9.0
	var up := 0.0
	var a := pitch
	while a < 1.36:
		var d := _dir(view_yaw, a)
		var f := minf(space.cast(target, d, dist + .06, .07, tall) - .06, dist)
		var s := minf(f, need) / need - (a - pitch) * .3 - (.6 if space.buried(target + d * maxf(f, .3)) else 0.0) - mini(space.veil(target, d, f), 3) * .05
		if s > best + .02:
			best = s
			up = a - pitch
		if s > .97: break # nothing in the way: no need to look higher
		a += .1
	lift = up if first else damp(lift, up, 9.0 if up > lift else 2.5, dt)
	var P1 := minf(pitch + lift, 1.37)
	var d1 := _dir(view_yaw, P1)
	var free := maxf(space.cast(target, d1, dist + .06, .07, tall) - .06, minf(.34 if portrait else .5, dist))
	cam_d = damp(cam_d, free, 13, dt) if free < cam_d else damp(cam_d, minf(dist, free), 5, dt)
	var c := target + d1 * cam_d
	c.y = maxf(c.y, space.ground(c.x, c.z, target.y, 0, 0) + .045)
	if on_stairs:
		var R := space.ramp(c.x, c.z, 9)
		if not is_nan(R): c.y = maxf(c.y, R + .34)
	if space.inside(c) and c.y < 2.9 and p.y < .5: c.y = minf(c.y, 2.5)
	# never look from inside something or from the far side of a wall: come closer or climb, whichever is the smaller change
	var eye := p + Vector3(0, .22, 0)
	var q := c - eye
	var L := q.length()
	var y := atan2(q.x, q.z)
	var p0 := asin(clampf(q.y / L, -1, 1))
	var steep := 0.0
	var best_c := 9.0
	var stay := c
	a = p0
	while a < 1.5 and a - p0 < best_c:
		var d := _dir(y, a)
		var l := minf(L, space.cast(eye, d, L + .06, .045, tall) - .06)
		while l >= .2:
			var cost := a - p0 + (1 - l / L) * .7 + maxf(0, .32 - l) * 5
			if cost >= best_c: break
			if not space.buried(eye + d * l):
				best_c = cost
				stay = eye + d * l
				steep = a
			l -= maxf(.04, L * .1)
		a += .07
	if best_c > 8: # hemmed in on all sides: only walls count
		var w := 0.0
		a = minf(p0, 1.48)
		var d := Vector3.UP
		while a < 1.5 and w < .3:
			d = _dir(y, a)
			w = space.cast(eye, d, L + .06, .045, 1.4) - .06
			steep = a
			a += .04
		stay = eye + d * clampf(w, .3, L)
	if touched < 0 and steep > .95: # flat against a wall: swing round to the open side
		var room := func(e: float) -> float: return space.cast(eye, Vector3(sin(view_yaw + e) * .82, .57, cos(view_yaw + e) * .82), 1.3, .05)
		var r1: float = room.call(.7)
		var r2: float = room.call(-.7)
		if maxf(r1, r2) > .45: view_yaw += (1 if r1 > r2 else -1) * dt * 1.1
	if best_c > .001:
		cam_d = minf(cam_d, stay.distance_to(eye) + .02)
		if steep > p0: lift = maxf(lift, minf(steep, 1.37) - pitch)
		c = stay
	# glide there instead of cutting, as long as the way is clear
	q = c - eye
	var jump := q.distance_to(rel)
	if not first and jump > .035:
		for most: float in [.035 + jump * .12, .07 + jump * .3, jump * .7]:
			if most >= jump: break
			var r := rel.lerp(q, most / jump)
			var l := r.length()
			if l < .28 or space.buried(eye + r, .02) or space.cast(eye, r / l, l + .04, .03, tall) < l + .03: continue
			c = eye + r
			steep = asin(clampf(r.y / l, -1, 1))
			break
	rel = c - eye
	var D := c.distance_to(target)
	var k := maxf(0, D - (.16 if portrait else .3)) / D
	var e := c.lerp(target, k)
	RenderingServer.global_shader_parameter_set("cut_a", Vector4(c.x, c.y, c.z, .24 if k * D > .05 and started else 0.0))
	RenderingServer.global_shader_parameter_set("cut_b", Vector4(e.x, e.y, e.z, p.y + (.16 if on_stairs else .04)))
	var fov := (30 + 14 * back if portrait else 44.0) + clampf(v - 1.4, 0, 1.6) * 5 + clampf(1.05 - D, 0, .7) * 22 * (back if portrait else 1.0)
	cam.fov = fov if first else damp(cam.fov, fov, 5, dt)
	tip = damp(tip, clampf((steep - .7) * .55, 0, .27), 6, dt)
	var to := target - c
	var tl := to.length()
	cam.position = c
	cam.look_at(c + _dir(atan2(to.x, to.z), minf(asin(clampf(to.y / tl, -1, 1)) + tip, 1.5)) * tl) # from above, tip up a little to show the way ahead
	# close up, the room behind him goes soft, as it does in a phone portrait
	var close := portrait and back < .5
	optics.dof_blur_far_enabled = (close or ui.photo) and not no_dof
	optics.dof_blur_far_distance = D + .35
	optics.dof_blur_far_transition = 2.2
	optics.dof_blur_amount = .035
	_after(dt, was, turn, target, portrait)

func _after(dt: float, was: Vector3, turn: float, target: Vector3, portrait: bool) -> void:
	var e := cam.position - target
	real = damp(real, minf(v, Vector2(p.x - was.x, p.z - was.z).length() / dt * 1.15 + .02), 14, dt) # legs follow the ground he really covers
	life.update(dt,self)
	anim.update(dt, {
		"focus":life.focus, "alert":life.alert,
		"speed": real, "turn": turn, "air": air, "vy": vy, "portrait": portrait,
		"height": func(x: float, z: float) -> float: return space.ground(x, z, p.y + (.14 if on_stairs else 0.0))-sink,
		"cam_yaw": angle_difference(yaw, atan2(e.x, e.z)), "cam_pitch": atan2(e.y, Vector2(e.x, e.z).length()),
	})
	var sf := space.surface(p.x, p.z, p.y)
	if started:
		for i in anim.steps:
			snd.step(sf, v)
			if i==0 and v>1.3: snd.at("tag",p)
		snd.update(dt, anim.pant, space.inside(p), anim.pose.sleep)
	# light on him, from the baked probes
	var A := space.ambient(p + Vector3(0, .2, 0))
	if A.size():
		var l := A[3].x * .3 + A[3].y * .6 + A[3].z * .1
		A[3] = A[3].lerp(Vector3(l, l, l), .6)
		for i in 6: amb[i] = amb[i].lerp(A[i], 1.0 if first else 1 - exp(-dt * 7))
	shade_t -= dt
	if shade_t < 0:
		shade_t = .15
		shade_to = 1.0 if space.cast(p + Vector3(0, .3, 0), world.sun_dir, 25, 0, 0, true) < 24.9 else 0.0
	shade = shade_to if first else damp(shade, shade_to, 2, dt)
	var lum := (amb[0].y + amb[1].y + amb[2].y * 2 + amb[3].y + amb[4].y + amb[5].y) / 7
	var we := clampf(1.5 / pow(maxf(lum, .08), .62), .6, 3) if space.inside(cam.position) else .53 + .27 * shade
	expo = we if first else damp(expo, we, 1.8, dt)
	world.env.tonemap_exposure = expo * EXPOSURE * life.exposure
	RenderingServer.global_shader_parameter_set("clock", clock)
	var balls := []
	for b: Array in [["spine", .085, 0.0], ["chest", .08, 0.0], ["hips", .08, 0.0], ["head", .07, 0.0], ["fPawL", .022, -.015], ["fPawR", .022, -.015], ["hPawL", .022, -.005], ["hPawR", .022, -.005]]:
		var q: Vector3 = charlie.bone_world(b[0])
		balls.append(Color(q.x, q.y + b[2], q.z, b[1]))
	world.shade_by(balls)
	world.cull(p, cam.position)
	mirror.follow(space.inside(cam.position) or space.inside(p),3.0 if p.y>2.4 else 0.0)
	_hints(dt)
	var lowest := minf(0, minf(minf(anim.leg_y[0], anim.leg_y[1]), minf(anim.leg_y[2], anim.leg_y[3])))
	var wind := Vector3.ZERO if space.inside(p) else Vector3(1.1, 0, .6)
	charlie.commit(dt, world.sun_dir, (p.y - 2 if air else charlie.position.y + lowest) - .004, wind, clock, amb, cam)

var shade_to := 1.0
var no_dof := false ## for measuring only
const EXPOSURE := 1.6 ## the film curve here is gentler than the browser's

func _hints(dt: float) -> void:
	var ex := 1 / maxf(expo, .1)
	var near: Node3D = null
	var nd := 1e9
	for i in treats.size():
		var t := treats[i]
		var d := t.position.distance_to(p)
		var up := absf(t.position.y - p.y) > 1.5
		var k := clampf((4.5 - d) / 1.5, 0, 1) * clampf((d - .15) / .25, 0, 1)
		var pulse := .35 + .65 * pow(.5 + .5 * sin(clock * 2.3 + i * 1.9), 3)
		var g := glints[i]
		g.visible = t.visible and k > .01 and not up and started and not ui.photo
		if g.visible:
			g.position = t.position + Vector3(0, .035, 0)
			_shine(g, .075 + .05 * pulse, Vector3(1.5, 1.15, .7) * ex, k * pulse)
		if t.visible and d + (100 if up else 0) < nd:
			nd = d + (100 if up else 0)
			near = t
	var d := ball.position.distance_to(p)
	var k := 0.0 if held else clampf((d - .8) / .8, 0, 1) * (1.0 if fetching else clampf((6 - d) / 2, 0, 1) * .6)
	mark.visible = started and k > .02 and not ui.photo
	if mark.visible: # shows where the ball lies, even in long grass
		mark.position = ball.position + Vector3(0, .1 + .02 * sin(clock * 4), 0)
		_shine(mark, .1 + .02 * d + .03 * sin(clock * 4), Vector3(1.5, 1.9, .5) * ex, k * .9)
	smell = near if near and nd < 1.4 and scent > .7 and not idling else null
	var was := scent
	scent = scent + dt if mode == "sniff" and started else 0.0
	if scent > .35 and was <= .35 and not idling:
		if not near: ui.toast("No treats left to find")
		elif nd > 100: ui.toast("Smells like treats " + ("upstairs" if near.position.y > p.y else "downstairs"))
		else: ui.toast("A treat! He can smell it" if nd < 1.4 else "A treat, very close" if nd < 4 else "A treat, that way")
	var head := charlie.bone_world("head")
	var to := Vector2(near.position.x - head.x, near.position.z - head.z) if near else Vector2.ONE
	var L := maxf(to.length(), .001)
	to /= L
	for i in wisp.size():
		var s := wisp[i]
		var u := fposmod(clock * .45 + float(i) / wisp.size(), 1)
		s.visible = scent > .35 and near != null and nd < 100 and not ui.photo
		if not s.visible: continue
		var r := .1 + u * minf(L, 1.3)
		var w := sin(u * 9 + clock * 1.5) * .025
		s.position = Vector3(head.x + to.x * r - to.y * w, p.y + .1 + .035 * sin(u * 7 + i), head.z + to.y * r + to.x * w)
		_shine(s, .05 + .05 * u, Vector3(2.6, 2, 1.2) * ex, sin(u * PI) * minf(1, (scent - .35) * 2))
	# the list of keys steps aside once walking comes naturally
	if started and not test and walked < 3:
		walked += v * dt
		if walked >= 3: ui.quiet(true)
