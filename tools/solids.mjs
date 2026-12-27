// Finds everything hard that stands in Charlie's way but has no collider yet, and writes it to src/world/solids.js.
//   node tools/solids.mjs [url=http://localhost:5199/]      run it again after moving or adding furniture
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const b = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
const p = await b.newPage();
p.on('pageerror', e => {
  console.error(e);
  process.exit(1);
});
await p.goto((process.argv[2] || 'http://localhost:5199/') + '?test&pr=1&frames=5&nosolids');
await p.waitForFunction('window.READY', { timeout: 60000 });
const { out, log, near } = await p.evaluate(() => {
  const W = G.world,
    V = G.me.p.constructor,
    C = 0.025,
    LO = 0.045,
    HI = 0.33,
    NY = 12,
    out = [],
    log = {},
    st = W.B.stair;
  // cloth he may lie on, things on the ground he walks over, his own things, and whatever moves by itself
  const SOFT =
      /^(waves|mat|mat pile|shag|turf|parkgrass|tree .*|rope|kibble|water|cream|cream pile|pinkblanket|pinkblanket pile|bluefur|bluefur pile|greythrow pile|glow|bulb|pebbles|asphalt|kerb|gallery)$/,
    LEAF = /^(plant|leaf|redleaf|petal|stem|periwinkle|shrub|cane|bark)/;
  const clampI = (v, n) => Math.max(0, Math.min(n - 1, v));
  // the treads and the plinth have their own
  const onStair = (x, z) => x > st.x0 - 0.15 && x < st.x1 + 0.15 && z > st.ze - 0.15 && z < st.zs + 1.1;
  const skip = new Set([G.charlie.scene, G.charlie.group, W.doors.group, G.ball, ...G.treats].filter(Boolean)),
    tris = [];
  for (const D of W.doors.list) if (!D.want) W.doors.toggle(D, new V(D.mid.x + 3, D.mid.y, D.mid.z + 3), 0);
  for (let i = 0; i < 200; i++) W.doors.update(1 / 30, [[99, 99]], 0, 0.085, () => {}); // every room open
  G.scene.updateMatrixWorld(true);
  G.scene.traverse(o => {
    if (!o.isMesh || !o.name || SOFT.test(o.name) || o.geometry.isInstancedBufferGeometry) return;
    for (let q = o; q; q = q.parent) if (skip.has(q)) return;
    tris.push(o);
  });
  const DRAPED = /throw|redcloth|headcloth|creamcloth|greycotton|sheetblue|bedpat|scallop|towel/,
    napSpots = W.B.spots.filter(q => q.kind === 'nap');
  for (const [fl, seat] of [
    [0, 0],
    [3, 0],
    [0, 1],
    [3, 1],
  ]) {
    // the floors, then the sofas and beds one can jump on to
    const X0 = -7.6,
      X1 = 7,
      Z0 = fl ? -10.6 : -16.6,
      Z1 = fl ? 7.5 : 13,
      nx = Math.ceil((X1 - X0) / C),
      nz = Math.ceil((Z1 - Z0) / C),
      n = nx * nz,
      gr = new Float32Array(n),
      hard = new Uint16Array(n),
      leaf = new Uint16Array(n),
      who = new Uint8Array(n),
      names = [''],
      t = new V();
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) gr[j * nx + i] = W.ground(X0 + (i + 0.5) * C, Z0 + (j + 0.5) * C, fl, 0, 0.2);
    const low = gr.slice();
    if (seat)
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++)
          gr[j * nx + i] = W.ground(X0 + (i + 0.5) * C, Z0 + (j + 0.5) * C, fl + 0.7, 0, 0.2);
    // where he can get to at all
    const reach = new Uint8Array(n),
      q = fl ? [[0.3, 2, 3]] : [[0.8, 4.7, 0]],
      seen = new Set();
    while (q.length) {
      const [x, z, y] = q.pop(),
        k = Math.round(x * 20) + ',' + Math.round(z * 20);
      if (seen.has(k)) continue;
      seen.add(k);
      const ci = Math.floor((x - X0) / C),
        cj = Math.floor((z - Z0) / C);
      for (let a = -8; a <= 8; a++)
        for (let e = -8; e <= 8; e++) {
          const i = ci + a,
            j = cj + e;
          if (i >= 0 && j >= 0 && i < nx && j < nz) reach[j * nx + i] = 1;
        }
      for (const [a, e] of [
        [0.05, 0],
        [-0.05, 0],
        [0, 0.05],
        [0, -0.05],
      ]) {
        const X = x + a,
          Z = z + e;
        if (X < X0 || X > X1 || Z < Z0 || Z > Z1) continue;
        const g = W.ground(X, Z, y + 0.001);
        if (g < y - 0.4 || (fl ? g < 2.8 : g > 0.5)) continue;
        t.set(X, 0, Z);
        W.collide(t, Math.max(g, y), 0.08);
        if (Math.hypot(t.x - X, t.z - Z) > 0.02) continue;
        q.push([X, Z, g]);
      }
    }
    if (seat)
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i,
            x = X0 + (i + 0.5) * C,
            z = Z0 + (j + 0.5) * C;
          reach[k] =
            gr[k] - low[k] > 0.2 &&
            napSpots.some(q => q.p[1] > 2.9 === !!fl && Math.hypot(q.p[0] - x, q.p[2] - z) < 1.7)
              ? 1
              : 0;
        }
    const A = new V(),
      B = new V(),
      D = new V();
    for (const o of tris) {
      if (seat && DRAPED.test(o.name)) continue;
      const P = o.geometry.attributes.position,
        ix = o.geometry.index?.array,
        m = ix ? ix.length : P.count,
        isLeaf = LEAF.test(o.name),
        to = isLeaf ? leaf : hard;
      let id = names.indexOf(o.name);
      if (id < 0) id = names.push(o.name) - 1;
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        const M = o.matrixWorld.clone();
        if (o.isInstancedMesh) {
          const L = M.clone();
          o.getMatrixAt(k, L);
          M.multiply(L);
        }
        for (let f = 0; f < m; f += 3) {
          const g = v => (ix ? ix[f + v] : f + v);
          A.fromBufferAttribute(P, g(0)).applyMatrix4(M);
          B.fromBufferAttribute(P, g(1)).applyMatrix4(M);
          D.fromBufferAttribute(P, g(2)).applyMatrix4(M);
          if (Math.max(A.y, B.y, D.y) < fl - 0.1 || Math.min(A.y, B.y, D.y) > fl + (seat ? 1.2 : 0.45)) continue;
          if (
            Math.max(A.x, B.x, D.x) < X0 ||
            Math.min(A.x, B.x, D.x) > X1 ||
            Math.max(A.z, B.z, D.z) < Z0 ||
            Math.min(A.z, B.z, D.z) > Z1
          )
            continue;
          const s = Math.min(1200, Math.ceil(Math.max(A.distanceTo(B), A.distanceTo(D), B.distanceTo(D)) / 0.02));
          for (let a = 0; a <= s; a++)
            for (let e = 0; e <= s - a; e++) {
              const u = a / s,
                v = e / s,
                i = Math.floor((A.x + (B.x - A.x) * u + (D.x - A.x) * v - X0) / C),
                j = Math.floor((A.z + (B.z - A.z) * u + (D.z - A.z) * v - Z0) / C);
              if (
                i < 0 ||
                j < 0 ||
                i >= nx ||
                j >= nz ||
                !reach[j * nx + i] ||
                (o.name === 'timber' && onStair(X0 + i * C, Z0 + j * C))
              )
                continue;
              const y = A.y + (B.y - A.y) * u + (D.y - A.y) * v - gr[j * nx + i];
              if (y < LO || y >= HI) continue;
              to[j * nx + i] |= 1 << Math.floor(((y - LO) / (HI - LO)) * NY);
              if (!isLeaf) who[j * nx + i] = id;
            }
        }
      }
    }
    const bits = v => {
        let c = 0;
        for (; v; v &= v - 1) c++;
        return c;
      },
      h = (HI - LO) / NY,
      thick = new Uint8Array(n),
      cell = new Uint8Array(n),
      lo = new Float32Array(n),
      hi = new Float32Array(n);
    for (let j = 4; j < nz - 4; j++)
      for (let i = 4; i < nx - 4; i++) {
        let c = 0;
        for (let a = -4; a <= 4; a++) for (let e = -4; e <= 4; e++) c += bits(leaf[(j + a) * nx + i + e]);
        if (c > 81 * 1.9) thick[j * nx + i] = 1;
      }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        let v = hard[k];
        if (thick[k]) v = 0xfff;
        else if (bits(leaf[k]) >= 6) v |= leaf[k];
        if (!v) continue; // a leaf or two brushes past him; a bush does not
        const x = X0 + (i + 0.5) * C,
          z = Z0 + (j + 0.5) * C,
          y0 = LO + h * Math.log2(v & -v),
          y1 = LO + h * (Math.floor(Math.log2(v)) + 1),
          g = gr[k];
        if (y1 < 0.1) continue;
        {
          let top = -9;
          for (let a = -4; a <= 4; a++)
            for (let e = -4; e <= 4; e++) {
              const o = gr[clampI(j + a, nz) * nx + clampI(i + e, nx)];
              if (o < g + 0.2) top = Math.max(top, o);
            }
          if (g + y1 < top + 0.1) continue;
        } // a sill or track between two floors is a step, not a wall
        if (
          W.B.beds.some(q => !fl && Math.hypot(q.x - x, q.z - z) < 0.5) ||
          W.B.spots.some(
            q => (q.kind === 'eat' || q.kind === 'drink') && !fl && Math.hypot(q.p[0] - x, q.p[2] - z) < 0.2,
          )
        )
          continue;
        if (
          W.B.colliders.some(
            c =>
              c.tag !== 'solid' &&
              x > c.x0 - 0.006 &&
              x < c.x1 + 0.006 &&
              z > c.z0 - 0.006 &&
              z < c.z1 + 0.006 &&
              c.y1 > g + 0.236 &&
              c.y0 < g + Math.max(y0, 0.05) + 0.03,
          )
        )
          continue;
        cell[k] = 1 + (y0 < 0.13 ? 0 : y0 < 0.255 ? 1 : 2) * 2 + (y1 < 0.17 ? 0 : 1);
        lo[k] = g + (y0 < 0.13 ? 0 : y0);
        hi[k] = g + y1;
      }
    // join cells into boxes
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const c = cell[j * nx + i];
        if (!c) continue;
        let w = 1,
          d = 1;
        while (i + w < nx && cell[j * nx + i + w] === c) w++;
        for (; j + d < nz; d++) {
          let ok = 1;
          for (let a = 0; a < w; a++)
            if (cell[(j + d) * nx + i + a] !== c) {
              ok = 0;
              break;
            }
          if (!ok) break;
        }
        let y0 = 9,
          y1 = -9;
        const wn = {};
        for (let e = 0; e < d; e++)
          for (let a = 0; a < w; a++) {
            const k = (j + e) * nx + i + a;
            y0 = Math.min(y0, lo[k]);
            y1 = Math.max(y1, hi[k]);
            cell[k] = 0;
            wn[names[who[k]] || 'leaves'] = 1;
          }
        out.push([X0 + i * C, y0, Z0 + j * C, X0 + (i + w) * C, y1, Z0 + (j + d) * C].map(v => Math.round(v * 1000)));
        for (const k in wn)
          (log[(fl ? 'up ' : '') + (seat ? 'seat ' : '') + k] ??= []).push(
            [(X0 + i * C).toFixed(1), (Z0 + j * C).toFixed(1)].join(),
          );
      }
  }
  // where anything visible is, in 8 cm cells, so that the camera can keep out of cushions and bedding: see near() in
  // world.js
  const c = 0.08,
    NX = 183,
    NZ = 370,
    NH = 33,
    bin = new Uint8Array(Math.ceil((NX * NZ * NH * 2) / 8)),
    a = new V(),
    b2 = new V(),
    d = new V();
  G.scene.traverse(o => {
    if (
      !o.isMesh ||
      !o.name ||
      o.geometry.isInstancedBufferGeometry ||
      /^(turf|parkgrass|tree|asphalt|kerb|pebbles|kibble|water|glow|bulb|mat|waves|shag)/.test(o.name)
    )
      return;
    for (let q = o; q; q = q.parent) if (skip.has(q)) return;
    const P = o.geometry.attributes.position,
      ix = o.geometry.index?.array,
      m = ix ? ix.length : P.count;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      const M = o.matrixWorld.clone();
      if (o.isInstancedMesh) {
        const L = M.clone();
        o.getMatrixAt(k, L);
        M.multiply(L);
      }
      for (let f = 0; f < m; f += 3) {
        const g = v => (ix ? ix[f + v] : f + v);
        a.fromBufferAttribute(P, g(0)).applyMatrix4(M);
        b2.fromBufferAttribute(P, g(1)).applyMatrix4(M);
        d.fromBufferAttribute(P, g(2)).applyMatrix4(M);
        if (
          Math.max(a.x, b2.x, d.x) < -7.6 ||
          Math.min(a.x, b2.x, d.x) > 7 ||
          Math.max(a.z, b2.z, d.z) < -16.6 ||
          Math.min(a.z, b2.z, d.z) > 13
        )
          continue;
        const s = Math.min(500, Math.ceil(Math.max(a.distanceTo(b2), a.distanceTo(d), b2.distanceTo(d)) / 0.06));
        for (let i = 0; i <= s; i++)
          for (let j = 0; j <= s - i; j++) {
            const u = i / s,
              v = j / s,
              y = a.y + (b2.y - a.y) * u + (d.y - a.y) * v,
              up = y > 2.8 ? 1 : 0,
              h = Math.floor((y - up * 3 - 0.04) / c);
            if (h < 0 || h >= NH) continue;
            const X = Math.floor((a.x + (b2.x - a.x) * u + (d.x - a.x) * v + 7.6) / c),
              Z = Math.floor((a.z + (b2.z - a.z) * u + (d.z - a.z) * v + 16.6) / c);
            if (X < 0 || Z < 0 || X >= NX || Z >= NZ) continue;
            const n = ((up * NZ + Z) * NX + X) * NH + h;
            bin[n >> 3] |= 1 << (n & 7);
          }
      }
    }
  });
  let str = '';
  for (let i = 0; i < bin.length; i += 8192) str += String.fromCharCode(...bin.subarray(i, i + 8192));
  return { out, log, near: btoa(str) };
});
await b.close();
fs.writeFileSync(
  new URL('../src/world/solids.js', import.meta.url),
  `// Made by tools/solids.mjs from the finished house: small hard things without a collider of their own.\n// x0, y0, z0, x1, y1, z1 in millimetres\nexport default ${JSON.stringify(out)};\n`,
);
fs.writeFileSync(new URL('../public/bake/near.bin', import.meta.url), Buffer.from(near, 'base64'));
console.log(out.length, 'boxes');
for (const [k, v] of Object.entries(log).sort((a, b) => b[1].length - a[1].length))
  console.log(k.padEnd(28), v.length, [...new Set(v)].slice(0, 9).join('  '));
