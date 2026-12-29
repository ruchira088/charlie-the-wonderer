shader_type sky;
// The scanned sky, turned so its sun stands where the baked sun is, paler and hazier towards the horizon as a camera sees it.
uniform sampler2D pano : filter_linear_mipmap, repeat_enable;
uniform float spin = 0.;
uniform vec3 horizon = vec3(2.);
uniform vec3 sun_dir = vec3(0., 1., 0.);
void sky() {
	vec3 d = EYEDIR;
	float el = asin(clamp(d.y, -1., 1.));
	vec2 uv = vec2(fract(atan(d.z, d.x) / TAU + .5 + spin), .5 - el / PI);
	vec3 c = min(textureLod(pano, uv, 0.).rgb, vec3(18.)) * vec3(1.16, 1.2, 1.1);
	float f = el < 0. ? exp(el / .05) : .86 * exp(-el / .085) + .1 * exp(-el / .5), l = dot(c, vec3(.25, .6, .15));
	c = mix(c, vec3(l), .16);
	c.g += .03 * l;
	COLOR = mix(c, horizon, clamp(f, 0., 1.)) * 1.15;
	if (!AT_CUBEMAP_PASS) COLOR += vec3(8.6, 7.8, 6.6) * 9. * smoothstep(.99990, .99996, dot(d, sun_dir));
}
