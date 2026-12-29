// Run after npm run dev. The test flag disables saves and gives the test control of the clock.
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage(),
      errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 900));
    });
    await page.setViewport({ width: phone ? 844 : 1100, height: phone ? 390 : 700, hasTouch: phone });
    await page.goto('http://localhost:5199/?test&ui&frames=8' + (phone ? '&touch&phone' : ''));
    await page.waitForFunction('window.READY', { timeout: 60000 });
    if (phone) {
      await page.tap('#moreBtn');
      await page.tap('[data-k="goroam"]');
      assert.equal(await page.evaluate(() => G.life.auto), true);
      await page.tap('#moreBtn');
      const menu = await page.locator('#more').waitHandle();
      const bounds = await menu.boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 390);
      const x = bounds.x + bounds.width / 2,
        y = bounds.y + bounds.height - 20;
      await page.touchscreen.touchStart(x, y);
      for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(x, y - 22 * i);
      await page.touchscreen.touchEnd();
      await page.waitForFunction("document.getElementById('more').scrollTop>50", { timeout: 3000 });
      await page.tap('#moreBtn');
      await page.tap('#moreBtn');
      await page.tap('[data-k="goroam"]');
    }
    const results = await page.evaluate(() => {
      const { life, press, step, draw, me, ball, keys } = G;
      life.snd.start();
      const tick = n => {
        for (let i = 0; i < n; i++) step(1 / 60);
        draw(1 / 60);
      };
      const checks = {};
      for (const k of ['n', 'n', 'i', 'r', 'u', 'j', 'm', 'cup', 'goroam', 'y']) press(k);
      tick(65);
      checks.switches =
        life.hour === 0 &&
        life.running &&
        life.rain &&
        life.tv &&
        life.blinds &&
        life.lamps &&
        life.cupboard.rotation.y < -1.3;
      checks.bell = life.alert > 0 && !!life.focus;
      checks.vacuum = life.vacuum.position.z !== -5.2;
      keys.add('left');
      tick(3);
      keys.clear();
      checks.override = life.rest > 3;
      press('goroam');
      me.p.set(-1, -0.12, -14.1);
      me.v = 0;
      tick(55);
      checks.garden = life.flight > 0 && life.wet > 0.1;
      const cushion = life.pillow.position.clone();
      me.p.copy(cushion);
      me.p.z += 0.28;
      me.yaw = Math.PI;
      tick(20);
      checks.push = cushion.distanceTo(life.pillow.position) > 0.03;
      press('r');
      press('x');
      tick(84);
      checks.shake = life.wet < 0.05;
      me.p.set(-3.81, 0, -3.49);
      me.yaw = Math.PI;
      tick(3);
      press('e');
      tick(192);
      checks.meal = life.meal === 'eat' && life.dinner === 0;
      me.p.set(-3.53, 0, -3.49);
      tick(4);
      press('e');
      tick(12);
      checks.water = life.meal === 'drink' && me.eating > 0;
      tick(190);
      ball.position.copy(me.p);
      ball.position.z -= 0.22;
      ball.position.y = 0.03;
      press('k');
      tick(10);
      checks.nudge = ball.position.distanceTo(me.p) > 0.35;
      const door = G.world.doors.list.find(d => d.name === 'front door');
      me.p.set(0.71, 0, 6.35);
      me.yaw = 0;
      tick(35);
      press('e');
      tick(105);
      checks.opens = door.k === 1;
      me.p.set(0.71, -0.02, 7.4);
      me.yaw = Math.PI;
      G.view.yaw = 0;
      tick(15);
      press('e');
      tick(80);
      checks.blocked = door.want === 0 && door.k > 0.05 && door.k < 1;
      keys.add('up');
      tick(3);
      keys.clear();
      tick(65);
      checks.pushDoor = door.want === 1 && door.k === 1;
      me.p.set(0.71, 0, 6.35);
      me.yaw = 0;
      me.v = 0;
      tick(15);
      press('e');
      tick(75);
      checks.shut = door.k === 0;
      press('p');
      tick(2);
      checks.photo = G.ao.u.uPhoto.value === 1;
      return checks;
    });
    console.log(phone ? 'Phone' : 'Desktop', results, errors);
    assert.deepEqual(errors, []);
    assert.ok(Object.values(results).every(Boolean));
    await page.close();
  }
} finally {
  await browser.close();
}
