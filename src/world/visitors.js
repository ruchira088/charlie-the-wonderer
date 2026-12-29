// Small moving objects. Bake the colours into a single mesh per moving part.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rbox } from './builder.js';
export function visitors(phone = false) {
  const models = {},
    pieces = [];
  function part(g, c, x, y, z, roll = 0) {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    g.rotateZ(roll).translate(x, y, z);
    const rgb = new T.Color(c),
      a = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < a.count; i++) a.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', a);
    pieces.push(g);
  }
  const finish = n => {
    models[n] = mergeGeometries(pieces.splice(0));
  };
  const egg = (c, x, y, z, w, h, d) => part(new T.SphereGeometry(1, 16, 10).scale(w, h, d), c, x, y, z);
  const disc = (c, r, h, y, x = 0, z = 0) => part(new T.CylinderGeometry(r, r, h, 40), c, x, y, z);
  const box = (c, x, y, z, w, h, d, r) => part(rbox(w, h, d, r, 0, 0, 0.24), c, x, y, z);
  disc(0x222631, 0.163, 0.068, 0.043);
  disc(0x96969a, 0.164, 0.006, 0.065);
  disc(0xe4e4df, 0.158, 0.012, 0.082);
  disc(0x343638, 0.041, 0.018, 0.095, 0, -0.065);
  disc(0xbfc1c8, 0.038, 0.005, 0.106, 0, -0.065);
  disc(0x46edbb, 0.008, 0.003, 0.09, 0, 0.076);
  box(0x090c12, 0, 0.046, 0.157, 0.071, 0.022, 0.013, 0.004);
  finish('vacuum');
  for (let i = 0; i < 8; i++) {
    const a = 2.4 * i,
      r = 0.02 + 0.005 * i;
    egg(0x96cae0, r * Math.cos(a), 0.007 * Math.sin(i), r * Math.sin(a), 0.002, 0.004, 0.002);
  }
  finish('splash');
  // A low padded stool and a loose cushion on the living room floor.
  for (const x of [-0.125, 0.125]) for (const z of [-0.12, 0.12]) box(0x90623e, x, 0.075, z, 0.036, 0.15, 0.036, 0.008);
  box(0x668084, 0, 0.174, 0, 0.39, 0.12, 0.38, 0.048);
  box(0x899fa2, 0, 0.238, 0, 0.38, 0.05, 0.37, 0.024);
  finish('stool');
  box(0xc17953, 0, 0.066, 0, 0.33, 0.124, 0.31, 0.06);
  box(0xe29f78, 0, 0.064, 0, 0.337, 0.009, 0.318, 0.004);
  finish('pillow');
  box(0xe5dfd3, 0.296, 0, 0, 0.59, 0.77, 0.022, 0.009);
  box(0x918c83, 0.54, 0.21, 0.027, 0.018, 0.18, 0.022, 0.006);
  finish('cupboard');
  box(0x473e38, 0.296, 0, 0, 0.59, 0.77, 0.008, 0.003);
  for (const y of [-0.29, 0.01]) {
    box(0xc3a47e, 0.296, y, 0.025, 0.58, 0.016, 0.05, 0.004);
    for (let j = 0; j < 3; j++) {
      disc(0xddd5bf, 0.046, 0.14, y + 0.08, 0.11 + j * 0.17, 0.02);
      disc(0x856343, 0.047, 0.021, y + 0.16, 0.11 + j * 0.17, 0.02);
    }
  }
  finish('shelf');
  egg(0x847361, 0, 0.076, 0, 0.056, 0.056, 0.093);
  egg(0xdccab1, 0, 0.074, 0.039, 0.052, 0.047, 0.061);
  egg(0x443832, 0, 0.124, 0.065, 0.046, 0.044, 0.049);
  egg(0x282421, 0, 0.087, -0.093, 0.03, 0.012, 0.078);
  for (const s of [-1, 1]) {
    egg(0x302f32, 0.045 * s, 0.086, -0.026, 0.019, 0.037, 0.074);
    egg(0x090808, 0.034 * s, 0.134, 0.093, 0.007, 0.007, 0.007);
    egg(0xb57f4a, s * 0.018, 0.024, 0, 0.004, 0.025, 0.004);
  }
  part(new T.ConeGeometry(0.014, 0.039, 10).rotateX(Math.PI / 2), 0xe19c42, 0, 0.12, 0.124);
  finish('bird');
  egg(0x494139, 0.085, 0, 0, 0.104, 0.012, 0.045);
  finish('wing');
  box(0x405d79, 0, 0.66, 0, 4.27, 0.79, 1.8, 0.23);
  box(0x243445, -0.18, 1.08, 0, 2.66, 0.79, 1.68, 0.36);
  box(0x405d79, -0.18, 1.45, 0, 2.02, 0.08, 1.21, 0.04);
  for (const s of [-1, 1]) {
    box(0x405d79, -0.27, 1.18, 0.83 * s, 0.085, 0.47, 0.046, 0.02);
    for (const a of [-1, 1]) {
      part(new T.CylinderGeometry(0.34, 0.34, 0.23, 24).rotateX(Math.PI / 2), 0x161618, a * 1.35, 0.34, 0.85 * s);
      part(new T.CylinderGeometry(0.21, 0.21, 0.24, 24).rotateX(Math.PI / 2), 0xb1b4b9, a * 1.35, 0.34, 0.85 * s);
      box(a > 0 ? 0xfff1c8 : 0xc31d20, 2.11 * a, 0.76, 0.57 * s, 0.066, 0.15, 0.37, 0.026);
    }
  }
  finish('car');
  // A repeating sheet of streaks outside each facade. No drops inside the house.
  let seed = 41;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (const [n, z0, z1] of [
    ['back', -17, -10.65],
    ['front', 7.2, 15],
  ]) {
    for (let i = 0; i < (phone ? 360 : 1100); i++) {
      const x = rand() * 15 - 7.5,
        z = z0 + rand() * (z1 - z0),
        y = rand() * 4;
      for (const h of [0, 4, 8]) part(new T.PlaneGeometry(0.005, 0.09).rotateZ(0.14), 0xa5bbd3, x, y + h, z);
    }
    finish(n);
  }
  return models;
}
