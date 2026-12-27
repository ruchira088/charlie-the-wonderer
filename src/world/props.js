// Scanned objects (CC0, Poly Haven). They are not part of the light bake: each one is lit by the baked probes around it
// plus the live sun.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OCC_GLSL } from './world.js';
import { U, NO_IBL_DIFFUSE, HAZE, CUT, CUT_PARS } from '../lighting.js';
import { SUN } from './atlas.js';
import { growTree, TREE } from './trees.js';
import { T as TIER, folder } from '../tier.js';

const FAR = /othonna|searsia/,
  K1 = /pear|maple|gum/;
export function propMaterial(m, leafy, sway = 0) {
  // sway: metres a tree top moves in the breeze
  if (m.alphaTest || m.transparent) {
    m.transparent = false;
    m.depthWrite = true;
    m.alphaTest = 0.45;
    m.alphaToCoverage = true;
    m.side = THREE.DoubleSide;
  }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.uniforms.uSunD = { value: new THREE.Vector3(...SUN.dir) };
    s.uniforms.uSunC = { value: new THREE.Vector3(...SUN.E) };
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 iUp; attribute vec3 iDn, iSd; varying vec4 vUpL; varying vec3 vDn, vSd, vWP;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvUpL=iUp; vDn=iDn; vSd=iSd; vWP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `
#include <common>
          varying vec4 vUpL;
          varying vec3 vDn, vSd, vWP;
          uniform vec4 uHaze;
          ${CUT_PARS} uniform vec3 uSunD, uSunC;
          ${OCC_GLSL} vec3 amb3(vec3 n) {
            return mix(vSd, n.y > 0. ? vUpL.rgb : vDn, n.y * n.y);
          }
        `,
      )
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
          'vec3 sc=abs(vDirectionalShadowCoord[i].xyz-.5); directLight.color *= max(sc.x,sc.y)>.495?vUpL.w:1.; directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
        ),
      )
      .replace(
        '#include <lights_fragment_maps>',
        NO_IBL_DIFFUSE +
          `
            {
              vec3 wn = normalize((vec4(geometryNormal, 0.) * viewMatrix).xyz), e = amb3(wn);
              e *= charlieAO(vWP, wn);
              irradiance += e;
              radiance *= dot(e, vec3(.333)) * .3;
              ${leafy ? 'vec3 V=normalize(cameraPosition-vWP); irradiance+=amb3(-wn)*.35+directLight.color*max(dot(-wn,uSunD),0.)*.45;' : ''}
            }
          `,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT)
      .replace('#include <opaque_fragment>', HAZE + '#include <opaque_fragment>');
    if (sway) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
        '#include <begin_vertex>',
        `
#include <begin_vertex>
          {
            vec3 q = instanceMatrix[3].xyz;
            float h = position.y / ${sway.toFixed(1)}, g = .6 + .4 * sin(uTime * .43 + q.x * .3);
            transformed.xz += vec2(sin(uTime * 1.1 + q.x), cos(uTime * .83 + q.z)) * h * h * .05 * g * ${sway.toFixed(1)} * .2;
            ${leafy ? 'transformed+=vec3(sin(uTime*3.1+position.y*9.+position.x*6.),.6*sin(uTime*3.7+position.x*8.),cos(uTime*2.7+position.z*9.))*.009*g;' : ''}
          }
        `,
      );
      if (leafy)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
        );
    } // leaves keep the crown's soft shading on both sides
  };
  m.customProgramCacheKey = () => 'prop' + !!leafy + sway;
  return m;
}
/** instanced mesh whose instances each carry the light of the place they stand in */
export function place(geo, mat, list, ambient, cast, scene) {
  const im = new THREE.InstancedMesh(geo, mat, list.length),
    up = new Float32Array(list.length * 4),
    dn = new Float32Array(list.length * 3),
    sd = new Float32Array(list.length * 3),
    A = Array.from({ length: 6 }, () => new THREE.Vector3(3, 3.4, 4)),
    M = new THREE.Matrix4(),
    v = new THREE.Vector3(),
    sun = new THREE.Vector3(...SUN.dir);
  list.forEach((p, i) => {
    M.compose(
      v.set(p.x, p.y, p.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ')),
      Array.isArray(p.s) ? new THREE.Vector3(...p.s) : new THREE.Vector3().setScalar(p.s || 1),
    );
    im.setMatrixAt(i, M);
    if (p.c) im.setColorAt(i, p.c);
    v.y += p.lift ?? 0.15;
    ambient(v, A);
    const k = p.dim ?? 1;
    up.set([A[2].x * k, A[2].y * k, A[2].z * k, cast(v, sun, 30) > 29.9 ? 1 : 0], i * 4);
    dn.set(
      A[3].toArray().map(x => x * k),
      i * 3,
    );
    sd.set(
      [0, 1, 2].map(
        c => ((A[0].getComponent(c) + A[1].getComponent(c) + A[4].getComponent(c) + A[5].getComponent(c)) / 4) * k,
      ),
      i * 3,
    );
  });
  geo = im.geometry = geo.clone();
  geo.setAttribute('iUp', new THREE.InstancedBufferAttribute(up, 4));
  geo.setAttribute('iDn', new THREE.InstancedBufferAttribute(dn, 3));
  geo.setAttribute('iSd', new THREE.InstancedBufferAttribute(sd, 3));
  im.castShadow = im.receiveShadow = true;
  im.computeBoundingSphere();
  scene.add(im);
  return im;
}
export async function loadProps(list, scene, renderer, ambient, cast, envs) {
  const by = {},
    out = [];
  for (const p of list) ((by[p.id] ??= {})[p.pick] ??= []).push(p);
  const loader = new GLTFLoader();
  await Promise.all(
    Object.entries(by).map(async ([id, picks]) => {
      const g = await loader.loadAsync(`${folder(TIER.base + 'props')}${id}/${id}.gltf`),
        seen = new Map();
      g.scene.updateMatrixWorld(true);
      for (const [pick, all] of Object.entries(picks)) {
        const rx = new RegExp(pick),
          parts = [];
        let o = null;
        g.scene.traverse(n => {
          if (!n.isMesh) return;
          let q = n,
            hit = false;
          while (q) {
            if (rx.test(q.name)) hit = q;
            q = q.parent;
          }
          if (!hit) return;
          o ??= new THREE.Vector3().setFromMatrixPosition((hit === true ? n : hit).matrixWorld);
          parts.push(n);
        });
        if (!parts.length) {
          console.warn('prop not found', id, pick);
          continue;
        }
        for (const n of parts) {
          const geo = n.geometry.clone().applyMatrix4(n.matrixWorld);
          geo.translate(-o.x, 0, -o.z);
          const big = geo.index.count > 3e4,
            leafy = n.material.alphaTest > 0 || n.material.transparent;
          for (const inside of [true, false]) {
            const L = all.filter(p => !!p.in === inside);
            if (!L.length) continue;
            const key = n.material.uuid + inside;
            let m = seen.get(key);
            if (!m) {
              m = n.material.clone();
              for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = Math.min(8, TIER.aniso);
              m.envMap = envs.sky;
              if (inside) envs.wait.push(m);
              if (L[0].tint) m.color.set(L[0].tint);
              if (L[0].rough) m.roughness = L[0].rough;
              propMaterial(m, leafy && !/glass|Glass/.test(n.material.name));
              seen.set(key, m);
            }
            for (const set of big ? L.map(p => [p]) : [L]) {
              const im = place(geo, m, set, ambient, cast, scene);
              im.name = id;
              im.userData.far = FAR.test(id);
              if (inside) im.castShadow = false;
              /* the bake already grounds them */ out.push(im);
            }
          }
        }
      }
    }),
  );
  return out;
}
/** trees and hedges: close ones one by one so each can be skipped, distant ones in batches */
export function trees(list, scene, tex, ambient, cast, env) {
  const out = [],
    mats = {},
    sets = {},
    mat = (k, wood) =>
      (mats[k + wood] ??= (() => {
        const T = TREE[k];
        return propMaterial(
          wood
            ? new THREE.MeshStandardMaterial({
                map: tex('bark.jpg', true),
                normalMap: tex('bark_n.jpg'),
                roughness: 0.95,
                color: new THREE.Color(...(T.wood || [0.5, 0.45, 0.4])),
                envMap: env,
              })
            : new THREE.MeshStandardMaterial({
                map: tex(T.tex + '.jpg', true),
                color: new THREE.Color(...T.col),
                vertexColors: true,
                roughness: 0.55,
                side: THREE.DoubleSide,
                envMap: env,
                envMapIntensity: 0.8,
              }),
          !wood,
          T.h,
        );
      })());
  for (const t of list) {
    const near = t.kind !== 'far' && Math.hypot(t.x, Math.max(0, t.z - 12, -16 - t.z)) < TIER.treeNear;
    (sets[[t.kind, t.v, near ? 0 : 1, near && K1.test(t.kind) ? t.x : t.z > 0].join()] ??= []).push({
      ...t,
      lift: 2.2,
      r: near,
    });
  }
  for (const k in sets) {
    const [kind, v] = k.split(','),
      L = sets[k],
      g = growTree(kind, +v, L[0].r ? 0 : 1);
    for (const w of [0, 1])
      if (w ? g.wood : g.leaf) {
        const im = place(w ? g.wood : g.leaf, mat(kind, w), L, ambient, cast, scene);
        im.name = 'tree ' + kind;
        im.castShadow = L[0].r;
        im.userData.far = true;
        im.userData.street = L[0].z > 0;
        out.push(im);
      }
  }
  return out;
}
/** loose river stones over the garden beds, so gravel is real relief at Charlie's height */
export function stones(rects, y, ambient, cast, scene, env, n = 9000) {
  let s = 77;
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296,
    area = rects.map(q => (q[2] - q[0]) * (q[3] - q[1])),
    tot = area.reduce((a, b) => a + b);
  const mk = k => {
    const g = new THREE.IcosahedronGeometry(1, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i),
        d =
          1 +
          0.16 * Math.sin(v.x * 2.3 + k) * Math.cos(v.z * 2.9 + k * 2) +
          0.1 * Math.sin(v.y * 3.7 + v.x * 3 + k * 3);
      p.setXYZ(i, v.x * d, v.y * d * 0.62, v.z * d * 0.82);
    }
    g.computeVertexNormals();
    const N = g.attributes.normal,
      m = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(4)).join(),
        v = m.get(key) || m.set(key, new THREE.Vector3()).get(key);
      v.x += N.getX(i);
      v.y += N.getY(i);
      v.z += N.getZ(i);
    }
    for (let i = 0; i < p.count; i++) {
      const v = m
        .get([p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(4)).join())
        .clone()
        .normalize();
      N.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  };
  const mat = propMaterial(new THREE.MeshStandardMaterial({ roughness: 0.82, envMap: env })),
    cols = ['#8d8a86', '#a9a49c', '#77736f', '#c4beb4', '#8f8378', '#6a6765', '#b3a694', '#d3cec6'].map(
      c => new THREE.Color(c),
    );
  const made = [];
  rects.forEach((q, i) => {
    const c = Math.round((n * area[i]) / tot),
      cells = Math.max(1, Math.round(Math.max(q[2] - q[0], q[3] - q[1]) / 5)),
      sets = Array.from({ length: cells * 2 }, () => []);
    for (let k = 0; k < c; k++) {
      const u = r(),
        x = q[2] - q[0] > q[3] - q[1] ? q[0] + (q[2] - q[0]) * u : q[0] + r() * (q[2] - q[0]),
        z = q[2] - q[0] > q[3] - q[1] ? q[1] + r() * (q[3] - q[1]) : q[1] + (q[3] - q[1]) * u,
        z0 = 0.011 + 0.017 * r() ** 2;
      sets[Math.min(cells - 1, (u * cells) | 0) * 2 + (k & 1)].push({
        x,
        y: y + z0 * 0.18,
        z,
        ry: r() * 6.28,
        rx: r() * 0.5,
        s: z0,
        lift: 0.3,
        c: cols[(r() * 8) | 0],
      });
    }
    sets.forEach((L, j) => {
      if (L.length) made.push(place(mk(i * 3 + j), mat, L, ambient, cast, scene));
    });
  });
  for (const m of made) m.castShadow = false;
  return made;
}
