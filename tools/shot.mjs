// node tools/shot.mjs out.png "viewer.html?c=..." [w h] ... ; several "out url" pairs run in parallel
import puppeteer from 'puppeteer-core';
const a = process.argv.slice(2),
  W = +(process.env.W || 1000),
  H = +(process.env.H || 1000);
const b = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
const one = async (out, url) => {
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H });
  p.on('console', m => {
    const t = m.text();
    if (!t.includes('[vite]')) console.log(out.split('/').pop(), t.slice(0, 1800));
  });
  p.on('pageerror', e => console.log('ERR', String(e.stack || e).slice(0, 900)));
  await p.goto('http://localhost:5199/' + url, { waitUntil: 'load' });
  await p.waitForFunction('window.READY', { timeout: 45000, polling: 100 }).catch(() => console.log('not ready', url));
  if (process.env.JS) console.log(JSON.stringify(await p.evaluate(process.env.JS)));
  await p.bringToFront();
  await p.screenshot({ path: out });
};
const jobs = [];
for (let i = 0; i < a.length; i += 2) jobs.push(one(a[i], a[i + 1]));
await Promise.all(jobs);
await b.close();
