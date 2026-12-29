// Procedural motion, modelled on the phone videos: quick little trot, bounding zoomies, tight spins,
// and the signature move, rearing up on the back legs to paw at the air.
import * as THREE from 'three';
import { BONES } from './rig.js';
const V3 = THREE.Vector3,
  Qn = THREE.Quaternion,
  { lerp, clamp, damp, smoothstep: ss } = THREE.MathUtils;
const rest = Object.fromEntries(BONES.map(b => [b.n, new V3(...b.p)]));
const LEGS = [
  ['f', 'L', 1],
  ['f', 'R', -1],
  ['h', 'L', 1],
  ['h', 'R', -1],
];
const GAIT = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 1, 0, 0.5], run: [0.48, 0.6, 0, 0.12] };
const frac = x => x - Math.floor(x);

export class Animator {
  constructor(charlie) {
    this.c = charlie;
    this.b = charlie.bones;
    this.phase = 0;
    this.t = 0;
    this.pose = { sit: 0, lie: 0, sleep: 0, rear: 0, sniff: 0, sad: 0 };
    this.want = {};
    this.action = null;
    this.at = 0;
    this.speed = 0;
    this.turn = 0;
    this.air = 0;
    this.vy = 0;
    this.pant = 0;
    this.excite = 0.4;
    this.blinkT = 2;
    this.blink = 0;
    this.look = { y: 0, p: 0 };
    this.lookT = { y: 0, p: 0 };
    this.nextLook = 1;
    this.ear = [
      { x: 0, z: 0, vx: 0, vz: 0 },
      { x: 0, z: 0, vx: 0, vz: 0 },
    ];
    this.tag = { x: 0, v: 0 };
    this.foot = LEGS.map(() => ({ y: 0, down: true }));
    this.steps = [];
    this.bodyY = 0;
    this.lastY = 0;
    this.gazeCam = 0;
    this.slope = 0;
    this.legY = [0, 0, 0, 0];
  }
  play(name, dur) {
    if (this.action) {
      if (name !== this.action) this.next = [name, dur];
      return false;
    }
    this.action = name;
    this.at = 0;
    this.dur = dur;
    this.onPlay?.(name);
    return true;
  }
  #rot(name, q) {
    const o = this.b[name],
      par = o.parent;
    const pq = par.userData.gq || new Qn();
    o.quaternion.copy(pq).invert().multiply(q);
    o.userData.gq = q.clone();
  }
  /** aim bone at a group-space direction */
  #aim(name, childRest, dir) {
    this.#rot(name, new Qn().setFromUnitVectors(childRest, dir.clone().normalize()));
  }
  #ik(root, target, a, b, pole) {
    const d = target.clone().sub(root),
      L = clamp(d.length(), Math.abs(a - b) + 0.001, a + b - 0.0008);
    d.normalize();
    const x = (a * a - b * b + L * L) / (2 * L),
      h = Math.sqrt(Math.max(a * a - x * x, 0));
    const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return root.clone().addScaledVector(d, x).addScaledVector(n, h);
  }

  update(dt, s) {
    // s: { speed, turn, air, vy, heightAt(x,z), camYaw, camPitch }
    this.t += dt;
    const t = this.t,
      P = this.pose,
      b = this.b;
    dt = Math.min(dt, 0.05);
    this.speed = damp(this.speed, s.speed, 9, dt);
    this.turn = damp(this.turn, s.turn, 9, dt);
    this.air = damp(this.air, s.air ? 1 : 0, 16, dt);
    this.vy = s.vy;
    const v = this.speed,
      moving = v > 0.04;
    this.excite = damp(this.excite, clamp(v / 2.2 + (this.action ? 0.5 : 0), 0.12, 1), v > 1.2 ? 0.8 : 0.12, dt);
    this.pant = damp(this.pant, this.excite > 0.45 && !P.sleep ? 1 : 0, 0.7, dt);
    for (const k in P) P[k] = damp(P[k], this.want[k] || 0, k === 'sleep' ? 3 : 7, dt);
    let act = {};
    if (this.action) {
      this.at += dt / this.dur;
      const u = this.at,
        e = Math.sin(Math.PI * clamp(u, 0, 1));
      act[this.action] = e;
      act.u = u;
      if (u >= 1) {
        this.last = this.action;
        this.action = null;
        act = {};
        if (this.next) {
          this.play(...this.next);
          this.next = null;
        }
      }
    }
    const rear = Math.max(P.rear, act.rear ? ss(act.rear, 0, 0.45) : 0),
      shake = act.shake || 0,
      spin = act.spin || 0,
      bark = act.bark ? Math.max(0, Math.sin(act.u * Math.PI * 4)) * (act.u < 0.95 ? 1 : 0) : 0,
      bow = act.bow ? ss(act.bow, 0, 0.5) : 0,
      eat = act.eat ? ss(act.eat, 0, 0.35) : 0;

    // ---- gait
    const wT = ss(v, 0.55, 0.95),
      wR = ss(v, 1.55, 2.2),
      freq = lerp(lerp(1.15 + v * 1.7, 1.7 + v * 0.95, wT), 2.3 + v * 0.72, wR) * (moving ? 1 : 0),
      duty = lerp(lerp(0.66, 0.5, wT), 0.31, wR);
    const turnStep = !moving && Math.abs(this.turn) > 0.4 ? 1.9 : 0;
    this.phase += dt * (freq || turnStep);
    const ph = this.phase,
      on = clamp(v / 0.12 + (turnStep ? 0.8 : 0), 0, 1) * (1 - this.air);
    const still = 1 - clamp(v * 3, 0, 1),
      c2 = Math.cos(ph * Math.PI * 4),
      s1 = Math.sin(ph * Math.PI * 2);
    const bob = on * (lerp(0.0025, 0.0075, wT) * (1 - wR) * c2 + wR * (0.011 * Math.sin(ph * 6.283 - 0.8) - 0.03)),
      rock = on * wR * 0.11 * Math.sin(ph * 6.283 + 0.9),
      flex = on * wR * 0.2 * Math.sin(ph * 6.283 + 2.4);
    const br = Math.sin(t * lerp(lerp(1.7, 13, this.pant), 1.1, P.sleep)),
      breathe = br * lerp(0.0012, 0.0011, this.pant) * (1 + P.sleep * 1.65);

    // ---- body
    let hy = rest.hips.y + bob + breathe,
      hz = rest.hips.z,
      pitch = rock - this.air * clamp(s.vy * 0.16, -0.32, 0.38),
      roll = on * (1 - wR) * 0.035 * s1 - this.turn * 0.035 * clamp(v, 0, 1.5),
      yaw = 0;
    hy -= P.sit * 0.108;
    hz += P.sit * -0.005;
    pitch -= P.sit * 0.63;
    hy -= P.lie * 0.122;
    pitch += P.lie * 0.015;
    pitch -= rear * (0.98 + 0.05 * Math.sin(t * 5));
    hy -= rear * 0.028;
    hz -= rear * -0.015;
    pitch += bow * 0.42;
    hy += bow * 0.012;
    pitch += this.slope * (1 - rear) * (1 - P.sit);
    hy += this.bodyY;
    roll += shake * 0.42 * Math.sin(t * 46);
    hy -= shake * 0.008;
    yaw += shake * 0.1 * Math.sin(t * 46 + 1);
    const E = (x, y, z) => new Qn().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
    b.root.userData.gq = new Qn();
    b.hips.position.set(0, hy, hz);
    const q0 = E(pitch, yaw, roll);
    this.#rot('hips', q0);
    const curl = P.sleep,
      tb = clamp(this.turn * 0.085, -0.28, 0.28) + spin * 0.5 * (this.spinDir || 1),
      setR = (n, x, y, z) => {
        const o = b[n];
        o.quaternion.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
        o.userData.gq = o.parent.userData.gq.clone().multiply(o.quaternion);
      };
    setR(
      'spine',
      flex + P.sit * -0.05 + on * 0.012 * c2,
      tb + curl * 0.62 + on * (1 - wR) * 0.05 * s1,
      on * 0.02 * s1 + shake * 0.2 * Math.sin(t * 46 - 0.8),
    );
    setR(
      'chest',
      -flex * 0.8 + P.sit * 0.12 + rear * 0.12 - bow * 0.08,
      tb + curl * 0.62 - on * (1 - wR) * 0.05 * s1,
      shake * 0.25 * Math.sin(t * 46 - 1.6),
    );

    // ---- attention
    this.nextLook -= dt;
    if (this.nextLook < 0) {
      this.nextLook = 1.2 + Math.random() * 3.2;
      this.gazeCam = Math.random() < 0.5 ? 1 : 0;
      this.lookT = { y: (Math.random() - 0.5) * 1.5, p: (Math.random() - 0.6) * 0.35 };
      this.tilt = Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) * 0.24 : 0;
    }
    let ly = this.lookT.y * still,
      lp = this.lookT.p * still;
    if ((this.gazeCam || s.portrait) && still > 0.3) {
      ly = clamp(s.camYaw, -1.15, 1.15);
      lp = clamp(-s.camPitch * 0.8, -0.6, 0.35);
    }
    if (moving) {
      ly = clamp(this.turn * 0.22, -0.6, 0.6);
      lp = 0.04;
    }
    if (s.focus && !s.portrait && !eat && !P.sniff) [ly, lp] = s.focus;
    const perk = Math.min(1, (s.alert || 0) * 2) * (1 - P.sleep),
      yawn = act.yawn || 0;
    lp -= yawn * 0.35;
    const scratch = (act.scratch || 0) * (1 - on);
    ly -= scratch * 0.48;
    lp += scratch * 0.28;
    if (P.sleep > 0.3) {
      ly = 0;
      lp = 0;
    }
    this.look.y = damp(this.look.y, ly, 5, dt);
    this.look.p = damp(this.look.p, lp, 5, dt);
    this.tiltV = damp(this.tiltV || 0, (this.tilt || 0) * still * (P.sleep > 0.2 ? 0 : 1), 5, dt);
    for (const eye of this.c.eyes) {
      eye.ball.rotation.y = eye.side * 0.2 + this.look.y * 0.14;
      eye.ball.rotation.x = this.look.p * 0.18;
    }
    const sn = Math.max(P.sniff, eat),
      nod = on * (0.03 * c2 * (1 - wR) - rock * 0.55) + sn * 0.05 * Math.sin(t * (eat ? 11 : 17)),
      L = this.look,
      level = -pitch * 0.55;
    setR(
      'neck',
      level * 0.55 + P.sit * 0.22 + P.lie * -0.06 + sn * 1.02 + bow * -0.3 + nod * 0.4 + L.p * 0.4 + curl * 0.85,
      L.y * 0.42 + curl * 0.55,
      0,
    );
    setR(
      'head',
      level * 0.45 + P.sit * 0.16 + sn * 0.28 - bow * 0.22 + nod + L.p * 0.6 - bark * 0.2 + curl * -0.12 + rear * -0.02,
      L.y * 0.55 + curl * 0.4 + shake * 0.25 * Math.sin(t * 46 - 2.6),
      this.tiltV + shake * 0.55 * Math.sin(t * 46 - 2.4) + curl * 0.28,
    );
    const smile = clamp(Math.sin(t * 0.31) * 3 - 1.2, 0, 1) * (1 - P.sleep) * (1 - sn),
      pantO = this.pant * (1 - P.sleep) * (1 - sn),
      jaw = Math.max(
        pantO * (0.21 + 0.035 * br),
        bark * 0.5,
        eat * (0.1 + 0.1 * Math.sin(t * 22)),
        rear * 0.24,
        this.hold ? 0.16 : 0,
        (0.05 + 0.08 * smile) * (1 - P.sleep) * (1 - sn),
      );
    setR('jaw', Math.max(jaw, yawn * yawn * 0.58), 0, 0);
    const tg = this.c.tongue,
      out = Math.max(pantO, smile * 0.62, rear * 0.8, act.lick || 0) * (this.hold ? 0 : 1);
    tg.position.set(0, this.c.tongueHome.y + 0.0006 * br * out + 0.0032 * smile, this.c.tongueHome.z + out * 0.013);
    tg.rotation.x = out * 0.35 + (act.lick || 0) * -0.9;
    tg.visible = yawn > 0.1 || jaw > 0.035 || out > 0.1;

    // ---- ears and tag swing on springs
    const acc = clamp(this.lastV - (this.lastV = s.vy + bob * 60) || 0, -4, 4),
      back = clamp(v * 0.13, 0, 0.42);
    this.ear.forEach((e, i) => {
      const sd = i ? -1 : 1,
        fz =
          -shake * 1.25 * Math.sin(t * 46 - 3) * 1.5 * sd +
          clamp(this.vy * -0.22, -0.1, 0.75) * this.air +
          rear * 0.22 +
          on * wR * 0.28 * (1 + Math.sin(ph * 6.283 + 1)) +
          Math.abs(this.turn) * 0.035;
      e.vz += ((fz - e.z) * 190 - e.vz * 15) * dt;
      e.vx += ((back + nod * 1.6 - e.x) * 150 - e.vx * 13) * dt;
      e.z += e.vz * dt;
      e.x += e.vx * dt;
      const S = i ? 'R' : 'L',
        hang = clamp(-(pitch * 0 + nod), -0.3, 0.3),
        drop = -this.tiltV * (this.tiltV * sd < 0 ? 0.55 : 0.42);
      /* ears hang straight down when he tips his head, the inner one until it meets his cheek */ setR(
        'ear' + S,
        e.x * 0.7 + hang - perk * 0.26,
        0,
        clamp(e.z, -0.25, 1.25) * sd + bark * 0.1 * sd + drop,
      );
      setR('earT' + S, e.x, 0, clamp(e.z * 0.8, -0.2, 0.9) * sd + drop);
    });
    this.tag.v += ((-pitch * 0.5 - this.turn * 0.1 - this.tag.x) * 170 - this.tag.v * 7 + acc * 30) * dt;
    this.tag.x += this.tag.v * dt;
    this.c.tag.position.z = 0.0595 + (this.c.fur.uniforms.uCoat.value > 0.5 ? 0.021 : 0.029) * P.sit;
    /* sitting pushes the chest out, and the tag rides on top of it */ this.c.tag.rotation.set(
      clamp(this.tag.x, -0.7, 0.7) - 0.62 - P.sit * (this.c.fur.uniforms.uCoat.value > 0.5 ? 0.3 : 0.4),
      0,
      clamp(this.turn * -0.12, -0.5, 0.5),
    );

    // ---- tail: high and happy, wag speed follows mood
    const mood = clamp(this.excite + rear * 0.5 + (still && this.gazeCam ? 0.25 : 0), 0, 1) * (1 - P.sleep);
    this.wag = (this.wag || 0) + dt * lerp(7, 19, mood);
    const amp = lerp(0.05, 0.24, mood) * (1 - P.sleep),
      dn = P.sleep * 0.5 + P.sit * 0.52 + P.lie * 0.42 + (P.sad || 0) * 0.5;
    for (let i = 0; i < 5; i++)
      setR(
        'tail' + i,
        -dn * (i < 2 ? 1.15 : -0.35) + on * wR * 0.13 * (i < 3 ? -1 : 0) + 0.03 * Math.sin(t * 1.3 + i),
        amp * Math.sin(this.wag - i * 0.55) * 0.5 + curl * 0.45,
        amp * Math.sin(this.wag - i * 0.55) * 1.1 + shake * 0.3 * Math.sin(t * 46 - 4 - i),
      );

    // ---- legs
    this.c.group.updateMatrixWorld(true);
    const inv = this.c.group.matrixWorld.clone().invert(),
      wp = new V3(),
      g0 = this.c.group.position.y;
    let sumF = 0,
      sumH = 0,
      low = 0;
    this.steps.length = 0;
    const off = LEGS.map((_, i) => lerp(lerp(GAIT.walk[i], GAIT.trot[i], wT), GAIT.run[i], wR)),
      stance = ((duty * v) / Math.max(freq, 0.5)) * lerp(1, 0.74, wR);
    LEGS.forEach(([fh, S, sd], i) => {
      const front = fh === 'f',
        p = frac(ph + off[i]),
        foot = rest[fh + 'Paw' + S].clone();
      let lift = 0,
        z = 0,
        toe = 0;
      if (on > 0.01) {
        if (p < duty) z = lerp(0.5, -0.5, p / duty);
        else {
          const u = (p - duty) / (1 - duty);
          z = lerp(-0.5, 0.5, u * u * (3 - 2 * u));
          lift = Math.sin(Math.PI * u);
          toe = Math.sin(Math.PI * Math.min(1, u * 1.5));
        }
        const down = p < duty;
        if (down && !this.foot[i].down && on > 0.5 && this.air < 0.3) this.steps.push(i);
        this.foot[i].down = down;
        foot.z += z * (stance + (turnStep ? 0.02 : 0)) * on;
        foot.y += lift * on * lerp(lerp(0.024, 0.032, wT), 0.05, wR) + (turnStep ? 0 : 0);
        foot.x += -sd * 0.012 * wT * on + clamp(this.turn, -3, 3) * 0.004 * z * (front ? 1 : -1);
      }
      // resting shapes
      if (front) {
        foot.z += P.sit * -0.012 + P.lie * 0.105 * (1 - P.sleep * 0.45);
        foot.y -= P.lie * 0.014;
        foot.x += sd * P.lie * 0.012;
        foot.z += bow * 0.09;
        foot.x *= 1 + bow * 0.3;
      } else {
        foot.z += P.sit * 0.062 + P.lie * 0.085;
        foot.x += sd * (P.sit * 0.026 + P.lie * 0.02);
      }
      if (this.air > 0.01) {
        const up = this.vy > 0;
        foot.z += this.air * (front ? (up ? -0.01 : 0.055) : up ? -0.06 : 0.02);
        foot.y += this.air * (front ? (up ? 0.06 : 0.015) : up ? 0.0 : 0.04);
      }
      if (!front && sd > 0) foot.lerp(new V3(0.098, 0.21 + 0.021 * Math.sin(t * 31), 0.095), scratch);
      foot.z += 0.018 * P.sleep * Math.pow(Math.max(0, Math.sin(t * 1.34)), 10) * Math.sin(25 * t + i);
      // ground under this paw
      wp.set(foot.x, 0, foot.z);
      this.c.group.localToWorld(wp);
      let hgt = this.air > 0.5 ? 0 : clamp(s.heightAt(wp.x, wp.z) - g0, -0.3, 0.3);
      this.legY[i] = damp(this.legY[i], hgt, 22, dt);
      hgt = this.legY[i];
      foot.y += hgt;
      front ? (sumF += hgt) : (sumH += hgt);
      low = Math.min(low, hgt);
      const root = b[fh + 'Up' + S].getWorldPosition(new V3()).applyMatrix4(inv);
      if (front && rear > 0.01) {
        const air = root
          .clone()
          .add(
            new V3(sd * 0.006, -0.055 + 0.035 * Math.sin(t * 13 + i * 2.6), 0.085 + 0.02 * Math.cos(t * 13 + i * 2.6)),
          );
        foot.lerp(air, rear);
        toe = rear * 0.7;
      }
      if (front) {
        const e = this.#ik(root, foot, FL1, FL2, new V3(sd * 0.1, 0, -1));
        this.#aim('fUp' + S, FD1[S], e.clone().sub(root));
        this.#aim('fLo' + S, FD2[S], foot.clone().sub(e));
        this.#rot('fPaw' + S, E(toe * 0.9 - P.lie * 0.12, 0, 0));
      } else {
        const flat = Math.max(P.sit, P.lie),
          m = new V3(0, HM.y, HM.z).lerp(new V3(0, 0.006, -0.036), flat);
        m.applyAxisAngle(new V3(1, 0, 0), -toe * 0.5 + clamp(z, -0.5, 0.5) * -0.35 * on * (lift ? 0 : 1));
        const hock = foot.clone().add(m),
          k = this.#ik(root, hock, HL1, HL2, new V3(sd * 0.22, 0.1, 1));
        this.#aim('hUp' + S, HD1[S], k.clone().sub(root));
        this.#aim('hLo' + S, HD2[S], hock.clone().sub(k));
        this.#aim('hMe' + S, HD3, m.clone().negate());
        this.#rot('hPaw' + S, E(toe * 0.8, 0, 0));
      }
    });
    this.slope = damp(this.slope, clamp(Math.atan2((sumH - sumF) / 2, 0.2), -0.6, 0.6), 10, dt);
    this.bodyY = damp(this.bodyY, lerp(sumH / 2, low, 0.35), 14, dt);

    // ---- eyes
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkT = 1.6 + Math.random() * 4;
      this.blinkA = 0.001;
    }
    if (this.blinkA) {
      this.blinkA += dt / 0.17;
      if (this.blinkA >= 1) this.blinkA = 0;
    }
    this.c.setBlink(
      Math.max(
        this.blinkA ? Math.sin(Math.PI * this.blinkA) : 0,
        P.sleep,
        shake * 0.9,
        bark * 0.3,
        (act.lick || 0) * 0.6,
      ),
    );
    for (const e of this.c.eyes) {
      e.ball.rotation.y = e.side * 0.16 + clamp(ly - L.y, -0.3, 0.3) * 0.6;
      e.ball.rotation.x = clamp(lp - L.p, -0.2, 0.2) * -0.5;
    }
  }
}
const d = (a, b) => rest[b].clone().sub(rest[a]),
  FL1 = d('fUpL', 'fLoL').length(),
  FL2 = d('fLoL', 'fPawL').length(),
  HL1 = d('hUpL', 'hLoL').length(),
  HL2 = d('hLoL', 'hMeL').length(),
  HM = d('hPawL', 'hMeL');
const FD1 = {},
  FD2 = {},
  HD1 = {},
  HD2 = {};
for (const S of ['L', 'R']) {
  FD1[S] = d('fUp' + S, 'fLo' + S).normalize();
  FD2[S] = d('fLo' + S, 'fPaw' + S).normalize();
  HD1[S] = d('hUp' + S, 'hLo' + S).normalize();
  HD2[S] = d('hLo' + S, 'hMe' + S).normalize();
}
const HD3 = d('hMeL', 'hPawL').setX(0).normalize();
