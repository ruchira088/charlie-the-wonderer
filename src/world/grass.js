// Lawn: a dense carpet of blades around Charlie that parts at his paws, inside a wider and sparser one that carries it
// into the distance.
import * as THREE from 'three';
import { U, VARY } from '../lighting.js';
import { OCC_GLSL } from './world.js';
import { T } from '../tier.js';
export function makeTurf(rects, sunDir, sunCol) {
  const group = new THREE.Group(),
    upd = [];
  for (const [n, cs, wide, inner] of T.grass) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.8, 0.5, 0, 0.8, 0.5, 0, 0, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    g.instanceCount = n * n;
    const u = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...U,
      uC: { value: new THREE.Vector2() },
      uR: { value: rects.map(r => new THREE.Vector4(...r.slice(0, 4))) },
      uK: { value: rects.map(r => new THREE.Vector2(r[4], r[5])) },
      uSunDir: { value: sunDir },
      uSunCol: { value: sunCol },
      uSky: { value: new THREE.Vector3(3.2, 3.6, 4.4) },
    };
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      lights: true,
      side: THREE.DoubleSide,
      uniforms: u,
      vertexShader: `
#include <common>
#include <shadowmap_pars_vertex>
        uniform vec2 uC;
        uniform vec4 uR[${rects.length}];
        uniform vec2 uK[${rects.length}];
        uniform vec4 uOcc[8];
        out vec3 vP;
        out vec3 vN;
        out vec4 vD;
        out vec2 vK;
        vec3 h3(vec2 p) {
          vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
          return fract(sin(q) * 43758.5453);
        }
        void main() {
          int N = ${n};
          float cs = ${cs.toFixed(4)};
          vec2 cell = floor(uC / cs) + vec2(gl_InstanceID % N - N / 2, gl_InstanceID / N - N / 2);
          vec3 h = h3(mod(cell, 4096.));
          vec2 p = (cell + h.xy) * cs;
          float k = 0., uY = -.12, wild = 0.;
          for (int i = 0; i < ${rects.length}; i++)
            if (p.x > uR[i].x && p.y > uR[i].y && p.x < uR[i].z && p.y < uR[i].w) {
              k = 1.;
              uY = uK[i].x;
              wild = uK[i].y;
            }
          if (k < .5) {
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float dd = length(p - uC);
          float d = length(p - uC) / (float(N) * .5 * cs);
          k *= 1. - smoothstep(${inner ? '.45' : '.55'}, 1., d - .10 * h.y);
          ${inner ? 'k*=smoothstep(1.3,2.5,dd+h.x*.5);' : ''} float ht = (.017 + .013 * h.z) * k * (1. + wild * (.25 + 1.1 * h.y * h.y));
          float press = 1.;
          for (int i = 4; i < 8; i++) {
            vec3 o = uOcc[i].xyz;
            press = min(press, smoothstep(.012, .032, length(o.xz - p) + max(0., o.y - uY - .03) * 3.));
          }
          ht *= mix(.2, 1., press);
          float a = h.x * 6.283, t = position.y;
          vec3 s = vec3(cos(a), 0., sin(a)), b = vec3(-s.z, 0., s.x);
          vec3 P = vec3(p.x, uY, p.y) + s * position.x * ${wide.toFixed(4)} * (1. + d * 1.5) * k * (1. + .35 * wild) +
                   vec3(0., ht * t, 0.) + b * ht * t * t * (.35 + .9 * h.y);
          vN = normalize(b * (.5) + vec3(0., .9, 0.));
          vP = P;
          vD = vec4(h, t);
          vK = vec2(wild, d);
          vec4 wp = vec4(P, 1.);
          gl_Position = projectionMatrix * viewMatrix * wp;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * wp;
#endif
        }
      `,
      fragmentShader: `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
        ${OCC_GLSL} ${VARY} uniform vec3 uSunDir, uSunCol, uSky;
        in vec3 vP;
        in vec3 vN;
        in vec4 vD;
        in vec2 vK;
        out vec4 oc;
#define gl_FragColor oc
        void main() {
          vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
          if (!gl_FrontFacing) N.xz *= -1.;
          vec3 al = mix(vec3(.030, .062, .016), vec3(.105, .158, .046), vD.z);
          al = mix(al, vec3(.17, .17, .075), step(.90, vD.x));
          al = mix(al, mix(vec3(.042, .066, .018), vec3(.135, .172, .056), vD.z), vK.x);
          al = mix(al, vec3(.30, .255, .13), vK.x * step(.88, vD.y));
          float vv = vary(vP.xz);
          al *= 1. + vv * mix(.7, 1.2, vK.x);
          al *= mix(vec3(1.),
                    mix(vec3(1.18, 1.02, .80), vec3(.84, 1., .92), smoothstep(-.18, .2, vary(vP.zx * .6 + 31.))),
                    mix(.45, 1., vK.x));
          float t = vD.w, ao = mix(${inner ? '.66' : '.28'}, 1., t);
          float sh = 1.;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow d = directionalLightShadows[0];
          sh = getShadow(directionalShadowMap[0], d.shadowMapSize, d.shadowIntensity, d.shadowBias, d.shadowRadius,
                         vDirectionalShadowCoord[0]);
#endif
          float tr = pow(max(dot(-V, uSunDir), 0.), 3.) * .7;
          vec3 c = al *
                   (uSky * ao * charlieAO(vP, vec3(0., 1., 0.)) + uSunCol * sh * ao * (max(dot(N, uSunDir), 0.) + tr)) *
                   .3183 * 1.4;
          c += uSunCol * sh * ao * .018 * pow(max(dot(N, normalize(V + uSunDir)), 0.), 24.);
          oc = vec4(c, 0.);  // alpha 0: blades shade themselves, the AO pass leaves them alone
#include <tonemapping_fragment>
#include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    upd.push(p => u.uC.value.set(p.x, p.z));
  }
  return {
    mesh: group,
    update(p, near) {
      for (const f of upd) f(p);
      group.visible = near;
    },
  };
}
