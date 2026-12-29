// Light on Charlie: six directions of baked room light around him, and how much hair lies between each place and them.
uniform vec3 amb[6];       // irradiance from +x -x +y -y +z -z
uniform sampler3D vis_a : filter_linear, repeat_disable;
uniform sampler3D vis_b : filter_linear, repeat_disable;
const vec3 VLO = vec3(-.24, -.02, -.44);
const vec3 VSIZE = vec3(.48, .64, .80);
vec3 amb_cube(vec3 n) {
	vec3 s = n * n;
	return s.x * (n.x > 0. ? amb[0] : amb[1]) + s.y * (n.y > 0. ? amb[2] : amb[3]) + s.z * (n.z > 0. ? amb[4] : amb[5]);
}
