// Doors that open and close: hinged leaves, the sliding glass door and the garage roller.
// Each one is a list of straight "leaves" on the floor plan, which is also what Charlie, the ball and the camera bump
// into.
import * as THREE from 'three';
import { charlieLit } from '../lighting.js';
import { MATS } from './materials.js';

const ss = x => x * x * (3 - 2 * x),
  V3 = THREE.Vector3,
  box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** nearest point on segment a-b to p, as [distance, x, z] */
const near = (l, x, z) => {
  const dx = l.bx - l.ax,
    dz = l.bz - l.az,
    t = THREE.MathUtils.clamp(((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz || 1), 0, 1),
    X = l.ax + dx * t,
    Z = l.az + dz * t;
  return [Math.hypot(x - X, z - Z), X, Z];
};

export class Doors {
  constructor(defs, scene, tex, cols, ambient) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.ambient = ambient;
    this.cols = cols;
    this.indoor = [];
    this.list = defs.map(d => this.#make(d, tex));
    for (const d of this.list) {
      this.#pose(d);
      this.#light(d);
    }
  }
  #mat(name, tex, amb, spec = 0.7) {
    const d = MATS[name],
      o = { color: new THREE.Color().setRGB(...d.color, THREE.SRGBColorSpace), roughness: d.rough, metalness: d.metal };
    if (d.tex) {
      o.map = tex(d.tex + '.jpg', true);
      o.normalMap = tex(d.tex + '_n.jpg');
    }
    const m = charlieLit(new THREE.MeshStandardMaterial(o), spec, amb);
    m.name = name; // the Mac app looks materials up by name
    if (!this.outside) this.indoor.push(m);
    return m;
  }
  #make(d, tex) {
    this.outside = d.ext; // indoor doors reflect the room, not the sky
    const uAmb = { value: Array.from({ length: 6 }, () => new V3(1, 1, 1)) },
      own = s => {
        s.uniforms.uAmb = uAmb;
      },
      H = d.y1 - d.y0,
      W = d.b - d.a,
      add = (parent, geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = true;
        parent.add(m);
        return m;
      };
    const D = {
      ...d,
      k: d.open ? 1 : 0,
      want: d.open ? 1 : 0,
      wait: 0,
      uAmb,
      leaves: [],
      parts: [],
      W,
      mid: d.X ? new V3((d.a + d.b) / 2, d.fl, d.c) : new V3(d.c, d.fl, (d.a + d.b) / 2),
    };
    const chrome = this.#mat('chrome', tex, own, 2);
    if (d.type === 'swing') {
      const mat = this.#mat(d.mat, tex, own, 1),
        two = W > 1.2,
        L = (two ? W / 2 : W) - 0.012,
        ends = two ? [-1, 1] : [d.h];
      for (const e of ends) {
        const g = new THREE.Group(),
          T = 0.038,
          u = e < 0 ? d.a + 0.006 : d.b - 0.006;
        d.X ? g.position.set(u, d.y0, d.c) : g.position.set(d.c, d.y0, u);
        this.group.add(g);
        const leaf = box(L, H - 0.014, T, L / 2, H / 2 + 0.001, 0);
        if (MATS[d.mat].tex) {
          const uv = leaf.attributes.uv;
          for (let i = 0; i < uv.count; i++)
            uv.setXY(
              i,
              (uv.getY(i) * H) / MATS[d.mat].s,
              (uv.getX(i) * L) / MATS[d.mat].s,
            ); /* grain runs up the door */
        }
        add(g, leaf, mat);
        if (d.mat === 'doorwood') {
          const fr = this.#mat('frost', tex, own, 0.8),
            st = this.#mat('steel', tex, own, 1.4);
          for (let i = 0; i < 5; i++) add(g, box(0.042, H - 0.5, T + 0.004, L * (0.2 + i * 0.13), H / 2 + 0.02, 0), fr);
          for (const s of [-1, 1]) {
            add(g, box(0.022, 1.1, 0.03, L - 0.1, 1.12, s * (T / 2 + 0.055)), st);
            for (const y of [0.72, 1.52]) add(g, box(0.016, 0.016, 0.05, L - 0.1, y, s * (T / 2 + 0.025)), st);
          }
        }
        const hx = L - 0.065;
        if (d.mat !== 'doorwood')
          for (const s of [-1, 1]) {
            add(
              g,
              new THREE.CylinderGeometry(0.026, 0.026, 0.007, 24)
                .rotateX(Math.PI / 2)
                .translate(hx, 0.99, s * (T / 2 + 0.0035)),
              chrome,
            );
            add(
              g,
              new THREE.CylinderGeometry(0.008, 0.008, 0.045, 12)
                .rotateX(Math.PI / 2)
                .translate(hx, 0.99, s * (T / 2 + 0.025)),
              chrome,
            );
            add(
              g,
              new THREE.CapsuleGeometry(0.0085, 0.105, 4, 12)
                .rotateZ(Math.PI / 2)
                .translate(hx - 0.05, 0.99, s * (T / 2 + 0.046)),
              chrome,
            );
          }
        const base = d.X ? (e < 0 ? 0 : Math.PI) : e < 0 ? -Math.PI / 2 : Math.PI / 2;
        D.parts.push({ g, L, base });
        D.leaves.push({ th: T / 2, y0: d.y0, y1: d.y1 });
      }
      // how far each way it can swing before meeting furniture
      D.max = {};
      for (const s of [-1, 1]) D.max[s] = Math.min(...D.parts.map(p => this.#sweep(D, p, s)));
      D.side = d.s;
      if (D.max[D.side] < 0.9 && D.max[-D.side] > D.max[D.side]) D.side = -D.side;
    } else if (d.type === 'slide') {
      const g = new THREE.Group(),
        w = 0.05,
        fr = this.#mat('frame', tex, own, 0.8),
        P = (x0, x1, y0, y1) =>
          add(
            g,
            d.X
              ? box(x1 - x0, y1 - y0, 0.036, (x0 + x1) / 2, (y0 + y1) / 2, 0)
              : box(0.036, y1 - y0, x1 - x0, 0, (y0 + y1) / 2, (x0 + x1) / 2),
            fr,
          );
      this.group.add(g);
      P(0, W, 0.045, 0.11);
      P(0, W, H - 0.09, H - 0.045);
      P(0, w, 0.11, H - 0.09);
      P(W - w, W, 0.11, H - 0.09);
      add(g, d.X ? box(0.014, 0.3, 0.03, W - 0.025, 1.0, 0.03) : box(0.03, 0.3, 0.014, 0.03, 1.0, W - 0.025), chrome);
      const glass = new THREE.Mesh(
        d.X
          ? new THREE.PlaneGeometry(W - 0.1, H - 0.2).translate(W / 2, H / 2, 0)
          : new THREE.PlaneGeometry(W - 0.1, H - 0.2).rotateY(Math.PI / 2).translate(0, H / 2, W / 2),
        new THREE.MeshStandardMaterial({
          color: 0x9fb3ad,
          roughness: 0.03,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
          envMapIntensity: 0.5,
        }),
      );
      glass.renderOrder = 5;
      g.add(glass);
      D.parts.push({ g });
      D.leaves.push({ th: 0.03, y0: d.y0, y1: d.y1 });
    } else {
      const mat = this.#mat('garage', tex, own, 0.6),
        seal = this.#mat('rubber', tex, own, 0.3),
        n = 4,
        h = H / n;
      for (let i = 0; i < n; i++) {
        const g = new THREE.Group();
        add(g, box(W - 0.01, h - 0.008, 0.04, W / 2, 0, 0), mat);
        add(g, box(W - 0.02, 0.03, 0.014, W / 2, -h / 2 + (i ? 0 : 0.01), 0), seal);
        this.group.add(g);
        D.parts.push({ g, i, h });
      }
      D.leaves.push({ th: 0.03, y0: d.y0 - 0.1, y1: d.y1 });
    }
    return D;
  }
  /** direction a hinged leaf points in at opening angle a towards side s (+1 = the +z or +x side) */
  #dir(D, p, s, a) {
    const r = p.base + a * (D.X ? -s : s) * (D.X ? Math.sign(Math.cos(p.base)) : -Math.sign(Math.sin(p.base)));
    return [Math.cos(r), -Math.sin(r), r];
  }
  #sweep(D, p, s) {
    const o = p.g.position;
    for (let a = 0.2; a <= 1.6; a += 0.06) {
      const [x, z] = this.#dir(D, p, s, a);
      for (const t of [0.4, 0.6, 0.8, 1]) {
        const X = o.x + x * p.L * t,
          Z = o.z + z * p.L * t;
        if (
          this.cols.some(
            c =>
              c.tag !== 'solid' &&
              c.y1 > D.fl + 0.12 &&
              c.y0 < D.fl + 1.95 &&
              X > c.x0 - 0.025 &&
              X < c.x1 + 0.025 &&
              Z > c.z0 - 0.025 &&
              Z < c.z1 + 0.025 &&
              !(D.X ? c.z0 < D.c && c.z1 > D.c : c.x0 < D.c && c.x1 > D.c),
          )
        )
          return Math.max(0, a - 0.1);
      }
    }
    return 1.57;
  }
  #pose(D) {
    const k = ss(D.k),
      l = D.leaves;
    if (D.type === 'swing')
      D.parts.forEach((p, i) => {
        const [x, z, r] = this.#dir(D, p, D.side, k * D.max[D.side]),
          o = p.g.position;
        p.g.rotation.y = r;
        Object.assign(l[i], { ax: o.x, az: o.z, bx: o.x + x * p.L, bz: o.z + z * p.L });
      });
    else if (D.type === 'slide') {
      const u = D.a + (D.park - D.a) * k,
        g = D.parts[0].g;
      D.X ? g.position.set(u, D.y0, D.c) : g.position.set(D.c, D.y0, u);
      Object.assign(l[0], D.X ? { ax: u, az: D.c, bx: u + D.W, bz: D.c } : { ax: D.c, az: u, bx: D.c, bz: u + D.W });
    } else {
      // sections run up the track, round a quarter bend and back under the ceiling
      const H = D.y1 - D.y0,
        R = 0.3,
        bend = H - 0.16,
        q = (R * Math.PI) / 2;
      for (const p of D.parts) {
        const s = p.h * (p.i + 0.5) + k * (H + 0.12);
        let y = s,
          z = 0,
          a = 0;
        if (s > bend) {
          a = (Math.min(1, (s - bend) / q) * Math.PI) / 2;
          y = bend + R * Math.sin(a);
          z = -R * (1 - Math.cos(a)) - Math.max(0, s - bend - q);
        }
        p.g.position.set(D.a + 0.005, D.y0 + y, D.c + z);
        p.g.rotation.x = -a;
      }
      Object.assign(l[0], { ax: D.a, az: D.c, bx: D.b, bz: D.c, y0: D.y0 - 0.1 + k * (H + 0.12) });
    }
  }
  #light(D) {
    // each face takes the light of the room it looks into
    const y = D.fl + 1,
      n = D.X ? [0, 1] : [1, 0],
      A = [0, 1].map(() => Array.from({ length: 6 }, () => new V3())),
      k = ss(D.k);
    let ok = true;
    [-1, 1].forEach((s, i) => {
      ok = this.ambient(new V3(D.mid.x + n[0] * s * 0.55, y, D.mid.z + n[1] * s * 0.55), A[i]) && ok;
    });
    if (!ok) return;
    D.uAmb.value.forEach((v, i) => {
      const mix = A[0][i].clone().lerp(A[1][i], 0.5),
        axis = D.X ? i >> 1 === 2 : i >> 1 === 0;
      v.copy(axis ? A[i % 2 ? 0 : 1][i].clone().lerp(mix, D.type === 'slide' ? 0 : k) : mix);
    });
  }
  /** nearest door Charlie could work from here */
  find(p) {
    let best = null,
      bd = 0.62;
    for (const D of this.list) {
      if (Math.abs(p.y - D.fl) > 0.6) continue;
      const o = D.X ? { ax: D.a, az: D.c, bx: D.b, bz: D.c } : { ax: D.c, az: D.a, bx: D.c, bz: D.b },
        d =
          Math.min(near(o, p.x, p.z)[0], ...(D.type === 'roll' ? [] : D.leaves.map(l => near(l, p.x, p.z)[0] + 0.15))) -
          (D.type === 'roll' ? 0.4 : 0);
      if (d < bd) {
        bd = d;
        best = D;
      }
    }
    if (!best) return null;
    const k = v => Math.min(best.b, Math.max(best.a, v));
    return { door: best, d: Math.max(0, bd), x: best.X ? k(p.x) : best.c, z: best.X ? best.c : k(p.z) };
  }
  toggle(D, p, delay = 0) {
    D.want = D.want ? 0 : 1;
    D.wait = delay;
    if (D.want && D.type === 'swing' && D.k < 0.02) {
      const away = (D.X ? p.z - D.c : p.x - D.c) > 0 ? -1 : 1;
      D.side = D.max[away] > 0.95 || D.max[away] >= D.max[-away] ? away : -away;
    }
  }
  update(dt, pts, y, r, onEnd, pushing = false) {
    for (const D of this.list) {
      if (D.k === D.want) continue;
      if ((D.wait -= dt) > 0) continue;
      const was = D.k,
        before = D.leaves.map(l => ({ ...l })),
        T = D.type === 'roll' ? 2.6 : D.type === 'slide' ? 1.3 : 0.95;
      D.k = D.want ? Math.min(1, D.k + dt / T) : Math.max(0, D.k - dt / T);
      this.#pose(D);
      // never shut on Charlie: wait until they have moved out of the way
      if (
        !D.want &&
        Math.abs(y - D.fl) < 1 &&
        D.leaves.some(
          (l, i) =>
            l.y0 < y + 0.45 &&
            pts.some(([x, z]) => {
              const d = near(l, x, z)[0];
              return d < r + l.th + 0.03 && (D.type === 'roll' || d < near(before[i], x, z)[0]);
            }),
        )
      ) {
        if (pushing && D.type === 'swing' && was > 0.05) D.want = 1;
        D.k = was;
        this.#pose(D);
        continue;
      }
      this.#light(D);
      if (D.k === D.want) onEnd?.(D);
    }
  }
  collide(p, y, r, h, step) {
    let hit = false;
    for (const D of this.list)
      for (const l of D.leaves) {
        if (l.y0 >= y + h || l.y1 <= y + step) continue;
        const [d, X, Z] = near(l, p.x, p.z),
          R = r + l.th;
        if (d >= R) continue;
        hit = true;
        if (d > 1e-5) {
          p.x += ((p.x - X) * (R - d)) / d;
          p.z += ((p.z - Z) * (R - d)) / d;
        } else D.X ? (p.z += R) : (p.x += R);
      }
    return hit;
  }
  cast(o, d, max) {
    let t = max;
    for (const D of this.list)
      for (const l of D.leaves) {
        const ex = l.bx - l.ax,
          ez = l.bz - l.az,
          det = d.x * ez - d.z * ex;
        if (Math.abs(det) < 1e-6) continue;
        const qx = l.ax - o.x,
          qz = l.az - o.z,
          a = (qx * ez - qz * ex) / det,
          b = (qx * d.z - qz * d.x) / det;
        if (a <= 0 || a >= t || b < 0 || b > 1) continue;
        const Y = o.y + d.y * a;
        if (Y > l.y0 && Y < l.y1) t = Math.max(0, a - 0.03);
      }
    return t;
  }
}
