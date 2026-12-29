// Shared light state. Charlie is lit by an "ambient cube" sampled from the baked probe grid;
// the house is lit by baked lightmaps plus the live sun, and darkened where Charlie blocks light.
import * as THREE from 'three';

export const U = {
  looseA: { value: new THREE.Vector4() },
  looseB: { value: new THREE.Vector4() },
  contact: { value: new THREE.Vector4(0, -5, 0, 0) },
  household: { value: new THREE.Vector4(1, 0, 0, 0) },
  daylight: { value: new THREE.Vector4(1, 0, 0, 0) },
  uAmb: { value: Array.from({ length: 6 }, () => new THREE.Vector3(1, 1, 1)) }, // +x -x +y -y +z -z irradiance
  uOcc: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0.01)) },
  uTime: { value: 0 },
  uReflect: { value: null },
  uReflectY: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uReflectOn: { value: 0 },
  uHaze: { value: new THREE.Vector4(2, 2.3, 2.8, 0.0042) },
  uCutA: { value: new THREE.Vector4(0, 0, 0, 0) },
  uCutB: { value: new THREE.Vector4(0, 0, 0, 0) },
};
/**
 * Whatever stands between the camera and Charlie dissolves: a soft-edged tube from the camera (uCutA, radius in w) to
 * just short of him (uCutB, what he stands on in w).
 */
export const CUT_PARS = 'uniform vec4 uCutA,uCutB;\n';
export const CUT = /* glsl */ `
  if (uCutA.w > 0. && vWP.y > uCutB.w) {
    vec3 cv = uCutB.xyz - uCutA.xyz, cq = vWP - uCutA.xyz;
    float cl = length(cv), ch = dot(cq, cv) / cl;
    if (ch < cl) {
      float cr = uCutA.w * mix(.42, 1., clamp(ch / cl, 0., 1.)),
            ck = max(smoothstep(cr * .8, cr, length(cq - cv / cl * max(ch, 0.))), smoothstep(cl - .1, cl, ch));
      if (ck < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * .98 + .01) discard;
    }
  }
`;
/** distance haze in the colour of the sky's own horizon, thicker near the ground */
export const HAZE =
  'outgoingLight=mix(outgoingLight,uHaze.rgb,(1.-exp(-pow(distance(vWP,cameraPosition)*uHaze.w,1.25)))*exp(-max(vWP.y,0.)*.012));\n';
/**
 * slow drift of tone over the ground and walls, so tiled scans never look like tiles; the lawn blades use the same
 * field
 */
export const VARY = /* glsl */ `
  float vh(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3. - 2. * f);
    return mix(mix(vh(i), vh(i + vec2(1., 0.)), f.x), mix(vh(i + vec2(0., 1.)), vh(i + 1.), f.x), f.y);
  }
  float vary(vec2 p) {
    return vn(p * .33) * .42 + vn(p * .9 + 7.) * .26 + vn(p * 2.7 + 3.) * .18 + vn(p * 8.) * .14 - .5;
  }
`;
export const AMB_GLSL = /* glsl */ `
  uniform vec3 uAmb[6];
  vec3 ambCube(vec3 n) {
    vec3 s = n * n;
    return s.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + s.y * (n.y > 0. ? uAmb[2] : uAmb[3]) +
           s.z * (n.z > 0. ? uAmb[4] : uAmb[5]);
  }
  vec3 invView(vec3 v) {
    return normalize((vec4(v, 0.) * viewMatrix).xyz);
  }
`;

const NO_IBL_DIFFUSE = THREE.ShaderChunk.lights_fragment_maps.replace(
  'irradiance += getIBLIrradiance( geometryNormal );',
  '',
);

/** Light a standard material with Charlie's local ambient cube instead of global ambient light. */
export function charlieLit(mat, spec = 1, extra) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AMB_GLSL).replace(
      '#include <lights_fragment_maps>',
      NO_IBL_DIFFUSE +
        `
          irradiance += ambCube(invView(geometryNormal));
          {
            float k = dot(ambCube(invView(reflect(-geometryViewDir, geometryNormal))), vec3(.333)) * .32 * ${spec.toFixed(2)};
            radiance *= k;
#ifdef USE_CLEARCOAT
            clearcoatRadiance *= k;
#endif
          }
        `,
    );
    extra?.(s);
  };
  mat.customProgramCacheKey = () => 'charlie' + spec + (extra || '');
  return mat;
}
export { NO_IBL_DIFFUSE };
