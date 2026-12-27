// Simulates the fabric in the house and stores where it settles in src/world/soft-data.js. Run after changing any soft
// furniture: node tools/soft.mjs [all]
// Upholstery and pillows first, then loose cloth, which falls onto the finished upholstery.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
const OUT = new URL('../src/world/soft-data.js', import.meta.url),
  { sqrt, max, min, abs, hypot } = Math;
if (isMainThread) {
  const old = process.argv[2] === 'all' ? {} : (await import(OUT.href)).default,
    data = {};
  let t0 = Date.now();
  if (process.argv[2] === 'all') fs.writeFileSync(OUT, 'export default {};\n');
  const save = d =>
    fs.writeFileSync(
      OUT,
      '// made by tools/soft.mjs\nexport default {\n' +
        Object.entries(d)
          .map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v))
          .join(',\n') +
        '\n};\n',
    );
  const build = async () =>
    new Promise((ok, no) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { build: 1 } });
      w.once('message', ok);
      w.once('error', no);
    }); // a fresh worker sees the file just written
  const pool = (jobs, n) =>
    new Promise((ok, no) => {
      let i = 0,
        left = jobs.length;
      if (!left) return ok();
      jobs.sort((a, b) => b.pos.length - a.pos.length);
      for (let k = 0; k < min(n, jobs.length); k++) {
        const w = new Worker(new URL(import.meta.url), { workerData: {} });
        const next = () => (i < jobs.length ? w.postMessage(jobs[i++]) : w.terminate());
        w.on('message', r => {
          data[r.key] = r.d;
          console.log(r.note);
          if (!--left) ok();
          next();
        });
        w.on('error', no);
        next();
      }
    });
  const N = min(12, os.cpus().length - 3);
  Object.assign(data, old);
  let r = await build();
  await pool(
    r.jobs.filter(j => j.spec.kind !== 'cloth'),
    N,
  );
  save(data);
  console.log('upholstery', Date.now() - t0, 'ms');
  r = await build();
  await pool(
    r.jobs.filter(j => j.spec.kind === 'cloth'),
    N,
  );
  const used = {};
  for (const k of r.keys) if (data[k]) used[k] = data[k];
  save(used);
  console.log(
    'done',
    Date.now() - t0,
    'ms',
    Object.keys(used).length,
    'pieces',
    ((fs.statSync(OUT).size / 1024) | 0) + ' KB',
  );
  process.exit(0);
} else if (workerData.build) {
  const { rec } = await import('../src/world/soft.js'),
    { default: D } = await import('../src/world/soft-data.js'),
    { buildHouse } = await import('../src/world/house.js');
  rec.on = true;
  const keys = [];
  rec.seen = keys;
  const B = buildHouse();
  const jobs = rec.jobs.map(j => {
    const g = j.geo,
      o = {
        key: j.key,
        spec: j.spec,
        pos: j.pos ?? g.attributes.position.array.slice(),
        uv: g.attributes.uv.array.slice(),
        idx: Uint32Array.from(g.index.array),
      };
    if (j.spec.kind === 'cloth') o.solid = around(B, j, o.pos);
    return o;
  });
  parentPort.postMessage({ jobs, keys });
} else
  parentPort.on('message', j => {
    const t = Date.now(),
      p = j.spec.kind === 'cloth' ? cloth(j) : closed(j),
      o = [1e9, 1e9, 1e9];
    let s = 0;
    for (let i = 0; i < p.length; i++) o[i % 3] = min(o[i % 3], p[i]);
    for (let i = 0; i < p.length; i++) s = max(s, p[i] - o[i % 3]);
    s /= 65535;
    const q = new Uint16Array(p.length);
    for (let i = 0; i < p.length; i++) q[i] = Math.round((p[i] - o[i % 3]) / s);
    parentPort.postMessage({
      key: j.key,
      d: { n: p.length / 3, o: o.map(x => +x.toFixed(5)), s, p: Buffer.from(q.buffer).toString('base64') },
      note: `${j.spec.kind} ${p.length / 3} points ${Date.now() - t} ms  ${j.key.slice(0, 70)}`,
    });
  });

/** every solid triangle near a cloth, from the pieces placed before it */
function around(B, j, pos) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9],
    T = [],
    m = 0.5;
  for (let i = 0; i < pos.length; i++) {
    lo[i % 3] = min(lo[i % 3], pos[i]);
    hi[i % 3] = max(hi[i % 3], pos[i]);
  }
  lo[1] -= 1;
  const hit = t =>
      [0, 1, 2].every(c => max(t[c], t[c + 3], t[c + 6]) > lo[c] - m && min(t[c], t[c + 3], t[c + 6]) < hi[c] + m),
    put = t => {
      if (hit(t)) T.push(...t);
    };
  for (const q of B.meshes.slice(0, j.before)) {
    if (q.geo.userData.cloth) continue; // a sheet has no inside, so what lies under it does the holding
    const p = q.geo.attributes.position.array,
      ix = q.geo.index?.array,
      n = ix ? ix.length : p.length / 3;
    for (let i = 0; i < n; i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) {
        const v = (ix ? ix[i + k] : i + k) * 3;
        t.push(p[v], p[v + 1], p[v + 2]);
      }
      put(t);
    }
  }
  for (const q of B.quads.slice(0, j.quads)) {
    const a = q.o,
      b = a.map((x, c) => x + q.u[c]),
      c = b.map((x, k) => x + q.v[k]),
      d = a.map((x, k) => x + q.v[k]);
    put([...a, ...b, ...c]);
    put([...a, ...c, ...d]);
  }
  return Float32Array.from(T);
}
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
/** join vertices that share a place */
function weld(pos, idx) {
  const m = new Map(),
    id = new Uint32Array(pos.length / 3),
    P = [];
  for (let i = 0; i < id.length; i++) {
    const k = [0, 1, 2].map(c => Math.round(pos[i * 3 + c] * 2e4)).join();
    if (!m.has(k)) {
      m.set(k, P.length / 3);
      P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    }
    id[i] = m.get(k);
  }
  const T = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [id[idx[i]], id[idx[i + 1]], id[idx[i + 2]]];
    if (a !== b && b !== c && a !== c) T.push(a, b, c);
  }
  return { id, P: Float64Array.from(P), T: Uint32Array.from(T) };
}
/** edges, plus the pair of corners facing each other across every edge */
function edges(T) {
  const m = new Map();
  for (let i = 0; i < T.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = T[i + k],
        b = T[i + ((k + 1) % 3)],
        c = T[i + ((k + 2) % 3)],
        q = a < b ? a * 1e6 + b : b * 1e6 + a;
      (m.get(q) || m.set(q, [min(a, b), max(a, b)]).get(q)).push(c);
    }
  return [...m.values()];
}
const shuffle = (L, R) => {
  for (let i = L.length - 1; i > 0; i--) {
    const j = (R() * (i + 1)) | 0;
    [L[i], L[j]] = [L[j], L[i]];
  }
  return L;
};
const pack = L => ({
  a: Uint32Array.from(L, x => x[0]),
  b: Uint32Array.from(L, x => x[1]),
  l: Float64Array.from(L, x => x[2]),
  k: Float64Array.from(L, x => x[3]),
});
function solve(X, C) {
  const { a, b, l, k } = C;
  for (let i = 0; i < a.length; i++) {
    const p = a[i] * 3,
      q = b[i] * 3,
      x = X[q] - X[p],
      y = X[q + 1] - X[p + 1],
      z = X[q + 2] - X[p + 2],
      d = sqrt(x * x + y * y + z * z) + 1e-9,
      s = ((d - l[i]) / d) * 0.5 * k[i];
    X[p] += x * s;
    X[p + 1] += y * s;
    X[p + 2] += z * s;
    X[q] -= x * s;
    X[q + 1] -= y * s;
    X[q + 2] -= z * s;
  }
}
function normals(X, T, N) {
  N.fill(0);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3,
      b = T[i + 1] * 3,
      c = T[i + 2] * 3,
      ux = X[b] - X[a],
      uy = X[b + 1] - X[a + 1],
      uz = X[b + 2] - X[a + 2],
      vx = X[c] - X[a],
      vy = X[c + 1] - X[a + 1],
      vz = X[c + 2] - X[a + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      N[v] += x;
      N[v + 1] += y;
      N[v + 2] += z;
    }
  }
  for (let i = 0; i < N.length; i += 3) {
    const d = hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= d;
    N[i + 1] /= d;
    N[i + 2] /= d;
  }
}
/** slow wandering noise, so no two seams pucker alike */
const drift = (x, y, z, s) =>
  0.5 * Math.sin(x * 9.1 + s) * Math.sin(z * 7.3 - s * 1.7 + y * 5) + 0.5 * Math.sin(x * 4.3 - z * 5.9 + s * 2.3);

function closed({ pos, uv, idx, spec }) {
  const { id, P, T } = weld(pos, idx),
    n = P.length / 3,
    X = P.slice(),
    V = new Float64Array(n * 3),
    N0 = new Float64Array(n * 3),
    N = new Float64Array(n * 3),
    R = rng(spec.sd + 7),
    E = edges(T),
    L = [],
    B = [],
    { w, h, d, t, raw } = spec,
    pad = spec.kind === 'pad';
  normals(X, T, N0);
  const flat = new Float64Array(n * 3),
    side = new Int8Array(n),
    uvn = new Float64Array(n * 2),
    Q = sqrt(id.length / 2);
  for (let i = 0; i < id.length; i++) {
    const v = id[i] * 3;
    if (pad) {
      flat[v] = raw[i * 3];
      flat[v + 1] = raw[i * 3 + 1];
      flat[v + 2] = raw[i * 3 + 2];
    } else {
      flat[v] = uv[i * 2] - w / 2;
      flat[v + 1] = uv[i * 2 + 1] - h / 2;
      side[id[i]] = i < id.length / 2 ? 1 : -1;
      const k = i % (Q * Q);
      uvn[id[i] * 2] = ((k % Q) / (Q - 1)) * 2 - 1;
      uvn[id[i] * 2 + 1] = (Math.floor(k / Q) / (Q - 1)) * 2 - 1;
    }
  }
  const D = (A, a, b) => hypot(A[a * 3] - A[b * 3], A[a * 3 + 1] - A[b * 3 + 1], A[a * 3 + 2] - A[b * 3 + 2]),
    sx = pad ? w / 2 - spec.r * 0.3 : 0,
    onSeam = v =>
      pad ? spec.seam && abs(abs(flat[v * 3]) - sx) < 1e-6 : max(abs(uvn[v * 2]), abs(uvn[v * 2 + 1])) > 0.999;
  for (const [a, b, c, e] of E) {
    const x = (flat[a * 3] + flat[b * 3]) / 2,
      y = (flat[a * 3 + 1] + flat[b * 3 + 1]) / 2,
      z = (flat[a * 3 + 2] + flat[b * 3 + 2]) / 2,
      s = onSeam(a) && onSeam(b);
    let l;
    if (pad) {
      const q = max(0, sx - abs(x)),
        near = spec.seam ? Math.exp(-q / 0.085) : 0.3,
        wob = 1 + 0.8 * drift(x, y, z, spec.sd);
      l = D(P, a, b) * (s ? 0.975 : 1 + (0.008 + 0.034 * near) * spec.full * wob);
    } else l = D(flat, a, b) * (s ? 0.965 : 1.022);
    L.push([a, b, l, 1]);
    if (e !== undefined && !onSeam(a) && !onSeam(b))
      B.push([c, e, pad ? D(P, c, e) * 1.01 : D(flat, c, e), pad ? 0.16 : 0.08]);
  }
  const CL = pack(shuffle(L, R)),
    CB = pack(shuffle(B, R));
  for (let i = 0; i < n; i++) {
    const z = pad
      ? 0.0016 * (R() - 0.5)
      : side[i] * 0.02 * max(0, (1 - ((2 * flat[i * 3]) / w) ** 2) * (1 - ((2 * flat[i * 3 + 1]) / h) ** 2)) +
        0.003 * (R() - 0.5);
    for (let c = 0; c < 3; c++)
      X[i * 3 + c] = pad ? P[i * 3 + c] + N0[i * 3 + c] * z : [flat[i * 3], flat[i * 3 + 1], z][c];
  }
  const S = pad ? 900 : 1500,
    Y = X.slice(),
    goal = pad ? 0 : w * h * t * 0.46,
    lo = -0.007,
    hi = 0.012;
  for (let s = 0; s < S; s++) {
    if (s % 3 === 0) normals(X, T, N);
    let push = pad ? 1.2e-5 : 0;
    if (!pad) {
      let vol = 0;
      for (let i = 0; i < T.length; i += 3) {
        const a = T[i] * 3,
          b = T[i + 1] * 3,
          c = T[i + 2] * 3;
        vol +=
          X[a] * (X[b + 1] * X[c + 2] - X[b + 2] * X[c + 1]) +
          X[a + 1] * (X[b + 2] * X[c] - X[b] * X[c + 2]) +
          X[a + 2] * (X[b] * X[c + 1] - X[b + 1] * X[c]);
      }
      push = max(-2e-4, min(3e-4, ((goal - vol / 6) / goal) * 1.2e-3));
    }
    const damp = s < S * 0.75 ? 0.985 : 0.93;
    for (let i = 0; i < n * 3; i++) {
      const v = (X[i] - Y[i]) * damp;
      Y[i] = X[i];
      X[i] += max(-0.004, min(0.004, v)) + N[i] * push;
    }
    solve(X, CL);
    solve(X, CB);
    solve(X, CL);
    if (!pad)
      for (let i = 0; i < n; i++)
        if (onSeam(i)) {
          const a = i * 3;
          X[a] += (flat[a] * 0.965 - X[a]) * 0.05;
          X[a + 1] += (flat[a + 1] * 0.965 - X[a + 1]) * 0.05;
        } // the filling reaches into the corners
    if (pad)
      for (let i = 0; i < n; i++) {
        const a = i * 3,
          x = X[a] - P[a],
          y = X[a + 1] - P[a + 1],
          z = X[a + 2] - P[a + 2],
          q = x * N0[a] + y * N0[a + 1] + z * N0[a + 2],
          sm = onSeam(i),
          L0 = sm ? -0.005 : lo,
          H0 = sm ? -0.002 : hi,
          k = q < L0 ? L0 - q : q > H0 ? H0 - q : -q * 0.004;
        X[a] += N0[a] * k - (x - N0[a] * q) * 0.02;
        X[a + 1] += N0[a + 1] * k - (y - N0[a + 1] * q) * 0.02;
        X[a + 2] += N0[a + 2] * k - (z - N0[a + 2] * q) * 0.02;
      }
  }
  return expand(X, id);
}
const expand = (X, id) => {
  const o = new Float64Array(id.length * 3);
  for (let i = 0; i < id.length; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = X[id[i] * 3 + c];
  return o;
};

/**
 * Loose cloth. spec: gather [x, z] pulls it together to that share of its size while it falls, gap is its thickness,
 * stiff its resistance to bending, secs how long it falls, hold keeps uv.y < hold in place
 */
function cloth({ pos, uv, idx, spec, solid }) {
  const { gather, gap = 0.009, stiff = 0.05, secs = 2.8, hold = 0, sd = 5, pins = 0 } = spec,
    n = pos.length / 3,
    X = Float64Array.from(pos),
    Y = X.slice(),
    T = idx,
    R = rng(sd * 97 + 3),
    E = edges(T),
    L = [],
    B = [],
    D = (a, b) => hypot(uv[a * 2] - uv[b * 2], uv[a * 2 + 1] - uv[b * 2 + 1]);
  let step = 0;
  for (const [a, b, c, e] of E) {
    L.push([a, b, D(a, b), 0.95]);
    step += D(a, b) / E.length;
    if (e !== undefined) B.push([c, e, D(c, e), stiff]);
  }
  const CL = pack(shuffle(L, R)),
    CB = pack(shuffle(B, R));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(solid, 3));
  const bvh = new MeshBVH(g, { indirect: true }),
    q = new THREE.Vector3(),
    hit = {},
    W = new Float64Array(n * 4),
    H = 1 / 60,
    SUB = 10,
    h = H / SUB,
    F = Math.round(secs / H);
  let cx = 0,
    cz = 0;
  for (let i = 0; i < n; i++) {
    cx += X[i * 3] / n;
    cz += X[i * 3 + 2] / n;
  }
  for (let i = 0; i < n; i++) {
    X[i * 3 + 1] += 0.004 * R();
    Y[i * 3 + 1] = X[i * 3 + 1];
  }
  const ph = [R() * 6, R() * 6, R() * 6, R() * 6];
  const cell = max(gap * 2, step * 0.8),
    near = cell,
    grid = new Map();
  for (let f = 0; f < F; f++) {
    for (let i = 0; i < n; i++) {
      q.set(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
      const r = bvh.closestPointToPoint(q, hit, 0, 0.12),
        o = i * 4;
      if (!r) {
        W[o] = W[o + 1] = W[o + 2] = 0;
        continue;
      }
      const t = r.faceIndex * 9,
        A = solid,
        ux = A[t + 3] - A[t],
        uy = A[t + 4] - A[t + 1],
        uz = A[t + 5] - A[t + 2],
        vx = A[t + 6] - A[t],
        vy = A[t + 7] - A[t + 1],
        vz = A[t + 8] - A[t + 2];
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const l = hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      let x = q.x - r.point.x,
        y = q.y - r.point.y,
        z = q.z - r.point.z;
      const inside = x * nx + y * ny + z * nz < 0,
        d = hypot(x, y, z);
      if (d > 1e-4 && !(inside && d < 0.002)) {
        const s = (inside ? -1 : 1) / d;
        nx = x * s;
        ny = y * s;
        nz = z * s;
      }
      if (inside && d > 0.06) {
        W[o] = W[o + 1] = W[o + 2] = 0;
        continue;
      }
      W[o] = nx;
      W[o + 1] = ny;
      W[o + 2] = nz;
      W[o + 3] = nx * r.point.x + ny * r.point.y + nz * r.point.z + gap;
    }
    // points of the cloth that come close to each other, but are not neighbours in it
    grid.clear();
    const ck = (x, y, z) => (x + 500) * 1e6 + (y + 500) * 1e3 + z + 500,
      near2 = [];
    for (let i = 0; i < n; i++) {
      const k = ck(Math.floor(X[i * 3] / cell), Math.floor(X[i * 3 + 1] / cell), Math.floor(X[i * 3 + 2] / cell));
      const l = grid.get(k);
      l ? l.push(i) : grid.set(k, [i]);
    }
    for (let i = 0; i < n; i++) {
      const a = Math.floor(X[i * 3] / cell),
        b = Math.floor(X[i * 3 + 1] / cell),
        c = Math.floor(X[i * 3 + 2] / cell);
      for (let x = -1; x < 2; x++)
        for (let y = -1; y < 2; y++)
          for (let z = -1; z < 2; z++) {
            const l = grid.get(ck(a + x, b + y, c + z));
            if (l) for (const j of l) if (j > i && D(i, j) > near * 1.6) near2.push(i, j);
          }
    }
    const u = f / F,
      pull = gather && u < 0.55,
      late = u > 0.7;
    for (let s = 0; s < SUB; s++) {
      const damp = late ? 0.985 : 0.996;
      for (let i = 0; i < n; i++) {
        const a = i * 3;
        if (hold && uv[i * 2 + 1] < hold) continue;
        for (let c = 0; c < 3; c++) {
          let v = (X[a + c] - Y[a + c]) * damp;
          v = max(-0.0035, min(0.0035, v));
          Y[a + c] = X[a + c];
          X[a + c] += v - (c === 1 ? 9.8 * h * h : 0);
        }
        if (pull) {
          const wob = 1 + 0.7 * Math.sin(uv[i * 2] * 8 + ph[0]) * Math.sin(uv[i * 2 + 1] * 7 + ph[1]),
            k = 1 / (F * 0.55 * SUB);
          X[a] += (cx - X[a]) * -Math.log(gather[0]) * k * wob;
          X[a + 2] +=
            (cz - X[a + 2]) *
            -Math.log(gather[1]) *
            k *
            (1 + 0.7 * Math.sin(uv[i * 2] * 6 + ph[2]) * Math.sin(uv[i * 2 + 1] * 9 + ph[3]));
        }
      }
      solve(X, CL);
      solve(X, CB);
      solve(X, CL);
      if (s % 2 === 0)
        for (let k = 0; k < near2.length; k += 2) {
          const a = near2[k] * 3,
            b = near2[k + 1] * 3,
            x = X[b] - X[a],
            y = X[b + 1] - X[a + 1],
            z = X[b + 2] - X[a + 2],
            d2 = x * x + y * y + z * z;
          if (d2 >= near * near || d2 < 1e-12) continue;
          const d = sqrt(d2),
            p = ((near - d) / d) * 0.4;
          X[a] -= x * p;
          X[a + 1] -= y * p;
          X[a + 2] -= z * p;
          X[b] += x * p;
          X[b + 1] += y * p;
          X[b + 2] += z * p;
        }
      for (let i = 0; i < n; i++) {
        const o = i * 4,
          a = i * 3;
        if (hold && uv[i * 2 + 1] < hold) {
          X[a] = Y[a];
          X[a + 1] = Y[a + 1];
          X[a + 2] = Y[a + 2];
          continue;
        }
        const nx = W[o],
          ny = W[o + 1],
          nz = W[o + 2];
        if (!nx && !ny && !nz) continue;
        const d = X[a] * nx + X[a + 1] * ny + X[a + 2] * nz - W[o + 3];
        if (d >= 0) continue;
        const p = min(-d, 0.006);
        X[a] += nx * p;
        X[a + 1] += ny * p;
        X[a + 2] += nz * p;
        const vx = X[a] - Y[a],
          vy = X[a + 1] - Y[a + 1],
          vz = X[a + 2] - Y[a + 2],
          vn = vx * nx + vy * ny + vz * nz,
          tx = vx - nx * vn,
          ty = vy - ny * vn,
          tz = vz - nz * vn,
          still = !pull && tx * tx + ty * ty + tz * tz < 9e-8,
          fr = still ? 1 : pull ? 0.12 : 0.5;
        if (still) {
          X[a] -= tx;
          X[a + 1] -= ty;
          X[a + 2] -= tz;
          Y[a] = X[a] - nx * vn;
          Y[a + 1] = X[a + 1] - ny * vn;
          Y[a + 2] = X[a + 2] - nz * vn;
          continue;
        }
        Y[a] += (vx - nx * vn) * fr;
        Y[a + 1] += (vy - ny * vn) * fr;
        Y[a + 2] += (vz - nz * vn) * fr;
      }
    }
  }
  return X;
}
