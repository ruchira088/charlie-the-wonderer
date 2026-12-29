#[compute]
#version 450
// Moves the guide hairs: they are pulled back to the groomed shape, carry on when he stops, hang down whichever way he
// holds his head, and slide over his body. One guide per invocation.
layout(local_size_x = 64) in;
#include "coat.glslinc"
layout(set = 0, binding = 4, std430) buffer Pos { vec4 pos[]; };
layout(set = 0, binding = 5, std430) buffer Old { vec4 old[]; };
layout(set = 0, binding = 6, std430) buffer Delta { vec4 delta[]; };  // w of the first point: length of the guide
void main() {
	uint g = gl_GlobalInvocationID.x;
	if (g >= n_guides) return;
	uint s = guide[g], o = g * NP;
	mat3x4 M = skin(s);
	vec3 T[NP], X[NP];
	float L = 0., seg[NP];
	for (uint i = 0u; i < NP; i++) {
		T[i] = vec4(rest(s, i).xyz, 1.) * M;
		seg[i] = i > 0u ? distance(T[i], T[i - 1u]) : 0.;
		L += seg[i];
	}
	float dt = down.w;
	if (reset > .5 || dt <= 0.) {
		for (uint i = 0u; i < NP; i++) {
			if (reset > .5) {
				pos[o + i] = old[o + i] = vec4(T[i], 1.);
				delta[o + i] = vec4(0., 0., 0., L);
			}
		}
		return;
	}
	// how the pull of gravity differs from the pull the groom was shaped with
	vec3 sag = down.xyz - vec4(0., -9.8, 0., 0.) * M;
	float soft = smoothstep(.012, .085, L);  // short fur is springy, long hair swings
	X[0] = T[0];
	float arc = 0.;
	for (uint i = 1u; i < NP; i++) {
		float t = float(i) / float(NP - 1);
		vec3 x = (carry * vec4(pos[o + i].xyz, 1.)).xyz, b = (carry * vec4(old[o + i].xyz, 1.)).xyz;
		vec3 v = (x - b) * box_lo.w * exp(-dt * mix(16., 6.5, soft));
		vec3 gust = wind.xyz * (.5 + .5 * sin(wind.w * 1.9 + T[i].x * 21. + T[i].z * 17.) +
		                        .35 * sin(wind.w * 4.3 + T[i].y * 40. + T[i].x * 33.));
		vec3 now = x;
		x += v + (sag * mix(.12, .62, soft) + gust * soft) * dt * dt * t;
		float hold = mix(mix(1500., 420., t), mix(520., 46., sqrt(t)), soft);
		x = mix(x, T[i], 1. - exp(-hold * dt * dt * 1.4));
		// never further from its groomed place than a third of its length
		vec3 off = x - T[i];
		float l = length(off), most = L * .42 * t + .0005;
		x = T[i] + off * (l > 1e-6 ? most * tanh(l / most) / l : 1.);
		// keep the length of every piece
		x = X[i - 1u] + normalize(x - X[i - 1u] + (T[i] - T[i - 1u]) * .15) * seg[i];
		// stay out of the body, but never further out than it was groomed to lie
		if (i > 2u)
			for (int c = 0; c < 24; c++) {
				if (cap_a[c].w <= 0.) break;
				vec3 n, m;
				float d = cone(c, x, n);
				if (d < .004) {
					float want = min(cone(c, T[i], m), .004);
					if (d < want) x += n * (want - d);
				}
			}
		x.y = max(x.y, floor_y + .0015);
		X[i] = x;
		old[o + i].xyz = now;
		pos[o + i].xyz = x;
	}
	pos[o].xyz = old[o].xyz = T[0];
	for (uint i = 0u; i < NP; i++) delta[o + i] = vec4(X[i] - T[i], L);
}
