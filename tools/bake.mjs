// Bakes bounced daylight and lamp light: lightmap texels, mesh vertices, and a probe grid for Charlie.
//   node tools/bake.mjs [quality=1] [detail=1] [folder=public/bake]
// The Mac app (godot/) uses detail 2, see tools/godot/export.mjs.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import * as THREE from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { buildHouse } from '../src/world/house.js';
import { MATS } from '../src/world/materials.js';
import { treeShade } from '../src/world/trees.js';
import { packAtlas, PROBE, SUN, LAMP } from '../src/world/atlas.js';

const Q = +(workerData?.q ?? process.argv[2] ?? 1),
  DETAIL = +(workerData?.detail ?? process.argv[3] ?? 1),
  DIR = process.argv[4] ?? 'public/bake',
  AW = DETAIL > 1 ? 4096 : 2048;
const B = buildHouse(),
  { rects, H } = packAtlas(B.quads, DETAIL, AW);
let S = 0;
const qOff = rects.map(r => {
  const o = S;
  S += r.w * r.h;
  return o;
});
const mOff = B.meshes.map(m => {
  const o = S;
  S += m.geo.attributes.position.count;
  return o;
});
const NP = PROBE.nx * PROBE.nz * PROBE.ys.length;

if (isMainThread) {
  const T0 = performance.now(),
    sab = n => new Float32Array(new SharedArrayBuffer(n * 4));
  const A = { ind: sab(S * 3), next: sab(S * 3), lamp: sab(S * 3), sun: sab(S), bad: sab(S), probe: sab(NP * 19) };
  const ctr = new Int32Array(new SharedArrayBuffer(4)),
    n = Math.max(2, os.cpus().length - 2);
  console.log({ samples: S, atlas: [AW, H], threads: n });
  const ws = await Promise.all(
    [...Array(n)].map(
      () =>
        new Promise(r => {
          const w = new Worker(new URL(import.meta.url), { workerData: { A, ctr, q: Q, detail: DETAIL } });
          w.on('error', e => {
            throw e;
          });
          w.once('message', () => r(w));
        }),
    ),
  );
  const pass = async (job, total) => {
    ctr[0] = 0;
    const t = performance.now();
    await Promise.all(
      ws.map(
        w =>
          new Promise(r => {
            w.once('message', r);
            w.postMessage({ job, total });
          }),
      ),
    );
    console.log(JSON.stringify(job), ((performance.now() - t) / 1000).toFixed(1) + 's');
  };
  await pass({ t: 'direct' }, S);
  for (const rays of [40, 40, 200]) {
    await pass({ t: 'gather', rays: Math.round(rays * Q) }, S);
    A.ind.set(A.next);
  }
  await pass({ t: 'probe', rays: 400 }, NP);
  ws.forEach(w => w.terminate());

  // lightmap: fill buried texels from their neighbours, soften noise, add a border
  const half = THREE.DataUtils.toHalfFloat,
    out = new Uint16Array(AW * H * 4);
  rects.forEach((r, i) => {
    const { w, h } = r,
      o = qOff[i],
      nl = Math.max(
        1e-3,
        B.quads[i].n.reduce((a, x, c) => a + x * SUN.dir[c], 0),
      ),
      vis = new Float32Array(w * h).map((_, k) => Math.min(1, A.sun[o + k] / nl));
    let v = new Float32Array(w * h * 3),
      ok = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) {
      ok[k] = A.bad[o + k] < 0.3 ? 1 : 0;
      for (let c = 0; c < 3; c++) v[k * 3 + c] = A.ind[(o + k) * 3 + c] + A.lamp[(o + k) * 3 + c];
    }
    for (let it = 0; it < 12; it++) {
      let miss = 0;
      const ok2 = ok.slice();
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = y * w + x;
          if (ok[k]) continue;
          miss++;
          let s = [0, 0, 0],
            n = 0;
          for (const [a, b] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]) {
            const X = x + a,
              Yy = y + b;
            if (X < 0 || Yy < 0 || X >= w || Yy >= h) continue;
            const j = Yy * w + X;
            if (ok[j]) {
              n++;
              for (let c = 0; c < 3; c++) s[c] += v[j * 3 + c];
            }
          }
          if (n) {
            for (let c = 0; c < 3; c++) v[k * 3 + c] = s[c] / n;
            ok2[k] = 1;
          }
        }
      ok = ok2;
      if (!miss) break;
    }
    for (let it = 0; it < 4 && w > 3 && h > 3; it++) {
      const b = v.slice();
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          for (let c = 0; c < 3; c++) {
            const me = b[(y * w + x) * 3 + c];
            let s = 0,
              n = 0;
            for (let j = -1; j < 2; j++)
              for (let i2 = -1; i2 < 2; i2++) {
                const X = x + i2,
                  Yy = y + j;
                if (X < 0 || Yy < 0 || X >= w || Yy >= h) continue;
                const q = b[(Yy * w + X) * 3 + c],
                  g = (i2 ? 1 : 2) * (j ? 1 : 2) * Math.exp(-(((q - me) / (0.34 * me + 0.01)) ** 2));
                s += q * g;
                n += g;
              }
            v[(y * w + x) * 3 + c] = s / n;
          }
    }
    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= w; x++) {
        const k = Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)),
          d = ((r.y + y) * AW + r.x + x) * 4;
        for (let c = 0; c < 3; c++) out[d + c] = half(Math.min(60, v[k * 3 + c]));
        out[d + 3] = half(vis[k]);
      }
  });
  const vs = mOff[0],
    ve = new Uint16Array((S - vs) * 4);
  B.meshes.forEach((m, i) => {
    const N = m.geo.attributes.normal;
    for (let k = 0; k < N.count; k++) {
      const s = mOff[i] + k,
        d = (s - vs) * 4,
        nl = N.getX(k) * SUN.dir[0] + N.getY(k) * SUN.dir[1] + N.getZ(k) * SUN.dir[2];
      for (let c = 0; c < 3; c++) ve[d + c] = half(Math.min(60, A.ind[s * 3 + c] + A.lamp[s * 3 + c]));
      ve[d + 3] = half(nl > 0.05 ? Math.min(1, A.sun[s] / nl) : 0);
    }
    for (const [k, r, n] of m.geo.userData.hid ?? []) {
      let b = r,
        v = -1;
      for (let j = r; j < r + n; j++) {
        const e = ve[(mOff[i] - vs + j) * 4 + 1];
        if (e > v) {
          v = e;
          b = j;
        }
      }
      for (let c = 0; c < 4; c++) ve[(mOff[i] - vs + k) * 4 + c] = ve[(mOff[i] - vs + b) * 4 + c];
    }
  }); // fabric under a welt is lit like the welt
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(DIR + '/lightmap.bin', out);
  fs.writeFileSync(DIR + '/verts.bin', ve);
  fs.writeFileSync(DIR + '/probes.bin', A.probe);
  fs.writeFileSync(
    DIR + '/meta.json',
    JSON.stringify({ ...(DETAIL > 1 && { W: AW }), H, quads: B.quads.length, verts: S - vs }),
  );
  console.log('done', ((performance.now() - T0) / 1000).toFixed(1) + 's');
} else {
  const { A, ctr } = workerData,
    avg = JSON.parse(fs.readFileSync('public/tex/avg.json'));
  const alb = {};
  for (const k in MATS) {
    const m = MATS[k],
      a = m.tex ? avg[m.tex] : [1, 1, 1];
    alb[k] = a.map((x, i) => Math.min(0.88, x * m.color[i] ** 2.2) * (m.metal > 0.5 ? 0.6 : 1));
  }
  // geometry
  const pos = [],
    tri = [],
    own = [];
  B.quads.forEach((q, i) => {
    const b = pos.length / 3,
      P = (s, t) => pos.push(...q.o.map((x, c) => x + q.u[c] * s + q.v[c] * t));
    P(0, 0);
    P(1, 0);
    P(1, 1);
    P(0, 1);
    tri.push(b, b + 1, b + 2, b, b + 2, b + 3);
    own.push(i, i);
  });
  const QT = own.length;
  B.meshes.forEach((m, i) => {
    const b = pos.length / 3;
    for (const x of m.geo.attributes.position.array) pos.push(x);
    const ix = m.geo.index?.array;
    for (let k = 0; k < (ix ? ix.length : m.geo.attributes.position.count); k++) tri.push((ix ? ix[k] : k) + b);
    for (let k = 0; k < (ix ? ix.length : m.geo.attributes.position.count) / 3; k++) own.push(i);
  });
  // doors are live objects, so rooms are baked with their doorways open; only the outside ones keep daylight out
  for (const d of B.doors)
    if (d.ext && !d.open) {
      const b = pos.length / 3,
        P = (u, y) => (d.X ? pos.push(u, y, d.c) : pos.push(d.c, y, u));
      P(d.a, d.y0 - 0.1);
      P(d.b, d.y0 - 0.1);
      P(d.b, d.y1);
      P(d.a, d.y1);
      tri.push(b, b + 1, b + 2, b, b + 2, b + 3);
      own.push(-1, -1);
    }
  for (const g of treeShade(B.trees)) {
    const b = pos.length / 3;
    for (const x of g.attributes.position.array) pos.push(x);
    for (const k of g.index.array) tri.push(k + b);
    for (let k = 0; k < g.index.count / 3; k++) own.push(-2);
  } // trees shade the street
  const pa = new Float32Array(pos),
    ta = new Uint32Array(tri),
    g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  g.setIndex(new THREE.BufferAttribute(ta, 1));
  const bvh = new MeshBVH(g, { indirect: true, maxLeafTris: 4, maxDepth: 60, strategy: SAH }),
    ray = new THREE.Ray();
  const vbase = B.quads.length * 4,
    mv = B.meshes.map((m, i) => mOff[i]);
  let acc = vbase;
  const mb = B.meshes.map(m => {
    const o = acc;
    acc += m.geo.attributes.position.count;
    return o;
  });
  const matOfQ = B.quads.map(q => alb[q.mat]),
    matOfM = B.meshes.map(m => alb[m.mat]),
    dsM = B.meshes.map(m => MATS[m.mat].ds);
  const qi = B.quads.map((q, i) => ({
    ...q,
    uu: q.u.reduce((a, x) => a + x * x, 0),
    vv: q.v.reduce((a, x) => a + x * x, 0),
    r: rects[i],
    off: qOff[i],
  }));
  const out = [0, 0, 0];
  let back = false;
  const sky = d => {
    const t = Math.max(0, d.y),
      k = d.y < 0 ? 0.35 : 1,
      p = Math.pow(1 - t, 3);
    const s = Math.max(0, d.x * SUN.dir[0] + d.y * SUN.dir[1] + d.z * SUN.dir[2]) ** 12 * 0.8;
    out[0] = (0.72 + 0.62 * p + s) * k;
    out[1] = (0.92 + 0.5 * p + s * 0.95) * k;
    out[2] = (1.32 + 0.22 * p + s * 0.85) * k;
  };
  function trace(o, d) {
    // radiance arriving along -d
    ray.origin.copy(o);
    ray.direction.copy(d);
    const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 200);
    back = false;
    if (!h) {
      sky(d);
      return 1e9;
    }
    const f = h.faceIndex,
      nd = h.face.normal.dot(d);
    let s, a;
    if (f < QT) {
      const q = qi[own[f]];
      if (nd > 0) {
        back = true;
        out[0] = out[1] = out[2] = 0;
        return h.distance;
      }
      const p = h.point,
        x = p.x - q.o[0],
        y = p.y - q.o[1],
        z = p.z - q.o[2];
      const u = (x * q.u[0] + y * q.u[1] + z * q.u[2]) / q.uu,
        v = (x * q.v[0] + y * q.v[1] + z * q.v[2]) / q.vv;
      s =
        q.off +
        Math.min(q.r.h - 1, Math.max(0, (v * q.r.h) | 0)) * q.r.w +
        Math.min(q.r.w - 1, Math.max(0, (u * q.r.w) | 0));
      a = matOfQ[own[f]];
    } else if (own[f] === -2) {
      out[0] = 0.3;
      out[1] = 0.42;
      out[2] = 0.14;
      return h.distance;
    } else if (own[f] < 0) {
      out[0] = 0.3;
      out[1] = 0.28;
      out[2] = 0.26;
      return h.distance;
    } else {
      const m = own[f];
      if (nd > 0 && !dsM[m]) {
        out[0] = out[1] = out[2] = 0;
        return h.distance;
      }
      s = mv[m] + ta[f * 3 + ((Math.random() * 3) | 0)] - mb[m];
      a = matOfM[m];
    }
    const su = A.sun[s];
    for (let c = 0; c < 3; c++) out[c] = a[c] * 0.3183 * (A.ind[s * 3 + c] + A.lamp[s * 3 + c] + su * SUN.E[c]);
    return h.distance;
  }
  // sample index -> position, normal
  const P = new THREE.Vector3(),
    N = new THREE.Vector3(),
    D = new THREE.Vector3(),
    O = new THREE.Vector3(),
    T = new THREE.Vector3(),
    Bt = new THREE.Vector3();
  const find = (arr, s) => {
    let a = 0,
      b = arr.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      arr[m] <= s ? (a = m) : (b = m - 1);
    }
    return a;
  };
  function sample(s) {
    if (s < mOff[0]) {
      const i = find(qOff, s),
        q = B.quads[i],
        r = rects[i],
        k = s - qOff[i],
        u = ((k % r.w) + 0.5) / r.w,
        v = (((k / r.w) | 0) + 0.5) / r.h;
      P.set(q.o[0] + q.u[0] * u + q.v[0] * v, q.o[1] + q.u[1] * u + q.v[1] * v, q.o[2] + q.u[2] * u + q.v[2] * v);
      N.set(...q.n);
    } else {
      const i = find(mOff, s),
        k = s - mOff[i],
        a = B.meshes[i].geo.attributes;
      P.fromBufferAttribute(a.position, k);
      N.fromBufferAttribute(a.normal, k).normalize();
    }
    O.copy(P).addScaledVector(N, 0.004);
  }
  const sd = new THREE.Vector3(...SUN.dir),
    occ = (o, d, far) => {
      ray.origin.copy(o);
      ray.direction.copy(d);
      return !!bvh.raycastFirst(ray, THREE.DoubleSide, 0, far);
    };
  function lamps(o, n, add) {
    for (const l of B.lights) {
      D.set(l.p[0] - o.x, l.p[1] - o.y, l.p[2] - o.z);
      const d = D.length();
      if (d > 6.5 || d < 0.02) continue;
      D.multiplyScalar(1 / d);
      const nl = n ? n.dot(D) : 1;
      if (nl <= 0) continue;
      const lobe = l.spot ? Math.max(0, D.y) ** 1.1 : 0.6 + 0.4 * D.y;
      if (lobe < 0.01) continue;
      if (occ(o, D, d - 0.06)) continue;
      add((l.I * lobe * nl) / Math.max(d * d, 0.12), D);
    }
  }
  const run = {
    direct(s) {
      sample(s);
      let k = 0;
      const nl = N.dot(sd);
      if (nl > 0)
        for (let i = 0; i < 3; i++) {
          D.copy(sd);
          D.x += (Math.random() - 0.5) * 0.012;
          D.z += (Math.random() - 0.5) * 0.012;
          D.normalize();
          if (!occ(O, D, 100)) k++;
        }
      A.sun[s] = (k / 3) * Math.max(nl, 0);
      lamps(O, N, e => {
        for (let c = 0; c < 3; c++) A.lamp[s * 3 + c] += e * LAMP[c];
      });
    },
    gather(s, { rays }) {
      sample(s);
      T.set(Math.abs(N.x) > 0.8 ? 0 : 1, 0, Math.abs(N.x) > 0.8 ? 1 : 0)
        .cross(N)
        .normalize();
      Bt.crossVectors(N, T);
      let r = 0,
        g = 0,
        b = 0,
        bad = 0;
      const j0 = Math.random(),
        j1 = Math.random();
      for (let i = 0; i < rays; i++) {
        const u = (i + j0) / rays,
          a = 6.28318 * ((i * 0.618034 + j1) % 1),
          q = Math.sqrt(u),
          z = Math.sqrt(1 - u),
          x = q * Math.cos(a),
          y = q * Math.sin(a);
        D.set(T.x * x + Bt.x * y + N.x * z, T.y * x + Bt.y * y + N.y * z, T.z * x + Bt.z * y + N.z * z);
        trace(O, D);
        if (back) bad++;
        const m = Math.min(1, 9 / Math.max(out[0], out[1], out[2], 1e-6));
        r += out[0] * m;
        g += out[1] * m;
        b += out[2] * m;
      }
      const k = Math.PI / rays;
      A.next[s * 3] = r * k;
      A.next[s * 3 + 1] = g * k;
      A.next[s * 3 + 2] = b * k;
      A.bad[s] = bad / rays;
    },
    probe(i, { rays }) {
      const { nx, nz, ys } = PROBE,
        x = i % nx,
        z = ((i / nx) | 0) % nz,
        y = (i / (nx * nz)) | 0,
        o = i * 19;
      O.set(PROBE.x0 + x * PROBE.step, ys[y], PROBE.z0 + z * PROBE.step);
      const e = new Float64Array(18);
      let bad = 0;
      const put = (d, c0, c1, c2) => {
        const q = [d.x, -d.x, d.y, -d.y, d.z, -d.z];
        for (let a = 0; a < 6; a++)
          if (q[a] > 0) {
            e[a * 3] += c0 * q[a];
            e[a * 3 + 1] += c1 * q[a];
            e[a * 3 + 2] += c2 * q[a];
          }
      };
      for (let k = 0; k < rays; k++) {
        const c = 1 - (2 * (k + 0.5)) / rays,
          q = Math.sqrt(1 - c * c),
          a = k * 2.399963;
        D.set(q * Math.cos(a), c, q * Math.sin(a));
        trace(O, D);
        if (back) bad++;
        const w = 12.566 / rays;
        put(D, out[0] * w, out[1] * w, out[2] * w);
      }
      lamps(O, null, (v, d) => put(d, v * LAMP[0], v * LAMP[1], v * LAMP[2]));
      for (let k = 0; k < 18; k++) A.probe[o + k] = e[k];
      A.probe[o + 18] = bad / rays < 0.12 ? 1 : 0;
    },
  };
  parentPort.on('message', ({ job, total }) => {
    const step = job.t === 'probe' ? 16 : 2048;
    for (;;) {
      const a = Atomics.add(ctr, 0, step);
      if (a >= total) break;
      for (let s = a; s < Math.min(total, a + step); s++) run[job.t](s, job);
    }
    parentPort.postMessage('ok');
  });
  parentPort.postMessage('ready');
}
