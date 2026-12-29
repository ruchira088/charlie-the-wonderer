// Turns the house, the trees, the doors and Charlie into plain files for the Mac app in godot/.
//   node tools/godot/export.mjs            everything
//   node tools/godot/export.mjs charlie    only Charlie (after a new coat)
// The browser game's own code builds it all, so both games always show the same house and the same dog.
import { visitors } from '../../src/world/visitors.js';
import { effects, response } from '../../src/world/life.js';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

// the game's modules expect a browser; these stand-ins are all they need to build geometry
globalThis.location = { search: '?full' };
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = () => {};

const OUT = 'godot/assets',
  only = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

/** one binary file plus a table of what lies where */
class Pack {
  chunks = [];
  size = 0;
  put(array) {
    const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength),
      pad = (16 - (b.length % 16)) % 16,
      at = this.size;
    this.chunks.push(b, Buffer.alloc(pad));
    this.size += b.length + pad;
    return [at, b.length];
  }
  save(name, meta) {
    const f = fs.openSync(`${OUT}/${name}.bin`, 'w');
    for (const c of this.chunks) if (c.length) fs.writeSync(f, c);
    fs.closeSync(f);
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(meta));
    console.log(name, (this.size / 1e6).toFixed(1) + ' MB');
  }
}
/** Godot's front faces turn the other way */
const flip = ix => {
  const o = new Uint32Array(ix.length);
  for (let i = 0; i < ix.length; i += 3) {
    o[i] = ix[i];
    o[i + 1] = ix[i + 2];
    o[i + 2] = ix[i + 1];
  }
  return o;
};
const f32 = a => (a instanceof Float32Array ? a : new Float32Array(a)),
  indexOf = g => g.index?.array ?? Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
const geometry = (pack, g) => ({
  p: pack.put(f32(g.attributes.position.array)),
  n: pack.put(f32(g.attributes.normal.array)),
  ...(g.attributes.uv && { uv: pack.put(f32(g.attributes.uv.array)) }),
  i: pack.put(flip(indexOf(g))),
});

if (!only || only === 'charlie') await exportCharlie();
if (!only || only === 'world') await exportWorld();

// ---------------------------------------------------------------- the house
/** Where one wall runs into another, the last texels of its light are buried inside it and black, which shows as a hair
 * line along the join. They take the light of the nearest texel that is out in the open. */
function clearEdges(buf, rects, W) {
  const a = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2),
    value = h => (h >> 10 ? 2 ** ((h >> 10) - 15) * (1 + (h & 1023) / 1024) : (h & 1023) * 2 ** -24),
    lum = i => value(a[i]) + 2 * value(a[i + 1]) + value(a[i + 2]);
  const edge = (start, along, n, inward, depth) => {
    if (depth < 8) return;
    for (let k = -1; k <= n; k++) {
      const at = i => (start + along * k + inward * i) * 4;
      let d = -1; // -1 is the border that repeats the edge
      while (d < 3 && lum(at(d)) < 0.3 * lum(at(4))) d++;
      for (let i = -1; i < d; i++) a.copyWithin(at(i), at(d), at(d) + 4);
    }
  };
  for (const r of rects) {
    const o = r.y * W + r.x;
    edge(o, W, r.h, 1, r.w);
    edge(o + r.w - 1, W, r.h, -1, r.w);
    edge(o, 1, r.w, W, r.h);
    edge(o + (r.h - 1) * W, 1, r.w, -W, r.h);
  }
  return buf;
}

async function exportWorld() {
  const { buildHouse, PLAN } = await import('../../src/world/house.js'),
    { MATS, ROUGH } = await import('../../src/world/materials.js'),
    { packAtlas, PROBE, SUN } = await import('../../src/world/atlas.js'),
    { Doors } = await import('../../src/world/doors.js'),
    { stones, trees } = await import('../../src/world/props.js'),
    { TREE } = await import('../../src/world/trees.js'),
    { default: SOLIDS } = await import('../../src/world/solids.js'),
    { OUT: OUTSIDE, SOLID, ROOMS } = await import('../../src/world/world.js');
  const bake = 'godot/data/bake',
    lm = JSON.parse(fs.readFileSync(`${bake}/meta.json`)),
    B = buildHouse(),
    W = lm.W ?? 2048,
    { rects, H } = packAtlas(B.quads, lm.W ? 2 : 1, W);
  if (lm.quads !== B.quads.length || lm.H !== H)
    throw new Error('The baked light is out of date: node tools/bake.mjs 1 2 godot/data/bake');
  const pack = new Pack(),
    surfaces = [];

  // light at a point, from the baked probes (same sums as world.js)
  const probes = new Float32Array(fs.readFileSync(`${bake}/probes.bin`).buffer.slice(0));
  const ambient = (p, out) => {
    const { x0, z0, step, nx, nz, ys } = PROBE,
      acc = new Float64Array(18),
      fx = (p.x - x0) / step,
      fz = (p.z - z0) / step,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      fl = p.y > 2.4 ? 2 : 0,
      ty = Math.min(1, Math.max(0, (p.y - ys[fl]) / (ys[fl + 1] - ys[fl])));
    let w0 = 0;
    for (let r = 0; r < 2 && w0 < 0.02; r++)
      for (let j = -r; j < 2 + r; j++)
        for (let i = -r; i < 2 + r; i++)
          for (let k = 0; k < 2; k++) {
            const X = ix + i,
              Z = iz + j;
            if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue;
            const o = (X + nx * (Z + nz * (fl + k))) * 19;
            if (!probes[o + 18]) continue;
            const w = Math.max(0.001, 1 - Math.abs(fx - X)) * Math.max(0.001, 1 - Math.abs(fz - Z)) * (k ? ty : 1 - ty);
            w0 += w;
            for (let c = 0; c < 18; c++) acc[c] += probes[o + c] * w;
          }
    if (w0 > 0) for (let a = 0; a < 6; a++) out[a].set(acc[a * 3] / w0, acc[a * 3 + 1] / w0, acc[a * 3 + 2] / w0);
    return w0 > 0;
  };

  // flat faces, by material and part of the house
  const zoneOf = c =>
    c[1] > 2.9 ? (c[2] < -2 ? 'ub' : 'uf') : c[2] < -9.2 || c[2] > 7.1 || c[0] < -8 ? 'out' : c[2] < -3 ? 'b' : 'f';
  const by = {};
  B.quads.forEach((q, i) => {
    const c = q.o.map((v, k) => v + (q.u[k] + q.v[k]) / 2);
    (by[q.mat + '|' + zoneOf(c)] ??= []).push(i);
  });
  for (const key in by) {
    const [name, zone] = key.split('|'),
      n = by[key].length,
      P = new Float32Array(n * 12),
      N = new Float32Array(n * 12),
      UV = new Float32Array(n * 8),
      L = new Float32Array(n * 8),
      I = new Uint32Array(n * 6),
      s = MATS[name].s;
    by[key].forEach((qi, k) => {
      const q = B.quads[qi],
        r = rects[qi],
        ax = q.n[0] ? [2, 1] : q.n[1] ? [0, 2] : [0, 1],
        sg = q.n[0] ? -q.n[0] : q.n[2] || 1,
        wide = Math.hypot(...q.u),
        tall = Math.hypot(...q.v);
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].forEach(([a, b], j) => {
        const p = q.o.map((x, c) => x + q.u[c] * a + q.v[c] * b);
        P.set(p, (k * 4 + j) * 3);
        N.set(q.n, (k * 4 + j) * 3);
        let u = (p[ax[0]] / s) * sg,
          v = q.shadeTop !== undefined ? (p[1] - q.shadeTop) / s : (q.n[1] ? -p[ax[1]] : p[ax[1]]) / s;
        if (/timber|wenge/.test(name)) {
          const lu = (a * wide) / s,
            lv = (b * tall) / s,
            [x, y] = wide >= tall ? [lu, lv] : [lv, lu];
          u = x + qi * 0.37;
          v = y + qi * 0.61;
        }
        if (name === 'art') {
          u = a * 0.5 + (qi % 2) * 0.5;
          v = b;
        }
        UV.set([u, v], (k * 4 + j) * 2);
        L.set([(r.x + a * r.w) / W, (r.y + b * r.h) / H], (k * 4 + j) * 2);
      });
      I.set(
        [0, 2, 1, 0, 3, 2].map(x => x + k * 4),
        k * 6,
      );
    });
    surfaces.push({
      mat: name,
      zone,
      p: pack.put(P),
      n: pack.put(N),
      uv: pack.put(UV),
      l: pack.put(L),
      i: pack.put(I),
    });
  }

  // curved pieces carry their light in every corner; the first three numbers are light, the fourth is sun
  const half = new Uint16Array(fs.readFileSync(`${bake}/verts.bin`).buffer.slice(0)),
    groups = {},
    cloth = [];
  let off = 0;
  for (const m of B.meshes) {
    m.off = off;
    off += m.geo.attributes.position.count;
    m.geo.computeBoundingBox();
    const c = m.geo.boundingBox.getCenter(new THREE.Vector3());
    (groups[m.mat + '|' + zoneOf(c.toArray())] ??= []).push(m);
    if (m.geo.userData.cloth) {
      const p = m.geo.attributes.position;
      for (let i = 0; i < p.count; i++) cloth.push(p.getX(i), p.getY(i), p.getZ(i));
    }
  }
  for (const key in groups) {
    const [name, zone] = key.split('|'),
      list = groups[key],
      nv = list.reduce((a, m) => a + m.geo.attributes.position.count, 0),
      P = new Float32Array(nv * 3),
      N = new Float32Array(nv * 3),
      UV = new Float32Array(nv * 2),
      K = new Float32Array(nv * 4),
      I = [],
      s = MATS[name].s;
    let o = 0;
    for (const m of list) {
      const a = m.geo.attributes,
        n = a.position.count,
        ix = indexOf(m.geo);
      P.set(a.position.array, o * 3);
      N.set(a.normal.array, o * 3);
      if (a.uv) for (let i = 0; i < n * 2; i++) UV[o * 2 + i] = a.uv.array[i] / s;
      for (let i = 0; i < n * 4; i++) K[o * 4 + i] = THREE.DataUtils.fromHalfFloat(half[m.off * 4 + i]);
      for (let i = 0; i < ix.length; i++) I.push(ix[i] + o);
      o += n;
    }
    // Three.js uploads pictures bottom-up. Godot reads them top-down, including the full gallery atlas.
    if (name === 'gallery' || name === 'monitor') {
      for (let i = 1; i < UV.length; i += 2) UV[i] = 1 - UV[i];
    }
    surfaces.push({
      mat: name,
      zone,
      p: pack.put(P),
      n: pack.put(N),
      uv: pack.put(UV),
      b: pack.put(K),
      i: pack.put(flip(I)),
    });
  }

  // glass panes
  const panes = [];
  for (const g of B.glass) {
    const Q = (a, b, c, d) => panes.push(...a, ...b, ...c, ...a, ...c, ...d);
    if (g.stair) {
      const [x, y0, z0, , y1, z1] = g.stair;
      Q([x, y0, z0], [x, y1, z1], [x, y1 + 0.92, z1], [x, y0 + 0.92, z0]);
    } else {
      const [x0, y0, z0, x1, y1, z1] = g.b;
      Q([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]);
    }
  }

  // doors: the browser class builds the leaves, the app moves them
  const six = () => Array.from({ length: 6 }, () => new THREE.Vector3()),
    flat = A => A.flatMap(v => v.toArray()),
    cols = B.colliders.slice(),
    stub = { add() {} },
    D = new Doors(B.doors, stub, () => new THREE.Texture(), cols, ambient);
  const doors = D.list.map(d => {
    const n = d.X ? [0, 1] : [1, 0],
      A = [-1, 1].map(s => {
        const a = six();
        const ok = ambient(new THREE.Vector3(d.mid.x + n[0] * s * 0.55, d.fl + 1, d.mid.z + n[1] * s * 0.55), a);
        return ok ? flat(a) : null;
      });
    return {
      type: d.type,
      ext: !!d.ext || d.type === 'slide',
      X: d.X,
      c: d.c,
      a: d.a,
      b: d.b,
      y0: d.y0,
      y1: d.y1,
      fl: d.fl,
      name: d.name,
      open: d.open ? 1 : 0,
      park: d.park ?? 0,
      side: d.side ?? 1,
      max: d.max ? [d.max[-1], d.max[1]] : [0, 0],
      W: d.W,
      light: A,
      leaves: d.leaves.map(l => ({ th: l.th, y0: l.y0, y1: l.y1 })),
      parts: d.parts.map(p => ({
        L: p.L ?? 0,
        base: p.base ?? 0,
        i: p.i ?? 0,
        h: p.h ?? 0,
        at: p.g.position.toArray(),
        meshes: p.g.children.map(m => ({ mat: m.material.name || 'glass', ...geometry(pack, m.geometry) })),
      })),
    };
  });

  // stones, trees and hedges as instances: rows of a 3x4 matrix, a colour, and light from above, below and the sides
  const instanced = im => {
    const n = im.count,
      M = new Float32Array(n * 12),
      C = new Float32Array(n * 4).fill(1),
      e = im.instanceMatrix.array,
      A = im.geometry.attributes,
      U = new Float32Array(9);
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) M[i * 12 + r * 4 + c] = e[i * 16 + c * 4 + r];
      if (im.instanceColor) C.set(im.instanceColor.array.slice(i * 3, i * 3 + 3), i * 4);
      ['iUp', 'iDn', 'iSd'].forEach((k, j) => {
        for (let c = 0; c < 3; c++) U[j * 3 + c] += A[k].array[i * A[k].itemSize + c] / n;
      });
    }
    const g = im.geometry;
    return {
      name: im.name,
      count: n,
      m: pack.put(M),
      c: pack.put(C),
      light: [...U],
      shadow: im.castShadow,
      ...geometry(pack, g),
      ...(g.attributes.color && { vc: pack.put(f32(g.attributes.color.array)) }),
    };
  };
  const wood = trees(B.trees, stub, k => ({ name: k }), ambient, () => 30, null).map(im => ({
    ...instanced(im),
    kind: im.name.slice(5),
    tex: im.material.map.name,
    col: im.material.color.toArray(),
    leaf: im.material.side === THREE.DoubleSide,
  }));
  const pebbles = stones(B.stones, PLAN.yard, ambient, () => 30, stub, null, 26000).map(instanced);
  const props = B.props.map(p => {
    const A = six();
    ambient(new THREE.Vector3(p.x, p.y + 0.15, p.z), A);
    const k = p.dim ?? 1;
    return { ...p, light: flat(A).map(v => v * k) };
  });

  // the ground near the horizon, as world.js measures it, is worked out by the sky shader in the app
  const { gx, gz, ux, uz } = PLAN;
  const plan = Object.fromEntries(
    Object.entries({ gx, gz, ux, uz }).map(([k, f]) => [k, [f(1) - f(0), f(0)]]), // straight lines: slope and start
  );
  const solid = new Float32Array((cols.length + SOLIDS.length) * 7);
  // tags: 0 plain, 1 stair, 2 solid (measured), 3 rail, 4 bed edge or anything else named
  const TAG = { undefined: 0, stair: 1, solid: 2, rail: 3 };
  cols.forEach((c, i) => solid.set([c.x0, c.y0, c.z0, c.x1, c.y1, c.z1, TAG[c.tag] ?? 4], i * 7));
  SOLIDS.forEach((s, i) => solid.set([...s.map(v => v / 1000), 2], (cols.length + i) * 7));

  // the sky: how far to turn it so its sun stands where the baked sun is, and the colour of its hazy horizon
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'),
    sky = new HDRLoader().parse(new Uint8Array(fs.readFileSync('public/tex/sky.hdr')).buffer),
    F = THREE.DataUtils.fromHalfFloat,
    hz = [0, 0, 0];
  let best = 0,
    at = 0,
    hn = 0;
  for (let i = 0; i < sky.width * sky.height; i++) {
    const v = F(sky.data[i * 4]) + F(sky.data[i * 4 + 1]);
    if (v > best) {
      best = v;
      at = i;
    }
  }
  for (let y = (sky.height * 0.455) | 0; y < sky.height * 0.49; y += 2)
    for (let x = 0; x < sky.width; x += 8) {
      for (let c = 0; c < 3; c++) hz[c] += Math.min(F(sky.data[(y * sky.width + x) * 4 + c]), 3);
      hn++;
    }
  const l0 = (hz[0] + hz[1] * 2 + hz[2]) / hn / 4,
    horizon = hz.map((v, c) => ((v / hn) * 0.45 + l0 * 0.55) * [0.97, 1.01, 1.08][c] * 1.12),
    spin = ((at % sky.width) + 0.5) / sky.width - 0.5 - Math.atan2(SUN.dir[2], SUN.dir[0]) / (Math.PI * 2);

  pack.save('world', {
    visitors: Object.fromEntries(
      Object.entries(visitors()).map(([key, g]) => [
        key,
        { ...geometry(pack, g), vc: pack.put(g.attributes.color.array) },
      ]),
    ),
    effects,
    responses: Object.fromEntries(Object.entries(MATS).map(([n, d]) => [n, response(n, d)])),
    sky: { spin, horizon },
    surfaces,
    panes: pack.put(new Float32Array(panes)),
    cloth: pack.put(new Float32Array(cloth)),
    colliders: pack.put(solid),
    doors,
    trees: wood,
    stones: pebbles,
    props,
    spots: B.spots,
    beds: B.beds,
    stair: B.stair,
    lights: B.lights,
    rooms: ROOMS,
    plan,
    probe: PROBE,
    sun: SUN,
    lightmap: [W, H],
    treeHeights: Object.fromEntries(Object.entries(TREE).map(([k, t]) => [k, t.h])),
    mats: Object.fromEntries(
      Object.entries(MATS).map(([k, m]) => [
        k,
        { ...m, out: OUTSIDE.has(k), solid: SOLID.has(k), rmap: ROUGH.has(m.tex) },
      ]),
    ),
  });
  fs.copyFileSync(`${bake}/probes.bin`, `${OUT}/probes.bin`);
  fs.writeFileSync(`${OUT}/lightmap.bin`, clearEdges(fs.readFileSync(`${bake}/lightmap.bin`), rects, W));
  fs.copyFileSync('public/bake/near.bin', `${OUT}/near.bin`); // what the camera must not look out of
  // pictures and scans; family photos in the frames are already soft blocks of colour in public/
  for (const d of ['tex', 'props'])
    fs.cpSync(`public/${d}`, `${OUT}/${d}`, { recursive: true, filter: f => !path.basename(f).startsWith('.') });
}

// ---------------------------------------------------------------- Charlie
async function exportCharlie() {
  const { Charlie } = await import('../../src/charlie/charlie.js'),
    { makeOutfits } = await import('../../src/charlie/outfit.js'),
    { BONES } = await import('../../src/charlie/rig.js');
  const dir = 'godot/data/charlie',
    meta = JSON.parse(fs.readFileSync(`${dir}/charlie.json`)),
    raw = fs.readFileSync(`${dir}/charlie.bin`),
    bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    get = k => {
      const p = meta.parts[k];
      return new globalThis[p.type](bin, p.offset, p.length);
    };
  const small = { ...meta, strands: 64, full: 64 }, // the class only has to build the body; the coat is packed below
    c = new Charlie({ meta: small, get }),
    before = new Set(c.scene.children);
  const dress = makeOutfits(c);
  dress(1);
  const coat = c.scene.children.find(o => !before.has(o)),
    pack = new Pack();

  // everything rigid: a list of nodes that hang from bones or from each other
  const nodes = [],
    names = new Map([
      [c.nose, 'nose'],
      [c.lip, 'lip'],
      [c.tongue, 'tongue'],
      [c.collar, 'collar'],
      [c.tag, 'tag'],
    ]);
  c.eyes.forEach((e, i) => {
    const s = i ? 'R' : 'L';
    names.set(e.g, 'eye' + s).set(e.ball, 'ball' + s).set(e.up, 'up' + s).set(e.lo, 'lo' + s);
    names.set(e.up.children[0], 'lid').set(e.lo.children[0], 'lid');
  });
  c.collar.children.forEach((m, i) => m.isMesh && names.set(m, ['strap', 'metal'][i]));
  c.tag.children.forEach((m, i) => names.set(m, ['metal', 'metal', 'brass', 'brass'][i]));
  const walk = (o, parent) => {
    const id = nodes.length;
    nodes.push({
      name: names.get(o),
      parent,
      pos: o.position.toArray(),
      rot: o.quaternion.toArray(),
      scale: o.scale.toArray(),
      ...(o.isMesh && geometry(pack, o.geometry)),
    });
    for (const k of o.children) walk(k, id);
  };
  for (const b of c.list) for (const o of b.children) if (!o.isBone) walk(o, b.name);

  const skinned = g => ({
    ...geometry(pack, g),
    bi: pack.put(Uint8Array.from(g.attributes.skinIndex.array)),
    bw: pack.put(f32(g.attributes.skinWeight.array)),
    ...(g.attributes.color && { col: pack.put(new Uint8Array(g.attributes.color.array)) }),
  });
  const body = skinned(c.skin.geometry),
    cloth = skinned(coat.geometry);

  // ---- the coat, packed for the graphics chip
  const N = meta.strands,
    PTS = meta.points,
    cur = get('curves'),
    ao = get('ao'),
    rn = get('rootN'),
    bi = get('bi'),
    bw = get('bw'),
    col = get('col'),
    misc = get('misc');
  const lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (let i = 0; i < cur.length; i++) {
    const k = i % 3;
    if (cur[i] < lo[k]) lo[k] = cur[i];
    if (cur[i] > hi[k]) hi[k] = cur[i];
  }
  const size = lo.map((v, k) => hi[k] - v),
    points = new Uint16Array(N * PTS * 4);
  for (let i = 0; i < N * PTS; i++) {
    for (let k = 0; k < 3; k++) points[i * 4 + k] = Math.round(((cur[i * 3 + k] - lo[k]) / size[k]) * 65535);
    points[i * 4 + 3] = ao[i] * 257;
  }

  // guides: a few thousand hairs that really swing; the others follow the three nearest
  const G = Math.min(8192, N),
    cell = 0.012,
    grid = new Map(),
    key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512,
    ear = i => (/^ear/.test(BONES[bi[i * 4]].n) ? (cur[i * PTS * 3] > 0 ? 1 : 2) : 0),
    shared = (i, j) => {
      let s = 0;
      for (let a = 0; a < 4; a++)
        for (let b = 0; b < 4; b++)
          if (bi[i * 4 + a] === bi[j * 4 + b]) s += Math.min(bw[i * 4 + a], bw[j * 4 + b]);
      return Math.min(1, s / 255);
    },
    gLen = new Float32Array(G),
    chosen = [];
  {
    // spread them evenly over the skin, and prefer long hairs, which show movement
    const taken = new Map(),
      R = 0.0032;
    for (let pass = 0; pass < 4 && chosen.length < G; pass++)
      for (let i = pass; i < N && chosen.length < G; i += 7) {
        if (misc[i * 2 + 1] < [0.03, 0.02, 0.012, 0.006][pass]) continue;
        const p = [0, 1, 2].map(k => cur[i * PTS * 3 + k]),
          q = p.map(x => Math.floor(x / R)),
          k = key(...q) * 4 + ear(i);
        if (taken.has(k)) continue;
        taken.set(k, 1);
        chosen.push(i);
      }
  }
  chosen.forEach((i, g) => {
    gLen[g] = misc[i * 2 + 1];
    const k = key(...[0, 1, 2].map(k => Math.floor(cur[i * PTS * 3 + k] / cell)));
    (grid.get(k) || grid.set(k, []).get(k)).push(g);
  });
  const strand = new Uint32Array(N * 8),
    toHalf = THREE.DataUtils.toHalfFloat,
    snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 127) & 255;
  let far = 0;
  for (let i = 0; i < N; i++) {
    const o = i * PTS * 3,
      p = [cur[o], cur[o + 1], cur[o + 2]],
      c0 = p.map(x => Math.floor(x / cell)),
      E = ear(i),
      best = [];
    for (let r = 1; r < 4 && best.length < 3; r++) {
      best.length = 0;
      for (let x = -r; x <= r; x++)
        for (let y = -r; y <= r; y++)
          for (let z = -r; z <= r; z++)
            for (const g of grid.get(key(c0[0] + x, c0[1] + y, c0[2] + z)) || []) {
              const j = chosen[g],
                q = j * PTS * 3;
              if (ear(j) !== E) continue;
              const dn = rn[i * 3] * rn[j * 3] + rn[i * 3 + 1] * rn[j * 3 + 1] + rn[i * 3 + 2] * rn[j * 3 + 2];
              if (dn < 0.2) continue;
              // a guide on another part of the body counts as further away, so a moving leg doesn't drag his side along
              const d =
                Math.hypot(cur[q] - p[0], cur[q + 1] - p[1], cur[q + 2] - p[2]) * (1 + 3 * (1 - shared(i, j))) +
                0.0005;
              if (best.length < 3 || d < best[2][0]) {
                best.push([d, g]);
                best.sort((a, b) => a[0] - b[0]);
                if (best.length > 3) best.pop();
              }
            }
    }
    if (!best.length) {
      far++;
      best.push([1, 65535]);
    }
    while (best.length < 3) best.push([1e3, best[0][1]]);
    const w = best.map(b => 1 / (b[0] + 0.0012) ** 2),
      s = w[0] + w[1] + w[2];
    strand[i * 8] = snorm(rn[i * 3]) | (snorm(rn[i * 3 + 1]) << 8) | (snorm(rn[i * 3 + 2]) << 16);
    for (let k = 0; k < 4; k++) {
      strand[i * 8 + 1] |= bi[i * 4 + k] << (8 * k);
      strand[i * 8 + 2] |= bw[i * 4 + k] << (8 * k);
      strand[i * 8 + 3] |= col[i * 4 + k] << (8 * k);
    }
    strand[i * 8 + 4] = toHalf(misc[i * 2]) | (toHalf(misc[i * 2 + 1]) << 16);
    strand[i * 8 + 5] = best[0][1] | (best[1][1] << 16);
    strand[i * 8 + 6] =
      best[2][1] | (Math.round((w[0] / s) * 255) << 16) | (Math.round((w[1] / s) * 255) << 24);
    strand[i * 8 + 7] = 0;
  }
  console.log({ strands: N, guides: chosen.length, withoutGuide: far });
  const look = new Uint8Array(4000 * Math.ceil(N / 4000) * 4);
  look.set(col.subarray(0, N * 4));
  pack.save('charlie', {
    bones: BONES,
    eyes: meta.eyes,
    eyeR: meta.eyeR,
    nodes,
    body,
    cloth,
    strands: N,
    points: PTS,
    box: [lo, size],
    guides: chosen.length,
    curve: pack.put(points),
    strand: pack.put(strand),
    guide: pack.put(new Uint32Array(chosen)),
    look: pack.put(look),
  });
}
