import { Sphere } from 'three';
// One place that decides how much the game asks of the machine it runs on. Computers get everything; phones get a
// lighter copy
// of the files (tools/phone.py) and settings that fit in the memory Safari allows a page. ?phone and ?full force either
// one.
const Q = new URLSearchParams(location.search),
  DAY = 864e5;
const store = {
  get: k => {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* private browsing */
    }
  },
};
export { store };
export const isTouch = matchMedia('(pointer:coarse)').matches || Q.has('touch');
export const PHONE = !Q.has('full') && (isTouch || Q.has('phone'));

// If the last visit never got to say it was fine, the phone most likely ran out of memory: ask for less this time, and
// for the next week.
if (PHONE && store.get('charlie-busy')) store.set('charlie-slim', Date.now());
if (PHONE) store.set('charlie-busy', 1);
export const allWell = () => PHONE && store.set('charlie-busy', null);
addEventListener('pagehide', allWell); // leaving on purpose is not a crash
export const SLIM = PHONE && (Q.has('slim') || Date.now() - (store.get('charlie-slim') || 0) < 7 * DAY);

export const T = PHONE
  ? {
      base: 'phone/',
      aniso: 4,
      shells: 10,
      stones: 3500,
      treeNear: 0,
      bloom: false,
      ao: [2, 4],
      mirror: SLIM ? 5 : 3,
      room: 0.5,
      shadow: SLIM ? 1024 : 2048,
      sunHalf: 5.5,
      samples: 4,
      hair: 0.52,
      hairMin: 0.17,
      hairClose: 0.5,
      hairShadow: [0.18, 0.0024],
      grass: [
        [380, 0.0148, 0.0021, 0],
        [300, 0.06, 0.007, 2],
      ],
      steps: [
        [2, 1],
        [1.7, 0.92],
        [1.45, 0.84],
        [1.25, 0.72],
        [1.05, 0.6],
        [0.9, 0.5],
      ].slice(SLIM ? 2 : 0), // sharpness of the picture, share of the hairs
    }
  : {
      base: '',
      aniso: 16,
      shells: 18,
      stones: 9000,
      treeNear: 16.5,
      bloom: true,
      ao: [3, 5],
      mirror: 2,
      room: 1,
      shadow: 4096,
      sunHalf: 7.5,
      samples: 4,
      hair: 0.4,
      hairMin: 0.34,
      hairClose: 0.7,
      hairShadow: [0.13, 0.0015],
      grass: [
        [640, 0.0088, 0.0013, 0],
        [600, 0.03, 0.0036, 2],
      ],
    };

/** Where a folder of game files lives. The website's copy has fingerprinted names, see vite.config.js. */
const FOLDERS = typeof __FOLDERS__ === 'undefined' ? {} : __FOLDERS__;
export const folder = name => `./${FOLDERS[name] ?? name}/`;

/**
 * Everything is held twice, once for the page and once for the graphics chip. A phone can't spare that: let go of the
 * page's copy as soon as it has been handed over.
 */
export function lighten(scene, textures) {
  if (!PHONE) return;
  const drop = function () {
    this.array = new this.array.constructor(0);
  };
  scene.traverse(o => {
    const g = o.geometry;
    if (!g) return;
    if (o.isSkinnedMesh) o.boundingSphere ??= new Sphere(undefined, 1);
    else if (!g.boundingSphere) g.computeBoundingSphere();
    /* three.js would measure them later, from the copy that is gone by then */ for (const a of [
      ...Object.values(g.attributes),
      g.index,
    ])
      if (a && !a.isInterleavedBufferAttribute) a.onUpload(drop);
  });
  for (const t of textures)
    t.onUpdate = () => {
      const { width, height } = t.image;
      t.source.data = { width, height, data: null };
      t.onUpdate = null;
    };
}

export function emptyOut(scene) {
  const seen = new Set();
  scene.traverse(o => {
    o.geometry?.dispose();
    for (const m of [o.material].flat())
      if (m) {
        for (const k in m) if (m[k]?.isTexture) seen.add(m[k]);
        for (const k in m.uniforms) if (m.uniforms[k].value?.isTexture) seen.add(m.uniforms[k].value);
        m.dispose();
      }
  });
  for (const t of seen) t.dispose();
}

/** Phones: find the sharpest picture this one can hold at 60 frames a second, and follow it down when it gets warm. */
export class Pace {
  constructor(apply) {
    this.apply = apply;
    this.i = Math.min(1, T.steps.length - 1);
    this.n = this.sum = 0;
    this.good = 0;
    this.rest = 0;
    this.top = 0;
    this.fps = 60;
  }
  get now() {
    return T.steps[this.i];
  }
  go(i) {
    this.i = i;
    this.n = this.sum = 0;
    this.skip = 12;
    this.apply();
  }
  frame(dt) {
    if (dt > 0.2) return;
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.sum += dt;
    if (++this.n < 60) return;
    const f = this.sum / 60;
    this.n = this.sum = 0;
    this.fps = 1 / f;
    this.rest -= f * 60;
    if (this.probe) {
      const { from, was } = this.probe;
      this.probe = null;
      if (f > was * 0.9) {
        this.rest = 25;
        return this.go(from);
      }
    } // no faster: something else sets the pace (Low Power Mode holds Safari at 30), so take the sharpness back
    if (f > 0.0205) {
      this.good = 0;
      if (this.rest > 0 || this.i === T.steps.length - 1) return;
      this.top = Math.max(this.top, this.i + 1);
      this.probe = { from: this.i, was: f };
      this.go(Math.min(this.i + 2, T.steps.length - 1));
    } else if (f < 0.0178 && (this.good += f * 60) > 9 && this.i > this.top) {
      this.good = 0;
      this.go(this.i - 1);
    }
  }
}
