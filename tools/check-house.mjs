// Finds modelling mistakes that show up as glitches: node tools/check-house.mjs
//   flicker = two faces in the same plane fighting for the same pixels, plants = leaves poking into the house
import { buildHouse, PLAN } from '../src/world/house.js';
const B = buildHouse(),
  { gx, gz } = PLAN,
  planes = new Map();
let bad = 0;
const visible = q => !['ceiling'].includes(q.mat);
B.quads.forEach((q, i) => {
  const a = q.n.findIndex(x => x),
    o = [0, 1, 2].filter(k => k !== a),
    r = o.map(k => {
      const e = [q.o[k], q.o[k] + q.u[k] + q.v[k]];
      return [Math.min(...e), Math.max(...e)];
    });
  const k = a + '|' + q.n[a];
  (planes.get(k) || planes.set(k, []).get(k)).push({ i, at: q.o[a], r, mat: q.mat, a });
});
const seen = {};
for (const [k, list] of planes) {
  list.sort((a, b) => a.at - b.at);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length && list[j].at - list[i].at < 0.0012; j++) {
      const p = list[i],
        q = list[j];
      if (p.mat === q.mat) continue;
      const w = [0, 1].map(c => Math.min(p.r[c][1], q.r[c][1]) - Math.max(p.r[c][0], q.r[c][0]));
      if (w[0] < 0.012 || w[1] < 0.012) continue;
      const key = [k, p.mat, q.mat, p.at.toFixed(3)].join(' ');
      seen[key] ??= { n: 0, area: 0, at: [0, 1].map(c => +(Math.max(p.r[c][0], q.r[c][0]) + w[c] / 2).toFixed(2)) };
      seen[key].n++;
      seen[key].area += w[0] * w[1];
    }
}
for (const k in seen) {
  bad++;
  console.log('flicker', k, 'n', seen[k].n, 'area', seen[k].area.toFixed(3), 'near', seen[k].at.join(','));
}
const rooms = [
    [406, 250, 886, 1345],
    [886, 360, 1417, 2053],
    [329, 624, 406, 1240],
    [694, 1345, 1005, 1995],
  ].map(([a, b, c, d]) => [gx(a), gz(b), gx(c), gz(d)]),
  inR = (x, z) => rooms.some(r => x > r[0] && z > r[1] && x < r[2] && z < r[3]);
B.meshes.forEach((m, i) => {
  if (!/leaf|pampas|plant|bamboo|olive/.test(m.mat)) return;
  const p = m.geo.attributes.position;
  let n = 0;
  for (let k = 0; k < p.count; k++) if (p.getY(k) < 2.7 && inR(p.getX(k), p.getZ(k))) n++;
  if (n && n < p.count) {
    bad++;
    console.log('plant through wall', m.mat, i, n + '/' + p.count, p.getX(0).toFixed(1), p.getZ(0).toFixed(1));
  }
});
console.log(bad ? bad + ' problems' : 'house is clean');
process.exitCode = bad ? 1 : 0;
