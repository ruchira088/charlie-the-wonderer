// Street trees and hedges, grown branch by branch. Every leaf is a small folded blade carrying a scan of a real leaf.
// Used twice: drawn in the game (instanced, moving in the wind) and as shade casters in the light bake.
import * as THREE from 'three';
const V = THREE.Vector3,
  UP = new V(0, 1, 0),
  PI = Math.PI,
  { lerp, clamp } = THREE.MathUtils;
const KIND = {
  // h height, clear bare trunk, r crown radius, limbs, el limb angle, leaf length/width, hang how far leaves droop,
  // tex, tint, wood tint
  pear: {
    h: 5.4,
    clear: 1.25,
    r: 1.35,
    limbs: 21,
    el: 0.85,
    sub: 6,
    twig: 4,
    per: 24,
    leaf: [0.076, 0.027],
    hang: 0.25,
    tr: 0.055,
    tex: 'fol_small',
    col: [0.62, 0.74, 0.5],
    wood: [0.62, 0.56, 0.5],
  },
  maple: {
    h: 4.6,
    clear: 1.5,
    r: 1.75,
    limbs: 18,
    el: 0.55,
    sub: 7,
    twig: 4,
    per: 23,
    leaf: [0.084, 0.031],
    hang: 0.35,
    tr: 0.06,
    tex: 'fol_small',
    col: [0.8, 0.8, 0.42],
    wood: [0.66, 0.6, 0.54],
  },
  gum: {
    h: 8.2,
    clear: 2.6,
    r: 2.3,
    limbs: 15,
    el: 0.75,
    sub: 7,
    twig: 5,
    per: 22,
    leaf: [0.15, 0.017],
    hang: 1.5,
    tr: 0.1,
    tex: 'fol_olive',
    col: [1.05, 1.02, 0.8],
    wood: [1.75, 1.72, 1.66],
  },
  hedge: {
    h: 0.8,
    clear: 0,
    r: 0.5,
    tex: 'fol_small',
    n: 1900,
    leaf: [0.055, 0.021],
    hang: 0,
    col: [0.55, 0.66, 0.42],
  },
  screen: {
    h: 2.5,
    clear: 0,
    r: 0.62,
    tex: 'fol_small',
    n: 3000,
    leaf: [0.085, 0.031],
    hang: 0.1,
    col: [0.5, 0.62, 0.4],
  },
  far: { h: 10, clear: 1.5, r: 4.2, tex: 'fol_olive', n: 620, leaf: [0.95, 0.34], hang: 0.6, col: [0.62, 0.66, 0.5] },
};
export const TREE = KIND;
const cache = {};
/** { leaf, wood } for one tree. lod 0 = close, 1 = across the road or in the bake */
export function growTree(kind, seed = 0, lod = 0) {
  const key = [kind, seed, lod].join();
  if (cache[key]) return cache[key];
  const K = KIND[kind];
  let s = 977 + seed * 7919 + kind.length * 31;
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296,
    R = (a, b) => a + (b - a) * r();
  const P = [],
    N = [],
    T = [],
    C = [],
    I = [],
    wp = [],
    wn = [],
    wt = [],
    wi = [],
    mid = new V(0, K.clear + (K.h - K.clear) * 0.42, 0),
    hh = (K.h - K.clear) * 0.55;
  const tube = (pts, r0, r1, sides) => {
    let L = 0;
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1),
        d = pts[Math.min(i + 1, pts.length - 1)]
          .clone()
          .sub(pts[Math.max(i - 1, 0)])
          .normalize(),
        u = new V(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(),
        w = d.clone().cross(u),
        rr = lerp(r0, r1, t);
      if (i) L += p.distanceTo(pts[i - 1]);
      const b = wp.length / 3;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * 2 * PI,
          n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
        wp.push(p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr);
        wn.push(n.x, n.y, n.z);
        wt.push((j / sides) * Math.max(1, Math.round(r0 * 12.6)), L * 2);
        if (i && j < sides) {
          const q = b + j,
            o = q - sides - 1;
          wi.push(o, o + 1, q, o + 1, q + 1, q);
        }
      }
    });
  };
  const big = lod ? 2.15 : 1,
    d2 = new V(),
    out = new V();
  const leaf = (o, d) => {
    const k = K.leaf,
      L = k[0] * big * R(0.7, 1.25),
      W = k[1] * big * R(0.85, 1.2);
    d2.copy(d);
    d2.y -= K.hang * R(0.5, 1.2);
    d2.normalize();
    const sd = new V(R(-1, 1), R(-0.6, 0.6), R(-1, 1)).cross(d2);
    if (sd.lengthSq() < 1e-4) return;
    sd.normalize();
    const up = d2.clone().cross(sd).normalize();
    if (up.y < 0) up.negate();
    out.copy(o).sub(mid);
    out.y *= K.r / hh;
    const q = clamp(out.length() / K.r, 0, 1.2);
    out.normalize();
    const n = up.clone().multiplyScalar(0.55).add(out.multiplyScalar(0.75)).normalize(),
      sh =
        lerp(0.34, 1.05, clamp((q - 0.25) / 0.7, 0, 1)) *
        lerp(0.8, 1.05, clamp((o.y - K.clear) / (K.h - K.clear), 0, 1)) *
        R(0.78, 1.2),
      warm = R(-0.1, 0.12);
    const b = P.length / 3,
      cell = (r() * 4) | 0,
      add = (t, x, f) => {
        P.push(
          o.x + d2.x * L * t + sd.x * x * W + up.x * f * W,
          o.y + d2.y * L * t + sd.y * x * W + up.y * f * W - 0.1 * L * t * t,
          o.z + d2.z * L * t + sd.z * x * W + up.z * f * W,
        );
        N.push(n.x, n.y, n.z);
        T.push((cell + 0.5 + x * 0.4) / 4, 0.05 + 0.9 * t);
        C.push(sh * (1 + warm), sh, sh * (1 - warm));
      };
    if (lod) {
      add(0, 0, 0);
      add(0.45, -1, 0.3);
      add(0.45, 1, 0.3);
      add(1, 0, 0);
      I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    } else {
      add(0, 0, 0);
      add(0.3, -0.9, 0.35);
      add(0.3, 0.9, 0.35);
      add(0.68, -0.72, 0.3);
      add(0.68, 0.72, 0.3);
      add(1, 0, 0);
      I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3, b + 3, b + 4, b + 5);
    }
  };
  if (K.n) {
    // leaves on a lumpy shell: hedges and distant crowns
    const n = lod && kind !== 'far' ? K.n / 4 : K.n;
    for (let i = 0; i < n; i++) {
      const a = r() * 2 * PI,
        y = R(kind === 'far' ? -0.95 : -0.6, 1),
        q = Math.sqrt(1 - y * y),
        lump = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.13 * Math.sin(y * 6 + a * 2 + seed * 2),
        f = lump * (1 - 0.35 * r() ** 2),
        d = new V(Math.cos(a) * q, y, Math.sin(a) * q);
      leaf(
        new V(d.x * K.r * f, mid.y + d.y * hh * f, d.z * K.r * f),
        d
          .clone()
          .add(new V(R(-0.6, 0.6), R(-0.2, 0.8), R(-0.6, 0.6)))
          .normalize(),
      );
    }
    if (K.clear) tube([new V(), new V(0.1, K.clear, 0), new V(0, K.h * 0.5, 0)], 0.2, 0.08, 7);
  } else {
    const wob = () => R(-0.05, 0.05) * K.h * 0.22,
      trunk = [new V()];
    for (let i = 1; i <= 7; i++) trunk.push(new V((wob() * i) / 7, (K.h * 0.93 * i) / 7, (wob() * i) / 7));
    const at = y => {
      const t = clamp((y / (K.h * 0.93)) * 7, 0, 6.999),
        i = t | 0;
      return trunk[i].clone().lerp(trunk[i + 1], t - i);
    };
    tube([new V(0, -0.05, 0), ...trunk.slice(1)], K.tr, 0.012, lod ? 6 : 10);
    if (!lod) tube([new V(0, -0.05, 0), new V(0, 0.1, 0), new V(0, 0.35, 0)], K.tr * 1.7, K.tr * 0.98, 10);
    const bend = (o, d, L, n, lift) => {
      const pts = [o.clone()],
        q = o.clone(),
        e = d.clone();
      for (let i = 0; i < n; i++) {
        q.addScaledVector(e, L / n);
        pts.push(q.clone());
        e.y += lift / n;
        e.x += R(-0.22, 0.22);
        e.z += R(-0.22, 0.22);
        e.normalize();
      }
      return pts;
    };
    const on = (pts, t) => {
      const u = clamp(t, 0, 0.999) * (pts.length - 1),
        i = u | 0;
      return [pts[i].clone().lerp(pts[i + 1], u - i), pts[i + 1].clone().sub(pts[i]).normalize()];
    };
    for (let i = 0; i < K.limbs; i++) {
      const t = (i + 0.5) / K.limbs,
        y = lerp(K.clear, K.h * 0.92, t),
        a = i * 2.39996 + R(-0.3, 0.3),
        prof = Math.sqrt(Math.max(0.05, 1 - ((y + K.r * 0.25 - mid.y) / (hh * 1.12)) ** 2)),
        L = K.r * prof * R(0.95, 1.25),
        el = lerp(K.el * 0.7, K.el * 1.35, t),
        d = new V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)),
        limb = bend(at(y), d, L, 5, 0.15);
      tube(limb, K.tr * lerp(0.42, 0.16, t), 0.006, lod ? 3 : 5);
      for (let j = 0; j < K.sub; j++) {
        const [o, e] = on(limb, lerp(0.25, 1, (j + 0.6) / K.sub)),
          b = e
            .clone()
            .multiplyScalar(0.7)
            .add(new V(R(-1, 1), R(-0.45, 0.75), R(-1, 1)).normalize())
            .normalize(),
          sl = L * R(0.32, 0.5) * (1.15 - (0.5 * j) / K.sub),
          sub = bend(o, b, sl, 3, 0.1);
        if (!lod) tube(sub, 0.009, 0.0035, 3);
        for (let k = 0; k < K.twig; k++) {
          const [o2, e2] = on(sub, (k + 1) / K.twig),
            b2 = e2
              .clone()
              .multiplyScalar(0.6)
              .add(new V(R(-1, 1), R(-0.5, 0.8), R(-1, 1)).normalize())
              .normalize(),
            tw = bend(o2, b2, sl * R(0.45, 0.7), 2, -0.1 * K.hang);
          if (!lod) tube(tw, 0.0035, 0.0015, 3);
          const n = lod ? K.per / 3.6 : K.per;
          for (let q = 0; q < n; q++) {
            const [o3, e3] = on(tw, Math.sqrt((q + r()) / n));
            leaf(
              o3,
              e3
                .clone()
                .multiplyScalar(0.45)
                .add(new V(R(-1, 1), R(-0.6, 0.9), R(-1, 1)).normalize())
                .normalize(),
            );
          }
        }
      }
    }
  }
  const mk = (p, n, t, i, c) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(i);
    return g;
  };
  return (cache[key] = { leaf: mk(P, N, T, I, C), wood: wp.length ? mk(wp, wn, wt, wi) : null });
}
/** world-space triangles of the trees that shade the ground, for the bake */
export function treeShade(list) {
  const out = [];
  for (const t of list)
    if (t.kind !== 'far' && !t.noshade) {
      const g = growTree(t.kind, t.v, 1),
        M = new THREE.Matrix4().compose(
          new V(t.x, t.y, t.z),
          new THREE.Quaternion().setFromAxisAngle(UP, t.ry || 0),
          new V().setScalar(t.s || 1),
        );
      for (const q of [g.leaf, g.wood]) if (q) out.push(q.clone().applyMatrix4(M));
    }
  return out;
}
