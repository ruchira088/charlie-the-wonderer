// Collects flat faces (lit by a lightmap) and curved meshes (lit per vertex), plus colliders and lamps.
// Runs identically in the browser and in the node baker, so baked data lines up by index.
import * as THREE from 'three';

let seed = 1;
export const reseed = s => {
  seed = s;
};
export const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

export class Builder {
  quads = [];
  meshes = [];
  colliders = [];
  lights = [];
  glass = [];
  spots = [];
  doors = [];
  beds = [];
  props = [];
  stones = [];
  trees = [];
  quad(mat, o, u, v, n, d = 13) {
    this.quads.push({ mat, o, u, v, n, d });
  }
  collide(x0, y0, z0, x1, y1, z1, tag) {
    this.colliders.push({
      x0: Math.min(x0, x1),
      y0: Math.min(y0, y1),
      z0: Math.min(z0, z1),
      x1: Math.max(x0, x1),
      y1: Math.max(y0, y1),
      z1: Math.max(z0, z1),
      tag,
    });
  }
  /** m is a material name or {px,nx,py,ny,pz,nz,d}; a null side is skipped */
  box(m, x0, y0, z0, x1, y1, z1, { collide = true, density } = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    const g = s => (typeof m === 'string' ? m : s in m ? m[s] : m.d),
      X = x1 - x0,
      Y = y1 - y0,
      Z = z1 - z0;
    let q;
    if ((q = g('px'))) this.quad(q, [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], density);
    if ((q = g('nx'))) this.quad(q, [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], density);
    if ((q = g('py'))) this.quad(q, [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], density);
    if ((q = g('ny'))) this.quad(q, [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], density);
    if ((q = g('pz'))) this.quad(q, [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], density);
    if ((q = g('nz'))) this.quad(q, [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], density);
    if (collide) this.collide(x0, y0, z0, x1, y1, z1);
  }
  mesh(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geo;
    if ((mat === 'oakleg' || mat === 'lightwood') && g.type === 'CylinderGeometry') {
      const q = g.attributes.uv,
        L = g.parameters.height;
      for (let i = 0; i < q.count; i++)
        q.setXY(i, q.getY(i) * L + this.meshes.length * 0.37, q.getX(i) * 0.11 + this.meshes.length * 0.23);
    } // grain runs along a turned leg
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    this.meshes.push({ mat, geo: g });
    return g;
  }
  /**
   * scanned object: folder in public/props, node name pattern, position; o = { ry, rx, rz, s, in: indoors, tint, dim }
   */
  prop(id, pick, x, y, z, o = {}) {
    this.props.push({ id, pick, x, y, z, ...o });
  }
  light(x, y, z, I = 1, spot = 1) {
    this.lights.push({ p: [x, y, z], I, spot });
  }
  downlight(x, y, z, I = 1) {
    this.mesh('chrome', new THREE.TorusGeometry(0.05, 0.006, 6, 24), x, y - 0.002, z, 0, Math.PI / 2);
    this.mesh('lamp', new THREE.CircleGeometry(0.046, 20), x, y - 0.004, z, 0, Math.PI / 2);
    this.light(x, y - 0.02, z, I);
  }
  /** Two faces in the same plane flicker. Sink the less important one by a hair until none overlap. */
  settle(front) {
    const key = q => {
        const a = q.n.findIndex(x => x);
        return a + '|' + q.n[a];
      },
      by = new Map();
    this.quads.forEach(q => {
      const a = q.n.findIndex(x => x),
        r = [0, 1, 2]
          .filter(k => k !== a)
          .map(k => {
            const e = q.o[k] + q.u[k] + q.v[k];
            return [Math.min(q.o[k], e), Math.max(q.o[k], e)];
          });
      (by.get(key(q)) || by.set(key(q), []).get(key(q))).push({
        q,
        a,
        s: q.n[a],
        r,
        area: (r[0][1] - r[0][0]) * (r[1][1] - r[1][0]),
      });
    });
    for (const list of by.values())
      for (let it = 0; it < 6; it++) {
        let moved = 0;
        list.sort((x, y) => x.q.o[x.a] - y.q.o[y.a]);
        for (let i = 0; i < list.length; i++)
          for (let j = i + 1; j < list.length && list[j].q.o[list[j].a] - list[i].q.o[list[i].a] < 0.0012; j++) {
            const A = list[i],
              C = list[j];
            if ([0, 1].some(c => Math.min(A.r[c][1], C.r[c][1]) - Math.max(A.r[c][0], C.r[c][0]) < 0.004)) continue;
            const f = front(A.q.mat) - front(C.q.mat),
              lose = f ? (f > 0 ? C : A) : A.area > C.area ? A : C;
            if ((lose.off = (lose.off || 0) + 0.0025) > 0.0101) continue;
            /* never far enough to open a gap */ lose.q.o = lose.q.o.slice();
            lose.q.o[lose.a] -= lose.s * 0.0025;
            moved++;
          }
        if (!moved) break;
      }
  }
  pane(x0, y0, z0, x1, y1, z1, kind = 'glass') {
    this.glass.push({ b: [x0, y0, z0, x1, y1, z1], kind });
  }
}

// ---------- geometry helpers ----------
const axis = (L, r, step) => {
  const a = [-L / 2, -L / 2 + r * 0.3, -L / 2 + r];
  const n = Math.max(1, Math.round((L - 2 * r) / step));
  for (let i = 1; i < n; i++) a.push(-L / 2 + r + ((L - 2 * r) * i) / n);
  a.push(L / 2 - r, L / 2 - r * 0.3, L / 2);
  return a;
};
/** Rounded box with enough vertices to hold per-vertex light. `bulge` puffs it up like a cushion. */
export function rbox(w, h, d, r = 0.03, bulge = 0, noise = 0, step = 0.13, skip = '') {
  // skip: faces nobody can see, any of zZyYxX (+z -z +y -y +x -x)
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const A = [axis(w, r, step), axis(h, r, step), axis(d, r, step)],
    H = [w / 2, h / 2, d / 2],
    pos = [],
    uv = [],
    idx = [],
    raw = [];
  const face = (a, b, c, s) => {
    if (skip.includes((s > 0 ? 'xyz' : 'XYZ')[c])) return;
    const U = A[a],
      V = A[b],
      base = pos.length / 3;
    for (const v of V)
      for (const u of U) {
        const p = [0, 0, 0];
        p[a] = u;
        p[b] = v;
        p[c] = s * H[c];
        if (skip) raw.push(...p);
        const q = p.map((x, i) => THREE.MathUtils.clamp(x, -H[i] + r, H[i] - r)),
          n = p.map((x, i) => x - q[i]),
          l = Math.hypot(...n) || 1;
        const o = q.map((x, i) => x + (n[i] / l) * r),
          wob = noise
            ? noise * 0.5 * (Math.sin(o[0] * 17 + o[1] * 9 + o[2] * 6) + Math.sin(o[2] * 21 - o[0] * 7 + o[1] * 13))
            : 0;
        if (bulge) {
          const k = (1 - (p[a] / H[a]) ** 2) * (1 - (p[b] / H[b]) ** 2);
          o[c] += s * bulge * k;
        }
        // same shift on both sides of a seam, so it can't tear
        if (noise) for (let i = 0; i < 3; i++) o[i] += (n[i] / l) * wob;
        pos.push(...o);
        uv.push(p[a] + H[a], p[b] + H[b]);
      }
    for (let j = 0; j < V.length - 1; j++)
      for (let i = 0; i < U.length - 1; i++) {
        const k = base + j * U.length + i,
          m = k + U.length;
        s > 0 ? idx.push(k, k + 1, m + 1, k, m + 1, m) : idx.push(k, m + 1, k + 1, k, m, m + 1);
      }
  };
  face(0, 1, 2, 1);
  face(0, 1, 2, -1);
  face(2, 0, 1, 1);
  face(2, 0, 1, -1);
  face(1, 2, 0, 1);
  face(1, 2, 0, -1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // shade smoothly across the seams between faces
  const N = g.attributes.normal,
    sum = new Map(),
    id = i => [0, 1, 2].map(c => Math.round(pos[i * 3 + c] * 2e4)).join();
  for (let i = 0; i < N.count; i++) {
    const k = id(i),
      v = sum.get(k) || sum.set(k, new THREE.Vector3()).get(k);
    v.x += N.getX(i);
    v.y += N.getY(i);
    v.z += N.getZ(i);
  }
  for (let i = 0; i < N.count; i++) {
    const v = sum.get(id(i));
    N.setXYZ(i, ...v.clone().normalize().toArray());
  }
  if (skip) g.userData.raw = raw;
  return g;
}
export const cyl = (r0, r1, h, seg = 24, hs = 1) => new THREE.CylinderGeometry(r0, r1, h, seg, hs);
export const lathe = (pts, seg = 32) =>
  new THREE.LatheGeometry(
    pts.map(p => new THREE.Vector2(...p)),
    seg,
  );
export const tube = (pts, r, seg = 20) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 8);
export function merge(list) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let b = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    uv.push(...(g.attributes.uv?.array ?? new Array(n * 2).fill(0)));
    if (g.index) for (const i of g.index.array) idx.push(i + b);
    else for (let i = 0; i < n; i++) idx.push(i + b);
    b += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/** strap leaves: yucca, agave, palms */
export function leaves(n, len, wid, { droop = 0.5, up = 0.9, fold = 0.3, spread = 1, y = 0, seg = 6, atlas = 0 } = {}) {
  const pos = [],
    idx = [],
    uv = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.3,
      t0 = i / n,
      el = up - t0 * spread * up * 1.1,
      L = len * (0.75 + 0.4 * rnd()),
      b = pos.length / 3,
      cl = atlas ? (rnd() * 240) | 0 : 0,
      U = u => (atlas ? (cl + 0.05 + 0.9 * u) / 4 : u);
    let x = 0,
      yy = y + (1 - t0) * 0.04,
      r = 0.015,
      e = el * 1.45;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg,
        w = wid * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.86)) * (1 - 0.1 * t),
        c = Math.cos(a),
        s = Math.sin(a);
      pos.push(
        c * r - s * w,
        yy + w * fold,
        s * r + c * w,
        c * r,
        yy,
        s * r,
        c * r + s * w,
        yy + w * fold,
        s * r - c * w,
      );
      uv.push(U(0), t, U(0.5), t, U(1), t);
      if (k < seg) {
        const o = b + k * 3;
        idx.push(o, o + 1, o + 4, o, o + 4, o + 3, o + 1, o + 2, o + 5, o + 1, o + 5, o + 4);
      }
      r += (Math.cos(e) * L) / seg;
      yy += (Math.sin(e) * L) / seg;
      e -= (droop / seg) * (1 + t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function foliage(n, r, size, squash = 0.8) {
  const pos = [],
    nor = [],
    idx = [],
    uv = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283,
      z = rnd() * 2 - 1,
      q = Math.sqrt(1 - z * z),
      k = r * (0.55 + 0.45 * Math.cbrt(rnd())) * (1 + 0.18 * Math.sin(a * 3 + z * 5)),
      n0 = [Math.cos(a) * q, z, Math.sin(a) * q],
      c = [n0[0] * k, n0[1] * k * squash, n0[2] * k];
    const u = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
      v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(u).normalize(),
      s = size * (0.6 + 0.8 * rnd()),
      b = pos.length / 3;
    for (const [x, y] of [
      [-1, 0],
      [0, -0.5],
      [1, 0],
      [0, 0.5],
    ]) {
      pos.push(c[0] + (u.x * x + v.x * y) * s, c[1] + (u.y * x + v.y * y) * s, c[2] + (u.z * x + v.z * y) * s);
      nor.push(...n0);
      uv.push(x, y);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
/** ribbed steel sheet: corrugated fences and roofs */
export function ribbed(L, H, pitch = 0.19, depth = 0.03) {
  const pos = [],
    idx = [],
    uv = [],
    prof = [
      [0, 0],
      [0.38, 0],
      [0.5, 1],
      [0.88, 1],
    ],
    pts = [];
  for (let i = 0; i * pitch < L; i++) for (const [a, d] of prof) pts.push([Math.min(L, (i + a) * pitch), d * depth]);
  pts.push([L, 0]);
  const nor = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      n = new THREE.Vector3(-(b[1] - a[1]), 0, b[0] - a[0]).normalize(),
      k = pos.length / 3;
    for (let j = 0; j <= 3; j++) {
      const y = (H * j) / 3;
      pos.push(a[0], y, a[1], b[0], y, b[1]);
      nor.push(n.x, 0, n.z, n.x, 0, n.z);
      uv.push(a[0], y, b[0], y);
      if (j < 3) {
        const o = k + j * 2;
        idx.push(o, o + 1, o + 3, o, o + 3, o + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
