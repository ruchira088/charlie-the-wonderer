class_name UI
extends CanvasLayer
## Everything on top of the picture: the start screen, short messages, the list of things to do and photo mode.

signal go
signal new_day

const LIST := [
	["treats", "Sniff out all the treats", 1], ["fetch", "Fetch the ball three times", 3], ["eat", "Eat dinner", 1],
	["drink", "Have a drink of water", 1], ["bed", "Curl up in Charlie's bed", 1], ["couch", "Nap on the good couch", 1],
	["big", "Steal the big bed upstairs", 1], ["lawn", "Roll about on the back lawn", 1],
	["garage", "Let yourself into the garage", 1], ["street", "Bark at the street", 1], ["jumper", "Wear the red jumper", 1],
]
const KEYS := [
	["WASD / arrows", "walk"], ["Shift", "zoomies"], ["Space", "jump up on things"], ["E", "doors, beds, bowls"],
	["G", "sniff out treats"], ["T", "throw the ball"], ["L", "things to do"], ["F", "up on back legs"], ["B", "bark"],
	["C / Z", "sit / lie down"], ["X / Q", "shake / spin"], ["O", "change outfit"], ["V", "camera view"],
	["P", "take a photo"], ["Drag", "look around"], ["Scroll", "closer / further"], ["1 / 2","roam / cupboard"], ["K / Y", "nudge / doorbell"], ["N / R","time / rain"], ["I / U","lights / blinds"], ["J / M","TV / vacuum"], ["H", "hide this list"], ["Esc", "quit"],
]
var got := {}
var hud := Control.new()
var toast_l: Label
var toast_t := 0.0
var ask_l: RichTextLabel
var mode_l: RichTextLabel
var treats_l: Label
var keys_box: PanelContainer
var hint: Control
var day_l: RichTextLabel
var todo_box: PanelContainer
var todo_l: RichTextLabel
var load_box: Control
var bar: ProgressBar
var msg: Label
var go_b: Button
var photo_l: Control
var flash := ColorRect.new()
var photo := false
var saving := false
var pace: Pace
var photos := OS.get_system_dir(OS.SYSTEM_DIR_PICTURES)
var k := 1.0 ## how much bigger things are drawn on a sharp screen

static func font(weight: int) -> SystemFont:
	var f := SystemFont.new()
	f.font_names = ["SF Pro Rounded", "SF Pro Text", "Helvetica Neue"]
	f.font_weight = weight
	return f

func _label(size: int, weight := 500) -> Label:
	var l := Label.new()
	l.add_theme_font_override("font", font(weight))
	l.add_theme_font_size_override("font_size", int(size * k))
	l.add_theme_color_override("font_color", Color(1, .99, .96))
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, .45))
	l.add_theme_constant_override("shadow_outline_size", int(6 * k))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

func _rich(size: int) -> RichTextLabel:
	var l := RichTextLabel.new()
	l.bbcode_enabled = true
	l.fit_content = true
	l.autowrap_mode = TextServer.AUTOWRAP_OFF
	l.scroll_active = false
	for n in ["normal", "bold"]: l.add_theme_font_override(n + "_font", font(500 if n == "normal" else 700))
	for n in ["normal", "bold"]: l.add_theme_font_size_override(n + "_font_size", int(size * k))
	l.add_theme_color_override("default_color", Color(1, .99, .96))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

func _glass(pad := 14.0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = Color(.09, .08, .07, .52)
	s.set_corner_radius_all(int(14 * k))
	s.set_content_margin_all(pad * k)
	s.corner_detail = 12
	return s

func _panel(inside: Control, pad := 14.0) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _glass(pad))
	p.add_child(inside)
	return p

func _put(c: Control, preset: Control.LayoutPreset, margin := 22.0, where: Node = hud) -> void:
	where.add_child(c)
	_pin(c, preset, margin)

## fixes one point of the box in place and lets it grow from there when its text gets longer
func _pin(c: Control, preset: Control.LayoutPreset, margin: float) -> void:
	c.set_anchors_preset(preset)
	var m := margin * k
	var x := 0.0 if c.anchor_left == .5 else m if c.anchor_left == 0 else -m
	var y := 0.0 if c.anchor_top == .5 else m if c.anchor_top == 0 else -m
	c.offset_left = x
	c.offset_right = x
	c.offset_top = y
	c.offset_bottom = y
	c.grow_horizontal = [Control.GROW_DIRECTION_END, Control.GROW_DIRECTION_BOTH, Control.GROW_DIRECTION_BEGIN][int(c.anchor_left * 2)]
	c.grow_vertical = [Control.GROW_DIRECTION_END, Control.GROW_DIRECTION_BOTH, Control.GROW_DIRECTION_BEGIN][int(c.anchor_top * 2)]

func _ready() -> void:
	k = minf(maxf(1, DisplayServer.screen_get_scale()), get_viewport().get_visible_rect().size.y / 570.)
	got = Save.read("day", {})
	add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.modulate.a = 0
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", int(14 * k))
	grid.add_theme_constant_override("v_separation", int(3 * k))
	for r: Array in KEYS:
		for i in 2:
			var l := _label(13, 700 if i == 0 else 400)
			l.text = r[i]
			grid.add_child(l)
	keys_box = _panel(grid)
	_put(keys_box, Control.PRESET_BOTTOM_LEFT)
	var h := _rich(13)
	h.text = "[b]H[/b]  controls"
	hint = _panel(h, 9)
	hint.visible = false
	_put(hint, Control.PRESET_BOTTOM_LEFT)
	treats_l = _label(17, 650)
	_put(treats_l, Control.PRESET_TOP_RIGHT)
	day_l = _rich(14)
	_put(day_l, Control.PRESET_TOP_LEFT)
	toast_l = _label(24, 650)
	_put(toast_l, Control.PRESET_CENTER_TOP, 90)
	toast_l.modulate.a = 0
	ask_l = _rich(17)
	var a := _panel(ask_l, 11)
	a.name = "ask"
	_put(a, Control.PRESET_CENTER_BOTTOM, 70)
	a.visible = false
	mode_l = _rich(14)
	mode_l.text = "[b]Following his nose[/b]  ·  G or Shift to stop"
	_put(mode_l, Control.PRESET_CENTER_BOTTOM, 34)
	mode_l.visible = false
	todo_l = _rich(16)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", int(12 * k))
	col.add_child(todo_l)
	var nd := _button("Start a new day", 14)
	nd.pressed.connect(func() -> void: new_day.emit())
	col.add_child(nd)
	todo_box = _panel(col, 22)
	(todo_box.get_theme_stylebox("panel") as StyleBoxFlat).bg_color.a = .8
	_put(todo_box, Control.PRESET_CENTER)
	todo_box.visible = false
	var pl := _rich(15)
	pl.text = "[b]Enter[/b]  save photo      [b]P[/b]  done"
	photo_l = _panel(pl, 11)
	_put(photo_l, Control.PRESET_CENTER_BOTTOM, 30, self)
	photo_l.visible = false
	add_child(flash)
	flash.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	flash.color = Color(1, 1, 1, 0)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_start_screen()
	_show()

func _button(t: String, size: int) -> Button:
	var b := Button.new()
	b.text = t
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", font(650))
	b.add_theme_font_size_override("font_size", int(size * k))
	for s: Array in [["normal", 1.0], ["hover", 1.08], ["pressed", .9]]:
		var x := _glass(12)
		x.bg_color = Color(.96 * s[1], .93 * s[1], .87 * s[1]).clamp()
		x.content_margin_left = 26 * k
		x.content_margin_right = 26 * k
		x.set_corner_radius_all(int(24 * k))
		b.add_theme_stylebox_override(s[0], x)
	for c in ["font_color", "font_hover_color", "font_pressed_color"]: b.add_theme_color_override(c, Color(.16, .13, .11))
	return b

func _start_screen() -> void:
	load_box = Control.new()
	add_child(load_box)
	load_box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var dark := ColorRect.new()
	dark.color = Color(.08, .07, .06)
	dark.name = "dark"
	load_box.add_child(dark)
	dark.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var col := VBoxContainer.new()
	col.alignment = BoxContainer.ALIGNMENT_END
	col.add_theme_constant_override("separation", int(16 * k))
	load_box.add_child(col)
	col.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	col.offset_bottom = -56 * k
	col.offset_left = 72 * k # he stands to the right of the words
	var h := _label(72, 750)
	h.text = "Charlie"
	col.add_child(h)
	msg = _label(17)
	msg.text = "Brushing the coat…"
	col.add_child(msg)
	bar = ProgressBar.new()
	bar.show_percentage = false
	bar.max_value = 1
	bar.custom_minimum_size = Vector2(260, 5) * k
	bar.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	for s: Array in [["background", .2], ["fill", 1.0]]:
		var x := StyleBoxFlat.new()
		x.bg_color = Color(.96, .93, .87, s[1])
		x.set_corner_radius_all(int(3 * k))
		bar.add_theme_stylebox_override(s[0], x)
	col.add_child(bar)
	go_b = _button("Go for a walk", 19)
	go_b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	go_b.visible = false
	go_b.pressed.connect(func() -> void: go.emit())
	col.add_child(go_b)

func ready_to_go() -> void:
	msg.text = "Ready when you are"
	bar.visible = false
	go_b.visible = true
	create_tween().tween_property(load_box.get_node("dark"), "color:a", 0.0, 1.6)

func begin() -> void:
	var t := create_tween()
	t.tween_property(load_box, "modulate:a", 0.0, .7)
	t.parallel().tween_property(hud, "modulate:a", 1.0, .7)
	t.tween_callback(load_box.queue_free)

func toast(t: String) -> void:
	toast_l.text = t
	toast_t = 2.6
	_pin(toast_l, Control.PRESET_CENTER_TOP, 90)

func ask(t: String) -> void:
	var a: Control = hud.get_node("ask")
	a.visible = t != ""
	if t != "" and ask_l.text != "[b]E[/b]   " + t:
		ask_l.text = "[b]E[/b]   " + t
		_pin(a, Control.PRESET_CENTER_BOTTOM, 70)

func treats(n: int, all: int) -> void:
	treats_l.text = "Treats %d / %d" % [n, all]

func quiet(on: bool) -> void:
	keys_box.visible = not on
	hint.visible = on

func _process(dt: float) -> void:
	toast_t -= dt
	toast_l.modulate.a = move_toward(toast_l.modulate.a, 1.0 if toast_t > 0 else 0.0, dt * 4)

func _full(l: Array) -> bool:
	return got.get(l[0], 0) >= l[2]

func _show() -> void:
	var done := LIST.filter(_full).size()
	var todo := LIST.filter(func(l: Array) -> bool: return not _full(l))
	day_l.text = "[b]L[/b]  To do %d / %d%s" % [done, LIST.size(), "    [color=#ffffffb0]" + todo[0][1] + "[/color]" if todo.size() else ""]
	var s := "[b]%d of %d done[/b]\n" % [done, LIST.size()]
	for l: Array in LIST:
		var n: int = got.get(l[0], 0)
		s += "\n" + ("[color=#ffffff80]✓  [s]%s[/s][/color]" % l[1] if _full(l) else "○  %s%s" % [l[1], " (%d of %d)" % [n, l[2]] if l[2] > 1 and n else ""])
	todo_l.text = s

func did(id: String) -> void:
	for l: Array in LIST:
		if l[0] != id or _full(l): continue
		got[id] = got.get(id, 0) + 1
		Save.write("day", got)
		_show()
		if _full(l):
			var t := "What a day. Best dog ever!" if LIST.all(_full) else "Done: " + str(l[1])
			get_tree().create_timer(.9).timeout.connect(toast.bind(t))

func reset_day() -> void:
	got = {}
	Save.write("day", got)
	_show()
	todo_box.visible = false

func set_photo(on: bool) -> void:
	photo = on
	hud.visible = not on
	photo_l.visible = on

func save_photo() -> void:
	if saving: return
	saving = true
	photo_l.visible = false
	flash.visible = false
	pace.photo(true)
	for i in 3: await get_tree().process_frame # the coat needs a moment to grow back to all its hairs
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	pace.photo(false)
	saving = false
	var t := Time.get_datetime_dict_from_system()
	var n := "Charlie %d-%02d-%02d %02d.%02d.%02d.%03d.png" % [t.year, t.month, t.day, t.hour, t.minute, t.second, Time.get_ticks_msec() % 1000]
	var err := img.save_png(photos.path_join(n))
	flash.visible = true
	flash.color.a = .8
	create_tween().tween_property(flash, "color:a", 0.0, .5)
	photo_l.visible = photo
	((photo_l as PanelContainer).get_child(0) as RichTextLabel).text = "Saved to your Pictures folder" if err == OK else "That photo could not be saved"
	await get_tree().create_timer(1.8).timeout
	((photo_l as PanelContainer).get_child(0) as RichTextLabel).text = "[b]Enter[/b]  save photo      [b]P[/b]  done"
