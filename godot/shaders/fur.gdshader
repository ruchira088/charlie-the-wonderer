shader_type spatial;
// Draws the hairs as ribbons that face the camera. Their place and their light were worked out by the compute passes.
render_mode cull_disabled, ambient_light_disabled, skip_vertex_transform, fog_disabled;
uniform sampler2D points : filter_nearest, repeat_disable;
uniform sampler2D roots : filter_nearest, repeat_disable;
uniform sampler2D lit_room : filter_nearest, repeat_disable;
uniform sampler2D lit_sun : filter_nearest, repeat_disable;
uniform float half_width = .000085;
varying vec3 v_room;
varying vec3 v_sun;

global uniform vec4 coat_state;
void vertex() {
	int s = INSTANCE_ID * 64 + int(VERTEX.z + .5), i = int(VERTEX.y + .5);
	float side = VERTEX.x, t = float(i) / 9.;
	ivec2 at = ivec2((s % 400) * 10, s / 400);
	vec4 room = texelFetch(lit_room, at + ivec2(i, 0), 0);
	if (room.a < 0.) {
		VERTEX = vec3(0., 0., 1.);  // nobody can see this one, so it shrinks to nothing behind the camera
	} else {
		vec4 p = texelFetch(points, at + ivec2(i, 0), 0);
		vec3 a = texelFetch(points, at + ivec2(max(i - 1, 0), 0), 0).xyz;
		vec3 b = texelFetch(points, at + ivec2(min(i + 1, 9), 0), 0).xyz;
		float wide = fract(p.w) * 2. * half_width * smoothstep(-.03, .08, t + .02), thin = smoothstep(.35, 1., t);
		mat3 M = mat3(VIEW_MATRIX) * mat3(MODEL_MATRIX);
		vec4 mv = VIEW_MATRIX * MODEL_MATRIX * vec4(p.xyz, 1.);
		vec3 across = normalize(cross(M * (b - a), -normalize(mv.xyz)) + 1e-9);
		// never thinner than half a pixel, or it breaks up into dots; only the very tip may fade away
		float px = 2. * -mv.z / (PROJECTION_MATRIX[1][1] * VIEWPORT_SIZE.y);
		if (wide > 0.) wide = max(wide * mix(1.12, .10, thin), abs(px) * .25 * mix(1., .3, smoothstep(.7, 1., t)));
		VERTEX = mv.xyz + across * side * wide;
		NORMAL = normalize(M * texelFetch(roots, ivec2(s % 4000, s / 4000), 0).xyz);
		v_room = room.rgb*(1.-.25*coat_state.x);
		v_sun = (1.-.25*coat_state.x)*texelFetch(lit_sun, at + ivec2(i, 0), 0).rgb;
	}
}
void fragment() {
	ALBEDO = vec3(1.);
	EMISSION = v_room;
	ROUGHNESS = 1.;
	SPECULAR = 0.;
	METALLIC = 0.;
}
void light() {
	SPECULAR_LIGHT += LIGHT_COLOR * ATTENUATION * v_sun;
}
