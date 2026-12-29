shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, shadows_disabled, ambient_light_disabled;
// Window panes: almost invisible face on, mirrors at a glancing angle.
void fragment() {
	float f = pow(1. - abs(dot(normalize(NORMAL), VIEW)), 4.);
	ALBEDO = vec3(.02, .028, .026);
	ROUGHNESS = .03;
	SPECULAR = .5;
	ALPHA = mix(.055, .5, f);
}
