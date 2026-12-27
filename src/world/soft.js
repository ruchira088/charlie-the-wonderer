// Fabric whose folds were simulated once by tools/soft.mjs and stored. A piece that has no stored folds yet (new, or
// its size changed)
// keeps its plain shape and is added to `rec.jobs`, so the tool knows what to simulate.
import * as THREE from 'three';
import DATA from './soft-data.js';
export const rec = { on: false, jobs: [] };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** put stored positions into g; false when there are none that fit */
function fill(key, g) {
  rec.seen?.push(key);
  const d = DATA[key],
    p = g.attributes.position;
  if (!d || d.n !== p.count) return false;
  const q = new Uint16Array(bytes(d.p).buffer),
    a = p.array;
  for (let i = 0; i < a.length; i++) a[i] = d.o[i % 3] + q[i] * d.s;
  return true;
}
/** a closed or upholstered shape, simulated in its own space */
export function soft(key, g, spec) {
  g.userData.soft = fill(key, g);
  if (!g.userData.soft && rec.on) rec.jobs.push({ key, spec, geo: g, pos: g.attributes.position.array.slice() });
  return g;
}
/**
 * loose cloth: the last mesh added to B falls and folds over everything added before it. uv holds its flat size in
 * metres.
 */
export function settle(B, key, spec = {}) {
  const m = B.meshes.at(-1),
    g = m.geo;
  key += '|' + JSON.stringify(spec);
  if (!fill(key, g)) {
    if (rec.on)
      rec.jobs.push({
        key,
        spec: { kind: 'cloth', ...spec },
        geo: g,
        before: B.meshes.length - 1,
        quads: B.quads.length,
      });
  }
  g.computeVertexNormals();
  g.userData.cloth = true;
  return spec.thick ? pad2(m, spec.thick) : m;
}
/** give a sheet a stuffed body: a second layer under it, meeting at the hem */
function pad2(m, t) {
  const g = m.geo,
    p = g.attributes.position,
    N = g.attributes.normal,
    uv = g.attributes.uv,
    n = p.count,
    ix = g.index.array;
  let U = 0,
    W = 0;
  for (let i = 0; i < n; i++) {
    U = Math.max(U, uv.getX(i));
    W = Math.max(W, uv.getY(i));
  }
  const P = new Float32Array(n * 6),
    T = new Float32Array(n * 4),
    I = [];
  for (let i = 0; i < n; i++) {
    const e = Math.max(0, Math.min(uv.getX(i), U - uv.getX(i), uv.getY(i), W - uv.getY(i))),
      k = Math.sqrt(1 - (1 - Math.min(1, e / 0.045)) ** 2) * t + 0.0006;
    for (const [s, o] of [
      [1, 0],
      [-0.35, n],
    ]) {
      P[(i + o) * 3] = p.getX(i) + N.getX(i) * k * s;
      P[(i + o) * 3 + 1] = p.getY(i) + N.getY(i) * k * s;
      P[(i + o) * 3 + 2] = p.getZ(i) + N.getZ(i) * k * s;
      T[(i + o) * 2] = uv.getX(i);
      T[(i + o) * 2 + 1] = uv.getY(i);
    }
  }
  for (let i = 0; i < ix.length; i += 3) I.push(ix[i], ix[i + 1], ix[i + 2], ix[i] + n, ix[i + 2] + n, ix[i + 1] + n);
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3));
  o.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  o.setIndex(I);
  o.computeVertexNormals();
  o.userData.cloth = true;
  m.geo = o;
  return m;
}
/** flat sheet, w by l metres, facing up */
export function sheet(w, l, step = 0.03) {
  const g = new THREE.PlaneGeometry(w, l, Math.round(w / step), Math.round(l / step));
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + w / 2, p.getZ(i) + l / 2);
  return g;
}
