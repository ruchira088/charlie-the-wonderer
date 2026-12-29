// Sculpts Charlie as a signed distance field, meshes the skin, and grooms every hair.
// Output: public/charlie/{charlie.json,charlie.bin}. Units are metres, +z is forward, +y up.
// FINE=1 grows the denser, silkier coat of the Mac app into godot/data/charlie instead.
import fs from 'node:fs';
import { BONES, HEAD } from '../src/charlie/rig.js';

// ---------- small vector helpers ----------
const V = (x, y, z) => [x, y, z];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
let seed = 7;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());

// ---------- the sculpt ----------
const H = HEAD;
const prims = [];
const cone = (bone, a, b, ra, rb, k = 0.02) => prims.push({ t: 0, bone, a, b, ra, rb, k });
const ell = (bone, c, r, k = 0.02) => prims.push({ t: 1, bone, c, r, k });
const h = (x, y, z) => add(H, [x, y, z]);

// torso
ell('chest', V(0, 0.185, 0.065), V(0.056, 0.064, 0.066));
cone('spine', V(0, 0.19, 0.05), V(0, 0.19, -0.08), 0.056, 0.052);
ell('hips', V(0, 0.187, -0.105), V(0.053, 0.056, 0.058));
ell('chest', V(0, 0.175, 0.1), V(0.04, 0.045, 0.035));
cone('neck', V(0, 0.205, 0.085), V(0, 0.268, 0.135), 0.046, 0.038, 0.025);
// legs
for (const [s, S] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  cone('fUp' + S, V(s * 0.04, 0.17, 0.075), V(s * 0.044, 0.105, 0.06), 0.03, 0.02, 0.02);
  cone('fLo' + S, V(s * 0.044, 0.105, 0.06), V(s * 0.044, 0.035, 0.07), 0.019, 0.014, 0.01);
  cone('fPaw' + S, V(s * 0.044, 0.03, 0.07), V(s * 0.045, 0.014, 0.082), 0.0145, 0.0135, 0.008);
  cone('hUp' + S, V(s * 0.036, 0.17, -0.115), V(s * 0.044, 0.108, -0.088), 0.038, 0.024, 0.02);
  cone('hLo' + S, V(s * 0.044, 0.105, -0.088), V(s * 0.045, 0.052, -0.142), 0.022, 0.0135, 0.012);
  cone('hMe' + S, V(s * 0.045, 0.052, -0.142), V(s * 0.045, 0.02, -0.134), 0.0135, 0.0125, 0.008);
  cone('hPaw' + S, V(s * 0.045, 0.015, -0.134), V(s * 0.046, 0.013, -0.118), 0.013, 0.0125, 0.008);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0072,
      z = Math.abs(i - 1.5) < 1 ? 0.006 : 0;
    ell('fPaw' + S, V(s * 0.045 + x, 0.0085, 0.094 + z), V(0.0052, 0.0068, 0.0092), 0.003);
    ell('hPaw' + S, V(s * 0.046 + x, 0.0082, -0.108 + z), V(0.005, 0.0065, 0.0088), 0.003);
  }
}
// tail, carried up and over the back
const T = BONES.filter(b => b.n.startsWith('tail')).map(b => b.p);
T.push(add(T.at(-1), sub(T.at(-1), T.at(-2)), 0.9));
for (let i = 0; i < T.length - 1; i++)
  cone('tail' + i, T[i], T[i + 1], lerp(0.013, 0.005, i / 5), lerp(0.013, 0.005, (i + 1) / 5), 0.008);
// head
ell('head', h(0, 0.006, -0.004), V(0.047, 0.042, 0.047), 0.02);
ell('head', h(0, 0.02, 0.016), V(0.035, 0.024, 0.027), 0.015); // brow
ell('jaw', h(0, -0.0375, 0.03), V(0.021, 0.0105, 0.024), 0.006); // broad, rounded chin
cone('head', h(0.024, -0.012, 0.012), h(0.013, -0.02, 0.042), 0.022, 0.015, 0.012); // cheeks
cone('head', h(-0.024, -0.012, 0.012), h(-0.013, -0.02, 0.042), 0.022, 0.015, 0.012);
cone('head', h(0, -0.004, 0.03), h(0, -0.0135, 0.058), 0.0145, 0.0095, 0.01); // bridge
ell('head', h(0.0095, -0.0225, 0.053), V(0.0125, 0.0095, 0.014), 0.006); // lip pads
ell('head', h(-0.0095, -0.0225, 0.053), V(0.0125, 0.0095, 0.014), 0.006);
cone('jaw', h(0, -0.033, 0.012), h(0, -0.0358, 0.05), 0.0145, 0.0085, 0.0022); // lower jaw
// ear leathers: thin flaps hanging from high on the skull
for (const [s, S] of [
  [1, 'L'],
  [-1, 'R'],
]) {
  prims.push({
    t: 2,
    bone: 'ear' + S,
    a: h(s * 0.031, 0.034, -0.004),
    b: h(s * 0.0465, 0.014, -0.002),
    hw: 0.015,
    th: 0.0032,
    k: 0.005,
  });
  prims.push({
    t: 2,
    bone: 'earT' + S,
    a: h(s * 0.0465, 0.014, -0.002),
    b: h(s * 0.047, -0.024, 0.004),
    hw: 0.0185,
    th: 0.003,
    k: 0.004,
  });
}
const EYES = [h(0.0218, 0.0025, 0.0352), h(-0.0218, 0.0025, 0.0352)],
  ER = 0.0077;
const NOSE = h(0, -0.0112, 0.0672),
  NS = 0.94;

function dPrim(q, p) {
  if (q.t === 1) {
    const x = (p[0] - q.c[0]) / q.r[0],
      y = (p[1] - q.c[1]) / q.r[1],
      z = (p[2] - q.c[2]) / q.r[2];
    const k0 = Math.sqrt(x * x + y * y + z * z),
      k1 = Math.hypot(x / q.r[0], y / q.r[1], z / q.r[2]);
    return k1 < 1e-6 ? -Math.min(...q.r) : (k0 * (k0 - 1)) / k1;
  }
  const ax = q.b[0] - q.a[0],
    ay = q.b[1] - q.a[1],
    az = q.b[2] - q.a[2];
  const px = p[0] - q.a[0],
    py = p[1] - q.a[1],
    pz = p[2] - q.a[2];
  const t = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az));
  const dx = px - ax * t,
    dy = py - ay * t,
    dz = pz - az * t;
  if (q.t === 0) return Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(q.ra, q.rb, t);
  const w = q.hw - q.th,
    ez = Math.max(Math.abs(dz) - w, 0); // flap: widened along z
  return Math.sqrt(dx * dx + dy * dy + ez * ez) - q.th;
}
for (const q of prims) {
  // bounding spheres make far primitives nearly free
  if (q.t === 1) {
    q.o = q.c;
    q.R = Math.max(...q.r);
  } else {
    q.o = mix3(q.a, q.b, 0.5);
    q.R = len(sub(q.b, q.a)) / 2 + (q.t ? q.hw + q.th : Math.max(q.ra, q.rb));
  }
}
function sdf(p) {
  let d = 1;
  for (const q of prims) {
    const lo = Math.hypot(p[0] - q.o[0], p[1] - q.o[1], p[2] - q.o[2]) - q.R;
    if (lo > d + q.k) continue;
    const e = dPrim(q, p),
      m = Math.max(q.k - Math.abs(d - e), 0) / q.k;
    d = Math.min(d, e) - (m * m * m * q.k) / 6;
  }
  for (const e of EYES) {
    // sockets
    const s = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) - ER * 0.97;
    const m = Math.max(0.004 - Math.abs(d + s), 0) / 0.004;
    d = Math.max(d, -s) + (m * m * m * 0.004) / 6;
    // the inner corner slopes up to the nose rather than being a wall
    const sd = Math.sign(e[0]),
      b = Math.hypot(p[0] - e[0] + sd * 0.0015, p[1] - e[1] + 0.0005, p[2] - e[2] - 0.0125) - 0.0135,
      mb = Math.max(0.005 - Math.abs(d + b), 0) / 0.005;
    d = Math.max(d, -b) + (mb * mb * mb * 0.005) / 6;
  }
  return d;
}
const grad = (p, f = sdf, e = 0.0008) =>
  norm([
    f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]),
    f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]),
    f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]),
  ]);

// ---------- surface nets ----------
function surfaceNets(f, lo, hi, s) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1),
    [nx, ny, nz] = n;
  const D = new Float32Array(nx * ny * nz),
    id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) D[id(i, j, k)] = f([lo[0] + i * s, lo[1] + j * s, lo[2] + k * s]);
  const vi = new Int32Array(D.length).fill(-1),
    pos = [],
    idx = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let c = 0,
          x = 0,
          y = 0,
          z = 0;
        const edge = (a, b, c0, c1, c2, ax) => {
          const da = D[a],
            db = D[b];
          if (da < 0 !== db < 0) {
            const t = da / (da - db);
            x += c0 + (ax === 0 ? t : 0);
            y += c1 + (ax === 1 ? t : 0);
            z += c2 + (ax === 2 ? t : 0);
            c++;
          }
        };
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            edge(id(i, j + a, k + b), id(i + 1, j + a, k + b), 0, a, b, 0);
            edge(id(i + a, j, k + b), id(i + a, j + 1, k + b), a, 0, b, 1);
            edge(id(i + a, j + b, k), id(i + a, j + b, k + 1), a, b, 0, 2);
          }
        if (c) {
          vi[id(i, j, k)] = pos.length;
          pos.push([lo[0] + (i + x / c) * s, lo[1] + (j + y / c) * s, lo[2] + (k + z / c) * s]);
        }
      }
  const quad = (a, b, c, d, flip) => (flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s0 = D[id(i, j, k)] < 0;
        if (s0 !== D[id(i + 1, j, k)] < 0)
          quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s0);
        if (s0 !== D[id(i, j + 1, k)] < 0)
          quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s0);
        if (s0 !== D[id(i, j, k + 1)] < 0)
          quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s0);
      }
  for (const p of pos)
    for (let q = 0; q < 2; q++) {
      const d = f(p),
        g = grad(p, f, s * 0.3);
      for (let a = 0; a < 3; a++) p[a] -= g[a] * d * 0.8;
    }
  return { pos, idx, nor: pos.map(p => grad(p, f, s * 0.5)) };
}

// ---------- skin weights ----------
const boneId = Object.fromEntries(BONES.map((b, i) => [b.n, i]));
function weights(p) {
  const m = new Map();
  for (const q of prims) {
    const d = Math.max(dPrim(q, p), 0),
      i = boneId[q.bone];
    if (!(m.get(i) <= d)) m.set(i, d);
  }
  const isL = p[0] >= 0;
  const e = [...m]
    .filter(([i]) => {
      const n = BONES[i].n;
      return !((n.endsWith('L') && !isL) || (n.endsWith('R') && isL));
    })
    .map(([i, d]) => [i, 1 / (d + 0.0035) ** 3])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  while (e.length < 4) e.push([0, 0]);
  const s = e.reduce((a, x) => a + x[1], 0);
  return [e.map(x => x[0]), e.map(x => x[1] / s)];
}
const HEADB = new Set(['head', 'jaw', 'earL', 'earR', 'earTL', 'earTR'].map(n => boneId[n]));

console.time('skin');
const skin = surfaceNets(sdf, [-0.105, -0.006, -0.235], [0.105, 0.375, 0.255], 0.0026);
console.timeEnd('skin');
const W = skin.pos.map(weights);

// ---------- nose ----------
const noseF = p => {
  let x = (p[0] - NOSE[0]) / NS,
    y = (p[1] - NOSE[1]) / NS,
    z = (p[2] - NOSE[2]) / NS;
  const ax = Math.abs(x);
  const E = (cx, cy, cz, rx, ry, rz, X = ax) => {
    const a = (X - cx) / rx,
      b = (y - cy) / ry,
      c = (z - cz) / rz,
      k = Math.hypot(a, b, c),
      g = Math.hypot(a / rx, b / ry, c / rz);
    return g < 1e-6 ? -0.005 : (k * (k - 1)) / g;
  };
  const sm = (a, b, k) => {
    const m = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (m * m * m * k) / 6;
  };
  let d = E(0, 0.0012, -0.002, 0.0088, 0.0062, 0.0088, x);
  d = sm(d, E(0.0056, -0.0012, 0.0012, 0.0046, 0.0048, 0.0056), 0.0035);
  d = sm(d, E(0, -0.0045, 0.0005, 0.0032, 0.0042, 0.0052, x), 0.003);
  const cut = (a, b, k) => {
    const m = Math.max(k - Math.abs(a + b), 0) / k;
    return Math.max(a, -b) + (m * m * m * k) / 6;
  };
  d = cut(d, E(0.0046, -0.0012, 0.0068, 0.0019, 0.0022, 0.0036), 0.0016); // nostril
  d = cut(d, E(0.0078, -0.0028, 0.0042, 0.0032, 0.0009, 0.0034), 0.0012); // the comma slit
  d = cut(d, E(0, -0.0045, 0.0068, 0.0005, 0.0065, 0.0026, x), 0.0016); // philtrum
  return d * NS;
};
const nose = surfaceNets(noseF, add(NOSE, [-0.016, -0.015, -0.017]), add(NOSE, [0.016, 0.0135, 0.0135]), 0.00045);

// ---------- groom ----------
const STAR = h(0, -0.004, 0.052); // facial hair radiates from the bridge of the nose
const PTS = 10,
  FINE = !!process.env.FINE,
  FOLDER = FINE ? 'godot/data/charlie' : 'public/charlie',
  N = +(process.env.N || (FINE ? 1000000 : 580000));
const WHITE = [0.95, 0.932, 0.9],
  CREAM = [0.93, 0.87, 0.775],
  PEACH = [0.86, 0.69, 0.55],
  STAIN = [0.55, 0.4, 0.29],
  TAUPE = [0.52, 0.465, 0.42],
  SOOT = [0.25, 0.205, 0.18],
  RUST = [0.4, 0.29, 0.215],
  STRAW = [0.915, 0.845, 0.715];
function region(p, n, wi) {
  const b = BONES[wi].n,
    q = sub(p, H),
    ax = Math.abs(q[0]);
  const o = {
    dir: [0, -0.5, -1],
    len: 0.032,
    lift: 0.35,
    g: 0.25,
    wave: 0.5,
    clump: 0.6,
    w: 1,
    dens: 1,
    col: WHITE,
    tuft: 0,
  };
  if (b.startsWith('ear')) {
    const down = ss(0.03, -0.03, q[1]);
    Object.assign(o, {
      dir: [Math.sign(q[0]) * lerp(0.02, -0.1, down), -1, 0.12],
      len: lerp(0.098, 0.066, down) * lerp(0.4, 1.52, rnd() ** 1.1) * (1 + 0.42 * noise(p, 95, 83)),
      lift: 0.25,
      g: 0.82,
      wave: 0.36,
      clump: 0.8,
      w: 0.76,
      dens: 6.4,
      sleek: 1,
    });
    o.col = mix3(WHITE, STRAW, clamp(0.5 + 0.55 * noise(p, 130, 19) + 0.35 * down + 0.18 * gauss()));
  } else if (b === 'head' || b === 'jaw') {
    const away = sub(p, STAR),
      up = ss(0.01, 0.03, q[1]),
      back = ss(0.012, -0.02, q[2]),
      side = ss(0.006, 0.028, ax),
      sx = Math.sign(q[0] + 0.002 * gauss());
    const dn = len(sub(p, NOSE)),
      crown = ss(0.03, 0.044, q[1]) * (1 - side);
    // muzzle and cheeks: short, soft, standing out from the nose like petals
    o.dir = away;
    o.w = 0.62;
    o.wave = 0.5;
    o.clump = 0.34;
    o.g = 0.08;
    o.lift = 0.46;
    o.len = lerp(0.0065, 0.02, ss(0.01, 0.042, dn));
    o.col = mix3(WHITE, CREAM, clamp(0.35 + 0.6 * noise(p, 60, 29)) * ss(0.012, 0.03, dn));
    if (q[1] < -0.012 && q[2] > 0) {
      // moustache rounds outwards into the cheeks
      const s = ss(-0.012, -0.026, q[1]);
      o.dir = add(norm(away), [sx * lerp(0.35, 0.6, ss(0, 0.014, ax)), -0.95, 0.05], s);
      o.len = lerp(o.len, 0.0245 * lerp(0.6, 1.15, rnd()), s * ss(0.004, 0.015, ax));
      o.g = 0.3;
      o.lift = 0.52;
      o.clump = lerp(0.34, 0.62, s);
      o.wave = lerp(0.5, 0.95, s);
      {
        const jowl = s * ss(0.04, 0.014, q[2]) * ss(0.012, 0.024, ax);
        o.len = lerp(o.len, 0.036 * lerp(0.6, 1.1, rnd()), jowl);
        o.clump = lerp(o.clump, 0.58, jowl);
        o.wave = lerp(o.wave, 0.95, jowl);
      }
      if (q[2] > 0.044) o.len = Math.min(o.len, lerp(0.0042, 0.015, ss(0.006, 0.016, ax)));
      if (q[2] > 0.044 && ax < 0.013) o.clump = 0.12;
      // food and tears stain the tips of the moustache
      const edge = s * ss(0.005, 0.011, ax) * ss(0.03, 0.019, ax) * ss(0.02, 0.036, q[2]);
      o.tip = clamp(edge * (0.05 + 0.85 * noise(p, 150, 37) + 0.5 * rnd()));
      if (edge > 0.55 && q[1] < -0.02 && rnd() < 0.05) {
        o.len = lerp(0.013, 0.024, rnd());
        o.wave = 2.4;
        o.clump = 0.2;
        o.lift = 0.6;
        o.w = 0.8;
        o.g = 0.5;
        o.wisp = 1;
        o.tip = 0.7;
      }
      o.stain = Math.exp(-(((q[1] + 0.031) / 0.0095) ** 2)) * ss(0.03, 0.046, q[2]) * ss(0.006, 0.014, ax) * 0.5;
    }
    if (b === 'jaw' || (q[1] < -0.032 && !o.wisp)) {
      o.tip = 0;
      o.dir = [q[0] * 26, -1, 0.45];
      o.len = lerp(0.0135, 0.046, ss(0.054, 0.016, q[2])) * lerp(0.65, 1.1, rnd());
      o.g = 0.2;
      o.lift = 0.62;
      o.clump = 0.7;
      o.wave = 1.35;
      o.mess = 1.9;
      o.w = 0.75;
      o.stain = 0.3 * ss(0.03, 0.044, q[2]) * ss(-0.037, -0.031, q[1]) * ss(0.004, 0.012, ax);
    }
    if (up > 0) {
      // short smooth forehead, a parting, then long curtains that run into the ears
      const flat = [sx * (0.35 + 0.5 * side), 1 - 1.5 * side, -0.55 - 0.3 * crown];
      o.dir = mix3(norm(away), flat, ss(0, 0.7, up));
      const fore = lerp(0.0085, 0.02, ss(0.012, 0.04, q[1])),
        curtain = lerp(0.048, 0.124, rnd() ** 0.95) * (1 + 0.3 * noise(p, 95, 83));
      o.len = lerp(o.len, lerp(fore, curtain, ss(0.35, 0.9, side) * ss(0.018, 0.032, q[1])), up);
      o.len = lerp(o.len, 0.025 * lerp(0.55, 1.3, rnd()), crown);
      o.lift = lerp(0.34, 0.5, side);
      o.g = lerp(0.06, 0.72, side * up);
      o.sleek = side * up;
      o.w = lerp(0.68, lerp(0.76, 0.85, crown), Math.max(side, crown));
      o.clump = lerp(lerp(0.42, 0.62, crown), 0.81, side);
      o.wave = lerp(0.45, 0.36, side);
      o.tuft = crown * 0.3;
      o.col = mix3(WHITE, STRAW, clamp(0.38 + 0.5 * noise(p, 130, 19) + 0.15 * gauss()) * side * up);
    }
    if (back > 0) {
      o.dir = mix3(o.dir, [q[0] * 9, -1, -0.55], back);
      o.len = lerp(o.len, 0.042, back);
      o.g = lerp(o.g, 0.42, back);
      o.w = lerp(o.w, 0.95, back);
    }
    {
      // short dark fur between the nose and the lip
      const lip = Math.exp(-((ax / 0.0085) ** 2)) * ss(-0.014, -0.02, q[1]) * ss(0.046, 0.054, q[2]);
      if (b === 'head') {
        o.col = mix3(o.col, SOOT, clamp(lip * 1.1) * (0.5 + 0.5 * rnd()));
        o.len *= lerp(1, 0.75, lip);
      }
    }
    // colour: warm taupe around the eyes, a pinkish stop between them, faint tear marks beside the nose
    const ei = q[0] > 0 ? 0 : 1,
      e = EYES[ei],
      v = sub(p, e),
      eye = len(v),
      sd = ei ? -1 : 1,
      inner = -v[0] * sd;
    const ring = Math.exp(-((Math.max(eye - ER, 0) / 0.0075) ** 2)),
      between = Math.exp(-((ax / 0.01) ** 2) - ((q[1] - 0.009) / 0.011) ** 2) * ss(0.018, 0.034, q[2]);
    const tear =
      Math.exp(-(((inner - 0.0065) / 0.0042) ** 2) - ((v[1] + 0.0105) / 0.0065) ** 2) * ss(0.02, 0.035, q[2]);
    const cheek = Math.exp(-(((v[0] * sd - 0.01) / 0.01) ** 2) - ((v[1] + 0.006) / 0.012) ** 2);
    o.col = mix3(
      o.col,
      TAUPE,
      clamp(
        ring * (FINE ? 0.5 : 0.8) +
          cheek * (FINE ? 0.28 : 0.5) +
          0.22 * Math.exp(-((Math.max(eye - ER, 0) / 0.014) ** 2)),
      ) *
        (0.5 + 0.6 * rnd()) *
        lerp(1, FINE ? 0.08 : 0.5, ss(ER * (FINE ? 0.1 : 0.5), ER * (FINE ? 1 : 1.5), v[1])),
    ); // shade sits below and beside the eye, the brow stays light
    o.col = mix3(o.col, PEACH, clamp(between * 0.6) * (0.4 + 0.7 * rnd()));
    o.col = mix3(o.col, STAIN, clamp(tear * 0.8) * rnd());
    if (eye < ER + 0.01) {
      // fine fur grows right up to the rims
      o.len = Math.min(o.len, lerp(0.0045, 0.01, ss(ER, ER + 0.01, eye)));
      o.clump = 0.25;
      o.wave = 0.3;
      // dark, damp fur along the rim itself
      o.col = mix3(
        o.col,
        SOOT,
        ss(ER + (FINE ? 0.0026 : 0.0042), ER + 0.0008, eye) *
          (0.45 + 0.5 * rnd()) *
          (FINE ? lerp(1, 0.15, ss(0, ER, v[1])) : 1),
      );
      if (v[1] > ER * 0.3) {
        const outer = ss(-ER * 0.6, ER, -inner);
        o.dir = [sd * lerp(-0.1, 1, outer), lerp(1.2, -0.1, outer), 0.05];
        o.lift = lerp(0.2, 0.3, outer);
      } else {
        o.dir = [v[0] * 90, v[1] * 90 - 0.25, -0.1];
        o.lift = 0.26;
      }
      if (v[1] > ER * 0.45 && eye < ER + 0.0062 && rnd() < (FINE ? 0.14 : 0.5)) {
        o.dir = [sd * lerp(0.25, 1, ss(-ER, ER, -inner)), -0.75, 0.5];
        o.len = lerp(0.004, 0.0105, rnd());
        o.lift = lerp(0.3, 0.65, rnd());
        o.g = 0.4;
        o.wave = 0.7;
        o.w *= 0.8;
        o.fringe = 1;
      } // brow fur hangs over the upper lid
      if (inner > 0)
        o.col = mix3(o.col, SOOT, ss(0.3, 0.8, inner / eye) * ss(ER + 0.008, ER + 0.001, eye) * 0.9 * Math.sqrt(rnd()));
    }
    if (o.wisp) o.col = mix3(CREAM, RUST, 0.35 + 0.55 * rnd());
    if (o.stain) o.col = mix3(o.col, STAIN, clamp(o.stain * rnd() * 1.35));
  } else if (b.startsWith('tail')) {
    // slim at the root, then long wavy ribbons that all fall to the same side and back
    const t = clamp((+b[4] + 0.5) / 5),
      full = ss(0.08, 0.45, t),
      tip = ss(0.7, 1, t);
    Object.assign(o, {
      dir: [0.65 + 0.6 * noise(p, 70, 47), -0.35, -1],
      len: lerp(0.04, lerp(0.124, 0.078, tip), full) * lerp(0.4, 1.25, rnd() ** 0.9) * (1 + 0.35 * noise(p, 110, 53)),
      lift: lerp(0.38, 0.15, tip),
      g: lerp(0.4, 0.92, full),
      wave: lerp(0.7, 1.35, full),
      clump: 0.68,
      dens: lerp(1.6, 2.5, full),
      w: 0.76,
      sleek: lerp(0.8, 1, tip),
      mess: 1.2,
    });
    o.col = mix3(WHITE, STRAW, clamp(0.18 + 0.5 * noise(p, 90, 19) + 0.12 * gauss()) * full);
  } else if (b === 'neck') {
    Object.assign(o, {
      dir: [p[0] * 6, -1, p[2] > 0.115 ? 0.25 : -0.7],
      len: 0.064 * lerp(0.6, 1.15, rnd()),
      g: 0.34,
      lift: 0.66,
      wave: 1.7,
      clump: 0.95,
      dens: 1.9,
      mess: 3.2,
      sleek: 0.45,
    });
    {
      const nape = ss(0.15, 0.6, n[1]) * ss(0.115, 0.095, p[2]);
      o.dir = mix3(o.dir, [p[0] * 5, -0.1, -1], nape);
      o.len *= lerp(1, 1.35, nape);
      o.dens = lerp(o.dens, 3.2, nape);
      o.lift = lerp(o.lift, 0.42, nape);
      o.mess = lerp(o.mess, 1, nape);
      o.wave = lerp(o.wave, 1, nape);
    } // the nape lies backwards over the collar, so a bowed head shows no skin
  } else if (/^[fh](Up|Lo|Me|Paw)/.test(b)) {
    const paw = b.includes('Paw'),
      lo = /Lo|Me/.test(b);
    Object.assign(o, {
      dir: [n[0] * 0.4, -1, n[2] * 0.3 - 0.12],
      len: paw ? 0.017 : lo ? 0.033 : 0.052,
      lift: paw ? 0.24 : 0.3,
      g: paw ? 0.24 : 0.42,
      wave: paw ? 0.35 : 1.35,
      clump: paw ? 0.84 : lo ? 0.7 : 0.6,
      mess: paw ? 1 : 1.5,
      sleek: paw ? 0 : 0.35,
      dens: paw ? 2.1 : lo ? 1.7 : 1.15,
      w: 0.95,
    });
    if (paw) {
      o.col = mix3(WHITE, CREAM, 0.5 * rnd());
      if (n[1] < -0.5) o.dens = 0;
      if (p[2] > 0.096 || (p[2] < -0.05 && p[2] > -0.106)) o.len = 0.006;
    }
  } else {
    const under = ss(0.165, 0.135, p[1]),
      front = ss(0.075, 0.115, p[2]);
    o.dir = mix3([n[0] * 0.35, -0.42 - 0.5 * Math.abs(n[0]), -1], [p[0] * 7, -1, 0.3], front);
    Object.assign(o, {
      len: lerp(0.043, 0.056, Math.max(under, front)) * lerp(1.22, 1.4, front),
      g: lerp(0.4, 0.55, under),
      lift: lerp(0.26, 0.5, front),
      wave: lerp(lerp(1.25, 1.4, under), 1.8, front),
      clump: lerp(0.6, 0.88, front),
      mess: lerp(1.15, 2.8, front),
      w: 0.86,
      sleek: 0.5 * front,
      dens: 1.15,
    });
    o.col = mix3(WHITE, CREAM, ss(-0.2, 0.6, noise(p, 14, 63)) * 0.32 * (1 - front));
  }
  if (b === 'head' || b === 'jaw') o.dens = 2.7 * clamp(0.019 / o.len, 0.9, 3.4) * (1 + 0.35 * ss(0.02, 0.045, q[1]));
  if (b === 'head' && Math.min(len(sub(p, EYES[0])), len(sub(p, EYES[1]))) < ER + 0.006) o.dens *= 1.7;
  if (FINE) silky(o, b, p, q, ax);
  if (rnd() < lerp(0.012, 0.002, o.sleek || 0) && !b.startsWith('tail')) {
    if (FINE) o.w *= 0.5;
    o.len *= FINE ? 1.04 : 1.18;
    o.lift += FINE ? 0.07 : 0.16;
    o.clump *= 0.3;
    o.wave *= o.len > 0.05 ? 0.5 : 1.4;
  } // flyaways
  return o;
}
// The Mac app has room for a softer coat: ears that end in one rounded edge, a long wavy chest and body, open eyes.
function silky(o, b, p, q, ax) {
  // the ears end in an arc a little below his chin, longest in the middle
  const hem = 0.203 + 0.02 * Math.min(((p[2] - 0.155) / 0.034) ** 2, 1.6) + 0.007 * noise(p, 60, 83);
  if (b.startsWith('ear')) {
    o.len = Math.max(0.012, (p[1] - hem) * 1.06) * lerp(0.62, 1.03, Math.sqrt(rnd()));
    o.wave = 0.42;
    o.clump = lerp(0.5, 0.72, rnd());
    o.col = mix3(o.col, STRAW, 0.18);
  } else if (b === 'head') {
    const side = ss(0.012, 0.03, ax) * ss(0.014, 0.03, q[1]);
    o.len = lerp(o.len, Math.min(o.len, ((p[1] - hem) * 1.12 + 0.012) * lerp(0.8, 1.02, Math.sqrt(rnd()))), side);
    o.clump = lerp(o.clump, Math.min(o.clump, 0.66), side);
  } else if (b.startsWith('tail')) {
    o.len *= 1.15;
    o.wave *= 1.15;
  } else if (b === 'neck') {
    o.len *= 1.22;
    o.wave = 2.1;
    o.clump = 0.8;
  } else if (/^[fh](Up|Lo|Me)/.test(b)) {
    o.len *= 1.16;
    o.wave *= 1.3;
  } else if (!b.includes('Paw')) {
    const front = ss(0.06, 0.11, p[2]);
    o.len *= lerp(1.3, 1.45, front) * lerp(0.75, 1.1, rnd());
    o.wave *= lerp(1.35, 1.3, front);
    o.clump = lerp(0.55, 0.78, front);
    o.lift *= 1.12;
  }
}
// smooth 3D noise for locks and waves
const hash = (x, y, z, s) => {
  let n =
    (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) + s * 1274126177) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
};
function noise(p, f, s) {
  const x = p[0] * f + 100,
    y = p[1] * f + 100,
    z = p[2] * f + 100,
    i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const u = ss(0, 1, x - i),
    v = ss(0, 1, y - j),
    w = ss(0, 1, z - k),
    g = (a, b, c) => hash(i + a, j + b, k + c, s);
  return lerp(
    lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v),
    lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v),
    w,
  );
}
const noise3 = (p, f, s) => [noise(p, f, s), noise(p, f, s + 11), noise(p, f, s + 23)];

function grow(p, n, o, wn) {
  const comb = norm(add(o.dir, wn, 0.34 * (o.mess || 1)));
  let tan = norm(add(comb, n, -dot(comb, n)));
  let d = norm(add(mix3(tan, n, o.lift), wn, 0.12));
  if (o.tuft > 0.05)
    d = norm(add(mix3(d, norm([p[0] * 14 + wn[0] * 1.1, 1, -0.15 + wn[2] * 0.8]), o.tuft), wn, 0.3 * o.tuft));
  const out = [p],
    step = o.len / (PTS - 1);
  let q = p;
  const phase = o.phase ?? noise(p, 45, 77) * 9,
    lam = Math.max(o.lam ?? 0.034, step * 6.5);
  const side = norm(cross(d, n));
  for (let i = 1; i < PTS; i++) {
    const t = i / (PTS - 1),
      sw = (6.2832 * i * step) / lam + phase,
      A = o.wave * 0.62 * ss(0, 0.35, t);
    d = norm(add(add(d, tan, 0.125), [0, -1, 0], o.g * (0.35 + t) * 0.78 * (1 - 0.75 * o.tuft)));
    const e = norm(add(add(d, side, Math.sin(sw) * A), n, Math.cos(sw) * A * 0.5));
    let r = add(q, e, step);
    const min = 0.0012 + 0.3 * o.len * o.lift * t * 0.5,
      s = sdf(r);
    if (s < min) {
      const g = grad(r);
      r = add(r, g, min - s);
      const u = norm(sub(r, q));
      r = add(q, u, step);
      d = norm(add(d, u, 0.8));
    }
    for (const e of EYES) {
      const v = sub(r, e),
        l = len(v);
      if (l < ER * 1.1) {
        r = add(e, v, (ER * 1.1) / l);
        d = norm(sub(r, q));
      }
    }
    out.push(r);
    q = r;
  }
  return out;
}

console.time('groom');
const area = [],
  tri = skin.idx.length / 3;
let acc = 0;
const P = skin.pos;
const triInfo = [];
for (let i = 0; i < tri; i++) {
  const [a, b, c] = [skin.idx[i * 3], skin.idx[i * 3 + 1], skin.idx[i * 3 + 2]];
  const A = len(cross(sub(P[b], P[a]), sub(P[c], P[a]))) / 2,
    m = mix3(mix3(P[a], P[b], 0.5), P[c], 1 / 3);
  const wi = W[a][0][0],
    o = region(m, skin.nor[a], wi);
  let dens = o.dens;
  for (const e of EYES) if (len(sub(m, e)) < ER * 1.02) dens = 0;
  if (len(sub(m, NOSE)) < 0.0088) dens = 0;
  const q = sub(m, H); // inside of the mouth stays bare
  if (Math.abs(q[0]) < 0.012 && q[2] > 0.03 && q[1] < -0.029 && q[1] > -0.032) dens = 0;
  acc += A * dens;
  area.push(acc);
}
const pick = r => {
  let a = 0,
    b = tri - 1;
  r *= acc;
  while (a < b) {
    const m = (a + b) >> 1;
    area[m] < r ? (a = m + 1) : (b = m);
  }
  return a;
};
function sample() {
  const i = pick(rnd()),
    v = [0, 1, 2].map(j => skin.idx[i * 3 + j]);
  let u = Math.sqrt(rnd()),
    w = rnd();
  const c = [1 - u, u * (1 - w), u * w],
    g = arr => [0, 1, 2].map(k => arr[v[0]][k] * c[0] + arr[v[1]][k] * c[1] + arr[v[2]][k] * c[2]);
  const p = g(P),
    n = norm(g(skin.nor));
  return { p, n, w: weights(p) };
}
// lock guides on two levels: strands gather into small locks, small locks into big ones
const key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
const along = (c, u) => {
  const f = clamp(u) * (PTS - 1),
    k = Math.min(PTS - 2, Math.floor(f));
  return mix3(c[k], c[k + 1], f - k);
};
function guides(count, cell, make) {
  const grid = new Map();
  for (let i = 0; i < count; i++) {
    const s = sample(),
      o = region(s.p, s.n, s.w[0][0]);
    s.tone = rnd();
    s.o = o;
    make(s, o);
    const k = key(...s.p.map(x => Math.floor(x / cell)));
    (grid.get(k) || grid.set(k, []).get(k)).push(s);
  }
  return (p, n) => {
    const c = p.map(x => Math.floor(x / cell));
    let best = null,
      bd = cell;
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let k = -1; k < 2; k++)
          for (const s of grid.get(key(c[0] + i, c[1] + j, c[2] + k)) || []) {
            const d = len(sub(s.p, p));
            if (d < bd && dot(s.n, n) > 0.4) {
              bd = d;
              best = s;
            }
          }
    return best;
  };
}
const messy = p => add(mix3(noise3(p, 60, 3), noise3(p, 24, 9), 0.5), [gauss(), gauss(), gauss()], 0.22);
const bigLock = guides(3600, 0.019, (s, o) => {
  o.phase = rnd() * 6.2832;
  o.lam = lerp(0.026, 0.046, rnd());
  o.len *= lerp(0.85, 1.15, rnd());
  s.c = grow(s.p, s.n, o, messy(s.p));
});
const smallLock = guides(17000, 0.0085, (s, o) => {
  const g = bigLock(s.p, s.n);
  o.phase = (g ? g.o.phase : rnd() * 6.28) + 0.7 * gauss();
  o.lam = (g ? g.o.lam : 0.034) * lerp(0.85, 1.15, rnd());
  o.len *= lerp(0.8, 1.12, rnd());
  s.c = grow(s.p, s.n, o, messy(s.p));
  s.big = g;
  if (g)
    s.c = s.c.map((x, i) => {
      const t = i / (PTS - 1),
        off = sub(s.p, g.p);
      return mix3(
        x,
        add(along(g.c, t), off, 0.55 * (1 - t * 0.55)),
        o.clump * ((o.mess || 1) > 2 ? 1 : 0.75) * ss(0.05, 1, t) * ss(0.016, 0.034, o.len),
      );
    });
});
// the topknot: separate pointed locks that fan out from the crown, some upright, some flopped over
const SPIKES = [],
  keepSeed = seed;
seed = 4242; // its own seed, so other changes to the coat never rearrange it
for (let tries = 0; SPIKES.length < 58 && tries < 400000; tries++) {
  const s = sample();
  if (BONES[s.w[0][0]].n !== 'head') continue;
  const q = sub(s.p, H),
    k = ss(0.024, 0.037, q[1]) * ss(0.031, 0.017, Math.abs(q[0])) * ss(-0.034, -0.02, q[2]) * ss(0.032, 0.018, q[2]);
  if (k < 0.3 || SPIKES.some(o => len(sub(o.p, s.p)) < 0.0044)) continue;
  const flop = rnd() < (FINE ? 0.6 : 0.36),
    L = lerp(0.013, FINE ? 0.033 : 0.037, rnd() ** 1.7) * lerp(0.65, 1, k) * (flop ? 1.25 : 1),
    a = noise(s.p, 42, 57) * 4 + 0.6 * gauss() + (rnd() < 0.15 ? 3.14 : 0),
    bend = [Math.cos(a), 0, Math.sin(a)];
  let d = norm([q[0] * 36 + 0.3 * bend[0] + 0.16 * gauss(), 1, (q[2] + 0.004) * 16 + 0.3 * bend[2] + 0.16 * gauss()]),
    x = add(s.p, s.n, -0.001);
  const c = [x];
  for (let i = 1; i < PTS; i++) {
    const t = i / (PTS - 1);
    d = norm(add(add(d, bend, (flop ? 0.3 : 0.19) * t), [Math.sign(q[0]) * 0.3, -1, 0], (flop ? 0.24 : 0.035) * t));
    x = add(x, d, L / (PTS - 1));
    c.push(x);
  }
  SPIKES.push({ p: s.p, c, L, k, tight: lerp(FINE ? 0.3 : 0.1, FINE ? 0.9 : 0.6, rnd()) });
}
seed = keepSeed;
console.log('spikes', SPIKES.length);
function spike(p) {
  let best = null,
    bd = 1e9;
  const w = add(p, noise3(p, 260, 51), 0.0016); // ragged borders between neighbours
  for (const s of SPIKES) {
    const d = len(sub(s.p, w));
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best && bd < 0.0098 ? best : null;
}
const curves = new Float32Array(N * PTS * 3),
  rootN = new Float32Array(N * 3),
  bi = new Uint8Array(N * 4),
  bw = new Uint8Array(N * 4),
  col = new Uint8Array(N * 4),
  misc = new Float32Array(N * 2);
let made = 0,
  tries = 0;
while (made < N && tries++ < N * 3) {
  const s = sample(),
    o = region(s.p, s.n, s.w[0][0]);
  o.len *= lerp(0.72, 1.1, rnd());
  const g = smallLock(s.p, s.n);
  if (g) {
    o.phase = g.o.phase + 0.25 * gauss();
    o.lam = g.o.lam;
  }
  let c = grow(
    s.p,
    s.n,
    o,
    add(
      mix3(noise3(s.p, 60, 3), noise3(s.p, 24, 9), 0.5),
      [gauss(), gauss(), gauss()],
      lerp(0.1, 0.16, ss(0.014, 0.03, o.len)),
    ),
  );
  if (g) {
    const cut = lerp(0.5, 1, Math.sqrt(rnd()));
    const own = c,
      off = sub(s.p, g.p),
      loose = lerp(0.1, 0.62, g.tone * g.tone) * lerp(1, 0.6, o.sleek || 0),
      hold = o.clump * lerp(0.72, 1, (g.o.lam * 97) % 1) * lerp(0.72, 1, Math.sqrt(rnd()));
    c = own.map((x, i) => {
      const t = i / (PTS - 1),
        f = t * cut * (PTS - 1),
        k = Math.min(PTS - 2, Math.floor(f));
      return mix3(
        mix3(own[k], own[k + 1], f - k),
        add(along(g.c, t * cut), off, loose),
        hold * ss(0, 1, (t * cut) ** 0.7),
      );
    });
    o.len *= cut;
  }
  const sp = BONES[s.w[0][0]].n === 'head' && s.p[1] > H[1] + 0.02 ? spike(s.p) : null;
  if (sp && rnd() < (FINE ? 0.55 : 0.8)) {
    // gather to a point; hairs end at different heights so the lock tapers
    const cut = lerp(0.28, 1, rnd() ** 0.8),
      off = sub(s.p, sp.p),
      fray = [gauss(), gauss(), gauss()],
      own = c;
    c = own.map((x, i) => {
      const t = (i / (PTS - 1)) * cut,
        r = lerp(1, sp.tight, ss(0, 0.8, t));
      return mix3(x, add(add(along(sp.c, t), off, r), fray, 0.0018 * t * t), ss(0, 0.22, t));
    });
    c[0] = s.p;
    o.len = sp.L * cut;
    o.w *= 0.95;
  }
  // long hair bends in curves, never in corners
  if (!HEADB.has(s.w[0][0]))
    for (let k = 0; k < 2; k++)
      c = c.map((x, i) => (i && i < PTS - 1 ? mix3(x, mix3(c[i - 1], c[i + 1], 0.5), 0.5) : x));
  // nothing may hang in front of the eyes, nose or mouth opening
  let bad = false;
  {
    const q = sub(s.p, [0, 0.2255, 0.1085]);
    const pl = q[1] * 0.814 + q[2] * 0.581;
    if (Math.abs(pl) < 0.0045 && Math.hypot(...q) < 0.075 && s.p[1] > 0.18 && s.p[2] > 0.088) bad = true;
  }
  // a hair that would cross an eye or the lips is trimmed back to the rim, so fur always reaches the edge
  const ruff =
    /neck|chest|spine|jaw|head/.test(BONES[s.w[0][0]].n) &&
    (s.p[2] > 0.1 ? noise(s.p, 48, 91) > -0.38 : Math.abs(s.p[0]) > 0.022 && noise(s.p, 30, 91) > -0.2);
  const stray = rnd() < 0.1; // a few hairs always fall across the lips
  const jowl = /head|jaw/.test(BONES[s.w[0][0]].n) && s.p[1] < H[1] - 0.01;
  const over = rnd() < 0.006,
    cheekW = lerp(0.036, 0.047, rnd());
  const droop = o.fringe ? lerp(0.5, 0.95, rnd()) : 1; // how far this hair may hang in front of the eye
  const blocked = x => {
    if (jowl && Math.abs(x[0]) > cheekW && x[1] < H[1] - 0.014) return true; // cheeks stay inside the ears
    for (const e of EYES) {
      // open at the inner corner, softly draped at the outer one
      const d = sub(x, e),
        out = (d[0] * Math.sign(e[0])) / ER,
        w = out > 0 ? 0.91 : 1.0,
        top = (FINE ? lerp(1.02, 0.92, ss(-0.7, 0.9, out)) : lerp(0.88, 0.68, ss(-0.7, 0.9, out))) * droop;
      if (d[2] > -0.002)
        for (const tilt of [0, 0.25, 0.5]) {
          const y = d[1] - tilt * Math.max(d[2] - 0.004, 0);
          if (Math.hypot(out / w, y / ER / (y > 0 ? top : 0.88)) < 1) return true;
        }
    }
    const n = sub(x, [0, 0.2255, 0.1085]); // the collar parts the ruff, apart from a few locks
    if (ruff && Math.abs(n[1] * 0.814 + n[2] * 0.581) < 0.005 && Math.hypot(...n) < 0.085) return true;
    if (
      !over &&
      x[2] > 0.146 &&
      (Math.hypot(x[0], x[1] - 0.161) < 0.0175 || (Math.abs(x[0]) < 0.008 && x[1] > 0.162 && x[1] < 0.2))
    )
      return true; // the name tag hangs in front of the fur
    if (stray) return false;
    const m = sub(x, H),
      u = m[0] / 0.0088;
    return m[2] > 0.044 && Math.abs(u) < 1 && Math.abs(m[1] + 0.0312 + 0.0005 * u * u) < 0.0016 * Math.sqrt(1 - u * u);
  };
  for (let i = 2; i < PTS; i++) {
    const a = sub(c[i - 1], c[i - 2]),
      b = sub(c[i], c[i - 1]);
    if (HEADB.has(s.w[0][0]) && dot(a, b) < 0.3 * len(a) * len(b)) bad = true;
  } // strands that got stuck and fold back
  for (const x of c) {
    const q = sub(x, NOSE);
    if (q[2] > -0.004 && Math.hypot(q[0], q[1] * 1.15) < 0.0102) bad = true;
  }
  if (!bad) {
    const at = f => {
      const k = Math.min(PTS - 2, Math.floor(f));
      return mix3(c[k], c[k + 1], f - k);
    };
    let end = 0;
    while (end <= PTS - 1 && !blocked(at(Math.min(end, PTS - 1)))) end += 0.125;
    if (end <= PTS - 1) {
      const keep = (end - 0.125) * lerp(0.68, 1, Math.sqrt(rnd()));
      if ((keep * o.len) / (PTS - 1) < 0.0016) bad = true;
      else {
        c = c.map((_, i) => at((i / (PTS - 1)) * keep));
        o.len *= keep / (PTS - 1);
      }
    }
  }
  if (bad) continue;
  if (FINE) o.len = c.reduce((a, x, i) => (i ? a + len(sub(x, c[i - 1])) : 0), 0); // its true length after all that
  for (let i = 0; i < PTS; i++) curves.set(c[i], (made * PTS + i) * 3);
  rootN.set(s.n, made * 3);
  const sum = s.w[1].map(x => Math.round(x * 255));
  sum[0] += 255 - sum.reduce((a, b) => a + b);
  bi.set(s.w[0], made * 4);
  bw.set(sum, made * 4);
  const v = lerp(0.965, 1.02, rnd()) * (g ? lerp(0.955, 1.02, g.tone) : 1);
  col.set(
    [
      ...o.col.map(x => Math.round(clamp(x * v) * 255)),
      HEADB.has(s.w[0][0])
        ? 255 - Math.round(100 * clamp(o.tip || 0))
        : BONES[s.w[0][0]].n.startsWith('tail')
          ? 128
          : 0,
    ],
    made * 4,
  );
  misc.set([o.w * lerp(0.75, 1.25, rnd()), o.len], made * 2);
  made++;
}
console.timeEnd('groom');

// ---------- shade inside the coat ----------
// count hair in small cells, then ask how much of the surroundings each cell can still see
console.time('shade');
const CS = 0.0022,
  lo = [-0.16, -0.01, -0.36],
  dim = [146, 200, 292],
  [dx, dy, dz] = dim,
  vol = new Float32Array(dx * dy * dz),
  ao = new Uint8Array(made * PTS);
const cellOf = i => {
  const x = ((curves[i] - lo[0]) / CS) | 0,
    y = ((curves[i + 1] - lo[1]) / CS) | 0,
    z = ((curves[i + 2] - lo[2]) / CS) | 0;
  return x < 0 || y < 0 || z < 0 || x >= dx || y >= dy || z >= dz ? -1 : x + dx * (y + dy * z);
};
for (let i = 0; i < made; i++) {
  const w = (misc[i * 2 + 1] / (PTS - 1)) * misc[i * 2];
  for (let k = 0; k < PTS; k++) {
    const c = cellOf((i * PTS + k) * 3);
    if (c >= 0) vol[c] += w * (k === PTS - 1 ? 0.5 : 1);
  }
}
const tau = (0.000085 / (CS * CS)) * (400000 / made);
for (let i = 0; i < vol.length; i++) vol[i] *= tau; // optical depth across one cell
const at3 = (x, y, z) => sdf([lo[0] + x * CS, lo[1] + y * CS, lo[2] + z * CS]);
for (let z = 0; z < dz; z += 4)
  for (let y = 0; y < dy; y += 4)
    for (let x = 0; x < dx; x += 4) {
      const d = at3(x + 2, y + 2, z + 2);
      if (d > CS * 4.5) continue; // whole block is outside
      for (let k = z; k < Math.min(z + 4, dz); k++)
        for (let j = y; j < Math.min(y + 4, dy); j++)
          for (let i = x; i < Math.min(x + 4, dx); i++)
            if (d < -CS * 5 || at3(i + 0.5, j + 0.5, k + 0.5) < -0.001) vol[i + dx * (j + dy * k)] = 9;
    }
const see = new Float32Array(vol.length).fill(-1),
  DIR = [];
for (let i = 0; i < 26; i++) {
  const y = 1 - (2 * (i + 0.5)) / 26,
    a = i * 2.39996,
    r = Math.sqrt(1 - y * y);
  DIR.push([r * Math.cos(a), y, r * Math.sin(a), 0.75 + 0.45 * y]);
}
const wsum = DIR.reduce((a, d) => a + d[3], 0);
const seen = (x, y, z) => {
  if (x < 0 || y < 0 || z < 0 || x >= dx || y >= dy || z >= dz) return 1;
  const c = x + dx * (y + dy * z);
  if (see[c] >= 0) return see[c];
  let a = 0;
  for (const d of DIR) {
    let o = 0;
    for (let k = 1; k <= 11 && o < 5; k++) {
      const h = k * (1 + k * 0.045),
        i = Math.round(x + d[0] * h),
        j = Math.round(y + d[1] * h),
        l = Math.round(z + d[2] * h);
      if (i < 0 || j < 0 || l < 0 || i >= dx || j >= dy || l >= dz) break;
      o += vol[i + dx * (j + dy * l)] * (1 + k * 0.09);
    }
    a += Math.exp(-o) * d[3];
  }
  return (see[c] = a / wsum);
};
{
  const raw = new Float32Array(ao.length);
  for (let i = 0; i < ao.length; i++) {
    const X = (curves[i * 3] - lo[0]) / CS - 0.5,
      Y = (curves[i * 3 + 1] - lo[1]) / CS - 0.5,
      Z = (curves[i * 3 + 2] - lo[2]) / CS - 0.5,
      x = Math.floor(X),
      y = Math.floor(Y),
      z = Math.floor(Z),
      u = X - x,
      v = Y - y,
      w = Z - z;
    raw[i] = lerp(
      lerp(lerp(seen(x, y, z), seen(x + 1, y, z), u), lerp(seen(x, y + 1, z), seen(x + 1, y + 1, z), u), v),
      lerp(
        lerp(seen(x, y, z + 1), seen(x + 1, y, z + 1), u),
        lerp(seen(x, y + 1, z + 1), seen(x + 1, y + 1, z + 1), u),
        v,
      ),
      w,
    );
  }
  const so = raw.filter((_, i) => i % 37 === 0).sort(),
    top = so[(so.length * 0.97) | 0];
  console.log('shade 10/50/90/97%', [0.1, 0.5, 0.9, 0.97].map(q => so[(so.length * q) | 0].toFixed(3)).join(' '));
  for (let i = 0; i < ao.length; i++) ao[i] = Math.round(255 * Math.min(1, raw[i] / top));
}
console.timeEnd('shade');

// ---------- skin colour ----------
const sc = new Uint8Array(P.length * 4);
P.forEach((p, i) => {
  const q = sub(p, H);
  let c = [0.93, 0.89, 0.84];
  const eye = Math.min(len(sub(p, EYES[0])), len(sub(p, EYES[1])));
  c = mix3(
    [0.1, 0.07, 0.06],
    mix3([0.6, 0.49, 0.42], c, ss(ER + 0.003, ER + 0.009, eye)),
    ss(ER + 0.0009, ER + 0.0024, eye),
  );
  if (q[2] > 0.015 && Math.abs(q[0]) < 0.024) {
    const l = Math.exp(-(((q[1] + 0.0288) / 0.0036) ** 2));
    c = mix3(c, [0.16, 0.095, 0.09], clamp(l * 1.4) * ss(0.021, 0.01, Math.abs(q[0])));
  }
  // dark skin round and just under the nose
  c = mix3([0.13, 0.085, 0.08], c, ss(0.0105, 0.0135, len(sub(p, NOSE)) + 0.25 * Math.abs(q[0])));
  {
    const n = sub(p, [0, 0.2255, 0.1085]);
    if (p[1] > 0.18 && Math.hypot(...n) < 0.085)
      c = mix3([0.95, 0.93, 0.9], c, ss(0.01, 0.018, Math.abs(n[1] * 0.814 + n[2] * 0.581)));
  } // no bare strip beside the collar
  if (p[1] < 0.007) c = [0.13, 0.1, 0.1]; // paw pads
  if (BONES[W[i][0][0]].n.startsWith('ear')) c = [0.84, 0.78, 0.68];
  sc.set([...c.map(x => x * 255), 255], i * 4);
});

// ---------- write ----------
fs.mkdirSync(FOLDER, { recursive: true });
const chunks = [],
  meta = { points: PTS, strands: made, eyes: EYES, eyeR: ER, nose: NOSE, parts: {} };
let off = 0;
const put = (name, arr) => {
  const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  meta.parts[name] = { type: arr.constructor.name, offset: off, length: arr.length };
  const pad = (4 - (b.length % 4)) % 4;
  chunks.push(b, Buffer.alloc(pad));
  off += b.length + pad;
};
put('skinPos', new Float32Array(P.flat()));
put('skinNor', new Float32Array(skin.nor.flat()));
put('skinIdx', new Uint32Array(skin.idx));
put('skinBI', new Uint16Array(W.flatMap(w => w[0])));
put('skinBW', new Float32Array(W.flatMap(w => w[1])));
put('skinCol', sc);
put('nosePos', new Float32Array(nose.pos.flat()));
put('noseNor', new Float32Array(nose.nor.flat()));
put('noseIdx', new Uint32Array(nose.idx));
put('curves', curves.subarray(0, made * PTS * 3));
put('ao', ao);
put('rootN', rootN.subarray(0, made * 3));
put('bi', bi.subarray(0, made * 4));
put('bw', bw.subarray(0, made * 4));
put('col', col.subarray(0, made * 4));
put('misc', misc.subarray(0, made * 2));
fs.writeFileSync(FOLDER + '/charlie.bin', Buffer.concat(chunks));
fs.writeFileSync(FOLDER + '/charlie.json', JSON.stringify(meta));
console.log({ made, verts: P.length, tris: tri, noseVerts: nose.pos.length, MB: (off / 1e6).toFixed(1) });
