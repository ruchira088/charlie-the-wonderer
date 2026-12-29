// Small synthesised soundscape: claws on tile, panting, barks, birds outside.
export class Sound {
  start() {
    if (this.ctx) return;
    const c = (this.ctx = new AudioContext()),
      n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
      d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    this.out = c.createGain();
    this.out.gain.value = 0.55;
    this.out.connect(c.destination);
    this.birdT = 2;
    this.pantT = 0;
  }
  /** a phone call or the lock screen stops the sound; it may only start again after a touch */
  wake() {
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  pause() {
    this.ctx?.suspend().catch(() => {});
  }
  #burst(f, q, len, g, type = 'bandpass', at = 0, output = this.out) {
    const c = this.ctx,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      a = c.createGain(),
      t = c.currentTime + at;
    s.buffer = this.noise;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + Math.min(0.004, len * 0.2));
    a.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b).connect(a).connect(output);
    s.start(t, Math.random());
    s.stop(t + len + 0.02);
  }
  listen(cam, inside) {
    this.camera = cam;
    this.inside = inside;
  }
  at(name, p, gain = 1) {
    if (!this.ctx || !this.camera) return;
    const local = this.camera.worldToLocal(p.clone()),
      distance = local.length();
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = local.x / Math.max(0.5, distance);
    pan.connect(this.out);
    const sounds = {
      bounce: [
        [230, 3, 0.14, 0.55],
        [1050, 1, 0.04, 0.09],
      ],
      lap: [
        [850, 4, 0.11, 0.18],
        [1650, 3, 0.055, 0.11, 0.042],
      ],
      bell: [
        [932, 85, 0.75, 1.3],
        [698, 75, 0.8, 1.2, 0.36],
      ],
      chirp: [
        [3500, 30, 0.16, 0.26],
        [4050, 25, 0.14, 0.23, 0.11],
      ],
      motor: [
        [220, 8, 0.49, 0.19],
        [960, 1, 0.5, 0.034],
      ],
      car: [[170, 1, 0.56, 0.42]],
      rain: [[3400, 0.55, 0.64, 0.09]],
      muffled: [[620, 0.6, 0.64, 0.036]],
      tag: [
        [4800, 30, 0.09, 0.065],
        [6180, 24, 0.06, 0.043, 0.024],
      ],
    };
    for (const [f, q, len, level, delay = 0] of sounds[name]) {
      const a = (level * gain) / (1 + 0.17 * distance);
      this.#burst(f, q, len, a, 'bandpass', delay, pan);
      if (this.inside && ['bell', 'bounce', 'tag'].includes(name))
        this.#burst(f, q, len, a * 0.18, 'bandpass', delay + 0.055, pan);
    }
  }
  step(surface, v) {
    if (!this.ctx) return;
    const k = 0.35 + Math.min(1, v / 2) * 0.65;
    if (surface === 'grass' || surface === 'mat') this.#burst(900, 0.7, 0.07, 0.035 * k);
    else {
      const f = surface === 'wood' ? 2100 : 3700;
      for (let i = 0; i < 2; i++)
        this.#burst(f * (0.85 + Math.random() * 0.4), 5, 0.022, 0.1 * k, 'bandpass', i * 0.009 * Math.random());
      this.#burst(surface === 'wood' ? 170 : 240, 1, 0.05, 0.09 * k);
    }
  }
  bark() {
    if (!this.ctx) return;
    const c = this.ctx;
    for (const at of [0, 0.3]) {
      const t = c.currentTime + at,
        o = c.createOscillator(),
        o2 = c.createOscillator(),
        a = c.createGain(),
        sh = c.createWaveShaper(),
        cv = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = i / 128 - 1;
        cv[i] = Math.tanh(x * 3.5);
      }
      sh.curve = cv;
      o.type = 'sawtooth';
      o2.type = 'triangle';
      const base = 560 + Math.random() * 60;
      for (const [q, m] of [
        [o, 1],
        [o2, 1.51],
      ]) {
        q.frequency.setValueAtTime(base * m * 0.75, t);
        q.frequency.exponentialRampToValueAtTime(base * m * 1.45, t + 0.035);
        q.frequency.exponentialRampToValueAtTime(base * m * 0.7, t + 0.15);
        q.connect(sh);
      }
      a.gain.setValueAtTime(0, t);
      a.gain.linearRampToValueAtTime(0.5, t + 0.012);
      a.gain.exponentialRampToValueAtTime(0.0008, t + 0.17);
      for (const [f, q, g] of [
        [1050, 3, 0.8],
        [2300, 4, 0.5],
        [3900, 5, 0.18],
      ]) {
        const b = c.createBiquadFilter(),
          k = c.createGain();
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = q;
        k.gain.value = g;
        sh.connect(b).connect(k).connect(a);
      }
      a.connect(this.out);
      o.start(t);
      o2.start(t);
      o.stop(t + 0.2);
      o2.stop(t + 0.2);
      this.#burst(1900, 1, 0.1, 0.16, 'bandpass', at);
    }
  }
  shake() {
    if (this.ctx) for (let i = 0; i < 9; i++) this.#burst(700 + (i % 2) * 400, 0.8, 0.07, 0.09, 'bandpass', i * 0.068);
  }
  /** latch and a soft creak on the way open, a thump when it shuts */
  door(type, stage) {
    if (!this.ctx) return;
    if (stage === 'shut') {
      this.#burst(type === 'swing' ? 150 : 210, 0.9, 0.16, 0.34);
      this.#burst(type === 'slide' ? 900 : 1900, 3, 0.04, 0.12);
      return;
    }
    if (type === 'swing') {
      this.#burst(2600, 5, 0.03, 0.12);
      this.#burst(1500, 4, 0.04, 0.1, 'bandpass', 0.07);
      const c = this.ctx,
        t = c.currentTime + 0.15,
        o = c.createOscillator(),
        b = c.createBiquadFilter(),
        a = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(62, t);
      o.frequency.linearRampToValueAtTime(96, t + 0.45);
      b.type = 'bandpass';
      b.frequency.value = 780;
      b.Q.value = 7;
      a.gain.setValueAtTime(0, t);
      a.gain.linearRampToValueAtTime(0.022, t + 0.08);
      a.gain.linearRampToValueAtTime(0, t + 0.5);
      o.connect(b).connect(a).connect(this.out);
      o.start(t);
      o.stop(t + 0.55);
    } else {
      const n = type === 'roll' ? 26 : 9,
        d = type === 'roll' ? 0.1 : 0.13;
      for (let i = 0; i < n; i++)
        this.#burst(
          type === 'roll' ? 330 + 90 * (i % 3) : 520,
          1,
          0.14,
          type === 'roll' ? 0.1 : 0.05,
          'bandpass',
          i * d,
        );
    }
  }
  munch() {
    if (this.ctx) this.#burst(1500 + Math.random() * 1500, 2, 0.05, 0.12);
  }
  update(dt, pant, inside, sleep) {
    if (!this.ctx) return;
    this.pantT -= dt;
    if (pant > 0.4 && this.pantT < 0) {
      this.pantT = 0.235;
      this.in = !this.in;
      this.#burst(this.in ? 1500 : 1050, 0.9, 0.16, 0.035 * pant);
    }
    if (sleep > 0.8 && this.pantT < 0) {
      this.pantT = 2.6;
      this.#burst(420, 1.2, 1.1, 0.03);
    }
    this.birdT -= dt;
    if (this.birdT < 0) {
      this.birdT = 1.5 + Math.random() * 5;
      const c = this.ctx,
        t = c.currentTime,
        k = (2 + Math.random() * 4) | 0,
        f = 2600 + Math.random() * 1800;
      for (let i = 0; i < k; i++) {
        const o = c.createOscillator(),
          a = c.createGain(),
          s = t + i * 0.13;
        o.frequency.setValueAtTime(f, s);
        o.frequency.exponentialRampToValueAtTime(f * (1.1 + Math.random() * 0.3), s + 0.05);
        o.frequency.exponentialRampToValueAtTime(f * 0.9, s + 0.1);
        a.gain.setValueAtTime(0, s);
        a.gain.linearRampToValueAtTime(inside ? 0.004 : 0.016, s + 0.02);
        a.gain.linearRampToValueAtTime(0, s + 0.11);
        o.connect(a).connect(this.out);
        o.start(s);
        o.stop(s + 0.13);
      }
    }
  }
}
