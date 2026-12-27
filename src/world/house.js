// 112 City Vista Court, transcribed from the listing floorplan. Plan pixels -> metres:
// ground floor 103.5 px/m, first floor 124 px/m, aligned at the rear-left corner and the stairwell.
import * as THREE from 'three';
import { Builder, rbox, cyl, lathe, tube, leaves, ribbed, merge, rnd, reseed } from './builder.js';
import { frame, shape, pad, cushion, drape, agave, palm } from './furniture.js';
import { sheet as flatSheet, settle } from './soft.js';
import { furnishHome } from './home.js';
import { street } from './street.js';

const gx = p => (p - 850) / 103.5, gz = p => (p - 1300) / 103.5;
const ux = p => gx(379) + (p - 93) / 124, uz = p => gz(222) + (p - 20) / 124;
export const PLAN = { gx, gz, ux, uz, F2: 3.0, C1: 2.7, C2: 5.55, yard: -.12 };
const F2 = 3, C1 = 2.7, C2 = 5.55, Y = -.12, PI = Math.PI;

export function buildHouse() {
  reseed(12345);
  const B = new Builder(); const { box } = B; const b = B.box.bind(B), m = B.mesh.bind(B);

  // plan rectangles that are inside the house, used to tell indoor wall ends from outdoor ones
  const ROOMS = [[[406, 250, 886, 1345], [886, 360, 1417, 2053], [329, 612, 406, 1240], [694, 1345, 1005, 1995]], [[124, 52, 1340, 1250], [472, 1250, 1340, 2138], [863, 2138, 1340, 2211]]];
  const indoors = (x, z, y) => { const up = y > 2 ? 1 : 0, [fx, fz] = up ? [ux, uz] : [gx, gz]; return ROOMS[up].some(([a, b0, c, d]) => x > fx(a) && z > fz(b0) && x < fx(c) && z < fz(d)); };

  // ---------- walls with openings ----------
  // dir 'x' runs along x at z=c; 'z' runs along z at x=c. neg/pos are the materials on the -/+ side.
  function wall(dir, c, a0, a1, t, y0, y1, neg, pos, ops = [], fl = y0) {
    if (a0 > a1) [a0, a1] = [a1, a0];
    a0 -= .01; a1 += .01; // overlap neighbouring walls so corners have no hairline gaps
    const X = dir === 'x', put = (p, q, ya, yb, mat, off = 0, th = t, o) => X ? b(mat, p, ya, c + off - th / 2, q, yb, c + off + th / 2, o) : b(mat, c + off - th / 2, ya, p, c + off + th / 2, yb, q, o);
    const mats = X ? { nz: neg, pz: pos, d: neg === 'brick' && pos === 'brick' ? 'brick' : 'trim' } : { nx: neg, px: pos, d: neg === 'brick' && pos === 'brick' ? 'brick' : 'trim' };
    const skirt = (p, q) => { for (const [s, mt] of [[-1, neg], [1, pos]]) if (mt === 'wall' && q - p > .05) put(p, q, fl, fl + .09, { d: 'trim', [X ? (s < 0 ? 'pz' : 'nz') : (s < 0 ? 'px' : 'nx')]: null }, s * (t / 2 + .006), .012, { collide: false }); };
    const ext = ['brick', 'render'].includes(neg) ? neg : ['brick', 'render'].includes(pos) ? pos : null; // outside corners show the outside material
    const top = fl === 0 ? C1 : C2, k = .062; if (y1 >= top) for (const [s, mt] of [[-1, neg], [1, pos]]) if (mt === 'wall') { const w0 = c + s * t / 2, v = X ? [0, k, s * k] : [s * k, k, 0], n = X ? [0, -Math.SQRT1_2, s * Math.SQRT1_2] : [s * Math.SQRT1_2, -Math.SQRT1_2, 0], f = X ? s < 0 : s > 0, len = a1 - a0, a = f ? a1 : a0, d = f ? -len : len; B.quad('trim', X ? [a, top - k, w0] : [w0, top - k, a], X ? [d, 0, 0] : [0, 0, d], v, n, 10); }
    const cap = (q, s) => [-.45, 0, .45].some(k => indoors(...(X ? [q + s * .03, c + k * t] : [c + k * t, q + s * .03]), fl)) ? 'wall' : ext;
    const end = (p, q) => ({ ...mats, ...(ext && p === a0 && { [X ? 'nx' : 'nz']: cap(a0, -1) }), ...(ext && q === a1 && { [X ? 'px' : 'pz']: cap(a1, 1) }) });
    if (ext && fl === 0) put(a0, a1, Y - .1, -.005, { d: ext, py: 'stonedark' }, 0, t, { collide: false }); // footing below floor level
    let p = a0;
    for (const o of ops.sort((u, v) => u.a - v.a)) {
      if (o.a > p) { put(p, o.a, y0, y1, end(p, o.a)); skirt(p, o.a); }
      if (o.y0 > y0 + .01) { put(o.a, o.b, y0, o.y0, mats, 0, t, { density: o.y0 - y0 < .3 ? 50 : undefined }); skirt(o.a, o.b); }
      if (o.y1 < y1 - .01) put(o.a, o.b, o.y1, y1, mats, 0, t, { collide: true });
      opening(X, c, t, o, neg, pos, fl); p = o.b;
    }
    if (a1 > p) { put(p, a1, y0, y1, end(p, a1)); skirt(p, a1); }
  }
  function opening(X, c, t, o, neg, pos, fl) {
    const P = (mat, a, b2, ya, yb, off, th, opt = { collide: false }) => X ? b(mat, a, ya, c + off - th / 2, b2, yb, c + off + th / 2, opt) : b(mat, c + off - th / 2, ya, a, c + off + th / 2, yb, b2, opt);
    const inside = pos === 'wall' || pos === 'slate' ? 1 : -1, w = .045, W = o.b - o.a;
    if (o.k === 'win' || o.k === 'slider' || o.k === 'louvre') {
      const off = -inside * t * .2, fr = o.k === 'louvre' ? 'trim' : 'frame';
      P(fr, o.a, o.b, o.y0, o.y0 + w, off, .07); P(fr, o.a, o.b, o.y1 - w, o.y1, off, .07); P(fr, o.a, o.a + w, o.y0, o.y1, off, .07); P(fr, o.b - w, o.b, o.y0, o.y1, off, .07);
      const n = o.n || 1;
      if (o.k === 'slider') { // stacked open for Charlie
        const mid = o.a + W * .5; P(fr, mid - .03, mid + .03, o.y0, o.y1, off, .06); P(fr, o.a, mid, o.y0, o.y0 + .07, off, .05);
        B.doors.push({ type: 'slide', X, c: c + off + inside * .055, a: mid, b: o.b, park: o.a, y0: o.y0, y1: o.y1, fl, open: true, name: o.name || 'glass door' });
        const g = X ? [o.a, o.y0, c + off, mid, o.y1, c + off] : [c + off, o.y0, o.a, c + off, o.y1, mid]; B.pane(...g); X ? B.collide(o.a, o.y0, c - .1, mid, o.y1, c + .1) : 0;
        P('stonedark', o.a, o.b, fl - .12, fl - .004, -inside * (t / 2 + .02), .1);
      } else {
        for (let i = 1; i < n; i++) { const q = o.a + W * i / n; P(fr, q - w / 2, q + w / 2, o.y0, o.y1, off, .06); }
        const g = X ? [o.a, o.y0, c + off, o.b, o.y1, c + off] : [c + off, o.y0, o.a, c + off, o.y1, o.b]; B.pane(...g);
        X ? B.collide(o.a, o.y0, c - t / 2, o.b, o.y1, c + t / 2) : B.collide(c - t / 2, o.y0, o.a, c + t / 2, o.y1, o.b);
        if (o.k === 'louvre') for (let y = o.y0 + .08; y < o.y1 - .06; y += .075) P('trim', o.a + w, o.b - w, y, y + .012, inside * t * .25, .06);
      }
      if (o.k !== 'louvre' && !o.noblind) { const d = o.drop ?? .26; P('pendant', o.a - .05, o.b + .05, o.y1 - .02, o.y1 + .09, inside * (t / 2 + .05), .1); P(o.dark ? 'blinddark' : 'blind', o.a, o.b, o.y1 - d, o.y1, inside * (t / 2 + .055), .003); P('pendant', o.a, o.b, o.y1 - d - .022, o.y1 - d, inside * (t / 2 + .055), .012); if (!o.dark) { P('white', o.a, o.b, o.y1 - d - .15, o.y1, inside * (t / 2 + .03), .002); P('pendant', o.a, o.b, o.y1 - d - .165, o.y1 - d - .15, inside * (t / 2 + .03), .01); } }
      if (o.y0 > fl + .15) P('trim', o.a - .04, o.b + .04, o.y0 - .03, o.y0, inside * (t / 2 + .012), .05);
    }
    if (o.k !== 'win' && o.k !== 'louvre') for (const s of [-1, 1]) if ((s < 0 ? neg : pos) === 'wall' || (s < 0 ? neg : pos) === 'slate') {
      if (o.k === 'gap') continue; const A = s * (t / 2 + .009);
      P('trim', o.a - .065, o.a, o.y0, o.y1 + .065, A, .018); P('trim', o.b, o.b + .065, o.y0, o.y1 + .065, A, .018); P('trim', o.a, o.b, o.y1, o.y1 + .065, A, .018);
    }
    if (o.k === 'door' || o.k === 'shut') B.doors.push({ type: 'swing', X, c, a: o.a, b: o.b, y0: o.y0, y1: o.y1, fl, h: o.h ?? (o.k === 'door' ? -1 : 1), s: o.s ?? 1, mat: o.leaf || 'trim', open: o.k === 'door', ext: [neg, pos].some(q => q === 'brick'), name: o.name || 'door' });
  }
  const G = (dir, c, a, z, neg, pos, ops = [], t = .13, y1 = C1) => { const f = dir === 'x' ? gx : gz, g = dir === 'x' ? gz : gx; wall(dir, g(c), f(a), f(z), t, 0, y1, neg, pos, ops.map(o => ({ ...o, a: f(o.a), b: f(o.b) })), 0); };
  const Up = (dir, c, a, z, neg, pos, ops = [], t = .12) => { const f = dir === 'x' ? ux : uz, g = dir === 'x' ? uz : ux; wall(dir, g(c), f(a), f(z), t, F2, C2, neg, pos, ops.map(o => ({ ...o, a: f(o.a), b: f(o.b) })), F2); };
  const win = (a, z, y0, y1, n = 1, o = {}) => ({ k: 'win', a, b: z, y0, y1, n, ...o }), door = (a, z, o = {}, y = 0) => ({ k: 'door', a, b: z, y0: y, y1: y + 2.07, ...o }), gap = (a, z, y1 = 2.42, y = 0) => ({ k: 'gap', a, b: z, y0: y, y1 });
  const EX = .27;

  // ---------- ground floor ----------
  G('z', 1430, 331, 2081, 'wall', 'brick', [win(384, 469, .35, 2.2), { k: 'shut', a: 1033, b: 1125, y0: 0, y1: 2.07, name: 'laundry door' }, win(1453, 1568, .12, 2.2)], EX, 3);
  G('z', 392, 222, 610, 'brick', 'wall', [win(268, 353, .35, 2.2)], EX, 3);
  G('x', 610.5, 301, 379, 'brick', 'wall', [], EX, 3);
  G('z', 315, 597, 1252, 'brick', 'wall', [win(997, 1202, .97, 1.5, 2, { noblind: 1 })], EX, 3);
  G('z', 90, 1239, 1910, 'brick', 'render', [], EX, 3); G('x', 1253, 76, 688, 'brick', 'render', [{ k: 'shut', a: 138, b: 230, y0: 0, y1: 2.07, name: 'side door' }, gap(428, 504, 2.07)], EX, 3);
  G('x', 1240, 329, 568, 'wall', 'wall', [{ k: 'shut', a: 428, b: 504, y0: 0, y1: 2.07 }], .06);
  G('x', 1897, 76, 675, 'render', 'brick', [gap(144, 642, 2.3)], EX, 3);
B.doors.push({ type: 'roll', X: true, c: gz(1897), a: gx(144), b: gx(642), y0: .008, y1: 2.3, fl: 0, ext: true, open: false, name: 'garage door' });
  G('z', 684, 1240, 2023, 'render', 'wall', [], .2, 3);
  G('z', 677, 1910, 2023, 'brick', null, [], .14, 3);
  G('x', 2009, 688, 1005, 'wall', 'brick', [win(728, 795, .12, 2.4, 1, { drop: .3 }), { ...door(872, 963, { h: 1, s: -1, leaf: 'doorwood', name: 'front door' }), k: 'shut', y1: 2.42 }], EX, 3);
  G('x', 2067, 1005, 1417, 'wall', 'brick', [win(1183, 1268, .12, 2.2, 1, { drop: 2.0, dark: 1 }), win(1313, 1399, .12, 2.2, 1, { drop: 2.0, dark: 1 })], EX, 3);
  G('z', 1011, 1645, 2053, 'wall', 'wall', [gap(1652, 1889)]);
  G('x', 236, 406, 914, 'brick', 'wall', [win(440, 845, .35, 2.25, 4)], EX, 3);
  G('z', 900, 250, 331, 'wall', 'brick', [], EX, 3); G('x', 345, 886, 1417, 'brick', 'wall', [{ k: 'slider', a: 936, b: 1345, y0: 0, y1: 2.35 }], EX, 3);
  // interior
  G('x', 1010, 517, 877, 'wall', 'wall'); G('z', 523, 940, 1115, 'wall', 'wall', [door(1021, 1098, { s: 1, h: -1, leaf: 'black' })]);
  G('x', 954, 329, 412, 'wall', 'wall', [], EX); G('z', 870, 936, 1345, 'wall', 'wall', [{ k: 'shut', a: 1070, b: 1150, y0: 0, y1: 2.07 }, door(1175, 1257, { s: -1, h: -1 })]);
  G('x', 1164, 561, 864, 'wall', 'wall'); G('z', 728, 1016, 1338, 'wall', 'wall', [{ k: 'shut', a: 1177, b: 1250, y0: 0, y1: 2.07 }]);
  G('z', 561, 1108, 1240, 'wall', 'wall'); G('x', 1108, 529, 561, 'wall', 'wall'); G('x', 1338, 694, 877, 'wall', 'wall');
  G('z', 1008, 933, 1211, 'wall', 'wall', [door(1050, 1132, { s: 1, h: 1 })]); G('x', 940, 1014, 1417, 'wall', 'wall'); G('x', 1142, 1014, 1417, 'wall', 'wall');
  b('wall', gx(1001), 2.42, gz(1211), gx(1014), C1, gz(1525)); G('z', 1011, 1525, 1645, 'wall', 'wall'); G('x', 1638, 1017, 1417, 'wall', 'wall');
  b('wall', gx(1018), 0, gz(1583), gx(1064), C1, gz(1631)); b('wall', gx(1370), 0, gz(1583), gx(1417), C1, gz(1631));
  b('wall', gx(877), 2.42, gz(936), gx(1001), C1, gz(950)); // hall bulkhead
  b('wall', gx(412), 2.42, gz(940), gx(517), C1, gz(954));

  // floors
  const X0 = gx(301), X1 = gx(1444), XL = gx(379);
  b({ py: 'tile', d: null }, XL, -.1, gz(236), gx(900), 0, gz(1253)); b({ py: 'tile', d: null }, gx(684), -.1, gz(1253), gx(900), 0, gz(2016)); b({ py: 'tile', d: null }, gx(900), -.1, gz(338), X1 - .1, 0, gz(2016)); b({ py: 'tile', d: null }, X0 + .1, -.1, gz(605), XL, 0, gz(1245)); b({ py: 'tile', d: null }, gx(1005), -.1, gz(2016), X1 - .1, 0, gz(2070));
  b('concrete', gx(76), -.14, gz(1239), gx(688), 0, gz(1910));
  // porch, piers, canopy
  b({ py: 'slateOut', d: 'brick' }, gx(700), Y, gz(2023), gx(995), -.02, gz(2145));
  b('brick', gx(642), Y, gz(2015), gx(704), 3.75, gz(2139)); b('brick', gx(991), Y, gz(2081), gx(1172), 3.75, gz(2139)); b('brick', gx(991), Y, gz(2023), gx(1005), 3, gz(2082));
  b('render', gx(660), 2.62, gz(2120), gx(1130), 3.42, gz(2160)); b({ ny: 'ceiling', d: 'render' }, gx(700), 2.6, gz(2023), gx(995), 2.7, gz(2125));

  // slab / ceilings. The stairwell void stays open.
  const slab = (x0, z0, x1, z1, top) => b({ ny: 'ceiling', py: top, d: 'ceiling' }, x0, C1, z0, x1, F2, z1);
  slab(ux(93) + .03, uz(20) + .03, ux(1370) - .03, uz(1268), 'oak'); slab(ux(634), uz(1268), ux(1370), uz(2168), 'oak'); slab(ux(832), uz(2168), ux(1370), uz(2243), 'oak'); slab(ux(441) + .05, uz(1268), ux(634), uz(1427), 'oak');
  b({ ny: 'ceiling', d: 'gutter' }, X0, C1, gz(597), XL + .05, 2.95, gz(1252)); b({ ny: 'ceiling', d: 'gutter' }, gx(76), C1, gz(1239), gx(688), 2.95, gz(1910));
  const wet = (x0, z0, x1, z1) => b({ py: 'slate', ny: null, d: 'trim' }, ux(x0), F2, uz(z0), ux(x1), F2 + .006, uz(z1), { collide: false });
  wet(124, 453, 486, 801); wet(500, 595, 668, 801); wet(889, 1255, 1340, 1404); wet(824, 1404, 1340, 1655);

  // ---------- first floor ----------
  const w2 = (a, z, y0, y1, n, o) => win(a, z, F2 + y0, F2 + y1, n, o), d2 = (a, z, o) => door(a, z, o, F2), shut = (a, z, o) => ({ k: 'shut', a, b: z, y0: F2, y1: F2 + 2.07, ...o });
  const EU = .25;
  Up('x', 36, 93, 736, 'brick', 'wall', [w2(308, 415, .55, 2.15, 1)], EU); Up('x', 36, 736, 1370, 'render', 'wall', [w2(816, 1073, 1.35, 2.1, 2)], EU);
  Up('z', 1355, 47, 2243, 'wall', 'render', [w2(478, 573, .55, 2.15, 1), { ...w2(1548, 1643, .85, 2.15), k: 'louvre' }], EU);
  Up('z', 108, 47, 453, 'brick', 'wall', [], EU); Up('z', 108, 453, 1285, 'render', 'wall', [{ ...w2(693, 789, .95, 2.1), k: 'louvre' }, w2(921, 1178, .9, 2.1, 3)], EU);
  Up('x', 1269, 124, 469.7, 'wall', 'render', [w2(188, 417, .9, 2.1, 2)], EU); Up('z', 456, 1285, 2168, 'render', 'wall', [], EU);
  Up('x', 2153, 472, 863, 'wall', 'render', [w2(517, 593, .2, 2.2, 1), w2(656, 828, .2, 2.2, 2)], EU); Up('z', 847, 2168, 2243, 'render', 'wall', [], EU); Up('x', 2227, 863, 1340, 'wall', 'render', [w2(1075, 1264, .3, 2.2, 2, { drop: 1.86, dark: 1 })], EU);
  wall('z', ux(456), uz(1268), uz(2168), .2, C1, F2, null, 'wall'); wall('x', uz(2153), ux(441), ux(634), .2, C1, F2, 'wall', null);
  // rooms
  Up('z', 297, 52, 445, 'wall', 'wall', [shut(133, 238)]); Up('x', 445, 124, 1340, 'wall', 'wall', [shut(194, 279), d2(611, 714, { s: -1, h: 1 }), d2(751, 856, { s: -1, h: -1 }), shut(1242, 1327)]);
  Up('z', 736, 52, 438, 'wall', 'wall'); Up('z', 1164, 52, 438, 'wall', 'wall', [shut(142, 228)]);
  Up('z', 492, 453, 816, 'slate', 'wall', [d2(461, 566, { s: -1, h: -1 })]); Up('x', 587, 358, 675, 'slate', 'wall'); Up('z', 675, 587, 851, 'wall', 'wall', [shut(623, 712)]);
  Up('x', 809, 124, 675, 'slate', 'wall'); b('wall', ux(124), F2, uz(816), ux(192), C2, uz(851)); b('wall', ux(567), F2, uz(816), ux(675), C2, uz(851));
  Up('z', 897, 453, 822, 'wall', 'wall', [d2(461, 566, { s: 1, h: -1 })]); Up('x', 822, 816, 1340, 'wall', 'wall'); Up('z', 816, 580, 1255, 'wall', 'wall', [shut(631, 805)]); b('wall', ux(816), F2, uz(580), ux(890), C2, uz(594));
  Up('x', 1247, 816, 1092, 'wall', 'slate', [d2(952, 1057, { s: -1, h: 1 })]); Up('z', 1085, 1048, 1247, 'wall', 'wall'); Up('x', 1124, 1092, 1340, 'wall', 'slate');
  b('wall', ux(816), F2, uz(1247) + .055, ux(856), C2, uz(1247) + .072); Up('z', 870, 1255, 1396, 'wall', 'slate', [], .28); Up('x', 1396, 809, 950, 'wall', 'slate'); Up('z', 816, 1404, 1670, 'wall', 'slate'); Up('z', 942, 1404, 1604, 'slate', 'slate', [shut(1411, 1498)]);
  b('wall', ux(809), F2, uz(1604), ux(950), C2, uz(1670)); Up('z', 1085, 1528, 1670, 'wall', 'slate'); Up('x', 1662, 1092, 1340, 'slate', 'wall'); b('wall', ux(1285), F2, uz(1670), ux(1340), C2, uz(1724));
  Up('x', 1547, 634, 816, 'wall', 'wall', [d2(682, 787, { s: 1, h: -1 })]); Up('z', 639, 1155, 1268, 'wall', 'wall'); Up('z', 639, 1427, 2138, 'wall', 'wall'); Up('x', 1260, 465, 639, 'wall', 'wall');
  // tiled bathroom facings
  const face = (x0, z0, x1, z1) => b('slate', ux(x0), F2, uz(z0), ux(x1), C2 - .3, uz(z1), { collide: false });
  face(124, 453, 126, 801); face(1337, 1130, 1340, 1655); face(126, 453, 186, 455); face(287, 453, 455, 455); b('slate', ux(186), F2 + 2.135, uz(453), ux(287), C2 - .3, uz(455), { collide: false }); // round the wardrobe door
  b({ ny: 'ceiling', d: null }, ux(93), C2, uz(20), ux(1370), C2 + .15, uz(1285)); b({ ny: 'ceiling', d: null }, ux(441), C2, uz(1285), ux(1370), C2 + .15, uz(2243));

  // ---------- roofs ----------
  const hip = (x0, z0, x1, z1, y, rise) => {
    const e = .48, a = x0 - e, c = x1 + e, d = z0 - e, f = z1 + e, W = c - a, D = f - d, k = Math.min(W, D) / 2, P = W > D ? [[a + k, (d + f) / 2], [c - k, (d + f) / 2]] : [[(a + c) / 2, d + k], [(a + c) / 2, f - k]];
    const [p, q] = P.map(v => [v[0], y + rise, v[1]]), A = [a, y, d], C = [c, y, d], E = [c, y, f], H = [a, y, f];
    const T = W > D ? [[A, p, q, C], [C, q, E], [E, q, p, H], [H, p, A]] : [[A, p, C], [C, p, q, E], [E, q, H], [H, q, p, A]], pos = [], uv = [];
    for (const t of T) for (let i = 1; i < t.length - 1; i++) for (const v of [t[0], t[i], t[i + 1]]) { pos.push(...v); uv.push(v[0], v[2]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); m('roof', g);
    b({ ny: 'white', d: 'gutter' }, a, y - .14, d, c, y, f, { collide: false });
  };
  hip(ux(93), uz(20), ux(1370), uz(1285), C2 + .3, 1.9); hip(ux(441), uz(1100), ux(1370), uz(2243), C2 + .31, 1.7);
  hip(gx(76), uz(1285) + .5, gx(688) - .5, gz(1910), 3.1, 1.1); hip(X0, gz(700), XL - .5, gz(1200), 3.08, .25);

  // ---------- staircase: two wide plinths, then open dark-timber treads ----------
  const sx0 = gx(695), sx1 = gx(817), px1 = gx(851);
  b('timber', sx0, 0, gz(1654), px1, .17, gz(1838)); b('timber', sx0, .17, gz(1680), gx(836), .34, gz(1757));
  const zs = 4.36, ze = uz(1427), n = 14, run = (zs - ze) / n, rise = (F2 - .34) / n;
  for (let i = 0; i < n; i++) { const y = .34 + rise * (i + 1), z1 = zs - run * i; b('timber', sx0 + .05, y - .055, z1 - run - .03, sx1 - .03, y, z1, { collide: false }); B.collide(sx0, y - .25, z1 - run, sx1, y, z1, 'stair'); B.collide(sx1 - .01, y - .25, z1 - run, sx1 + .04, y + .95, z1, 'rail'); } // the rail climbs with the treads: below them is open floor
  B.stair = { x0: sx0, x1: sx1, zs, ze, run, rise, y: .34, top: F2 };
  const ang = Math.atan2(F2 - .34, zs - ze), len = Math.hypot(F2 - .34, zs - ze);
  for (const x of [sx0 + .03, sx1 - .02]) m('timber', rbox(.05, .27, len + .1, .006), x, (F2 + .34) / 2 + .03, (zs + ze) / 2, 0, ang);
  { // glass balustrade and rail
    const g = [sx1 + .015, .40, zs, sx1 + .015, F2 + .02, ze]; B.glass.push({ stair: g, kind: 'glass' }); m('timber', rbox(.055, .06, len, .01), sx1 + .015, (F2 + .34) / 2 + .98, (zs + ze) / 2, 0, ang);
    b('timber', sx1 - .02, .34, zs - .02, sx1 + .05, 1.42, zs + .05); B.collide(sx1 - .01, F2 - .25, ze, sx1 + .04, 4, zs, 'rail'); /* and upstairs, round the stairwell */
    for (const y of [.75, 1.55, 2.35]) b('glow', sx0 + .001, y, zs - (y - .1) * 1.27 - .04, sx0 + .012, y + .08, zs - (y - .1) * 1.27 + .04, { collide: false });
  }
  B.pane(ux(639), F2, uz(1427), ux(639), F2 + .01, uz(1428));

  furnish(B, b, m); outside(B, b, m); B.settle(q => ['tile', 'oak', 'slate', 'timber'].includes(q) ? 2 : ['brick', 'render', 'renderDark', 'gutter', 'stonedark'].includes(q) ? 0 : q === 'ceiling' ? 3 : 1);

  // ---------- downlights ----------
  const D = (list, y, I, f) => { for (const [x, z] of list) B.downlight(f ? ux(x) : gx(x), y, f ? uz(z) : gz(z), I); };
  D([[480, 400], [480, 620], [480, 860], [720, 860], [1080, 460], [1300, 460], [1080, 800], [1300, 800], [935, 1060], [935, 1300], [935, 1520], [935, 1760], [935, 1930], [1120, 1300], [1310, 1300], [1120, 1500], [1310, 1500], [1120, 1760], [1320, 1760], [1120, 1960], [1320, 1960], [460, 1060], [460, 1180], [800, 1085], [230, 1420], [530, 1420], [230, 1720], [530, 1720], [1200, 1060], [800, 1240], [620, 1230], [620, 1070], [430, 1000]], C1, 1);
  D([[225, 240], [1235, 240], [850, 700], [250, 950], [480, 950], [250, 1150], [480, 1150], [740, 700], [740, 1000], [740, 1350], [690, 510], [520, 200], [950, 200], [1120, 650], [250, 560], [430, 520], [590, 700], [1000, 1000], [1180, 960], [1000, 1330], [1200, 1330], [1200, 1480], [880, 1500], [730, 1800], [1000, 1800], [1230, 1800], [1000, 2080], [1230, 2080], [550, 1700], [550, 2000]], C2, 1, 1);
  D([[980, 60], [980, 230], [1290, 60], [1290, 230]], 2.6, .5); D([[770, 2070], [920, 2070]], 2.6, .6);
  return B;
}

// ---------- furniture ----------
const pillow = (w = .48, h = .48, t = .17) => cushion(w, h, t);
function furnish(B, b, m) {
  const NC = { collide: false };
  const legs = (mat, x0, z0, x1, z1, h, y = 0, r = .012) => { for (const x of [x0, x1]) for (const z of [z0, z1]) m(mat, cyl(r, r * .7, h, 10), x, y + h / 2, z); };
  const col = (x0, y0, z0, x1, y1, z1) => B.collide(x0, y0, z0, x1, y1, z1);

  // kitchen: marble waterfall island
  { const x0 = gx(542), x1 = gx(858), z0 = gz(677), z1 = gz(816);
    b('marble', x0, 0, z0, x0 + .04, .88, z1); b('marble', x1 - .04, 0, z0, x1, .88, z1); b('marble', x0, .88, z0, x1, .92, z1); b('gloss', x0 + .04, .08, z0 + .36, x1 - .04, .88, z1 - .02); b('charcoal', x0 + .04, 0, z0 + .38, x1 - .04, .08, z1 - .06);
    for (let i = 1; i < 5; i++) b('charcoal', x0 + (x1 - x0) * i / 5 - .002, .1, z1 - .021, x0 + (x1 - x0) * i / 5 + .002, .87, z1 - .018, NC);
    b('steel', gx(655), .921, gz(748), gx(735), .924, gz(795), NC); b('black', gx(659), .922, gz(752), gx(692), .926, gz(791), NC); b('black', gx(698), .922, gz(752), gx(731), .926, gz(791), NC);
    { const x = gx(695), z = gz(804); m('chrome', cyl(.028, .03, .03, 24), x, .935, z); m('chrome', tube([[0, 0, 0], [0, .3, 0], [0, .46, -.01], [0, .56, -.07], [0, .58, -.15], [0, .53, -.21], [0, .42, -.22]], .011, 40), x, .92, z); for (let i = 0; i < 26; i++) { const t = i / 25, a = t * 2.7, y = 1.3 + Math.sin(a) * .2, w = z - .11 + Math.cos(a) * .11; m('chrome', new THREE.TorusGeometry(.02, .0035, 6, 16), x, y, w, 0, PI / 2 - a * .9); } m('black', cyl(.018, .024, .12, 20), x, 1.27, z - .22); }
    { const x = gx(790), z = gz(735), y = .92; m('ceramic', lathe([[0, 0], [.17, 0], [.18, .012], [.17, .014], [0, .010]], 48), x, y, z); m('glassgreen', lathe([[0, .012], [.05, .012], [.075, .05], [.07, .11], [.045, .15], [.04, .15], [.065, .10], [.07, .05], [0, .02]], 40), x - .03, y, z); m('petalred', leaves(34, .17, .017, { droop: .9, up: 1, fold: .2, seg: 7, atlas: 1 }), x - .03, y + .11, z); m('plantpalm', leaves(14, .20, .012, { droop: 1.1, up: .9, fold: .2, seg: 7, atlas: 1 }), x - .03, y + .10, z); B.prop('tea_set_01', 'teapot|sugar_cup', x + .1, y + .014, z + .05, { ry: 2.2, s: .8, in: 1 }); }
    for (let i = 0; i < 3; i++) { const x = gx(590 + i * 110), z = gz(747); m('black', cyl(.003, .003, .72, 6), x, 2.34, z); m('black', cyl(.055, .06, .025, 28), x, 2.685, z); m('steel', cyl(.021, .024, .07, 24), x, 2.03, z); m('pendant', lathe([[.018, .24], [.03, .2], [.045, .16], [.12, .09], [.13, .05], [.125, 0], [.118, 0], [.12, .05], [.1, .085]], 48), x, 1.76, z); m('glow', new THREE.SphereGeometry(.05, 16, 12), x, 1.8, z); B.light(x, 1.76, z, .8); } }
  { // cooktop run
    const x0 = gx(530), x1 = gx(864), z0 = gz(941), z1 = gz(1003); b('gloss', x0, .1, z0 + .02, x1, .88, z1); b('charcoal', x0, 0, z0 + .07, x1, .1, z1); b('marble', x0, .88, z0, x1, .92, z1); b('splash', x0, .92, z1 - .012, x1, 1.55, z1, NC);
    for (let i = 1; i < 4; i++) b('charcoal', x0 + (x1 - x0) * i / 4 - .002, .1, z0 + .018, x0 + (x1 - x0) * i / 4 + .002, .87, z0 + .021, NC); b('charcoal', x0, .5, z0 + .018, x1, .504, z0 + .021, NC);
    b('gloss', x0, 1.55, z0 + .27, gx(645), 2.35, z1, NC); b('gloss', gx(745), 1.55, z0 + .27, x1, 2.35, z1, NC); b('wall', x0, 2.35, z0 + .25, x1, C1, z1, NC);
    b('steel', gx(647), 1.55, z0 + .1, gx(743), 1.6, z1, NC); b('steel', gx(675), 1.6, z0 + .32, gx(715), 2.35, z1, NC); b('blackgloss', gx(650), .921, z0 + .08, gx(740), .93, z1 - .06, NC);
    for (const [x, z, r] of [[665, .18, .05], [665, .4, .05], [695, .29, .07], [725, .18, .05], [725, .4, .05]]) { m('black', new THREE.TorusGeometry(r, .007, 6, 20), gx(x), .945, z0 + z, 0, PI / 2); m('black', cyl(r * .5, r * .5, .012, 16), gx(x), .935, z0 + z); }
    for (const [x, h, r] of [[800, .2, .07], [820, .14, .06], [842, .25, .075]]) m('steel', cyl(r, r, h, 40), gx(x), .92 + h / 2, z1 - .13); B.prop('pot_enamel_01', '.', gx(725), .955, z0 + .40, { ry: 1.2, in: 1 }); }
  { // tall cabinets, ovens, fridge
    const x0 = gx(329), x1 = gx(405); b('gloss', x0, .1, gz(720), x1, 2.4, gz(940)); b('charcoal', x0, 0, gz(720), x1 - .05, .1, gz(940)); b('gloss', x0, 1.95, gz(624), x1, 2.4, gz(720)); b('wall', x0, 2.4, gz(624), x1, C1, gz(940), NC); b('gloss', x0, 0, gz(624), x1, 1.95, gz(632));
    for (const z of [760, 820, 880]) b('charcoal', x1, .1, gz(z) - .002, x1 + .002, 2.4, gz(z) + .002, NC); b('charcoal', x1, .82, gz(720), x1 + .002, .824, gz(940), NC); b('charcoal', x1, 1.5, gz(720), x1 + .002, 1.504, gz(940), NC);
    for (const z of [765, 825]) { b('steel', x1, .85, gz(z), x1 + .02, 1.44, gz(z + 56), NC); b('blackgloss', x1 + .02, .93, gz(z + 5), x1 + .024, 1.3, gz(z + 51), NC); m('chrome', cyl(.008, .008, .42, 8), x1 + .055, 1.33, gz(z + 28), 0, PI / 2); } b('blackgloss', x1, 1.05, gz(884), x1 + .015, 1.38, gz(936), NC);
    b('steel', x0, .03, gz(634), x1 + .06, 1.88, gz(718)); b('charcoal', x1 + .06, .05, gz(676) - .003, x1 + .063, 1.86, gz(676) + .003, NC); b('screen', x1 + .06, 1.05, gz(640), x1 + .064, 1.6, gz(668), NC); }

  // dining light
  { const x = gx(650), z = gz(404);
    m('black', cyl(.004, .004, .62, 6), x, 2.4, z); m('black', cyl(.03, .03, .09, 12), x, 2.06, z); for (let i = 0; i < 12; i++) { const a = i * PI / 6 + .2, r = .28 + .22 * (i % 3) / 2, y = 2.06 + .1 * Math.sin(i * 2.4), ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r * .7; m('black', tube([[x, 2.06, z], [ex, y, ez]], .006, 2)); m('black', cyl(.018, .018, .05, 14), ex, y + .055, ez); { const g = new THREE.SphereGeometry(.07, 28, 20); g.scale(1, .8, 1); m('bulb', g, ex, y, ez); } } B.light(x, 1.95, z, 2, 0);
  }

  // Charlie's things: patterned bed with the pink blanket, bowls, shag rug
  {
    const bx = gx(470), bz = gz(905); m('mat', rbox(.62, .008, .34, .003), bx, .004, bz); for (const [d, q] of [[-.14, 'kibble'], [.14, 'water']]) { m('steel', lathe([[.098, .046], [.112, 0], [.115, 0], [.1, .05], [.085, .045], [.075, .01], [0, .01]]), bx + d, .008, bz); m(q, new THREE.CircleGeometry(.08, 24), bx + d, .042, bz, 0, -PI / 2); if (q === 'kibble') for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .068; m('kibble', new THREE.SphereGeometry(.0065, 6, 5), bx + d + Math.cos(a) * r, .045 + rnd() * .008 * (1 - r * 8), bz + Math.sin(a) * r); } } B.spots.push({ kind: 'eat', p: [bx - .14, 0, bz], r: .4, label: 'Dinner' }, { kind: 'drink', p: [bx + .14, 0, bz], r: .4, label: 'Water' }); }

  // butler's pantry, pantry, laundry, powder room
  b('gloss', gx(329), .1, gz(968), gx(400), .88, gz(1236)); b('marble', gx(329), .88, gz(968), gx(405), .92, gz(1238)); b('steel', gx(343), .921, gz(1080), gx(389), .925, gz(1130), NC); m('chrome', tube([[0, 0, 0], [0, .26, 0], [.08, .32, 0], [.15, .24, 0]], .01), gx(338), .92, gz(1105)); m('black', lathe([[.09, 0], [.165, .1], [.16, .1], [.09, .01], [0, .01]], 12), gx(372), .92, gz(1190)); for (let i = 0; i < 7; i++) B.prop(i % 3 ? 'lemon' : 'food_lime_01', '.', gx(372) + Math.cos(i * 1.05) * (i ? .07 : 0), .975 + (i % 3 ? .005 : -.04), gz(1190) + Math.sin(i * 1.05) * (i ? .07 : 0), { in: 1, ry: i * 2, rx: i % 3 ? 1.3 : .3 }); B.prop('potted_plant_02', '.', gx(345), .92, gz(1010), { in: 1, s: .5 });
  for (const y of [.5, .9, 1.3, 1.7]) { b('trim', gx(520), y, gz(1116), gx(554), y + .03, gz(1234), NC); b('trim', gx(675), y, gz(1017), gx(721), y + .03, gz(1157), NC); for (let i = 0; i < 5; i++) m(['steel', 'black', 'white', 'bluevase', 'coral'][(i + y * 10 | 0) % 5], cyl(.045, .045, .12 + .08 * rnd(), 14), gx(698), y + .11, gz(1032 + i * 26)); } col(gx(520), 0, gz(1116), gx(554), 2, gz(1234)); col(gx(675), 0, gz(1017), gx(721), 2, gz(1157));
  b('gloss', gx(1125), .1, gz(947), gx(1280), .88, gz(1012)); b('marble', gx(1125), .88, gz(947), gx(1356), .92, gz(1017)); m('white', rbox(.6, .84, .6, .02), gx(1318), .43, gz(980)); m('blackgloss', cyl(.18, .18, .02, 32), gx(1318), .5, gz(980) + .305, 0, PI / 2); m('chrome', new THREE.TorusGeometry(.19, .018, 10, 36), gx(1318), .5, gz(980) + .305); col(gx(1285), 0, gz(947), gx(1356), .88, gz(1012)); B.prop('wicker_basket_02', '.', gx(1165), .92, gz(985), { in: 1, s: 1.1 });
  b('gloss', gx(737), .3, gz(1290), gx(862), .8, gz(1330)); m('ceramic', lathe([[0, .02], [.14, .03], [.18, .11], [.19, .11], [.15, 0]]), gx(800), .8, gz(1308)); b('mirror', gx(745), 1.15, gz(1329), gx(855), 1.95, gz(1331), NC);

  // ---------- upstairs ----------
  const Fl = F2, U = (x, z) => [ux(x), uz(z)];
  const bed = (x, z, r, { w = 1.65, head = 'leatherblk', cover = 'duvet', throwm, tw = [.45, .45], pil = [], tuft, foot, sheet = 'linen' } = {}) => {
    const P = frame(m, x, Fl, z, r), at = P.at, L = 2.05, T = .545;
    P(head, rbox(w + .1, .27, L, .025, 0, .001, .07), 0, .175, 0); for (const a of [-1, 1]) for (const c of [-1, 1]) P('black', cyl(.025, .02, .05, 12), a * (w / 2 - .1), .025, c * (L / 2 - .12)); P(sheet, rbox(w, .25, L - .05, .07, .004, .001, .07), 0, .42, 0);
    P(cover, drape(w + .02, L, -w / 2 - (foot ? .2 : .36), w / 2 + (foot ? .2 : .36), -L / 2 + .52, foot ? L / 2 - .06 : L / 2 + .34, { lift: .02, fold: foot ? .008 : .022, puff: .017, step: .04, r: .07 }), 0, T, 0); settle(B, 'bed cover ' + cover, { gather: [.975, .97], gap: .011, stiff: .09, secs: 2 });
    P(head, shape(rbox(w + .2, 1.12, .1, .035, 0, .001, .07), () => { }), 0, .57, -L / 2 - .045); if (tuft) { for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) P(head, pad(w / 6 - .012, .215, .05, { r: .022, crown: 0, wr: .002 }), -w / 2 + (i + .5) * w / 6, .60 + j * .222, -L / 2 + .012); }
    if (foot) for (let i = 0; i < 4; i++) P(head, shape(rbox((w + .2) / 4 - .003, .66, .09, .022, 0, .001, .06), v => { const u = v.x + (i - 1.5) * (w + .2) / 4; if (v.y > 0) v.y += .07 * (1 - (u / (w / 2 + .1)) ** 2) * v.y / .33; }), (i - 1.5) * (w + .2) / 4, .34, L / 2 + .02);
    for (const [q, u, y, v, rx, pw = .72, ph = .48, t = .2, ry = 0] of pil) P(q, cushion(pw, ph, t), u * w, T + y, -L / 2 + v, rx, ry);
    if (throwm) { P(throwm, flatSheet(w + tw[0] + tw[1], 1.45, .035), (tw[1] - tw[0]) / 2 + .12, T + .17, L / 2 - .80, 0, .12); settle(B, 'quilt', { gather: [.94, .86], gap: .014, stiff: .10, thick: .016, sd: 4 }); }
    const e = [at(-w / 2 - .05, -L / 2), at(w / 2 + .05, L / 2)]; col(Math.min(e[0][0], e[1][0]), Fl, Math.min(e[0][1], e[1][1]), Math.max(e[0][0], e[1][0]), Fl + .55, Math.max(e[0][1], e[1][1])); { const h = [at(-w / 2 - .1, -L / 2 - .1), at(w / 2 + .1, -L / 2 + .02)]; col(Math.min(h[0][0], h[1][0]), Fl, Math.min(h[0][1], h[1][1]), Math.max(h[0][0], h[1][0]), Fl + 1.1, Math.max(h[0][1], h[1][1])); }
    if (throwm) { const h = [at(-w / 2 - .05, L / 2 - .78), at(w / 2 + .05, L / 2)]; col(Math.min(h[0][0], h[1][0]), Fl, Math.min(h[0][1], h[1][1]), Math.max(h[0][0], h[1][0]), Fl + .625, Math.max(h[0][1], h[1][1])); } return at;
  };
  { const [x, z] = U(1340, 1945), at = bed(x - 1.12, z, -PI / 2, { w: 1.85, tuft: 1, head: 'headcloth', cover: 'greycotton', pil: [['navy', -.24, .19, .20, -.55, .74, .46, .18], ['sheetblue', .24, .19, .20, -.5, .74, .46, .18], ['navy', .20, .22, .42, -.7, .6, .42, .18, .3], ['pinkquilt', -.18, .17, .44, -.95, .66, .42, .18, -.2]] }), P = frame(m, x - 1.12, Fl, z, -PI / 2);
    P('scallop', flatSheet(2.0, 1.75, .036), .10, .78, .10, 0, .16); settle(B, 'doona', { gather: [.93, .90], gap: .020, stiff: .16, thick: .026, sd: 6, secs: 3 }); { const a = at(-.7, -.5), c = at(.9, .6); col(a[0], Fl + .5, a[1], c[0], Fl + .625, c[1]); } B.spots.push({ kind: 'nap', p: [x - 1.32, Fl + .625, z], r: 1.45, label: 'Your bed' });
    B.prop('alarm_clock_01', '.', x - .3, Fl + .5, z + 1.38, { in: 1, ry: -1.9 }); for (const s of [-1, 1]) { const tz = z + s * 1.25; b('gloss', x - .46, Fl + .12, tz - .22, x - .04, Fl + .5, tz + .22); m('steel', cyl(.05, .07, .02, 20), x - .25, Fl + .51, tz); m('copper', cyl(.008, .008, .3, 8), x - .25, Fl + .66, tz); m('glow', new THREE.SphereGeometry(.06, 16, 12), x - .25, Fl + .85, tz); }
  }
  { const [x, z] = U(950, 64); bed(x, z + 1.12, 0, { w: 1.5, tuft: 0, head: 'bedgrey', cover: 'linen', throwm: 'pinkquilt', tw: [.30, .42], pil: [['mint', -.24, .30, .20, -.35, .70, .46, .18], ['linen', -.20, .20, .42, -.85, .70, .44, .18], ['pinkquilt', .26, .20, .28, -.75, .68, .42, .17]] }); }
  // bathrooms
  /** china bowl: soft rectangle in plan; prof = [size 0..1, height] from the outside foot, over the lip, down to the drain */
  const bowl = (w, d, prof, sq = 5) => { const n = 56, pos = [], uv = [], idx = []; prof.forEach(([k, y, inset = 0], j) => { for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, c = Math.cos(a), s = Math.sin(a), p = 2 + (sq - 2) * Math.min(1, k * 1.2), r = 1 / Math.pow(Math.abs(c) ** p + Math.abs(s) ** p, 1 / p); pos.push(c * r * (w / 2 * k - inset), y, s * r * (d / 2 * k - inset)); uv.push(i / n, j * .1); if (i < n && j) { const q = j * (n + 1) + i, o = q - n - 1; idx.push(o, q, o + 1, o + 1, q, q + 1); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < prof.length; j++) { const A = j * (n + 1), C = A + n; const v = new THREE.Vector3(N.getX(A) + N.getX(C), N.getY(A) + N.getY(C), N.getZ(A) + N.getZ(C)).normalize(); N.setXYZ(A, v.x, v.y, v.z); N.setXYZ(C, v.x, v.y, v.z); } return g; };
  const tub = (x0, z0, x1, z1) => { const [a, c] = U(x0, z0), [d, e] = U(x1, z1), X = (a + d) / 2, Z = (c + e) / 2, w = d - a - .16, l = e - c - .1; b('slate', a, Fl, c, d, Fl + .5, c + .08); b('slate', a, Fl, e - .08, d, Fl + .5, e); b('slate', a, Fl, c, a + .1, Fl + .5, e); b('slate', d - .1, Fl, c, d, Fl + .5, e);
    m('ceramic', bowl(w, l, [[1, -.01], [1, .018], [1, .028, .006], [1, .030, .016], [1, .030, .060], [1, .026, .074], [1, .010, .084], [1, -.10, .10], [1, -.24, .125], [1, -.33, .155], [1, -.375, .20], [1, -.39, .27], [.3, -.395], [.02, -.395]], 7), X, Fl + .5, Z); m('chrome', lathe([[0, .004], [.03, .004], [.034, 0]], 24), X - w * .28, Fl + .108, Z); m('chrome', lathe([[0, .012], [.032, .012], [.036, 0]], 24), X - w / 2 + .115, Fl + .36, Z, 0, 0, -PI / 2);
    m('chrome', tube([[0, 0, 0], [0, .13, 0], [0, .16, .03], [0, .155, .17]], .014), X, Fl + .52, c + .055); for (const s of [-1, 1]) { m('chrome', cyl(.021, .023, .045, 20), X + s * .14, Fl + .55, c + .055); m('chrome', rbox(.012, .012, .07, .004), X + s * .14, Fl + .578, c + .075); }
    m('towel', shape(rbox(.42, .30, .022, .009, 0, 0, .04), v => { const q = v.y + .15; v.z += .012 * Math.sin(v.x * 21) * (1 - q * 2); }), X + w * .22, Fl + .385, e + .008); m('towel', rbox(.42, .02, .15, .009, 0, 0, .04), X + w * .22, Fl + .541, e - .06); m('mint', cyl(.024, .026, .15, 20), a + .2, Fl + .605, c + .06); m('white', cyl(.011, .011, .03, 12), a + .2, Fl + .69, c + .06); };
  tub(126, 703, 358, 799); tub(1095, 1545, 1337, 1653);
  { const van = (x0, z0, x1, z1, face) => { const [a, c] = U(x0, z0), [d, e] = U(x1, z1), mx = face > 0 ? a : d, fx = face > 0 ? d : a, L = e - c; // wall-hung cabinet: drawers with shadow gaps, stone top, two china bowls
      b('blackgloss', a + (face < 0 ? .02 : 0), Fl + .19, c + .012, d - (face > 0 ? .02 : 0), Fl + .795, e - .012); for (const [s, t] of [[c, c + .018], [e - .018, e]]) b('gloss', a, Fl + .18, s, d, Fl + .80, t, NC); for (let i = 0; i < 3; i++) for (const [y0, y1] of [[.183, .485], [.493, .775]]) { const z0 = c + .021 + (L - .042) * i / 3 + .002, z1 = c + .021 + (L - .042) * (i + 1) / 3 - .002; m('gloss', rbox(.02, y1 - y0, z1 - z0, .003), fx - face * .01, Fl + (y0 + y1) / 2, (z0 + z1) / 2); }
      m('stonedark', rbox(d - a + .012, .042, L + .012, .004), (a + d) / 2 + face * .006, Fl + .821, (c + e) / 2); B.collide(a, Fl + .18, c, d, Fl + .84, e); b('mirror', mx - .012, Fl + 1.05, c + .1, mx + .012, Fl + 1.9, e - .1, NC); const mz = .006; for (const [y0, y1, z0, z1] of [[1.05 - mz, 1.05, c + .1, e - .1], [1.9, 1.9 + mz, c + .1, e - .1], [1.05, 1.9, c + .1 - mz, c + .1], [1.05, 1.9, e - .1, e - .1 + mz]]) b('black', mx, Fl + y0, z0, mx + face * .016, Fl + y1, z1, NC);
      for (const f of [.28, .72]) { const z = c + L * f, x = (a + d) / 2 + face * .035; m('ceramic', bowl(.36, .46, [[.70, 0], [.80, .004], [.90, .04], [.97, .09], [1, .118], [1, .125, .002], [1, .126, .007], [1, .120, .013], [.90, .075], [.80, .045], [.62, .028], [.35, .021], [.06, .018]]), x, Fl + .842, z); m('chrome', lathe([[0, .005], [.022, .004], [.026, 0]], 24), x, Fl + .861, z);
        const tx = mx + face * .05; m('chrome', lathe([[.027, 0], [.027, .006], [.018, .010], [.017, .19], [.015, .194], [0, .194]], 24), tx, Fl + .842, z); m('chrome', tube([[0, 0, 0], [face * .05, .012, 0], [face * .115, .008, 0], [face * .135, -.012, 0]], .0095), tx, Fl + 1.005, z); m('chrome', rbox(.055, .008, .014, .003), tx + face * .012, Fl + 1.05, z, 0, 0, face * .25);
        b('glow', mx + face * .02, Fl + 2.0, z - .2, mx + face * .05, Fl + 2.02, z + .2, NC); }
      const z = (c + e) / 2, x = mx + face * .09; m('amber', lathe([[0, 0], [.031, 0], [.034, .006], [.034, .105], [.026, .122], [.013, .128], [.013, .138], [0, .138]], 28), x, Fl + .842, z - .05); m('black', cyl(.008, .008, .035, 12), x, Fl + .995, z - .05); m('black', rbox(.05, .009, .012, .003), x + face * .015, Fl + 1.012, z - .05); m('white', lathe([[.026, 0], [.030, .004], [.033, .095], [.030, .095], [.027, .008], [0, .008]], 28), x, Fl + .842, z + .06); for (const [i, k] of [[0, 'mint'], [1, 'sheetblue']]) m(k, rbox(.007, .17, .010, .003), x + (i - .5) * .02, Fl + .94, z + .06, 0, (i - .5) * .3, .1); m('towel', rbox(.17, .035, .26, .016, .004, 0, .04), (a + d) / 2 + face * .05, Fl + .86, e - .16, .1); m('towel', rbox(.16, .032, .25, .015, .004, 0, .04), (a + d) / 2 + face * .05, Fl + .893, e - .16, .04); } ;
    van(128, 463, 192, 682, 1); van(1272, 1276, 1336, 1522, -1);
    const [x, z] = U(425, 700); b('trim', ux(362), Fl, uz(594), ux(486), Fl + .04, uz(801)); B.pane(ux(362), Fl + .04, uz(594), ux(362), Fl + 2.05, uz(801)); B.collide(ux(360), Fl, uz(594), ux(364), Fl + 2, uz(801)); m('chrome', rbox(.25, .015, .25, .004), x, Fl + 2.1, z - .5); m('chrome', cyl(.01, .01, .9, 8), x, Fl + 1.65, uz(597)); b('trim', ux(1094), Fl, uz(1133), ux(1338), Fl + .04, uz(1255)); B.pane(ux(1094), Fl + .04, uz(1255), ux(1270), Fl + 2.05, uz(1255)); B.collide(ux(1094), Fl, uz(1253), ux(1270), Fl + 2, uz(1257)); m('chrome', rbox(.25, .015, .25, .004), ux(1290), Fl + 2.1, uz(1190)); }
  // robes, linen cupboard, store room and garage shelving, now that their doors open
  { const Q = ['linen', 'navy', 'sofalight', 'leathergrey', 'coral', 'sheetblue', 'greythrow', 'black'];
    for (const [px, z0, z1] of [[152, 62, 425], [1312, 62, 330]]) { const X = ux(px), c = uz(z0), e = uz(z1); b('trim', X - .2, Fl + 1.95, c, X + .2, Fl + 1.98, e, NC); b('trim', X - .2, Fl, c, X + .2, Fl + .1, e); m('chrome', cyl(.012, .012, e - c, 8), X, Fl + 1.82, (c + e) / 2, 0, PI / 2); for (let z = c + .1; z < e - .1; z += .085) { const h = .7 + rnd() * .4; m(Q[rnd() * 8 | 0], rbox(.38, h, .045, .02, .005), X, Fl + 1.78 - h / 2, z); } col(X - .2, Fl, c, X + .2, Fl + 1.9, e); }
    for (const y of [.35, .75, 1.15, 1.55, 1.95]) { const x0 = ux(862), x1 = ux(890); b('trim', x0, Fl + y, uz(600), x1, Fl + y + .025, uz(814), NC); for (let i = 0; i < 4; i++) m(['towel', 'linen', 'mint', 'sheetblue'][(i + y * 5 | 0) % 4], rbox(.2, .1 + rnd() * .1, .3, .03, .01), (x0 + x1) / 2, Fl + y + .1, uz(628 + i * 52)); } col(ux(862), Fl, uz(600), ux(890), Fl + 2, uz(814));
    for (const y of [.5, 1, 1.5]) { b('trim', gx(742), y, gz(1020), gx(862), y + .03, gz(1048), NC); for (let i = 0; i < 4; i++) m(['steel', 'white', 'navy', 'coral'][(i + y * 2) % 4], rbox(.2, .2, .2, .02), gx(762 + i * 27), y + .14, gz(1034)); } col(gx(742), 0, gz(1020), gx(862), 1.8, gz(1048));
    for (const y of [.25, .85, 1.45]) b('charcoal', gx(108), y, gz(1400), gx(152), y + .03, gz(1700), NC); for (const z of [1400, 1700]) b('charcoal', gx(108), 0, gz(z) - .02, gx(152), 1.9, gz(z) + .02, NC); col(gx(108), 0, gz(1400), gx(152), 1.9, gz(1700));
    { const G = (id, z, y, o = {}, pick = '.') => B.prop(id, pick, gx(131) + (o.dx || 0), y + .03, gz(z), { in: 1, dim: .9, ...o }); G('cardboard_box_01', 1435, .25, { ry: .1, s: .9 }); G('cardboard_box_01', 1500, .25, { ry: 1.7, s: .8 }); G('plastic_crate_01', 1560, .25, { ry: .05 }); G('plastic_crate_01', 1610, .25, { ry: 1.6 }); G('cardboard_box_01', 1662, .25, { ry: 3.1, s: .85 }); G('metal_tool_chest', 1450, .85, { ry: PI / 2, s: .85 }); for (let i = 0; i < 5; i++) G('spray_paint_bottles_02', 1515 + i * 11, .85, { ry: i * 2, dx: (i % 2) * .1 }, 'bottles_02$'); G('cardboard_box_01', 1630, .85, { ry: 1.5, s: .8 }); G('plastic_crate_01', 1680, .85, { ry: .1, s: .9 }); G('cardboard_box_01', 1440, 1.45, { ry: 1.65, s: .75 }); G('wicker_basket_01', 1510, 1.45, { ry: 1.5 }); G('cardboard_box_01', 1590, 1.45, { ry: .1, s: .85 }); G('planter_pot_clay', 1660, 1.45); }
    B.prop('rubber_boots', 'boots_[lr]$', gx(655), 0, gz(1376), { in: 1, ry: -1.5 }); B.prop('football', 'inflated', gx(185), 0, gz(1716), { in: 1 }); }
  { // workbench under a board of tools, a bicycle against the other wall
    const W = gx(684) - .10, z0 = 2.86, z1 = 4.96, zc = (z0 + z1) / 2, xc = W - .31, p = (id, x, y, z, o = {}) => B.prop(id, '.', x, y, z, { in: 1, dim: 1.5, ...o });
    m('lightwood', rbox(.62, .045, z1 - z0, .005), xc, .895, zc); m('lightwood', rbox(.56, .03, z1 - z0 - .12, .004), xc, .22, zc); for (const x of [W - .05, W - .56]) for (const z of [z0 + .07, z1 - .07]) m('charcoal', rbox(.055, .875, .055, .004), x, .4375, z); for (const x of [W - .05, W - .56]) m('charcoal', rbox(.03, .07, z1 - z0 - .14, .003), x, .835, zc); B.collide(W - .62, 0, z0, W, .92, z1);
    m('paling', rbox(.014, .74, 1.86, .003), W - .02, 1.50, zc); for (const z of [zc - .94, zc + .94]) m('charcoal', rbox(.03, .78, .025, .003), W - .02, 1.50, z); const peg = (z, y) => m('galv', cyl(.003, .003, .05, 8), W - .05, y, z, 0, 0, PI / 2);
    for (const [id, z, y, o = {}, h = .2] of [['cross_pein_hammer', -.78, 1.42, {}, .27], ['adjustable_wrench', -.60, 1.44, {}, .22], ['pipe_wrench', -.42, 1.30, {}, .37], ['pliers', -.25, 1.48, {}, .15], ['bolt_cutters_01', .80, 1.16, { s: .72 }, .55]]) { p(id, W - .055, y, zc + z, { ry: PI / 2, ...o }); peg(zc + z, y + h); } p('handsaw_wood', W - .05, 1.54, zc + .26); peg(zc + .12, 1.67); peg(zc + .45, 1.62);
    p('bench_vice_01', W - .40, .918, z1 - .30, { ry: -PI / 2 }); p('metal_toolbox', W - .25, .918, z0 + .34, { ry: PI / 2 }); p('measuring_tape_01', W - .42, .918, zc - .25, { ry: .7 }); p('garden_gloves_01', W - .36, .918, zc + .12, { ry: 1.1 }); p('plastic_container', W - .31, .235, zc - .52, { ry: PI / 2, s: .82 }); p('plastic_jerrycan', W - .30, .235, zc + .28, { ry: .2 }); p('watering_can_metal_01', W - .30, .235, zc + .70, { ry: 1.3 });
    p('tool_cart', W - .42, 0, 2.08, { ry: PI / 2 }); B.collide(W - .80, 0, 1.45, W, .95, 2.72); p('wooden_ladder_02', W - .55, 0, 5.40, {}); B.collide(W - 1.05, 0, 5.10, W, 1.7, 5.72);
    m('white', rbox(.07, .05, 1.2, .01), W - .16, 2.06, zc); m('lamp', rbox(.05, .012, 1.12, .004), W - .16, 2.03, zc);
    const X = gx(76) + .44, Z = 4.32, lean = .10, k = (mat, g) => m(mat, g, X, 0, Z, 0, 0, lean), t = (mat, a, c, r, seg = 2) => k(mat, tube([a, a.map((v, i) => (v + c[i]) / 2), c], r, seg)), RH = [0, .34, 0], BB = [0, .285, .42], ST = [0, .74, .27], HT = [0, .78, .83], HB = [0, .66, .875], FH = [0, .34, 1.02];
    for (const h of [RH, FH]) { for (const [mat, R, r] of [['rubber', .318, .021], ['steel', .295, .010]]) { const g = new THREE.TorusGeometry(R, r, 10, 60); g.rotateY(PI / 2); g.translate(...h); k(mat, g); } const hub = cyl(.018, .018, .07, 14); hub.rotateZ(PI / 2); hub.translate(...h); k('steel', hub); for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * PI, s = i % 2 ? .026 : -.026, w = a + (i % 4 < 2 ? .35 : -.35); t('steel', [s, h[1] + .016 * Math.sin(w), h[2] + .016 * Math.cos(w)], [0, h[1] + .29 * Math.sin(a), h[2] + .29 * Math.cos(a)], .0011, 1); } }
    t('redgloss', BB, ST, .017); t('redgloss', ST, HT, .016); t('redgloss', BB, HB, .019); t('redgloss', HT, HB, .021); for (const s of [-1, 1]) { t('redgloss', [s * .045, .34, 0], [s * .02, .285, .39], .009); t('redgloss', [s * .045, .34, 0], [s * .012, .70, .28], .008); k('redgloss', tube([[s * .035, .62, .89], [s * .05, .52, .925], [s * .05, .34, 1.02]], .011, 12)); }
    t('steel', ST, [0, .90, .215], .013); k('black', shape(rbox(.15, .055, .27, .025, 0, 0, .03), v => { v.x *= v.z > 0 ? 1 - v.z * 5.2 : 1; }).translate(0, .925, .225)); t('black', HT, [0, .93, .79], .014); k('black', tube([[-.30, .97, .73], [-.20, .965, .80], [0, .95, .815], [.20, .965, .80], [.30, .97, .73]], .011, 24)); for (const s of [-1, 1]) { t('rubber', [s * .31, .971, .722], [s * .23, .967, .782], .017); const c = [s * .075, .285 - s * .115, .42 + s * .12]; t('steel', [s * .06, .285, .42], c, .009); k('black', rbox(.09, .018, .07, .004).translate(s * .125, c[1], c[2])); }
    { const g = new THREE.TorusGeometry(.085, .006, 8, 40); g.rotateY(PI / 2); g.translate(.045, .285, .42); k('steel', g); const c = cyl(.082, .082, .003, 40); c.rotateZ(PI / 2); c.translate(.045, .285, .42); k('charcoal', c); const q = cyl(.036, .036, .022, 24); q.rotateZ(PI / 2); q.translate(.045, .34, 0); k('steel', q); t('charcoal', [.047, .372, .0], [.047, .368, .42], .0035); t('charcoal', [.047, .306, .0], [.047, .202, .42], .0035); }
    B.collide(gx(76), 0, Z - .34, X + .18, 1, Z + 1.36); p('tire_pump', gx(76) + .20, 0, Z - .46, { ry: PI / 2 });
  }
  { const x = gx(393), z1 = gz(1897) - .1, z0 = z1 - 3.1, y = C1 - .16; m('steel', rbox(.05, .04, z1 - z0, .004), x, y, (z0 + z1) / 2); m('white', rbox(.30, .15, .42, .03), x, y - .02, z0 - .1); m('lamp', rbox(.16, .012, .20, .005), x, y - .10, z0 - .1); m('black', rbox(.03, .05, .12, .006), x, y - .04, z1 - .3); // roller door opener on its rail
    for (const u of [gx(144) - .05, gx(642) + .05]) { m('galv', rbox(.05, 2.2, .04, .004), u, 1.1, z1 + .02); m('galv', tube([[0, 2.2, z1 + .02], [0, 2.42, z1 - .07], [0, 2.48, z1 - .35], [0, 2.48, z0 + .4]], .02), u, 0, 0); }
    const wx = gx(684) - .02; m('white', rbox(.09, .46, .34, .008), wx - .05, 1.62, gz(1420)); m('charcoal', rbox(.02, .30, .22, .004), wx - .10, 1.62, gz(1420)); m('lightwood', cyl(.012, .012, 1.25, 10), wx - .13, .74, gz(1330), 0, 0, -.12); m('navy', rbox(.10, .05, .34, .012), wx - .22, .14, gz(1330)); m('brownthrow', rbox(.08, .10, .32, .02), wx - .22, .07, gz(1330)); }
  furnishHome(B, b, m, { gx, gz, ux, uz, F2, dogbed });
  // dressing room
  for (const [x0, z0, x1, z1] of [[885, 831, 1280, 888], [824, 890, 884, 1238]]) { const [a, c] = U(x0, z0), [d, e] = U(x1, z1); b('trim', a, Fl, c, d, Fl + .08, e); b('trim', a, Fl + 2.0, c, d, Fl + 2.04, e); const alongX = d - a > e - c, L = alongX ? d - a : e - c; alongX ? m('chrome', cyl(.012, .012, L, 8), (a + d) / 2, Fl + 1.8, (c + e) / 2, 0, 0, PI / 2) : m('chrome', cyl(.012, .012, L, 8), (a + d) / 2, Fl + 1.8, (c + e) / 2, 0, PI / 2); const Q = ['navy', 'linen', 'leathergrey', 'sheetblue', 'black', 'coral', 'sofalight', 'greythrow']; for (let i = 0; i * .075 < L - .15; i++) { const t = .08 + i * .075, h = .75 + rnd() * .35; alongX ? m(Q[(i * 5 + 3) % 8], rbox(.045, h, .4, .02, .005), a + t, Fl + 1.76 - h / 2, (c + e) / 2) : m(Q[(i * 3 + 1) % 8], rbox(.4, h, .045, .02, .005), (a + d) / 2, Fl + 1.76 - h / 2, c + t); } col(a, Fl, c, d, Fl + 2, e); }
}

/** Charlie's round bed: height of the cushion and the soft bolster at distance r from the middle */
const BED = { R: .36, w: .07, h: .065, y: .125, top: .10 };
export const bedHeight = r => { const k = (r - BED.R) / BED.w, rim = Math.abs(k) < 1 ? BED.y + BED.h * Math.sqrt(1 - k * k) : 0; return r > BED.R + BED.w ? 0 : Math.max(rim, r < BED.R ? BED.top : 0); };
function dogbed(B, m, x, z, r) {
  const { R, w, h, y, top } = BED, metres = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
  m('bedpat', metres(new THREE.CylinderGeometry(R + w - .006, R + w - .02, .125, 64, 2, true), 2.52, .125), x, .0635, z, r);
  const g = new THREE.TorusGeometry(R, w, 18, 72); g.scale(1, 1, h / w); m('cream', metres(g, 2.25, .44), x, y, z, r, PI / 2);
  m('cream', metres(lathe([[R - .03, top - .035], [.27, top - .012], [.18, top], [0, top + .004]], 40), 1.9, .4), x, 0, z);
  // the blanket follows the bed: across the cushion, up the bolster, over the top and down the outside
  const a0 = Math.PI - Math.asin((top - y) / h), a1 = .15, s0 = R + w * Math.cos(a0), arc = (a0 - a1) * (w + h) / 2;
  const at = s => { if (s < s0) return [s, top, 0, 1]; const k = Math.min(1, (s - s0) / arc), a = a0 + (a1 - a0) * k, c = Math.cos(a), n = Math.sin(a); return [R + w * c, y + h * n - Math.max(0, s - s0 - arc), c, n]; };
  const b = new THREE.PlaneGeometry(.6, .42, 60, 50), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) - .13, v = p.getY(i) + .02, s = Math.hypot(u, v), t = Math.atan2(v, u), [q, e, nr, ny] = at(s), o = .019 + .0045 * (2 + Math.sin(u * 27 + v * 11) + Math.sin(v * 33 - u * 15)), d = q + nr * o; p.setXYZ(i, Math.cos(t) * d, e + ny * o, -Math.sin(t) * d); }
  b.computeVertexNormals(); m('pinkblanket', metres(b, .6, .42), x, 0, z, r + .5);
  B.beds.push({ x, z });
}

// ---------- outdoors ----------
function outside(B, b, m) {
  const NC = { collide: false }, L = -8.05, R = 6.95, K = -17.2, xa = gx(857), xb = gx(1444), za = -12.95;
  const g = (mat, x0, z0, x1, z1, y = Y, d = 6) => b({ py: mat, d: null }, x0, Y - .5, z0, x1, y, z1, { density: d }); b({ py: 'soil', d: null }, L, Y - .5, K, R, Y - .022, 12.6, { density: 2, collide: false }); // earth under everything, so no joint ever shows the sky
  // back yard: pavers wrap the house, turf runs along the back fence, pebbles edge it
  g('pebbles', L, K, R, K + .55, Y - .005); g('pebbles', L, K, L + .42, -13.3, Y - .006); g('turf', L + .42, K + .55, R - .4, -13.35, Y + .004, 9); g('pebbles', R - .75, -13.35, R, 9, Y - .004);
  g('aggregate', L, -13.35, gx(379) + .1, gz(1245), Y, 9); g('aggregate', gx(379) + .1, -13.35, xa, gz(230), Y, 9); b({ py: 'slateOut', d: 'slateOut' }, xa, Y - .1, za, xb, Y + .03, gz(345), { density: 11 }); g('aggregate', xb, -13.35, R - .75, 9, Y, 7); g('aggregate', xa, -13.35, xb, za, Y);
  for (let x = L + 1.6; x < xa; x += 1.6) b('charcoal', x - .004, Y, -13.35, x + .004, Y + .001, gz(236) + (x < gx(301) ? 9 : 0), NC); for (let z = -11.8; z < 0; z += 1.6) b('charcoal', L, Y, z - .004, gx(301), Y + .001, z + .004, NC);
  // alfresco
  for (const x of [xa, gx(1356)]) b('brick', x, Y, za, x + .84, 2.6, za + .65); b('brick', gx(1387), Y, gz(238), xb, 2.6, gz(345)); b({ ny: 'ceiling', d: 'renderDark' }, xa, 2.6, za, xb, 2.86, gz(345)); b('renderDark', xa, 2.3, za, xb, 2.6, za + .3, NC); b('renderDark', xa, 2.3, za, xa + .3, 2.6, gz(222), NC); b('renderDark', xb - .3, 2.3, za, xb, 2.6, gz(238), NC);
  { const r = new THREE.BufferGeometry(), e = .4, y = 2.86, A = [xa - e, y, za - e], C = [xb + e, y, za - e], E = [xb + e, y, gz(221)], H = [xa - e, y, gz(221)], p = [(xa + xb) / 2 - .9, y + .8, gz(221)], q = [(xa + xb) / 2 + .9, y + .8, gz(221)], T = [A, p, q, A, q, C, C, q, E, H, p, A]; r.setAttribute('position', new THREE.Float32BufferAttribute(T.flat(), 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(T.flatMap(v => [v[0], v[2]]), 2)); r.computeVertexNormals(); m('roof', r); }
  { const x = (xa + xb) / 2 + .5, z = -11.6, y = Y + .03; const seat = (cx, cz, w, d, br, s, arms) => { m('charcoal', rbox(w, .07, d, .006), cx, y + .19, cz); m('sofalight', pad(w - .04, .18, d - .05, { r: .035, crown: .008, wr: .002 }), cx, y + .31, cz); m('sofalight', pad(br ? .19 : w - .05, .40, br ? d - .06 : .19, { r: .045, crown: 0, wr: .002 }), cx + (br ? s * (w / 2 - .12) : 0), y + .56, cz + (br ? 0 : s * (d / 2 - .12)), 0, br ? 0 : s * .10, br ? -s * .10 : 0); for (const a of [-1, 1]) for (const c of [-1, 1]) m('charcoal', rbox(.065, arms ? .52 : .2, .065, .005), cx + a * (w / 2 - .033), y + (arms ? .26 : .1), cz + c * (d / 2 - .033)); if (arms) for (const c of [-1, 1]) br ? m('charcoal', rbox(w, .05, .07, .005), cx, y + .54, cz + c * (d / 2 - .033)) : m('charcoal', rbox(.07, .05, d, .005), cx + c * (w / 2 - .033), y + .54, cz); B.collide(cx - w / 2, y, cz - d / 2, cx + w / 2, y + .4, cz + d / 2); }; seat(x, z - .75, 2.1, .8, 0, -1); seat(x + 1.45, z + .15, .8, 1.4, 1, 1); seat(x - 1.65, z + .1, .82, .88, 1, -1, 1); m('blackgloss', rbox(.95, .03, .6, .008), x - .1, y + .33, z + .15); for (const a of [-1, 1]) for (const c of [-1, 1]) m('black', rbox(.05, .32, .05, .008), x - .1 + a * .43, y + .16, z + .15 + c * .26); B.collide(x - .57, y, z - .15, x + .37, y + .35, z + .45); m('bluefur', pillow(.46, .46, .2), x - .7, y + .55, z - .85, .1, -.3); m('bluefur', pillow(.46, .46, .2), x + .6, y + .55, z - .85, -.2, -.3); B.spots.push({ kind: 'nap', p: [x + .1, y + .41, z - .68], r: 1.1, label: 'Outdoor lounge' }); }
  m('charcoal', lathe([[0, 0], [.16, 0], [.27, .12], [.29, .25], [.25, .36], [.21, .38], [.2, .34], [0, .3]], 40), gx(760), Y, -11.9); B.collide(gx(760) - .24, Y, -12.14, gx(760) + .24, Y + .38, -11.66);
  { const x = gx(210), z = gz(560); m('rubber', shape(rbox(.72, .95, 1.25, .13, 0, 0, .035), v => { const q = Math.sin(v.z * 9 + v.y * 6 + 2 * Math.sin(v.x * 7)) * .5 + Math.sin(v.x * 13 - v.y * 11 + v.z * 5) * .5, k = 1 - (v.y + .47) / 2.4; v.x *= k; v.z *= k; const f = .022 * q + .012 * Math.sin((v.x + v.z) * 40 + 4 * q) * (.5 - v.y); v.x += Math.sign(v.x) * f; v.z += Math.sign(v.z) * f; }), x + .3, Y + .5, z); B.collide(x - .1, Y, z - .6, x + .7, Y + .9, z + .6); m('black', new THREE.SphereGeometry(.27, 24, 18), x + .25, Y + .72, z + 1.25); for (let i = 0; i < 3; i++) m('steel', cyl(.012, .012, .55, 8), x + .25 + .17 * Math.cos(i * 2.1), Y + .27, z + 1.25 + .17 * Math.sin(i * 2.1)); B.collide(x + .02, Y, z + 1, x + .48, Y + .9, z + 1.5); }
  B.prop('garden_hose_wall_mounted_01', '.', gx(301) - .02, .75, gz(1100), { ry: -PI / 2 }); B.prop('planter_pot_clay', '.', gx(255), Y, gz(1180), { s: 1.3 }); B.prop('shrub_03', '_a$', gx(255), Y + .2, gz(1180), { s: 1.5 }); B.prop('planter_pot_clay', '.', gx(275), Y, gz(1150)); B.prop('periwinkle_plant', '01_LOD0', gx(275), Y + .16, gz(1150));
  // fences
  const H = 1.85, fence = (x, z, len, r) => { m('fence', ribbed(len, H), x, Y, z, r); m('fence', rbox(len, .045, .05, .006), x + Math.cos(r) * len / 2, Y + H, z - Math.sin(r) * len / 2, r); for (let i = 0; i <= len / 2.4; i++) m('fence', rbox(.055, H + .02, .055, .006), x + Math.cos(r) * i * 2.4, Y + H / 2, z - Math.sin(r) * i * 2.4, r); };
  fence(L, K, R - L, 0); fence(L, gz(1910), gz(1910) - K, PI / 2); fence(R, K, gz(1910) - K, -PI / 2); fence(L, gz(1890), gx(76) - L, 0); fence(gx(1444), gz(1890), R - gx(1444), 0);
  B.collide(L - .3, Y - 1, K - .3, R + .3, 3, K + .04); B.collide(L - .3, Y - 1, K, L + .04, 3, 13); B.collide(R - .04, Y - 1, K, R + .3, 3, 13); B.collide(L, Y, gz(1890) - .05, gx(76), 3, gz(1890) + .05); B.collide(xb, Y, gz(1890) - .05, R, 3, gz(1890) + .05); B.collide(R + .3, Y - 1, K - 2, 16, 3, 8.3); B.collide(-16, Y - 1, K - 2, L - .3, 3, 8.5); /* the neighbours' own yards */
  // yuccas along the back fence
  for (let i = 0; i < 7; i++) { const x = L + 1 + i * 2.15 + (rnd() - .5) * .5, z = K + .3, h = .25 + rnd() * .75; m('trunk', shape(cyl(.028, .042, h, 12, 6), v => { v.x += .02 * Math.sin(v.y * 7); }), x, Y + h / 2, z); for (const [n, l, u, d] of [[34, .60, 1.25, .5], [30, .52, .55, .9]]) m('leaf2', leaves(n, l, .019, { droop: d, up: u, spread: .8, fold: .5, seg: 8 }), x, Y + h - .02, z); }
  // front garden
  const F = 12.6, fz = gz(1910); g('aggregate', L, fz, gx(660), F, Y, 6); g('aggregate', gx(760), gz(2139), gx(960), F, Y, 8); g('pebbles', gx(660), gz(2000), gx(760), F, Y - .004); g('aggregate', gx(660), fz, gx(700), gz(2140), Y - .002); g('pebbles', gx(960), gz(2075), gx(1040), F, Y - .003); g('turf', gx(1040), gz(2175), R, F, Y + .004, 9); g('pebbles', gx(1040), gz(2075), R, gz(2175), Y - .004); g('aggregate', xb, 9 - .4, R, gz(2075), Y);
  B.collide(L, Y - 1, F + 1.45, R, 3, F + 1.8);
  { const x = gx(715), z = F - .75; b('brick', x - .2, Y - .1, z - .2, x + .2, .98, z + .2, { density: 24 }); m('renderDark', rbox(.46, .06, .46, .008), x, 1.01, z); m('steel', rbox(.30, .075, .014, .004), x, .845, z + .204); m('black', rbox(.235, .022, .010, .002), x, .845, z + .210); // brick pillar with a steel mail slot and the house number
    for (const [dx, on] of [[-.075, 0], [0, 0], [.085, 1]]) for (const [px, py, w, h] of on ? [[0, .11, .05, .012], [.019, .083, .012, .05], [0, .058, .05, .012], [-.019, .03, .012, .05], [0, .006, .05, .012]] : [[0, .058, .012, .116]]) m('white', rbox(w * 1.35, h * 1.35, .008, .002), x + (dx + (on ? px : 0)) * 1.35, .55 + py * 1.35, z + .206); }
  for (const [x, z, s] of [[gx(600), F - 1.1, 1], [gx(640), F - 2, .85], [gx(560), F - 1.9, .7], [gx(690), F - 2.6, .8]]) { m('trunk', cyl(.04, .06, .3, 12), x, Y + .12, z); m('leaf', agave(30, .72 * s, .088 * s), x, Y + .26 * s, z); m('leaf', agave(20, .5 * s, .07 * s), x + .42 * s, Y + .1, z + .28); B.collide(x - .2, Y, z - .2, x + .2, .6, z + .2); }
  for (const [x, z, s, o, h] of [[gx(1205), gz(2165), 1.0, { n: 9, up: 1.5, droop: 1.5, leaf: .40, wid: .017, pairs: 26 }, .22], [gx(1345), gz(2162), .92, { n: 9, up: 1.5, droop: 1.5, leaf: .40, wid: .017, pairs: 26 }, .2], [gx(1370), F - 1.6, 1.1, { n: 22, up: 1.3, droop: 1.9, leaf: .30, wid: .0085, pairs: 34, stiff: .15 }, .42]]) { m('trunk', cyl(.03 + h * .06, .05 + h * .07, h, 14), x, Y + h / 2, z); m('leaf2', palm(s, o), x, Y + h - .02, z); B.collide(x - .15, Y, z - .15, x + .15, 1, z + .15); }
  { const x = gx(1047), z = gz(2167); b('soil', gx(1004), .17, gz(2154), gx(1091), .18, gz(2181), NC); m('leaf', palm(.62, { n: 24, up: 1.35, droop: 1.15, leaf: .20, wid: .008, pairs: 34, stiff: .5, len: .85 }), x, .19, z); }
  b('charcoal', gx(1000), Y, gz(2150), gx(1095), .22, gz(2185));
  street(B, b, m, { L, R, K, F, Y });
  B.stones = [[L, K, R, K + .55], [L, K + .55, L + .42, -13.3], [R - .4, K + .55, R, -13.35], [R - .75, -13.35, R, 2], [gx(960), gz(2145), gx(1040), F], [gx(660), gz(2145), gx(760), F], [gx(1100), gz(2085), R, gz(2175)]];
}
