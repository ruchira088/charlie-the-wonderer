class_name Pace
extends Node
## Keeps the game smooth: draws the picture at less than full size (the Mac sharpens it back up) and thins his coat out,
## one step further each time frames run long, and back again when there is time to spare. Photos are always taken at
## full quality.

const STEPS := [[2.6e6, .6], [2.4e6, .55], [1.9e6, .48], [1.4e6, .4], [1.0e6, .32]] ## pixels to draw, share of the hair

var coat: Coat
var step := 0
var warm := 0
var sum := 0.0
var n := 0
var easy := 0
var top := 0
var rose := false
var best := false ## full quality for a photo

func _ready() -> void:
	get_viewport().scaling_3d_mode = Viewport.SCALING_3D_MODE_METALFX_SPATIAL
	get_viewport().size_changed.connect(apply)
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	apply()

func apply() -> void:
	var s := get_viewport().get_visible_rect().size
	get_viewport().scaling_3d_scale = 1.0 if best else clampf(sqrt(STEPS[step][0] / maxf(s.x * s.y, 1)), .34, 1)
	coat.share = 1.0 if best else STEPS[step][1]
	warm = 0
	sum = 0
	n = 0

func frame(dt: float) -> void:
	warm += 1
	if warm < 90 or best or dt > .2: return
	sum += dt
	n += 1
	if n < 90: return
	# right up at his face every hair counts more than speed
	var late := sum / n > (.036 if coat.close else .0178)
	sum = 0
	n = 0
	# what the picture costs, and about 5 ms for the coat's own sums
	var cost := RenderingServer.viewport_get_measured_render_time_gpu(get_viewport().get_viewport_rid()) + 5
	easy = easy + 1 if cost < 12 else 0
	if late and step < STEPS.size() - 1:
		if rose: top = step + 1 # going back up was a mistake, so don't try that again
		step += 1
		rose = false
		apply()
	elif easy >= 6 and step > top: # nine easy seconds: give some quality back
		step -= 1
		easy = 0
		rose = true
		apply()

func photo(on: bool) -> void:
	best = on
	coat.want_all = on
	coat.fresh = 5
	apply()
