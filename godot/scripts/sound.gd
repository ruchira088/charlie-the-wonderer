class_name Sound
extends Node
## Small made-up soundscape: claws on tile, panting, barks, birds outside. Every sound is worked out once at the start.

const RATE := 44100
var clips := {}
var players: Array[AudioStreamPlayer] = []
var next := 0
var pant_t := 0.0
var bird_t := 2.0
var breath_in := false

func _ready() -> void:
	seed(7)
	for i in 14:
		var p := AudioStreamPlayer.new()
		add_child(p)
		players.append(p)
	for i in 5:
		clips["tile%d" % i] = _mix(.09, [[3700 * randf_range(.85, 1.25), 5, .022, .1, 0], [3700 * randf_range(.85, 1.25), 5, .022, .1, .008 * randf()], [240, 1, .05, .09, 0]])
		clips["wood%d" % i] = _mix(.09, [[2100 * randf_range(.85, 1.25), 5, .022, .1, 0], [2100 * randf_range(.85, 1.25), 5, .022, .1, .008 * randf()], [170, 1, .05, .09, 0]])
		clips["grass%d" % i] = _mix(.1, [[900 * randf_range(.8, 1.2), .7, .07, .05, 0]])
		clips["munch%d" % i] = _mix(.08, [[randf_range(1500, 3000), 2, .05, .12, 0]])
	for i in 3: clips["bark%d" % i] = _bark()
	var sh := []
	for i in 9: sh.append([700 + (i % 2) * 400, .8, .07, .09, i * .068])
	clips.shake = _mix(.7, sh)
	clips.pant_in = _mix(.2, [[1500, .9, .16, .035, 0]])
	clips.pant_out = _mix(.2, [[1050, .9, .16, .035, 0]])
	clips.snore = _mix(1.2, [[420, 1.2, 1.1, .03, 0]])
	clips.shut_swing = _mix(.25, [[150, .9, .16, .34, 0], [1900, 3, .04, .12, 0]])
	clips.shut_slide = _mix(.25, [[210, .9, .16, .34, 0], [900, 3, .04, .12, 0]])
	clips.shut_roll = _mix(.25, [[210, .9, .16, .34, 0], [1900, 3, .04, .12, 0]])
	clips.move_swing = _mix(.2, [[2600, 5, .03, .12, 0], [1500, 4, .04, .1, .07]])
	var roll := []
	for i in 26: roll.append([330 + 90 * (i % 3), 1, .14, .1, i * .1])
	clips.move_roll = _mix(2.8, roll)
	var slide := []
	for i in 9: slide.append([520, 1, .14, .05, i * .13])
	clips.move_slide = _mix(1.3, slide)
	for i in 6: clips["bird%d" % i] = _bird()
	randomize()

static func _wav(x: PackedFloat32Array) -> AudioStreamWAV:
	var b := PackedByteArray()
	b.resize(x.size() * 2)
	for i in x.size(): b.encode_s16(i * 2, int(clampf(x[i] * .55, -1, 1) * 32767))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.data = b
	return w

## filtered puffs of noise: pitch, sharpness, seconds, loudness, start
static func _puff(out: PackedFloat32Array, f: float, q: float, length: float, g: float, at: float) -> void:
	var w := TAU * f / RATE
	var al := sin(w) / (2 * q)
	var a0 := 1 + al
	var c := cos(w)
	var x1 := 0.0
	var x2 := 0.0
	var y1 := 0.0
	var y2 := 0.0
	var o := int(at * RATE)
	var rise := minf(.004, length * .2)
	for i in int(length * RATE):
		var t := float(i) / RATE
		var x := randf() * 2 - 1
		var y := (al * x - al * x2 + 2 * c * y1 - (1 - al) * y2) / a0
		x2 = x1
		x1 = x
		y2 = y1
		y1 = y
		var e := g * t / rise if t < rise else g * pow(.0001 / g, (t - rise) / (length - rise))
		if o + i < out.size(): out[o + i] += y * e

static func _mix(length: float, puffs: Array) -> AudioStreamWAV:
	var out := PackedFloat32Array()
	out.resize(int(length * RATE))
	for p: Array in puffs: _puff(out, p[0], p[1], p[2], p[3], p[4])
	return _wav(out)

static func _bark() -> AudioStreamWAV:
	var out := PackedFloat32Array()
	out.resize(int(.55 * RATE))
	for at: float in [0.0, .3]:
		var base := 560 + randf() * 60
		var ph := 0.0
		var ph2 := 0.0
		var st := [[1050.0, 3.0, .8, 0.0, 0.0, 0.0, 0.0], [2300.0, 4.0, .5, 0.0, 0.0, 0.0, 0.0], [3900.0, 5.0, .18, 0.0, 0.0, 0.0, 0.0]]
		for i in int(.19 * RATE):
			var t := float(i) / RATE
			var f := base * (.75 * pow(1.45 / .75, t / .035) if t < .035 else 1.45 * pow(.7 / 1.45, minf(1, (t - .035) / .115)))
			ph = fmod(ph + f / RATE, 1)
			ph2 = fmod(ph2 + f * 1.51 / RATE, 1)
			var x := tanh((ph * 2 - 1 + absf(ph2 * 4 - 2) - 1 + randf_range(-.12, .12)) * 3.5)
			var y := 0.0
			for s: Array in st:
				var w: float = TAU * s[0] / RATE
				var al: float = sin(w) / (2 * s[1])
				var v: float = (al * x - al * s[4] + 2 * cos(w) * s[5] - (1 - al) * s[6]) / (1 + al)
				s[4] = s[3]
				s[3] = x
				s[6] = s[5]
				s[5] = v
				y += v * s[2]
			var e := t / .012 * .5 if t < .012 else .5 * pow(.0016, minf(1, (t - .012) / .158))
			out[int(at * RATE) + i] += y * e
		_puff(out, 1900, 1, .1, .16, at)
	return _wav(out)

static func _bird() -> AudioStreamWAV:
	var n := randi_range(2, 5)
	var f := 2600 + randf() * 1800
	var out := PackedFloat32Array()
	out.resize(int((n * .13 + .15) * RATE))
	for k in n:
		var ph := 0.0
		var up := 1.1 + randf() * .3
		for i in int(.11 * RATE):
			var t := float(i) / RATE
			ph += TAU * f * (pow(up, t / .05) if t < .05 else up * pow(.9 / up, (t - .05) / .05)) / RATE
			out[int(k * .13 * RATE) + i] += sin(ph) * .12 * (t / .02 if t < .02 else maxf(0, 1 - (t - .02) / .09))
	return _wav(out)

func play(n: String, k := 1.0) -> void:
	var p := players[next]
	next = (next + 1) % players.size()
	p.stream = clips[n]
	p.volume_db = linear_to_db(maxf(k, .001))
	p.pitch_scale = randf_range(.96, 1.05)
	p.play()

func step(surface: String, v: float) -> void:
	play(("grass" if surface == "grass" else "wood" if surface == "wood" else "tile") + str(randi() % 5), .35 + minf(1, v / 2) * .65)

func munch() -> void:
	play("munch%d" % (randi() % 5))

func door(type: String, stage: String) -> void:
	play(stage + "_" + type)

func update(dt: float, pant: float, inside: bool, sleep: float) -> void:
	pant_t -= dt
	if pant > .4 and pant_t < 0:
		pant_t = .235
		breath_in = not breath_in
		play("pant_in" if breath_in else "pant_out", pant)
	if sleep > .8 and pant_t < 0:
		pant_t = 2.6
		play("snore")
	bird_t -= dt
	if bird_t < 0:
		bird_t = 1.5 + randf() * 5
		play("bird%d" % (randi() % 6), .06 if inside else .24)
