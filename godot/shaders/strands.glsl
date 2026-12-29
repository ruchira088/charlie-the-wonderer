#[compute]
#version 450
// Places every hair that will be drawn: bones first, then the swing of the three nearest guides.
layout(local_size_x = 64) in;
#include "coat.glslinc"
layout(set = 0, binding = 6, std430) readonly buffer Delta { vec4 delta[]; };
layout(set = 0, binding = 7, rgba32f) uniform restrict writeonly image2D points;
layout(set = 0, binding = 8, rgba16f) uniform restrict writeonly image2D roots;
vec3 swing(uint g, float arc) {
	if (g == 65535u) return vec3(0.);
	uint o = g * NP;
	float f = clamp(arc / max(delta[o].w, 1e-4), 0., 1.) * float(NP - 1);
	uint k = min(uint(f), uint(NP - 2));
	return mix(delta[o + k].xyz, delta[o + k + 1u].xyz, f - float(k));
}
void main() {
	uint s = gl_GlobalInvocationID.x + gl_GlobalInvocationID.y * 65536u;
	if (s >= max(n_draw, n_splat)) return;
	Strand S = strand[s];
	mat3x4 M = skin(s);
	vec3 n = normalize(vec4(unpackSnorm4x8(S.nrm).xyz, 0.) * M);
	float len = unpackHalf2x16(S.size).y, w0 = float((S.g2w >> 16) & 255u) / 255., w1 = float(S.g2w >> 24) / 255.,
	      w2 = max(0., 1. - w0 - w1), seed = fract(float(s) * .61803398875);
	float wide = clamp(unpackHalf2x16(S.size).x * .5, .01, .98);
	if (coat > .5) {  // clothes hide the hair underneath, and the locks of his neck tuck in at the collar
		vec3 q = rest(s, 0u).xyz;
		float flag = float(S.col >> 24) / 255., neck = (q.y - .2255) * .814 + (q.z - .1085) * .581;
		if (q.z > -.094 && neck < (flag < .1 ? -.008 : -.018) && q.y > (q.z > .03 ? .104 : .126)) wide = 0.;
	}
	ivec2 at = ivec2(int(s % 400u) * NP, int(s / 400u));
	for (uint i = 0u; i < NP; i++) {
		float t = float(i) / float(NP - 1);
		vec4 r = rest(s, i);
		vec3 p = vec4(r.xyz, 1.) * M;
		float arc = t * len;
		p += swing(S.g01 & 65535u, arc) * w0 + swing(S.g01 >> 16, arc) * w1 + swing(S.g2w & 65535u, arc) * w2;
		// sun.w carries wetness. Spread tips against the supporting surface.
		p.y -= .009 * sun.w * t * t;
		p.xz += normalize(n.xz + vec2(.00001))*.005*t*smoothstep(0.,.007,floor_y+.007-p.y);
		p.y = max(p.y, floor_y + .0012 + .004 * seed * t);
		imageStore(points, at + ivec2(int(i), 0), vec4(p, floor(r.w * 255.) + wide));  // shade from the groom and thickness share a number
	}
	imageStore(roots, ivec2(int(s % 4000u), int(s / 4000u)), vec4(n, len));
}
