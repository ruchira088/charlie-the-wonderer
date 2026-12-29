class_name Animator
extends RefCounted
## How Charlie moves, modelled on his videos: a quick little trot, bounding zoomies, tight spins, and his signature
## move, up on his back legs. The same motion as src/charlie/animator.js.

const LEGS := [["f", "L", 1.0], ["f", "R", -1.0], ["h", "L", 1.0], ["h", "R", -1.0]]
const WALK := [.25, .75, 0.0, .5]
const TROT := [.5, 1.0, 0.0, .5]
const RUN := [.48, .6, 0.0, .12]

var c: Charlie
var B := {}
var phase := 0.0
var breath := 0.0
var t := 0.0
var pose := {"sit": 0.0, "lie": 0.0, "sleep": 0.0, "rear": 0.0, "sniff": 0.0}
var want := {}
var action := ""
var at := 0.0
var dur := 1.0
var next := []
var speed := 0.0
var turn := 0.0
var air := 0.0
var vy := 0.0
var pant := 0.0
var excite := .4
var blink_t := 2.0
var blink_a := 0.0
var look := Vector2.ZERO
var look_t := Vector2.ZERO
var next_look := 1.0
var ear := [[0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0]] # x z vx vz
var tag_x := 0.0
var tag_v := 0.0
var down := [true, true, true, true]
var steps: Array[int] = []
var body_y := 0.0
var gaze := false
var slope := 0.0
var leg_y := [0.0, 0.0, 0.0, 0.0]
var tilt := 0.0
var tilt_v := 0.0
var wag := 0.0
var hold := false
var last_v := 0.0
var on_play := Callable()
var L1: float
var L2: float
var L3: float
var L4: float
var HM: Vector3

func _init(charlie: Charlie) -> void:
	c = charlie
	B = c.names
	L1 = _d("fUpL", "fLoL").length()
	L2 = _d("fLoL", "fPawL").length()
	L3 = _d("hUpL", "hLoL").length()
	L4 = _d("hLoL", "hMeL").length()
	HM = _d("hPawL", "hMeL")

func _d(a: String, b: String) -> Vector3:
	return c.home[B[b]] - c.home[B[a]]

static func damp(a: float, b: float, k: float, dt: float) -> float:
	return lerpf(a, b, 1 - exp(-k * dt))

func play(n: String, length: float) -> bool:
	if action != "":
		if n != action: next = [n, length]
		return false
	action = n
	at = 0
	dur = length
	if on_play.is_valid(): on_play.call(n)
	return true

func _euler(x: float, y: float, z: float) -> Quaternion:
	return Quaternion.from_euler(Vector3(x, y, z)) # yaw, then pitch, then roll

func _turn(n: String, x: float, y: float, z: float) -> void:
	var i: int = B[n]
	c.q[i] = _euler(x, y, z)
	c.gq[i] = c.gq[c.parent[i]] * c.q[i]

func _place(n: String, g: Quaternion) -> void:
	var i: int = B[n]
	c.q[i] = (c.gq[c.parent[i]].inverse() * g).normalized()
	c.gq[i] = g

func _aim(n: String, rest: Vector3, dir: Vector3) -> void:
	_place(n, Quaternion(rest.normalized(), dir.normalized()))

func _knee(root: Vector3, target: Vector3, a: float, b: float, pole: Vector3) -> Vector3:
	var d := target - root
	var L := clampf(d.length(), absf(a - b) + .001, a + b - .0008)
	d = d.normalized()
	var x := (a * a - b * b + L * L) / (2 * L)
	var h := sqrt(maxf(a * a - x * x, 0))
	return root + d * x + (pole - d * pole.dot(d)).normalized() * h

func update(dt: float, s: Dictionary) -> void:
	t += dt
	dt = minf(dt, .05)
	speed = damp(speed, s.speed, 9, dt)
	turn = damp(turn, s.turn, 9, dt)
	air = damp(air, 1.0 if s.air else 0.0, 16, dt)
	vy = s.vy
	var v := speed
	var moving := v > .04
	excite = damp(excite, clampf(v / 2.2 + (.5 if action != "" else 0.0), .12, 1), .8 if v > 1.2 else .12, dt)
	pant = damp(pant, 1.0 if excite > .45 and pose.sleep < .1 else 0.0, .7, dt)
	for k: String in pose: pose[k] = damp(pose[k], want.get(k, 0.0), 3 if k == "sleep" else 7, dt)
	var act := {}
	var u := 0.0
	if action != "":
		at += dt / dur
		u = at
		act[action] = sin(PI * clampf(u, 0, 1))
		if u >= 1:
			action = ""
			act = {}
			if next.size():
				var n := next
				next = []
				play(n[0], n[1])
	var P := pose
	var rear := maxf(P.rear, smoothstep(0, .45, act.get("rear", 0.0)))
	var shake: float = act.get("shake", 0.0)
	var bark := (maxf(0, sin(u * PI * 4)) * (1.0 if u < .95 else 0.0)) if act.has("bark") else 0.0
	var bow := smoothstep(0, .5, act.get("bow", 0.0))
	var eat := smoothstep(0, .35, act.get("eat", 0.0))
	var lick: float = act.get("lick", 0.0)

	# ---- gait
	var wT := smoothstep(.55, .95, v)
	var wR := smoothstep(1.55, 2.2, v)
	var freq := lerpf(lerpf(1.15 + v * 1.7, 1.7 + v * .95, wT), 2.3 + v * .72, wR) * (1.0 if moving else 0.0)
	var duty := lerpf(lerpf(.66, .5, wT), .31, wR)
	var turn_step := 1.9 if not moving and absf(turn) > .4 else 0.0
	phase += dt * (freq if freq else turn_step)
	var ph := phase
	var on := clampf(v / .12 + (.8 if turn_step else 0.0), 0, 1) * (1 - air)
	var still := 1 - clampf(v * 3, 0, 1)
	var c2 := cos(ph * PI * 4)
	var s1 := sin(ph * PI * 2)
	var bob := on * (lerpf(.0025, .0075, wT) * (1 - wR) * c2 + wR * (.011 * sin(ph * TAU - .8) - .03))
	var rock := on * wR * .11 * sin(ph * TAU + .9)
	var flex := on * wR * .2 * sin(ph * TAU + 2.4)
	breath += dt * lerpf(lerpf(1.7, 13, pant), 1.1, P.sleep)
	var br := sin(breath)
	var breathe: float = br * lerpf(.0012, .0011, pant) * (1 + P.sleep * 1.65)

	# ---- body
	var hy: float = c.home[B.hips].y + bob + breathe
	var hz: float = c.home[B.hips].z
	var pitch := rock - air * clampf(vy * .16, -.32, .38)
	var roll := on * (1 - wR) * .035 * s1 - turn * .035 * clampf(v, 0, 1.5)
	hy -= P.sit * .108 + P.lie * .122 + rear * .028 - bow * .012 + shake * .008
	hz += P.sit * -.005 + rear * .015
	pitch += -P.sit * .63 + P.lie * .015 - rear * (.98 + .05 * sin(t * 5)) + bow * .42 + slope * (1 - rear) * (1 - P.sit)
	hy += body_y
	roll += shake * .42 * sin(t * 46)
	var yaw := shake * .1 * sin(t * 46 + 1)
	c.q[B.root] = Quaternion.IDENTITY
	c.gq[B.root] = Quaternion.IDENTITY
	c.at[B.hips] = Vector3(0, hy, hz)
	_place("hips", _euler(pitch, yaw, roll))
	var curl: float = P.sleep
	var tb := clampf(turn * .085, -.28, .28)
	_turn("spine", flex + P.sit * -.05 + on * .012 * c2, tb + curl * .62 + on * (1 - wR) * .05 * s1, on * .02 * s1 + shake * .2 * sin(t * 46 - .8))
	_turn("chest", -flex * .8 + P.sit * .12 + rear * .12 - bow * .08, tb + curl * .62 - on * (1 - wR) * .05 * s1, shake * .25 * sin(t * 46 - 1.6))

	# ---- attention
	next_look -= dt
	if next_look < 0:
		next_look = 1.2 + randf() * 3.2
		gaze = randf() < .5
		look_t = Vector2((randf() - .5) * 1.5, (randf() - .6) * .35)
		tilt = (-1 if randf() < .5 else 1) * .24 if randf() < .3 else 0.0
	var ly := look_t.x * still
	var lp := look_t.y * still
	if (gaze or s.portrait) and still > .3:
		ly = clampf(s.cam_yaw, -1.15, 1.15)
		lp = clampf(-s.cam_pitch * .8, -.6, .35)
	if moving:
		ly = clampf(turn * .22, -.6, .6)
		lp = .04
	if s.get("focus") != null and not s.portrait and not eat and not P.sniff:
		ly = s.focus.x
		lp = s.focus.y
	var perk: float = minf(1,s.get("alert",0.)*2)*(1-P.sleep)
	var yawn: float = act.get("yawn",0.)
	lp -= yawn*.35
	var scratch: float = act.get("scratch",0.)*(1-on)
	ly -= scratch*.48
	lp += scratch*.28
	if P.sleep > .3:
		ly = 0
		lp = 0
	look.x = damp(look.x, ly, 5, dt)
	look.y = damp(look.y, lp, 5, dt)
	tilt_v = damp(tilt_v, tilt * still * (0.0 if P.sleep > .2 else 1.0), 5, dt)
	for side: String in ["L","R"]:
		c.parts["ball"+side].rotation = Vector3(look.y*.18,(.2 if side=="L" else -.2)+look.x*.14,0)
	var sn := maxf(P.sniff, eat)
	var nod := on * (.03 * c2 * (1 - wR) - rock * .55) + sn * .05 * sin(t * (11 if eat else 17))
	var level := -pitch * .55
	_turn("neck", level * .55 + P.sit * .22 + P.lie * -.06 + sn * 1.02 + bow * -.3 + nod * .4 + look.y * .4 + curl * .85, look.x * .42 + curl * .55, 0)
	_turn("head", level * .45 + P.sit * .16 + sn * .28 - bow * .22 + nod + look.y * .6 - bark * .2 + curl * -.12 + rear * -.02, look.x * .55 + curl * .4 + shake * .25 * sin(t * 46 - 2.6), tilt_v + shake * .55 * sin(t * 46 - 2.4) + curl * .28)
	var smile: float = clampf(sin(t * .31) * 3 - 1.2, 0, 1) * (1 - P.sleep) * (1 - sn)
	var pant_o: float = pant * (1 - P.sleep) * (1 - sn)
	var jaw := maxf(maxf(pant_o * (.21 + .035 * br), bark * .5), maxf(eat * (.1 + .1 * sin(t * 22)), rear * .24))
	jaw = maxf(maxf(jaw, .16 if hold else 0.0), (.05 + .08 * smile) * (1 - P.sleep) * (1 - sn))
	jaw = maxf(jaw,yawn*yawn*.58)
	_turn("jaw", jaw, 0, 0)
	var out := maxf(maxf(pant_o, smile * .62), maxf(rear * .8, lick)) * (0.0 if hold else 1.0)
	var tg: Node3D = c.parts.tongue
	tg.position = Vector3(0, c.tongue_home.y + .0006 * br * out + .0032 * smile, c.tongue_home.z + out * .013)
	tg.rotation.x = out * .35 + lick * -.9
	tg.visible = jaw > .035 or out > .1

	# ---- ears and tag swing on springs
	var now := vy + bob * 60
	var acc := clampf(last_v - now, -4, 4)
	last_v = now
	var back := clampf(v * .13, 0, .42)
	for i in 2:
		var e: Array = ear[i]
		var sd := -1.0 if i else 1.0
		var fz := -shake * 1.9 * sin(t * 46 - 3) * sd + clampf(vy * -.22, -.1, .75) * air + rear * .22 + on * wR * .28 * (1 + sin(ph * TAU + 1)) + absf(turn) * .035
		e[3] += ((fz - e[1]) * 190 - e[3] * 15) * dt
		e[2] += ((back + nod * 1.6 - e[0]) * 150 - e[2] * 13) * dt
		e[1] += e[3] * dt
		e[0] += e[2] * dt
		var S := "R" if i else "L"
		var drop := -tilt_v * (.55 if tilt_v * sd < 0 else .42) # ears hang straight down when he tips his head
		_turn("ear" + S, e[0] * .7 - perk*.26 + clampf(-nod, -.3, .3), 0, clampf(e[1], -.25, 1.25) * sd + bark * .1 * sd + drop)
		_turn("earT" + S, e[0], 0, clampf(e[1] * .8, -.2, .9) * sd + drop)
	tag_v += ((-pitch * .5 - turn * .1 - tag_x) * 170 - tag_v * 7 + acc * 30) * dt
	tag_x += tag_v * dt
	var worn := c.outfit > 0
	c.parts.tag.position.z = .0595 + (0.0 if worn else .006) + (.021 if worn else .040) * P.sit # sitting pushes the chest out
	c.parts.tag.rotation = Vector3(clampf(tag_x, -.7, .7) - .62 - P.sit * (.3 if worn else .4), 0, clampf(turn * -.12, -.5, .5))

	# ---- tail: high and happy, wag speed follows mood
	var mood: float = clampf(excite + rear * .5 + (.25 if still and gaze else 0.0), 0, 1) * (1 - P.sleep)
	wag += dt * lerpf(7, 19, mood)
	var amp: float = lerpf(.05, .24, mood) * (1 - P.sleep)
	var dn: float = P.sleep * .5 + P.sit * .52 + P.lie * .42
	for i in 5:
		var w := amp * sin(wag - i * .55)
		_turn("tail%d" % i, -dn * (1.15 if i < 2 else -.35) + on * wR * .13 * (-1 if i < 3 else 0) + .03 * sin(t * 1.3 + i), w * .5 + curl * .45, w * 1.1 + shake * .3 * sin(t * 46 - 4 - i))

	# ---- legs
	c.pose()
	var xf := c.global_transform
	var sum_f := 0.0
	var sum_h := 0.0
	var low := 0.0
	steps.clear()
	var stance := ((duty * v) / maxf(freq, .5)) * lerpf(1, .74, wR)
	for i in 4:
		var fh: String = LEGS[i][0]
		var S: String = LEGS[i][1]
		var sd: float = LEGS[i][2]
		var front := fh == "f"
		var p := fposmod(ph + lerpf(lerpf(WALK[i], TROT[i], wT), RUN[i], wR), 1.0)
		var foot: Vector3 = c.home[B[fh + "Paw" + S]]
		var lift := 0.0
		var z := 0.0
		var toe := 0.0
		if on > .01:
			if p < duty: z = lerpf(.5, -.5, p / duty)
			else:
				var k := (p - duty) / (1 - duty)
				z = lerpf(-.5, .5, k * k * (3 - 2 * k))
				lift = sin(PI * k)
				toe = sin(PI * minf(1, k * 1.5))
			var is_down := p < duty
			if is_down and not down[i] and on > .5 and air < .3: steps.append(i)
			down[i] = is_down
			foot.z += z * (stance + (.02 if turn_step else 0.0)) * on
			foot.y += lift * on * lerpf(lerpf(.024, .032, wT), .05, wR)
			foot.x += -sd * .012 * wT * on + clampf(turn, -3, 3) * .004 * z * (1 if front else -1)
		if front:
			foot.z += P.sit * -.012 + P.lie * .105 * (1 - P.sleep * .45)
			foot.y -= P.lie * .014
			foot.x += sd * P.lie * .012
			foot.z += bow * .09
			foot.x *= 1 + bow * .3
		else:
			foot.z += P.sit * .062 + P.lie * .085
			foot.x += sd * (P.sit * .026 + P.lie * .02)
		if air > .01:
			var up := vy > 0
			foot.z += air * ((-.01 if up else .055) if front else (-.06 if up else .02))
			foot.y += air * ((.06 if up else .015) if front else (0.0 if up else .04))
		if not front and sd>0: foot = foot.lerp(Vector3(.098,.21+.021*sin(t*31),.095),scratch)
		foot.z += .018*P.sleep*pow(maxf(0,sin(t*1.34)),10)*sin(25*t+i)
		var wp := xf * Vector3(foot.x, 0, foot.z)
		var hgt: float = 0.0 if air > .5 else clampf(s.height.call(wp.x, wp.z) - xf.origin.y, -.3, .3)
		leg_y[i] = damp(leg_y[i], hgt, 22, dt)
		hgt = leg_y[i]
		foot.y += hgt
		if front: sum_f += hgt
		else: sum_h += hgt
		low = minf(low, hgt)
		var root := c.gp[B[fh + "Up" + S]]
		if front and rear > .01:
			var paw := root + Vector3(sd * .006, -.055 + .035 * sin(t * 13 + i * 2.6), .085 + .02 * cos(t * 13 + i * 2.6))
			foot = foot.lerp(paw, rear)
			toe = rear * .7
		if front:
			var e := _knee(root, foot, L1, L2, Vector3(sd * .1, 0, -1))
			_aim("fUp" + S, _d("fUp" + S, "fLo" + S), e - root)
			_aim("fLo" + S, _d("fLo" + S, "fPaw" + S), foot - e)
			_place("fPaw" + S, _euler(toe * .9 - P.lie * .12, 0, 0))
		else:
			var flat := maxf(P.sit, P.lie)
			var m := Vector3(0, HM.y, HM.z).lerp(Vector3(0, .006, -.036), flat)
			m = m.rotated(Vector3.RIGHT, -toe * .5 + clampf(z, -.5, .5) * -.35 * on * (0.0 if lift else 1.0))
			var hock := foot + m
			var k := _knee(root, hock, L3, L4, Vector3(sd * .22, .1, 1))
			_aim("hUp" + S, _d("hUp" + S, "hLo" + S), k - root)
			_aim("hLo" + S, _d("hLo" + S, "hMe" + S), hock - k)
			_aim("hMe" + S, Vector3(0, -HM.y, -HM.z), -m)
			_place("hPaw" + S, _euler(toe * .8, 0, 0))
	slope = damp(slope, clampf(atan2((sum_h - sum_f) / 2, .2), -.6, .6), 10, dt)
	body_y = damp(body_y, lerpf(sum_h / 2, low, .35), 14, dt)

	# ---- eyes
	blink_t -= dt
	if blink_t < 0:
		blink_t = 1.6 + randf() * 4
		blink_a = .001
	if blink_a > 0:
		blink_a += dt / .17
		if blink_a >= 1: blink_a = 0
	c.blink(maxf(maxf(sin(PI * blink_a) if blink_a > 0 else 0.0, P.sleep), maxf(shake * .9, maxf(bark * .3, lick * .6))))
	for S: String in ["L", "R"]:
		var x := 1.0 if S == "L" else -1.0
		c.parts["ball" + S].rotation = Vector3(clampf(lp - look.y, -.2, .2) * -.5, x * .16 + clampf(ly - look.x, -.3, .3) * .6, 0)
