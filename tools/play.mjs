// Plays the real game with real key presses: node tools/play.mjs <folder for screenshots>
import puppeteer from 'puppeteer-core';
const S = process.argv[2],
  b = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1600,900'],
  });
const p = await b.newPage();
await p.setViewport({ width: 1512, height: 860, deviceScaleFactor: 2 });
p.on('console', m => {
  const t = m.text();
  if (!t.includes('[vite]')) console.log('LOG', t.slice(0, 300));
});
p.on('pageerror', e => console.log('ERR', String(e.stack).slice(0, 500)));
const t0 = Date.now();
await p.goto('http://localhost:5199/');
await p.waitForFunction(() => getComputedStyle(document.getElementById('go')).display === 'block', {
  timeout: 60000,
  polling: 100,
});
console.log('ready', Date.now() - t0);
await p.bringToFront();
await p.screenshot({ path: S + '/p0.png' });
await p.click('#go');
const w = ms => new Promise(r => setTimeout(r, ms)),
  st = () =>
    p.evaluate(() => ({
      p: G.me.p.toArray().map(x => +x.toFixed(2)),
      yaw: +G.me.yaw.toFixed(2),
      v: +G.me.v.toFixed(2),
      mode: G.me.mode,
      act: G.anim.action,
      ask: document.getElementById('ask').innerText,
      toast: document.getElementById('toast').innerText,
    }));
const fps = ms =>
  p.evaluate(
    ms =>
      new Promise(r => {
        let n = 0,
          t = performance.now();
        const f = () => {
          n++;
          performance.now() - t < ms ? requestAnimationFrame(f) : r(+((n / (performance.now() - t)) * 1000).toFixed(1));
        };
        requestAnimationFrame(f);
      }),
    ms,
  );
const tp = (x, z, y, yaw) =>
  p.evaluate(
    (x, z, y, yaw) => {
      const m = G.me;
      m.p.set(x, G.world.ground(x, z, y + 0.1), z);
      m.yaw = yaw;
      G.view.yaw = yaw + Math.PI;
    },
    x,
    z,
    y,
    yaw,
  );
await w(1300);
console.log('start', await st(), 'fps', await fps(1500));
const hold = async (ks, ms) => {
  for (const k of ks) await p.keyboard.down(k);
  await w(ms);
  const s = await st();
  for (const k of ks) await p.keyboard.up(k);
  return s;
};
console.log('walk', await hold(['KeyW'], 1200));
await tp(-0.8, 5.3, 0, Math.PI);
await w(300);
console.log('stairs', await hold(['KeyW'], 7000));
await p.screenshot({ path: S + '/p1.png' });
await tp(3, 2.2 + 0, 3, 0);
await p.evaluate(() => {
  const s = G.world.B.spots.find(s => s.label === 'Your bed');
  G.me.p.set(s.p[0] - 1.25, 3, s.p[2]);
});
await w(500);
console.log('bed ask', await st());
await p.keyboard.press('KeyE');
await w(4500);
console.log('napping', await st());
await p.screenshot({ path: S + '/p2.png' });
await p.keyboard.press('Space');
await w(900);
console.log('wake', await st());
await tp(1, -14.5, -0.12, 1.57);
await w(400);
console.log('yard fps', await fps(1500));
console.log('run', await hold(['KeyW', 'ShiftLeft'], 1100));
await p.keyboard.press('Space');
await w(200);
console.log('jump', await st());
await w(700);
await p.keyboard.press('KeyT');
await w(900);
console.log('throw', await st());
await p.screenshot({ path: S + '/p3.png' });
for (const k of ['KeyF', 'KeyB', 'KeyX', 'KeyQ', 'KeyC', 'KeyZ', 'KeyG', 'KeyO', 'KeyV']) {
  await p.keyboard.press(k);
  await w(350);
  const s = await st();
  console.log(k, s.mode, s.act);
  await w(900);
}
await p.screenshot({ path: S + '/p4.png' });
console.log(
  'kitchen fps',
  (await tp(-1.2, -4.2, 0, 0), await w(500), await fps(1500)),
  await p.evaluate(() => G.renderer.getPixelRatio()),
);
// doors: walk up, press E, walk through, come back and shut it
const door = n =>
  p.evaluate(n => {
    const D = G.world.doors.list.find(d => d.name === n);
    return { k: +D.k.toFixed(2), want: D.want };
  }, n);
await tp(0.71, 6.35, 0, 0);
await w(500);
console.log('front door ask', (await st()).ask);
await p.keyboard.press('KeyE');
await w(1900);
console.log('opened', await door('front door'));
console.log('outside', (await hold(['KeyW'], 1500)).p);
await p.screenshot({ path: S + '/p5.png' });
await tp(0.71, 7.4, 0, Math.PI);
await w(400);
console.log('ask', (await st()).ask);
await p.keyboard.press('KeyE');
await w(1400);
console.log('closed', await door('front door'));
await b.close();
