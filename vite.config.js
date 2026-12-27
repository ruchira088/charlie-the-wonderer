// Only `npm run build` needs this: it gives every folder of game files a name that changes with its contents.
// The website tells browsers to keep files for a year, so an update must arrive under a new name, or people would get
// the new code with the old coat. The phone server (tools/phone.mjs) checks its files each time and skips all this.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const FOLDERS = ['tex', 'props', 'bake', 'charlie', 'phone/tex', 'phone/props', 'phone/charlie'];

function fingerprint(dir) {
  const hash = createHash('sha256');
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile());
  for (const file of files.map(f => path.relative(dir, path.join(f.parentPath, f.name))).sort())
    hash.update(file + '\0').update(fs.readFileSync(path.join(dir, file)));
  return hash.digest('hex').slice(0, 10);
}

function fingerprintFolders() {
  let names, outDir;
  return {
    name: 'fingerprint-folders',
    apply: 'build',
    config() {
      const missing = FOLDERS.filter(f => !fs.existsSync(`public/${f}`));
      if (missing.length)
        throw new Error(
          `Missing public/${missing.join(', public/')}: run "npm run charlie", then "npm run phone-files"`,
        );
      names = Object.fromEntries(FOLDERS.map(f => [f, `${f}-${fingerprint(`public/${f}`)}`]));
      return { define: { __FOLDERS__: JSON.stringify(names) } };
    },
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      for (const [from, to] of Object.entries(names)) fs.renameSync(path.join(outDir, from), path.join(outDir, to));
    },
  };
}

export default defineConfig({ plugins: [fingerprintFolders()], build: { chunkSizeWarningLimit: 4000 } });
