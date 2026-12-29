#[compute]
#version 450
// Counts how much hair there is in every small cell around him. A share of the coat stands in for all of it, and that
// share never changes, so the light doesn't flicker when hairs are thinned out with distance.
layout(local_size_x = 64) in;
#include "coat.glslinc"
layout(set = 0, binding = 7, rgba32f) uniform restrict readonly image2D points;
layout(set = 0, binding = 9, std430) buffer Count { uint count[]; };
const ivec3 DIM = ivec3(96, 128, 160);
const float CS = .005, HAIR = .0000850;
const vec3 LO = vec3(-.24, -.02, -.44);
void main() {
	uint s = gl_GlobalInvocationID.x + gl_GlobalInvocationID.y * 65536u;
	if (s >= n_splat) return;
	ivec2 at = ivec2(int(s % 400u) * NP, int(s / 400u));
	vec4 first = imageLoad(points, at);
	if (fract(first.w) <= 0.) return;  // hidden under his clothes, so it shades nothing
	float wide = fract(first.w) * 4. * HAIR * float(n_all) / float(n_splat);
	vec3 a = first.xyz;
	for (int i = 1; i < NP; i++) {
		vec3 b = imageLoad(points, at + ivec2(i, 0)).xyz;
		float l = distance(a, b);
		int n = clamp(int(ceil(l / CS)), 1, 5);
		// thinner towards the tip, like the hairs that are drawn; .79 keeps the total the same
		float taper = mix(1.12, .10, smoothstep(.35, 1., (float(i) - .5) / float(NP - 1))) / .79;
		uint q = uint(l * wide * taper / float(n) / (CS * CS) * 65536. + .5);
		for (int k = 0; k < n; k++) {
			ivec3 c = ivec3(floor((mix(a, b, (float(k) + .5) / float(n)) - LO) / CS));
			if (all(greaterThanEqual(c, ivec3(0))) && all(lessThan(c, DIM)))
				atomicAdd(count[c.x + DIM.x * (c.y + DIM.y * c.z)], q);
		}
		a = b;
	}
}
