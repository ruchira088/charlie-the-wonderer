// Deterministic lightmap packing, shared by baker and game.
export const AW = 2048;
/** k = how much finer than the web version, w = width of the sheet */
export function packAtlas(quads, k = 1, AW = 2048) {
  const L = v => Math.hypot(...v),
    cap = n => Math.max(2, Math.min(400 * k, n));
  const r = quads.map((q, i) => ({ i, w: cap(Math.ceil(L(q.u) * q.d * k)), h: cap(Math.ceil(L(q.v) * q.d * k)) }));
  let x = 0,
    y = 0,
    row = 0;
  for (const k of [...r].sort((a, b) => b.h - a.h || a.i - b.i)) {
    if (x + k.w + 2 > AW) {
      x = 0;
      y += row;
      row = 0;
    }
    k.x = x + 1;
    k.y = y + 1;
    x += k.w + 2;
    row = Math.max(row, k.h + 2);
  }
  return { rects: r, H: Math.ceil((y + row) / 4) * 4 };
}
export const PROBE = { x0: -8.5, z0: -17.6, step: 0.5, nx: 33, nz: 65, ys: [0.18, 0.8, 3.18, 3.8] };
export const SUN = {
  dir: (v => {
    const l = Math.hypot(...v);
    return v.map(x => x / l);
  })([-0.52, 0.8, -0.62]),
  E: [8.6, 7.8, 6.6],
};
export const LAMP = [5.2, 4.85, 4.35];
