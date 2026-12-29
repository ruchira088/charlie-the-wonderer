shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, shadows_disabled, ambient_light_disabled;
// Window panes: almost invisible face on, mirrors at a glancing angle.
global uniform vec4 daylight;
global uniform float clock;
varying vec3 pane;
void vertex() { pane = (MODEL_MATRIX * vec4(VERTEX,1.)).xyz; }
void fragment() {
	float f = pow(1. - abs(dot(normalize(NORMAL), VIEW)), 4.);
	ALBEDO = vec3(.02, .028, .026);
	ROUGHNESS = .03;
	SPECULAR = .5;
	ALPHA = mix(.055, .5, f);
	if (daylight.z>.01 && (abs(pane.x)>4.3 || pane.z>6.3 || pane.z< -9.)) {
		vec2 cell = vec2((pane.x+pane.z)*26.,pane.y*15.);
		float a = fract(sin(floor(cell.x)*91.3)*4392.);
		cell.y += clock*(.5+a)+a*32.;
		float bead = 1.-smoothstep(.045,.13,length(fract(cell)-vec2(.24+.53*a,.5)));
		ALPHA += bead*.24;
		EMISSION = vec3(.22,.29,.35)*bead;
	}
}
