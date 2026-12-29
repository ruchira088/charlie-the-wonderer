class_name Tour
extends Node
## Plays the game by itself with real key presses, the same round as tools/play.mjs in the browser game, and saves
## pictures: godot --path godot -- --play <folder>

var game: Game
var ui: UI
var dir := "."
var bad := 0

func w(ms: int) -> void:
	for i in ms * 60 / 1000: await get_tree().process_frame

func key(k: Key, down: bool) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = k
	e.keycode = k
	e.pressed = down
	Input.parse_input_event(e)

func tap(k: Key) -> void:
	key(k, true)
	await get_tree().process_frame
	await get_tree().process_frame
	key(k, false)

func hold(ks: Array, ms: int) -> void:
	for k: Key in ks: key(k, true)
	await w(ms)
	say("  after holding")
	for k: Key in ks: key(k, false)
	await get_tree().process_frame

func tp(x: float, z: float, y: float, yaw: float) -> void:
	game.p = Vector3(x, game.space.ground(x, z, y + .1), z)
	game.sm = game.p
	game.yaw = yaw
	game.view_yaw = yaw + PI
	game.stand()

func shot(n: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(dir.path_join(n + ".png"))

func say(what: String) -> void:
	print(what, "  p ", game.p.snapped(Vector3.ONE * .01), "  yaw ", snappedf(game.yaw, .01), "  v ", snappedf(game.v, .01), "  ", game.mode, " ", game.anim.action,
		"  spot ", game.spot.get("label", ""))

func check(what: String, ok: bool) -> void:
	print(("ok    " if ok else "WRONG ") + what)
	if not ok: bad += 1

func run() -> void:
	await w(1300)
	say("start")
	var a := game.p
	await hold([KEY_W], 1200)
	check("walks forward", game.p.distance_to(a) > .5)
	tp(-.8, 5.3, 0, PI)
	await w(300)
	await hold([KEY_W], 7000)
	check("climbs the stairs", game.p.y > 2.9)
	await shot("p1")
	for s: Dictionary in game.world.data.spots:
		if s.label == "Your bed": tp(s.p[0] - 1.25, s.p[2], 3, 0)
	await w(500)
	say("by his bed")
	await tap(KEY_E)
	await w(4500)
	say("napping")
	check("curls up in his bed", game.mode == "sleep")
	await shot("p2")
	await tap(KEY_SPACE)
	await w(900)
	check("wakes up", game.mode == "")
	tp(1, -14.5, -.12, 1.57)
	await w(400)
	await hold([KEY_W, KEY_SHIFT], 1100)
	await tap(KEY_SPACE)
	await w(200)
	check("jumps", game.air)
	await w(700)
	check("lands", not game.air)
	await tap(KEY_T)
	await w(900)
	check("throws the ball", game.fetching or game.held)
	await shot("p3")
	for i in 14:
		if game.held: break
		await w(500)
	for k: Array in [[KEY_F, "", "rear"], [KEY_B, "", "bark"], [KEY_X, "", "shake"], [KEY_Q, "", ""], [KEY_C, "sit", ""], [KEY_Z, "lie", ""], [KEY_G, "sniff", ""], [KEY_O, "sniff", ""], [KEY_V, "sniff", ""]]:
		await tap(k[0])
		await w(350)
		check("key %s: %s%s" % [OS.get_keycode_string(k[0]), k[1], k[2]], game.mode == k[1] and (k[2] == "" or game.anim.action == k[2]))
		await w(2400 if k[0] == KEY_F else 900)
	await shot("p4")
	tp(.71, 6.35, 0, 0)
	await w(500)
	say("at the front door")
	var d: Doors.Door = game.spot.get("door")
	check("is asked about the front door", d != null)
	if d:
		await tap(KEY_E)
		await w(1900)
		check("opens it", d.k > .9)
		await hold([KEY_W], 1500)
		check("walks out", game.p.z > 7.2)
		await shot("p5")
		tp(.71, 6.35, 0, 0)
		await w(400)
		await tap(KEY_E)
		await w(1600)
		check("shuts it", d.k < .1)
	# into every treat, and along the ways between rooms
	var left := game.got
	for t in game.treats:
		if not t.visible: continue
		tp(t.position.x, t.position.z, t.position.y, 0)
		await w(120)
	check("finds the treats (%d)" % (game.got - left), game.got > left + 12)
	await w(3000)
	tp(.3, -4, 0, PI)
	await tap(KEY_L)
	await w(600)
	await shot("p6")
	await tap(KEY_L)
	await tap(KEY_P)
	await w(400)
	check("photo mode hides the hints", ui.photo and not ui.hud.visible)
	await shot("p7")
	ui.photos = dir
	var had := DirAccess.get_files_at(dir).size()
	await tap(KEY_ENTER)
	await w(1500)
	check("saves a photo", DirAccess.get_files_at(dir).size() == had + 1)
	await tap(KEY_P)
	# Check each new interaction in a running world, with saving still disabled.
	game.held = false
	game.anim.hold = false
	game.fetching = false
	game.v = 0
	tp(.82,4.73,0,PI)
	var start: Vector3 = game.life.actors.vacuum.position
	for k: Key in [KEY_N,KEY_N,KEY_I,KEY_J,KEY_M,KEY_R,KEY_U,KEY_2,KEY_1,KEY_Y]:
		await tap(k)
	await w(1050)
	var life := game.life
	check("switches and midnight",life.phase==2 and life.lamps and life.tv and life.running and life.blinds and life.rain)
	check("cupboard opens",life.actors.cupboard.rotation.y < -1.3)
	check("vacuum moves",life.actors.vacuum.position.distance_to(start)>.05)
	check("listens for the doorbell",life.autonomous and life.alert>0 and life.focus!=null)
	await hold([KEY_A],100)
	check("steering interrupts roaming",life.rest>3)
	await tap(KEY_1)
	for k: Key in [KEY_N,KEY_N,KEY_I,KEY_M]: await tap(k)
	game.v = 0
	tp(-1,-14.1,-.12,PI)
	await w(950)
	check("bird flies and rain wets the coat",life.flight>0 and life.wet>.1)
	await shot("rain")
	await tap(KEY_R)
	await tap(KEY_X)
	await w(1400)
	check("shakes off water",life.wet<.05)
	tp(-3.81,-3.49,0,PI)
	await w(200)
	await tap(KEY_E)
	await w(3300)
	check("dinner disappears",life.meal=="eat" and life.dinner==0)
	tp(-3.53,-3.49,0,PI)
	await w(200)
	await tap(KEY_E)
	await w(450)
	check("drinks from water bowl",life.meal=="drink" and game.eating>0)
	await w(2900)
	game.ball.position = game.p+Vector3(0,.03,-.22)
	game.bv = Vector3.ZERO
	await tap(KEY_K)
	await w(170)
	check("nudges ball",game.ball.position.distance_to(game.p)>.35)
	print("finished, wrong: ", bad)
	get_tree().quit(mini(bad, 1))
