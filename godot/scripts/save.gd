class_name Save
extends RefCounted
## Remembers his day between visits, in one small file on this computer.
const FILE := "user://charlie.json"
static var off := false ## scripted runs leave no trace

static func _all() -> Dictionary:
	if off or not FileAccess.file_exists(FILE): return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(FILE))
	return d if d is Dictionary else {}

static func read(key: String, other: Variant) -> Variant:
	return _all().get(key, other)

static func write(key: String, v: Variant) -> void:
	if off: return
	var d := _all()
	d[key] = v
	# write beside it first, so that a crash halfway can't lose his day
	var f := FileAccess.open(FILE + ".new", FileAccess.WRITE)
	if f == null: return
	var ok := f.store_string(JSON.stringify(d))
	f.close()
	if ok: DirAccess.rename_absolute(FILE + ".new", FILE)
