#[compute]
#version 450
// From every cell, looks out in six directions and towards the sun and adds up the hair in the way.
// The answer is an optical depth: roughly how many hairs the light has to get past.
layout(local_size_x = 8, local_size_y = 8, local_size_z = 4) in;
#include "coat.glslinc"
layout(set = 0, binding = 11) uniform sampler3D density;
layout(set = 0, binding = 12, rgba16f) uniform restrict writeonly image3D vis_a;  // +x -x +y -y
layout(set = 0, binding = 13, rgba16f) uniform restrict writeonly image3D vis_b;  // +z -z sun, hair right here
const vec3 DIM = vec3(96., 128., 160.);
const float CS = .005;
float march(vec3 p, vec3 d, float grow, int steps) {
	float a = 0., h = 1.1, w = 1.;
	for (int i = 0; i < steps; i++) {
		vec3 q = p + d * h;
		if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, DIM))) break;
		a += textureLod(density, q / DIM, 0.).x * w;
		w = grow;
		h += w;
		grow *= 1.12;
		if (a > 24.) break;
	}
	return a;
}
void main() {
	// every other slice each frame: the cells travel with him, so what they hold hardly changes in one frame
	ivec3 c = ivec3(gl_GlobalInvocationID);
	if (turn >= 0.) c.z = c.z * 2 + int(turn);
	vec3 p = vec3(c) + .5;
	float here = textureLod(density, p / DIM, 0.).x;
	mat3 W = mat3(axis[0].xyz, axis[1].xyz, axis[2].xyz);
	float o[6];
	for (int k = 0; k < 6; k++) {
		int a = k >> 1;
		vec3 d = W[a] * ((k & 1) == 0 ? 1. : -1.), u = W[(a + 1) % 3], v = W[(a + 2) % 3];
		// three rays spread over the cone this direction stands for, averaged as light, not as depth
		float t = exp(-.35 * march(p, normalize(d + u * .45), 1.1, 10)) +
		          exp(-.35 * march(p, normalize(d - u * .25 + v * .4), 1.1, 10)) +
		          exp(-.35 * march(p, normalize(d - u * .25 - v * .4), 1.1, 10));
		o[k] = -log(max(t / 3., 1e-4)) / .35;
	}
	float s = march(p, sun.xyz, 1., 14);
	imageStore(vis_a, c, vec4(o[0], o[1], o[2], o[3]));
	imageStore(vis_b, c, vec4(o[4], o[5], s, here));
}
