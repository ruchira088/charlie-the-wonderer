// Everything that isn't Charlie. world.gd puts `shader_type`, `render_mode` and a few #defines in front of this:
//   MAP light from the lightmap, CORNERS light in every corner, CUBE light from six sides, TRIO light from above, below
//   and the sides; OUTSIDE, CUTS (may dissolve in front of Charlie), LEAFY, VARY, TINT, SHEEN, PILE, SWAY, SKIN_* flags
global uniform sampler2D occluders : filter_nearest, repeat_disable;
global uniform vec4 cut_a;
global uniform vec4 cut_b;
global uniform vec4 haze;
global uniform float clock;
global uniform sampler2D floor_mirror : filter_linear, repeat_disable;
global uniform float mirror_on;
global uniform float mirror_level;
const uint GHOST = 16u;  // only the floor mirror's camera sees this layer
uniform vec3 color = vec3(1.);
uniform float rough = .8;
uniform float metal = 0.;
uniform float bumpy = 0.;
uniform bool has_tex = false;
uniform bool has_rough = false;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_n : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_r : filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 emit = vec3(0.);
uniform bool emit_map = false;
uniform float vary_amount = 0.;
uniform float tint = 0.;
uniform float lacquer = 0.;
uniform float sun_far = 34.;  // where the live shadows end and the baked ones take over
uniform vec3 sun_dir = vec3(-.457, .703, -.545);
uniform vec3 sun_color = vec3(8.6, 7.8, 6.6);
varying vec3 v_world;
varying float v_sun;
varying vec3 v_albedo;

float charlie_ao(vec3 p, vec3 n) {
	vec3 c = texelFetch(occluders, ivec2(0, 0), 0).xyz - p;
	if (dot(c, c) > 2.5) return 1.;
	float a = 1.;
	for (int i = 0; i < 8; i++) {
		vec4 o = texelFetch(occluders, ivec2(i, 0), 0);
		vec3 d = o.xyz - p;
		float l2 = max(dot(d, d), 1e-5), l = sqrt(l2), nl = dot(n, d) / l;
		a *= 1. - clamp(nl * .8 + .2, 0., 1.) * min(o.w * o.w / l2, 1.) * .85;
	}
	return a;
}
float vh(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vn(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f *= f * (3. - 2. * f);
	return mix(mix(vh(i), vh(i + vec2(1., 0.)), f.x), mix(vh(i + vec2(0., 1.)), vh(i + 1.), f.x), f.y);
}
/** slow drift of tone, so tiled scans never look like tiles */
float vary(vec2 p) {
	return vn(p * .33) * .42 + vn(p * .9 + 7.) * .26 + vn(p * 2.7 + 3.) * .18 + vn(p * 8.) * .14 - .5;
}
vec3 fh(vec2 p) {
	vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
	return fract(sin(q) * 43758.5453);
}
/** whatever stands between the camera and Charlie dissolves */
bool dissolved(vec3 p, vec2 px) {
	if (cut_a.w <= 0. || p.y <= cut_b.w) return false;
	vec3 cv = cut_b.xyz - cut_a.xyz, cq = p - cut_a.xyz;
	float cl = length(cv), ch = dot(cq, cv) / cl;
	if (ch >= cl) return false;
	float cr = cut_a.w * mix(.42, 1., clamp(ch / cl, 0., 1.));
	float k = max(smoothstep(cr * .8, cr, length(cq - cv / cl * max(ch, 0.))), smoothstep(cl - .1, cl, ch));
	return k < fract(52.9829189 * fract(dot(px, vec2(.06711056, .00583715)))) * .98 + .01;
}
/** tangent space worked out from the picture on the surface itself */
vec3 bumped(vec3 n, vec3 pos, vec2 uv, vec3 m) {
	vec3 q0 = dFdx(pos), q1 = dFdy(pos);
	vec2 s0 = dFdx(uv), s1 = dFdy(uv);
	vec3 q1p = cross(q1, n), q0p = cross(n, q0);
	vec3 t = q1p * s0.x + q0p * s1.x, b = q1p * s0.y + q0p * s1.y;
	float det = max(dot(t, t), dot(b, b)), k = det > 0. ? inversesqrt(det) : 0.;
	return normalize(t * m.x * k + b * m.y * k + n * m.z);
}
/** the room in a polished floor: blurred by how rough it is, bent by its bumps, strongest at a glance */
vec3 polish(vec2 screen, vec3 n, vec3 wn, vec3 v, float ro) {
	vec2 at = vec2(1. - screen.x, screen.y) + vec2(-wn.x, wn.z) * .035, tx = vec2(.0045, .0065) * ro;
	vec3 c = vec3(0.);
	for (int i = 0; i < 16; i++) {
		float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 16.) * 3.;
		c += min(textureLod(floor_mirror, clamp(at + vec2(cos(a), sin(a)) * r * tx, .001, .999), 0.).rgb, vec3(1.5));
	}
	return c / 16. * mirror_on * (.04 + .80 * pow(1. - clamp(dot(v, n), 0., 1.), 4.2)) * (1. - ro * .55);
}
/** a small, well-behaved gloss for the sun and nothing else: everything indoors is reflected by probes and the screen */
void sunlit(vec3 n, vec3 l, vec3 v, vec3 e, vec3 al, float ro, float me, inout vec3 diff, inout vec3 spec) {
	float nl = max(dot(n, l), 0.);
	diff += e * nl * .3183;
	vec3 h = normalize(l + v);
	float a = max(ro * ro, .003), nh = max(dot(n, h), 0.), nv = max(dot(n, v), 1e-3), a2 = a * a;
	float d = nh * nh * (a2 - 1.) + 1.;
	float D = a2 / (3.14159 * d * d), G = .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-4);
	vec3 f0 = mix(vec3(.04), al, me);
	spec += e * nl * min(D * G, 60.) * (f0 + (1. - f0) * pow(1. - max(dot(l, h), 0.), 5.));
}
