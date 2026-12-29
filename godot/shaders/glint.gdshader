shader_type spatial;
// A small soft star that always faces the camera.
render_mode blend_add, unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
instance uniform vec4 light = vec4(1.);
void vertex() {
	float s = length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2] * s, MODEL_MATRIX[3]);
}
float dotty(vec2 p, float r, float a) {
	float d = length(p) / r;
	return d < .35 ? mix(a, a * .3, d / .35) : a * .3 * clamp(1. - (d - .35) / .65, 0., 1.);
}
void fragment() {
	vec2 p = UV * 2. - 1.;
	float k = dotty(p, .4, 1.) + dotty(p * vec2(1., 14.), .98, .9) + dotty(p * vec2(14., 1.), .98, .9);
	ALBEDO = light.rgb;
	ALPHA = clamp(k, 0., 1.) * light.a;
}
