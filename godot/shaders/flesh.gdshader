shader_type spatial;
// Skin, eyes, nose, tongue, collar and clothes. `part` picks the look; skinned pieces carry bones in CUSTOM0/1.
render_mode cull_disabled, skip_vertex_transform, fog_disabled;
#include "charlie.gdshaderinc"
uniform int part = 0;  // 0 skin 1 eye 2 nose 3 knit 4 plaid 5 plain 6 ball
uniform bool skinned = false;
uniform vec4 bones[90];
uniform vec3 tint : source_color = vec3(1.);
uniform float rough = .6;
uniform float metal = 0.;
uniform float shine = 0.;      // clear wet or lacquered layer
uniform float deep = .30;      // how strongly surrounding hair shades it
uniform mat4 to_charlie;       // world to his space
varying vec3 v_obj;
varying vec3 v_world;
varying vec3 v_tint;
varying float v_tau;
varying float v_dull;
varying flat mat3 v_view;

float cable(vec3 p, out float fine) {
	float a = atan(p.x, p.y - .185) * .062;
	fine = abs(sin(a * 900. + sin(p.z * 520.) * .9)) * .55 + .45 * abs(sin(p.z * 640.));
	float c = mod(a + .016, .032) - .016, tw = sin(p.z * 170.);
	return 1. - smoothstep(.0008, .0052, min(abs(c - .0042 * tw), abs(c + .0042 * tw)));
}
void vertex() {
	v_obj = VERTEX;
	v_tint = COLOR.rgb;
	vec3 p = VERTEX, n = NORMAL;
	if (part == 3) {
		float f;
		p += n * (cable(p, f) * .0026 + .0006);
	}
	if (skinned) {
		ivec4 b = ivec4(CUSTOM0 * 255. + .5) * 3;
		vec4 w = CUSTOM1;
		vec4 r0 = bones[b.x] * w.x + bones[b.y] * w.y + bones[b.z] * w.z + bones[b.w] * w.w;
		vec4 r1 = bones[b.x + 1] * w.x + bones[b.y + 1] * w.y + bones[b.z + 1] * w.z + bones[b.w + 1] * w.w;
		vec4 r2 = bones[b.x + 2] * w.x + bones[b.y + 2] * w.y + bones[b.z + 2] * w.z + bones[b.w + 2] * w.w;
		p = vec3(dot(r0, vec4(p, 1.)), dot(r1, vec4(p, 1.)), dot(r2, vec4(p, 1.)));
		n = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
	}
	v_world = (MODEL_MATRIX * vec4(p, 1.)).xyz;
	VERTEX = (VIEW_MATRIX * vec4(v_world, 1.)).xyz;
	NORMAL = normalize(mat3(VIEW_MATRIX) * MODEL_NORMAL_MATRIX * n);
	v_view = mat3(VIEW_MATRIX);
}
float cell(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	float d = 9.;
	for (int x = -1; x < 2; x++)
		for (int y = -1; y < 2; y++)
			for (int z = -1; z < 2; z++) {
				vec3 g = vec3(float(x), float(y), float(z)), q = i + g;
				vec3 h = fract(sin(vec3(dot(q, vec3(127.1, 311.7, 74.7)), dot(q, vec3(269.5, 183.3, 246.1)),
				                        dot(q, vec3(113.5, 271.9, 124.6)))) * 43758.5);
				d = min(d, length(g + h - f));
			}
	return d;
}
vec3 bump(vec3 n, vec3 pos, float h) {
	vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, n), r2 = cross(n, dx);
	float d = dot(dx, r1);
	return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2));
}
vec3 band(float i) {
	i = mod(i, 5.);
	return i < 1. ? vec3(.56, .17, .065) : i < 2. ? vec3(.62, .56, .48) : i < 3. ? vec3(.022, .040, .16)
	       : i < 4. ? vec3(.20, .31, .52) : vec3(.23, .055, .045);
}
void fragment() {
	vec3 col = tint, n = normalize(NORMAL);
	if (!FRONT_FACING && part != 1) n = -n;
	float ro = rough, coat = shine, lid = 1.;
	if (part == 0) col = pow(v_tint, vec3(2.2)) * .8;
	if (part == 1) {
		vec3 e = normalize(v_obj);
		float r = acos(clamp(e.z, -1., 1.)), a = atan(e.y, e.x);
		float fib = .5 + .25 * sin(a * 37. + sin(a * 11.) * 2.) + .25 * sin(a * 83.);
		vec3 iris = mix(vec3(.008, .005, .004), vec3(.075, .038, .021), fib * smoothstep(.5, .95, r) * (.55 - .45 * e.y));
		col = mix(vec3(.0015), iris, smoothstep(.50, .60, r));
		col = mix(col, vec3(.010, .006, .005), smoothstep(1.05, 1.2, r));
		col = mix(col, vec3(.30, .24, .21), smoothstep(1.28, 1.42, r) * .6);
		lid = 1. - smoothstep(.05, .80, e.y);
		col *= mix(.25, 1., lid);
	}
	if (part == 2) {
		// the nostrils, their slits and the groove between them are dark and don't shine (same shapes as in build-charlie.mjs)
		vec3 g = (v_obj - vec3(0., .0028, .0912)) / .94;
		float ax = abs(g.x);
		lid = smoothstep(.98, 1.36, length((vec3(ax, g.y, g.z) - vec3(.0046, -.0012, .0068)) / vec3(.0019, .0022, .0036)));
		lid = min(lid, .3 + .7 * smoothstep(1., 1.5, length((vec3(ax, g.y, g.z) - vec3(.0078, -.0028, .0042)) / vec3(.0032, .0009, .0034))));
		lid = min(lid, .35 + .65 * smoothstep(1., 1.5, length((g - vec3(0., -.0052, .0068)) / vec3(.00055, .0048, .0026))));
		// fine leathery cells, which fade out before they get smaller than a pixel
		vec3 q = v_obj * 1700.;
		float b = cell(q), near = 1. - smoothstep(.8, 2.2, length(fwidth(q)));
		n = bump(n, VERTEX, -b * .00026 * near * lid);
		col *= mix(1., mix(1.35, .70, b), near) * mix(.2, 1., lid);
		coat *= lid;
		ro = mix(.9, ro, lid);
	}
	if (part == 3) {
		float f, k = cable(v_obj, f);
		n = bump(n, VERTEX, f * .0008 + k * .0012);
		col *= .42 + .75 * f * .6 + .45 * k;
	}
	if (part == 4) {
		vec2 q = vec2(atan(v_obj.x, v_obj.y - .185) * .066 + .2, v_obj.z + .3) / .0235;
		float at = (q.x + q.y) * 7., tw = mix(.5, step(.5, fract(at)), 1. - smoothstep(.3, .9, fwidth(at)));  // the weave blurs before it can shimmer
		vec3 a = band(floor(q.x)), b = band(floor(q.y) + 2.);
		col = mix(mix(a, b, .5), mix(a, b, tw), .55) * .95;
		n = bump(n, VERTEX, .0004 * sin((v_obj.x + v_obj.z) * 1900.) * sin(v_obj.y * 1700.));
	}
	if (part == 6) {
		vec3 o = normalize(v_obj);
		float sm = abs(o.y - .55 * sin(2. * atan(o.z, o.x)) * sqrt(max(0., 1. - o.y * o.y)));
		col = mix(vec3(.85), col, smoothstep(.03, .06, sm));
		n = bump(n, VERTEX, .0004 * cell(v_obj * 900.));
	}
	vec3 N = normalize(n * v_view);
	vec3 local = (to_charlie * vec4(v_world, 1.)).xyz, uvw = (local - VLO) / VSIZE;
	vec4 A = vec4(0.), B = vec4(0.);
	bool in_coat = all(greaterThan(uvw, vec3(0.))) && all(lessThan(uvw, vec3(1.)));
	if (in_coat) {
		// look from just outside the piece, or it would shade itself
		vec3 off = (mat3(to_charlie) * N) * .010 / VSIZE;
		A = texture(vis_a, uvw + off);
		B = texture(vis_b, uvw + off);
	}
	vec3 pos = vec3(A.x, A.z, B.x), neg = vec3(A.y, A.w, B.y), s = N * N;
	float tau = dot(s, mix(neg, pos, step(0., N))), open = exp(-tau * deep);
	v_tau = B.z * deep * 2.;
	IRRADIANCE = vec4(amb_cube(N) * open * .3183, 1.);
	ALBEDO = col;
	NORMAL = n;
	ROUGHNESS = ro;
	METALLIC = metal;
	SPECULAR = part == 1 ? .2 : part == 2 ? .5 * lid : .5;
	CLEARCOAT = coat * open;
	CLEARCOAT_ROUGHNESS = part == 1 ? .04 : .3;
	AO = mix(open, 1., .2) * (part == 2 ? lid : 1.);
	v_dull = part == 2 ? lid : 1.;
	if (part == 1) {
		// the bright window or sky every photographed eye mirrors
		vec3 R = reflect(-VIEW, n);
		vec3 side = vec3(amb[0].y - amb[1].y, 0., amb[4].y - amb[5].y) + 1e-4;
		vec3 key = normalize(v_view * (normalize(side) * .55 + vec3(0., 1., 0.)) + vec3(0., 0., .75));
		float kd = dot(R, key);
		EMISSION = amb_cube(vec3(0., 1., 0.)) * .3183 * (smoothstep(.968, .984, kd) * 1.3 + smoothstep(.2, .95, kd) * .010) * mix(.5, 1., lid);
	}
}
void light() {
	float nl = dot(NORMAL, LIGHT), wrap = part == 1 ? 0. : .15;
	vec3 e = LIGHT_COLOR * ATTENUATION * exp(-v_tau) * v_dull;
	DIFFUSE_LIGHT += e * clamp((nl + wrap) / (1. + wrap), 0., 1.) * .3183;
	vec3 H = normalize(LIGHT + VIEW);
	float a = max(ROUGHNESS * ROUGHNESS, .002), nh = max(dot(NORMAL, H), 0.), d = nh * nh * (a * a - 1.) + 1.;
	float D = a * a / (3.1416 * d * d), F = .04 + .96 * pow(1. - max(dot(LIGHT, H), 0.), 5.);
	SPECULAR_LIGHT += e * mix(vec3(F), ALBEDO, METALLIC) * min(D * .25, 40.) * max(nl, 0.);
	if (shine > 0.) {
		float a2 = part == 1 ? .0025 : .06, d2 = nh * nh * (a2 * a2 - 1.) + 1.;
		SPECULAR_LIGHT += e * F * shine * min(a2 * a2 / (3.1416 * d2 * d2) * .25, 60.) * max(nl, 0.);
	}
}
