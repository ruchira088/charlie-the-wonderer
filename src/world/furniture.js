// The furniture in the listing photos, as soft shapes with seams, crowns, folds and drape.
// Every piece takes P(mat, geometry, u, y, v, rx, ry, rz): u to the side, v to the front, y up from the piece's floor.
import * as THREE from 'three';
import { rbox, cyl, lathe, tube, merge, rnd } from './builder.js';
import { soft } from './soft.js';
const PI = Math.PI,
  { clamp } = THREE.MathUtils,
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

/** local frame for a piece standing at x,y,z turned by r */
export const frame = (m, x, y, z, r) => {
  const c = Math.cos(r),
    s = Math.sin(r),
    at = (u, v) => [x + u * c + v * s, z - u * s + v * c],
    P = (mat, g, u, h, v, rx = 0, ry = 0, rz = 0) => {
      const p = at(u, v);
      m(mat, g, p[0], y + h, p[1], r + ry, rx, rz);
    };
  P.at = at;
  return P;
};
/** move every vertex, then shade smoothly, treating coincident points as one */
export function shape(g, f) {
  const p = g.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    f(v, i);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const N = g.attributes.normal,
    sum = new Map(),
    id = i => [p.getX(i), p.getY(i), p.getZ(i)].map(x => Math.round(x * 2e4)).join();
  for (let i = 0; i < N.count; i++) {
    const k = id(i),
      s = sum.get(k) || sum.set(k, new THREE.Vector3()).get(k);
    s.x += N.getX(i);
    s.y += N.getY(i);
    s.z += N.getZ(i);
  }
  for (let i = 0; i < N.count; i++) {
    const s = sum.get(id(i)).clone().normalize();
    N.setXYZ(i, s.x, s.y, s.z);
  }
  return g;
}
const crease = (v, q) =>
  0.5 * Math.sin(v.x * 23 + 2 * Math.sin(v.z * 9 + q) + q) * Math.sin(v.z * 17 - v.y * 11 + q * 2) +
  0.5 * Math.sin((v.x + v.z) * 38 + 3 * Math.sin(v.y * 14 + q));
/** upholstered pad: crowned, gently creased, with a waterfall front */
export const pad = (w, h, d, { r = 0.05, crown = 0.02, wr = 0.004, fall = 0, step = 0.055 } = {}) => {
  const q = rnd() * 9;
  return shape(rbox(w, h, d, r, 0, 0, step), v => {
    const a = Math.max(0, 1 - (v.x / (w / 2)) ** 2) * Math.max(0, 1 - (v.z / (d / 2)) ** 2),
      k = v.y / (h / 2);
    if (v.y > 0) v.y += k * (crown * Math.sqrt(a) + wr * crease(v, q) * Math.min(1, a * 5));
    v.z += 0.5 * wr * crease({ x: v.y * 2, y: v.x, z: v.x }, q) * Math.min(1, Math.abs(v.z) / (d / 2));
    if (fall && v.z > 0) v.y -= fall * (v.z / (d / 2)) ** 4;
  });
};
/**
 * the same pad covered in simulated fabric: creases run in from the piped seams on both sides. Faces in `skip` are
 * left out (see rbox)
 */
export function plump(
  w,
  h,
  d,
  { r = 0.05, crown = 0.02, fall = 0, step = 0.026, skip = 'Y', full = 1, pipe = 0.0032, seam = 1, warp, id = '' } = {},
) {
  const g = shape(rbox(w, h, d, r, 0, 0, step, skip), v => {
      const a = Math.max(0, 1 - (v.x / (w / 2)) ** 2) * Math.max(0, 1 - (v.z / (d / 2)) ** 2),
        k = v.y / (h / 2),
        b = Math.max(0, 1 - (v.x / (w / 2)) ** 2) * Math.max(0, 1 - (v.y / (h / 2)) ** 2),
        z = v.z / (d / 2);
      if (h < d) {
        if (v.y > 0) v.y += k * crown * Math.sqrt(a);
      } else if (v.z > 0) v.z += z * crown * Math.sqrt(b);
      if (fall && v.z > 0) v.y -= fall * z ** 4;
      warp?.(v);
    }),
    raw = g.userData.raw,
    sd = Math.round(rnd() * 1e3);
  soft(
    ['pad', w, h, d, r, crown, fall, step, skip, full, seam, id, sd]
      .map(x => (typeof x === 'number' ? +x.toFixed(3) : x))
      .join(),
    g,
    { kind: 'pad', w, h, d, r, full, seam, sd, raw },
  );
  shape(g, () => {});
  if (!pipe || !seam) return g;
  const p = g.attributes.position,
    N = g.attributes.normal,
    out = [g],
    hid = [];
  let base = p.count;
  for (const s of [-1, 1]) {
    const at = new Map(),
      vs = new Map(),
      x = s * (w / 2 - r * 0.3);
    for (let i = 0; i < p.count; i++)
      if (Math.abs(raw[i * 3] - x) < 1e-6 && Math.abs(raw[i * 3]) < w / 2 - 1e-6) {
        const a = Math.atan2(raw[i * 3 + 2] / d, -raw[i * 3 + 1] / h),
          ak = Math.round(a * 1e4);
        (vs.get(ak) || vs.set(ak, []).get(ak)).push(i);
        at.set(
          ak,
          new THREE.Vector3()
            .fromBufferAttribute(p, i)
            .addScaledVector(new THREE.Vector3().fromBufferAttribute(N, i), pipe * 0.55),
        );
      } // welt along the seam
    const q = [...at].sort((a, b) => a[0] - b[0]).map(a => a[1]);
    if (q.length > 3) {
      const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), q.length - 1, pipe, 5);
      [...vs].sort((a, b) => a[0] - b[0]).forEach(([, l], k) => l.forEach(i => hid.push([i, base + k * 6, 6])));
      base += t.attributes.position.count;
      out.push(t);
    }
  }
  const o = merge(out);
  o.userData.hid = hid;
  return o;
}
/** scatter cushion: fat middle, thin seam, pulled-in edges and pointed corners */
export function cushion(w = 0.48, h = 0.48, t = 0.17, n = 24) {
  const pos = [],
    uv = [],
    idx = [],
    q = rnd() * 9;
  for (const s of [1, -1]) {
    const b = pos.length / 3;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const e = x => x,
          u = e((i / n) * 2 - 1),
          v = e((j / n) * 2 - 1),
          a = Math.max(0, (1 - u * u) * (1 - v * v)),
          z = (Math.pow(a, 0.42) * t) / 2,
          x = (w / 2) * u * (1 - 0.05 * u * u * v ** 6),
          y = (h / 2) * v * (1 - 0.05 * v * v * u ** 6),
          f = 0.006 * Math.sin(Math.atan2(v, u) * 9 + q) * Math.min(1, a * 6) * (u * u + v * v);
        pos.push(x, y, s * (z + f));
        uv.push(x + w / 2, y + h / 2);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = b + j * (n + 1) + i,
          m = k + n + 1,
          q = i < n / 2 === j < n / 2 ? [k, k + 1, m + 1, k, m + 1, m] : [k, k + 1, m, k + 1, m + 1, m];
        idx.push(...(s > 0 ? q : q.reverse()));
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const sd = Math.round(q * 100);
  soft(['cushion', w, h, t, n, sd].join(), g, { kind: 'cushion', w, h, t, sd });
  return shape(g, () => {});
}
/**
 * cloth laid over a box w x l whose top is at y=0: falls over the sides with folds. s, t are the cloth's extent,
 * measured along the cloth
 */
export function drape(w, l, s0, s1, t0, t1, { lift = 0.012, fold = 0.02, puff = 0.012, step = 0.045, r = 0.05 } = {}) {
  const ns = Math.ceil((s1 - s0) / step),
    nt = Math.ceil((t1 - t0) / step),
    pos = [],
    uv = [],
    idx = [],
    q = rnd() * 9;
  const prof = (a, half) => {
    const o = Math.abs(a) - (half - r),
      g = Math.sign(a);
    if (o <= 0) return [a, 0];
    const arc = (r * PI) / 2;
    if (o < arc) {
      const k = o / r;
      return [g * (half - r + r * Math.sin(k)), r * (1 - Math.cos(k))];
    }
    return [g * half, r + o - arc];
  };
  for (let j = 0; j <= nt; j++)
    for (let i = 0; i <= ns; i++) {
      const a = s0 + ((s1 - s0) * i) / ns,
        b = t0 + ((t1 - t0) * j) / nt,
        [x, dx] = prof(a, w / 2 + lift),
        [z, dz] = prof(b, l / 2 + lift),
        hem = 0.5 + 0.5 * Math.sin(b * 3 + q);
      const fx =
          Math.min(1, dx * 5) * fold * (1 + Math.sin(b * 21 + 2 * Math.sin(b * 6 + q)) + 0.4 * Math.sin(b * 47 + q)),
        fz =
          Math.min(1, dz * 5) *
          fold *
          (1 + Math.sin(a * 21 + 2 * Math.sin(a * 6 + q * 2)) + 0.4 * Math.sin(a * 43 + q));
      const top = 1 - Math.min(1, (dx + dz) * 14),
        y =
          lift -
          Math.max(dx, dz) -
          0.35 * Math.min(dx, dz) +
          top *
            puff *
            (Math.sin(a * 5 + q + Math.sin(b * 4)) * Math.sin(b * 6 - q) +
              0.5 * Math.sin((a - b) * 13 + 2 * Math.sin(a * 7 + q)) +
              1) +
          0.004 * hem;
      pos.push(
        x + Math.sign(a) * fx + (dz > 0.02 ? Math.sign(a) * 0.3 * Math.min(dx, dz) : 0),
        y,
        z + Math.sign(b) * fz,
      );
      uv.push(a - s0, b - t0);
    }
  for (let j = 0; j < nt; j++)
    for (let i = 0; i < ns; i++) {
      const k = j * (ns + 1) + i,
        m = k + ns + 1;
      idx.push(k, m, m + 1, k, m + 1, k + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** broad-leaved agave rosette: thick, channelled leaves that arch over */
export function agave(n, len, wid, { up = 1.15, droop = 1.1, spread = 1, atlas = 0 } = {}) {
  const pos = [],
    uv = [],
    idx = [],
    S = 14,
    A = 6;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.25,
      k = i / n,
      el = up - k * spread * 1.1,
      L = len * (0.62 + 0.5 * Math.sqrt(k) + 0.12 * rnd()),
      b = pos.length / 3,
      tw = (rnd() - 0.5) * 0.5,
      cl = atlas ? (rnd() * 240) | 0 : 0;
    let x = 0.02 + 0.05 * k,
      y = 0.06 * (1 - k),
      e = el * 1.25;
    for (let j = 0; j <= S; j++) {
      const t = j / S,
        w =
          wid *
            (t < 0.52 ? 0.5 + 0.5 * Math.sin(((t / 0.52) * PI) / 2) : Math.cos((((t - 0.52) / 0.48) * PI) / 2) ** 0.8) +
          0.0008,
        ce = Math.cos(e),
        se = Math.sin(e),
        ch = 0.42 * (1 - t * 0.75);
      for (let q = 0; q <= A; q++) {
        const s = (q / A) * 2 - 1,
          c = Math.cos(a),
          d = Math.sin(a),
          lat = s * w,
          h = ch * w * s * s + lat * tw * t * 0.5,
          X = x - se * h,
          Y = y + ce * h;
        pos.push(c * X - d * lat, Y, d * X + c * lat);
        uv.push(atlas ? (cl + 0.03 + (0.94 * q) / A) / 4 : q / A, atlas ? 0.01 + 0.98 * t : t);
      }
      if (j < S)
        for (let q = 0; q < A; q++) {
          const o = b + j * (A + 1) + q;
          idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2);
        }
      x += (ce * L) / S;
      y += (se * L) / S;
      e -= (droop / S) * (0.35 + 1.5 * t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** feather palm: arching fronds with paired, drooping leaflets */
export function palm(
  s,
  { n = 13, len = 1.15, leaf = 0.34, pairs = 30, wid = 0.013, up = 1.35, droop = 1.7, stiff = 0.35, atlas = 0 } = {},
) {
  const pos = [],
    uv = [],
    idx = [],
    V = THREE.Vector3;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.3,
      L = len * s * (0.75 + 0.35 * rnd()),
      dir = new V(Math.cos(a), 0, Math.sin(a)),
      sd = new V(-dir.z, 0, dir.x),
      p = new V(0, 0, 0);
    let e = up * (1 - (0.62 * i) / n) + rnd() * 0.12;
    const ribs = [];
    for (let k = 0; k <= pairs; k++) {
      const t = k / pairs,
        T = dir.clone().multiplyScalar(Math.cos(e)).setY(Math.sin(e));
      ribs.push([p.clone(), T.clone()]);
      p.addScaledVector(T, L / pairs);
      e -= (droop / pairs) * (0.35 + 1.3 * t);
    }
    ribs.forEach(([o, T], k) => {
      const t = k / pairs,
        up2 = new V().crossVectors(sd, T).multiplyScalar(-1),
        w = 0.006 * s * (1 - t * 0.8),
        b = pos.length / 3;
      pos.push(
        ...o.clone().addScaledVector(sd, -w).toArray(),
        ...o.clone().addScaledVector(up2, w).toArray(),
        ...o.clone().addScaledVector(sd, w).toArray(),
      );
      uv.push(...(atlas ? [0.12, 0.2, 0.125, 0.2, 0.13, 0.2] : [0.3, 0.2, 0.5, 0.2, 0.7, 0.2]));
      if (k < pairs) (idx.push(b, b + 3, b + 1, 0, 0, 0), (ribs[k][2] = b));
    });
    for (let k = 3; k <= pairs; k++) {
      const [o, T] = ribs[k],
        t = k / pairs,
        l = leaf * s * Math.pow(Math.sin(PI * (0.1 + 0.86 * t)), 0.7),
        up2 = new V().crossVectors(sd, T).multiplyScalar(-1).normalize();
      for (const q of [-1, 1]) {
        const D = T.clone()
            .multiplyScalar(0.55 + 0.5 * t)
            .addScaledVector(sd, q)
            .addScaledVector(up2, stiff + 0.12 * rnd())
            .normalize(),
          W = T.clone().addScaledVector(D, -T.dot(D)).normalize(),
          c = o.clone(),
          cl = atlas ? (rnd() * 240) | 0 : 0,
          b = pos.length / 3;
        for (let j = 0; j <= 5; j++) {
          const u = j / 5,
            ww = wid * s * Math.sin(PI * Math.min(1, 0.14 + 0.86 * u)) + 0.0004;
          pos.push(
            ...c.clone().addScaledVector(W, ww).toArray(),
            ...c
              .clone()
              .addScaledVector(up2, -ww * 0.4)
              .toArray(),
            ...c.clone().addScaledVector(W, -ww).toArray(),
          );
          uv.push(
            ...(atlas ? [(cl + 0.06) / 4, u, (cl + 0.5) / 4, u, (cl + 0.94) / 4, u] : [0.12, u, 0.5, u, 0.88, u]),
          );
          if (j < 5) {
            const z = b + j * 3;
            idx.push(z, z + 3, z + 1, z + 1, z + 3, z + 4, z + 1, z + 4, z + 2, z + 2, z + 4, z + 5);
          }
          c.addScaledVector(D, l / 5);
          D.y -= 0.11 + 0.12 * u;
          D.normalize();
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(
    idx.filter((_, i) => {
      const k = i - (i % 3);
      return idx[k] || idx[k + 1] || idx[k + 2];
    }),
  );
  g.computeVertexNormals();
  return g;
}
export { merge };
