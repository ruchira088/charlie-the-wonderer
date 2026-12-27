// The red cable-knit jumper and the plaid fleece from the photos, cut from Charlie's own body shape.
import * as THREE from 'three';
import { charlieLit } from '../lighting.js';
export function makeOutfits(charlie) {
  const src = charlie.skin.geometry,
    p = src.attributes.position,
    n = src.attributes.normal,
    ix = src.index.array,
    map = new Map(),
    pos = [],
    nor = [],
    si = [],
    sw = [],
    idx = [];
  const inside = i => {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const leg = Math.abs(x) > 0.02 && y < 0.135;
    const collarPlane = (y - 0.2255) * 0.814 + (z - 0.1085) * 0.581;
    return (
      z > -0.105 &&
      collarPlane < -0.004 + 0 * x &&
      !(leg && z < 0.02) &&
      y > (z > 0.03 ? 0.098 : 0.121) &&
      !(Math.hypot(x, y - 0.3) < 0.06 && z > 0.1)
    );
  };
  const add = i => {
    if (map.has(i)) return map.get(i);
    const k = pos.length / 3;
    map.set(i, k);
    const g = 0.013 + 0.003 * Math.min(1, Math.max(0, (0.2 - p.getY(i)) / 0.05));
    pos.push(p.getX(i) + n.getX(i) * g, p.getY(i) + n.getY(i) * g, p.getZ(i) + n.getZ(i) * g);
    nor.push(n.getX(i), n.getY(i), n.getZ(i));
    for (let c = 0; c < 4; c++) {
      si.push(src.attributes.skinIndex.array[i * 4 + c]);
      sw.push(src.attributes.skinWeight.array[i * 4 + c]);
    }
    return k;
  };
  for (let i = 0; i < ix.length; i += 3)
    if (inside(ix[i]) && inside(ix[i + 1]) && inside(ix[i + 2])) idx.push(add(ix[i]), add(ix[i + 1]), add(ix[i + 2]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  const vs = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;');
  };
  const bump = h =>
    `
      {
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        float hh = ${h};
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float dt_ = dot(dx, r1);
        normal = normalize(abs(dt_) * normal - sign(dt_) * (dFdx(hh) * r1 + dFdy(hh) * r2));
      }
    `;
  const knit = charlieLit(
    new THREE.MeshStandardMaterial({ color: 0xa3121c, roughness: 0.95, side: THREE.DoubleSide }),
    0.25,
    s => {
      vs(s);
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `
#include <common>
            varying vec3 vR;
            float knitH(vec3 p) {
              float a = atan(p.x, p.y - .185) * .062;
              vec2 q = vec2(a, p.z) * 1.;
              float st = abs(sin(q.x * 900. + sin(q.y * 520.) * .9)) * .55 + .45 * abs(sin(q.y * 640.));
              float c = mod(q.x + .016, .032) - .016;
              float tw = sin(q.y * 170.);
              float cable = max(smoothstep(.0048, .001, abs(c - .0042 * tw)), smoothstep(.0048, .001, abs(c + .0042 * tw)));
              return st * .0009 + cable * .0032;
            }
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>\n${bump('knitH(vR)')}\ndiffuseColor.rgb*=.55+190.*knitH(vR)*.9;`,
        );
    },
  );
  const plaid = charlieLit(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }),
    0.2,
    s => {
      vs(s);
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `
#include <common>
            varying vec3 vR;
            vec3 band(float i) {
              i = mod(i, 5.);
              return i < 1.   ? vec3(.80, .17, .035)
                     : i < 2. ? vec3(.80, .72, .62)
                     : i < 3. ? vec3(.022, .040, .16)
                     : i < 4. ? vec3(.20, .31, .52)
                              : vec3(.23, .055, .045);
            }
          `,
        )
        .replace(
          '#include <color_fragment>',
          `
#include <color_fragment>
            {
              vec2 q = vec2(atan(vR.x, vR.y - .185) * .066 + .2, vR.z + .3) / .0235;
              float tw = step(.5, fract((q.x + q.y) * 7.));
              vec3 a = band(floor(q.x)), b = band(floor(q.y) + 2.);
              diffuseColor.rgb = mix(mix(a, b, .5), mix(a, b, tw), .55) * .95;
            }
          `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>\n${bump('.0005*sin((vR.x+vR.z)*1900.)*sin(vR.y*1700.)')}`,
        );
    },
  );
  const mesh = new THREE.SkinnedMesh(g, knit);
  mesh.bindMode = 'detached';
  mesh.bind(charlie.skin.skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  charlie.scene.add(mesh);
  return i => {
    mesh.visible = i > 0;
    mesh.material = i === 2 ? plaid : knit;
    charlie.fur.uniforms.uCoat.value = i > 0 ? 1 : 0;
  };
}
