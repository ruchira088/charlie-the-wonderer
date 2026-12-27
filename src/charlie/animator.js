// Procedural motion, modelled on the phone videos: quick little trot, bounding zoomies, tight spins,
// and the signature move, rearing up on the back legs to paw at the air.
import * as THREE from 'three';
import { BONES } from './rig.js';
const V3 = THREE.Vector3, Qn = THREE.Quaternion, { lerp, clamp, damp, smoothstep: ss } = THREE.MathUtils;
const rest = Object.fromEntries(BONES.map(b => [b.n, new V3(...b.p)]));
const LEGS = [['f', 'L', 1], ['f', 'R', -1], ['h', 'L', 1], ['h', 'R', -1]];
const GAIT = { walk: [.25, .75, 0, .5], trot: [.5, 1, 0, .5], run: [.48, .6, 0, .12] };
const frac = x => x - Math.floor(x);

export class Animator {
  constructor(charlie) {
    this.c = charlie; this.b = charlie.bones; this.phase = 0; this.t = 0; this.pose = { sit: 0, lie: 0, sleep: 0, rear: 0, sniff: 0, sad: 0 }; this.want = {}; this.action = null; this.at = 0;
    this.speed = 0; this.turn = 0; this.air = 0; this.vy = 0; this.pant = 0; this.excite = .4; this.blinkT = 2; this.blink = 0; this.look = { y: 0, p: 0 }; this.lookT = { y: 0, p: 0 }; this.nextLook = 1;
    this.ear = [{ x: 0, z: 0, vx: 0, vz: 0 }, { x: 0, z: 0, vx: 0, vz: 0 }]; this.tag = { x: 0, v: 0 }; this.foot = LEGS.map(() => ({ y: 0, down: true })); this.steps = []; this.bodyY = 0; this.lastY = 0; this.gazeCam = 0; this.slope = 0; this.legY = [0, 0, 0, 0];
  }
  play(name, dur) { if (this.action) { if (name !== this.action) this.next = [name, dur]; return false; } this.action = name; this.at = 0; this.dur = dur; this.onPlay?.(name); return true; }
  #rot(name, q) { const o = this.b[name], par = o.parent; const pq = par.userData.gq || new Qn(); o.quaternion.copy(pq).invert().multiply(q); o.userData.gq = q.clone(); }
  /** aim bone at a group-space direction */
  #aim(name, childRest, dir) { this.#rot(name, new Qn().setFromUnitVectors(childRest, dir.clone().normalize())); }
  #ik(root, target, a, b, pole) { const d = target.clone().sub(root), L = clamp(d.length(), Math.abs(a - b) + .001, a + b - .0008); d.normalize(); const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(a * a - x * x, 0)); const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return root.clone().addScaledVector(d, x).addScaledVector(n, h); }

  update(dt, s) { // s: { speed, turn, air, vy, heightAt(x,z), camYaw, camPitch }
    this.t += dt; const t = this.t, P = this.pose, b = this.b; dt = Math.min(dt, .05);
    this.speed = damp(this.speed, s.speed, 9, dt); this.turn = damp(this.turn, s.turn, 9, dt); this.air = damp(this.air, s.air ? 1 : 0, 16, dt); this.vy = s.vy;
    const v = this.speed, moving = v > .04; this.excite = damp(this.excite, clamp(v / 2.2 + (this.action ? .5 : 0), .12, 1), v > 1.2 ? .8 : .12, dt); this.pant = damp(this.pant, this.excite > .45 && !P.sleep ? 1 : 0, .7, dt);
    for (const k in P) P[k] = damp(P[k], this.want[k] || 0, k === 'sleep' ? 3 : 7, dt);
    let act = {}; if (this.action) { this.at += dt / this.dur; const u = this.at, e = Math.sin(Math.PI * clamp(u, 0, 1)); act[this.action] = e; act.u = u; if (u >= 1) { this.last = this.action; this.action = null; act = {}; if (this.next) { this.play(...this.next); this.next = null; } } }
    const rear = Math.max(P.rear, act.rear ? ss(act.rear, 0, .45) : 0), shake = act.shake || 0, spin = act.spin || 0, bark = act.bark ? Math.max(0, Math.sin(act.u * Math.PI * 4)) * (act.u < .95 ? 1 : 0) : 0, bow = act.bow ? ss(act.bow, 0, .5) : 0, eat = act.eat ? ss(act.eat, 0, .35) : 0;

    // ---- gait
    const wT = ss(v, .55, .95), wR = ss(v, 1.55, 2.2), freq = lerp(lerp(1.15 + v * 1.7, 1.7 + v * .95, wT), 2.3 + v * .72, wR) * (moving ? 1 : 0), duty = lerp(lerp(.66, .5, wT), .31, wR);
    const turnStep = !moving && Math.abs(this.turn) > .4 ? 1.9 : 0; this.phase += dt * (freq || turnStep); const ph = this.phase, on = clamp(v / .12 + (turnStep ? .8 : 0), 0, 1) * (1 - this.air);
    const still = 1 - clamp(v * 3, 0, 1), c2 = Math.cos(ph * Math.PI * 4), s1 = Math.sin(ph * Math.PI * 2);
    const bob = on * (lerp(.0025, .0075, wT) * (1 - wR) * c2 + wR * (.011 * Math.sin(ph * 6.283 - .8) - .030)), rock = on * wR * .11 * Math.sin(ph * 6.283 + .9), flex = on * wR * .2 * Math.sin(ph * 6.283 + 2.4);
    const br = Math.sin(t * lerp(lerp(1.7, 13, this.pant), 1.1, P.sleep)), breathe = br * lerp(.0012, .0011, this.pant) * (1 + P.sleep * .8);

    // ---- body
    let hy = rest.hips.y + bob + breathe, hz = rest.hips.z, pitch = rock - this.air * clamp(s.vy * .16, -.32, .38), roll = on * (1 - wR) * .035 * s1 - this.turn * .035 * clamp(v, 0, 1.5), yaw = 0;
    hy -= P.sit * .108; hz += P.sit * -.005; pitch -= P.sit * .63; hy -= P.lie * .122; pitch += P.lie * .015;
    pitch -= rear * (.98 + .05 * Math.sin(t * 5)); hy -= rear * .028; hz -= rear * -.015; pitch += bow * .42; hy += bow * .012;
    pitch += this.slope * (1 - rear) * (1 - P.sit); hy += this.bodyY; roll += shake * .42 * Math.sin(t * 46); hy -= shake * .008; yaw += shake * .1 * Math.sin(t * 46 + 1);
    const E = (x, y, z) => new Qn().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    b.root.userData.gq = new Qn(); b.hips.position.set(0, hy, hz); const q0 = E(pitch, yaw, roll); this.#rot('hips', q0);
    const curl = P.sleep, tb = clamp(this.turn * .085, -.28, .28) + spin * .5 * (this.spinDir || 1), setR = (n, x, y, z) => { const o = b[n]; o.quaternion.setFromEuler(new THREE.Euler(x, y, z, 'YXZ')); o.userData.gq = o.parent.userData.gq.clone().multiply(o.quaternion); };
    setR('spine', flex + P.sit * -.05 + on * .012 * c2, tb + curl * .62 + on * (1 - wR) * .05 * s1, on * .02 * s1 + shake * .2 * Math.sin(t * 46 - .8));
    setR('chest', -flex * .8 + P.sit * .12 + rear * .12 - bow * .08, tb + curl * .62 - on * (1 - wR) * .05 * s1, shake * .25 * Math.sin(t * 46 - 1.6));

    // ---- attention
    this.nextLook -= dt; if (this.nextLook < 0) { this.nextLook = 1.2 + Math.random() * 3.2; this.gazeCam = Math.random() < .5 ? 1 : 0; this.lookT = { y: (Math.random() - .5) * 1.5, p: (Math.random() - .6) * .35 }; this.tilt = Math.random() < .3 ? (Math.random() < .5 ? -1 : 1) * .24 : 0; }
    let ly = this.lookT.y * still, lp = this.lookT.p * still; if ((this.gazeCam || s.portrait) && still > .3) { ly = clamp(s.camYaw, -1.15, 1.15); lp = clamp(-s.camPitch * .8, -.6, .35); } if (moving) { ly = clamp(this.turn * .22, -.6, .6); lp = .04; } if (P.sleep > .3) { ly = 0; lp = 0; }
    this.look.y = damp(this.look.y, ly, 5, dt); this.look.p = damp(this.look.p, lp, 5, dt); this.tiltV = damp(this.tiltV || 0, (this.tilt || 0) * still * (P.sleep > .2 ? 0 : 1), 5, dt);
    const sn = Math.max(P.sniff, eat), nod = on * (.03 * c2 * (1 - wR) - rock * .55) + sn * .05 * Math.sin(t * (eat ? 11 : 17)), L = this.look, level = -(pitch) * .55;
    setR('neck', level * .55 + P.sit * .22 + P.lie * -.06 + sn * 1.02 + bow * -.3 + nod * .4 + L.p * .4 + curl * .85, L.y * .42 + curl * .55, 0);
    setR('head', level * .45 + P.sit * .16 + sn * .28 - bow * .22 + nod + L.p * .6 - bark * .2 + curl * -.12 + rear * -.02, L.y * .55 + curl * .4 + shake * .25 * Math.sin(t * 46 - 2.6), this.tiltV + shake * .55 * Math.sin(t * 46 - 2.4) + curl * .28);
    const smile = clamp(Math.sin(t * .31) * 3 - 1.2, 0, 1) * (1 - P.sleep) * (1 - sn), pantO = this.pant * (1 - P.sleep) * (1 - sn), jaw = Math.max(pantO * (.21 + .035 * br), bark * .5, eat * (.1 + .1 * Math.sin(t * 22)), rear * .24, this.hold ? .16 : 0, (.05 + .08 * smile) * (1 - P.sleep) * (1 - sn)); setR('jaw', jaw, 0, 0);
    const tg = this.c.tongue, out = Math.max(pantO, smile * .62, rear * .8, act.lick || 0) * (this.hold ? 0 : 1); tg.position.set(0, this.c.tongueHome.y + .0006 * br * out + .0032 * smile, this.c.tongueHome.z + out * .013); tg.rotation.x = out * .35 + (act.lick || 0) * -.9; tg.visible = jaw > .035 || out > .1;

    // ---- ears and tag swing on springs
    const acc = clamp((this.lastV - (this.lastV = s.vy + bob * 60)) || 0, -4, 4), back = clamp(v * .13, 0, .42);
    this.ear.forEach((e, i) => { const sd = i ? -1 : 1, fz = (-shake * 1.25 * Math.sin(t * 46 - 3) * 1.5 * sd + clamp(this.vy * -.22, -.1, .75) * this.air + rear * .22 + on * wR * .28 * (1 + Math.sin(ph * 6.283 + 1)) + Math.abs(this.turn) * .035); e.vz += ((fz - e.z) * 190 - e.vz * 15) * dt; e.vx += ((back + nod * 1.6 - e.x) * 150 - e.vx * 13) * dt; e.z += e.vz * dt; e.x += e.vx * dt; const S = i ? 'R' : 'L', hang = clamp(-(pitch * 0 + nod), -.3, .3), drop = -this.tiltV * (this.tiltV * sd < 0 ? .55 : .42); /* ears hang straight down when he tips his head, the inner one until it meets his cheek */ setR('ear' + S, e.x * .7 + hang, 0, clamp(e.z, -.25, 1.25) * sd + bark * .1 * sd + drop); setR('earT' + S, e.x, 0, clamp(e.z * .8, -.2, .9) * sd + drop); });
    this.tag.v += ((-(pitch) * .5 - this.turn * .1 - this.tag.x) * 170 - this.tag.v * 7 + acc * 30) * dt; this.tag.x += this.tag.v * dt; this.c.tag.position.z = .0595 + (this.c.fur.uniforms.uCoat.value > .5 ? .021 : .029) * P.sit; /* sitting pushes the chest out, and the tag rides on top of it */ this.c.tag.rotation.set(clamp(this.tag.x, -.7, .7) - .62 - P.sit * (this.c.fur.uniforms.uCoat.value > .5 ? .3 : .4), 0, clamp(this.turn * -.12, -.5, .5));

    // ---- tail: high and happy, wag speed follows mood
    const mood = clamp(this.excite + rear * .5 + (still && this.gazeCam ? .25 : 0), 0, 1) * (1 - P.sleep); this.wag = (this.wag || 0) + dt * lerp(7, 19, mood);
    const amp = lerp(.05, .24, mood) * (1 - P.sleep), dn = P.sleep * .5 + P.sit * .52 + P.lie * .42 + (P.sad || 0) * .5; for (let i = 0; i < 5; i++) setR('tail' + i, -dn * (i < 2 ? 1.15 : -.35) + on * wR * .13 * (i < 3 ? -1 : 0) + .03 * Math.sin(t * 1.3 + i), amp * Math.sin(this.wag - i * .55) * .5 + curl * (.45), amp * Math.sin(this.wag - i * .55) * 1.1 + shake * .3 * Math.sin(t * 46 - 4 - i));

    // ---- legs
    this.c.group.updateMatrixWorld(true); const inv = this.c.group.matrixWorld.clone().invert(), wp = new V3(), g0 = this.c.group.position.y; let sumF = 0, sumH = 0, low = 0; this.steps.length = 0;
    const off = LEGS.map((_, i) => lerp(lerp(GAIT.walk[i], GAIT.trot[i], wT), GAIT.run[i], wR)), stance = duty * v / Math.max(freq, .5) * lerp(1, .74, wR);
    LEGS.forEach(([fh, S, sd], i) => {
      const front = fh === 'f', p = frac(ph + off[i]), foot = rest[fh + 'Paw' + S].clone(); let lift = 0, z = 0, toe = 0;
      if (on > .01) { if (p < duty) z = lerp(.5, -.5, p / duty); else { const u = (p - duty) / (1 - duty); z = lerp(-.5, .5, u * u * (3 - 2 * u)); lift = Math.sin(Math.PI * u); toe = Math.sin(Math.PI * Math.min(1, u * 1.5)); } const down = p < duty; if (down && !this.foot[i].down && on > .5 && this.air < .3) this.steps.push(i); this.foot[i].down = down; foot.z += z * (stance + (turnStep ? .02 : 0)) * on; foot.y += lift * on * lerp(lerp(.024, .032, wT), .05, wR) + (turnStep ? 0 : 0); foot.x += -sd * .012 * wT * on + clamp(this.turn, -3, 3) * .004 * z * (front ? 1 : -1); }
      // resting shapes
      if (front) { foot.z += P.sit * -.012 + P.lie * .105 * (1 - P.sleep * .45); foot.y -= P.lie * .014; foot.x += sd * P.lie * .012; foot.z += bow * .09; foot.x *= 1 + bow * .3; } else { foot.z += P.sit * .062 + P.lie * .085; foot.x += sd * (P.sit * .026 + P.lie * .02); }
      if (this.air > .01) { const up = this.vy > 0; foot.z += this.air * (front ? (up ? -.01 : .055) : (up ? -.06 : .02)); foot.y += this.air * (front ? (up ? .06 : .015) : (up ? .0 : .04)); }
      // ground under this paw
      wp.set(foot.x, 0, foot.z); this.c.group.localToWorld(wp); let hgt = this.air > .5 ? 0 : clamp(s.heightAt(wp.x, wp.z) - g0, -.3, .3); this.legY[i] = damp(this.legY[i], hgt, 22, dt); hgt = this.legY[i]; foot.y += hgt; front ? sumF += hgt : sumH += hgt; low = Math.min(low, hgt);
      const root = b[fh + 'Up' + S].getWorldPosition(new V3()).applyMatrix4(inv);
      if (front && rear > .01) { const air = root.clone().add(new V3(sd * .006, -.055 + .035 * Math.sin(t * 13 + i * 2.6), .085 + .02 * Math.cos(t * 13 + i * 2.6))); foot.lerp(air, rear); toe = rear * .7; }
      if (front) {
        const e = this.#ik(root, foot, FL1, FL2, new V3(sd * .1, 0, -1)); this.#aim('fUp' + S, FD1[S], e.clone().sub(root)); this.#aim('fLo' + S, FD2[S], foot.clone().sub(e)); this.#rot('fPaw' + S, E(toe * .9 - P.lie * .12, 0, 0));
      } else {
        const flat = Math.max(P.sit, P.lie), m = new V3(0, HM.y, HM.z).lerp(new V3(0, .006, -.036), flat); m.applyAxisAngle(new V3(1, 0, 0), -toe * .5 + clamp(z, -.5, .5) * -.35 * on * (lift ? 0 : 1)); const hock = foot.clone().add(m), k = this.#ik(root, hock, HL1, HL2, new V3(sd * .22, .1, 1)); this.#aim('hUp' + S, HD1[S], k.clone().sub(root)); this.#aim('hLo' + S, HD2[S], hock.clone().sub(k)); this.#aim('hMe' + S, HD3, m.clone().negate()); this.#rot('hPaw' + S, E(toe * .8, 0, 0));
      }
    });
    this.slope = damp(this.slope, clamp(Math.atan2((sumH - sumF) / 2, .2), -.6, .6), 10, dt); this.bodyY = damp(this.bodyY, lerp(sumH / 2, low, .35), 14, dt);

    // ---- eyes
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 1.6 + Math.random() * 4; this.blinkA = .001; } if (this.blinkA) { this.blinkA += dt / .17; if (this.blinkA >= 1) this.blinkA = 0; }
    this.c.setBlink(Math.max(this.blinkA ? Math.sin(Math.PI * this.blinkA) : 0, P.sleep, shake * .9, bark * .3, (act.lick || 0) * .6)); for (const e of this.c.eyes) { e.ball.rotation.y = e.side * .16 + clamp(ly - L.y, -.3, .3) * .6; e.ball.rotation.x = clamp(lp - L.p, -.2, .2) * -.5; }
  }
}
const d = (a, b) => rest[b].clone().sub(rest[a]), FL1 = d('fUpL', 'fLoL').length(), FL2 = d('fLoL', 'fPawL').length(), HL1 = d('hUpL', 'hLoL').length(), HL2 = d('hLoL', 'hMeL').length(), HM = d('hPawL', 'hMeL');
const FD1 = {}, FD2 = {}, HD1 = {}, HD2 = {}; for (const S of ['L', 'R']) { FD1[S] = d('fUp' + S, 'fLo' + S).normalize(); FD2[S] = d('fLo' + S, 'fPaw' + S).normalize(); HD1[S] = d('hUp' + S, 'hLo' + S).normalize(); HD2[S] = d('hLo' + S, 'hMe' + S).normalize(); } const HD3 = d('hMeL', 'hPawL').setX(0).normalize();
