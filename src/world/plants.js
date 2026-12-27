// Indoor plants. Shapes follow each species; the surfaces are straightened scans of real leaves (tools/foliage.py),
// four to a strip.
// uv: u = (which leaf + across) / 4 + a whole number that the shader turns into a small tint of its own per leaf; v =
// stalk to tip.
import * as THREE from 'three';
import { lathe, merge, rnd, cyl } from './builder.js';
const PI = Math.PI,
  V = THREE.Vector3,
  UP = new V(0, 1, 0),
  { clamp, lerp } = THREE.MathUtils,
  sm = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
export const dirOf = (a, e) => new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)),
  curve = pts => new THREE.CatmullRomCurve3(pts),
  ga = i => i * 2.39996;
/** round stalk along a curve; r(t) is its radius, or [thick, thin] */
export function stalk(pts, r, seg = 10, sides = 6) {
  const c = Array.isArray(pts) ? curve(pts) : pts,
    f = typeof r === 'function' ? r : Array.isArray(r) ? t => lerp(r[0], r[1], t) : () => r,
    g = new THREE.TubeGeometry(c, seg, 1, sides),
    p = g.attributes.position,
    uv = g.attributes.uv,
    o = new V(),
    L = c.getLength();
  for (let i = 0; i <= seg; i++) {
    c.getPointAt(i / seg, o);
    const k = f(i / seg);
    for (let j = 0; j <= sides; j++) {
      const q = i * (sides + 1) + j;
      p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k);
      uv.setXY(q, (i / seg) * L, (j / sides) * 0.06);
    }
  }
  return g;
}
export class Green {
  pos = [];
  uv = [];
  idx = [];
  /**
   * one blade: grows from o along d, bends down by `droop`, folds along its rib, waves at the rim. prof(t) is the half
   * width, 0..1
   */
  leaf(
    o,
    d,
    L,
    W,
    {
      droop = 0.6,
      seg = 7,
      fold = 0.25,
      prof = t => Math.sin(PI * Math.min(1, 0.1 + 0.9 * t)),
      twist = 0,
      xs = 2,
      wave = 0,
      cup = 0,
      side: sd,
    } = {},
  ) {
    const p = o.clone(),
      D = d.clone().normalize(),
      side = sd ? sd.clone() : UP.clone().cross(D);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(D, twist);
    const b = this.pos.length / 3,
      cell = (rnd() * 4) | 0,
      tint = (rnd() * 61) | 0,
      q = rnd() * 6,
      mir = rnd() < 0.5 ? -1 : 1,
      n = xs + 1;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg,
        up = D.clone().cross(side).normalize(),
        w = W * Math.max(0, prof(t)) + 0.0004,
        e = new V();
      for (let j = 0; j <= xs; j++) {
        const s = (j / xs) * 2 - 1,
          a = Math.abs(s);
        e.copy(p)
          .addScaledVector(side, s * w * (1 - 0.25 * cup * a * a))
          .addScaledVector(up, w * (fold * a + cup * a * a) + wave * W * a * a * Math.sin(t * 13 + q + s * 2));
        this.pos.push(e.x, e.y, e.z);
        this.uv.push(tint + (cell + 0.5 + (mir * s * 0.47 * w) / W) / 4, 0.006 + 0.985 * t);
      }
      if (i < seg)
        for (let j = 0; j < xs; j++) {
          const k = b + i * n + j;
          this.idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
        }
      p.addScaledVector(D, L / seg);
      D.y -= (droop / seg) * (0.4 + 1.2 * t);
      D.normalize();
    }
    return this;
  }
  /** heart-shaped leaf held at its notch; `gap` opens the slits of a grown monstera */
  heart(o, d, L, { gap = 0.8, droop = 0.9, roll = 0 } = {}) {
    const R = [
        [0.36, 0.1, 0.03],
        [0.36, 0.27, 0.015],
        [0.36, 0.42, 0.15],
        [0.36, 0.475, 0.335],
        [0.445, 0.46, 0.52],
        [0.55, 0.395, 0.69],
        [0.67, 0.29, 0.835],
        [0.81, 0.15, 0.945],
        [1, 0, 1],
      ],
      f = d.clone().setY(0).normalize(),
      side = UP.clone().cross(f).normalize(),
      e0 = Math.asin(clamp(d.y, -1, 1)),
      cell = (rnd() * 4) | 0,
      tint = (rnd() * 61) | 0,
      ph = rnd() * 6,
      Q = 7,
      E = 4;
    const at = (x, y) => {
      const s = y - 0.36,
        n = 6;
      let X = 0,
        Y = 0;
      for (let i = 0; i < n; i++) {
        const u = (s * (i + 0.5)) / n,
          e = e0 - droop * u * (u > 0 ? 1.5 : -0.9);
        X += (Math.cos(e) * s) / n;
        Y += (Math.sin(e) * s) / n;
      }
      const h = -0.34 * x * x + 0.1 * Math.abs(x) + 0.014 * Math.sin(y * 21 + ph + x * 9);
      return o
        .clone()
        .addScaledVector(f, L * (X - Math.sin(e0) * h))
        .addScaledVector(side, L * x * Math.cos(roll))
        .addScaledVector(UP, L * (Y + Math.cos(e0) * h + x * Math.sin(roll)));
    };
    const ray = (r, q) => {
      const bow = 0.09 * q * (1 - q) * 4 * (r[0] < 1 ? 1 : 0) * (r[2] > 0.3 ? 1 : 0.3);
      return [r[1] * q, lerp(r[0], r[2], q) - bow];
    };
    for (const sg of [-1, 1])
      for (let l = 0; l < 8; l++) {
        const b = this.pos.length / 3,
          cut = l && l < 7 ? gap * (0.75 + 0.5 * rnd()) : 0;
        for (let i = 0; i <= Q; i++) {
          const q = i / Q,
            a = ray(R[l], q),
            c = ray(R[l + 1], q),
            g = 0.5 * (1 - 0.46 * cut * sm(0.34, 0.62, q)),
            tip = cut * 0.1 * sm(0.75, 1, q);
          for (let j = 0; j <= E; j++) {
            const s = (j / E) * 2 - 1,
              k = 0.5 + s * g,
              x = lerp(a[0], c[0], k) * (1 - tip * s * s),
              y = lerp(a[1], c[1], k);
            this.pos.push(...at(x * sg, y).toArray());
            this.uv.push(tint + (cell + 0.5 + sg * x * 0.98) / 4, clamp(y, 0.01, 0.99));
          }
          if (i < Q)
            for (let j = 0; j < E; j++) {
              const k = b + i * (E + 1) + j,
                m = k + E + 1;
              sg < 0 ? this.idx.push(k, k + 1, m, k + 1, m + 1, m) : this.idx.push(k, m, k + 1, k + 1, m, m + 1);
            }
        }
      }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
/** tall stalks carrying paddle leaves, as on a bird of paradise: upright in the middle, leaning outward at the rim */
export function strelitzia(P, h, n, { W = 0.115, L = 0.47, flower = 0 } = {}) {
  const g = new Green(),
    st = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n,
      a = ga(i) + rnd() * 0.4,
      H = h * (0.8 - 0.42 * k + 0.08 * rnd()),
      lean = (0.05 + 0.26 * k) * h * 0.62,
      top = new V(Math.cos(a) * lean, H, Math.sin(a) * lean),
      mid = new V(Math.cos(a) * (0.02 + lean * 0.3), H * 0.55, Math.sin(a) * (0.02 + lean * 0.3));
    st.push(stalk([new V(Math.cos(a) * 0.022, 0, Math.sin(a) * 0.022), mid, top], [0.012, 0.006], 9));
    const d = top
        .clone()
        .sub(mid)
        .normalize()
        .lerp(dirOf(a, 0.7 - 0.6 * k), 0.45)
        .normalize(),
      l = (L * (0.85 + 0.3 * rnd()) * h) / 1.7;
    g.leaf(top, d, l, ((W * h) / 1.7) * (0.9 + 0.25 * rnd()), {
      droop: 0.75 + 0.6 * k,
      fold: 0.32,
      seg: 14,
      xs: 6,
      wave: 0.1,
      prof: t => Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.02 + 0.975 * t, 0.86))), 0.6),
      twist: (rnd() - 0.5) * 0.9,
    });
  }
  P('plantpaddle', g.geo(), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
  if (flower) {
    const f = new Green(),
      b = new Green(),
      o = new V(0.02, h * 0.95, 0);
    P('stem', stalk([new V(), new V(0.01, h * 0.6, 0), o], [0.009, 0.006], 8), 0, 0, 0);
    b.leaf(o, new V(1, 0.28, 0.1), 0.15, 0.017, { droop: -0.1, seg: 8, fold: 1.1, xs: 2 });
    for (let i = 0; i < 6; i++)
      f.leaf(
        o.clone().add(new V(0.02 + i * 0.008, 0.008, 0)),
        dirOf(0.2 + (i % 2) * 0.5, 0.75 + i * 0.13),
        0.13,
        0.015,
        { droop: 0.25, seg: 7, fold: 0.5 },
      );
    P('plantpaddle', b.geo(), 0, 0, 0);
    P('petalorange', f.geo(), 0, 0, 0);
  }
}
/** jointed canes with sprays of narrow leaves */
export function bamboo(P, h, n = 7) {
  const g = new Green(),
    st = [],
    tw = [];
  for (let i = 0; i < n; i++) {
    const a = ga(i),
      H = h * (0.62 + 0.38 * rnd()),
      sp = 0.08 + 0.15 * rnd(),
      c = curve([
        new V(Math.cos(a) * 0.035, 0, Math.sin(a) * 0.035),
        new V(Math.cos(a) * 0.055, H * 0.5, Math.sin(a) * 0.055),
        new V(Math.cos(a) * sp, H, Math.sin(a) * sp),
      ]),
      joints = 9;
    st.push(
      stalk(
        c,
        t => {
          const j = (t * joints) % 1;
          return 0.0085 * (1 - 0.55 * t) * (1 + 0.28 * Math.exp(-(((j < 0.5 ? j : 1 - j) / 0.05) ** 2)));
        },
        72,
        7,
      ),
    );
    for (let k = 0; k < 30; k++) {
      const t = 0.2 + (0.8 * (k + rnd())) / 30,
        o = c.getPointAt(Math.min(1, t)),
        b = rnd() * 6.28,
        d = dirOf(b, 0.55),
        q = o.clone().addScaledVector(d, 0.05 + 0.13 * (1 - t * 0.5) * rnd());
      q.y -= 0.012;
      tw.push(
        stalk(
          [
            o,
            o
              .clone()
              .lerp(q, 0.5)
              .add(new V(0, 0.008, 0)),
            q,
          ],
          [0.0016, 0.0008],
          3,
          3,
        ),
      );
      for (let j = 0; j < 5; j++)
        g.leaf(
          o.clone().lerp(q, 0.45 + (0.55 * j) / 4),
          dirOf(b + (j - 2) * 0.55 + (rnd() - 0.5) * 0.3, 0.3 - 0.6 * rnd()),
          0.09 + 0.07 * rnd(),
          0.0082,
          {
            droop: 0.9,
            seg: 5,
            fold: 0.35,
            prof: t2 => Math.min(1, t2 * 7 + 0.15) * Math.pow(1 - t2, 0.62) * 1.12,
            twist: (rnd() - 0.5) * 0.8,
          },
        );
    }
  }
  P('plantbamboo', g.geo(), 0, 0, 0);
  P('cane2', merge(st), 0, 0, 0);
  P('stem', merge(tw), 0, 0, 0);
}
/** thin branches with small paired leaves and a few dark fruit */
export function olive(
  P,
  h,
  { n = 9, low = 0.3, spread = 0.32, leaf = 0.062, fruit = 14, mat = 'plantolive', trunk = 1 } = {},
) {
  const g = new Green(),
    st = [],
    fr = [],
    fs = [];
  for (let i = 0; i < n; i++) {
    const a = ga(i) + rnd() * 0.5,
      y0 = trunk ? h * (low + (0.45 * i) / n) : 0,
      H = trunk ? y0 + h * (0.2 + 0.24 * rnd()) : h * (0.62 + 0.45 * rnd()),
      sp = spread * (0.6 + 0.6 * rnd()),
      b0 = new V(Math.cos(a) * sp * 0.42, (y0 + H) / 2 + 0.05, Math.sin(a) * sp * 0.42),
      end = new V(Math.cos(a) * sp, H, Math.sin(a) * sp),
      main = curve([new V(0, y0, 0), b0, end]),
      limbs = [[main, [0.0052, 0.0018], 26]];
    for (const [t, da] of [
      [0.42, 0.9],
      [0.62, -0.8],
    ]) {
      const o = main.getPoint(t),
        l = h * 0.1 + sp * 0.25;
      limbs.push([
        curve([
          o,
          o.clone().add(new V(Math.cos(a + da) * l * 0.5, l * 0.42, Math.sin(a + da) * l * 0.5)),
          o.clone().add(new V(Math.cos(a + da) * l, l * 0.55, Math.sin(a + da) * l)),
        ]),
        [0.0026, 0.0012],
        14,
      ]);
    }
    limbs.forEach(([c, r, m], li) => {
      st.push(stalk(c, r, 8, 5));
      for (let k = 0; k < m; k++) {
        const t = (li ? 0.12 : 0.22) + ((li ? 0.88 : 0.78) * k) / (m - 1),
          o = c.getPoint(t),
          T = c.getTangent(t),
          b = (k >> 1) * 1.57 + (k & 1) * PI + rnd() * 0.5;
        g.leaf(
          o,
          T.clone().multiplyScalar(0.75).add(dirOf(b, 0.15)),
          leaf * (0.65 + 0.55 * rnd()) * (1 - 0.25 * t),
          leaf * 0.155,
          {
            droop: 0.55,
            seg: 5,
            fold: 0.3,
            twist: (rnd() - 0.5) * 0.9,
            prof: q => Math.pow(Math.sin(PI * (0.04 + 0.94 * q)), 0.8),
          },
        );
        if (fr.length < fruit && k % 7 === 5) {
          const f = o.clone().add(new V(Math.cos(b) * 0.012, -0.022, Math.sin(b) * 0.012)),
            s = new THREE.SphereGeometry(0.0088 + 0.002 * rnd(), 14, 10);
          s.scale(1, 1.28, 1);
          s.translate(f.x, f.y, f.z);
          fr.push(s);
          fs.push(stalk([o, f.clone().add(new V(0, 0.009, 0))], 0.0008, 2, 3));
        }
      }
    });
  }
  if (trunk)
    for (const s of [0, 2.1, 4.2])
      st.push(
        stalk(
          [
            new V(Math.cos(s) * 0.02, 0, Math.sin(s) * 0.02),
            new V(Math.cos(s + 1) * 0.018, h * 0.3, Math.sin(s + 1) * 0.018),
            new V(Math.cos(s + 2) * 0.012, h * 0.55, Math.sin(s + 2) * 0.012),
            new V(0, h * 0.78, 0),
          ],
          t => 0.0125 * (1 - 0.5 * t) * (1 + 0.1 * Math.sin(t * 34 + s)),
          26,
          8,
        ),
      );
  P(mat, g.geo(), 0, 0, 0);
  P(trunk ? 'bark2' : 'stem', merge([...st, ...fs]), 0, 0, 0);
  if (fr.length) P('berry', merge(fr), 0, 0, 0);
}
export function monstera(P, s, n = 12, mat = 'plantheart') {
  const g = new Green(),
    st = [];
  for (let i = 0; i < n; i++) {
    const k = i / n,
      a = ga(i) + rnd() * 0.3,
      H = s * (0.92 - 0.62 * k + 0.1 * rnd()),
      r = s * (0.1 + 0.42 * k),
      o = new V(Math.cos(a) * r, H, Math.sin(a) * r),
      e = 0.15 - 0.55 * k + 0.2 * rnd();
    st.push(
      stalk(
        [new V(Math.cos(a) * 0.015, 0, Math.sin(a) * 0.015), new V(o.x * 0.42, o.y * 0.68, o.z * 0.42), o],
        [0.0075 * s + 0.001, 0.0045 * s + 0.001],
        10,
      ),
    );
    g.heart(o, dirOf(a, e), s * (0.4 + 0.14 * rnd()) * (1 - 0.22 * k), {
      gap: k < 0.75 ? 0.85 : 0.3,
      droop: 1.0,
      roll: (rnd() - 0.5) * 0.5,
    });
  }
  P(mat, g.geo(), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
}
/** heart leaves hanging on long runners */
export function trail(P, n, L, mat = 'plantheartlight') {
  const g = new Green(),
    st = [];
  for (let i = 0; i < n; i++) {
    const a = ga(i),
      l = L * (0.4 + 0.6 * rnd()),
      c = curve([
        new V(),
        new V(Math.cos(a) * 0.08, 0.07, Math.sin(a) * 0.08),
        new V(Math.cos(a) * 0.14, -0.02, Math.sin(a) * 0.14),
        new V(Math.cos(a) * 0.15, -l * 0.5, Math.sin(a) * 0.15),
        new V(Math.cos(a) * 0.16 + 0.02 * rnd(), -l, Math.sin(a) * 0.16),
      ]),
      m = 4 + Math.round(l * 26);
    st.push(stalk(c, 0.0022, 14, 5));
    for (let k = 1; k <= m; k++) {
      const o = c.getPoint(k / m),
        z = (0.04 + 0.028 * rnd()) * (1 - (0.3 * k) / m),
        d = dirOf(a + ((k % 2) - 0.5) * 1.9, -0.1 - 0.4 * rnd()),
        e = o.clone().addScaledVector(d, 0.018);
      st.push(stalk([o, e], 0.0008, 1, 3));
      g.leaf(e, d, z, z * 0.42, {
        droop: 0.8,
        seg: 6,
        fold: 0.22,
        prof: t => Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.05 + 0.945 * t, 0.55))), 0.75),
      });
    }
  }
  P(mat, g.geo(), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
}
/** small bushy pot plant: upright leafy shoots */
export function bush(P, s, n = 9, mat = 'plant') {
  const g = new Green(),
    st = [];
  for (let i = 0; i < n; i++) {
    const a = ga(i),
      k = Math.sqrt((i + 0.5) / n),
      c = curve([
        new V(Math.cos(a) * 0.015, 0, Math.sin(a) * 0.015),
        new V(Math.cos(a) * s * 0.2 * k, s * 0.45, Math.sin(a) * s * 0.2 * k),
        new V(Math.cos(a) * s * 0.48 * k, s * (1 - 0.45 * k), Math.sin(a) * s * 0.48 * k),
      ]);
    st.push(stalk(c, [0.0032, 0.0014], 7, 5));
    for (let j = 0; j < 17; j++) {
      const t = 0.15 + (0.85 * j) / 16,
        o = c.getPoint(t),
        T = c.getTangent(t);
      g.leaf(
        o,
        T.multiplyScalar(0.6).add(dirOf(ga(j) + i, 0.1)),
        s * (0.17 + 0.08 * rnd()) * (1.1 - 0.45 * t),
        s * 0.042,
        { droop: 0.8, seg: 5, fold: 0.28, twist: (rnd() - 0.5) * 0.6 },
      );
    }
  }
  P(mat, g.geo(), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
}
/** tuft of arching grass-like blades (spider plant, dracaena) */
export function tuft(P, n, L, W, mat = 'plantpalm', up = 1.35) {
  const g = new Green();
  for (let i = 0; i < n; i++) {
    const k = i / n;
    g.leaf(
      new V(Math.cos(ga(i)) * 0.01 * k, 0.01 * (1 - k), Math.sin(ga(i)) * 0.01 * k),
      dirOf(ga(i) + rnd() * 0.3, up - 1.1 * k),
      L * (0.7 + 0.5 * rnd()),
      W * (0.8 + 0.4 * rnd()),
      {
        droop: 1.0 + 0.9 * k,
        seg: 9,
        fold: 0.4,
        prof: t => Math.min(1, 0.55 + t * 2) * Math.pow(Math.max(0, 1 - t), 0.55),
        twist: (rnd() - 0.5) * 0.4,
      },
    );
  }
  P(mat, g.geo(), 0, 0, 0);
}
/** moth orchid: three sepals, two broad petals and a lip, along an arching spike with buds at its end */
export function orchid(P, h, n, mat, eye = 'petalgold') {
  const f = new Green(),
    lip = new Green(),
    e = [],
    st = [],
    c = curve([
      new V(),
      new V(0.008, h * 0.55, 0),
      new V(0.03, h * 0.86, 0),
      new V(0.09, h * 0.99, 0.01),
      new V(0.17, h * 0.95, 0.02),
    ]);
  st.push(stalk(c, [0.0032, 0.0014], 26, 6));
  for (let i = 0; i < n; i++) {
    const t = 0.46 + (0.46 * i) / n,
      o = c.getPoint(t),
      sd = i % 2 ? 1 : -1,
      d = new V(0.55, -0.02 + 0.1 * rnd(), sd * 0.85).normalize(),
      z = 1 - (0.28 * i) / n,
      b = o.clone().addScaledVector(d, 0.024);
    st.push(
      stalk(
        [
          o,
          o
            .clone()
            .lerp(b, 0.5)
            .add(new V(0, 0.006, 0)),
          b,
        ],
        0.0011,
        3,
        4,
      ),
    );
    const s = UP.clone().cross(d).normalize(),
      u = d.clone().cross(s),
      arm = (w, L, W, prof, dr) => {
        const q = s.clone().multiplyScalar(Math.cos(w)).addScaledVector(u, Math.sin(w));
        f.leaf(b, q.clone().addScaledVector(d, 0.16), L * z, W * z, {
          droop: dr,
          seg: 7,
          xs: 4,
          fold: 0,
          cup: -0.18,
          prof,
          side: q.clone().cross(d),
        });
      };
    const oval = q => Math.pow(Math.max(0, Math.sin(PI * (0.06 + 0.92 * q))), 0.7),
      broad = q => Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.05 + 0.93 * q, 0.85))), 0.55);
    for (const w of [PI / 2, PI * 1.21, PI * 1.79]) arm(w, 0.036, 0.0125, oval, 0.1);
    for (const w of [0.12, PI - 0.12]) arm(w, 0.036, 0.0205, broad, 0.15);
    const L = b.clone().addScaledVector(d, 0.004);
    lip.leaf(L, d.clone().addScaledVector(u, -0.9), 0.015 * z, 0.0065 * z, { droop: -0.6, seg: 4, fold: 0.3 });
    for (const q of [-1, 1])
      lip.leaf(L, d.clone().addScaledVector(s, q * 0.9), 0.009 * z, 0.005 * z, { droop: -0.4, seg: 3, fold: 0.5 });
    const k = new THREE.SphereGeometry(0.0026, 8, 6);
    k.translate(L.x + d.x * 0.003, L.y + 0.002, L.z + d.z * 0.003);
    e.push(k);
  }
  for (let i = 0; i < 4; i++) {
    const o = c.getPoint(0.93 + (0.07 * i) / 3),
      k = new THREE.SphereGeometry(0.0065 - 0.0011 * i, 10, 8);
    k.scale(1, 1.25, 1);
    k.translate(o.x, o.y - 0.006, o.z + (i % 2 ? 0.005 : -0.005));
    st.push(k);
  }
  P(mat, f.geo(), 0, 0, 0);
  P(eye, lip.geo(), 0, 0, 0);
  P('petalgold', merge(e), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
  const l = new Green();
  for (let i = 0; i < 6; i++)
    l.leaf(new V(0, 0.006, 0), dirOf(i * PI + (i >> 1) * 0.5, 0.55 + 0.1 * rnd()), 0.17 + 0.05 * rnd(), 0.026, {
      droop: 1.1,
      seg: 9,
      xs: 4,
      fold: 0.3,
      prof: t => Math.pow(Math.max(0, Math.sin(PI * Math.pow(0.09 + 0.9 * t, 1.1))), 0.55),
    });
  P('plantpaddle', l.geo(), 0, 0, 0);
}
/** round, many-layered blooms (peony, hydrangea) on stalks */
export function blooms(P, n, spread, r, mat, y = 0.12) {
  const f = new Green(),
    st = [],
    lf = new Green();
  for (let i = 0; i < n; i++) {
    const a = ga(i),
      q = spread * Math.sqrt(i / n),
      ax = new V(Math.cos(a) * q, 0.06 + (spread - q) * 0.4, Math.sin(a) * q).normalize(),
      o = new V(Math.cos(a) * q, y + (spread - q) * 0.7, Math.sin(a) * q),
      s = Math.abs(ax.y) > 0.98 ? new V(1, 0, 0) : UP.clone().cross(ax).normalize(),
      u = ax.clone().cross(s);
    st.push(stalk([new V(), new V(o.x * 0.35, o.y * 0.5, o.z * 0.35), o], 0.0022, 6, 5));
    for (let k = 0; k < 30; k++) {
      const v = k / 29,
        e = lerp(0.05, 1.42, Math.pow(v, 0.8)),
        w = ga(k) + i,
        rad = s.clone().multiplyScalar(Math.cos(w)).addScaledVector(u, Math.sin(w)),
        d = rad.clone().multiplyScalar(Math.cos(e)).addScaledVector(ax, Math.sin(e)),
        p = o.clone().addScaledVector(rad, r * 0.1 * (1 - v)),
        g = new Green(),
        z = r * (1.02 - 0.42 * v) * (0.88 + 0.24 * rnd()); // each petal curls back towards the middle
      const S = 6,
        X = 6,
        D = d.clone(),
        sd = ax.clone().cross(rad).normalize(),
        b = f.pos.length / 3,
        cell = (rnd() * 4) | 0,
        tint = (rnd() * 61) | 0,
        ph = rnd() * 6,
        W = z * 0.52;
      for (let ii = 0; ii <= S; ii++) {
        const t = ii / S,
          wd = W * Math.pow(Math.sin(PI * (0.1 + 0.66 * t)), 0.7) * Math.sqrt(1.02 - t ** 7),
          up = sd.clone().cross(D).normalize();
        for (let jj = 0; jj <= X; jj++) {
          const c = (jj / X) * 2 - 1,
            aa = Math.abs(c),
            ruf = 0.1 * W * t * t * Math.sin(c * 6 + ph);
          const e2 = p
            .clone()
            .addScaledVector(sd, c * wd * (1 - 0.14 * aa * aa))
            .addScaledVector(up, -0.0 + wd * 0.38 * aa * aa + ruf);
          f.pos.push(e2.x, e2.y, e2.z);
          f.uv.push(tint + (cell + 0.5 + (c * 0.45 * wd) / W) / 4, 0.01 + 0.97 * t);
        }
        if (ii < S)
          for (let jj = 0; jj < X; jj++) {
            const m = b + ii * (X + 1) + jj;
            f.idx.push(m, m + X + 1, m + 1, m + 1, m + X + 1, m + X + 2);
          }
        p.addScaledVector(D, z / S);
        D.addScaledVector(ax, 0.3 * (1 - v))
          .addScaledVector(rad, -0.16)
          .normalize();
      }
    }
    for (let k = 0; k < 3; k++)
      lf.leaf(o.clone().multiplyScalar(0.62 + 0.1 * k), dirOf(a + (k - 1) * 1.3, 0.3), r * 1.1, r * 0.26, {
        droop: 1,
        seg: 6,
        fold: 0.25,
      });
  }
  P(mat, f.geo(), 0, 0, 0);
  P('plant', lf.geo(), 0, 0, 0);
  P('stem', merge(st), 0, 0, 0);
}
export const pot = (P, mat, r, h, y = 0, soil = 1) => {
  P(
    mat,
    lathe(
      [
        [0, 0],
        [r * 0.78, 0],
        [r * 0.82, 0.003],
        [r * 0.845, 0.012],
        [r * 0.97, h * 0.86],
        [r * 0.975, h * 0.87],
        [r * 1.0, h * 0.875],
        [r * 1.005, h * 0.985],
        [r * 0.998, h],
        [r - 0.01, h],
        [r - 0.013, h * 0.99],
        [r - 0.014, h * 0.86],
        [0, h * 0.85],
      ],
      56,
    ),
    0,
    y,
    0,
  );
  if (soil) {
    const g = new THREE.RingGeometry(0.0005, r - 0.013, 40, 7),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setZ(
        i,
        0.006 * Math.sin(p.getX(i) * 71 + 1) * Math.sin(p.getY(i) * 83) +
          0.012 * (1 - Math.hypot(p.getX(i), p.getY(i)) / r),
      );
    g.computeVertexNormals();
    P('soil', g, 0, y + h * 0.88, 0, -PI / 2);
  }
};
/** thin black plant stand with a pot sitting in its ring */
export const stand = (P, h, r = 0.13) => {
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2;
    P('black', cyl(0.007, 0.007, h, 10), Math.cos(a) * r, h / 2, Math.sin(a) * r);
  }
  for (const y of [h - 0.16, 0.1]) {
    const g = new THREE.TorusGeometry(r, 0.005, 8, 40);
    P('black', g, 0, y, 0, PI / 2);
  }
  for (const s of [-1, 1]) P('black', cyl(0.004, 0.004, r * 2, 8), 0, 0.1, 0, 0, (s * PI) / 4, PI / 2);
};
