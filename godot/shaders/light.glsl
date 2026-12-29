#[compute]
#version 450
// Lights every hair that will be drawn, once at each of its points instead of at every pixel: light hardly changes across
// a hair and only slowly along it. Also finds the hairs nobody can see, on his far side or deep in the coat.
layout(local_size_x = 64) in;
#include "coat.glslinc"
layout(set = 0, binding = 7, rgba32f) uniform restrict readonly image2D points;
layout(set = 0, binding = 8, rgba16f) uniform restrict readonly image2D roots;
layout(set = 0, binding = 14) uniform sampler3D vis_a;
layout(set = 0, binding = 15) uniform sampler3D vis_b;
layout(set = 0, binding = 16, std430) readonly buffer Look { uint look[]; };
layout(set = 0, binding = 17, rgba16f) uniform restrict writeonly image2D lit_room;  // a < 0: skip this hair
layout(set = 0, binding = 18, rgba16f) uniform restrict writeonly image2D lit_sun;   // times the sunlight that gets here
const vec3 LO = vec3(-.24, -.02, -.44), SIZE = vec3(.48, .64, .80);
// how the coat looks; tuned against the photos
const float GLOSS = 1., GLOW = 1.;
const float DEPTH_ROOM = .15;  // how fast room light fades between the hairs
const float DEPTH_SUN = .12;   // the same for scattered sunlight
const float HIDDEN = 9.;       // this much hair in front of all of it and a hair can't be seen

float gauss(float x, float b) {
	return exp(-.5 * x * x / (b * b)) / (2.5066 * b);
}
/** one strand lit from l: glint off the surface, light straight through, light bounced inside. All unit vectors. */
vec3 fibre(vec3 T, vec3 V, vec3 L, vec3 base, float tilt, float rough, float through) {
	float sl = dot(T, L), sv = dot(T, V), vl = dot(V, L);
	float cd = cos(.5 * abs(asin(clamp(sv, -1., 1.)) - asin(clamp(sl, -1., 1.))));
	vec3 lp = L - sl * T, vp = V - sv * T;
	float cp = dot(lp, vp) / sqrt(dot(lp, lp) * dot(vp, vp) + 1e-4), chp = sqrt(clamp(.5 + .5 * cp, 0., 1.));
	float h = sl + sv;
	// off the surface: white, narrow, shifted towards the root by the scales of the hair
	float F = .046 + .954 * pow(1. - sqrt(clamp(.5 + .5 * vl, 0., 1.)), 5.);
	vec3 c = vec3(gauss(h + 2. * tilt * chp, rough * 1.41 * chp + .03) * .25 * chp * F);
	// straight through: brightest when the light is behind him
	float ft = .046 + .954 * pow(1. - .5 * cd, 5.);
	c += through * gauss(h - tilt, rough * .6) * exp(-3.65 * cp - 3.98) * (1. - ft) * (1. - ft) * pow(base, vec3(.6 / cd));
	// in, off the far side and out again: takes the colour of the hair, broad
	c += gauss(h - 4. * tilt, rough * 2.) * exp(17. * cp - 16.78) * .9 * pow(base, vec3(.9 / cd));
	return c;
}
void main() {
	uint s = gl_GlobalInvocationID.x + gl_GlobalInvocationID.y * 65536u;
	if (s >= n_draw) return;
	ivec2 at = ivec2(int(s % 400u) * NP, int(s / 400u));
	vec4 p[NP];
	for (int i = 0; i < NP; i++) p[i] = imageLoad(points, at + ivec2(i, 0));
	vec3 Nb = normalize(imageLoad(roots, ivec2(int(s % 4000u), int(s / 4000u))).xyz);
	vec4 lk = unpackUnorm4x8(look[s]);
	float jit = fract(float(s) * .61803398875) - .5;
	bool seen = s < 60032u;  // the first ones are also in the floor mirror, which sees him from below
	for (int i = 0; i < NP && !seen; i += 3) {
		vec3 uvw = (p[i].xyz - LO) / SIZE, V = normalize(eye.xyz - p[i].xyz);
		vec4 A = textureLod(vis_a, uvw, 0.), B = textureLod(vis_b, uvw, 0.);
		vec3 q = V * mat3(axis[0].xyz, axis[1].xyz, axis[2].xyz);
		float front = dot(q * q, mix(vec3(A.y, A.w, B.y), vec3(A.x, A.z, B.x), step(0., q)));
		seen = front < HIDDEN;
	}
	if (!seen) {
		for (int i = 0; i < NP; i++) imageStore(lit_room, at + ivec2(i, 0), vec4(-1.));
		return;
	}
	for (int i = 0; i < NP; i++) {
		// from further away only every other point is drawn
		if (eye.w < .5 && (i & 1) == 1 && i < NP - 1) continue;
		float t = float(i) / float(NP - 1);
		vec3 uvw = (p[i].xyz - LO) / SIZE;
		vec4 A = textureLod(vis_a, uvw, 0.), B = textureLod(vis_b, uvw, 0.);
		float tau[6] = float[](A.x, A.y, A.z, A.w, B.x, B.y);
		vec3 V = normalize(eye.xyz - p[i].xyz), T = normalize(p[min(i + 1, NP - 1)].xyz - p[max(i - 1, 0)].xyz + 1e-7);
		// tips of the moustache are stained by food and tears
		vec3 base = lk.a > .55 ? mix(lk.rgb, vec3(.47, .345, .255), (1. - lk.a) * 1.75 * smoothstep(.3, 1., t)) : lk.rgb;
		base = pow(base, vec3(2.2));
		base = mix(base, vec3(dot(base, vec3(.35, .5, .15))), .25) * (1.04 + jit * .10);
		// a strand is round: lean its normal towards the viewer, but mostly follow the coat
		vec3 N = normalize(mix(Nb, normalize(V - T * dot(V, T)), .35));
		vec3 absorb = vec3(.95, 1., 1.09) + (1. - base) * .6;  // blue goes first, so the depths are warmer
		float fine_shade = mix(.80, 1., sqrt(clamp(floor(p[i].w) / 255. * 1.6, 0., 1.)));
		vec3 c = vec3(0.);
		for (int k = 0; k < 6; k++) {
			vec3 d = axis[k >> 1].xyz * ((k & 1) == 0 ? 1. : -1.);
			// scattered light: arrives softened by every hair it passed
			float w = sqrt(max(1. - dot(T, d) * dot(T, d), 0.)) * (.5 + .5 * dot(N, d)) * .47;
			c += base * amb[k].rgb * w * exp(-tau[k] * DEPTH_ROOM * absorb) * .3183 * 1.24;
			// silky sheen from the brighter sides of the room
			vec3 l = normalize(d + N * .35);
			c += amb[k].rgb * GLOSS * exp(-tau[k] * .55) * fibre(T, V, l, base, .05 + jit * .05, .28, .5) *
			     sqrt(max(1. - dot(T, l) * dot(T, l), 0.)) * .20;
		}
		vec3 room = c * fine_shade;
		// what still gets here untouched makes glints; what was scattered on the way makes the soft glow of a white coat
		vec3 L = sun.xyz;
		float sn = sqrt(max(1. - dot(T, L) * dot(T, L), 0.)), wrap = mix(sn, clamp((dot(Nb, L) + .45) / 1.45, 0., 1.), .6);
		float ahead = pow(max(dot(-V, L), 0.), 4.) * .55 * GLOW;
		vec3 sunny = fine_shade * (fibre(T, V, L, base, .05 + jit * .05, .16, 1.) * sn * exp(-B.z * .75) * GLOSS * .55 +
		                         base * exp(-B.z * DEPTH_SUN * absorb) * (wrap * .80 + ahead) * .3183);
		imageStore(lit_room, at + ivec2(i, 0), vec4(room, 1.));
		imageStore(lit_sun, at + ivec2(i, 0), vec4(sunny, 1.));
	}
}
