import * as THREE from 'three';
import { U, AMB_GLSL } from '../lighting.js';
import { BONES } from './rig.js';
import { T } from '../tier.js';

const VERT = shadow => /* glsl */ `
#include <common>
  ${shadow ? '' : '#include <shadowmap_pars_vertex>'}
  precision highp sampler2D;
  precision highp usampler2D;
  in vec3 rootN;
  in vec4 bi;
  in vec4 bw;
  in vec4 col;
  in vec2 misc;
#ifdef PACKED
  uniform usampler2D uCurves;
  uniform vec3 uBoxLo, uBoxSize;
#else
  uniform sampler2D uCurves;
#endif
  uniform vec4 uB[NB * 6];  // for each bone the three rows of its matrix, first now and then a moment ago
  uniform float uTime, uFloor, uWidth, uPx, uWind, uCut;
  uniform float uCoat,uWet;
  out vec3 vCol;
  out vec3 vT;
  out vec3 vN;
  out vec3 vW;
  out vec2 vST;
  out float vLen;
  out float vSeed;
  out float vAO;
  mat3x4 skinM(int row) {
    ivec4 k = (ivec4(bi + .5) + row * NB) * 3;
    return mat3x4(uB[k.x] * bw.x + uB[k.y] * bw.y + uB[k.z] * bw.z + uB[k.w] * bw.w,
                  uB[k.x + 1] * bw.x + uB[k.y + 1] * bw.y + uB[k.z + 1] * bw.z + uB[k.w + 1] * bw.w,
                  uB[k.x + 2] * bw.x + uB[k.y + 2] * bw.y + uB[k.z + 2] * bw.z + uB[k.w + 2] * bw.w);
  }
  vec4 pt4(int i) {
    int k = gl_InstanceID * NP + clamp(i, 0, NP - 1);
#ifdef PACKED
    vec4 q = vec4(texelFetch(uCurves, ivec2(k % 2048, k / 2048), 0)) / 65535.;
    return vec4(q.xyz * uBoxSize + uBoxLo, q.w);
#else
    return texelFetch(uCurves, ivec2(k % 2048, k / 2048), 0);
#endif
  }
  vec3 pt(int i) {
    return pt4(i).xyz;
  }
  void main() {
    int i = int(position.y + .5);
    float t = float(i) / float(NP - 1), side = position.x;
    mat3x4 A = skinM(0), B = skinM(1);
    float seed = fract(float(gl_InstanceID) * .61803398875);
    float loose = t * t * clamp(misc.y * 13., .12, .85);
    vec4 r4 = pt4(i);
    vec3 r = r4.xyz;
    vAO = r4.w;
    vec3 p0 = pt(i - 1), p1 = pt(i + 1);
    mat3x4 M = A * (1. - loose) + B * loose;
    vec3 P = vec4(r, 1.) * M, T = normalize(vec4(p1 - p0, 0.) * A + 1e-6);
    // breeze: long hairs drift in slow locks
    vec3 w = vec3(sin(uTime * 1.7 + P.x * 23. + P.y * 17.), .35 * sin(uTime * 2.3 + P.z * 31.),
                  cos(uTime * 1.3 + P.z * 19. + seed * 1.5)) *
             uWind * misc.y * t * t;
    P += w;
    P.y -= .009*uWet*t*t;
    P.xz+=normalize(T.xz + vec2(.00001))*.005*t*smoothstep(0.,.007,uFloor+.007-P.y);
    P.y = max(P.y, uFloor + .0015 + .004 * seed * t);
    vec3 N = normalize(vec4(rootN, 0.) * A);
    float prof = mix(1., .06, t * sqrt(t)) * smoothstep(-.02, .1, t + .06);
    float half_ = uWidth * misc.x * prof;
    if (uCoat > .5 && col.a < .1 && uCut > 0.) {  // clothes hide body hair underneath
      vec3 q = pt(0);
      if (q.z > -.112 && (q.y - .2255) * .814 + (q.z - .1085) * .581 < -.008 && q.y > (q.z > .03 ? .104 : .126))
        half_ = 0.;
      float below = (r.y - .2255) * .814 + (r.z - .1085) * .581;
      if (q.y > .17 && q.z > .02 && (q.y - .2255) * .814 + (q.z - .1085) * .581 >= -.008)
        half_ *= smoothstep(-.010, -.002, below);
    }  // and neck locks tuck in at the collar
    vec4 mv = viewMatrix * vec4(P, 1.);
    vec3 vd = ${shadow ? 'vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])' : 'normalize(cameraPosition-P)'};
    vec3 S = normalize(cross(T, vd) + 1e-6);
    float px = uPx * ${shadow ? '1.' : 'max(-mv.z,.05)'};
    ${shadow ? '' : 'if(half_>0.) half_=max(half_,px*.13);'}
    P += S * side * half_;
    vCol = col.a > .55 ? mix(col.rgb, vec3(.47, .345, .255), (1. - col.a) * 2.5 * .7 * smoothstep(.3, 1., t))
                       : col.rgb;
    vCol *= 1.-uWet*(.08+.08*seed);
    vT = T;
    vN = N;
    vW = P;
    vST = vec2(side, t);
    vLen = misc.y;
    vSeed = seed;
    vec4 worldPosition = vec4(P, 1.);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
    ${
      shadow
        ? ''
        : `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(P+N*.004,1.);
  #endif`
    }
  }
`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
  ${AMB_GLSL}
  uniform vec3 uSunDir, uSunCol;
  uniform float uDebug;
  in vec3 vCol;
  in vec3 vT;
  in vec3 vN;
  in vec3 vW;
  in vec2 vST;
  in float vLen;
  in float vSeed;
  in float vAO;
  uniform float uSolid, uExpo;
  out vec4 outColor;
#define gl_FragColor outColor
  float lobe(vec3 T, vec3 L, vec3 V, float shift, vec3 N, float e) {
    vec3 t = normalize(T + N * shift);
    vec3 h = normalize(L + V);
    float d = dot(t, h);
    float s = sqrt(max(1. - d * d, 0.));
    return smoothstep(-1., 0., d) * pow(s, e);
  }
  void main() {
    float t = vST.y;
    vec3 V = normalize(cameraPosition - vW), T = normalize(vT), Nb = normalize(vN);
    vec3 Nh = normalize(V - T * dot(V, T));
    Nh = normalize(Nh + cross(T, Nh) * vST.x * .3);
    vec3 N = normalize(mix(Nb, Nh, .24));
    // depth inside the coat: roots sit in shade that neighbouring hairs cast, tips see the open sky
    float face = smoothstep(.030, .012, vLen);  // short face fur never hides much of itself
    float occ = mix(mix(.27, .46, face), 1., pow(clamp(vAO, 0., 1.), mix(.70, .55, face))) *
                mix(.86, 1., smoothstep(0., .45, t));
    float jit = (vSeed - .5) * .45;  // neighbours differ only a little, so hairs melt into locks
    vec3 base = pow(vCol, vec3(2.2));
    vec3 alb = pow(base, vec3(1. + .55 * (1. - occ) * (1. - face))) *
               (1. + jit * .07);  // light that bounces between hairs deep down comes out warmer
    vec3 amb = ambCube(N) * .72 + ambCube(Nb) * .28;
    amb = mix(amb, (uAmb[0] + uAmb[1] + uAmb[2] + uAmb[3] + uAmb[4] + uAmb[5]) / 6.,
              .65 * t);               // fine tips glow with light from every side
    vec3 c = alb * amb * occ * .445;  // white hair passes light on to its neighbours
    // strongest indirect direction gives indoor hair its silky sheen
    vec3 lum = vec3(dot(uAmb[0] - uAmb[1], vec3(.33)), dot(uAmb[2] - uAmb[3], vec3(.33)),
                    dot(uAmb[4] - uAmb[5], vec3(.33)));
    vec3 Ld = normalize(lum + vec3(0., .02, 0.));
    vec3 Lc = ambCube(Ld);
    c += Lc * occ *
         (lobe(T, Ld, V, -.10 + jit * .2, Nb, 34.) * .026 +
          base * lobe(T, Ld, V, .14 + jit * .2, Nb, 11.) * .075) *
         smoothstep(-.35, .4, dot(Nb, Ld));
    float sh = 1.;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow d = directionalLightShadows[0];
    sh = getShadow(directionalShadowMap[0], d.shadowMapSize, d.shadowIntensity, d.shadowBias - .0004,
                   d.shadowRadius * 2., vDirectionalShadowCoord[0]);
#endif
    vec3 L = uSunDir;
    float nl = dot(Nb, L), tl = dot(T, L);
    float diff =
        mix(sqrt(max(1. - tl * tl, 0.)) * smoothstep(-.45, .55, nl), max((dot(N, L) + .35) / 1.35, 0.), .55);
    float back = pow(max(dot(-V, L), 0.), 5.) * t * .55;
    float deep = mix(.30, 1., smoothstep(.30, .95, occ)) *
                 .80;  // direct sun reaches the outer locks and fades quickly between them
    c += uSunCol * sh * occ * deep *
         (alb * (diff + back) * .3183 * 1.05 +
          lobe(T, L, V, -.10 + jit * .2, Nb, 40.) * .028 * smoothstep(-.2, .2, nl) +
          base * lobe(T, L, V, .14 + jit * .2, Nb, 18.) * .07);
    // white fur in full sun: ease the brightest range so the locks keep their shading, the way a camera exposed
    // for the coat would
    {
      float l = dot(c, vec3(.3, .59, .11)) * uExpo, k = .55;
      if (l > k) c *= (k + (l - k) / (1. + (l - k) * .75)) / l;
    }
    // no discard here: without it the GPU can skip every hair that is hidden behind another
    outColor = vec4(c, uSolid);  // alpha 0 tells the ambient-occlusion pass to leave the coat alone
#include <tonemapping_fragment>
#include <colorspace_fragment>
  }
`;

export const HAIR = 0.000115; // half the thickness of a hair
export function makeFur(data, boneRows) {
  const { meta, get } = data,
    n = meta.strands;
  const NP = meta.points,
    w = 2048,
    rows = Math.ceil((n * NP) / w),
    packed = !!meta.box,
    src = get('curves'),
    tex = new (packed ? Uint16Array : Float32Array)(w * rows * 4);
  if (packed) tex.set(src);
  else {
    const ao = get('ao');
    for (let i = 0; i < n * NP; i++) {
      tex[i * 4 + 3] = ao[i] / 255;
      tex[i * 4] = src[i * 3];
      tex[i * 4 + 1] = src[i * 3 + 1];
      tex[i * 4 + 2] = src[i * 3 + 2];
    }
  }
  const curves = new THREE.DataTexture(
    tex,
    w,
    rows,
    packed ? THREE.RGBAIntegerFormat : THREE.RGBAFormat,
    packed ? THREE.UnsignedShortType : THREE.FloatType,
  );
  curves.needsUpdate = true;

  const defines = { NP, NB: BONES.length, ...(packed && { PACKED: 1 }) };
  const geo = count => {
    const g = new THREE.InstancedBufferGeometry(),
      p = [],
      ix = [];
    for (let i = 0; i < NP; i++) p.push(-1, i, 0, 1, i, 0);
    const strip = pts =>
      pts.slice(1).forEach((q, i) => {
        const a = pts[i] * 2,
          b = q * 2;
        ix.push(a, a + 1, b, a + 1, b + 1, b);
      });
    strip([...Array(NP).keys()]);
    const all = ix.length;
    strip([0, 2, 4, 6, 8, 9]); // every point, then a lighter version for normal distance
    g.userData.detail = close => (close ? g.setDrawRange(0, all) : g.setDrawRange(all, ix.length - all));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    g.setAttribute(
      'rootN',
      packed
        ? new THREE.InstancedBufferAttribute(get('rootN'), 4, true)
        : new THREE.InstancedBufferAttribute(get('rootN'), 3),
    );
    g.setAttribute('bi', new THREE.InstancedBufferAttribute(get('bi'), 4));
    g.setAttribute('bw', new THREE.InstancedBufferAttribute(get('bw'), 4, true));
    g.setAttribute('col', new THREE.InstancedBufferAttribute(get('col'), 4, true));
    g.setAttribute('misc', new THREE.InstancedBufferAttribute(get('misc'), 2));
    g.instanceCount = count;
    return g;
  };
  const own = {
    uCurves: { value: curves },
    uB: { value: boneRows },
    uBoxLo: { value: new THREE.Vector3(...(meta.box?.[0] || [])) },
    uBoxSize: { value: new THREE.Vector3(...(meta.box?.[1] || [])) },
    uWet: { value: 0 },
    uFloor: { value: 0 },
    uSolid: { value: 1 },
    uExpo: { value: 1 },
    uWidth: { value: HAIR },
    uPx: { value: 0.001 },
    uWind: { value: 0.05 },
    uCoat: { value: 0 },
    uCut: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Vector3(3, 3, 3) },
    uDebug: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines,
    vertexShader: VERT(false),
    fragmentShader: FRAG,
    lights: true,
    side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...own, ...U },
  });
  const mesh = new THREE.Mesh(geo(n), mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  // a sparser, thicker copy of the coat is enough to cast its shadow
  const sm = new THREE.Mesh(
    geo(Math.floor(n * T.hairShadow[0])),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }),
  );
  sm.geometry.userData.detail(false);
  sm.frustumCulled = false;
  sm.castShadow = true;
  sm.layers.set(1);
  sm.customDepthMaterial = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines,
    side: THREE.DoubleSide,
    uniforms: { ...own, ...U, uWidth: { value: T.hairShadow[1] } },
    vertexShader: VERT(true),
    fragmentShader: `
      out vec4 o;
      void main() {
        o = vec4(1.);
      }
    `,
  });
  return { mesh, shadow: sm, uniforms: own, count: n, full: meta.full || n, share: 1 };
}
