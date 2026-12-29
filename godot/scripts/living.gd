extends Node3D
## Moving objects and the house controls. Meshes and material responses come from the browser game.
const DOOR := Vector3(.65,1.15,6.85)
var autonomous := false
var cupboard_open := false
var rest := 0.0
var dash := 0.0
var goal: Variant
var timeout := 0.0
var loose := []
var hour := 12.0
var phase := 0
var rain := false
var lamps := false
var tv := false
var blinds := false
var running := false
var wet := 0.0
var alert := 0.0
var flight := 0.0
var dinner := 1.0
var meal := ""
var sound_time := 0.0
var weight := 0.0
var raised := 0.0
var exposure := 1.0
var focus: Variant
var actors := {}
var energy := 1.0
var noon := Vector3.ZERO
var sky_energy := 1.0

func setup(world: World) -> void:
	noon = world.sun_dir
	energy = world.sun.light_energy
	sky_energy = world.env.background_energy_multiplier
	for key: String in world.data.visitors:
		var mesh := MeshInstance3D.new()
		mesh.mesh = world.pack.mesh(world.data.visitors[key])
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.roughness = .48
		m.emission_enabled = true
		m.emission = Color(.025,.025,.025)
		if key in ["front","back"]:
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.albedo_color.a = .43
			mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mesh.material_override = m
		else:
			var lit := world._thing([],false)
			lit.set_shader_parameter("rough",.48)
			if key in ["bird","wing","car"]:
				world._lit(lit,[3.,3.,3.,1.,1.,1.,2.,2.,2.])
			else:
				world._lit(lit,[1.7,1.6,1.5,.6,.55,.5,1.2,1.1,1.])
			mesh.material_override = lit
		add_child(mesh)
		actors[key] = mesh
	actors.other = actors.wing.duplicate()
	actors.other.scale.x = -1
	actors.wing.reparent(actors.bird)
	actors.bird.add_child(actors.other)
	actors.shelf.position = Vector3(-1.754,.48,-4.688)
	actors.cupboard.position = Vector3(-1.754,.48,-4.607)
	actors.stool.position = Vector3(2.37,0,-3.45)
	actors.pillow.position = Vector3(1.38,.005,-7.41)
	loose = [[actors.stool,.21,.26,Vector3.ZERO],[actors.pillow,.18,.13,Vector3.ZERO],[actors.vacuum,.165,.105,Vector3.ZERO]]
	actors.vacuum.position = Vector3(.82,.002,-5.2)
	actors.bird.position = Vector3(-1,-.12,-14.7)

func command(k: String, g: Game) -> void:
	if k=="goroam":
		autonomous = not autonomous
		rest = 0
		g.ui.toast("Charlie is exploring" if autonomous else "You lead the way")
	if k=="cup":
		cupboard_open = not cupboard_open
		g.ui.toast("Kitchen cupboard open" if cupboard_open else "Kitchen cupboard closed")
	var options := {"r":["rain","Rain"],"i":["lamps","Lights"],"j":["tv","TV"],"u":["blinds","Blinds"],"m":["running","Robot vacuum"]}
	if options.has(k):
		var field: String = options[k][0]
		set(field,not get(field))
		var state := "on" if get(field) else "off"
		if k == "u": state = "raised" if blinds else "lowered"
		g.ui.toast(options[k][1]+" · "+state)
	if k == "n":
		phase = (phase+1)%5
		hour = [12.0,17.5,0.0,6.5,12.0][phase]
		g.ui.toast(["Day cycle","Golden hour","Midnight","Sunrise","Noon"][phase])
	if k == "y":
		rest = 0
		alert = 2.5
		timeout = 3
		g.snd.at("bell",DOOR)
		g.ui.toast("Someone at the front door!")

func update(dt: float, g: Game) -> void:
	var p := g.p
	actors.cupboard.rotation.y = Game.damp(actors.cupboard.rotation.y,-1.45 if cupboard_open else 0.,5,dt)
	var inside := g.space.inside(p)
	var t := g.clock
	if g.started and phase == 0: hour = fmod(hour+dt/60,24)
	var altitude := cos((hour-12)*PI/12)
	var bright := smoothstep(-.25,.55,altitude)
	var gold := 1.-smoothstep(0,.49,absf(altitude-.09))
	exposure = (.17+.83*bright)*(.72 if rain else 1.)
	g.world.env.background_energy_multiplier = sky_energy*(.12+.88*bright)*(.52 if rain else 1.)
	g.world.sun_dir = Vector3(noon.x,noon.y*(.32+.68*smoothstep(0,.92,altitude)),noon.z).normalized()
	for sun: DirectionalLight3D in [g.world.sun,g.world.own_sun]:
		sun.look_at_from_position(g.world.sun_dir,Vector3.ZERO)
	g.world.sun.light_energy = energy*(.18+.82*bright)*(.48 if rain else 1.)
	g.world.own_sun.light_energy = g.world.sun.light_energy
	if g.anim.action == "shake": wet *= exp(-dt*4)
	else: wet = Game.damp(wet,1. if rain and not inside else 0.,.35 if rain and not inside else .045,dt)
	g.charlie.coat.wet = wet
	RenderingServer.global_shader_parameter_set("coat_state",Vector4(wet,0,0,0))
	weight = Game.damp(weight,0. if g.air else .55+.4*g.anim.pose.lie,12,dt)
	if meal == "eat": dinner = clampf(g.eating/3.,0.,1.)
	raised = Game.damp(raised,float(blinds),4,dt)
	RenderingServer.global_shader_parameter_set("contact",Vector4(p.x,p.y,p.z,weight))
	RenderingServer.global_shader_parameter_set("daylight",Vector4(bright,gold,float(rain),float(lamps)))
	RenderingServer.global_shader_parameter_set("household",Vector4(dinner,float(meal=="drink" and g.eating>0),float(tv),raised))
	actors.splash.visible = meal=="drink" and g.eating>0
	actors.splash.position = Vector3(-3.5315,.043+.024*absf(sin(t*11)),-3.8164)
	actors.splash.rotation.y = t*3
	for sheet: MeshInstance3D in [actors.front,actors.back]:
		sheet.visible = rain
		sheet.position.y = -fmod(t*6,4)
	actors.car.position = Vector3(fmod(t*8+45,240)-120,-.235,18.2)
	actors.car.visible = absf(actors.car.position.x)<65
	var robot: MeshInstance3D = actors.vacuum
	if running and g.started:
		var trial := robot.position + robot.basis.z*.27*dt
		if not g.space.collide(trial,.001,.17,.11,.015).is_equal_approx(trial) or trial.distance_to(p)<.37 or absf(g.space.ground(trial.x,trial.z,0,0,.03))>.025:
			robot.rotation.y += 2.4*dt
		else: robot.position = trial
	var stool: Vector3 = actors.stool.position
	var pillow: Vector3 = actors.pillow.position
	RenderingServer.global_shader_parameter_set("looseA",Vector4(robot.position.x,robot.position.z,stool.x,stool.z))
	RenderingServer.global_shader_parameter_set("looseB",Vector4(pillow.x,pillow.z,g.ball.position.x if g.ball.position.y<.075 else 99.,g.ball.position.z))
	var bird: MeshInstance3D = actors.bird
	var dist := p.distance_to(bird.position)
	if flight == 0 and g.started and (dist<1.65 or (g.anim.action=="bark" and dist<6)):
		flight = .001
		g.snd.at("chirp",bird.position)
	if flight>0: flight += dt
	if flight>=16: flight = 0
	var lift := minf(1,minf(flight/2,(16-flight)/2))
	bird.position = Vector3(-1-4*lift,-.12+4.6*lift+.018*maxf(0,sin(t*4)),-14.7-5*lift)
	bird.visible = lift<1
	bird.rotation.y = 3.8 if flight>0 and flight<8 else .66+.18*sin(t*2)
	for wing: MeshInstance3D in [actors.wing,actors.other]:
		wing.visible = flight>0
		wing.position.y = .095
		wing.rotation.z = sin(t*36)*.87*(1 if wing==actors.wing else -1)
	alert = maxf(0,alert-dt)
	var source: Variant = null
	if alert>0: source = DOOR
	elif not g.held and p.distance_to(g.ball.position)<2.2: source = g.ball.position
	elif bird.visible and dist<4: source = bird.position
	elif running and p.distance_to(robot.position)<2: source = robot.position
	focus = null
	if source != null:
		var d: Vector3 = source-p
		var yaw := angle_difference(g.yaw,atan2(d.x,d.z))
		if cos(yaw)>-.12 or alert>0: focus = Vector2(clampf(yaw,-1,1),clampf(atan2(.27-d.y,Vector2(d.x,d.z).length()),-.5,.48))
	g.snd.indoors = inside
	sound_time -= dt
	if g.started and sound_time<0:
		sound_time = .31
		if rain:
			var muffled := inside
			for d in g.world.doors.list:
				if d.d.get("ext",false) and d.k>.3 and d.mid.distance_to(p)<4: muffled = false
			g.snd.at("muffled" if muffled else "rain",p)
		if running and p.distance_to(robot.position)<6: g.snd.at("motor",robot.position)
		if absf(actors.car.position.x)<12 and p.z>5: g.snd.at("car",actors.car.position)

func follow(g: Game, dt: float) -> Vector3:
	rest -= dt
	if rest>0: return Vector3.ZERO
	dash = maxf(0,dash-dt)
	var p := g.p
	if alert: goal = DOOR
	elif goal == DOOR: goal = null
	if goal == null:
		var sunny := Vector3(1.45,0,-8.5)
		if g.held: goal = Vector3(.82,.09,-7.81)
		elif g.ball.position.distance_to(p)<3: goal = g.ball.position
		elif actors.bird.position.distance_to(p)<5: goal = actors.bird.position
		elif running and p.distance_to(actors.vacuum.position)<3: goal = actors.vacuum.position
		elif p.distance_to(sunny)<3 and hour>8 and hour<17: goal = sunny
		else:
			goal = p+Vector3.FORWARD.rotated(Vector3.UP,randf()*TAU)*2
			if randf()<.28: dash = 1
		timeout = 4
	var delta: Vector3 = goal-p
	delta.y = 0
	var dir := delta.normalized()
	var ahead := p+dir*.43
	timeout -= dt
	if delta.length()<(.19 if goal==g.ball.position else .34) or timeout<0 or ahead.z>12.5 or absf(g.space.ground(ahead.x,ahead.z,p.y)-p.y)>.16 or g.space.cast(p+Vector3.UP*.16,dir,.48,.085)<.42:
		if delta.length()<.34 and not g.held and goal==Vector3(1.45,0,-8.5):
			g.idling = true
			g.pose("sleep")
		goal = null
		rest = 3+randf()*6
		return Vector3.ZERO
	return dir

func bump(g: Game, dt: float) -> void:
	var nose := g.p+Vector3(sin(g.yaw)*.15,0,cos(g.yaw)*.15)
	for item: Array in loose:
		var mesh: MeshInstance3D = item[0]
		var d := mesh.position-nose
		d.y = 0
		var gap: float = item[1]+.115-d.length()
		var v: Vector3 = item[3]
		if gap>0 and g.p.y<item[2] and g.p.y>-.1:
			v += d.normalized()*gap*90*dt
			if mesh==actors.vacuum and running: mesh.rotation.y = atan2(d.x,d.z)
		if v.length_squared()<1e-6: continue
		v = v.limit_length(1.6)*exp(-dt*(7 if item[2]>.2 else 5))
		var trial := g.space.collide(mesh.position+v*dt,0,item[1],item[2],.02)
		if absf(g.space.ground(trial.x,trial.z,.01,0,.025))<.03: mesh.position = trial
		else: v = Vector3.ZERO
		item[3] = v

func rebound(g: Game) -> void:
	for item: Array in loose:
		if g.ball.position.y>item[2]+.03 or g.ball.position.y<-.025: continue
		var n: Vector3 = g.ball.position-item[0].position
		n.y = 0
		var d := n.length()
		if d>=item[1]+.03 or d==0: continue
		n /= d
		g.ball.position += n*(item[1]+.03-d)
		var speed := g.bv.dot(n)
		if speed<0:
			g.bv -= n*1.52*speed
			item[3] += n*.13*speed
