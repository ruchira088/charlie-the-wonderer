shader_type spatial;
// A sparse, thick copy of the coat that only casts a shadow.
render_mode cull_disabled, unshaded, skip_vertex_transform;
uniform sampler2D points : filter_nearest, repeat_disable;
uniform float half_width = .0006;
void vertex() {
	int s = INSTANCE_ID * 64 + int(VERTEX.z + .5), i = int(VERTEX.y + .5);
	ivec2 at = ivec2((s % 400) * 10, s / 400);
	vec4 p = texelFetch(points, at + ivec2(i, 0), 0);
	vec3 a = texelFetch(points, at + ivec2(max(i - 1, 0), 0), 0).xyz, b = texelFetch(points, at + ivec2(min(i + 1, 9), 0), 0).xyz;
	vec4 mv = VIEW_MATRIX * MODEL_MATRIX * vec4(p.xyz, 1.);
	vec3 tv = normalize(mat3(VIEW_MATRIX) * mat3(MODEL_MATRIX) * (b - a) + 1e-7);
	mv.xyz += normalize(cross(tv, vec3(0., 0., 1.)) + 1e-7) * VERTEX.x * fract(p.w) * 2. * half_width * (1. - .8 * float(i) / 9.);
	VERTEX = mv.xyz;
	NORMAL = vec3(0., 0., 1.);
}
void fragment() {
	ALBEDO = vec3(1.);
}
