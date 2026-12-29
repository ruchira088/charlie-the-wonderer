#[compute]
#version 450
// Turns the counts into a picture the other passes can read smoothly, clears them for the next frame, and marks the
// body itself as solid.
layout(local_size_x = 8, local_size_y = 8, local_size_z = 4) in;
#include "coat.glslinc"
layout(set = 0, binding = 9, std430) buffer Count { uint count[]; };
layout(set = 0, binding = 10, r16f) uniform restrict writeonly image3D density;
const ivec3 DIM = ivec3(96, 128, 160);
const float CS = .005;
const vec3 LO = vec3(-.24, -.02, -.44);
void main() {
	ivec3 c = ivec3(gl_GlobalInvocationID);
	if (any(greaterThanEqual(c, DIM))) return;
	uint k = uint(c.x + DIM.x * (c.y + DIM.y * c.z));
	float d = float(count[k]) / 65536.;
	count[k] = 0u;
	vec3 p = LO + (vec3(c) + .5) * CS, n;
	for (int i = 0; i < 24; i++) {
		if (cap_a[i].w <= 0.) break;
		d += 2.5 * (1. - smoothstep(-.005, .001, cone(i, p, n)));
	}
	imageStore(density, c, vec4(d));
}
