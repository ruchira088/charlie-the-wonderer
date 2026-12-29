import { Living } from './living.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AOPass } from './ao.js';
import { loadCharlie } from './charlie/charlie.js';
import { Animator } from './charlie/animator.js';
import { makeOutfits } from './charlie/outfit.js';
import { loadWorld } from './world/world.js';
import { FloorReflection } from './world/reflect.js';
import { makeTurf } from './world/grass.js';
import { PLAN } from './world/house.js';
import { charlieLit, U } from './lighting.js';
import { Sound } from './audio.js';
import { touchControls, todo, photo, tap } from './ui.js';
import { isTouch, PHONE, SLIM, T as TIER, Pace, allWell, store, lighten, emptyOut } from './tier.js';

const { gx, gz, ux, uz } = PLAN,
  $ = i => document.getElementById(i),
  Q = new URLSearchParams(location.search),
  TEST = Q.has('test'),
  { damp, clamp } = THREE.MathUtils,
  V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: TEST,
});
document.body.prepend(renderer.domElement);
const TM = { a: THREE.AgXToneMapping, n: THREE.NeutralToneMapping, c: THREE.ACESFilmicToneMapping }[
  new URLSearchParams(location.search).get('tm') || 'c'
];
renderer.toneMapping = TM;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(44, 1, 0.03, 420),
  bar = $('bar').firstElementChild,
  prog = v => (bar.style.width = v * 100 + '%');
const rt = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: TIER.samples,
    depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType),
  }),
  composer = new EffectComposer(renderer, rt);
{
  const p = composer.renderTarget1;
  p.samples = 0;
  p.depthBuffer = false;
  p.depthTexture = null;
}
/* the scene is drawn into the other one; this only passes finished pictures along */ composer.addPass(
  new RenderPass(scene, cam),
);
const ao = new AOPass(cam);
composer.addPass(ao);
if (TIER.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.045, 0.5, 2.2));
composer.addPass(new OutputPass());

prog(0.15);
const charlie = await loadCharlie();
prog(0.35);
$('msg').textContent = 'Tidying the house…';
await new Promise(r => setTimeout(r, 20));
const world = await loadWorld(scene, renderer, v => prog(0.35 + v * 0.5));
scene.add(charlie.scene);
const anim = new Animator(charlie),
  dress = makeOutfits(charlie),
  snd = new Sound(),
  life = new Living(scene, world, snd, PHONE);
lighten(scene, [...world.big, charlie.fur.uniforms.uCurves.value]);

// ---------- sun ----------
const sun = new THREE.DirectionalLight(new THREE.Color(world.sunE.x, world.sunE.y, world.sunE.z), 1);
sun.castShadow = true;
sun.shadow.mapSize.set(TIER.shadow, TIER.shadow);
const SE = TIER.sunHalf;
Object.assign(sun.shadow.camera, { left: -SE, right: SE, top: SE, bottom: -SE, near: 1, far: 60 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.012;
sun.shadow.radius = 1.6;
sun.shadow.camera.layers.enable(1);
scene.add(sun, sun.target);
const turf = makeTurf(
  [
    // x0 z0 x1 z1, height of the ground, 0 = the laid turf, 1 = council grass
    [-7.63, -16.65, 6.55, -13.35, -0.116, 0],
    [gx(1040), gz(2175), 6.95, 12.6, -0.116, 0],
    [-2.1, 14.1, 15.1, 15.8, -0.14, 1],
    [-16.2, 14.1, -7.7, 15.8, -0.14, 1],
    [7.4, 8.4, 14.6, 12.6, -0.126, 1],
    [-13, 8.6, -8.4, 12.6, -0.126, 1],
  ],
  world.sunDir,
  world.sunE,
);
scene.add(turf.mesh);
const mirror = new FloorReflection(world.reflectM);

// ---------- ball and hidden treats ----------
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.03, 32, 24),
  charlieLit(new THREE.MeshStandardMaterial({ color: 0xc8d62a, roughness: 0.9 }), 0.3, s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=normalize(position);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n float sm=abs(vO.y-.55*sin(2.*atan(vO.z,vO.x))*sqrt(1.-vO.y*vO.y)); diffuseColor.rgb=mix(vec3(.85),diffuseColor.rgb,smoothstep(.03,.06,sm));',
      );
  }),
);
ball.castShadow = true;
scene.add(ball);
const bv = new V3();
ball.position.set(1.2, 0.03, -6.4);
let held = false,
  grabWait = 0,
  fetching = false;
const biscuit = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.012, -0.005);
    s.absarc(-0.015, -0.0065, 0.0065, 0, -Math.PI * 1.1, true);
    s.absarc(-0.015, 0.0065, 0.0065, Math.PI * 1.1, 0, true);
    s.lineTo(0.012, 0.005);
    s.absarc(0.015, 0.0065, 0.0065, Math.PI, -0.3, true);
    s.absarc(0.015, -0.0065, 0.0065, 0.3, Math.PI, true);
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.006,
      bevelSize: 0.0018,
      bevelThickness: 0.0018,
      bevelSegments: 3,
      curveSegments: 10,
    });
  })(),
  bm = new THREE.MeshStandardMaterial({ color: 0xb0763a, roughness: 0.85 });
const HUNTS = [
  [
    [gx(545), gz(330)],
    [gx(470), gz(1180)],
    [gx(1330), gz(1080)],
    [gx(1385), gz(1470)],
    [gx(1330), gz(2030)],
    [gx(800), gz(1420)],
    [5.9, -15.9],
    [-7.2, -4],
    [gx(1130), gz(330), 0.1],
    [ux(170), uz(1000), 3],
    [ux(315), uz(330), 3],
    [ux(1090), uz(330), 3],
    [ux(1310), uz(800), 3],
    [ux(1060), uz(1180), 3],
    [ux(680), uz(2110), 3],
  ],
  [
    [-2.9, 10],
    [-2.9, -15.8],
    [2.7, 10.6],
    [-4.9, 3],
    [2, 3.9, 3],
    [0.5, -5.2, 3],
    [1.3, -7.3, 3],
    [-2.5, -7.1],
    [4.7, 1, 3],
    [2.9, 4.6],
    [-0.6, -4],
    [-0.7, 5.7],
    [-3.5, -5.1, 3],
    [2.7, -3, 3],
    [1.5, -7],
  ],
  [
    [-7.2, 8.3],
    [-7.5, -12.6],
    [2.8, -15.2],
    [-0.6, -6.2, 3],
    [-3.5, 5.4],
    [5.3, 5.2],
    [-6.5, 0],
    [-6, 5.3],
    [0.1, -9.4],
    [-0.2, 0.1, 3],
    [2.8, -5.8],
    [2, 2],
    [4.8, -0.5],
    [2.2, 5.8],
    [0.3, 1.6, 3],
  ],
];
let hunt = 0;
const treats = HUNTS[0].map(([x, z, y = 0]) => {
  const m = new THREE.Mesh(biscuit, bm);
  m.castShadow = true;
  m.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
  m.scale.setScalar(1.35);
  m.position.set(x, world.ground(x, z, y + 0.1) + 0.003, z);
  scene.add(m);
  return m;
});
// a small glint marks treats that are near, and sniffing sends a wisp of scent towards the closest one
const spark = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  const dot = (r, a) => {
    const d = g.createRadialGradient(0, 0, 0, 0, 0, r);
    d.addColorStop(0, `rgba(255,255,255,${a})`);
    d.addColorStop(0.35, `rgba(255,255,255,${a * 0.3})`);
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
  };
  dot(26, 1);
  for (const a of [0, Math.PI / 2]) {
    g.save();
    g.rotate(a);
    g.scale(1, 0.07);
    dot(63, 0.9);
    g.restore();
  }
  return new THREE.CanvasTexture(c);
})();
const glow = n => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: spark,
      color: 0xffd9a0,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  s.visible = false;
  scene.add(s);
  world.noMirror.push(s);
  return s;
};
const mark = glow(),
  glints = treats.map(glow),
  wisp = Array.from({ length: 9 }, glow);
let scent = 0,
  walked = 0,
  smell = null;
function hints(dt) {
  const T = U.uTime.value,
    ex = 1 / renderer.toneMappingExposure,
    head = charlie.bones.head.matrixWorld.elements;
  let near = null,
    nd = 1e9;
  treats.forEach((t, i) => {
    const d = t.position.distanceTo(me.p),
      s = glints[i],
      k = clamp((4.5 - d) / 1.5, 0, 1) * clamp((d - 0.15) / 0.25, 0, 1),
      up = Math.abs(t.position.y - me.p.y) > 1.5,
      pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(T * 2.3 + i * 1.9), 3);
    s.visible = t.visible && k > 0.01 && !up;
    if (s.visible) {
      s.position.copy(t.position).y += 0.035;
      s.scale.setScalar(0.075 + 0.05 * pulse);
      s.material.opacity = k * pulse;
      s.material.color.setRGB(1.5 * ex, 1.15 * ex, 0.7 * ex);
    }
    if (t.visible) {
      const w = d + (up ? 100 : 0);
      if (w < nd) {
        nd = w;
        near = t;
      }
    }
  });
  {
    const d = ball.position.distanceTo(me.p),
      k = held ? 0 : clamp((d - 0.8) / 0.8, 0, 1) * (fetching ? 1 : clamp((6 - d) / 2, 0, 1) * 0.6);
    mark.visible = started && k > 0.02;
    if (mark.visible) {
      mark.position.copy(ball.position).y += 0.1 + 0.02 * Math.sin(T * 4);
      mark.scale.setScalar(0.1 + 0.02 * d + 0.03 * Math.sin(T * 4));
      mark.material.opacity = k * 0.9;
      mark.material.color.setRGB(1.5 * ex, 1.9 * ex, 0.5 * ex);
    }
  } // shows where the ball lies, even in long grass
  smell = near && nd < 1.4 && scent > 0.7 && !me.idling ? near : null;
  const was = scent;
  scent = me.mode === 'sniff' && started ? scent + dt : 0;
  if (scent > 0.35 && was <= 0.35)
    toast(
      !near
        ? 'No treats left to find'
        : nd > 100
          ? `Smells like treats ${near.position.y > me.p.y ? 'upstairs' : 'downstairs'}`
          : nd < 1.4
            ? 'A treat! He can smell it'
            : nd < 4
              ? 'A treat, very close'
              : 'A treat, that way',
    );
  const dx = near ? near.position.x - head[12] : 0,
    dz = near ? near.position.z - head[14] : 0,
    L = Math.hypot(dx, dz) || 1,
    reach = Math.min(L, 1.3);
  wisp.forEach((s, i) => {
    const u = (T * 0.45 + i / wisp.length) % 1;
    s.visible = scent > 0.35 && !!near && nd < 100;
    if (!s.visible) return;
    const r = 0.1 + u * reach,
      w = Math.sin(u * 9 + T * 1.5) * 0.025;
    s.position.set(
      head[12] + (dx / L) * r - (dz / L) * w,
      me.p.y + 0.1 + 0.035 * Math.sin(u * 7 + i),
      head[14] + (dz / L) * r + (dx / L) * w,
    );
    s.scale.setScalar(0.05 + 0.05 * u);
    s.material.opacity = Math.sin(u * Math.PI) * Math.min(1, (scent - 0.35) * 2);
    s.material.color.setRGB(2.6 * ex, 2 * ex, 1.2 * ex);
  });
  // the list of keys steps aside once walking comes naturally
  if (started && !TEST && !isTouch && walked < 3 && (walked += me.v * dt) >= 3) document.body.classList.add('quiet');
}
const day = todo((what, all) => setTimeout(() => toast(all ? 'What a day. Best dog ever!' : `Done: ${what}`), 900));
let got = 0;
const showTreats = () => ($('treats').textContent = `Treats ${got} / ${treats.length}`);
showTreats();
/** all found: a victory lap, then somebody hides a fresh set */
function allFound() {
  day.did('treats');
  toast('Every treat found. Good dog, Charlie!');
  setTimeout(() => {
    stand();
    me.spin = Math.PI * 6;
    snd.bark();
    anim.play('rear', 2.2);
  }, 1300);
  setTimeout(() => {
    hunt = (hunt + 1) % HUNTS.length;
    HUNTS[hunt].forEach(([x, z, y = 0], i) => {
      treats[i].position.set(x, world.ground(x, z, y + 0.1) + 0.003, z);
      treats[i].visible = true;
    });
    got = 0;
    showTreats();
    toast('Someone has hidden more treats…');
  }, 7500);
}

// ---------- player ----------
const me = { p: new V3(gx(935), 0, gz(1790)), yaw: Math.PI, vy: 0, v: 0, air: false, mode: null, outfit: 0, spin: 0 },
  view = { yaw: 0.5, pitch: 0.27, dist: 1.25, mode: 0, y: 0.22 },
  keys = new Set(),
  pos = charlie.group.position;
let toastT = 0,
  spot = null,
  still = 0;
const toast = t => {
  $('toast').textContent = t;
  $('toast').style.opacity = 1;
  toastT = 2.6;
};
const stand = () => {
    me.mode = null;
    anim.want = {};
  },
  pose = m => {
    if (me.mode === m) return stand();
    me.mode = m;
    anim.want = m === 'sleep' ? { lie: 1, sleep: 1 } : { [m]: 1 };
  };
anim.onPlay = n => {
  if (n === 'bark') snd.bark();
  if (n === 'shake') snd.shake();
};
const touchStop = () => {
  me.idle = 0;
  life.rest = 4;
  life.dash = 0;
  life.goal = null;
  if (me.idling) {
    me.idling = false;
    stand();
  }
};
const press = k => {
  touchStop();
  if (snaps.on() && k !== 'p') {
    if (k === 'enter') snaps.save();
    return;
  }
  life.command(k, toast);
  if (k === 'y' && me.mode === 'sleep') stand();
  if (k === 'k' && (held || ball.position.distanceTo(me.p) < 0.58)) {
    held = anim.hold = fetching = false;
    grabWait = 0.62;
    bv.set(Math.sin(me.yaw) * 1.7, 0.55, Math.cos(me.yaw) * 1.7);
    anim.play('bow', 0.55);
    snd.at('bounce', ball.position, 0.45);
  }
  if (k === 'space') {
    if (!me.air) {
      stand();
      me.vy = 3.55;
      me.air = true;
    }
  }
  if (k === 'c') pose('sit');
  if (k === 'z') pose('lie');
  if (k === 'b') {
    anim.play('bark', 0.62);
    if (me.p.z > 7.6) day.did('street');
  }
  if (k === 'x') anim.play('shake', 1.15);
  if (k === 'f') {
    stand();
    anim.play('rear', 2.6);
  }
  if (k === 'q' && !me.spin) {
    stand();
    me.spin = Math.PI * 4;
    if (me.p.z < -13.3) day.did('lawn');
  }
  if (k === 'g') {
    pose('sniff');
    me.sniffT = 9;
  }
  if (k === 'o') {
    me.outfit = (me.outfit + 1) % 3;
    dress(me.outfit);
    if (me.outfit === 1) day.did('jumper');
    toast(['Just fluff', 'The red jumper', 'The plaid coat'][me.outfit]);
  }
  if (k === 'v') {
    view.mode = (view.mode + 1) % 3;
    [view.dist, view.pitch] = [
      [1.25, 0.27],
      [0.52, 0.1],
      [2.4, 0.42],
    ][view.mode];
    view.yaw = me.yaw + (view.mode === 1 ? 0.55 : view.mode === 2 ? Math.PI : view.yaw - me.yaw);
  }
  if (k === 'p') snaps.toggle();
  if (k === 'l') day.toggle();
  if (k === 'h') {
    walked = 3;
    document.body.classList.toggle('quiet');
  }
  if (k === 't') {
    held = false;
    fetching = true;
    if (me.mode) stand();
    anim.hold = false;
    grabWait = 1;
    const d = new V3(-Math.sin(view.yaw), 0, -Math.cos(view.yaw));
    ball.position
      .copy(pos)
      .addScaledVector(d, 0.3)
      .setY(pos.y + 0.45);
    bv.copy(d).multiplyScalar(4.2).setY(2.1);
  }
  if (k === 'e') {
    if (held && spot?.kind !== 'door') {
      held = false;
      anim.hold = false;
      grabWait = 1.2;
      bv.set(Math.sin(me.yaw) * 0.4, 0.3, Math.cos(me.yaw) * 0.4);
    } else if (spot?.kind === 'door') {
      const D = spot.door,
        open = !D.want;
      if (me.mode) stand();
      if (open && D.type === 'swing' && D.k < 0.02) {
        me.yaw = Math.atan2(D.X ? 0 : D.c - me.p.x, D.X ? D.c - me.p.z : 0);
        anim.play('rear', 1.05);
      }
      world.doors.toggle(D, me.p, open && D.type === 'swing' && D.k < 0.02 ? 0.45 : 0);
      if (open || D.type !== 'swing') snd.door(D.type, 'move');
    } else if (spot) {
      if (spot.kind === 'eat' || spot.kind === 'drink') {
        if (me.eating > 0) return;
        stand();
        me.yaw = Math.atan2(spot.p[0] - me.p.x, spot.p[2] - me.p.z);
        anim.play('eat', 3.2);
        life.meal = spot.kind;
        me.eating = 3;
        day.did(spot.kind);
      } else if (me.mode === 'sleep') stand();
      else {
        me.goto = new V3(...spot.p);
        me.gotoName = spot.label;
        me.mode = null;
      }
    }
  }
};
const MAP = {
  Digit1: 'goroam',
  Digit2: 'cup',
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'space',
  Enter: 'enter',
};
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return;
  const k = MAP[e.code] || (e.code.startsWith('Key') ? e.code[3].toLowerCase() : 0);
  if (!k) return;
  if (e.code.startsWith('Arrow') || k === 'space') e.preventDefault();
  if (!e.repeat && started) press(k);
  keys.add(k);
});
addEventListener('keyup', e => keys.delete(MAP[e.code]));
addEventListener('blur', () => keys.clear());
let started = TEST;
const el = renderer.domElement,
  fingers = new Map(),
  stick = touchControls(k => started && press(k));
const snaps = photo(
  done => {
    if (PHONE) {
      sharp = SLIM ? 2 : 3;
      charlie.fur.share = 1;
      resize();
    }
    draw(1 / 60);
    draw(1 / 60);
    el.toBlob(
      b => {
        if (PHONE) {
          sharp = 0;
          charlie.fur.share = pace.now[1];
          resize();
        }
        done(b);
      },
      'image/jpeg',
      0.94,
    );
  },
  t => toast(t),
);
let sharp = 0; // photos are worth more pixels than a moving picture
const busy = () => sharp > 0;
tap($('ask'), () => {
  press('e');
  $('ask').blur();
});
el.addEventListener('pointerdown', e => {
  try {
    el.setPointerCapture(e.pointerId);
  } catch {
    /* a synthetic pointer */
  }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => fingers.delete(e.pointerId));
el.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = e.clientX - f[0],
    dy = e.clientY - f[1];
  if (fingers.size > 1) {
    const o = [...fingers].find(([i]) => i !== e.pointerId)[1],
      was = Math.hypot(f[0] - o[0], f[1] - o[1]),
      now = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    if (was > 9) view.dist = clamp((view.dist * was) / Math.max(now, 9), 0.34, 4.5);
  } else {
    const k = e.pointerType === 'touch' ? 1.35 : 1;
    view.yaw -= dx * 0.0052 * k;
    view.pitch = clamp(view.pitch + dy * 0.004 * k, -0.22, 1.35);
  }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  view.touched = 2.5;
  me.idle = 0;
});
el.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    view.dist = clamp(view.dist * Math.exp(e.deltaY * 0.0011), 0.34, 4.5);
  },
  { passive: false },
);
$('go').onclick = () => {
  snd.start();
  started = true;
  $('load').style.opacity = 0;
  $('load').style.pointerEvents = 'none';
  setTimeout(() => $('load').remove(), 1000);
  el.focus();
};

function resize() {
  const w = innerWidth,
    h = innerHeight,
    pr = TEST
      ? +(Q.get('pr') || 1)
      : PHONE
        ? Math.min(devicePixelRatio, sharp || pace.now[0])
        : Math.min(devicePixelRatio, 2) * quality;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  cam.aspect = w / h;
  tallK = Math.max(1, 0.68 / cam.aspect);
  cam.updateProjectionMatrix();
  mirror.resize(w * pr, h * pr);
}
let quality = 1,
  tallK = 1;
const pace =
  PHONE &&
  new Pace(() => {
    charlie.fur.share = pace.now[1];
    resize();
  });
charlie.fur.share = PHONE ? pace.now[1] : 1;
addEventListener('resize', resize);
resize();
// a phone held upright needs a taller view, or there is no room left beside Charlie
const fovNow = f => (2 * Math.atan(Math.tan((f * Math.PI) / 360) * tallK) * 180) / Math.PI;

const input = new V3(),
  tmp = new V3(),
  target = new V3(),
  eye = new V3(),
  face = new V3(),
  angle = a => Math.atan2(Math.sin(a), Math.cos(a)); /** no backrest, arm or wall between him and the seat */
const wayUp = p => {
  const x = me.p.x,
    z = me.p.z,
    dx = p[0] - x,
    dz = p[2] - z,
    L = Math.hypot(dx, dz),
    end = 1 - 0.3 / L,
    y = p[1] + 0.1;
  if (L < 0.35) return true;
  return !world.B.colliders.some(c => {
    // cushions within 30 cm of the spot don't count
    if (c.off || c.y0 > y || c.y1 < y) return false;
    let a = 0,
      b = end;
    for (const [o, d, lo, hi] of [
      [x, dx, c.x0, c.x1],
      [z, dz, c.z0, c.z1],
    ]) {
      if (Math.abs(d) < 1e-6) {
        if (o < lo || o > hi) return false;
        continue;
      }
      const s = (lo - o) / d,
        t = (hi - o) / d;
      a = Math.max(a, Math.min(s, t));
      b = Math.min(b, Math.max(s, t));
    }
    return a < b;
  });
};
let tip = 0;
const probe = new V3(),
  hold = new V3(),
  rel = new V3(),
  UP = new V3(0, 1, 0),
  BODY = [
    [0.1, 0.09],
    [-0.115, 0.098],
    [0, 0.08],
  ]; // circles along his spine: chest, rump with the tail, belly
const keepOut = (o, r, h, step) => {
  const x = me.p.x + Math.sin(me.yaw) * o,
    z = me.p.z + Math.cos(me.yaw) * o;
  tmp.set(x, 0, z);
  world.collide(tmp, me.p.y, r, h, step);
  me.p.x += tmp.x - x;
  me.p.z += tmp.z - z;
};
/**
 * nose to nose with a door frame, a table leg or the end of a wall: slip round the nearer side instead of pushing at
 * it
 */
function sidestep(x0, z0, dt) {
  const s = Math.sin(me.yaw),
    c = Math.cos(me.yaw);
  if ((me.p.x - x0) * s + (me.p.z - z0) * c > me.v * dt * 0.35) return;
  const free = (f, o, r, h) => !world.collide(tmp.set(me.p.x + s * f + c * o, 0, me.p.z + c * f - s * o), me.p.y, r, h);
  for (let o = 0.03; o < 0.24; o += 0.03)
    for (const e of [me.side || 1, -(me.side || 1)])
      if (
        free(0.2, o * e, 0.085) &&
        free(0.295, o * e, 0.055, 0.33) &&
        free(0, o * e, 0.08) &&
        free(0.05, o * e * 0.5, 0.07)
      ) {
        const k = Math.min(o, Math.max(me.v, 0.5) * 0.8 * dt) * e;
        me.side = e;
        me.p.x += c * k;
        me.p.z -= s * k;
        return;
      }
}
let stairs,
  lift = 0,
  back = 0,
  rise = 0,
  camD = 1.2,
  shade = 1,
  expo = 0.8,
  sm = new V3().copy(me.p),
  pitchG = 0;
function step(dt) {
  // steering, relative to the camera
  input.set(
    (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0),
    0,
    (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0),
  );
  if (stick.on) input.set(stick.x, 0, stick.y);
  const running = keys.has('run') || stick.run,
    amount = stick.on ? clamp(input.length() * 1.05, 0.3, 1) : 1;
  if (input.lengthSq()) touchStop();
  let want = 0,
    turn = 0;
  if (me.eating > 0) {
    me.eating = Math.max(0, me.eating - dt);
    if (Math.random() < dt * 7) life.meal === 'drink' ? snd.at('lap', me.p) : snd.munch();
    input.set(0, 0, 0);
  }
  // the nose comes up by itself after a while, or as soon as he runs
  if (me.mode === 'sniff' && !me.idling && ((me.sniffT -= dt) < 0 || (running && input.lengthSq()))) stand();
  if (input.lengthSq()) {
    if (me.mode && me.mode !== 'sniff') stand();
    me.goto = null;
    input.normalize().applyAxisAngle(new V3(0, 1, 0), view.yaw);
    want = running ? (stairs !== undefined ? 1.9 : 3.0) : (me.mode === 'sniff' ? 0.55 : 1.05) * amount;
  } else if (me.goto) {
    input.copy(me.goto).sub(me.p).setY(0);
    const d = input.length();
    if (me.goto.y - me.p.y > 0.2 && !me.air && d < 1.65) {
      me.vy = 3.55;
      me.air = true;
    }
    if (d < 0.07) {
      me.goto = null;
      input.set(0, 0, 0);
      pose('sleep');
      toast('Zzz…');
      day.did({ "Charlie's bed": 'bed', 'The good couch': 'couch', 'Your bed': 'big' }[me.gotoName]);
    } else {
      input.normalize();
      want = Math.min(0.8, d * 3 + 0.15);
      if ((me.stuck = (me.stuck || 0) + dt) > 6) {
        me.goto = null;
        me.stuck = 0;
      }
    }
  } else me.stuck = 0;
  if (smell && me.mode === 'sniff' && !input.lengthSq()) {
    input.copy(smell.position).sub(me.p).setY(0);
    if (input.length() > 0.05) {
      input.normalize();
      want = 0.5;
    } else input.set(0, 0, 0);
  } // nose down, he follows the scent the last bit by himself
  if (fetching && input.lengthSq() && !stairs) {
    tmp.copy(ball.position).sub(me.p).setY(0);
    const d = tmp.length();
    if (d < 1.1 && d > 0.02) {
      tmp.divideScalar(d);
      if (tmp.dot(input) > 0.45) {
        input.lerp(tmp, 0.7).normalize();
        want = Math.min(want, d * 2.6 + 0.5);
      }
    }
  } // close to the ball he slows and lines himself up
  if (
    life.auto &&
    started &&
    !snaps.on() &&
    !input.lengthSq() &&
    !me.goto &&
    !me.mode &&
    !me.air &&
    !me.spin &&
    !(me.eating > 0) &&
    stairs === undefined
  ) {
    const aim = life.follow(me.p, ball.position, held, dt);
    if (life.nap) {
      life.nap = false;
      me.idling = true;
      pose('sleep');
    }
    if (aim) {
      input.copy(aim);
      want = life.alert ? 1.8 : life.dash ? 2.7 : 0.9;
    }
  }
  if (input.lengthSq()) {
    const da = angle(Math.atan2(input.x, input.z) - me.yaw),
      rate = me.v > 1.6 ? 7 : 8.5;
    turn = clamp(da * 7, -rate, rate);
    me.yaw += turn * dt;
    want *= clamp(Math.cos(da) * 1.2, 0.12, 1);
  }
  if (me.spin) {
    const d = Math.min(me.spin, 11 * dt);
    me.spin -= d;
    if (me.spin < 0.01) me.spin = 0;
    me.yaw += d;
    turn = 8;
    want = Math.max(want, 0.55);
  }
  if (anim.action === 'rear' || anim.action === 'shake') want = 0;
  me.v = damp(me.v, want, want > me.v ? 5.5 : 9, dt);
  const wasX = me.p.x,
    wasZ = me.p.z;
  me.p.x += Math.sin(me.yaw) * me.v * dt;
  me.p.z += Math.cos(me.yaw) * me.v * dt;
  world.doors.update(
    dt,
    [0.1, -0.1, 0.2].map(o => [me.p.x + Math.sin(me.yaw) * o, me.p.z + Math.cos(me.yaw) * o]),
    me.p.y,
    0.085,
    D => {
      if (!D.want) snd.door(D.type, 'shut');
    },
    want > 0.25,
  );
  // body is a capsule: keep both chest and rump clear of walls
  for (const [o, r] of BODY) keepOut(o, r, 0.31);
  if (!me.eating) keepOut(0.195, 0.062, 0.33, stairs !== undefined ? 0.5 : 0.2); // and the muzzle
  if (want > 0.2 && !me.eating) sidestep(wasX, wasZ, dt);
  stairs = world.ramp(me.p.x, me.p.z, me.p.y);
  const g =
    stairs ??
    Math.max(
      world.ground(me.p.x, me.p.z, me.p.y),
      world.ground(me.p.x + Math.sin(me.yaw) * 0.07, me.p.z + Math.cos(me.yaw) * 0.07, me.p.y),
    );
  if (me.air) {
    me.vy -= 9.8 * dt;
    {
      const top = world.headroom(me.p.x, me.p.z, me.p.y);
      me.p.y += me.vy * dt;
      if (me.p.y > top && me.vy > 0) {
        me.p.y = Math.max(top, me.p.y - me.vy * dt);
        me.vy = 0;
      }
    }
    if (me.p.y <= g && me.vy < 0) {
      me.p.y = g;
      me.air = false;
      me.vy = 0;
      snd.step(world.surface(me.p.x, me.p.z, me.p.y), 2.5);
    }
  } else if (g < me.p.y - 0.3) {
    me.air = true;
    me.vy = 0;
  } else me.p.y = damp(me.p.y, g, stairs !== undefined ? 40 : g > me.p.y ? 16 : 13, dt);
  me.p.x = clamp(me.p.x, -15, 15);
  me.p.z = Math.min(me.p.z, 17);
  life.bump(me, dt);
  // The pose follows the compressed fabric. Keep the collision surface stable.
  me.sink = damp(
    me.sink || 0,
    !me.air &&
      anim.pose.lie > 0.1 &&
      world.B.spots.some(s => ['nap', 'bed'].includes(s.kind) && me.p.distanceTo(tmp.fromArray(s.p)) < 0.42)
      ? 0.018 * anim.pose.lie
      : 0,
    10,
    dt,
  );
  pos.copy(me.p);
  pos.y -= me.sink;
  charlie.group.rotation.y = me.yaw;

  // ball
  grabWait -= dt;
  if (!held) ball.scale.setScalar(1);
  if (held) {
    charlie.bones.jaw.updateWorldMatrix(true, false);
    ball.position.set(0, -0.019, 0.046).applyMatrix4(charlie.bones.jaw.matrixWorld);
  } else {
    // Keep a fast throw from skipping across thin door leaves between frames.
    const slices = clamp(Math.ceil((bv.length() * dt) / 0.025), 1, 16),
      sub = dt / slices;
    for (let j = 0; j < slices; j++) {
      bv.y -= 9.8 * sub;
      ball.position.addScaledVector(bv, sub);
      const f = world.ground(ball.position.x, ball.position.z, ball.position.y, 0, 0.02) + 0.03;
      if (ball.position.y < f) {
        ball.position.y = f;
        const floor = world.surface(ball.position.x, ball.position.z, f - 0.03),
          soft = floor === 'grass' || floor === 'mat';
        if (bv.y < -0.6) snd.at('bounce', ball.position, Math.min(1, -bv.y * 0.32) * (soft ? 0.35 : 1));
        bv.y = Math.abs(bv.y) > 0.5 ? -bv.y * (soft ? 0.31 : floor === 'wood' ? 0.54 : 0.62) : 0;
        const k = Math.exp(-sub * (soft ? 4.8 : bv.y ? 3 : floor === 'wood' ? 1.65 : 1.3));
        bv.x *= k;
        bv.z *= k;
      }
      tmp.copy(ball.position);
      world.collide(tmp, ball.position.y - 0.03, 0.03, 0.06, 0.02);
      if (tmp.x !== ball.position.x) bv.x = -bv.x * 0.55;
      if (tmp.z !== ball.position.z) bv.z = -bv.z * 0.55;
      ball.position.x = tmp.x;
      ball.position.z = tmp.z;
      ball.rotation.x += (bv.z * sub) / 0.03;
      ball.rotation.z -= (bv.x * sub) / 0.03;
      life.rebound(ball.position, bv);
    }
    tmp.set(me.p.x + Math.sin(me.yaw) * 0.17, me.p.y + 0.1, me.p.z + Math.cos(me.yaw) * 0.17);

    if (grabWait < 0 && tmp.distanceTo(ball.position) < 0.17 + Math.min(0.08, me.v * 0.028)) {
      held = true;
      anim.hold = true;
      ball.scale.setScalar(0.86);
      if (fetching) {
        fetching = false;
        day.did('fetch');
        toast(isTouch ? 'Got it! Tap Ball to go again' : 'Got it! Press T to go again');
      } else toast('Got the ball!');
    }
  }
  for (const t of treats)
    if (t.visible) {
      tmp.set(me.p.x + Math.sin(me.yaw) * 0.16, me.p.y, me.p.z + Math.cos(me.yaw) * 0.16);
      if (Math.hypot(t.position.x - tmp.x, t.position.z - tmp.z) < 0.32 && Math.abs(t.position.y - me.p.y) < 0.25) {
        t.visible = false;
        got++;
        showTreats();
        anim.play('eat', 0.9);
        snd.munch();
        setTimeout(() => snd.munch(), 160);
        got === treats.length ? allFound() : toast('Yum!');
      }
    }
  // things to do nearby
  spot = null;
  if (!me.goto && started) {
    let best = 1;
    const fx = Math.sin(me.yaw),
      fz = Math.cos(me.yaw),
      facing = (x, z) => {
        const X = x - me.p.x,
          Z = z - me.p.z;
        return 0.3 * (1 - (X * fx + Z * fz) / (Math.hypot(X, Z) + 0.12));
      };
    for (const s of world.B.spots) {
      const bowl = s.kind === 'eat' || s.kind === 'drink' ? 0.15 : 0,
        q = Math.hypot(s.p[0] - me.p.x - fx * bowl, s.p[2] - me.p.z - fz * bowl) / s.r,
        d = q >= 1 ? 9 : q * 0.7 + facing(s.p[0], s.p[2]) * 0.9;
      if (d < best && Math.abs(s.p[1] - me.p.y) < 0.75 && (s.kind !== 'nap' || wayUp(s.p))) {
        best = d;
        spot = s;
      }
    }
    const n = me.mode === 'sleep' ? null : world.doors.find(me.p);
    if (n && (n.d / 0.62) * 0.7 + facing(n.x, n.z) * 0.9 < best)
      spot = { kind: 'door', door: n.door, label: n.door.name };
  }
  const ask =
    held && spot?.kind !== 'door'
      ? '<b>E</b>Drop the ball'
      : spot && !(me.eating > 0) && (!anim.action || anim.action === 'eat')
        ? `<b>E</b>${me.mode === 'sleep' ? 'Wake up' : { bed: 'Curl up: ', nap: 'Nap: ', eat: 'Eat ', drink: 'Drink ', door: spot.door?.want ? 'Close the ' : 'Open the ' }[spot.kind] + (spot.kind === 'eat' || spot.kind === 'drink' ? spot.label.toLowerCase() : spot.label)}`
        : '';
  if (ask) $('ask').innerHTML = ask;
  $('ask').style.opacity = ask ? 1 : 0;
  $('ask').style.pointerEvents = ask ? 'auto' : 'none';
  idle(dt);
  toastT -= dt;
  if (toastT < 0) $('toast').style.opacity = 0;

  // camera
  view.touched = (view.touched || 0) - dt;
  if (me.v > 0.3 && view.touched < 0)
    view.yaw +=
      angle(me.yaw + Math.PI - view.yaw) *
      (1 - Math.exp(-dt * 0.9)) *
      Math.max(0, 1 - Math.abs(Math.abs(angle(me.yaw + Math.PI - view.yaw)) / Math.PI) ** 3);
  rise = damp(rise, clamp(charlie.bones.head.matrixWorld.elements[13] - me.p.y - 0.3, 0, 0.2), 6, dt);
  sm.x = damp(sm.x, me.p.x, 16, dt);
  sm.z = damp(sm.z, me.p.z, 16, dt);
  sm.y = damp(sm.y, me.p.y, 9, dt);
  const lowP = Math.max(anim.pose.lie, anim.pose.sleep) * 0.1,
    portrait = view.mode === 1;
  target.set(sm.x, sm.y + (portrait ? 0.27 : 0.235) + rise * 0.85 - lowP, sm.z);
  if (portrait) {
    // close-up: hold on the face wherever the head goes, and step back when Charlie walks off or turns away
    const h = charlie.bones.head.matrixWorld.elements,
      away = clamp(0.25 - Math.cos(view.yaw - me.yaw) * 1.4, 0, 1);
    back = damp(back, Math.max(away, clamp((me.v - 0.15) * 3, 0, 1)), back < away || me.v > 0.15 ? 5 : 2, dt);
    face.lerp(
      tmp.set(h[12] + Math.sin(me.yaw) * 0.035, h[13] - 0.005, h[14] + Math.cos(me.yaw) * 0.035),
      first ? 1 : 1 - Math.exp(-dt * 9),
    );
    if (face.distanceTo(tmp) > 0.5) face.copy(tmp);
    target.lerp(face, 1 - back);
  } else {
    back = 0;
    face.copy(target);
  }
  const pitch = view.pitch + (Math.max(view.pitch, 0.27) - view.pitch) * back,
    dist = view.dist + (Math.max(view.dist, 1.25) - view.dist) * back;
  // Look for a clear line of sight. When a wall or sofa is close behind, the camera climbs and looks down on Charlie
  // instead of being pushed into him.
  const line = (p, tall) => {
      const c = Math.cos(p);
      return (
        world.cast(
          target,
          tmp.set(Math.sin(view.yaw) * c, Math.sin(p), Math.cos(view.yaw) * c),
          dist + 0.06,
          0.07,
          tall,
        ) - 0.06
      );
    },
    need = Math.min(dist, 0.8),
    tall = world.cast(target, UP, 0.9) < 0.85 ? 1.4 : 0; // under a table: only walls count, the table itself dissolves
  let best = -9,
    up = 0;
  for (let p = pitch; p < 1.36; p += 0.1) {
    const f = Math.min(line(p, tall), dist),
      c = Math.cos(p);
    eye.set(Math.sin(view.yaw) * c, Math.sin(p), Math.cos(view.yaw) * c);
    const s =
      Math.min(f, need) / need -
      (p - pitch) * 0.3 -
      (world.buried(probe.copy(target).addScaledVector(eye, Math.max(f, 0.3))) ? 0.6 : 0) -
      Math.min(world.veil(target, eye, f), 3) * 0.05;
    if (s > best + 0.02) {
      best = s;
      up = p - pitch;
    }
  }
  lift = first ? up : damp(lift, up, up > lift ? 9 : 2.5, dt);
  const P1 = Math.min(pitch + lift, 1.37),
    cp = Math.cos(P1),
    least = Math.min(portrait ? 0.34 : 0.5, dist),
    free = Math.max(line(P1, tall), least);
  tmp.set(Math.sin(view.yaw) * cp, Math.sin(P1), Math.cos(view.yaw) * cp);
  camD = free < camD ? damp(camD, free, 13, dt) : damp(camD, Math.min(dist, free), 5, dt);
  cam.position.copy(target).addScaledVector(tmp, camD);
  const fy = world.ground(cam.position.x, cam.position.z, target.y, 0, 0) + 0.045;
  if (cam.position.y < fy) cam.position.y = fy;
  {
    const R = stairs !== undefined && world.ramp(cam.position.x, cam.position.z, 9);
    if (R) cam.position.y = Math.max(cam.position.y, R + 0.34);
  } // over the treads, never among them
  if (world.inside(cam.position) && cam.position.y < 2.9 && me.p.y < 0.5)
    cam.position.y = Math.min(cam.position.y, 2.5);
  let steep = 0;
  {
    // whatever the easing above is still doing, never look from inside something or from the far side of a wall: come
    // closer, or climb, whichever is the smaller change
    eye.set(me.p.x, me.p.y + 0.22, me.p.z);
    probe.copy(cam.position).sub(eye);
    const L = probe.length(),
      y = Math.atan2(probe.x, probe.z),
      p0 = Math.asin(clamp(probe.y / L, -1, 1)),
      clear = d => world.cast(eye, d, L + 0.06, 0.045, tall) - 0.06;
    let bestC = 9;
    for (let p = p0; p < 1.5 && p - p0 < bestC; p += 0.07) {
      const c = Math.cos(p);
      tmp.set(Math.sin(y) * c, Math.sin(p), Math.cos(y) * c);
      const w = Math.min(L, clear(tmp));
      for (let l = w; l >= 0.2; l -= Math.max(0.04, L * 0.1)) {
        const cost = p - p0 + (1 - l / L) * 0.7 + Math.max(0, 0.32 - l) * 5;
        if (cost >= bestC) break;
        probe.copy(eye).addScaledVector(tmp, l);
        if (world.buried(probe)) continue;
        bestC = cost;
        hold.copy(probe);
        steep = p;
      }
    }
    if (bestC > 8) {
      let w = 0;
      for (let p = Math.min(p0, 1.48); p < 1.5 && w < 0.3; p += 0.04) {
        const c = Math.cos(p);
        tmp.set(Math.sin(y) * c, Math.sin(p), Math.cos(y) * c);
        w = world.cast(eye, tmp, L + 0.06, 0.045, 1.4) - 0.06;
        steep = p;
      }
      hold.copy(eye).addScaledVector(tmp, clamp(w, 0.3, L));
    } // hemmed in on all sides: only walls count
    if (view.touched < 0 && steep > 0.95) {
      const room = e =>
          world.cast(eye, tmp.set(Math.sin(view.yaw + e) * 0.82, 0.57, Math.cos(view.yaw + e) * 0.82), 1.3, 0.05, 0),
        a = room(0.7),
        b = room(-0.7);
      if (Math.max(a, b) > 0.45) view.yaw += (a > b ? 1 : -1) * dt * 1.1;
    } // flat against a wall: swing round to the open side
    if (bestC > 0.001) {
      camD = Math.min(camD, hold.distanceTo(eye) + 0.02);
      if (steep > p0) lift = Math.max(lift, Math.min(steep, 1.37) - pitch);
      cam.position.copy(hold);
    }
    // glide there instead of cutting, as long as the way is clear
    probe.copy(cam.position).sub(eye);
    const jump = probe.distanceTo(rel);
    if (!first && jump > 0.035)
      for (const most of [0.035 + jump * 0.12, 0.07 + jump * 0.3, jump * 0.7]) {
        if (most >= jump) break;
        tmp.copy(rel).lerp(probe, most / jump);
        const l = tmp.length();
        hold.copy(eye).add(tmp);
        if (l < 0.28 || world.buried(hold, 0.02)) continue;
        tmp.divideScalar(l);
        if (world.cast(eye, tmp, l + 0.04, 0.03, tall) < l + 0.03) continue;
        cam.position.copy(hold);
        steep = Math.asin(clamp(tmp.y, -1, 1));
        break;
      }
    rel.copy(cam.position).sub(eye);
  }
  {
    const L = cam.position.distanceTo(target),
      k = Math.max(0, L - (portrait ? 0.16 : 0.3)) / L;
    U.uCutA.value.set(cam.position.x, cam.position.y, cam.position.z, k * L > 0.05 && started ? 0.24 : 0);
    const e = U.uCutB.value;
    e.set(
      cam.position.x + (target.x - cam.position.x) * k,
      cam.position.y + (target.y - cam.position.y) * k,
      cam.position.z + (target.z - cam.position.z) * k,
      me.p.y + (stairs !== undefined ? 0.16 : 0.04),
    );
  }
  cam.fov = damp(
    cam.fov,
    fovNow(
      (portrait ? 30 + 14 * back : 44) +
        clamp(me.v - 1.4, 0, 1.6) * 5 +
        clamp(1.05 - cam.position.distanceTo(target), 0, 0.7) * 22 * (portrait ? back : 1),
    ),
    5,
    dt,
  );
  cam.updateProjectionMatrix();
  tip = damp(tip, clamp((steep - 0.7) * 0.55, 0, 0.27), 6, dt);
  probe.copy(target).sub(cam.position);
  {
    const L = probe.length(),
      p = Math.asin(clamp(probe.y / L, -1, 1)) + tip,
      y = Math.atan2(probe.x, probe.z),
      c = Math.cos(p);
    probe
      .set(Math.sin(y) * c, Math.sin(p), Math.cos(y) * c)
      .multiplyScalar(L)
      .add(cam.position);
  }
  // looking down from above, tip the view up a little to show where he is heading
  cam.lookAt(tip > 0.001 ? probe : target);

  eye.copy(cam.position).sub(target);
  const cy = angle(Math.atan2(eye.x, eye.z) - me.yaw),
    cpi = Math.atan2(eye.y, Math.hypot(eye.x, eye.z));
  {
    const real = Math.hypot(me.p.x - wasX, me.p.z - wasZ) / dt;
    me.real = damp(me.real ?? 0, Math.min(me.v, real * 1.15 + 0.02), 14, dt);
  } // legs follow the ground he really covers
  life.update(dt, me, cam, ball.position, held, started, anim);
  charlie.fur.uniforms.uWet.value = life.wet;
  sun.intensity = (0.18 + 0.82 * U.daylight.value.x) * (life.rain ? 0.48 : 1);
  anim.update(dt, {
    focus: life.focus,
    alert: life.alert,
    speed: me.real,
    turn,
    air: me.air,
    vy: me.vy,
    heightAt: (x, z) => world.ground(x, z, me.p.y + (stairs !== undefined ? 0.14 : 0)) - me.sink,
    stairs: stairs !== undefined,
    camYaw: cy,
    camPitch: cpi,
    portrait,
  });
  const sf = world.surface(me.p.x, me.p.z, me.p.y);
  for (const i of anim.steps) {
    snd.step(sf, me.v);
    if (i === 0 && me.v > 1.3) snd.at('tag', me.p);
  }
  snd.update(dt, anim.pant, world.inside(me.p), anim.pose.sleep);

  // light on Charlie
  world.ambient(tmp.set(me.p.x, me.p.y + 0.2, me.p.z), amb);
  {
    const d = amb[3],
      l = d.x * 0.3 + d.y * 0.6 + d.z * 0.1;
    d.lerp(tmp.setScalar(l), 0.6);
  }
  U.uAmb.value.forEach((v, i) => v.lerp(amb[i], first ? 1 : 1 - Math.exp(-dt * 7)));
  const o = U.uOcc.value,
    put = (i, n, r, y = 0) => {
      const e = charlie.bones[n].matrixWorld.elements;
      o[i].set(e[12], e[13] + y, e[14], r);
    };
  put(0, 'spine', 0.085);
  put(1, 'chest', 0.08);
  put(2, 'hips', 0.08);
  put(3, 'head', 0.07);
  put(4, 'fPawL', 0.022, -0.015);
  put(5, 'fPawR', 0.022, -0.015);
  put(6, 'hPawL', 0.022, -0.005);
  put(7, 'hPawR', 0.022, -0.005);
  shade = damp(shade, world.cast(tmp.set(me.p.x, me.p.y + 0.3, me.p.z), world.sunDir, 25) < 24.9 ? 1 : 0, 2, dt);
  const a = U.uAmb.value,
    lum = (a[0].y + a[1].y + a[2].y * 2 + a[3].y + a[4].y + a[5].y) / 7,
    out = !world.inside(cam.position),
    wantE = out ? 0.53 + 0.27 * shade : clamp(1.5 / Math.pow(Math.max(lum, 0.08), 0.62), 0.6, 3);
  expo = first ? wantE : damp(expo, wantE, 1.8, dt);
  renderer.toneMappingExposure = expo * EX * life.exposure;
  charlie.fur.uniforms.uExpo.value = renderer.toneMappingExposure;
  tmp.copy(me.p).lerp(cam.position, 0.2);
  const tx = (SE * 2) / TIER.shadow,
    S3 = sun.shadow.camera;
  tmp.set(Math.round(tmp.x / tx) * tx, Math.round(tmp.y / tx) * tx, Math.round(tmp.z / tx) * tx);
  sun.target.position.copy(tmp);
  sun.position.copy(tmp).addScaledVector(world.sunDir, 25);
  U.uTime.value += dt;
  hints(dt);
  turf.update(target, !world.inside(me.p) && (cam.position.z < -11 || cam.position.z > 5));
  first = false;
}
/** left alone, he finds something to do; any key brings him straight back */
function idle(dt) {
  const sniff = me.mode === 'sniff' && !me.idling;
  $('mode').style.opacity = sniff ? 1 : 0;
  if (sniff)
    $('mode').innerHTML = isTouch ? '<b>Following his nose</b>' : '<b>Following his nose</b> · G or Shift to stop';
  if (me.p.z > 13.72 && me.p.y < 1) {
    if (!me.kerb) {
      me.kerb = true;
      toast('Too close to the road. Home is behind you.');
    }
  } else if (me.p.z < 13.1) me.kerb = false;
  if (inGarage()) day.did('garage');
  if (
    !started ||
    me.goto ||
    me.air ||
    me.eating > 0 ||
    me.v > 0.05 ||
    (me.mode && !me.idling) ||
    (held && me.idle > 60)
  ) {
    me.idle = 0;
    me.idleAt = 6;
    return;
  }
  me.idle = (me.idle || 0) + dt;
  if (me.idle < (me.idleAt || 6) || anim.action) return;
  me.idleAt = me.idle + 4 + Math.random() * 5;
  const r = Math.random(),
    long = me.idle > 34;
  if (me.idling) {
    if (me.mode === 'sleep' || me.idle < me.settled) return;
    me.idling = false;
    stand();
    return;
  }
  const rest = (m, s) => {
    me.idling = true;
    pose(m);
    me.settled = me.idle + s;
  };
  if (long) rest(me.idle > 70 ? 'sleep' : 'lie', 22);
  else if (r < 0.26) rest('sit', 7 + Math.random() * 6);
  else if (r < 0.42 && !held) rest('sniff', 3);
  else if (r < 0.58) anim.play('bow', 1.8);
  else if (r < 0.72) anim.play('shake', 1.1);
  else if (r >= 0.95 && !held) {
    rest('sit', 3.2);
    anim.play('scratch', 2.5);
  } else if (r >= 0.9 && !held) anim.play('yawn', 2.1);
  else if (r < 0.9 && !held) anim.play('lick', 0.8);
}
const inGarage = () => me.p.x < gx(686) && me.p.x > gx(80) && me.p.z > gz(1262) && me.p.z < gz(1890) && me.p.y < 1;
const amb = Array.from({ length: 6 }, () => new V3(1, 1, 1)),
  EX = +(Q.get('ex') || 1);
let first = true;
let frame = 0,
  wasOn = false;
function draw(dt) {
  world.cull(me.p, cam.position);
  const ph = innerHeight * renderer.getPixelRatio();
  charlie.commit(
    dt,
    world.sunDir,
    world.sunE,
    me.air ? me.p.y - 2 : pos.y + Math.min(0, ...anim.legY) - 0.004,
    cam,
    ph,
  );
  const fl = me.p.y > 2.4 ? 3.006 : 0,
    fur = charlie.fur,
    keep = fur.mesh.geometry.instanceCount,
    w = fur.uniforms.uWidth.value;
  // the two costly extra views take turns: blurred floor reflections on even frames, shadows on odd ones (every frame
  // while Charlie is in the sun)
  const turn = frame++ & 1,
    on = world.inside(me.p) && cam.position.y > fl;
  renderer.shadowMap.autoUpdate = frame < 4 || !on || turn === 1 || shade < 0.95;
  if (frame < 4 || !turn || !on || on !== wasOn)
    mirror.render(
      renderer,
      scene,
      cam,
      fl > 1 ? 3 : 0,
      world.inside(me.p) && cam.position.y > fl,
      [turf.mesh, ...world.noMirror],
      () => {
        fur.mesh.geometry.instanceCount = (keep * 0.2) | 0;
        fur.uniforms.uWidth.value = w * 2.4;
      },
      () => {
        fur.mesh.geometry.instanceCount = keep;
        fur.uniforms.uWidth.value = w;
      },
    );
  // where Charlie is on screen: centre, half height, distance
  {
    const d = Math.max(cam.position.distanceTo(tmp.copy(me.p).setY(me.p.y + 0.2)), 0.1);
    tmp.project(cam);
    ao.u.uBox.value.set(
      tmp.x * 0.5 + 0.5,
      tmp.y * 0.5 + 0.5,
      d < 0.7 ? 9 : (0.5 * 0.48) / (Math.max(d - 0.3, 0.1) * Math.tan((cam.fov * Math.PI) / 360)),
      d,
    );
  }
  wasOn = on;
  ao.u.uPhoto.value = +snaps.on();
  composer.render();
}

// interior reflections need one lit frame first
if (Q.has('pos')) {
  const [x, z, y = 0] = Q.get('pos').split(',').map(Number);
  me.p.set(x, world.ground(x, z, y + 0.1), z);
  sm.copy(me.p);
}
if (Q.has('yaw')) me.yaw = +Q.get('yaw');
if (Q.has('cam')) {
  [view.yaw, view.pitch, view.dist] = Q.get('cam').split(',').map(Number);
  if (Q.has('front')) view.mode = 1;
}
if (Q.has('pose')) pose(Q.get('pose'));
if (Q.has('outfit')) dress((me.outfit = +Q.get('outfit')));
step(1 / 60);
charlie.commit(0.1, world.sunDir, world.sunE, 0, cam, innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
charlie.scene.visible = false;
U.uCutA.value.w = 0;
await world.captureInterior(k => {
  prog(0.85 + k * 0.14);
  return new Promise(r => setTimeout(r));
});
charlie.scene.visible = true;
renderer.toneMapping = TM;
prog(1);
charlie.fur.uniforms.uSolid.value = charlie.solid.value = 0;
window.G = {
  life,
  ball,
  wayUp,
  pace,
  composer,
  ao,
  mirror,
  me,
  anim,
  world,
  view,
  treats,
  charlie,
  step,
  draw,
  cam,
  keys,
  press,
  renderer,
  sun,
  scene,
};
if (TEST) {
  const n = +(Q.get('frames') || 60);
  for (let i = 0; i < n; i++) {
    if (Q.has('hold'))
      Q.get('hold')
        .split(',')
        .forEach(k => keys.add(k));
    if (i === 5 && Q.has('act')) Q.get('act').split(',').forEach(press);
    step(1 / 60);
    view.touched = 9;
    if (i > n - 25) charlie.commit(1 / 60, world.sunDir, world.sunE, me.air ? me.p.y - 2 : me.p.y, cam, innerHeight);
  }
  if (Q.has('eye')) {
    const [f, x, z, y, X, Z, Y2, fov = 70] = Q.get('eye').split(',').map(Number),
      mx = f ? ux : gx,
      mz = f ? uz : gz,
      b = f ? 3 : 0;
    for (let i = 0; i < 90; i++) {
      step(1 / 60);
      cam.position.set(mx(x), b + y, mz(z));
    }
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.lookAt(mx(X), b + Y2, mz(Z));
    charlie.commit(1 / 60, world.sunDir, world.sunE, me.p.y, cam, innerHeight);
  }
  $('load').remove();
  if (!Q.has('ui')) {
    document.body.classList.add('photo');
    $('photobar').remove();
  }
  draw(1 / 60);
  draw(1 / 60);
  window.READY = true;
} else {
  {
    // pick up where he was: Safari throws pages away while you answer a message
    const was = store.get('charlie-now');
    if (was && Date.now() - was.t < 12 * 36e5) {
      hunt = was.hunt;
      HUNTS[hunt].forEach(([x, z, y = 0], i) => {
        treats[i].position.set(x, world.ground(x, z, y + 0.1) + 0.003, z);
        treats[i].visible = !was.eaten.includes(i);
      });
      got = was.eaten.length;
      showTreats();
      if (got === treats.length) allFound();
      me.p.set(...was.p);
      me.yaw = was.yaw;
      sm.copy(me.p);
      if (was.outfit) dress((me.outfit = was.outfit));
    }
    const keep = () =>
      started &&
      store.set('charlie-now', {
        t: Date.now(),
        p: me.p.toArray(),
        yaw: me.yaw,
        outfit: me.outfit,
        hunt,
        eaten: treats.map((t, i) => (t.visible ? -1 : i)).filter(i => i >= 0),
      });
    if (!PHONE) {
      addEventListener('pagehide', keep);
      setInterval(keep, 5000);
    }
    $('newday').onclick = () => {
      day.reset();
      life.dinner = 1;
      life.meal = '';
      hunt = (hunt + 1) % HUNTS.length;
      HUNTS[hunt].forEach(([x, z, y = 0], i) => {
        treats[i].position.set(x, world.ground(x, z, y + 0.1) + 0.003, z);
        treats[i].visible = true;
      });
      got = 0;
      showTreats();
      keep();
      day.close();
      toast('A brand new day!');
    };
    if (PHONE) {
      let gone = false;
      addEventListener('pagehide', () => {
        keep();
        allWell();
        gone = true;
        renderer.setAnimationLoop(null);
        emptyOut(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        el.width = el.height = 1;
        el.remove();
      });
      addEventListener('pageshow', e => {
        if (e.persisted) location.reload();
      }); // give the memory back at once, or a reload would need twice as much
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          keep();
          allWell();
          keys.clear();
          stick.end();
          snd.pause();
        } else snd.wake();
      });
      addEventListener('touchend', () => snd.wake());
      el.addEventListener('webglcontextlost', () => {
        if (gone) return;
        keep();
        renderer.setAnimationLoop(null);
        $('again').hidden = false;
      });
      $('again').onclick = () => location.reload();
    }
  }
  $('msg').textContent = 'Ready when you are';
  $('go').style.display = 'block';
  $('bar').style.display = 'none';
  let last = performance.now(),
    slow = 0,
    n = 0,
    warm = 0;
  renderer.setAnimationLoop(now => {
    if (busy()) return;
    const raw = Math.max(now - last, 0) / 1000;
    /* the first timestamp can predate loading */ last = now;
    const dt = Math.min(raw, 0.05);
    if (!started) {
      view.touched = 9;
      view.yaw += dt * 0.06;
    }
    step(dt);
    draw(dt); // ease resolution down if this machine can't keep up
    if (PHONE) {
      if (started && ++warm > 60) pace.frame(raw);
      if (warm === 480) allWell();
      return;
    }
    if (started && raw < 0.2 && ++warm > 120) {
      slow += raw;
      if (++n === 90) {
        const f = slow / 90;
        if (f > 0.024 && quality > 0.5) {
          quality *= 0.85;
          resize();
        }
        slow = n = 0;
      }
    }
  });
}
