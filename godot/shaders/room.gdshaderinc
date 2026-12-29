#include "house.gdshaderinc"
global uniform vec4 looseA;
global uniform vec4 looseB;
global uniform vec4 contact;
global uniform vec4 household;
global uniform vec4 daylight;
#ifdef MAP
uniform sampler2D lightmap : filter_linear, repeat_disable;
#endif
#ifdef CORNERS
varying vec4 v_bake;
#endif
#ifdef CUBE
uniform vec3 cube[6];
#endif
#ifdef PILE
uniform float pile = .01;
uniform float cell = .002;
uniform float shells = 18.;
uniform float metres = 1.;
varying float v_t;
varying vec2 v_f;
#endif

void vertex() {
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
#ifdef CORNERS
	v_bake = CUSTOM0;
#endif
#ifdef PILE
	{
		float t = (float(INSTANCE_ID) + 1.) / shells;
		v_t = t;
		v_f = UV * metres;
		vec3 p = VERTEX;
		vec2 w = vec2(sin(p.x * 31. + p.z * 17.) + sin(p.z * 43. - p.y * 23.), cos(p.z * 29. - p.x * 19.) + sin(p.x * 47. + p.y * 27.));
		vec3 lean = vec3(w.x, -.5 * (1. - NORMAL.y), w.y) * .32;
		VERTEX += pile * (NORMAL * t + (lean - NORMAL * dot(lean, NORMAL)) * t * t);
		v_world = VERTEX;
	}
#endif
#if !defined(CUBE)
	VERTEX = reactAt(VERTEX,UV,contact,household,clock);
#endif
}
void fragment() {
	if ((CAMERA_VISIBLE_LAYERS & GHOST) != 0u && v_world.y < mirror_level+.008) discard;
#ifdef CUTS
	if (dissolved(v_world, FRAGCOORD.xy)) discard;
#endif
	vec3 al = color, n = normalize(NORMAL);
#ifdef TWO_SIDED
	if (!FRONT_FACING) n = -n;
#endif
	vec3 flat_n = n;
	if (has_tex) al *= texture(tex, UV).rgb;
	float ro = rough;
	if (has_rough) ro *= texture(tex_r, UV).g;
#ifndef PILE
	if (bumpy > 0.) {
		vec3 m = texture(tex_n, UV).xyz * 2. - 1.;
		m.xy *= bumpy;
#ifdef TWO_SIDED
		if (!FRONT_FACING) m.xy = -m.xy;
#endif
		n = bumped(n, VERTEX, UV, normalize(m));
	}
#endif
#ifdef VARY
	{
		float k = vary(v_world.xz + v_world.y * vec2(.7, 1.3));
		vec3 lo = textureLod(tex, UV * .29 + vec2(.31, .17), 4.).rgb, av = textureLod(tex, vec2(.5), 12.).rgb;
		al *= (1. + k * vary_amount * 1.7) * mix(1., clamp(dot(lo, vec3(.33)) / dot(av, vec3(.33)), .5, 1.6), min(.8, vary_amount * 1.5));
#ifdef MEADOW
		al *= mix(vec3(.98, 1.02, .80), vec3(.72, .96, .88), smoothstep(-.18, .2, vary(v_world.zx * .6 + 31.)));
#endif
#ifdef SPLASHED
		al *= mix(.74, 1., smoothstep(-.12, .35, v_world.y + k * .4));  // rain splashes dirt up the foot of the walls
#endif
	}
#endif
#ifdef TINT
	{
		vec3 h = fract(sin(floor(UV.x) * vec3(12.9898, 78.233, 37.719) + 1.) * 43758.5453) - .5;
		al *= (1. + h.x * tint) * (1. + h.y * tint * .7 * vec3(1., .15, -.9));  // no two leaves are quite the same green
		if (tint > .2 && !FRONT_FACING) al = mix(al, vec3(dot(al, vec3(.3, .6, .1))), .22) * 1.22;  // paler underneath
	}
#endif
#ifdef PILE
	{
		vec2 g = v_f / cell;
		float px = max(length(dFdx(g)), length(dFdy(g))), best = 0., tone = 1.;
		vec2 c = floor(g);
		for (int j = -1; j < 2; j++)
			for (int i = -1; i < 2; i++) {
				vec2 k = c + vec2(float(i), float(j));
				vec3 h = fh(mod(k, 2048.));
				float H = .45 + .55 * h.z;
				if (v_t > H) continue;
				float r = .62 * (1. - .75 * v_t / H);
				float e = 1. - smoothstep(r - .12 - px * .5, r + px * .5, length(g - k - .5 - (h.xy - .5) * .7));
				if (e > best) {
					best = e;
					tone = .86 + .28 * h.x;
				}
			}
		float far = smoothstep(.7, 2., px);
		best = mix(best, 1. - smoothstep(.55, 1., v_t), far);
		if (best < .5) discard;
		al *= mix(.60, 1.16, pow(v_t, .8)) * mix(tone, 1., far);
	}
#endif
	vec3 wn = normalize((INV_VIEW_MATRIX * vec4(n, 0.)).xyz);
	vec4 light = vec4(1.);
#ifdef MAP
	light = texture(lightmap, UV2);
#endif
#ifdef CORNERS
	light = v_bake;
#endif
#ifdef CUBE
	vec3 s = wn * wn;
	light = vec4(s.x * (wn.x > 0. ? cube[0] : cube[1]) + s.y * (wn.y > 0. ? cube[2] : cube[3]) + s.z * (wn.z > 0. ? cube[4] : cube[5]), 1.);
#endif
	float d = length(VERTEX);
	v_sun = mix(1., light.a, smoothstep(sun_far * .8, sun_far * .95, d));
#if defined(MAP) && !defined(OUTSIDE)
	v_sun *= smoothstep(0., .2, light.a);  // indoors, no sun where the bake says it never reaches
#endif
	vec3 gE = light.rgb;
	EMISSION = emit * (emit_map ? al : vec3(1.));
#ifdef LEAFY
	gE += light.rgb * .25 + sun_color * light.a * max(dot(-wn, sun_dir), 0.) * .45;
#endif
	gE *= charlie_ao(v_world, wn);
#ifdef SHEEN
	EMISSION += al * gE * .16 * pow(1. - clamp(dot(n, VIEW), 0., 1.), 3.);
#endif
#ifdef PAVEMENT
	ro = mix(ro,.18,daylight.z);
	al *= 1.-.3*daylight.z;
#endif
	gE *= mix(vec3(.54,.65,1.),vec3(1.),daylight.x) * mix(vec3(1.),vec3(1.25,.87,.63),daylight.y);
	EMISSION += roomGlow(v_world,al,daylight,household,clock);
#ifdef POLISHED
	gE *= softShadow(v_world,looseA,looseB);
#endif
	IRRADIANCE = vec4(gE * .3183, 1.);
	ALBEDO = al;
	v_albedo = al;
	ROUGHNESS = clamp(ro, .02, 1.);
	METALLIC = metal;
	NORMAL = n;
#ifdef PILE
	SPECULAR = 0.;
#else
	SPECULAR = .5 * clamp(dot(gE, vec3(.3333)) * SHINE, .08, 1.);  // dark corners don't mirror the bright room
#endif
	if (lacquer > 0.) {
		CLEARCOAT = lacquer;
		CLEARCOAT_ROUGHNESS = .25;
	}
#ifdef POLISHED
	if (mirror_on > 0. && abs(v_world.y-mirror_level) < .02 && (CAMERA_VISIBLE_LAYERS & GHOST) == 0u) {
		EMISSION += polish(SCREEN_UV, n, wn, VIEW, ro);
		SPECULAR = 0.;
	} else SPECULAR *= .5;
#endif
	// the mirror's camera has no live sun, so it takes the baked one
	if ((CAMERA_VISIBLE_LAYERS & GHOST) != 0u) EMISSION += al * sun_color * light.a * max(dot(wn, sun_dir), 0.) * .3183;
#ifdef OUTSIDE
	FOG = vec4(haze.rgb, (1. - exp(-pow(d * haze.w, 1.25))) * exp(-max(v_world.y, 0.) * .012));
#endif
}
void light() {
	sunlit(NORMAL, LIGHT, VIEW, LIGHT_COLOR * ATTENUATION * v_sun, v_albedo, ROUGHNESS, METALLIC, DIFFUSE_LIGHT, SPECULAR_LIGHT);
}
