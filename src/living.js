import * as T from 'three';
import { visitors } from './world/visitors.js';
import { U } from './lighting.js';

const V = T.Vector3,
  { damp, clamp, smoothstep } = T.MathUtils;
const door = new V(0.65, 1.15, 6.85);
export class Living {
  auto = false;
  rest = 0;
  dash = 0;
  goal = null;
  cupboardOpen = false;
  hour = 12;
  cycling = true;
  rain = false;
  lamps = false;
  tv = false;
  blinds = false;
  running = false;
  wet = 0;
  alert = 0;
  flight = 0;
  dinner = 1;
  meal = '';
  soundTime = 0;
  elapsed = 0;
  weight = 0;
  constructor(scene, world, snd, phone) {
    this.noon = world.sunDir.clone();
    this.scene = scene;
    this.world = world;
    this.snd = snd;
    const parts = visitors(phone);
    for (const [name, geometry] of Object.entries(parts)) {
      const rain = ['front', 'back'].includes(name);
      const mat = rain
        ? new T.MeshBasicMaterial({
            vertexColors: true,
            side: T.DoubleSide,
            transparent: true,
            opacity: 0.43,
            depthWrite: false,
          })
        : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, emissive: 0x101010 });
      const mesh = (this[name] = new T.Mesh(geometry, mat));
      if (rain) mesh.visible = false;
      else {
        mesh.castShadow = mesh.receiveShadow = true;
        if (!['bird', 'wing', 'car'].includes(name)) mat.envMapIntensity = 0.3;
      }
      scene.add(mesh);
    }
    this.other = this.wing.clone();
    this.other.scale.x = -1;
    this.bird.add(this.wing, this.other);
    this.shelf.position.set(-1.754, 0.48, -4.688);
    this.cupboard.position.set(-1.754, 0.48, -4.607);
    this.stool.position.set(2.37, 0, -3.45);
    this.pillow.position.set(1.38, 0.005, -7.41);
    this.loose = [
      [this.stool, 0.21, 0.26, new V()],
      [this.pillow, 0.18, 0.13, new V()],
      [this.vacuum, 0.165, 0.105, new V()],
    ];
    this.vacuum.position.set(0.82, 0.002, -5.2);
    this.bird.position.set(-1, -0.12, -14.7);
  }
  command(k, toast) {
    if (k === 'goroam') {
      this.auto = !this.auto;
      this.rest = 0;
      toast(this.auto ? 'Charlie is exploring' : 'You lead the way');
    }
    if (k === 'cup') {
      this.cupboardOpen = !this.cupboardOpen;
      toast(this.cupboardOpen ? 'Kitchen cupboard open' : 'Kitchen cupboard closed');
    }
    const options = {
      r: ['rain', 'Rain'],
      i: ['lamps', 'Lights'],
      j: ['tv', 'TV'],
      u: ['blinds', 'Blinds'],
      m: ['running', 'Robot vacuum'],
    };
    if (options[k]) {
      const [field, label] = options[k];
      this[field] = !this[field];
      toast(label + ' · ' + (field === 'blinds' ? (this.blinds ? 'raised' : 'lowered') : this[field] ? 'on' : 'off'));
    }
    if (k === 'n') {
      this.phase = ((this.phase ?? 0) + 1) % 5;
      this.cycling = !this.phase;
      this.hour = [12, 17.5, 0, 6.5, 12][this.phase];
      toast(['Day cycle', 'Golden hour', 'Midnight', 'Sunrise', 'Noon'][this.phase]);
    }
    if (k === 'y') {
      this.rest = 0;
      this.timeout = 3;
      this.alert = 2.5;
      this.snd.at('bell', door);
      toast('Someone at the front door!');
    }
  }

  // Short sight lines only. Manual input always cancels the current trip.
  follow(p, ball, held, dt) {
    if ((this.rest -= dt) > 0) return null;
    this.dash = Math.max(0, this.dash - dt);
    if (this.alert) this.goal = door;
    else if (this.goal === door) this.goal = null;
    if (!this.goal) {
      const sunny = new V(1.45, 0, -8.5);
      if (held) this.goal = new V(0.82, 0.09, -7.81);
      else if (ball.distanceTo(p) < 3) this.goal = ball;
      else if (this.bird.position.distanceTo(p) < 5) this.goal = this.bird.position;
      else if (this.running && p.distanceTo(this.vacuum.position) < 3) this.goal = this.vacuum.position;
      else if (p.distanceTo(sunny) < 3 && this.hour > 8 && this.hour < 17) this.goal = sunny;
      else {
        const angle = Math.random() * Math.PI * 2;
        this.goal = p.clone().add(new V(Math.sin(angle) * 2, 0, Math.cos(angle) * 2));
        if (Math.random() < 0.28) this.dash = 1;
      }
      this.timeout = 4;
    }
    const delta = this.goal.clone().sub(p).setY(0),
      d = delta.length();
    const dir = delta.normalize(),
      ahead = p.clone().addScaledVector(dir, 0.43);
    if (
      d < (this.goal === ball ? 0.19 : 0.34) ||
      (this.timeout -= dt) < 0 ||
      ahead.z > 12.5 ||
      Math.abs(this.world.ground(ahead.x, ahead.z, p.y) - p.y) > 0.16 ||
      this.world.cast(p.clone().setY(p.y + 0.16), dir, 0.48, 0.085) < 0.42
    ) {
      if (d < 0.34 && !held && this.goal !== ball && this.goal !== door && p.distanceTo(new V(1.45, 0, -8.5)) < 0.4)
        this.nap = true;
      this.goal = null;
      this.rest = 3 + Math.random() * 6;
      return null;
    }
    return dir;
  }
  bump(me, dt) {
    const nose = me.p.clone().add(new V(Math.sin(me.yaw) * 0.15, 0, Math.cos(me.yaw) * 0.15));
    for (const [mesh, r, height, v] of this.loose) {
      const q = mesh.position,
        d = q.clone().sub(nose).setY(0),
        gap = r + 0.115 - d.length();
      if (gap > 0 && me.p.y < height && me.p.y > -0.1) {
        v.addScaledVector(d.normalize(), gap * 90 * dt);
        if (mesh === this.vacuum && this.running) mesh.rotation.y = Math.atan2(d.x, d.z);
      }
      if (v.lengthSq() < 1e-6) continue;
      v.clampLength(0, 1.6).multiplyScalar(Math.exp(-dt * (height > 0.2 ? 7 : 5)));
      const trial = q.clone().addScaledVector(v, dt);
      this.world.collide(trial, 0, r, height, 0.02);
      if (Math.abs(this.world.ground(trial.x, trial.z, 0.01, 0, 0.025)) < 0.03) q.copy(trial);
      else v.setScalar(0);
    }
  }
  rebound(p, v) {
    for (const [mesh, r, h, velocity] of this.loose) {
      if (p.y > h + 0.03 || p.y < -0.025) continue;
      const n = p.clone().sub(mesh.position).setY(0),
        d = n.length();
      if (d >= r + 0.03 || !d) continue;
      n.divideScalar(d);
      p.addScaledVector(n, r + 0.03 - d);
      const speed = v.dot(n);
      if (speed < 0) {
        v.addScaledVector(n, -1.52 * speed);
        velocity.addScaledVector(n, 0.13 * speed);
      }
    }
  }
  update(dt, me, cam, ball, held, started, anim) {
    this.cupboard.rotation.y = damp(this.cupboard.rotation.y, this.cupboardOpen ? -1.45 : 0, 5, dt);
    const p = me.p,
      inside = this.world.inside(p);
    if (started && this.cycling) this.hour = (this.hour + dt / 60) % 24;
    const t = (this.elapsed += dt),
      altitude = Math.cos(((this.hour - 12) * Math.PI) / 12);
    const light = smoothstep(altitude, -0.25, 0.55),
      gold = 1 - smoothstep(Math.abs(altitude - 0.09), 0, 0.49);
    const sky = U.daylight.value;
    sky.set(light, gold, this.rain ? 1 : 0, this.lamps ? 1 : 0);
    // Keep the baked indirect light, lower the live sun and lengthen its shadows.
    this.world.sunDir.copy(this.noon);
    this.world.sunDir.y *= 0.32 + 0.68 * smoothstep(altitude, 0, 0.92);
    this.world.sunDir.normalize();
    this.exposure = (0.17 + 0.83 * light) * (this.rain ? 0.72 : 1);
    this.scene.backgroundIntensity = 1.15 * (0.12 + 0.88 * light) * (this.rain ? 0.52 : 1);
    if (anim.action === 'shake') this.wet *= Math.exp(-dt * 4);
    else this.wet = damp(this.wet, this.rain && !inside ? 1 : 0, this.rain && !inside ? 0.35 : 0.045, dt);
    this.weight = damp(this.weight, me.air ? 0 : 0.55 + 0.4 * anim.pose.lie, 12, dt);
    U.contact.value.set(p.x, p.y, p.z, this.weight);
    if (this.meal === 'eat') this.dinner = clamp(me.eating / 3, 0, 1);
    const h = U.household.value;
    h.set(this.dinner, this.meal === 'drink' && me.eating > 0 ? 1 : 0, +this.tv, damp(h.w, +this.blinds, 4, dt));
    this.splash.visible = h.y > 0;
    this.splash.position.set(-3.5315, 0.043 + 0.024 * Math.abs(Math.sin(t * 11)), -3.8164);
    this.splash.rotation.y = t * 3;
    this.front.visible = this.back.visible = this.rain;
    this.front.position.y = this.back.position.y = -((t * 6) % 4);
    this.car.position.set(((t * 8 + 45) % 240) - 120, -0.235, 18.2);
    this.car.visible = Math.abs(this.car.position.x) < 65;
    const robot = this.vacuum,
      q = robot.position;
    if (this.running && started) {
      const next = q.clone().addScaledVector(robot.getWorldDirection(new V()), 0.27 * dt),
        trial = next.clone();
      this.world.collide(trial, 0.001, 0.17, 0.11, 0.015);
      if (
        trial.distanceToSquared(next) > 1e-9 ||
        next.distanceTo(p) < 0.37 ||
        Math.abs(this.world.ground(next.x, next.z, 0, 0, 0.03)) > 0.025
      )
        robot.rotation.y += 2.4 * dt;
      else q.copy(next);
    }
    U.looseA.value.set(q.x, q.z, this.stool.position.x, this.stool.position.z);
    U.looseB.value.set(this.pillow.position.x, this.pillow.position.z, ball.y < 0.075 ? ball.x : 99, ball.z);
    const b = this.bird.position;
    if (!this.flight && started && (p.distanceTo(b) < 1.65 || (anim.action === 'bark' && p.distanceTo(b) < 6))) {
      this.flight = 0.001;
      this.snd.at('chirp', b);
    }
    if (this.flight) this.flight += dt;
    if (this.flight >= 16) this.flight = 0;
    const lift = Math.min(1, this.flight / 2, (16 - this.flight) / 2);
    b.set(-1 - 4 * lift, -0.12 + 4.6 * lift + 0.018 * Math.max(0, Math.sin(t * 4)), -14.7 - 5 * lift);
    this.bird.visible = lift < 1;
    this.bird.rotation.y = this.flight > 0 && this.flight < 8 ? 3.8 : 0.66 + 0.18 * Math.sin(t * 2);
    this.wing.visible = this.other.visible = !!this.flight;
    for (const wing of [this.wing, this.other]) {
      wing.position.y = 0.095;
      wing.rotation.z = wing.scale.x * Math.sin(t * 36) * 0.87;
    }
    this.alert = Math.max(0, this.alert - dt);
    const source = this.alert
      ? door
      : !held && p.distanceTo(ball) < 2.2
        ? ball
        : this.bird.visible && p.distanceTo(b) < 4
          ? b
          : this.running && p.distanceTo(q) < 2
            ? q
            : null;
    this.focus = null;
    if (source) {
      const d = source.clone().sub(p),
        yaw = Math.atan2(d.x, d.z) - me.yaw;
      if (Math.cos(yaw) > -0.12 || this.alert)
        this.focus = [
          clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -1, 1),
          clamp(Math.atan2(0.27 - d.y, Math.hypot(d.x, d.z)), -0.5, 0.48),
        ];
    }
    this.snd.listen(cam, inside);
    if (started && (this.soundTime -= dt) < 0) {
      this.soundTime = 0.31;
      if (this.rain)
        this.snd.at(
          inside &&
            !this.world.doors.list.some(d => (d.ext || d.type === 'slide') && d.k > 0.3 && d.mid.distanceTo(p) < 4)
            ? 'muffled'
            : 'rain',
          p,
        );
      if (this.running && p.distanceTo(q) < 6) this.snd.at('motor', q);
      if (Math.abs(this.car.position.x) < 12 && p.z > 5) this.snd.at('car', this.car.position);
    }
  }
}
