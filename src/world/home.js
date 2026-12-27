// The furniture from the December 2026 walk-through video: pieces first, then where each one stands.
// Same convention as furniture.js: P(mat, geometry, u, y, v, rx, ry, rz) with u to the side, v to the front, y up from
// the piece's floor.
import * as THREE from 'three';
import { rbox, cyl, lathe, tube, merge, rnd } from './builder.js';
import { frame, shape, pad, cushion, drape, plump, palm, agave } from './furniture.js';
import { sheet, settle } from './soft.js';
import {
  Green,
  dirOf,
  stalk,
  strelitzia,
  bamboo,
  olive,
  monstera,
  trail,
  bush,
  tuft,
  orchid,
  blooms,
  pot,
  stand,
} from './plants.js';
const PI = Math.PI,
  V = THREE.Vector3,
  { clamp } = THREE.MathUtils,
  ga = i => i * 2.39996,
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
/** where each picture sits in tex/gallery.jpg: u0, v0, u1, v1 */
export const ART = {
  gold: [0.0015, 0.7085, 0.5845, 0.9985],
  beach: [0.5894, 0.7964, 0.9966, 0.9985],
  pink: [0.0015, 0.2964, 0.272, 0.7036],
  red: [0.2769, 0.3647, 0.4985, 0.7036],
  swirl: [0.5034, 0.394, 0.813, 0.7036],
  brown: [0.8179, 0.5015, 0.9966, 0.7915],
  chilli: [0.5034, 0.1479, 0.7056, 0.3892],
  print: [0.7104, 0.2651, 0.8638, 0.3892],
  coast: [0.0015, 0.1406, 0.272, 0.2915],
  game: [0.0015, 0.0029, 0.272, 0.1357],
  tree: [0.2769, 0.0601, 0.479, 0.3599],
  snaps: [0.7104, 0.0044, 0.8638, 0.2603],
  photo: [0.8706, 0.1069, 0.9829, 0.2603],
};

// ---------- pieces ----------
export function pieces(B, m) {
  const col = (P, u0, u1, y0, y1, v0, v1, Y = 0) => {
      const a = P.at(u0, v0),
        b = P.at(u1, v1);
      B.collide(a[0], Y + y0, a[1], b[0], Y + y1, b[1]);
    },
    F = (x, y, z, r = 0) => frame(m, x, y, z, r);
  const picture = (id, x, y, z, r, w, h, edge = 'black', t = 0.012) => {
    const P = F(x, y, z, r),
      g = new THREE.PlaneGeometry(w, h, 6, 6),
      q = g.attributes.uv,
      [a, b, c, d] = ART[id];
    for (let i = 0; i < q.count; i++) q.setXY(i, a + (c - a) * q.getX(i), b + (d - b) * q.getY(i));
    P('gallery', g, 0, 0, 0.0325);
    P(edge, rbox(w + t * 2, h + t * 2, 0.032, 0.003), 0, 0, 0.016);
  };
  const legs = (P, mat, w, d, h, r = 0.018, splay = 0.05) => {
    for (const a of [-1, 1])
      for (const c of [-1, 1])
        P(
          mat,
          shape(cyl(r, r * 0.62, h, 12, 3), v => {
            const k = 0.5 - v.y / h;
            v.x += a * k * splay;
            v.z += c * k * splay;
          }),
          a * (w / 2),
          h / 2,
          c * (d / 2),
        );
  };
  /**
   * the blue-grey lounge: rounded seats, high split backs, sloping arms, timber legs. `chaise` lengthens the seat on
   * side `sg`
   */
  function lounge(x, z, r, w, { n = 2, chaise = 0, sg = 1, S = 'sofablue', Y = 0, hi = 0.34, cw = 0.86 } = {}) {
    const P = F(x, Y, z, r),
      a = 0.16,
      d = 0.92,
      x0 = -w / 2 + a,
      seats = [];
    if (chaise) {
      const k = (w - a * 2 - cw) / (n - 1);
      for (let i = 0; i < n; i++) seats.push(i < n - 1 ? [x0 + k * (i + 0.5), k, 0] : [w / 2 - a - cw / 2, cw, chaise]);
    } else for (let i = 0, k = (w - a * 2) / n; i < n; i++) seats.push([x0 + k * (i + 0.5), k, 0]);
    P(S, rbox(w - 0.12, 0.15, d - 0.1, 0.03, 0, 0, 0.1), 0, 0.235, -0.01);
    for (const [q, k, e] of seats) {
      const u = q * sg;
      P(
        S,
        plump(k - 0.006, 0.17, 0.68 + e, { r: 0.07, crown: 0.03, fall: 0.025, step: 0.027 }),
        u,
        0.395,
        0.13 + e / 2,
      );
      P(S, plump(k - 0.008, 0.15, 0.08 + e, { r: 0.03, crown: 0, skip: 'YyZ', step: 0.034 }), u, 0.25, 0.42 + e / 2);
      P(S, plump(k - 0.01, hi, 0.19, { r: 0.075, crown: 0.016, skip: 'YZ' }), u, 0.6, -0.27, -0.14);
      P(S, plump(k - 0.01, 0.22, 0.17, { r: 0.075, crown: 0.012, skip: 'YZ' }), u, 0.56 + hi / 2 + 0.09, -0.335, -0.12);
      P(S, pad(k + 0.002, hi + 0.28, 0.09, { r: 0.04, crown: 0, wr: 0.001, step: 0.09 }), u, 0.56, -0.41, -0.07);
      col(P, u - k / 2, u + k / 2, 0, 0.508, -0.45, 0.46 + e, Y);
    }
    for (const q of [-1, 1])
      P(
        S,
        plump(a, 0.46, d, {
          r: 0.062,
          crown: 0,
          step: 0.036,
          full: 0.45,
          id: q,
          warp: v => {
            const y = v.y / 0.23;
            v.x += q * 0.035 * (y + 1) * (0.6 + 0.4 * y);
            if (v.y > 0) v.y -= 0.1 * sm(-0.3, 0.46, v.z) * y;
            v.z -= 0.05 * sm(0, -0.23, v.y) * sm(0, 0.4, v.z);
          },
        }),
        q * (w / 2 - a / 2),
        0.41,
        0,
      );
    const lz = q => (chaise && q === sg ? 0.36 + chaise : 0.36);
    for (const q of [-1, 1])
      for (const v of [-0.36, lz(q)])
        P(
          'oakleg',
          cyl(0.021, 0.013, 0.17, 14),
          q * (w / 2 - (v > 0.5 ? 0.25 : 0.12)),
          0.085,
          v,
          v > 0 ? -0.08 : 0.08,
          0,
          q * 0.08,
        );
    col(P, -w / 2, w / 2, 0.508, 0.86, -0.47, -0.17, Y);
    for (const q of [-1, 1]) col(P, (q * w) / 2, q * (w / 2 - a), 0, 0.62, -0.46, 0.45, Y);
    return P;
  }
  const flute = (rx, rz, h, n = 56) => {
    const N = n * 4,
      g = new THREE.CylinderGeometry(1, 1, h, N, 1, true);
    return shape(g, v => {
      const a = Math.atan2(v.z, v.x),
        k = 1 - 0.016 * Math.abs(Math.sin((a * n) / 2)) ** 0.6 * 1.6;
      v.x = Math.cos(a) * rx * k;
      v.z = Math.sin(a) * rz * k;
    });
  };
  /** flat round top with light points spread evenly over it */
  const disc = (rx, rz = rx, d = 0.045) => {
    const R = Math.max(rx, rz),
      g = new THREE.RingGeometry(0.0005, 1, Math.max(40, Math.round((6.3 * R) / d)), Math.max(4, Math.round(R / d)));
    g.scale(rx, rz, 1);
    g.rotateX(-PI / 2);
    const uv = g.attributes.uv,
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    return g;
  };
  const ovalTop = (rx, rz, t) => {
    const g = lathe(
      [
        [0, -t / 2],
        [0.96, -t / 2],
        [0.99, -t * 0.3],
        [1, 0],
        [0.992, t * 0.35],
        [0.97, t / 2],
        [0.7, t / 2],
        [0.35, t / 2],
        [0, t / 2],
      ],
      72,
    );
    const uv = g.attributes.uv,
      p = g.attributes.position;
    g.scale(rx, 1, rz);
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i));
    g.computeVertexNormals();
    return g;
  };
  /** oval stone top on a ribbed black drum */
  function drumTable(x, z, r, rx, rz, h, { Y = 0, rim = 0, bx = 0.5, bz = 0.55 } = {}) {
    const P = F(x, Y, z, r);
    P('marble', ovalTop(rx, rz, 0.022), 0, h - 0.013, 0);
    P('marble', disc(rx - 0.012, rz - 0.012), 0, h, 0);
    if (rim) P('flute', ovalTop(rx * 0.995, rz * 0.995, 0.03), 0, h - 0.037, 0);
    P('flute', flute(rx * bx, rz * bz, h - 0.03), 0, (h - 0.03) / 2, 0);
    for (const [k, q] of [
      [0.95, 0.07],
      [0.8, 0.6],
      [0.42, 0.9],
    ])
      col(P, -rx * k, rx * k, h - 0.06, h, -rz * q, rz * q, Y);
    col(P, -rx * bx * 0.85, rx * bx * 0.85, 0, h - 0.05, -rz * bz * 0.85, rz * bz * 0.85, Y);
    return P;
  }
  /** black dining chair with cane back, linen seat and scissor legs */
  function caneChair(x, z, r) {
    const P = F(x, 0, z, r);
    for (const q of [-1, 1]) {
      P('flute', rbox(0.03, 0.62, 0.055, 0.008), q * 0.215, 0.25, 0.06, 0.52);
      P('flute', rbox(0.03, 0.6, 0.055, 0.008), q * 0.215, 0.23, -0.06, -0.52);
      P('flute', rbox(0.03, 0.05, 0.44, 0.008), q * 0.215, 0.42, 0);
      P('flute', rbox(0.034, 0.46, 0.045, 0.008), q * 0.205, 0.64, -0.23, -0.17);
    }
    for (const y of [0.62, 0.85]) P('flute', rbox(0.4, 0.045, 0.03, 0.008), 0, y, -0.195 - (y - 0.5) * 0.19, -0.17);
    P('cane', new THREE.BoxGeometry(0.38, 0.2, 0.01, 12, 7, 1), 0, 0.735, -0.24, -0.17);
    P('linen', pad(0.43, 0.055, 0.44, { r: 0.025, crown: 0.014, wr: 0.002, step: 0.07 }), 0, 0.455, 0.02);
    col(P, -0.22, 0.22, 0, 0.49, -0.24, 0.24);
  }
  /** channel-tufted tub chair on thin black legs */
  function shellSeat(x, z, r, mat, Y) {
    const P = F(x, Y, z, r),
      n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 3.5,
        e = Math.abs(a) / 1.75;
      P(
        mat,
        shape(rbox(0.092, 0.4 - 0.1 * e * e, 0.06, 0.029, 0, 0, 0.045), v => {
          v.z -= 0.035 * (v.y / 0.2);
        }),
        Math.sin(a) * 0.235,
        0.59 - 0.05 * e * e,
        -Math.cos(a) * 0.225,
        0,
        PI - a * 1 + PI,
      );
    }
    P(
      mat,
      lathe(
        [
          [0, -0.05],
          [0.2, -0.05],
          [0.235, -0.03],
          [0.245, 0.01],
          [0.225, 0.042],
          [0.15, 0.056],
          [0, 0.06],
        ],
        36,
      ),
      0,
      0.43,
      0.01,
    );
    legs(P, 'black', 0.28, 0.28, 0.4, 0.013, 0.09);
    col(P, -0.24, 0.24, 0, 0.48, -0.24, 0.24, Y);
    col(P, -0.22, 0.22, 0.48, 0.76, -0.28, -0.18, Y);
  }
  /** white cut-out bar stool */
  function barStool(x, z, r) {
    const P = F(x, 0, z, r);
    P(
      'chrome',
      lathe(
        [
          [0, 0.05],
          [0.024, 0.05],
          [0.05, 0.032],
          [0.13, 0.014],
          [0.195, 0.006],
          [0.2, 0],
        ].reverse(),
        48,
      ),
      0,
      0,
      0,
    );
    P('chrome', cyl(0.026, 0.026, 0.56, 24), 0, 0.32, 0);
    P('chrome', new THREE.TorusGeometry(0.13, 0.009, 8, 36), 0, 0.27, 0.06, PI / 2);
    P(
      'white',
      lathe(
        [
          [0, -0.035],
          [0.13, -0.03],
          [0.195, 0],
          [0.215, 0.035],
          [0.205, 0.045],
          [0.17, 0.02],
          [0, 0.005],
        ],
        44,
      ),
      0,
      0.64,
      0,
    );
    const g = new THREE.TorusGeometry(0.175, 0.034, 14, 48, 2 * PI);
    g.scale(1.12, 0.98, 0.62);
    P(
      'white',
      shape(g, v => {
        v.z -= 0.55 * v.x * v.x * -1;
      }),
      0,
      0.81,
      -0.16,
      -0.16,
    );
    col(P, -0.17, 0.17, 0, 0.67, -0.17, 0.17);
  }
  /** small round table on splayed legs; `mt` top, `ml` legs */
  function sideTable(x, z, h, rad, mt = 'white', ml = 'lightwood', { Y = 0, rim = 1, n = 3 } = {}) {
    const P = F(x, Y, z, 0);
    P(
      mt,
      rim
        ? lathe(
            [
              [0, 0],
              [rad - 0.01, 0],
              [rad, 0.008],
              [rad + 0.006, 0.045],
              [rad, 0.047],
              [rad - 0.008, 0.018],
              [0, 0.016],
            ],
            48,
          )
        : cyl(rad, rad, 0.018, 48),
      0,
      h - (rim ? 0.02 : 0.009),
      0,
    );
    P(
      rim ? 'marble' : mt,
      disc(rad - (rim ? 0.01 : 0.001), rad - (rim ? 0.01 : 0.001), 0.035),
      0,
      rim ? h - 0.003 : h + 0.0006,
      0,
    );
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * PI) / n + 0.5;
      P(
        ml,
        shape(cyl(0.017, 0.011, h - 0.02, 12, 3), v => {
          const k = 0.5 - v.y / h;
          v.x += Math.cos(a) * k * 0.09;
          v.z += Math.sin(a) * k * 0.09;
        }),
        Math.cos(a) * rad * 0.62,
        (h - 0.02) / 2,
        Math.sin(a) * rad * 0.62,
      );
    }
    col(P, -rad * 0.75, rad * 0.75, h - 0.05, h, -rad * 0.75, rad * 0.75, Y);
    col(P, -rad * 0.4, rad * 0.4, 0, h - 0.05, -rad * 0.4, rad * 0.4, Y);
    return P;
  }
  /** height-adjustable desk with T feet */
  function liftDesk(x, z, r, w, d, h, top = 'white', leg = 'white', Y = 0) {
    const P = F(x, Y, z, r);
    P(top, rbox(w, 0.025, d, 0.008), 0, h - 0.0125, 0);
    for (const q of [-1, 1]) {
      P(leg, rbox(0.07, h - 0.05, 0.07, 0.006), q * (w / 2 - 0.2), h / 2, -0.03);
      P(leg, rbox(0.07, 0.035, d - 0.04, 0.014), q * (w / 2 - 0.2), 0.018, 0);
      col(P, q * (w / 2 - 0.2) - 0.035, q * (w / 2 - 0.2) + 0.035, 0, h, -0.07, 0.01, Y);
    }
    P(leg, rbox(w - 0.45, 0.05, 0.04, 0.004), 0, h - 0.05, -0.03);
    col(P, -w / 2, w / 2, h - 0.06, h, -d / 2, d / 2, Y);
    return P;
  }
  const monitor = (P, u, y, v, w, h, img, ry = 0, foot = 0.16) => {
    P('black', rbox(w, h, 0.028, 0.006), u, y + foot + h / 2, v, 0, ry);
    const g = new THREE.PlaneGeometry(w - 0.02, h - 0.02, 3, 3);
    if (img) {
      const q = g.attributes.uv,
        [a, b, c, d] = ART[img];
      for (let i = 0; i < q.count; i++) q.setXY(i, a + (c - a) * q.getX(i), b + (d - b) * q.getY(i));
    }
    P(img ? 'monitor' : 'screen', g, u + Math.sin(ry) * 0.0155, y + foot + h / 2, v + Math.cos(ry) * 0.0155, 0, ry);
    P(
      'black',
      cyl(0.018, 0.018, foot + 0.1, 10),
      u - Math.sin(ry) * 0.03,
      y + foot / 2 + 0.05,
      v - Math.cos(ry) * 0.03,
    );
    P('black', rbox(0.22, 0.012, 0.17, 0.004), u, y + 0.006, v - 0.02);
  };
  const keyboard = (P, u, y, v, ry = 0) => {
    P('black', rbox(0.42, 0.02, 0.14, 0.006), u, y + 0.01, v, 0, ry);
    P('charcoal', rbox(0.4, 0.008, 0.12, 0.003), u, y + 0.023, v, 0, ry);
    P(
      'black',
      shape(rbox(0.06, 0.03, 0.1, 0.014), () => {}),
      u + 0.31,
      y + 0.016,
      v,
      0,
      ry,
    );
  };
  /** pedestal fan */
  function fan(x, z, r, Y = 0) {
    const P = F(x, Y, z, r);
    P(
      'blackgloss',
      lathe(
        [
          [0, 0.035],
          [0.06, 0.034],
          [0.17, 0.018],
          [0.19, 0.006],
          [0.19, 0],
        ].reverse(),
        44,
      ),
      0,
      0,
      0,
    );
    P('black', cyl(0.013, 0.017, 0.95, 14), 0, 0.5, 0);
    P('steel', cyl(0.014, 0.014, 0.2, 14), 0, 0.62, 0);
    P('black', cyl(0.014, 0.013, 0.15, 14), 0, 1.035, 0);
    const y = 1.12;
    P(
      'black',
      lathe(
        [
          [0, -0.1],
          [0.05, -0.095],
          [0.065, -0.05],
          [0.065, 0.05],
          [0.04, 0.08],
          [0, 0.085],
        ],
        24,
      ),
      0,
      y,
      -0.02,
      PI / 2,
    );
    const w = [];
    for (const [R, zz] of [
      [0.205, 0],
      [0.17, 0.045],
      [0.115, 0.06],
      [0.05, 0.066],
      [0.17, -0.045],
      [0.115, -0.06],
    ]) {
      const g = new THREE.TorusGeometry(R, R > 0.2 ? 0.006 : 0.0018, 5, 44);
      g.translate(0, 0, zz);
      w.push(g);
    }
    for (let i = 0; i < 30; i++) {
      const a = (i * PI) / 15;
      for (const s of [-1, 1])
        w.push(
          stalk(
            [
              new V(Math.cos(a) * 0.03, Math.sin(a) * 0.03, s * 0.068),
              new V(Math.cos(a) * 0.13, Math.sin(a) * 0.13, s * 0.058),
              new V(Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0),
            ],
            0.0011,
            4,
          ),
        );
    }
    P('black', merge(w), 0, y, 0.12);
    const b = new Green();
    for (let i = 0; i < 3; i++)
      b.leaf(new V(), new V(Math.cos(ga(i) * 0 + i * 2.094), Math.sin(i * 2.094), 0), 0.185, 0.06, {
        droop: 0,
        seg: 5,
        fold: 0.1,
        twist: 1.0,
      });
    P('charcoal', b.geo(), 0, y, 0.12);
    col(P, -0.14, 0.14, 0, 1.3, -0.14, 0.14, Y);
  }
  /** five-star swivel chair */
  function deskChair(x, z, r, { Y = 0, mat = 'leatherblk', back = 0.62 } = {}) {
    const P = F(x, Y, z, r);
    P(mat, pad(0.5, 0.1, 0.48, { r: 0.045, crown: 0.015, wr: 0.005 }), 0, 0.47, 0.02);
    P(
      mat,
      shape(pad(0.47, back, 0.09, { r: 0.042, crown: 0.01, wr: 0.005 }), v => {
        v.z += 0.5 * v.x * v.x;
        v.x *= 1 - 0.12 * sm(0.1, 0.4, v.y);
      }),
      0,
      0.56 + back / 2,
      -0.24,
      -0.12,
    );
    P('chrome', cyl(0.025, 0.03, 0.26, 14), 0, 0.3, 0);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + 0.3;
      P('chrome', rbox(0.27, 0.024, 0.035, 0.008), Math.cos(a) * 0.14, 0.115, Math.sin(a) * 0.14, 0, -a);
      P('black', new THREE.SphereGeometry(0.027, 10, 8), Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27);
    }
    for (const q of [-1, 1])
      P(
        'black',
        tube(
          [
            [q * 0.22, 0.45, -0.08],
            [q * 0.3, 0.5, -0.08],
            [q * 0.3, 0.68, -0.06],
            [q * 0.29, 0.69, 0.16],
            [q * 0.25, 0.62, 0.2],
          ],
          0.014,
          22,
        ),
        0,
        0,
        0,
      );
    col(P, -0.24, 0.24, 0, 0.53, -0.28, 0.26, Y);
    return P;
  }
  /** cream armchair with timber legs */
  function armchair(x, z, r, Y) {
    const P = F(x, Y, z, r),
      S = 'creamcloth',
      w = 0.74;
    P(S, rbox(w - 0.16, 0.16, 0.62, 0.03, 0, 0, 0.08), 0, 0.29, 0.02);
    P(S, plump(w - 0.2, 0.13, 0.6, { r: 0.045, crown: 0.025, step: 0.026 }), 0, 0.42, 0.06);
    P(S, plump(w - 0.2, 0.56, 0.15, { r: 0.045, crown: 0.02, step: 0.026 }), 0, 0.67, -0.27, -0.2);
    for (const q of [-1, 1])
      P(
        S,
        plump(0.11, 0.4, 0.72, {
          r: 0.035,
          crown: 0,
          step: 0.036,
          full: 0.35,
          id: q,
          warp: v => {
            if (v.y > 0) v.y += ((0.06 * (sm(0.35, -0.3, v.z) - 0.5) * v.y) / 0.2) * 1.6;
            v.x += (q * 0.02 * v.y) / 0.2;
          },
        }),
        q * (w / 2 - 0.055),
        0.41,
        0.0,
      );
    legs(P, 'lightwood', w - 0.16, 0.52, 0.22, 0.021, 0.05);
    col(P, -w / 2, w / 2, 0, 0.47, -0.36, 0.36, Y);
    col(P, -w / 2, w / 2, 0.47, 0.94, -0.42, -0.2, Y);
    return P;
  }
  const pil = (P, mat, u, y, v, rx, ry = 0, rz = 0, s = 0.46, h = s, t = 0.17) =>
    P(mat, cushion(s, h, t), u, y, v, rx, ry, rz);
  const clock = (x, y, z, r, rad, face = 'white', edge = 'black') => {
    const P = F(x, y, z, r);
    P(face, new THREE.RingGeometry(0.0005, rad - 0.01, 40, 7), 0, 0, 0.022);
    P(edge, new THREE.TorusGeometry(rad, 0.014, 10, 48), 0, 0, 0.018);
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      P('black', rbox(0.008, 0.028, 0.002, 0.0005), Math.sin(a) * rad * 0.8, Math.cos(a) * rad * 0.8, 0.024, 0, 0, -a);
    }
    P(
      'black',
      rbox(0.012, rad * 0.5, 0.003, 0.001),
      -Math.sin(1) * rad * -0.22,
      Math.cos(1) * rad * 0.22,
      0.026,
      0,
      0,
      -1,
    );
    P('black', rbox(0.008, rad * 0.72, 0.003, 0.001), -rad * 0.2, rad * 0.27, 0.028, 0, 0, 0.64);
  };
  const heater = (x, z, r, Y, mat = 'white') => {
    const P = F(x, Y, z, r);
    P(mat, rbox(0.19, 0.26, 0.12, 0.03), 0, 0.135, 0);
    for (let i = 0; i < 9; i++) P('charcoal', rbox(0.13, 0.006, 0.004, 0.001), 0, 0.1 + i * 0.016, 0.0605);
    P('charcoal', cyl(0.014, 0.014, 0.01, 14), 0.06, 0.045, 0.062, PI / 2);
  };
  return {
    disc,
    col,
    F,
    picture,
    legs,
    lounge,
    drumTable,
    caneChair,
    shellSeat,
    barStool,
    sideTable,
    liftDesk,
    monitor,
    keyboard,
    fan,
    deskChair,
    armchair,
    pil,
    clock,
    heater,
    flute,
  };
}

// ---------- where everything stands ----------
export function furnishHome(B, b, m, { gx, gz, ux, uz, F2, dogbed }) {
  const K = pieces(B, m),
    { F, col, picture, pil } = K,
    NC = { collide: false },
    East = -PI / 2,
    West = PI / 2,
    Rear = 0,
    Front = PI; // East: hangs on the east wall and faces west, and so on
  const potted = (x, y, z, mat, r, h, ry = 0) => {
      const P = F(x, y, z, ry);
      pot(P, mat, r, h);
      return F(x, y + h * 0.88, z, ry);
    },
    block = (x, z, r, h, y = 0) => B.collide(x - r, y, z - r, x + r, y + h, z + r);

  /** leaves near a wall bend along it: squash the greenery added since mesh n0 into the room x0..x1, z0..z1 */
  const tuck = (n0, x0, z0, x1, z1) => {
    const soft = (v, lo, hi, k = 0.1) =>
      v < lo + k ? lo + k * Math.exp((v - lo - k) / k) : v > hi - k ? hi - k * Math.exp((hi - k - v) / k) : v;
    for (const q of B.meshes.slice(n0))
      if (/plant|bamboo|olive|stem|cane2|leaf|petal|bark2|orange/.test(q.mat)) {
        const p = q.geo.attributes.position;
        for (let i = 0; i < p.count; i++)
          p.setXYZ(i, soft(p.getX(i), x0 + 0.008, x1 - 0.008), p.getY(i), soft(p.getZ(i), z0 + 0.008, z1 - 0.008));
        q.geo.computeVertexNormals();
      }
  };
  let n0 = B.meshes.length;

  {
    // ----- entry, and the little garden under the stairs
    const px = gx(738),
      pz = gz(1950),
      P = potted(px, 0, pz, 'charcoal', 0.14, 0.27),
      g = new Green();
    m('charcoal', cyl(0.17, 0.15, 0.025, 36), px, 0.0125, pz);
    for (const [q, h] of [
      [0, 0.22],
      [2.1, 0.34],
      [4.2, 0.28],
    ]) {
      P(
        'bark2',
        stalk(
          [
            new V(),
            new V(Math.cos(q) * 0.03, h * 0.6, Math.sin(q) * 0.03),
            new V(Math.cos(q) * 0.07, h, Math.sin(q) * 0.07),
          ],
          0.008,
          6,
        ),
        0,
        0,
        0,
      );
      for (let i = 0; i < 26; i++)
        g.leaf(
          new V(Math.cos(q) * 0.07, h, Math.sin(q) * 0.07),
          dirOf(ga(i), 1.25 - (1.3 * i) / 26),
          0.22 + 0.08 * rnd(),
          0.007,
          { droop: 0.9, seg: 8, fold: 0.4 },
        );
    }
    P('redleaf', g.geo(), 0, 0, 0);
    block(px, pz, 0.15, 0.6);
    m('mat', rbox(0.86, 0.01, 0.5, 0.004), gx(917), 0.005, gz(1962));
    {
      const Q = F(gx(701), 1.92, gz(1850), West);
      for (const [u, v, w, h] of [
        [0, 0.31, 0.46, 0.018],
        [0, -0.31, 0.46, 0.018],
        [0.221, 0, 0.018, 0.62],
        [-0.221, 0, 0.018, 0.62],
      ])
        Q('gold', rbox(w, h, 0.04, 0.003), u, v, 0.02);
      const l = new Green();
      for (let i = 0; i < 9; i++)
        l.leaf(
          new V(0, -0.26, 0.025),
          new V(Math.sin((i - 4) * 0.22), Math.cos((i - 4) * 0.22), 0.02),
          0.5 - 0.02 * Math.abs(i - 4),
          0.022,
          { droop: 0, seg: 5 },
        );
      Q('gold', l.geo(), 0, 0, 0);
    }
    const x = gx(701),
      W = x + 0.02; // along the wall, from the low end of the stairs to the back
    {
      const Q = potted(W + 0.17, 0, 2.62, 'black', 0.09, 0.15);
      bush(Q, 0.36, 11);
      block(W + 0.17, 2.62, 0.08, 0.5);
    }
    b('stonepale', W, 0, 1.86, W + 0.34, 0.06, 2.46);
    b('stonepale', W + 0.03, 0.06, 1.9, W + 0.31, 0.32, 2.42, NC);
    b('stonepale', W, 0.32, 1.86, W + 0.36, 0.37, 2.46);
    {
      const P = F(W + 0.18, 0.37, 2.16, 0);
      P(
        'charcoal',
        lathe(
          [
            [0, 0],
            [0.1, 0],
            [0.19, 0.05],
            [0.225, 0.1],
            [0.215, 0.105],
            [0.18, 0.065],
            [0, 0.05],
          ],
          48,
        ),
        0,
        0,
        0,
      );
      P('soil', new THREE.CircleGeometry(0.19, 32), 0, 0.078, 0, -PI / 2);
      for (let i = 0; i < 26; i++) {
        const a = ga(i),
          r = 0.17 * Math.sqrt(rnd());
        P(
          ['stonepale', 'white', 'bark2'][i % 3],
          new THREE.SphereGeometry(0.014 + 0.014 * rnd(), 8, 6),
          Math.cos(a) * r,
          0.085,
          Math.sin(a) * r,
        );
      }
      P('plant', agave(14, 0.09, 0.016, { atlas: 1 }), 0.08, 0.08, 0.05);
      P(
        'ceramic',
        shape(new THREE.SphereGeometry(0.045, 20, 14), v => {
          v.y *= 1.4;
        }),
        -0.03,
        0.15,
        -0.06,
      );
      P('ceramic', new THREE.SphereGeometry(0.022, 14, 10), -0.03, 0.22, -0.045);
    }
    {
      const P = F(W + 0.22, 0, 1.7, 0);
      P(
        'glassgreen',
        lathe(
          [
            [0, 0],
            [0.06, 0],
            [0.055, 0.01],
            [0.012, 0.03],
            [0.012, 0.12],
            [0.05, 0.16],
            [0.065, 0.3],
            [0.06, 0.36],
            [0.052, 0.36],
            [0.055, 0.29],
            [0.04, 0.18],
            [0, 0.16],
          ],
          32,
        ),
        0,
        0,
        0,
      );
      P('plant', agave(26, 0.13, 0.028, { up: 1.2, droop: 0.5, atlas: 1 }), 0, 0.36, 0);
      block(W + 0.22, 1.7, 0.06, 0.5);
    }
    {
      const P = F(W + 0.17, 0, 1.42, West);
      P('stonecarved', rbox(0.36, 0.1, 0.32, 0.012, 0, 0.004), 0, 0.05, 0.03);
      P('stonecarved', rbox(0.32, 0.62, 0.14, 0.02, 0, 0.008, 0.05), 0, 0.4, -0.08);
      P('stonepale', rbox(0.34, 0.34, 0.15, 0.012), 0, 0.88, -0.08);
      P('stonecarved', rbox(0.13, 0.05, 0.02, 0.004), 0, 0.95, 0.0);
      P(
        'stonepale',
        lathe(
          [
            [0, 0.02],
            [0.07, 0.02],
            [0.14, 0.09],
            [0.155, 0.17],
            [0.14, 0.172],
            [0.12, 0.1],
            [0, 0.06],
          ],
          40,
        ),
        0,
        0.1,
        0.05,
      );
      P('water', new THREE.CircleGeometry(0.13, 32), 0, 0.24, 0.05, -PI / 2);
      col(P, -0.17, 0.17, 0, 1.05, -0.16, 0.19);
      const Q = potted(W + 0.1, 1.05, 1.46, 'black', 0.075, 0.14);
      trail(Q, 11, 0.34);
    }
    {
      const Q = potted(W + 0.24, 0, 1.0, 'black', 0.15, 0.3);
      Q(
        'plantpalm',
        palm(0.62, { atlas: 1, n: 15, len: 1.25, leaf: 0.3, pairs: 26, wid: 0.009, up: 1.5, droop: 0.8 }),
        0,
        0,
        0,
      );
      block(W + 0.24, 1.0, 0.16, 0.8);
    }
    {
      const P = F(W + 0.17, 0, 0.6, 0);
      stand(P, 0.72, 0.12);
      pot(P, 'black', 0.115, 0.2, 0.55);
    }
    // mirrored console with family frames, sunburst mirror above
    const z = gz(1338) + 0.075,
      cx = gx(797);
    b('mirror', cx - 0.58, 0.58, z, cx + 0.58, 0.6, z + 0.36);
    b('stonepale', cx - 0.57, 0.6, z, cx + 0.57, 0.76, z + 0.35, NC);
    b('mirror', cx - 0.53, 0.625, z + 0.35, cx - 0.01, 0.74, z + 0.356, NC);
    b('mirror', cx + 0.01, 0.625, z + 0.35, cx + 0.53, 0.74, z + 0.356, NC);
    b('mirror', cx - 0.58, 0.76, z, cx + 0.58, 0.775, z + 0.36, NC);
    for (const s of [-1, 1])
      for (const v of [0.02, 0.34])
        b('black', cx + s * 0.57 - 0.012, 0, z + v - 0.012, cx + s * 0.57 + 0.012, 0.59, z + v + 0.012, NC);
    b('black', cx - 0.57, 0.02, z + 0.33, cx + 0.57, 0.04, z + 0.35, NC);
    B.collide(cx - 0.58, 0.5, z, cx + 0.58, 0.78, z + 0.36);
    for (const [u, w, h, r] of [
      [0.3, 0.17, 0.22, -0.2],
      [0.1, 0.15, 0.2, 0.1],
    ]) {
      const Q = F(cx + u, 0.775 + h / 2 + 0.01, z + 0.14, r);
      Q('white', rbox(w, h, 0.018, 0.003), 0, 0, 0, -0.12);
      const g = new THREE.PlaneGeometry(w - 0.03, h - 0.03),
        q = g.attributes.uv,
        [a0, b0, c0, d0] = ART.photo;
      for (let i = 0; i < 4; i++) q.setXY(i, a0 + (c0 - a0) * q.getX(i), b0 + (d0 - b0) * q.getY(i));
      Q('gallery', g, 0, 0, 0.012, -0.12);
    }
    {
      const Q = F(cx - 0.32, 0.775, z + 0.16, 0);
      Q('chrome', new THREE.SphereGeometry(0.05, 24, 16), 0.16, 0.05, 0.03);
      Q(
        'ceramic',
        lathe(
          [
            [0, 0],
            [0.04, 0],
            [0.05, 0.09],
            [0.02, 0.15],
            [0.025, 0.17],
          ],
          24,
        ),
        0,
        0,
        0,
      );
      blooms(F(cx - 0.32, 0.93, z + 0.16), 7, 0.07, 0.025, 'petalwhite', 0.1);
    }
    {
      const Q = F(cx, 1.62, z, 0);
      Q('mirror', new THREE.CircleGeometry(0.24, 48), 0, 0, 0.03);
      for (let i = 0; i < 44; i++) {
        const a = (i * PI) / 22,
          L = i % 2 ? 0.19 : 0.14;
        Q(
          i % 4 === 1 ? 'black' : 'mirror',
          rbox(0.042, L, 0.014, 0.002),
          -Math.sin(a) * (0.245 + L / 2),
          Math.cos(a) * (0.245 + L / 2),
          0.012 + 0.01 * (i % 2),
          0,
          0,
          a,
        );
      }
    }
  }

  tuck(n0, gx(694) + 0.065, gz(1338) + 0.065, gx(1005), gz(2009) - 0.135);
  n0 = B.meshes.length;
  {
    // ----- study: standing desk and pink painting on the left, the big desk on the far wall
    const N = gz(1638) + 0.065,
      E = gx(1417);
    picture('pink', gx(1215), 1.78, N, Rear, 0.86, 1.28, 'white', 0.022);
    const dx = gx(1222),
      D = K.liftDesk(dx, N + 0.4, 0, 1.28, 0.66, 0.74);
    K.monitor(D, 0.1, 0.74, -0.1, 0.6, 0.35, null, 0, 0.15);
    K.keyboard(D, 0.06, 0.745, 0.16);
    D('white', rbox(0.09, 0.24, 0.11, 0.02), -0.48, 0.87, -0.02);
    for (const y of [0.82, 0.91]) D('black', cyl(0.03, 0.03, 0.01, 24), -0.48, y, 0.038, PI / 2);
    D('black', rbox(0.16, 0.05, 0.11, 0.02), 0.45, 0.77, 0.02);
    D('screen', rbox(0.075, 0.009, 0.15, 0.004), -0.3, 0.746, 0.2);
    b('black', gx(1326), 0.02, N + 0.1, gx(1326) + 0.23, 0.5, N + 0.58);
    b('screen', gx(1326) - 0.004, 0.06, N + 0.14, gx(1326), 0.46, N + 0.54, NC);
    for (const y of [0.17, 0.33])
      m('charcoal', new THREE.TorusGeometry(0.055, 0.008, 8, 28), gx(1326) - 0.008, y, N + 0.46, PI / 2);
    {
      const x = gx(1392),
        z = gz(1682);
      stand(F(x, 0, z), 0.26, 0.14);
      const Q = potted(x, 0.13, z, 'black', 0.125, 0.24);
      strelitzia(Q, 1.62, 13, { W: 0.1, L: 0.46 });
      block(x, z, 0.13, 0.6);
    }
    {
      const x = gx(1040),
        z = gz(1668);
      m('stonepale', cyl(0.15, 0.15, 0.14, 40), x, 0.07, z);
      const Q = potted(x, 0.14, z, 'white', 0.15, 0.2);
      olive(Q, 1.62, { n: 13, spread: 0.34, leaf: 0.075 });
      block(x, z, 0.15, 0.6);
    }
    {
      const P = K.sideTable(gx(1105), N + 0.32, 0.47, 0.21, 'white', 'black', { rim: 0 });
      P('oakleg', new THREE.TorusGeometry(0.05, 0.009, 8, 28), 0.02, 0.482, 0.03, PI / 2);
    }
    // black glass desk, three screens, pedestal drawers
    const dz = gz(1838),
      P = F(E, 0, dz, East),
      top = new THREE.Shape();
    top.moveTo(-1.0, 0.05);
    top.lineTo(1.0, 0.05);
    top.lineTo(1.0, 0.72);
    top.quadraticCurveTo(0.55, 0.5, 0, 0.56);
    top.quadraticCurveTo(-0.55, 0.5, -1.0, 0.72);
    top.closePath();
    {
      const g = new THREE.ExtrudeGeometry(top, { depth: 0.014, bevelEnabled: false, curveSegments: 20 });
      P('blackgloss', g, 0, 0.755, 0, PI / 2);
    }
    col(P, -1, 1, 0.7, 0.756, 0.05, 0.6);
    P('wenge', cyl(0.12, 0.12, 0.73, 40), 0.8, 0.37, 0.36);
    P('wenge', rbox(0.44, 0.3, 0.46, 0.006), -0.74, 0.57, 0.34);
    for (const y of [0.5, 0.64]) {
      P('wenge', rbox(0.41, 0.128, 0.012, 0.003), -0.74, y, 0.574);
      P('chrome', new THREE.SphereGeometry(0.011, 12, 8), -0.74, y, 0.588);
    }
    P('wenge', cyl(0.075, 0.085, 0.42, 32), -0.74, 0.21, 0.34);
    col(P, -0.96, -0.52, 0.4, 0.73, 0.11, 0.58);
    col(P, 0.68, 0.92, 0, 0.73, 0.24, 0.48);
    col(P, -0.82, -0.66, 0, 0.42, 0.26, 0.42);
    K.monitor(P, -0.58, 0.757, 0.22, 0.62, 0.37, 'coast', 0.22, 0.22);
    K.monitor(P, 0.06, 0.757, 0.16, 0.66, 0.37, 'game', 0, 0.22);
    K.monitor(P, 0.69, 0.757, 0.22, 0.6, 0.37, null, -0.22, 0.22);
    P('black', rbox(0.34, 0.008, 0.22, 0.003), -0.4, 0.765, 0.42);
    {
      const g = new THREE.PlaneGeometry(0.31, 0.19),
        q = g.attributes.uv,
        [a0, b0, c0, d0] = ART.coast;
      for (let i = 0; i < 4; i++) q.setXY(i, a0 + (c0 - a0) * q.getX(i), b0 + (d0 - b0) * q.getY(i));
      P('black', rbox(0.34, 0.22, 0.008, 0.003), -0.4, 0.875, 0.3, -0.2);
      P('monitor', g, -0.4, 0.875, 0.306, -0.2);
    }
    K.keyboard(P, 0.12, 0.757, 0.42);
    P('black', rbox(0.1, 0.17, 0.12, 0.012), 0.44, 0.845, 0.26);
    for (const y of [0.8, 0.88]) P('charcoal', cyl(0.032, 0.032, 0.01, 22), 0.44, y, 0.322, PI / 2);
    picture('brown', E, 1.98, gz(1822), East, 0.52, 0.84);
    K.deskChair(E - 1.02, gz(1862), West + 0.5, { back: 0.7 });
    K.fan(E - 0.78, gz(1722), East - 0.3);
    b('black', E - 0.26, 0, gz(1800), E - 0.08, 0.22, gz(1816));
    // two cream chairs by the hall wall, with the red jacket and the backpack
    for (const [i, z] of [
      [0, gz(1938)],
      [1, gz(1996)],
    ]) {
      const Q = F(gx(1011) + 0.36, 0, z, West);
      Q('leatherwhite', pad(0.42, 0.055, 0.42, { r: 0.022, crown: 0.012, wr: 0.001 }), 0, 0.455, 0);
      Q(
        'leatherwhite',
        shape(rbox(0.42, 0.54, 0.04, 0.018, 0, 0, 0.05), v => {
          v.z += 0.004 * Math.sin(v.y * 60);
        }),
        0,
        0.75,
        -0.215,
        -0.1,
      );
      K.legs(Q, 'steel', 0.36, 0.36, 0.43, 0.012, 0.03);
      col(Q, -0.21, 0.21, 0, 0.49, -0.23, 0.22);
      col(Q, -0.21, 0.21, 0.49, 1.0, -0.27, -0.17);
      if (i) {
        Q('redcloth', cushion(0.44, 0.56, 0.2), 0, 0.78, -0.1, -0.18, 0.1, 0.06);
        Q('navy', cushion(0.3, 0.22, 0.13), 0.02, 0.52, 0.05, -0.6, 0.2);
      } else {
        Q(
          'rubber',
          shape(rbox(0.32, 0.42, 0.16, 0.06, 0, 0, 0.06), v => {
            if (v.z > 0) v.z += 0.02 * Math.cos(v.y * 7);
          }),
          0,
          0.7,
          -0.08,
          -0.14,
          0,
          0.05,
        );
        Q('charcoal', rbox(0.24, 0.17, 0.045, 0.02), 0, 0.62, 0.02, -0.14);
      }
    }
    {
      const x = gx(1034),
        z = gz(1908) - 0.06;
      m(
        'black',
        lathe(
          [
            [0, 0],
            [0.095, 0],
            [0.12, 0.26],
            [0.112, 0.26],
            [0.09, 0.02],
            [0, 0.02],
          ],
          32,
        ),
        x,
        0,
        z,
      );
      block(x, z, 0.1, 0.24);
    }
    dogbed(B, m, gx(1215), gz(1985), 0.3);
    B.spots.push({ kind: 'bed', p: [gx(1215), 0.09, gz(1985)], r: 0.6, label: 'Office bed' });
  }

  tuck(n0, gx(1011) + 0.065, gz(1638) + 0.065, gx(1417), gz(2067) - 0.135);
  n0 = B.meshes.length;
  {
    // ----- theatre: the long blue-grey lounge with its chaise, television wall between two bamboos
    const N = gz(1142) + 0.065,
      E = gx(1417),
      S = gz(1631),
      w = 2.86,
      cx = gx(1026) + w / 2,
      P = K.lounge(cx, N + 0.52, 0, w, { n: 3, chaise: 0.74, sg: 1, cw: 0.95 });
    P('greythrow', sheet(1.35, 1.15, 0.029), -0.5, 0.74, 0.2, 0, 0.25);
    settle(B, 'theatre throw', { gather: [0.6, 0.62], gap: 0.01, sd: 3, thick: 0.004 });
    pil(P, 'toile', 0.46, 0.7, -0.06, -0.5, 0.2, 0.7, 0.5);
    pil(P, 'toile', 0.34, 0.62, 0.16, -1.0, 0.3, 0.3, 0.44);
    pil(P, 'linen', 0.74, 0.72, -0.02, -0.45, -0.35, -0.25, 0.5);
    P('black', rbox(0.045, 0.018, 0.16, 0.006), 0.98, 0.515, 0.66, 0, 0.5);
    P('leatherblk', pad(0.22, 0.13, 0.1, { r: 0.03 }), -1.12, 0.56, 0.04, 0, 0.3);
    P(
      'leatherblk',
      tube(
        [
          [-1.22, 0.6, 0.04],
          [-1.24, 0.52, 0.16],
          [-1.12, 0.5, 0.22],
          [-1.0, 0.52, 0.14],
          [-1.02, 0.6, 0.05],
        ],
        0.006,
        24,
      ),
      0,
      0,
      0,
    );
    picture('red', gx(1158), 1.82, N, Rear, 0.54, 0.82);
    B.spots.push({ kind: 'nap', p: [cx + 0.8, 0.5, N + 0.95], r: 1.3, label: 'The good couch' });
    {
      const x = gx(1392),
        z = N + 0.3;
      stand(F(x, 0, z), 0.46, 0.14);
      const Q = potted(x, 0.32, z, 'black', 0.13, 0.22);
      monstera(Q, 0.86, 13);
      block(x, z, 0.13, 0.7);
    }
    {
      const x = E - 0.3,
        z = N + 0.98,
        T = K.sideTable(x, z, 0.5, 0.22, 'ceramic', 'black', { rim: 0 });
      T('redgloss', rbox(0.13, 0.13, 0.05, 0.006), 0.04, 0.57, 0.08, 0, -1.2);
      T('white', new THREE.CircleGeometry(0.036, 24), 0.012, 0.57, 0.092, 0, -1.2);
      T('white', rbox(0.1, 0.09, 0.1, 0.008), 0.02, 0.55, -0.09);
      orchid(F(x + 0.02, 0.59, z - 0.09, -1), 0.3, 8, 'petalwhite');
    }
    {
      // mirrored low cabinet on crossed legs, bowl of shells
      const Q = F(E - 0.32, 0, gz(1398), East),
        w2 = 1.12,
        d = 0.5;
      Q('mirror', rbox(w2, 0.16, d, 0.004), 0, 0.42, 0);
      Q('blackgloss', rbox(w2 + 0.02, 0.014, d + 0.02, 0.003), 0, 0.507, 0);
      Q('stonepale', rbox(w2 - 0.04, 0.13, 0.006, 0.002), 0, 0.42, d / 2 + 0.002);
      for (const u of [-0.27, 0.27]) {
        Q('mirror', rbox(0.5, 0.115, 0.006, 0.002), u, 0.42, d / 2 + 0.006);
        Q('chrome', new THREE.TorusGeometry(0.028, 0.006, 8, 24), u, 0.42, d / 2 + 0.012);
      }
      for (const v of [-0.2, 0.2])
        for (const s of [-1, 1]) Q('black', rbox(1.12, 0.025, 0.025, 0.003), 0, 0.175, v, 0, 0, s * 0.29);
      for (const s of [-1, 1]) Q('black', rbox(0.025, 0.025, 0.42, 0.003), s * 0.54, 0.02, 0);
      for (const v of [-0.2, 0.2]) Q('black', rbox(1.1, 0.02, 0.025, 0.003), 0, 0.012, v);
      col(Q, -0.56, 0.56, 0, 0.51, -0.25, 0.25);
      Q(
        'charcoal',
        lathe(
          [
            [0, 0],
            [0.06, 0],
            [0.15, 0.05],
            [0.17, 0.075],
            [0.155, 0.07],
            [0.06, 0.02],
            [0, 0.018],
          ],
          40,
        ),
        0.05,
        0.514,
        0,
      );
      for (let i = 0; i < 6; i++)
        Q(
          'ceramic',
          new THREE.SphereGeometry(0.032, 14, 10),
          0.05 + Math.cos(i * 1.05) * (i ? 0.055 : 0),
          0.555,
          Math.sin(i * 1.05) * (i ? 0.055 : 0),
        );
    }
    {
      const Q = F(E, 1.98, gz(1322), East),
        disc = (r, u, v, z, mat, a = 0) =>
          Q(
            mat,
            shape(new THREE.CylinderGeometry(r, r, 0.01, 32, 1, false, a, PI * 1.25), () => {}),
            u,
            v,
            z,
            PI / 2,
          );
      for (const [u, v, r, q] of [
        [0, 0.36, 0.1, 0],
        [0.03, 0.24, 0.085, 1],
        [-0.1, 0.14, 0.09, 0],
        [0.1, 0.1, 0.1, 1],
        [-0.02, 0.0, 0.09, 0],
        [-0.11, -0.1, 0.08, 1],
        [0.07, -0.13, 0.085, 0],
        [0.0, -0.25, 0.075, 1],
        [0.02, -0.36, 0.08, 0],
      ]) {
        disc(r, u, v, 0.02 + q * 0.015, q ? 'gold' : 'charcoal', u * 20);
        Q('gold', new THREE.TorusGeometry(r, 0.004, 6, 32), u, v, 0.028 + q * 0.015);
      }
    }
    b('gloss', gx(1070), 0.2, S - 0.42, gx(1365), 0.46, S);
    for (const f of [0.25, 0.5, 0.75])
      b(
        'charcoal',
        gx(1070) + (gx(1365) - gx(1070)) * f - 0.002,
        0.21,
        S - 0.422,
        gx(1070) + (gx(1365) - gx(1070)) * f + 0.002,
        0.45,
        S - 0.42,
        NC,
      );
    b('screen', gx(1218) - 0.95, 0.62, S - 0.055, gx(1218) + 0.95, 1.7, S - 0.03);
    b('black', gx(1218) - 0.958, 0.612, S - 0.052, gx(1218) + 0.958, 1.708, S - 0.004, NC);
    m('black', rbox(0.36, 0.06, 0.26, 0.01), gx(1190), 0.49, S - 0.22);
    m('black', rbox(0.36, 0.05, 0.26, 0.01), gx(1240), 0.485, S - 0.22);
    for (const [x, z, h] of [
      [gx(1086), S - 0.6, 1.52],
      [gx(1391), gz(1564), 1.45],
    ]) {
      const Q = potted(x, 0, z, 'white', 0.125, 0.26);
      const k0 = B.meshes.length;
      bamboo(Q, h);
      tuck(k0, -9, -9, 5.46, 2.73);
      block(x, z, 0.13, 0.6);
    }
    {
      const Q = F(gx(1041), 0.5, gz(1583) - 0.055, PI),
        g = new THREE.PlaneGeometry(0.42, 0.92, 4, 6),
        q = g.attributes.uv,
        [a0, b0, c0, d0] = ART.snaps;
      for (let i = 0; i < q.count; i++) q.setXY(i, a0 + (c0 - a0) * q.getX(i), b0 + (d0 - b0) * q.getY(i));
      Q('black', rbox(0.44, 0.94, 0.018, 0.003), 0, -0.02, 0, -0.06);
      Q('gallery', g, 0, -0.02, 0.011, -0.06);
    }
  }

  tuck(n0, gx(1011) + 0.065, gz(1142) + 0.065, gx(1417), gz(1631));
  n0 = B.meshes.length;
  {
    // ----- family room: chaise lounge along the back wall, two-seater by the window, oval marble table
    const S = gz(940) - 0.065,
      E = gx(1417),
      w = 2.66,
      cx = E - 0.22 - w / 2,
      P = K.lounge(cx, S - 0.56, Front, w, { n: 3, chaise: 0.78, sg: -1, cw: 0.98 });
    pil(P, 'check', -0.7, 0.71, 0.02, -0.42, 0.25, 0.05);
    pil(P, 'toile', -0.98, 0.72, -0.04, -0.38, 0.15, -0.1, 0.48);
    pil(P, 'toile', 0.88, 0.62, 0.12, -1.05, -0.4, 0.2, 0.56, 0.5, 0.2);
    pil(P, 'boucle', 0.52, 0.68, -0.02, -0.6, -0.25, 0.4, 0.44);
    B.spots.push({ kind: 'nap', p: [cx + 0.82, 0.5, S - 1.05], r: 1.15, label: 'The sunny chaise' });
    {
      const x = cx - w / 2 - 0.34,
        z = S - 0.66,
        T = K.sideTable(x, z, 0.52, 0.235);
      T(
        'glassgreen',
        lathe(
          [
            [0, 0],
            [0.05, 0],
            [0.085, 0.06],
            [0.09, 0.13],
            [0.06, 0.22],
            [0.055, 0.26],
            [0.05, 0.26],
            [0.055, 0.21],
            [0.082, 0.13],
            [0.075, 0.06],
            [0, 0.012],
          ],
          36,
        ),
        0.05,
        0.5,
        -0.03,
      );
      olive(F(x + 0.05, 0.6, z - 0.03), 0.44, { n: 13, spread: 0.26, trunk: 0, leaf: 0.085, fruit: 16, mat: 'plant' });
      T('creamcloth', cyl(0.038, 0.038, 0.085, 28), -0.07, 0.545, 0.1);
      T('cane', cyl(0.042, 0.042, 0.05, 28), -0.13, 0.527, 0.02);
    }
    {
      const T = K.sideTable(gx(1244), S - 1.42, 0.46, 0.2);
      T(
        'bluevase',
        lathe(
          [
            [0, 0],
            [0.03, 0],
            [0.045, 0.04],
            [0.035, 0.08],
            [0.04, 0.1],
            [0.03, 0.1],
            [0.03, 0.02],
          ],
          24,
        ),
        0.03,
        0.443,
        0,
      );
    }
    {
      const Z = gz(601),
        Q = K.lounge(E - 0.56, Z, East, 1.72);
      pil(Q, 'check', -0.52, 0.72, 0.0, -0.38, 0.3, 0.12, 0.47);
      pil(Q, 'check', -0.62, 0.62, 0.2, -0.8, 0.5, 0.7, 0.45);
      picture('swirl', E, 1.78, gz(598), East, 0.7, 0.7, 'oakleg', 0.008);
    }
    {
      const x = gx(1222),
        z = gz(628),
        T = K.drumTable(x, z, PI / 2, 0.68, 0.39, 0.42, { bx: 0.52, bz: 0.6 });
      T('black', rbox(0.34, 0.012, 0.25, 0.004), -0.06, 0.428, -0.02);
      for (const [u, v, w, d] of [
        [0, 0.12, 0.34, 0.012],
        [0, -0.12, 0.34, 0.012],
        [0.165, 0, 0.012, 0.25],
        [-0.165, 0, 0.012, 0.25],
      ])
        T('black', rbox(w, 0.03, d, 0.004), u - 0.06, 0.44, v - 0.02);
      T('glassgreen', cyl(0.045, 0.04, 0.09, 24), 0.0, 0.48, -0.05);
      blooms(F(x - 0.05, 0.52, z), 7, 0.085, 0.05, 'petalpink', 0.05);
      T(
        'check',
        shape(new THREE.SphereGeometry(0.045, 20, 14), v => {
          v.y *= 1.15;
        }),
        -0.14,
        0.485,
        0.02,
      );
      T('white', rbox(0.21, 0.007, 0.28, 0.002), 0.36, 0.4245, 0.06, 0, 0.3);
      {
        const g = new THREE.PlaneGeometry(0.208, 0.278, 3, 4),
          q = g.attributes.uv,
          [a0, b0, c0, d0] = ART.pink;
        for (let i = 0; i < q.count; i++)
          q.setXY(i, a0 + (c0 - a0) * (0.1 + 0.8 * q.getX(i)), b0 + (d0 - b0) * (0.12 + 0.75 * q.getY(i)));
        g.rotateX(-PI / 2);
        T('gallery', g, 0.36, 0.4286, 0.06, 0, 0.3);
      }
      T('white', rbox(0.16, 0.004, 0.23, 0.0015), 0.33, 0.431, 0.1, 0, -0.25);
    }
    {
      const x = gx(1378),
        z = gz(398),
        Q = potted(x, 0, z, 'charcoal', 0.13, 0.24);
      Q(
        'plantpalm',
        palm(0.8, { atlas: 1, n: 12, len: 1.35, leaf: 0.32, pairs: 24, wid: 0.01, up: 1.45, droop: 1.1 }),
        0,
        0,
        0,
      );
      block(x, z, 0.14, 0.7);
    }
    {
      const z = gz(757),
        g = shape(rbox(0.88, 0.29, 0.22, 0.05, 0, 0, 0.08), v => {
          if (v.z > 0 && v.y < 0) v.z -= 0.07 * sm(0, -0.145, v.y);
        }),
        Q = F(E - 0.11, 2.36, z, East);
      Q('gloss', g, 0, 0, 0);
      Q('charcoal', rbox(0.8, 0.012, 0.05, 0.003), 0, -0.128, 0.045);
      for (const y of [1.45])
        for (const q of [-0.12, 0, 0.12])
          b('white', E - 0.008, y, z - 0.3 + q - 0.04, E, y + 0.07, z - 0.3 + q + 0.04, NC);
    }
    picture('tree', gx(1195), 1.74, S, Front, 0.6, 0.9);
    picture('print', gx(911), 1.95, gz(345) + 0.135, Rear, 0.24, 0.2, 'white', 0.05);
    m('waves', rbox(0.86, 0.014, 0.54, 0.006), gx(1000), 0.007, gz(345) + 0.5);
    dogbed(B, m, gx(935), gz(492), 0);
    B.spots.push({ kind: 'bed', p: [gx(935), 0.09, gz(492)], r: 0.6, label: "Charlie's bed" });
  }

  tuck(n0, gx(886), gz(362), gx(1417), gz(940) - 0.065);
  n0 = B.meshes.length;
  {
    // ----- dining: ribbed oval table, cane chairs, palms at the glass
    const x = gx(650),
      z = gz(404),
      T = K.drumTable(x, z, 0, 1.18, 0.56, 0.76, { bx: 0.4, bz: 0.6 });
    for (const s of [-1, 1])
      for (const i of [-1, 0, 1])
        K.caneChair(
          x + i * 0.6 + (rnd() - 0.5) * 0.04,
          z + s * (0.7 - Math.abs(i) * 0.05),
          (s > 0 ? PI : 0) + (rnd() - 0.5) * 0.12,
        );
    for (const [u, v] of [
      [-0.6, 0.28],
      [0, 0.33],
      [0.6, 0.28],
      [-0.6, -0.28],
      [0, -0.33],
      [0.6, -0.28],
    ])
      T('rope', K.disc(0.17, 0.17, 0.03), u, 0.763, v);
    T('coral', rbox(0.44, 0.005, 0.3, 0.002), 0.18, 0.769, 0.02, 0, 0.12);
    {
      const Q = F(x - 0.52, 0.76, z);
      pot(Q, 'ceramic', 0.085, 0.17);
      monstera(F(x - 0.52, 0.9, z), 0.42, 11);
    }
    T('white', rbox(0.2, 0.07, 0.12, 0.008), -0.18, 0.797, 0.08, 0, 0.2);
    {
      const Q = potted(gx(420), 0, gz(262), 'black', 0.15, 0.3);
      Q(
        'plantpalm',
        palm(0.92, { atlas: 1, n: 13, len: 1.2, leaf: 0.42, pairs: 17, wid: 0.02, up: 1.5, droop: 1.3 }),
        0,
        0.3,
        0,
      );
      Q('bark2', cyl(0.022, 0.03, 0.36, 10), 0, 0.15, 0);
      block(gx(420), gz(262), 0.15, 0.8);
    }
    {
      const X = gx(872),
        Z = gz(270);
      stand(F(X, 0, Z), 0.52, 0.12);
      const Q = potted(X, 0.36, Z, 'black', 0.115, 0.22);
      Q(
        'plantpalm',
        palm(0.6, { atlas: 1, n: 13, len: 1.3, leaf: 0.3, pairs: 24, wid: 0.009, up: 1.5, droop: 0.9 }),
        0,
        0,
        0,
      );
      block(X, Z, 0.13, 0.8);
    }
    picture('beach', gx(392) + 0.135, 1.62, gz(455), West, 1.24, 0.6, 'white', 0.004);
    K.clock(gx(392) + 0.135, 2.16, gz(452), West, 0.155);
    for (let i = 0; i < 4; i++) K.barStool(gx(590 + i * 73), gz(648), ((i % 2) - 0.5) * 0.3);
  }

  tuck(n0, gx(392) + 0.135, gz(236) + 0.135, gx(900) - 0.135, gz(1003));
  n0 = B.meshes.length;
  // ---------- upstairs ----------
  const Y = F2,
    U = (x, z) => [ux(x), uz(z)];
  {
    // landing palm, mirrored console in the hall
    const [x, z] = U(507, 1322),
      k0 = B.meshes.length,
      Q = potted(x, Y, z, 'black', 0.17, 0.32);
    Q(
      'plantpalm',
      palm(0.72, { atlas: 1, n: 13, len: 1.15, leaf: 0.3, pairs: 18, wid: 0.016, up: 1.5, droop: 1.2 }),
      0,
      0.16,
      0,
    );
    for (const a of [0, 2, 4])
      Q(
        'bark2',
        cyl(0.014, 0.018, 0.3, 8),
        Math.cos(a) * 0.03,
        0.1,
        Math.sin(a) * 0.03,
        Math.sin(a) * 0.1,
        0,
        -Math.cos(a) * 0.1,
      );
    tuck(k0, -1.5, -0.36, 9, 9);
    block(x, z, 0.17, 0.8, Y);
    const W = ux(816) - 0.062,
      zz = uz(1085),
      P = F(W - 0.19, Y, zz, East);
    for (const s of [-1, 1])
      P(
        'mirror',
        shape(rbox(0.2, 0.72, 0.05, 0.003, 0, 0, 0.1), v => {
          v.x += -0.22 * v.y;
          v.x *= 1 - 0.7 * (v.y + 0.36) * 0.6;
        }),
        s * 0.03,
        0.37,
        s * 0.06,
      );
    P('mirror', rbox(0.3, 0.03, 0.3, 0.003), 0, 0.015, 0);
    P('glassgreen', rbox(1.05, 0.014, 0.36, 0.004), 0, 0.765, 0);
    P(
      'frost',
      drape(1.04, 0.35, -0.6, 0.6, -0.3, 0.3, { lift: 0.004, fold: 0.016, puff: 0.001, step: 0.034, r: 0.012 }),
      0,
      0.776,
      0,
    );
    settle(B, 'console cloth', { gap: 0.014, stiff: 0.05, secs: 2, thick: 0.001 });
    col(P, -0.52, 0.52, 0.68, 0.775, -0.18, 0.18, Y);
    col(P, -0.14, 0.14, 0, 0.7, -0.14, 0.14, Y);
    P(
      'chrome',
      lathe(
        [
          [0.13, 0],
          [0.14, 0],
          [0.145, 0.035],
          [0.135, 0.035],
          [0.13, 0.008],
          [0, 0.006],
        ],
        40,
      ),
      0.02,
      0.787,
      0,
    );
    {
      const D = F(W - 0.2, Y + 0.789, zz + 0.05, PI * 0.95),
        S = 'chrome';
      D(
        S,
        shape(new THREE.SphereGeometry(0.034, 20, 14), v => {
          v.z *= 1.7;
        }),
        0,
        0.125,
        0,
      );
      D(
        S,
        tube(
          [
            [0, 0.14, 0.04],
            [0, 0.19, 0.062],
            [0, 0.225, 0.07],
          ],
          0.013,
          10,
        ),
        0,
        0,
        0,
      );
      D(
        S,
        shape(new THREE.SphereGeometry(0.024, 18, 12), v => {
          v.z *= 1.4;
        }),
        0,
        0.235,
        0.082,
      );
      for (const q of [-1, 1]) {
        D(S, cyl(0.002, 0.01, 0.045, 8), q * 0.02, 0.27, 0.07, 0, 0, -q * 0.5);
        for (const v of [-0.035, 0.038]) D(S, cyl(0.0075, 0.0045, 0.11, 8), q * 0.016, 0.055, v);
      }
    }
    {
      const Q = F(W, Y + 1.62, zz, East);
      Q('mirror', rbox(0.5, 0.78, 0.018, 0.003), 0, 0, 0.01);
      Q('mirror', rbox(0.38, 0.66, 0.014, 0.003), 0, 0, 0.022);
    }
  }
  {
    // sitting room: big round-ended table, tub chairs, the gold painting
    const [x, z] = U(330, 1035),
      T = K.drumTable(x, z, 0, 0.82, 0.66, 0.76, { Y, rim: 1, bx: 0.42, bz: 0.52 });
    for (const [a, d, mat] of [
      [0.1, 0.98, 'boucle'],
      [PI * 0.5 + 0.15, 0.98, 'bouclegrey'],
      [PI - 0.1, 1.0, 'boucle'],
      [PI * 1.5, 1.0, 'bouclegrey'],
    ])
      K.shellSeat(
        x + Math.cos(a) * d * 0.98,
        z + Math.sin(a) * d * 0.88,
        Math.atan2(-Math.cos(a), -Math.sin(a)),
        mat,
        Y,
      );
    {
      const Q = F(x - 0.1, Y + 0.76, z);
      pot(Q, 'black', 0.085, 0.14);
      orchid(F(x - 0.1, Y + 0.88, z, 0.6), 0.38, 11, 'petalwhite');
    }
    const N = uz(809) + 0.062;
    picture('gold', ux(380), Y + 1.36, N, Rear, 1.96, 0.98, 'gold', 0.014);
    K.clock(ux(360), Y + 2.16, N, Rear, 0.13, 'white', 'oakleg');
    {
      const [a, c] = U(534, 884),
        P = F(a, Y, c);
      stand(P, 0.66, 0.13);
      P(
        'black',
        lathe(
          [
            [0.12, 0],
            [0.13, 0.24],
            [0.127, 0.24],
            [0.117, 0.005],
            [0, 0.005],
          ],
          36,
        ),
        0,
        0.48,
        0,
      );
      orchid(F(a, Y + 0.64, c, 2.4), 0.62, 15, 'petalyellow', 'petalred');
      block(a, c, 0.13, 0.8, Y);
    }
    {
      const [a, c] = U(150, 1232),
        P = F(a, Y, c, 2.4);
      P(
        'white',
        lathe(
          [
            [0, 0.03],
            [0.02, 0.03],
            [0.12, 0.015],
            [0.13, 0],
          ].reverse(),
          36,
        ),
        0,
        0,
        0,
      );
      P(
        'white',
        tube(
          [
            [0, 0.02, 0],
            [0, 0.9, 0],
            [0, 1.28, 0],
            [0, 1.42, 0.04],
            [0, 1.44, 0.12],
          ],
          0.009,
          40,
        ),
        0,
        0,
        0,
      );
      P(
        'white',
        lathe(
          [
            [0.018, 0.11],
            [0.03, 0.1],
            [0.062, 0],
            [0.056, 0],
            [0.026, 0.09],
          ],
          28,
        ),
        0,
        1.36,
        0.15,
        0.5,
      );
      P('glow', new THREE.SphereGeometry(0.028, 14, 10), 0, 1.37, 0.16);
      block(a, c, 0.11, 1.2, Y);
    }
  }
  tuck(n0, ux(108) + 0.125, uz(809) + 0.06, ux(816) - 0.06, uz(1427));
  n0 = B.meshes.length;
  {
    // main bedroom: two armchairs, plant tower, fan by the dark blind
    const W = ux(639) + 0.062;
    for (const [i, q] of [1792, 1962].entries()) {
      const P = K.armchair(W + 0.5, uz(q), West, Y);
      pil(P, i ? 'navy' : 'headcloth', i ? 0 : 0.04, 0.72, -0.1, -0.32, 0, 0.06, 0.42);
      if (i) {
        P(
          'linen',
          drape(0.44, 0.16, -0.32, 0.34, -0.32, 0.3, { lift: 0.02, fold: 0.02, puff: 0.02, step: 0.03 }),
          0.02,
          0.965,
          -0.32,
        );
        settle(B, 'chair throw', { secs: 1.6, thick: 0.002 });
        P('check', sheet(0.62, 0.7, 0.026), 0.18, 0.64, 0.16, 0, 0.4);
        settle(B, 'chair blanket', { gather: [0.62, 0.62], sd: 2, thick: 0.003 });
      }
    }
    {
      const T = K.sideTable(W + 0.36, uz(1877), 0.5, 0.19, 'white', 'white', { Y, rim: 0 });
      T('white', cyl(0.16, 0.16, 0.016, 40), 0, 0.16, 0);
      T('white', K.disc(0.156, 0.156, 0.035), 0, 0.1685, 0);
    }
    K.heater(W + 0.8, uz(1715), West + 0.5, Y);
    const [tx, tz] = U(905, 2172),
      k0 = B.meshes.length,
      P = F(tx, Y, tz);
    for (const [y, r, n] of [
      [0.18, 0.27, 6],
      [0.55, 0.21, 5],
      [0.95, 0.12, 3],
    ]) {
      P('black', new THREE.TorusGeometry(r, 0.005, 6, 32), 0, y, 0, PI / 2);
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n + y,
          u = Math.cos(a) * r,
          v = Math.sin(a) * r,
          Q = F(tx + u, Y + y, tz + v);
        pot(Q, 'white', 0.062, 0.1);
        const L = F(tx + u, Y + y + 0.09, tz + v);
        i % 3 === 0 ? trail(L, 7, 0.22) : i % 3 === 1 ? tuft(L, 30, 0.24, 0.0075) : bush(L, 0.21, 9);
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      P(
        'black',
        tube(
          [
            [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3],
            [Math.cos(a) * 0.27, 0.18, Math.sin(a) * 0.27],
            [Math.cos(a) * 0.21, 0.55, Math.sin(a) * 0.21],
            [Math.cos(a) * 0.1, 1.0, Math.sin(a) * 0.1],
          ],
          0.006,
          16,
        ),
        0,
        0,
        0,
      );
    }
    P('plantpalm', palm(0.42, { atlas: 1, n: 11, len: 0.9, leaf: 0.34, pairs: 12, wid: 0.03, up: 1.45 }), 0, 1.03, 0);
    tuck(k0, 1.67, -9, 9, 7.26);
    block(tx, tz, 0.27, 0.9, Y);
    picture('chilli', ux(1002), Y + 1.72, uz(2227) - 0.127, Front, 0.6, 0.74);
    K.fan(ux(1062), uz(2122), PI - 0.5, Y);
  }
  tuck(n0, ux(639) + 0.06, uz(1670), ux(1355) - 0.125, uz(2227) - 0.125);
  n0 = B.meshes.length;
  {
    // guest room extras around the pink bed
    const [cx, z] = U(950, 62),
      Z = z + 0.27,
      night = x => {
        const P = F(x, Y, Z);
        P('gloss', rbox(0.48, 0.02, 0.4, 0.004), 0, 0.53, 0);
        P('gloss', rbox(0.48, 0.02, 0.4, 0.004), 0, 0.2, 0);
        for (const s of [-1, 1]) P('gloss', rbox(0.02, 0.34, 0.4, 0.003), s * 0.23, 0.365, 0);
        P('gloss', rbox(0.44, 0.32, 0.012, 0.002), 0, 0.365, -0.19);
        P('gloss', rbox(0.435, 0.13, 0.018, 0.003), 0, 0.45, 0.19);
        P('lightwood', rbox(0.24, 0.014, 0.012, 0.003), 0, 0.512, 0.198);
        K.legs(P, 'lightwood', 0.36, 0.28, 0.19, 0.016, 0.06);
        col(P, -0.24, 0.24, 0, 0.54, -0.2, 0.2, Y);
        return P;
      };
    night(cx - 1.1);
    {
      const P = night(cx + 1.1);
      P(
        'gold',
        lathe(
          [
            [0, 0],
            [0.055, 0],
            [0.05, 0.012],
            [0.016, 0.03],
            [0.02, 0.06],
            [0.012, 0.12],
            [0.012, 0.17],
          ],
          28,
        ),
        -0.04,
        0.54,
        0,
      );
      P(
        'linen',
        lathe(
          [
            [0.1, 0],
            [0.085, 0.04],
            [0.05, 0.1],
            [0.03, 0.115],
          ],
          36,
        ),
        -0.04,
        0.68,
        0,
      );
      P('glow', new THREE.SphereGeometry(0.022, 12, 8), -0.04, 0.72, 0);
    }
    {
      const x = ux(765),
        zz = uz(92),
        Q = potted(x, Y, zz, 'black', 0.105, 0.2);
      strelitzia(Q, 1.02, 9, { W: 0.13, L: 0.56, flower: 1 });
      block(x, zz, 0.11, 0.5, Y);
    }
    K.clock(cx + 1.28, Y + 1.98, uz(36) + 0.127, Rear, 0.145, 'white', 'steel');
    for (const [u, v, r] of [
      [-1.02, 0.92, 0.7],
      [-0.9, 1.22, 1.0],
    ]) {
      const P = F(cx + u, Y, z + v, r);
      P(
        'bluevase',
        shape(rbox(0.095, 0.018, 0.25, 0.007, 0, 0, 0.03), q => {
          q.x *= 1 - 0.22 * Math.cos(q.z * 14 + 0.6);
        }),
        0,
        0.009,
        0,
      );
      P(
        'navy',
        tube(
          [
            [-0.035, 0.02, -0.01],
            [-0.012, 0.045, 0.04],
            [0, 0.022, 0.075],
            [0.012, 0.045, 0.04],
            [0.035, 0.02, -0.01],
          ],
          0.005,
          18,
        ),
        0,
        0,
        0,
      );
    }
  }
  tuck(n0, ux(736) + 0.06, uz(36) + 0.125, ux(1164) - 0.06, uz(445) - 0.06);
  n0 = B.meshes.length;
  {
    // home office in the back corner room: dark sofa, desk at the window, shelves, printer table
    const S = uz(445) - 0.062,
      N = uz(36) + 0.127,
      P = K.lounge(ux(455), S - 0.52, Front, 2.0, { S: 'sofadark', Y, hi: 0.26 });
    P('charthrow', sheet(1.05, 1.15, 0.029), -0.02, 0.72, 0.16, 0, 0.4);
    settle(B, 'office throw', { gather: [0.58, 0.62], sd: 8, thick: 0.004 });
    pil(P, 'stripe', -0.6, 0.69, 0.02, -0.42, -0.2, 0, 0.5);
    B.spots.push({ kind: 'nap', p: [ux(455) - 0.52, Y + 0.5, S - 0.62], r: 1.15, label: 'The office sofa' });
    const D = K.liftDesk(ux(402) + 0.1, N + 0.37, 0, 1.2, 0.6, 0.74, 'charcoal', 'white', Y);
    K.monitor(D, 0.4, 0.74, -0.14, 0.62, 0.36, null, -0.12, 0.3);
    D('black', rbox(0.32, 0.014, 0.22, 0.004), -0.22, 0.748, 0.04);
    D('black', rbox(0.32, 0.21, 0.008, 0.003), -0.22, 0.85, -0.1, -0.22);
    D('screen', new THREE.PlaneGeometry(0.3, 0.19), -0.22, 0.85, -0.095, -0.22);
    for (let i = 0; i < 4; i++)
      D(
        ['mint', 'white', 'navy', 'coral'][i],
        rbox(0.21, 0.014, 0.29, 0.002),
        0.5,
        0.748 + i * 0.015,
        0.1,
        0,
        i * 0.12,
      );
    D('steel', cyl(0.035, 0.03, 0.13, 24), 0.12, 0.805, -0.05);
    K.deskChair(ux(402) + 0.38, N + 1.02, PI + 0.35, { Y, back: 0.74 });
    {
      const x0 = ux(402) + 0.74,
        w = 0.6,
        x1 = x0 + w;
      for (const x of [x0, x1 - 0.018]) b('white', x, Y, N, x + 0.018, Y + 1.06, N + 0.28, NC);
      b('white', x0, Y, N, x1, Y + 1.06, N + 0.012, NC);
      for (const y of [0.02, 0.36, 0.7, 1.045]) b('white', x0, Y + y, N, x1, Y + y + 0.018, N + 0.28, NC);
      B.collide(x0, Y, N, x1, Y + 1.06, N + 0.28);
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < (r === 1 ? 5 : 11); i++) {
          const h = 0.18 + 0.09 * rnd(),
            X = x0 + 0.04 + i * 0.038;
          b(
            ['navy', 'coral', 'white', 'redcloth', 'pinkquilt', 'black', 'mint'][(i * 3 + r) % 7],
            X,
            Y + [0.038, 0.378, 0.718][r],
            N + 0.04,
            X + 0.03,
            Y + [0.038, 0.378, 0.718][r] + h,
            N + 0.22,
            NC,
          );
        }
      const tx = (x1 + ux(736) - 0.062) / 2 + 0.02,
        Q = F(tx, Y, N + 0.3);
      Q('wenge', rbox(1.0, 0.035, 0.54, 0.006), 0, 0.47, 0);
      Q('wenge', rbox(0.86, 0.09, 0.42, 0.004), 0, 0.41, 0);
      Q('wenge', rbox(0.32, 0.07, 0.012, 0.002), 0, 0.41, 0.215);
      Q('gold', new THREE.SphereGeometry(0.012, 12, 8), 0, 0.41, 0.228);
      K.legs(Q, 'wenge', 0.88, 0.42, 0.45, 0.032, 0);
      col(Q, -0.5, 0.5, 0.36, 0.488, -0.27, 0.27, Y);
      for (const s of [-1, 1])
        for (const v of [-1, 1]) col(Q, s * 0.44 - 0.03, s * 0.44 + 0.03, 0, 0.4, v * 0.21 - 0.03, v * 0.21 + 0.03, Y);
      Q('black', rbox(0.4, 0.19, 0.34, 0.018), -0.1, 0.585, 0);
      Q('blackgloss', rbox(0.14, 0.06, 0.004, 0.001), -0.1, 0.61, 0.172);
      Q('charcoal', rbox(0.3, 0.02, 0.02, 0.003), -0.1, 0.53, 0.172);
      Q('glassgreen', cyl(0.06, 0.05, 0.12, 28), 0.32, 0.55, 0.02);
      blooms(F(tx + 0.32, Y + 0.58, N + 0.32), 11, 0.13, 0.062, 'petalblue', 0.07);
    }
  }
  {
    // laundry room upstairs: drying rack at the window, ironing board
    const [x, z] = U(1212, 548),
      P = F(x, Y, z, 0.35);
    for (const s of [-1, 1]) {
      P('black', rbox(1.5, 0.02, 0.018, 0.003), 0, 0.95, s * 0.27);
      for (const q of [-1, 1])
        P(
          'black',
          tube(
            [
              [q * -0.38, 0.95, s * 0.25],
              [q * 0.02, 0.5, s * 0.25],
              [q * 0.4, 0.02, s * 0.25],
            ],
            0.011,
            12,
          ),
          0,
          0,
          0,
        );
    }
    for (const q of [-1, 1]) P('black', rbox(0.02, 0.02, 0.56, 0.004), q * 0.4, 0.02, 0);
    for (let i = 0; i < 17; i++) P('black', cyl(0.0035, 0.0035, 0.54, 6), -0.72 + i * 0.09, 0.955, 0, PI / 2);
    for (let i = 0; i < 7; i++) P('black', cyl(0.003, 0.003, 0.8, 6), -0.32, 1.06, -0.24 + i * 0.08, 0, 0, PI / 2);
    for (const q of [-0.72, 0.08]) P('black', rbox(0.012, 0.012, 0.5, 0.003), q, 1.06, 0);
    for (const q of [-1, 1]) col(P, q * 0.4 - 0.03, q * 0.4 + 0.03, 0, 0.1, -0.27, 0.27, Y);
    const [a, c] = U(1040, 768),
      Q = F(a, Y, c, 0.06),
      g = new THREE.Shape();
    g.moveTo(-0.58, -0.17);
    g.lineTo(0.3, -0.17);
    g.quadraticCurveTo(0.6, -0.13, 0.62, 0);
    g.quadraticCurveTo(0.6, 0.13, 0.3, 0.17);
    g.lineTo(-0.58, 0.17);
    g.closePath();
    Q(
      'spots',
      new THREE.ExtrudeGeometry(g, {
        depth: 0.03,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 2,
        curveSegments: 16,
      }),
      0,
      0.84,
      0,
      PI / 2,
    );
    for (const q of [-1, 1]) {
      Q(
        'white',
        tube(
          [
            [q * -0.32, 0.81, 0],
            [0, 0.44, 0],
            [q * 0.36, 0.03, 0],
          ],
          0.012,
          12,
        ),
        0,
        0,
        q * 0.03,
      );
      Q('white', cyl(0.012, 0.012, 0.42, 10), q * 0.36, 0.03, 0, PI / 2);
      for (const s of [-1, 1]) Q('black', cyl(0.017, 0.017, 0.03, 12), q * 0.36, 0.03, s * 0.21, PI / 2);
    }
    col(Q, -0.38, 0.38, 0, 0.06, -0.2, 0.2, Y);
    K.clock(ux(1355) - 0.127, Y + 1.95, uz(655), East, 0.15);
    B.prop('wicker_basket_02', '.', ux(925), Y, uz(785), { in: 1, s: 1.0, ry: 0.4 });
  }
  {
    // ensuite passage: laundry hamper, fiddle-leaf fig
    const [x, z] = U(912, 1322),
      P = F(x, Y, z);
    P(
      'frost',
      lathe(
        [
          [0, 0],
          [0.17, 0],
          [0.175, 0.02],
          [0.172, 0.5],
          [0.168, 0.5],
          [0.165, 0.02],
          [0, 0.01],
        ],
        40,
      ),
      0,
      0,
      0,
    );
    for (const y of [0.01, 0.17, 0.33, 0.5]) P('white', new THREE.TorusGeometry(0.174, 0.008, 8, 40), 0, y, 0, PI / 2);
    P('sheetblue', pad(0.24, 0.2, 0.24, { r: 0.08, wr: 0.02 }), 0, 0.32, 0);
    block(x, z, 0.16, 0.5, Y);
    const [a, c] = U(1128, 1296),
      Q = potted(a, Y, c, 'white', 0.16, 0.3),
      f = new Green();
    Q('bark2', stalk([new V(), new V(0.02, 0.3, 0), new V(0, 0.62, 0.02)], 0.01, 8), 0, 0, 0);
    for (let i = 0; i < 16; i++)
      f.leaf(new V(0.01, 0.16 + 0.032 * i, 0.01), dirOf(ga(i), 0.45 + i * 0.03), 0.25, 0.085, {
        droop: 0.7,
        seg: 11,
        xs: 6,
        wave: 0.09,
        cup: 0.12,
        prof: t => Math.pow(Math.sin(PI * Math.pow(0.05 + 0.93 * t, 1.25)), 0.75),
      });
    Q('plantfig', f.geo(), 0, 0, 0);
    block(a, c, 0.15, 0.7, Y);
  }
}
