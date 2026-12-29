// Scanned objects, trees, hedges and stones: lit from above, below and the sides, plus the live sun.
#include "house.gdshaderinc"
uniform vec3 up_light = vec3(3.);
uniform vec3 down_light = vec3(1.);
uniform vec3 side_light = vec3(2.);
uniform float tall = 1.;
uniform bool orm = false;
varying vec3 v_tone;
void vertex() {
	v_tone = COLOR.rgb;
#ifdef SWAY
	{
		vec3 q = MODEL_MATRIX[3].xyz;
		float h = VERTEX.y / tall, g = .6 + .4 * sin(clock * .43 + q.x * .3);
		VERTEX.xz += vec2(sin(clock * 1.1 + q.x), cos(clock * .83 + q.z)) * h * h * .05 * g * tall * .2;
#ifdef LEAFY
		VERTEX += vec3(sin(clock * 3.1 + VERTEX.y * 9. + VERTEX.x * 6.), .6 * sin(clock * 3.7 + VERTEX.x * 8.), cos(clock * 2.7 + VERTEX.z * 9.)) * .009 * g;
#endif
	}
#endif
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
}
void fragment() {
	if ((CAMERA_VISIBLE_LAYERS & GHOST) != 0u && v_world.y < mirror_level+.008) discard;
#ifdef CUTS
	if (dissolved(v_world, FRAGCOORD.xy)) discard;
#endif
	vec3 al = color * v_tone, n = normalize(NORMAL);
#if defined(LEAFY) && !defined(SWAY)
	if (!FRONT_FACING) n = -n;
#endif
	if (has_tex) {
		vec4 t = texture(tex, UV);
		al *= t.rgb;
#ifdef SCISSOR
		ALPHA = t.a;
		ALPHA_SCISSOR_THRESHOLD = .45;
		ALPHA_ANTIALIASING_EDGE = .3;
		ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(tex, 0));
#endif
	}
	float ro = rough, me = metal;
	if (has_rough) {
		vec4 r = texture(tex_r, UV);
		ro *= r.g;
		if (orm) me *= r.b;
	}
	if (bumpy > 0.) {
		vec3 m = texture(tex_n, UV).xyz * 2. - 1.;
		m.xy *= bumpy;
		n = bumped(n, VERTEX, UV, normalize(m));
	}
	vec3 wn = normalize((INV_VIEW_MATRIX * vec4(n, 0.)).xyz);
	vec3 e = mix(side_light, wn.y > 0. ? up_light : down_light, wn.y * wn.y) * charlie_ao(v_world, wn);
#ifdef LEAFY
	e += mix(side_light, wn.y < 0. ? up_light : down_light, wn.y * wn.y) * .35;
#endif
	IRRADIANCE = vec4(e * .3183, 1.);
	ALBEDO = al;
	v_albedo = al;
	v_sun = 1.;
	ROUGHNESS = ro;
	METALLIC = me;
	SPECULAR = .5 * clamp(dot(e, vec3(.3333)) * .6, .1, 1.);
	NORMAL = n;
#ifdef OUTSIDE
	float d = length(VERTEX);
	FOG = vec4(haze.rgb, (1. - exp(-pow(d * haze.w, 1.25))) * exp(-max(v_world.y, 0.) * .012));
#endif
}
void light() {
	vec3 e = LIGHT_COLOR * ATTENUATION;
	sunlit(NORMAL, LIGHT, VIEW, e, v_albedo, ROUGHNESS, METALLIC, DIFFUSE_LIGHT, SPECULAR_LIGHT);
#ifdef LEAFY
	DIFFUSE_LIGHT += e * max(dot(-NORMAL, LIGHT), 0.) * .45 * .3183;
#endif
}
