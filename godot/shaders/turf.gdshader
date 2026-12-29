shader_type spatial;
// Lawn: a dense carpet of blades around Charlie that parts at his paws, inside a wider and sparser one. 64 blades per
// instance: x = side, y = height, z = which blade.
render_mode cull_disabled, ambient_light_disabled, shadows_disabled, world_vertex_coords;
#define SHINE .5
#include "house.gdshaderinc"
uniform vec4 rects[6];
uniform vec2 kinds[6];
uniform vec2 middle;
uniform int across = 640;
uniform float spacing = .0088;
uniform float wide = .0013;
uniform bool outer = false;
varying vec4 v_blade;
varying vec2 v_kind;
varying vec3 v_nor;
void vertex() {
	int id = INSTANCE_ID * 64 + int(VERTEX.z + .5);
	float t = VERTEX.y, side = VERTEX.x;
	vec2 c = floor(middle / spacing) + vec2(float(id % across - across / 2), float(id / across - across / 2));
	vec3 h = fh(mod(c, 4096.));
	vec2 p = (c + h.xy) * spacing;
	float k = 0., y = -.12, wild = 0.;
	for (int i = 0; i < 6; i++)
		if (p.x > rects[i].x && p.y > rects[i].y && p.x < rects[i].z && p.y < rects[i].w) {
			k = 1.;
			y = kinds[i].x;
			wild = kinds[i].y;
		}
	float dd = length(p - middle), d = dd / (float(across) * .5 * spacing);
	k *= 1. - smoothstep(outer ? .55 : .7, 1., d - .10 * h.y);
	if (outer) k *= smoothstep(1.7, 2.6, dd + h.x * .5);
	float ht = (.017 + .013 * h.z) * k * (1. + wild * (.25 + 1.1 * h.y * h.y)), press = 1.;
	for (int i = 4; i < 8; i++) {
		vec3 o = texelFetch(occluders, ivec2(i, 0), 0).xyz;
		press = min(press, smoothstep(.012, .032, length(o.xz - p) + max(0., o.y - y - .03) * 3.));
	}
	ht *= mix(.2, 1., press);
	float a = h.x * 6.283;
	vec3 s = vec3(cos(a), 0., sin(a)), b = vec3(-s.z, 0., s.x);
	float wind = .10 * sin(clock * 1.7 + p.x * 2.1 + p.y * 1.3) * wild;
	VERTEX = vec3(p.x, y, p.y) + s * side * wide * (1. + d * 1.5) * k * (1. + .35 * wild) + vec3(0., ht * t, 0.) + b * ht * t * t * (.35 + .9 * h.y + wind);
	if (k < .02) VERTEX = vec3(0., -90., 0.);
	NORMAL = vec3(0., 1., 0.);
	v_nor = normalize(b * .5 + vec3(0., .9, 0.));
	v_world = VERTEX;
	v_blade = vec4(h, t);
	v_kind = vec2(wild, d);
}
void fragment() {
	vec3 al = mix(vec3(.030, .062, .016), vec3(.105, .158, .046), v_blade.z);
	al = mix(al, vec3(.17, .17, .075), step(.90, v_blade.x));
	al = mix(al, mix(vec3(.042, .066, .018), vec3(.135, .172, .056), v_blade.z), v_kind.x);
	al = mix(al, vec3(.30, .255, .13), v_kind.x * step(.88, v_blade.y));
	al *= 1. + vary(v_world.xz) * mix(.7, 1.2, v_kind.x);
	al *= mix(vec3(1.), mix(vec3(1.18, 1.02, .80), vec3(.84, 1., .92), smoothstep(-.18, .2, vary(v_world.zx * .6 + 31.))), mix(.45, 1., v_kind.x));
	float ao = mix(outer ? .66 : .28, 1., v_blade.w);
	vec3 n = v_nor;
	if (!FRONT_FACING) n.xz = -n.xz;
	v_albedo = al * 1.4;
	v_sun = ao;
	ALBEDO = v_albedo;
	EMISSION = v_albedo * vec3(3.2, 3.6, 4.4) * ao * charlie_ao(v_world, vec3(0., 1., 0.)) * .3183;
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.)).xyz);
	ROUGHNESS = .6;
	SPECULAR = 0.;
}
void light() {
	vec3 e = LIGHT_COLOR * ATTENUATION * v_sun;
	DIFFUSE_LIGHT += e * (max(dot(NORMAL, LIGHT), 0.) + pow(max(dot(-VIEW, LIGHT), 0.), 3.) * .7) * .3183;
	SPECULAR_LIGHT += e * .018 * pow(max(dot(NORMAL, normalize(VIEW + LIGHT)), 0.), 24.);
}
