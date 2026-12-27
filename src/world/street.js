// The street outside: neighbouring houses with real roofs, windows, porches and driveways, the road, trees, bins and
// street lights.
// The houses are typical of a new Melbourne estate; only number 112 is modelled from the listing.
import * as THREE from 'three';
import { rbox, cyl, tube, lathe, merge } from './builder.js';
const PI = Math.PI,
  NC = { collide: false };
const STYLE = [
  { wall: 'brickgrey', up: 'renderwhite', porch: 'renderDark', fr: 'frame', gar: 'garage', roof: 'tileroof' },
  {
    wall: 'brickcream',
    up: 'render',
    porch: 'renderwhite',
    fr: 'framewhite',
    gar: 'garagewhite',
    roof: 'tileroofbrown',
  },
  { wall: 'renderwhite', up: 'renderwhite', porch: 'brickgrey', fr: 'frame', gar: 'garagedark', roof: 'tileroof' },
  { wall: 'brickred', up: 'rendersand', porch: 'rendersand', fr: 'framewhite', gar: 'garage', roof: 'tileroofdark' },
  { wall: 'rendersand', up: 'brickgrey', porch: 'renderDark', fr: 'frame', gar: 'garagewhite', roof: 'tileroofdark' },
];
/** hipped roof over a rectangle: tiled slopes, ridge capping, gutter, fascia and eaves */
function hip(B, q, m, mat, x0, z0, x1, z1, y, dens, tan = 0.42) {
  const e = 0.48;
  x0 -= e;
  x1 += e;
  z0 -= e;
  z1 += e;
  q({ ny: 'eave', d: 'gutter', py: null }, x0, y - 0.02, z0, x1, y + 0.17, z1, { density: dens });
  y += 0.15;
  x0 += 0.07;
  x1 -= 0.07;
  z0 += 0.07;
  z1 -= 0.07;
  const w = x1 - x0,
    d = z1 - z0,
    h = Math.min(w, d) / 2,
    X = w >= d,
    a = X ? [x0 + h, z0 + d / 2] : [x0 + w / 2, z0 + h],
    c = X ? [x1 - h, z1 - d / 2] : [x1 - w / 2, z1 - h],
    top = y + h * tan,
    A = [x0, y, z0],
    C = [x1, y, z0],
    E = [x1, y, z1],
    G = [x0, y, z1],
    p = [a[0], top, a[1]],
    r = [c[0], top, c[1]];
  const pos = [],
    uv = [],
    idx = [],
    face = (l0, l1, t0, t1) => {
      const V = v => new THREE.Vector3(...v),
        L0 = V(l0),
        L1 = V(l1),
        T0 = V(t0),
        T1 = V(t1),
        along = L1.clone().sub(L0).normalize(),
        n = L1.clone().sub(L0).cross(T0.clone().add(T1).multiplyScalar(0.5).sub(L0)),
        up = n.y > 0,
        b = pos.length / 3,
        nx = 10,
        ny = 6;
      const slope = new THREE.Vector3().crossVectors(up ? n : n.negate(), along).normalize();
      if (slope.y < 0) slope.negate();
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const u = i / nx,
            v = j / ny,
            P = L0.clone().lerp(L1, u).lerp(T0.clone().lerp(T1, u), v),
            R = P.clone().sub(L0);
          pos.push(P.x, P.y, P.z);
          uv.push(R.dot(along), R.dot(slope));
          if (i < nx && j < ny) {
            const k = b + j * (nx + 1) + i,
              o = k + nx + 1;
            up ? idx.push(k, k + 1, o + 1, k, o + 1, o) : idx.push(k, o + 1, k + 1, k, o, o + 1);
          }
        }
    };
  if (X) {
    face(A, C, p, r);
    face(E, G, r, p);
    face(G, A, p, p);
    face(C, E, r, r);
  } else {
    face(G, A, r, p);
    face(C, E, p, r);
    face(A, C, p, p);
    face(E, G, r, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  m(mat, g);
  const cap = (s, t) => {
    const a = new THREE.Vector3(...s),
      b = new THREE.Vector3(...t);
    if (a.distanceTo(b) < 0.3) return;
    m(mat + 'ridge', tube([a.toArray(), a.clone().lerp(b, 0.5).toArray(), b.toArray()], 0.085, 6));
  };
  for (const [s, t] of [
    [A, X ? p : p],
    [C, X ? r : p],
    [E, r],
    [G, X ? p : r],
    [p, r],
  ])
    cap(s, t);
}
/** one house. s = 1 faces +z, -1 faces -z; zf = front wall; flip puts the garage on the other side */
export function villa(
  B,
  b,
  m,
  { x0, w = 12.4, zf, s = 1, d = 16, two = 1, st = 0, flip = 0, F, Y, dens = 1.4, full = 1 },
) {
  const S = STYLE[st % STYLE.length],
    dirX = s * (flip ? -1 : 1),
    X = u => (dirX > 0 ? x0 + u : x0 + w - u),
    Z = v => zf + s * v,
    H = 2.72;
  const q = (mat, u0, y0, v0, u1, y1, v1, o = {}) =>
    b(mat, X(u0), y0, Z(v0), X(u1), y1, Z(v1), { ...NC, density: dens, ...o });
  /** framed window on a wall: side f/b (across u) or l/r (along v), at c on the wall plane */
  const win = (side, at, a0, y0, ww, h, n = 2, blind = 0.3) => {
    const o = side === 'f' || side === 'r' ? 1 : -1,
      P = (mat, a, ya, c, e, yb, f, dn = 2) =>
        side === 'f' || side === 'b'
          ? q(mat, a, ya, at + o * c, e, yb, at + o * f, { density: dn })
          : q(mat, at + o * c, ya, a, at + o * f, yb, e, { density: dn }),
      a1 = a0 + ww,
      y1 = y0 + h,
      k = 0.055;
    P('pane', a0, y0, -0.02, a1, y1, 0.012);
    if (blind) P('paneblind', a0 + k, y1 - h * blind, 0.0, a1 - k, y1 - k, 0.016);
    P(S.fr, a0 - 0.02, y0, -0.02, a0 + k, y1, 0.05);
    P(S.fr, a1 - k, y0, -0.02, a1 + 0.02, y1, 0.05);
    P(S.fr, a0, y0, -0.02, a1, y0 + k, 0.05);
    P(S.fr, a0, y1 - k, -0.02, a1, y1 + 0.02, 0.05);
    for (let i = 1; i < n; i++) P(S.fr, a0 + (ww * i) / n - 0.025, y0, -0.02, a0 + (ww * i) / n + 0.025, y1, 0.045);
    P(side === 'f' ? 'renderDark' : S.wall, a0 - 0.05, y0 - 0.085, -0.02, a1 + 0.05, y0, 0.075);
  };
  const gw = 6,
    porch = [gw, gw + 2.3];
  q(S.wall, 0, Y - 0.4, -d, w, H, -1.5);
  q(S.wall, 0, Y - 0.4, -1.5, gw, H, -0.55);
  q(S.wall, porch[1], Y - 0.4, -1.5, w, H, 0); // body, garage, front room; the porch is the gap between them
  hip(
    B,
    (mat, a0, y0, c0, a1, y1, c1, o) => b(mat, a0, y0, c0, a1, y1, c1, { ...NC, ...o }),
    m,
    S.roof,
    x0,
    Math.min(zf, Z(-d)),
    x0 + w,
    Math.max(zf, Z(-d)),
    H,
    dens,
  );
  // garage door: four pressed panels in a dark reveal
  q('black', 0.5, Y, -0.6, 5.5, 2.3, -0.535);
  for (let i = 0; i < 4; i++) q(S.gar, 0.56, Y + 0.02 + i * 0.6, -0.56, 5.44, Y + 0.02 + i * 0.6 + 0.585, -0.515);
  q('renderDark', 0.3, 2.3, -0.6, 5.7, 2.5, -0.49);
  // porch: column, beam, step, door with a side light
  q(S.porch, porch[0] - 0.1, Y, -0.1, porch[0] + 0.32, H + 0.02, 0.32);
  q(S.porch, porch[0] - 0.1, 2.36, -0.1, porch[1] + 0.1, H + 0.32, 0.34);
  q('concrete', porch[0], Y - 0.3, -1.5, porch[1], Y + 0.1, 0.4);
  q('doorwood', porch[0] + 0.5, Y + 0.1, -1.52, porch[0] + 1.42, 2.15, -1.46);
  q('steel', porch[0] + 1.3, 0.8, -1.47, porch[0] + 1.33, 1.3, -1.42);
  win('f', -1.5, porch[0] + 1.55, 0.1, 0.4, 2.05, 1, 0);
  win('f', 0, porch[1] + 0.55, 0.35, Math.min(2.7, w - porch[1] - 1.1), 1.9, 3, 0.35);
  if (full) {
    for (const [v, l, h, y] of [
      [-4, 1.6, 1.1, 1.05],
      [-8.5, 0.7, 1.1, 1.05],
      [-12.5, 2, 1.1, 1.05],
    ]) {
      win('r', w, v - l, y, l, h);
      win('l', 0, v - l - 1, y, l, h);
    }
    win('b', -d, 1, 0.1, 3.6, 2.1, 3, 0.2);
    win('b', -d, 6.5, 0.9, 2.2, 1.3);
    q('steel', w * 0.5 + 0.9, 0.75, -d - 0.35, w * 0.5 + 1.7, 1.35, -d);
  }
  for (const [u, v] of [
    [0.05, 0.02],
    [w - 0.05, 0.02],
    [0.05, -d - 0.06],
    [w - 0.05, -d - 0.06],
  ])
    m('gutter', cyl(0.042, 0.042, H, 8), X(u), H / 2 + Y / 2, Z(v - (u < 1 && v > 0 ? 0.55 : 0)));
  if (two) {
    const U0 = 0.9,
      U1 = w - 0.6,
      v0 = -d + 2.2,
      v1 = -1.0,
      y0 = H + 0.1,
      y1 = 5.62;
    q(S.up, U0, y0, v0, U1, y1, v1);
    // a front corner in a second finish
    q(S.wall === S.up ? S.porch : S.wall, U1 - 3.9, y0, v1 - 0.5, U1 + 0.02, y1 - 0.01, v1 + 0.35);
    hip(
      B,
      (mat, a0, ya, c0, a1, yb, c1, o) => b(mat, a0, ya, c0, a1, yb, c1, { ...NC, ...o }),
      m,
      S.roof,
      Math.min(X(U0), X(U1)),
      Math.min(Z(v0), Z(v1 + 0.35)),
      Math.max(X(U0), X(U1)),
      Math.max(Z(v0), Z(v1 + 0.35)),
      y1,
      dens,
    );
    win('f', v1 + 0.35, U1 - 3.2, 3.55, 2.4, 1.5, 3);
    win('f', v1, U0 + 1, 3.75, 1.9, 1.2);
    win('f', v1, U0 + 3.8, 3.75, 0.8, 1.2, 1);
    if (full) {
      for (const [v, l] of [
        [-3, 1.5],
        [-7.2, 0.8],
        [-10.5, 1.5],
      ]) {
        win('r', U1, v - l, 3.8, l, 1.15);
        win('l', U0, v - l, 3.8, l, 1.15);
      }
      for (const [u, l] of [
        [1.2, 1.9],
        [5, 0.7],
        [7.2, 1.9],
      ])
        win('b', v0, U0 + u, 3.75, l, 1.25);
    }
  }
  // lawn, drive, path, letterbox
  const yard = s * (F - zf);
  if (yard > 0) {
    q({ py: 'parkgrass', d: null }, -0.9, Y - 0.5, 0, w + 0.9, Y - 0.006, yard, { density: 3 });
    q({ py: 'concrete', d: null }, 0.4, Y - 0.4, -0.6, 5.6, Y + 0.008, yard, { density: 4 });
    q({ py: 'aggregate', d: null }, 5.6, Y - 0.4, 0.3, porch[1] - 0.5, Y + 0.006, 1.6, { density: 4 });
    q({ py: 'soil', d: null }, porch[1], Y - 0.4, 0, w - 0.1, Y + 0.02, 0.95, { density: 4 });
    q(S.porch, 6.1, Y, yard - 0.55, 6.5, 0.98, yard - 0.15);
    q('black', 6.17, 0.7, yard - 0.16, 6.43, 0.74, yard - 0.145);
    for (let i = 0; i < 6; i++)
      B.trees.push({
        kind: 'hedge',
        v: i % 3,
        x: X(porch[1] + 0.5 + (i * (w - porch[1] - 0.9)) / 5),
        y: Y,
        z: Z(0.5),
        s: 0.62 + 0.16 * ((i * 7 + st) % 3),
        ry: i * 1.7,
      });
  }
}
export function street(B, b, m, { L, R, K, F, Y }) {
  const g = (mat, x0, z0, x1, z1, y = Y, d = 3) =>
      b({ py: mat, d: null }, x0, Y - 0.8, z0, x1, y, z1, { ...NC, density: d }),
    Nn = F + 1.5,
    Nf = F + 3.2,
    A = F + 3.4,
    Z = F + 10.5,
    far = F + 10.7,
    W = 74;
  // our side: path with joints, grass strip broken by crossovers, kerb and channel, crowned road
  g('concrete', -W, F, W, Nn, Y - 0.002, 4);
  for (let x = -36; x < 36; x += 1.5)
    b('charcoal', x - 0.005, Y - 0.01, F, x + 0.005, Y - 0.0005, Nn, { ...NC, density: 3 });
  g('parkgrass', -W, Nn, W, Nf, Y - 0.02, 5);
  const cross = [
    [-7.7, -2.1],
    [-21.4, -16.2],
    [15.1, 20.3],
    [-37.2, -32],
    [30, 35.2],
  ];
  for (const [a, c] of cross) g('concrete', a, Nn, c, Nf + 0.2, Y - 0.006, 5);
  let p = -W;
  for (const [a, c] of [...cross].sort((u, v) => u[0] - v[0])) {
    b('kerb', p, Y - 0.5, Nf, a, Y - 0.01, A, { ...NC, density: 4 });
    b('kerb', a, Y - 0.5, Nf, c, Y - 0.1, A, { ...NC, density: 4 });
    p = c;
  }
  b('kerb', p, Y - 0.5, Nf, W, Y - 0.01, A, { ...NC, density: 4 });
  g('kerb', -W, A, W, A + 0.42, Y - 0.135, 4);
  g('asphalt', -W, A + 0.42, W, Z - 0.42, Y - 0.125, 4);
  g('kerb', -W, Z - 0.42, W, Z, Y - 0.135, 3);
  b('kerb', -W, Y - 0.5, Z, W, Y - 0.01, far, { ...NC, density: 3 });
  for (const z of [A + 0.42, (A + Z) / 2, Z - 0.42])
    b('black', -W, Y - 0.14, z - 0.012, W, Y - 0.1238, z + 0.012, { ...NC, density: 1 });
  // far side: grass, path, front yards
  g('parkgrass', -W, far, W, far + 1.7, Y - 0.02, 3);
  g('concrete', -W, far + 1.7, W, far + 3.1, Y - 0.004, 3);
  g('parkgrass', -W, far + 3.1, W, far + 26, Y - 0.02, 2);
  g('parkgrass', -420, far + 26, 420, 460, Y - 0.1, 0.02);
  g('parkgrass', -420, -420, 420, -W + 20, Y - 0.4, 0.02);
  g('parkgrass', -420, -W + 20, -W, far + 26, Y - 0.2, 0.03);
  g('parkgrass', W, -W + 20, 420, far + 26, Y - 0.2, 0.03);
  g('parkgrass', -W, -W + 20, L, F, Y - 0.3, 0.6);
  g('parkgrass', R, -W + 20, W, F, Y - 0.3, 0.6);
  g('parkgrass', L, -W + 20, R, K, Y - 0.3, 0.6);
  // next door, both sides
  villa(B, b, m, { x0: -21.8, zf: 7.6, st: 0, F, Y, dens: 3 });
  villa(B, b, m, { x0: 8.35, zf: 7.4, st: 3, flip: 1, F, Y, dens: 3 });
  villa(B, b, m, { x0: -37.6, zf: 7.2, st: 2, two: 0, F, Y, full: 0 });
  villa(B, b, m, { x0: 23.2, zf: 7.6, st: 4, flip: 1, F, Y, full: 0 });
  villa(B, b, m, { x0: -53, zf: 7.4, st: 1, F, Y, full: 0, dens: 1 });
  villa(B, b, m, { x0: 38, zf: 7.2, st: 0, two: 0, F, Y, full: 0, dens: 1 });
  // over the back fence
  for (const [x, st, two, f] of [
    [-31, 4, 1, 0],
    [-16.2, 1, 0, 0],
    [-1.6, 2, 1, 1],
    [13.2, 3, 0, 0],
    [28, 0, 1, 0],
  ])
    villa(B, b, m, { x0: x, zf: -39.5, s: -1, d: 15.5, st, two, flip: f, F: -46, Y: Y - 0.28, dens: 1.6 });
  // across the road
  [
    [-60, 3, 1, 0],
    [-45.4, 0, 0, 1],
    [-30.8, 4, 1, 0],
    [-16.2, 1, 1, 1],
    [-1.6, 2, 0, 0],
    [13, 0, 1, 1],
    [27.6, 3, 0, 0],
    [42.2, 1, 1, 1],
    [56.8, 4, 1, 0],
  ].forEach(([x, st, two, f], i) => {
    villa(B, b, m, {
      x0: x,
      zf: far + 9 + (i % 3) * 0.5,
      s: -1,
      st,
      two,
      flip: f,
      F: far + 3.1,
      Y,
      dens: 1.6,
      full: 0,
    });
    const u = f ? [0.4, 5.6] : [6.8, 12];
    g('concrete', x + u[0], far, x + u[1], far + 1.72, Y - 0.008, 3);
  });
  // side fences of the other lots
  const pal = (x0, z0, x1, z1, d = 1) => b('paling', x0, Y - 0.5, z0, x1, 1.72, z1, { ...NC, density: d });
  for (const x of [-22.7, -38.4, 21.7, 36.9]) pal(x - 0.02, -17, x + 0.02, 6);
  pal(-W, K - 0.06, L - 0.1, K - 0.02);
  pal(R + 0.1, K - 0.06, W, K - 0.02);
  for (const x of [-17, -2.3, 12.4, 27.2]) pal(x - 0.02, -42, x + 0.02, K - 0.1);
  for (const x of [-46.2, -31.6, -17, -2.4, 12.2, 26.8, 41.4]) pal(x - 0.02, far + 11, x + 0.02, far + 26);
  pal(-W, far + 26, W, far + 26.05);
  // trees: v picks one of three individuals
  const T = (kind, x, z, s = 1, y = Y - 0.02, o = {}) =>
      B.trees.push({ kind, x, y, z, s, v: B.trees.length % 3, ry: x * 1.7 + z, ...o }),
    zn = F + 2.35,
    zf = far + 0.85;
  T('pear', 3.4, zn, 0.92);
  T('pear', 12.2, zn, 1);
  T('pear', -11.8, zn, 0.95);
  T('pear', -25.8, zn, 1.05);
  T('pear', 25.5, zn, 1.02);
  T('pear', 39, zn, 1);
  T('pear', -41, zn, 0.9);
  for (const x of [-47.5, -33, -18, -3.6, 11.2, 25.6, 40]) T('pear', x, zf, 0.85 + ((0.3 * (((x * 7.3) % 1) + 1)) % 1));
  T('maple', 11.5, 10.3, 0.8, Y);
  T('maple', -14.4, 10.6, 0.72, Y);
  T('maple', -6.2, far + 6, 0.9);
  T('maple', 22.4, far + 6.2, 1);
  T('maple', -21.5, far + 6.3, 0.85);
  T('gum', -9.4, -21.5, 0.95, Y - 0.3);
  T('gum', 11.2, -20.6, 0.85, Y - 0.3);
  T('maple', 3.2, -20.6, 1.05, Y - 0.3);
  T('maple', -3.6, -21.4, 0.9, Y - 0.3);
  T('gum', -27, -25, 1.1, Y - 0.3);
  T('gum', 27, -24, 1.15, Y - 0.3);
  T('maple', -11.2, -14.8, 0.82, Y - 0.3);
  T('maple', 9.6, -13.4, 0.8, Y - 0.3);
  T('pear', -10.2, -18.6, 0.8, Y - 0.3);
  // the neighbours' screening hedge, just showing over the fence
  for (let i = 0; i < 9; i++) T('screen', L + 0.8 + i * 1.75, K - 0.95, 0.95 + 0.12 * Math.sin(i * 2.4), Y - 0.3);
  for (let i = 0; i < 92; i++) {
    const a = (i / 92) * 2 * PI + Math.sin(i * 12.9) * 0.03,
      r = 88 + 46 * Math.abs(Math.sin(i * 7.7));
    T('far', Math.cos(a) * r, Math.sin(a) * r * 0.95 + 8, 0.75 + 0.6 * Math.abs(Math.sin(i * 3.1)), Y - 0.4);
  }
  // street lights
  for (const [x, z, k] of [
    [-13.9, Nf - 0.3, 1],
    [22.4, Nf - 0.3, 1],
    [-39, far + 0.35, -1],
    [4.6, far + 0.35, -1],
  ]) {
    m('galv', cyl(0.045, 0.085, 6.6, 12), x, 3.3 + Y, z);
    m('galv', cyl(0.13, 0.13, 0.03, 12), x, Y + 0.01, z);
    m(
      'galv',
      tube(
        [
          [0, 0, 0],
          [0, 0.35, k * 0.15],
          [0, 0.5, k * 0.7],
          [0, 0.52, k * 1.3],
        ],
        0.032,
      ),
      x,
      6.5,
      z,
    );
    m('galv', rbox(0.24, 0.07, 0.56, 0.03), x, 7.02, z + k * 1.5);
    m('pane', rbox(0.18, 0.012, 0.42, 0.004), x, 6.98, z + k * 1.5);
  }
  // bin day next door
  for (const [x, lid, r] of [
    [9.35, 'binyellow', 0.06],
    [10.1, 'bingreen', -0.09],
    [-24.6, 'bingreen', 0.1],
    [-24, 'binyellow', 0],
  ]) {
    const z = Nf - 0.55,
      body = rbox(0.54, 0.86, 0.62, 0.05, 0, 0, 0.2),
      a = body.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const k = 0.84 + (0.16 * (a.getY(i) + 0.43)) / 0.86;
      a.setX(i, a.getX(i) * k);
      a.setZ(i, a.getZ(i) * k + 0.03 * (a.getY(i) + 0.43));
    }
    body.computeVertexNormals();
    m('binbody', body, x, Y + 0.53, z, r);
    m('binbody', rbox(0.58, 0.05, 0.66, 0.02), x, Y + 0.95, z + 0.02, r);
    const l = rbox(0.6, 0.06, 0.72, 0.028, 0.018);
    m(lid, l, x, Y + 1.0, z + 0.01, r, 0.05);
    m('binbody', cyl(0.018, 0.018, 0.46, 10), x + 0.33 * Math.sin(r), Y + 0.97, z + 0.39, r, 0, PI / 2);
    for (const k of [-1, 1]) m('rubber', cyl(0.1, 0.1, 0.05, 18), x + k * 0.25, Y + 0.1, z + 0.27, r, 0, PI / 2);
  }
  B.prop('water_manhole_cover', '.', 1.4, Y - 0.15, F + 6.2, { s: 0.95 });
  B.prop('water_manhole_cover', '.', -8.8, Y - 0.035, Nn + 0.9, { s: 0.62, ry: 0.4 });
  B.prop('covered_car', '.', -19, Y - 0.0, 9.9, { ry: PI, lift: 0.4 });
}
