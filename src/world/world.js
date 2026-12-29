// Turns the house description plus baked light into renderable meshes.
import SOLIDS from './solids.js';
import { effects, response } from './life.js';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { buildHouse, bedHeight, PLAN } from './house.js';
import { Doors } from './doors.js';
import { MATS, ROUGH } from './materials.js';
import { loadProps, stones, trees } from './props.js';
import { packAtlas, AW, PROBE, SUN } from './atlas.js';
import { U, NO_IBL_DIFFUSE, HAZE, VARY, CUT, CUT_PARS } from '../lighting.js';
import { T as TIER, folder } from '../tier.js';

export const OUT = new Set([
  'brick',
  'render',
  'renderDark',
  'frame',
  'gutter',
  'roof',
  'garage',
  'aggregate',
  'pebbles',
  'turf',
  'concrete',
  'asphalt',
  'parkgrass',
  'kerb',
  'fence',
  'slateOut',
  'leaf',
  'tree',
  'trunk',
  'doorwood',
  'tileroof',
  'tileroofdark',
  'tileroofbrown',
  'tileroofridge',
  'tileroofdarkridge',
  'tileroofbrownridge',
  'brickcream',
  'brickgrey',
  'brickred',
  'renderwhite',
  'rendersand',
  'eave',
  'paling',
  'framewhite',
  'garagewhite',
  'garagedark',
  'pane',
  'paneblind',
  'galv',
  'binbody',
  'bingreen',
  'binyellow',
]);

/** structure and ground never dissolve in front of Charlie; the camera keeps out of them instead */
export const SOLID = new Set([
  'wall',
  'ceiling',
  'tile',
  'slate',
  'oak',
  'slateOut',
  'brick',
  'render',
  'renderDark',
  'roof',
  'aggregate',
  'pebbles',
  'turf',
  'concrete',
  'asphalt',
  'parkgrass',
  'kerb',
  'soil',
  'mat',
  'waves',
]);
/** rooms with their own reflections: x0 y0 z0 x1 y1 z1, where the capture stands, its size */
export const ROOMS = [
  [-4.35, 0, -10.15, 5.4, 2.7, -3.5, 0.6, -5.6, 256],
  [-4.35, 0, -3.6, -3.2, 2.7, -1.2, -3.8, -2.4],
  [1.55, 0, -3.5, 5.4, 2.7, -1.65, 3.4, -2.5],
  [-3.15, 0, -2.75, -1.35, 2.7, -1.45, -2.2, -2.1],
  [-1.15, 0, -2.75, 0.05, 2.7, -1.45, -0.5, -2],
  [-1.15, 0, -1.25, 0.05, 2.7, 0.25, -0.5, -0.5],
  [1.5, 0, -1.5, 5.4, 2.7, 3, 3.5, 0.7],
  [1.5, 0, 3, 5.4, 2.7, 7.2, 3.4, 5],
  [-1.5, 0, 0.3, 1.5, 2.7, 7, 0.7, 5.6],
  [-7.2, 0, -0.55, -1.9, 2.7, 5.7, -4.6, 2.6],
  [-4.35, 3, -6.95, -1.45, 5.55, -4.25, -3, -5.5, 512],
  [3.4, 3, -1.45, 5.45, 5.55, 2.9, 4.3, 0.7, 512],
  [-4.35, 3, -4, 1.4, 5.55, -0.6, -1.5, -2.2],
  [-1.5, 3, -0.7, 1.4, 5.55, 6.5, 0.6, 0],
  [0.6, 3, -10.2, 4, 5.55, -7.1, 2.3, -8.7],
  [-2.85, 3, -10.2, 0.45, 5.55, -7.1, -1.2, -8.6],
  [-4.35, 3, -10.2, -3, 5.55, -7.1, -3.7, -8.6],
  [4.1, 3, -10.2, 5.45, 5.55, -7.1, 4.8, -8.6],
  [1.9, 3, -7, 5.45, 5.55, -4.1, 3.7, -5.5],
  [1.3, 3, -3.9, 5.45, 5.55, -1.45, 3.2, -2.7],
  [-0.1, 3, 2.9, 5.45, 5.55, 7.2, 2.9, 5],
];
export const OCC_GLSL = /* glsl */ `
  uniform vec4 uOcc[8];
  float charlieAO(vec3 p, vec3 n) {
    vec3 c = uOcc[0].xyz - p;
    if (dot(c, c) > 2.5) return 1.;
    float a = 1.;
    for (int i = 0; i < 8; i++) {
      vec3 d = uOcc[i].xyz - p;
      float l2 = max(dot(d, d), 1e-5), l = sqrt(l2), r = uOcc[i].w;
      float nl = dot(n, d) / l;
      a *= 1. - clamp(nl * .8 + .2, 0., 1.) * min(r * r / l2, 1.) * .85;
    }
    return a;
  }
`;

/** beyond the live shadow map, sunlight falls back to what the bake saw */
const SUN_CHUNK =
  'float sunSeen=1.;\n' +
  THREE.ShaderChunk.lights_fragment_begin.replace(
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
    `
      {
        vec3 sc = abs(vDirectionalShadowCoord[i].xyz - .5);
        sunSeen = mix(1., gL.a, smoothstep(.44, .49, max(sc.x, sc.y)));
        directLight.color *= sunSeen;
      }
      directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]`,
  );
if (!SUN_CHUNK.includes('directLight.color *= sunSeen;'))
  console.warn('indoor sun trimming is off: its search text no longer matches');
if (!SUN_CHUNK.includes('gL.a')) console.warn('three.js changed its shadow code: baked sun fallback is off');

/** pile fabrics are drawn as stacked shells, each keeping only the strands that reach that height */
const SHELLS = TIER.shells;
function fuzz(s, d) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vT; varying vec2 vF;')
    .replace(
      '#include <begin_vertex>',
      `
#include <begin_vertex>
        {
          float t = (float(gl_InstanceID) + 1.) / ${SHELLS}.;
          vT = t;
          vF = uv * ${d.s.toFixed(3)};
          vec2 w = vec2(sin(position.x * 31. + position.z * 17.) + sin(position.z * 43. - position.y * 23.),
                        cos(position.z * 29. - position.x * 19.) + sin(position.x * 47. + position.y * 27.));
          vec3 lean = vec3(w.x, -.5 * (1. - normal.y), w.y) * .32;
          transformed += ${d.fuzz.toFixed(4)} * (normal * t + (lean - normal * dot(lean, normal)) * t * t);
        }
      `,
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      `
#include <common>
        varying float vT;
        varying vec2 vF;
        vec3 fh(vec2 p) {
          vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
          return fract(sin(q) * 43758.5453);
        }
      `,
    )
    .replace(
      '#include <map_fragment>',
      `
#include <map_fragment>
        {
          vec2 g = vF / ${d.cell.toFixed(4)};
          float px = max(length(dFdx(g)), length(dFdy(g))), best = 0., tone = 1.;
          vec2 c = floor(g);
          for (int j = -1; j < 2; j++)
            for (int i = -1; i < 2; i++) {
              vec2 k = c + vec2(i, j);
              vec3 h = fh(mod(k, 2048.));
              float H = .45 + .55 * h.z;
              if (vT > H) continue;
              float r = .62 * (1. - .75 * vT / H),
                    e = 1. - smoothstep(r - .12 - px * .5, r + px * .5, length(g - k - .5 - (h.xy - .5) * .7));
              if (e > best) {
                best = e;
                tone = .86 + .28 * h.x;
              }
            }
          float far = smoothstep(.7, 2., px);
          best = mix(best, 1. - smoothstep(.55, 1., vT), far);
          if (best < .5) discard;
          diffuseColor.rgb *= mix(.60, 1.16, pow(vT, .8)) * mix(tone, 1., far);
        }
      `,
    )
    // strands shade themselves: keep the AO pass off them
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=0.;');
}
/** reflections come from the walls of the room, not from infinitely far away */
const BOX = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'envMapRotation * reflectVec',
  'envMapRotation * roomDir( reflectVec )',
);
if (!BOX.includes('roomDir')) console.warn('three.js changed its reflection code: room reflections are off');
function patch(mat, def, kind, env, room) {
  const inside = !OUT.has(mat.name);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, env.u);
    if (room)
      Object.assign(s.uniforms, {
        uB0: { value: room.b0 },
        uB1: { value: room.b1 },
        uBC: { value: room.c },
        uBE: room.e,
      });
    s.uniforms.uSunD = { value: new THREE.Vector3(...SUN.dir) };
    s.uniforms.uSunC = { value: new THREE.Vector3(...SUN.E) };
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWP; ${kind === 'v' ? 'attribute vec4 bake; varying vec4 vBake;' : 'attribute vec2 luv; varying vec2 vL;'}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvWP=position; ${kind === 'v' ? 'vBake=bake;' : 'vL=luv;'}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `
#include <common>
          varying vec3 vWP;
          ${kind === 'v' ? 'varying vec4 vBake;' : 'varying vec2 vL; uniform sampler2D uLM;'} uniform float uEnvK;
          uniform sampler2D uReflect;
          uniform mat4 uReflectM;
          uniform float uReflectY, uReflectOn;
          uniform vec4 uHaze;
          ${CUT_PARS} ${def.vary ? VARY : ''}
              ${room ? 'uniform vec3 uB0,uB1,uBC; uniform float uBE; vec3 roomDir(vec3 d){ vec3 p=clamp(vWP,uB0+.01,uB1-.01), t=max((uB0-p)/d,(uB1-p)/d); return p+d*min(t.x,min(t.y,t.z))-uBC; }' : ''}
              ${OCC_GLSL} vec3 gE;
          vec4 gL;
          uniform vec3 uSunD, uSunC;
        `,
      )
      .replace(
        '#include <lights_fragment_begin>',
        `gL=${kind === 'v' ? 'vBake' : 'texture2D(uLM,vL)'};\n` +
          (inside && kind !== 'v'
            ? SUN_CHUNK.replace(
                'directLight.color *= sunSeen;',
                'sunSeen*=smoothstep(0.,.2,gL.a); directLight.color*=sunSeen;',
              )
            : SUN_CHUNK),
      ) // indoors, no sun where the bake says it never reaches
      .replace(
        '#include <lights_fragment_maps>',
        NO_IBL_DIFFUSE +
          `
            {
              vec3 wn = normalize((vec4(geometryNormal, 0.) * viewMatrix).xyz);
              gE = gL.rgb;
              ${def.leafy ? 'gE+=gL.rgb*.25+uSunC*sunSeen*max(dot(-wn,uSunD),0.)*.45;' : ''} float ao = charlieAO(vWP, wn);
              gE *= ao;
              irradiance += gE;
              float k = ${room ? (def.metal > 0.9 && def.rough < 0.05 ? '1.' : 'clamp(dot(gE,vec3(.3333))/uBE,.25,1.15)') : 'dot(gE,vec3(.3333))*uEnvK'};
              radiance *= k;
#ifdef USE_CLEARCOAT
              clearcoatRadiance *= k;
#endif
              ${def.floor ? 'radiance*=(uReflectOn>.5&&abs(vWP.y-uReflectY)<.02)?0.:.6;' : ''}
            }
          `,
      )
      .replace(
        '#include <opaque_fragment>',
        (def.floor
          ? `
            if (uReflectOn > .5 && abs(vWP.y - uReflectY) < .02) {
              vec4 rc = uReflectM * vec4(vWP, 1.);
              vec2 ruv = rc.xy / rc.w;
              vec3 vn = normalize(normal), vv = normalize(vViewPosition);
              vec3 wn = (vec4(vn, 0.) * viewMatrix).xyz;
              ruv += wn.xz * .035;
              float ro = roughnessFactor;
              vec3 rf = vec3(0.);
              float w = 0.;
              vec2 tx = vec2(.0035, .005) * (ro * 2.6);
              for (int i = -1; i < 2; i++)
                for (int j = -1; j < 2; j++) {
                  rf += textureLod(uReflect, clamp(ruv + vec2(i, j) * tx, .001, .999), 1.6 + ro * 2.).rgb;
                  w += 1.;
                }
              rf /= w;
              float f = .04 + .80 * pow(1. - clamp(dot(vv, vn), 0., 1.), 4.2);
              outgoingLight += rf * f * (1. - ro * .55);
            }
          `
          : '') + '\n#include <opaque_fragment>',
      );
    if (room) s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', BOX);
    if (!SOLID.has(mat.name))
      s.fragmentShader = s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n' + CUT,
      );
    if (!inside)
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', HAZE + '#include <opaque_fragment>');
    if (def.vary)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `
#include <map_fragment>
          {
            float n = vary(vWP.xz + vWP.y * vec2(.7, 1.3));
            vec3 lo = textureLod(map, vMapUv * .29 + vec2(.31, .17), 4.).rgb, av = textureLod(map, vec2(.5), 12.).rgb;
            diffuseColor.rgb *= (1. + n * ${(def.vary * 1.7).toFixed(3)}) * mix(1., clamp(dot(lo, vec3(.33)) / dot(av, vec3(.33)), .5, 1.6), ${Math.min(0.8, def.vary * 1.5).toFixed(3)});
            ${mat.name === 'parkgrass' ? 'diffuseColor.rgb*=mix(vec3(.98,1.02,.80),vec3(.72,.96,.88),smoothstep(-.18,.2,vary(vWP.zx*.6+31.)));' : ''} ${/^brick|^render/.test(mat.name) ? 'diffuseColor.rgb*=mix(.74,1.,smoothstep(-.12,.35,vWP.y+n*.4));' : ''}
          }
        `,
      ); // the last line is splash-back dirt at the foot of the walls
    if (def.tint)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `
#include <map_fragment>
          {
            vec3 h = fract(sin(floor(vMapUv.x) * vec3(12.9898, 78.233, 37.719) + 1.) * 43758.5453) - .5;
            diffuseColor.rgb *=
                (1. + h.x * ${def.tint.toFixed(2)}) * (1. + h.y * ${(def.tint * 0.7).toFixed(3)} * vec3(1., .15, -.9));  // no two leaves are quite the same green
            ${def.tint > 0.2 ? 'if(!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),.22)*1.22;' : ''}
          }
        `,
      ); // paler underneath
    if (mat.userData.fuzz) fuzz(s, def);
    const mode = response(mat.name, def);
    const shared =
      (mode ? '#define ' + mode + '\n' : '') +
      'uniform vec4 contact,household,daylight,looseA,looseB; uniform float uTime;\n' +
      effects;
    if (mode)
      s.vertexShader =
        shared +
        s.vertexShader.replace(
          '#include <project_vertex>',
          'transformed=reactAt(transformed,uv,contact,household,uTime);\n#include <project_vertex>',
        );
    s.fragmentShader =
      shared +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight *= mix(vec3(.54,.65,1.),vec3(1.),daylight.x) * mix(vec3(1.),vec3(1.25,.87,.63),daylight.y);
      outgoingLight += roomGlow(vWP,diffuseColor.rgb,daylight,household,uTime);
      ${def.floor ? 'outgoingLight*=softShadow(vWP,looseA,looseB);' : ''}
      #include <opaque_fragment>`,
      );
    if (mode === 'PAVEMENT')
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.18,daylight.z); diffuseColor.rgb*=1.-.3*daylight.z;',
      );
    if (def.sheen)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight+=diffuseColor.rgb*gE*.16*pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),3.);\n#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () =>
    [
      kind,
      inside,
      SOLID.has(mat.name),
      !!room && 1 + (def.metal > 0.9 && def.rough < 0.05),
      def.vary ? def.vary + mat.name : '',
      response(mat.name, def),
      !!def.floor,
      !!def.sheen,
      !!def.leafy,
      def.tint || 0,
      mat.userData.fuzz ? mat.name : '',
    ].join();
}

export async function loadWorld(scene, renderer, progress = () => {}) {
  const tl = new THREE.TextureLoader(),
    T = {},
    wait = [];
  const tex = (n, srgb) =>
    (T[n] ??= (() => {
      const t = new THREE.Texture();
      wait.push(
        tl.loadAsync(folder(TIER.base + 'tex') + n).then(x => {
          t.image = x.image;
          t.needsUpdate = true;
        }),
      );
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = TIER.aniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })());
  const bin = f => fetch(folder('bake') + f).then(r => r.arrayBuffer());
  const [lm, vb, pb, meta, sky, seen] = await Promise.all([
    bin('lightmap.bin'),
    bin('verts.bin'),
    bin('probes.bin'),
    fetch(folder('bake') + 'meta.json').then(r => r.json()),
    new HDRLoader().loadAsync(folder(TIER.base + 'tex') + 'sky.hdr'),
    bin('near.bin').catch(() => null),
  ]);
  progress(0.5);

  // sky, turned so its sun sits where the baked sun is
  sky.mapping = THREE.EquirectangularReflectionMapping;
  {
    const { width: w, height: h, data } = sky.image;
    let best = 0,
      bi = 0;
    for (let i = 0; i < w * h; i++) {
      const v = data[i * 4] + data[i * 4 + 1];
      if (v > best) {
        best = v;
        bi = i;
      }
    }
    const u = ((bi % w) + 0.5) / w,
      az = (u - 0.5) * Math.PI * 2,
      want = Math.atan2(SUN.dir[2], SUN.dir[0]);
    scene.backgroundRotation.y = scene.environmentRotation.y = az - want;
    const cap = THREE.DataUtils.toHalfFloat(18);
    for (let i = 0; i < data.length; i++) if (i % 4 < 3 && data instanceof Uint16Array && data[i] > cap) data[i] = cap;
    // a camera sees paler, hazier air than this scan: calm the blue, and let the sky fade to a bright horizon
    const { fromHalfFloat: F, toHalfFloat: H } = THREE.DataUtils,
      hz = [0, 0, 0];
    let hn = 0;
    for (let y = (h * 0.455) | 0; y < h * 0.49; y += 2)
      for (let x = 0; x < w; x += 8) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) hz[c] += Math.min(F(data[i + c]), 3);
        hn++;
      }
    const l0 = (hz[0] + hz[1] * 2 + hz[2]) / hn / 4,
      hc = hz.map((v, c) => ((v / hn) * 0.45 + l0 * 0.55) * [0.97, 1.01, 1.08][c] * 1.12);
    for (let y = 0; y < h; y++) {
      const el = (0.5 - (y + 0.5) / h) * Math.PI,
        f = el < 0 ? Math.exp(el / 0.05) : 0.86 * Math.exp(-el / 0.085) + 0.1 * Math.exp(-el / 0.5);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          r = F(data[i]) * 1.16,
          g = F(data[i + 1]) * 1.2,
          b = F(data[i + 2]) * 1.1,
          l = r * 0.25 + g * 0.6 + b * 0.15,
          k = 0.16;
        data[i] = H((r + (l - r) * k) * (1 - f) + hc[0] * f);
        data[i + 1] = H((g + (l - g) * k + 0.03 * l) * (1 - f) + hc[1] * f);
        data[i + 2] = H((b + (l - b) * k) * (1 - f) + hc[2] * f);
      }
    }
    U.uHaze.value.set(hc[0] * 1.15, hc[1] * 1.15, hc[2] * 1.15, 0.0042);
    sky.needsUpdate = true;
  }
  scene.background = sky;
  scene.backgroundIntensity = 1.15;
  const pm = new THREE.PMREMGenerator(renderer);
  const skyEnv = pm.fromEquirectangular(sky).texture;
  scene.environment = skyEnv;
  scene.environmentIntensity = 1;

  const B = buildHouse(),
    { rects, H } = packAtlas(B.quads);
  if (meta.quads !== B.quads.length || meta.H !== H) console.warn('Baked light is out of date: run `npm run bake`');
  const LM = new THREE.DataTexture(new Uint16Array(lm), AW, H, THREE.RGBAFormat, THREE.HalfFloatType);
  LM.minFilter = LM.magFilter = THREE.LinearFilter;
  LM.needsUpdate = true;
  const reflectM = new THREE.Matrix4(),
    outEnv = { u: { uLM: { value: LM }, uEnvK: { value: 0.24 }, uReflectM: { value: reflectM } } },
    inEnv = { u: { uLM: { value: LM }, uEnvK: { value: 0.8 }, uReflectM: { value: reflectM } } };
  const mats = {},
    inMats = [],
    rooms = ROOMS.map(([x0, y0, z0, x1, y1, z1, cx, cz, px]) => ({
      b0: new THREE.Vector3(x0, y0, z0),
      b1: new THREE.Vector3(x1, y1, z1),
      c: new THREE.Vector3(cx, y0 + 1.45, cz),
      e: { value: 1 },
      px: (px || 128) * TIER.room,
      big: px > 300,
      mats: [],
    }));
  const roomOf = (x, y, z) => {
      let r = -1,
        best = 0.16;
      rooms.forEach((R, i) => {
        const d = Math.max(R.b0.x - x, x - R.b1.x, R.b0.y - y, y - R.b1.y, R.b0.z - z, z - R.b1.z);
        if (d < best) {
          best = d;
          r = i;
        }
      });
      return r;
    },
    shiny = name => {
      const d = MATS[name];
      return !OUT.has(name) && !d.floor && !d.emit && !d.leafy && (d.rough < 0.5 || d.metal > 0.5);
    };
  const material = (name, kind, shell, ri = -1) =>
    (mats[name + kind + !!shell + ri] ??= (() => {
      const d = MATS[name],
        o = {
          color: new THREE.Color().setRGB(...d.color, THREE.SRGBColorSpace),
          roughness: d.rough,
          metalness: d.metal,
          side: d.ds ? THREE.DoubleSide : THREE.FrontSide,
        };
      if (Math.max(...d.color) > 1) o.color = new THREE.Color(...d.color.map(x => x ** 2.2));
      if (d.tex) {
        o.map = tex(d.tex + '.jpg', true);
        if (d.n) {
          o.normalMap = tex(d.tex + '_n.jpg');
          o.normalScale = new THREE.Vector2(d.n, d.n);
        }
        if (ROUGH.has(d.tex)) o.roughnessMap = tex(d.tex + '_r.jpg');
      }
      if (d.emit) {
        o.emissive = new THREE.Color(...d.emit);
        o.emissiveIntensity = d.e;
        if (d.emitMap) o.emissiveMap = o.map;
      }
      const m = d.coat
        ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 0.2, clearcoatRoughness: 0.25 })
        : new THREE.MeshStandardMaterial(o);
      m.name = name;
      m.userData.fuzz = shell;
      if (shell) m.normalMap = null;
      const out = OUT.has(name);
      patch(m, d, kind, out ? outEnv : inEnv, rooms[ri]);
      if (ri >= 0) rooms[ri].mats.push(m);
      else if (!out) inMats.push(m);
      m.envMap = skyEnv;
      m.envMapRotation = scene.environmentRotation;
      return m;
    })());

  const group = new THREE.Group(),
    by = {};
  scene.add(group);
  B.quads.forEach((q, i) => {
    const c = q.o.map((v, k) => v + (q.u[k] + q.v[k]) / 2 + q.n[k] * 0.03);
    (by[q.mat + '|' + (shiny(q.mat) ? roomOf(...c) : -1)] ??= []).push(i);
  });
  for (const key in by) {
    const [name, ri] = key.split('|');
    const n = by[key].length,
      P = new Float32Array(n * 12),
      N = new Float32Array(n * 12),
      UV = new Float32Array(n * 8),
      L = new Float32Array(n * 8),
      I = new Uint32Array(n * 6),
      s = MATS[name].s;
    by[key].forEach((qi, k) => {
      const q = B.quads[qi],
        r = rects[qi],
        ax = q.n[0] ? [2, 1] : q.n[1] ? [0, 2] : [0, 1],
        sg = q.n[0] ? -q.n[0] : q.n[2] || 1;
      const wide = Math.hypot(...q.u),
        tall = Math.hypot(...q.v),
        grain = /timber|wenge/.test(name),
        art = name === 'art';
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].forEach(([a, b], j) => {
        const p = q.o.map((x, c) => x + q.u[c] * a + q.v[c] * b);
        P.set(p, (k * 4 + j) * 3);
        N.set(q.n, (k * 4 + j) * 3);
        let u = (p[ax[0]] / s) * sg,
          v = q.shadeTop !== undefined ? (p[1] - q.shadeTop) / s : (q.n[1] ? -p[ax[1]] : p[ax[1]]) / s;
        if (grain) {
          const lu = (a * wide) / s,
            lv = (b * tall) / s,
            long = wide >= tall;
          const [x, y] = long ? [lu, lv] : [lv, lu];
          u = x + qi * 0.37;
          v = y + qi * 0.61;
        }
        if (art) {
          u = a * 0.5 + (qi % 2) * 0.5;
          v = b;
        }
        UV.set([u, v], (k * 4 + j) * 2);
        L.set([(r.x + a * r.w) / AW, (r.y + b * r.h) / H], (k * 4 + j) * 2);
      });
      I.set(
        [0, 1, 2, 0, 2, 3].map(x => x + k * 4),
        k * 6,
      );
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setAttribute('luv', new THREE.BufferAttribute(L, 2));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, material(name, 'q', false, +ri));
    m.castShadow = m.receiveShadow = true;
    m.name = name;
    m.matrixAutoUpdate = false;
    m.userData.floor = !!MATS[name].floor;
    group.add(m);
  }
  // curved pieces
  const half = new Uint16Array(vb),
    groups = {},
    ctr = new THREE.Vector3();
  let off = 0;
  for (const m of B.meshes) {
    m.off = off;
    off += m.geo.attributes.position.count;
    m.geo.computeBoundingBox();
    m.geo.boundingBox.getCenter(ctr);
    const zone =
      ctr.y > 2.9
        ? ctr.z < -2
          ? 'ub'
          : 'uf'
        : ctr.z < -9.2 || ctr.z > 7.1 || ctr.x < -8
          ? 'out' + (ctr.z > 0)
          : ctr.z < -3
            ? 'b' + (ctr.x > 0.2)
            : 'f' + (ctr.x > 0);
    (groups[m.mat + '|' + zone + '|' + (shiny(m.mat) ? roomOf(ctr.x, ctr.y, ctr.z) : -1)] ??= []).push(m);
  } // by area, so rooms out of view are skipped
  for (const id in groups) {
    const [name, zone, ri] = id.split('|'),
      list = groups[id],
      nv = list.reduce((a, m) => a + m.geo.attributes.position.count, 0),
      P = new Float32Array(nv * 3),
      N = new Float32Array(nv * 3),
      UV = new Float32Array(nv * 2),
      K = new Float32Array(nv * 4),
      I = new Uint32Array(list.reduce((a, m) => a + (m.geo.index?.count ?? m.geo.attributes.position.count), 0));
    let o = 0,
      w = 0;
    const s = MATS[name].s;
    for (const m of list) {
      const a = m.geo.attributes,
        n = a.position.count;
      P.set(a.position.array, o * 3);
      N.set(a.normal.array, o * 3);
      if (a.uv) for (let i = 0; i < n * 2; i++) UV[o * 2 + i] = a.uv.array[i] / s;
      for (let i = 0; i < n * 4; i++) K[o * 4 + i] = THREE.DataUtils.fromHalfFloat(half[m.off * 4 + i]);
      const ix = m.geo.index?.array;
      for (let i = 0; i < (ix ? ix.length : n); i++) I[w++] = (ix ? ix[i] : i) + o;
      o += n;
      m.geo.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setAttribute('bake', new THREE.BufferAttribute(K, 4));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(g, material(name, 'v', false, +ri));
    m.userData.zone = zone;
    m.castShadow = !MATS[name].emit;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.name = name;
    group.add(m);
    if (MATS[name].fuzz) {
      const f = new THREE.InstancedBufferGeometry();
      f.index = g.index;
      for (const k of ['position', 'normal', 'uv', 'bake']) f.setAttribute(k, g.attributes[k]);
      f.instanceCount = SHELLS;
      f.boundingSphere = (g.computeBoundingSphere(), g.boundingSphere);
      const h = new THREE.Mesh(f, material(name, 'v', true));
      h.receiveShadow = true;
      h.matrixAutoUpdate = false;
      h.name = name + ' pile';
      h.userData.pile = true;
      h.userData.zone = zone;
      group.add(h);
    }
  }
  // glass
  {
    const sets = {};
    for (const g of B.glass) {
      const pos = [],
        Q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      if (g.stair) {
        const [x, y0, z0, , y1, z1] = g.stair;
        Q([x, y0, z0], [x, y1, z1], [x, y1 + 0.92, z1], [x, y0 + 0.92, z0]);
      } else {
        const [x0, y0, z0, x1, y1, z1] = g.b;
        Q([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]);
      }
      const r = g.stair ? -1 : roomOf((g.b[0] + g.b[3]) / 2, (g.b[1] + g.b[4]) / 2, (g.b[2] + g.b[5]) / 2);
      (sets[r >= 0 && rooms[r].big ? r : -1] ??= []).push(...pos);
    }
    for (const r in sets) {
      const g = new THREE.BufferGeometry(),
        wet = r >= 0;
      g.setAttribute('position', new THREE.Float32BufferAttribute(sets[r], 3));
      g.computeVertexNormals();
      const mt = new THREE.MeshStandardMaterial({
        color: wet ? 0x202524 : 0x9fb3ad,
        roughness: 0.03,
        metalness: 0,
        transparent: true,
        opacity: wet ? 0.14 : 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
        envMap: skyEnv,
        envMapIntensity: 0.5,
      });
      // Sliding beads of water on the external panes, never on the stair glass.
      mt.onBeforeCompile = s => {
        Object.assign(s.uniforms, U);
        s.vertexShader =
          'varying vec3 panePoint;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanePoint=position;');
        s.fragmentShader =
          'varying vec3 panePoint;uniform vec4 daylight; uniform float uTime;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          if(daylight.z>.01 && (abs(panePoint.x)>4.3 || panePoint.z>6.3 || panePoint.z< -9.)){
            vec2 cell=vec2((panePoint.x+panePoint.z)*26.,panePoint.y*15.);
            float a=fract(sin(floor(cell.x)*91.3)*4392.);
            cell.y+=uTime*(.5+a)+a*32.;
            float bead=1.-smoothstep(.045,.13,length(fract(cell)-vec2(.24+.53*a,.5)));
            diffuseColor.a+=bead*.24;outgoingLight+=vec3(.22,.29,.35)*bead;
          }
          #include <opaque_fragment>`,
          );
      };
      if (wet) rooms[r].mats.push(mt);
      const gm = new THREE.Mesh(g, mt);
      gm.renderOrder = 5;
      group.add(gm);
    }
  }

  // ---------- probes ----------
  const probes = new Float32Array(pb),
    { x0, z0, step, nx, nz, ys } = PROBE,
    acc = new Float64Array(18);
  function ambient(p, out) {
    acc.fill(0);
    let W = 0;
    const fx = (p.x - x0) / step,
      fz = (p.z - z0) / step,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      fl = p.y > 2.4 ? 2 : 0,
      ty = THREE.MathUtils.clamp((p.y - ys[fl]) / (ys[fl + 1] - ys[fl]), 0, 1);
    for (let r = 0; r < 2 && W < 0.02; r++)
      for (let j = -r; j < 2 + r; j++)
        for (let i = -r; i < 2 + r; i++)
          for (let k = 0; k < 2; k++) {
            const X = ix + i,
              Z = iz + j;
            if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue;
            const o = (X + nx * (Z + nz * (fl + k))) * 19;
            if (!probes[o + 18]) continue;
            const w = Math.max(0.001, 1 - Math.abs(fx - X)) * Math.max(0.001, 1 - Math.abs(fz - Z)) * (k ? ty : 1 - ty);
            W += w;
            for (let c = 0; c < 18; c++) acc[c] += probes[o + c] * w;
          }
    if (W > 0) for (let a = 0; a < 6; a++) out[a].set(acc[a * 3] / W, acc[a * 3 + 1] / W, acc[a * 3 + 2] / W);
    return W > 0;
  }

  // ---------- collision ----------
  if (!/[?&]nosolids/.test(globalThis.location?.search || ''))
    for (const s of SOLIDS) B.collide(...s.map(v => v / 1000), 'solid');
  const cols = B.colliders,
    doors = new Doors(B.doors, scene, tex, cols, ambient);
  inMats.push(...doors.indoor);
  await Promise.all(wait);
  progress(0.85);
  /** highest walkable surface under (x,z) that can be stepped onto from height y */
  function ground(x, z, y, r = 0, step = 0.235) {
    let g = -5;
    for (const c of cols)
      if (
        x > c.x0 - r &&
        x < c.x1 + r &&
        z > c.z0 - r &&
        z < c.z1 + r &&
        c.y1 <= y + (c.tag === 'solid' ? Math.min(step, 0.04) : step) &&
        c.y1 > g
      )
        g = c.y1;
    for (const b of B.beds) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d >= 0.43 || y > 1) continue;
      const h = bedHeight(d);
      if (h > g && h <= y + step) g = h;
    }
    g = Math.max(g, base(x, z, y));
    const f = folds(x, z, g);
    return f > 0 && g + f <= y + step + 0.1 ? g + f : g;
  }
  // rumpled bedding and throws: how far the cloth stands above what it lies on, so Charlie rests on the folds and not
  // inside them
  const FS = 0.05,
    cloth = new Map(),
    fk = (i, j, u) => (i + 400) * 4096 + (j + 400) * 2 + u;
  for (const m of B.meshes)
    if (m.geo.userData.cloth) {
      const p = m.geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i),
          k = fk(Math.floor(p.getX(i) / FS), Math.floor(p.getZ(i) / FS), y > 2.8 ? 1 : 0);
        if (y > (y > 2.8 ? 3.35 : 0.35) && y > (cloth.get(k) ?? -9)) cloth.set(k, y);
      }
    }
  function folds(x, z, g) {
    const up = g > 2.8 ? 1 : 0,
      h = g - up * 3;
    if (h < 0.3 || h > 0.9) return 0;
    const u = x / FS - 0.5,
      v = z / FS - 0.5,
      i0 = Math.floor(u),
      j0 = Math.floor(v);
    let s = 0,
      w = 0;
    for (let i = -1; i < 3; i++)
      for (let j = -1; j < 3; j++) {
        const d = Math.hypot(u - i0 - i, v - j0 - j),
          k = Math.max(0, 1 - d / 2.2),
          y = cloth.get(fk(i0 + i, j0 + j, up));
        w += k;
        if (y !== undefined) s += k * Math.min(0.24, Math.max(0, y - g));
      }
    return w ? (s / w) * 0.95 : 0;
  }
  /**
   * the staircase as a smooth slope for the body; the paws still find the treads. undefined away from it, or
   * underneath
   */
  function ramp(x, z, y) {
    const s = B.stair;
    if (x < s.x0 || x > s.x1 || z > s.zs + s.run / 2 || z < s.ze) return;
    const h = Math.min(s.top, s.y + s.rise * ((s.zs - z) / s.run + 0.5));
    return y > h - 0.45 ? h : undefined;
  }
  /** how high he can jump before the underside of the stairs stops him */
  function headroom(x, z, y) {
    const s = B.stair;
    if (x < s.x0 - 0.1 || x > s.x1 + 0.1 || z > s.zs || z < s.ze) return Infinity;
    const h = s.y + (s.rise * (s.zs - z)) / s.run;
    return y < h - 0.45 ? Math.max(0, h - 0.62) : Infinity;
  }
  const inR = (x, z, a, b, c, d) => x > a && x < c && z > b && z < d,
    { gx, gz, ux, uz } = PLAN;
  function base(x, z, y) {
    if (
      y > 2.6 &&
      (inR(x, z, ux(93), uz(20), ux(1370), uz(1268)) ||
        inR(x, z, ux(634), uz(1268), ux(1370), uz(2243)) ||
        inR(x, z, ux(441), uz(1268), ux(640), uz(1427)))
    )
      return 3;
    if (inR(x, z, gx(76), gz(1255), gx(686), gz(1910))) return 0;
    if (
      (inR(x, z, gx(379), gz(222), gx(1444), gz(2023)) && !inR(x, z, gx(900), gz(200), gx(1444), gz(338))) ||
      inR(x, z, gx(301), gz(597), gx(379), gz(1250)) ||
      inR(x, z, gx(1005), gz(2000), gx(1444), gz(2081))
    )
      return 0;
    if (inR(x, z, gx(700), gz(2020), gx(995), gz(2145))) return -0.02;
    if (inR(x, z, gx(857), -12.95, gx(1444), gz(345))) return -0.09;
    return -0.12;
  }
  function collide(p, y, r, h = 0.26, step = 0.235) {
    let hit = false;
    for (let it = 0; it < 3; it++)
      for (const c of cols) {
        if (
          c.y1 <= y + (c.tag === 'stair' ? step * 2 : c.tag === 'solid' ? Math.min(step, 0.04) : step) ||
          c.y0 >= y + h
        )
          continue;
        const qx = THREE.MathUtils.clamp(p.x, c.x0, c.x1),
          qz = THREE.MathUtils.clamp(p.z, c.z0, c.z1),
          dx = p.x - qx,
          dz = p.z - qz,
          d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2),
            k = (r - d) / d;
          p.x += dx * k;
          p.z += dz * k;
        } else {
          const e = [p.x - c.x0 + r, c.x1 - p.x + r, p.z - c.z0 + r, c.z1 - p.z + r],
            m = Math.min(...e);
          m === e[0] ? (p.x -= m) : m === e[1] ? (p.x += m) : m === e[2] ? (p.z -= m) : (p.z += m);
        }
      }
    return doors.collide(p, y, r, h, step) || hit;
  }
  /** distance along a ray to the first solid thing, for keeping the camera out of walls */
  function cast(o, d, max, pad = 0, tall = 0) {
    let t = max;
    for (const c of cols) {
      if (c.tag === 'stair' || c.tag === 'solid' || (c.y1 < 0.3 && c.y1 > -0.2) || c.y1 - c.y0 < tall) continue;
      let a = 0,
        b = t;
      for (const [k, lo, hi] of [
        ['x', c.x0 - pad, c.x1 + pad],
        ['y', c.y0 - pad, c.y1 + pad],
        ['z', c.z0 - pad, c.z1 + pad],
      ]) {
        if (Math.abs(d[k]) < 1e-7) {
          if (o[k] < lo || o[k] > hi) {
            a = 1;
            b = 0;
            break;
          }
          continue;
        }
        let u = (lo - o[k]) / d[k],
          v = (hi - o[k]) / d[k];
        if (u > v) [u, v] = [v, u];
        a = Math.max(a, u);
        b = Math.min(b, v);
        if (a > b) break;
      }
      if (a <= b && a > 0 && a < t) t = a;
    }
    return doors.cast(o, d, t);
  }
  /** is there something visible in this 8 cm cell? The map is made by tools/solids.mjs */
  const near8 = seen && new Uint8Array(seen),
    cell = (i, h, k, up) => {
      if (i < 0 || k < 0 || h < 0 || i >= 183 || k >= 370 || h >= 33) return 0;
      const n = ((up * 370 + k) * 183 + i) * 33 + h;
      return (near8[n >> 3] >> (n & 7)) & 1;
    };
  /** would a camera at p be touching or inside something? */
  function buried(p, r = 0.05) {
    for (const c of cols)
      if (
        c.tag !== 'stair' &&
        c.tag !== 'solid' &&
        c.tag !== 'rail' &&
        p.x > c.x0 - 0.02 &&
        p.x < c.x1 + 0.02 &&
        p.z > c.z0 - 0.02 &&
        p.z < c.z1 + 0.02 &&
        p.y > c.y0 - 0.02 &&
        p.y < c.y1 + 0.02
      )
        return true;
    if (!near8) return false;
    const up = p.y > 2.8 ? 1 : 0,
      x = (p.x + 7.6) / 0.08,
      y = (p.y - up * 3 - 0.04) / 0.08,
      z = (p.z + 16.6) / 0.08,
      R = r / 0.08;
    for (let i = Math.floor(x - R); i <= x + R; i++)
      for (let k = Math.floor(z - R); k <= z + R; k++)
        for (let h = Math.floor(y - R); h <= y + R; h++) if (cell(i, h, k, up)) return true;
    return false;
  }
  /** how much visible stuff lies between Charlie and the camera, in 8 cm steps */
  function veil(o, d, L) {
    if (!near8) return 0;
    let n = 0;
    for (let t = 0.28; t < L - 0.1; t += 0.08) {
      const y = o.y + d.y * t,
        up = y > 2.8 ? 1 : 0;
      n += cell(
        Math.floor((o.x + d.x * t + 7.6) / 0.08),
        Math.floor((y - up * 3 - 0.04) / 0.08),
        Math.floor((o.z + d.z * t + 16.6) / 0.08),
        up,
      );
    }
    return n;
  }
  const surface = (x, z, y) =>
    Math.abs(y) < 0.06 &&
    ((Math.abs(x - gx(917)) < 0.43 && Math.abs(z - gz(1962)) < 0.25) ||
      (Math.abs(x - gx(470)) < 0.31 && Math.abs(z - gz(905)) < 0.17))
      ? 'mat'
      : y > 2.5
        ? 'wood'
        : y < -0.05
          ? inR(x, z, -7.6, -16.65, 6.55, -13.35) || inR(x, z, gx(1040), gz(2175), 6.95, 12.6)
            ? 'grass'
            : 'stone'
          : 'tile';
  const inside = p =>
    p.y > 2.4 ||
    (p.y > -0.5 &&
      (inR(p.x, p.z, gx(90), gz(1253), gx(684), gz(1897)) ||
        (inR(p.x, p.z, gx(379), gz(222), gx(1444), gz(2023)) && !inR(p.x, p.z, gx(900), -20, 9, gz(345))) ||
        inR(p.x, p.z, gx(301), gz(597), gx(379), gz(1250)) ||
        inR(p.x, p.z, gx(1005), gz(2000), gx(1444), gz(2081))));

  const envs = { sky: skyEnv, wait: inMats },
    props = await loadProps(B.props, scene, renderer, ambient, (o, d, m) => cast(o, d, m), envs),
    pebbles = stones(B.stones, PLAN.yard, ambient, (o, d, m) => cast(o, d, m), scene, skyEnv, TIER.stones),
    wood = trees(B.trees, scene, tex, ambient, (o, d, m) => cast(o, d, m), skyEnv);
  await Promise.all(wait);
  props.push(...wood);
  B.meshes = B.quads = null; // now in the scene: the building blocks can go
  const noMirror = [...props, ...pebbles, ...group.children.filter(m => m.userData.pile)];
  /** interior reflections: one capture per room for everything shiny, and the living area's for the rest */
  async function captureInterior(tick) {
    const rt = new THREE.WebGLCubeRenderTarget(256 * TIER.room, { type: THREE.HalfFloatType, generateMipmaps: true }),
      cc = new THREE.CubeCamera(0.05, 80, rt);
    cc.position.set(1.2, 1.35, -5.6);
    cc.update(renderer, scene);
    const e = pm.fromCubemap(rt.texture).texture;
    for (const m of inMats) {
      m.envMap = e;
      m.envMapRotation = new THREE.Euler();
      m.needsUpdate = true;
    }
    const A = Array.from({ length: 6 }, () => new THREE.Vector3()),
      au = renderer.shadowMap.autoUpdate;
    for (const m of furniture) m.visible = true;
    for (const d of doors.list) for (const p of d.parts) p.g.visible = true;
    for (const R of rooms)
      for (const m of R.mats) {
        m.envMap = e;
        m.envMapRotation = new THREE.Euler();
      }
    renderer.shadowMap.autoUpdate = false;
    for (const R of rooms)
      if (R.mats.length)
        for (let pass = R.big ? 2 : 1; pass--;) {
          // rooms with a big mirror go twice, so what the mirror shows is itself lit by the room
          const t = new THREE.WebGLCubeRenderTarget(R.px, { type: THREE.HalfFloatType, generateMipmaps: true }),
            k = new THREE.CubeCamera(0.05, 60, t);
          k.position.copy(R.c);
          k.update(renderer, scene);
          const q = pm.fromCubemap(t.texture).texture;
          t.dispose();
          if (ambient(R.c, A)) R.e.value = Math.max(0.15, A.reduce((s, v) => s + (v.x + v.y + v.z) / 3, 0) / 6);
          for (const m of R.mats) {
            m.envMap = q;
            m.needsUpdate = true;
          }
          await tick?.(rooms.indexOf(R) / rooms.length);
        }
    renderer.shadowMap.autoUpdate = au;
    rt.dispose();
    pm.dispose();
    return e;
  }
  const furniture = group.children.filter(m => m.userData.zone),
    piles = group.children.filter(m => m.userData.pile),
    outer = props.filter(p => p.userData.far),
    pc = new THREE.Vector3();
  /** skip what can't be seen: strands beyond a few metres, and planting on the far side of the house */
  function cull(me, cam) {
    const up = me.y > 2.4,
      low = me.y < 1 && inside(me); // bedrooms can't be seen from downstairs, nor the back rooms from upstairs
    for (const m of furniture) m.visible = !((low && m.userData.zone[0] === 'u') || (up && m.userData.zone[0] === 'b'));
    for (const d of doors.list)
      if (d.mid.z < -2.5) for (const p of d.parts) p.g.visible = d.fl > 2 ? !low : !(up && d.type !== 'slide');
    for (const m of piles)
      if (m.visible) {
        const s = m.geometry.boundingSphere;
        m.visible = s.center.distanceTo(cam) - s.radius < 3.6;
      }
    const down = me.y < 2 && inside(me),
      out = !inside(me);
    for (const p of outer) {
      if (p.userData.street !== undefined) {
        p.visible = out || (p.userData.street ? me.z > -1 || !down : me.z < 3 || !down);
        continue;
      }
      pc.copy(p.boundingSphere.center);
      p.visible = !(down && (pc.z > 8 ? me.z < 1.5 : pc.z < -14 && me.z > 2));
    }
  }
  return {
    group,
    buried,
    veil,
    big: [LM, sky],
    cull,
    ramp,
    headroom,
    B,
    doors,
    props,
    noMirror,
    ambient,
    ground,
    collide,
    cast,
    surface,
    inside,
    captureInterior,
    reflectM,
    skyEnv,
    sunDir: new THREE.Vector3(...SUN.dir),
    sunE: new THREE.Vector3(...SUN.E),
  };
}
