// npm run phone : builds the game and hands it to phones on the same Wi-Fi. Only the game's own files can be read, and
// only while this runs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { renderUnicodeCompact } from 'uqr';
process.chdir(path.join(import.meta.dirname, '..'));
const PORT = +(process.env.PORT || 5200);
const at = f => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs || 0;
if (
  at('public/phone/charlie/charlie.json') <
  Math.max(at('public/charlie/charlie.json'), at('public/tex'), at('public/props'), at('tools/phone.py'))
) {
  console.log('Making the lighter copy for phones…');
  execFileSync('uv', ['run', '--with', 'pillow', '--with', 'numpy', 'python', 'tools/phone.py'], { stdio: 'inherit' });
}
await build({
  configFile: false,
  logLevel: 'warn',
  build: { outDir: 'dist', copyPublicDir: false, chunkSizeWarningLimit: 4000 },
});
const TYPE = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript',
    css: 'text/css',
    json: 'application/json',
    gltf: 'model/gltf+json',
    webmanifest: 'application/manifest+json',
    jpg: 'image/jpeg',
    png: 'image/png',
    svg: 'image/svg+xml',
  },
  ROOTS = ['dist', 'public'].map(d => path.resolve(d));
http
  .createServer((q, r) => {
    let p;
    try {
      p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    } catch {
      r.writeHead(400).end();
      return;
    }
    if (p.endsWith('/')) p += 'index.html';
    if (!['GET', 'HEAD'].includes(q.method)) {
      r.writeHead(405).end();
      return;
    }
    for (const root of ROOTS) {
      const f = path.join(root, p),
        s = f.startsWith(root + path.sep) && fs.statSync(f, { throwIfNoEntry: false });
      if (!s || !s.isFile()) continue;
      const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`,
        h = {
          'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream',
          etag: tag,
          'cache-control': 'no-cache',
        }; // kept by the phone, but checked each time
      if (q.headers['if-none-match'] === tag) {
        r.writeHead(304, h).end();
        return;
      }
      r.writeHead(200, { ...h, 'content-length': s.size });
      if (q.method === 'HEAD') r.end();
      else
        fs.createReadStream(f)
          .on('error', () => r.destroy())
          .pipe(r);
      return;
    }
    r.writeHead(404).end('Not found');
  })
  .on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy: the phone version may already be running.` : e);
    process.exit(1);
  })
  .listen(PORT, () => {
    const ip = Object.entries(os.networkInterfaces())
      .filter(([n]) => /^(en|eth|wl)/.test(n))
      .flatMap(([, a]) => a)
      .find(a => a.family === 'IPv4' && !a.internal)?.address;
    if (!ip) {
      console.log(`Running at http://localhost:${PORT}, but this Mac is not on a network a phone could reach.`);
      return;
    }
    const url = `http://${ip}:${PORT}/`;
    console.log(
      `\n${renderUnicodeCompact(url)}\n\n  Point the iPhone's camera at the square, or type  ${url}  into Safari.\n  The phone must be on the same Wi-Fi as this Mac. Leave this window open while playing; Ctrl+C stops it.\n`,
    );
  });
