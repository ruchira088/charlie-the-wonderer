import * as THREE from 'three';
import { BONES, HEAD } from './rig.js';
import { charlieLit, U } from '../lighting.js';
import { makeFur, HAIR } from './fur.js';
import { T, folder } from '../tier.js';

export async function loadCharlie(base = folder(T.base + 'charlie')) {
  const [meta, bin] = await Promise.all([
    fetch(base + 'charlie.json').then(r => r.json()),
    fetch(base + 'charlie.bin').then(r => r.arrayBuffer()),
  ]);
  const get = k => {
    const p = meta.parts[k];
    return new globalThis[p.type](bin, p.offset, p.length);
  };
  return new Charlie({ meta, get });
}

// to head-bone space
const local = p => new THREE.Vector3(p[0] - BONES[5].p[0], p[1] - BONES[5].p[1], p[2] - BONES[5].p[2]);

export class Charlie {
  constructor(data) {
    this.group = new THREE.Group();
    const { meta, get } = data;
    // skeleton: bones carry translation only at rest, so bind inverses are plain offsets
    this.bones = {};
    this.list = BONES.map(b => {
      const o = new THREE.Bone();
      o.name = b.n;
      this.bones[b.n] = o;
      return o;
    });
    BONES.forEach((b, i) => {
      const o = this.list[i],
        par = b.parent && BONES.find(x => x.n === b.parent);
      o.position.set(...b.p);
      if (par) {
        o.position.sub(new THREE.Vector3(...par.p));
        this.bones[b.parent].add(o);
      }
      o.userData.rest = o.position.clone();
    });
    this.group.add(this.bones.root);
    this.inv = BONES.map(b => new THREE.Matrix4().makeTranslation(-b.p[0], -b.p[1], -b.p[2]));
    this.boneRows = new Float32Array(BONES.length * 12 * 2);
    this.first = true;

    // skin under the coat
    this.solid = { value: 1 };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(get('skinPos'), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(get('skinNor'), 3));
    g.setAttribute('color', new THREE.BufferAttribute(get('skinCol'), 4, true));
    g.setIndex(new THREE.BufferAttribute(get('skinIdx'), 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(get('skinBI'), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(get('skinBW'), 4));
    const skinMat = charlieLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), 0.5, s => {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb=pow(diffuseColor.rgb,vec3(2.2))*.8;',
        )
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=uSolid;')
        .replace('#include <common>', '#include <common>\nuniform float uSolid;');
      s.uniforms.uSolid = this.solid;
    });
    this.skin = new THREE.SkinnedMesh(g, skinMat);
    this.skin.frustumCulled = false;
    this.skin.castShadow = this.skin.receiveShadow = true;
    this.group.updateMatrixWorld(true);
    this.skin.bindMode = 'detached';
    this.skin.bind(
      new THREE.Skeleton(
        this.list,
        this.inv.map(m => m.clone()),
      ),
      new THREE.Matrix4(),
    );

    this.fur = makeFur(data, this.boneRows);
    this.scene = new THREE.Group(); // world-space pieces
    this.scene.add(this.group, this.skin, this.fur.mesh, this.fur.shadow);
    this.#face(meta, get);
    this.#collar();
  }

  #face(meta, get) {
    const head = this.bones.head,
      jaw = this.bones.jaw;
    // --- eyes: big, dark and wet
    this.eyes = meta.eyes.map((e, i) => {
      const g = new THREE.Group();
      g.position.copy(local(e));
      const m = charlieLit(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.32,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          specularIntensity: 0.2,
        }),
        0.55,
        s => {
          s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vEye;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye=normalize(position);');
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vEye; float lidShade;')
            .replace(
              '#include <color_fragment>',
              `
                float r = acos(clamp(vEye.z, -1., 1.)), a = atan(vEye.y, vEye.x);
                float fib = .5 + .25 * sin(a * 37. + sin(a * 11.) * 2.) + .25 * sin(a * 83.);
                vec3 iris =
                    mix(vec3(.007, .0045, .0035), vec3(.058, .030, .018), fib* smoothstep(.5, .95, r) * (.55 - .45 * vEye.y));
                vec3 col = mix(vec3(.0015), iris, smoothstep(.50, .60, r));
                col = mix(col, vec3(.010, .006, .005), smoothstep(1.05, 1.2, r));
                col = mix(col, vec3(.30, .24, .21), smoothstep(1.28, 1.42, r) * .6);
                lidShade = smoothstep(.80, .05, vEye.y);
                col *= mix(.25, 1., lidShade);  // the brow shades the top of the eye
                diffuseColor.rgb = col;
              `,
            )
            // the window or sky that every photographed eye mirrors
            .replace(
              '#include <emissivemap_fragment>',
              `
#include <emissivemap_fragment>
                {
                  vec3 Vv = normalize(vViewPosition), Rr = reflect(-Vv, normalize(vNormal));
                  vec3 key = normalize(
                      (viewMatrix *
                       vec4(normalize(vec3(uAmb[0].y - uAmb[1].y, 0., uAmb[4].y - uAmb[5].y) + 1e-4) * .55 + vec3(0., 1., 0.),
                            0.))
                          .xyz +
                      vec3(0., 0., .75));
                  float kd = dot(Rr, key);
                  vec3 kc = ambCube(vec3(0., 1., 0.)) * .3183;
                  totalEmissiveRadiance +=
                      kc * (smoothstep(.968, .984, kd) * 1.5 + smoothstep(.2, .95, kd) * .05) * mix(.6, 1., lidShade);
                }
              `,
            )
            .replace('#include <opaque_fragment>', 'outgoingLight*=mix(.35,1.,lidShade);\n#include <opaque_fragment>');
        },
      );
      const ball = new THREE.Mesh(new THREE.SphereGeometry(meta.eyeR, 48, 32), m);
      ball.receiveShadow = true;
      ball.rotation.y = (i ? -1 : 1) * 0.2;
      // the cornea bulges a little
      const p = ball.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const z = p.getZ(k) / meta.eyeR;
        if (z > 0.6) p.setZ(k, p.getZ(k) + meta.eyeR * 0.05 * ((z - 0.6) / 0.4));
      }
      ball.geometry.computeVertexNormals();
      const lidMat = charlieLit(
        new THREE.MeshStandardMaterial({ color: 0x100b0a, roughness: 1, side: THREE.DoubleSide }),
        0.03,
      );
      const lid = up => {
        const l = new THREE.Mesh(
          new THREE.SphereGeometry(meta.eyeR * 1.06, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          lidMat,
        );
        if (!up) l.rotation.z = Math.PI;
        const h = new THREE.Group();
        h.add(l);
        g.add(h);
        return h;
      };
      g.add(ball);
      head.add(g);
      return { g, ball, up: lid(true), lo: lid(false), side: i ? -1 : 1 };
    });
    // --- nose
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(get('nosePos').slice(), 3));
    ng.setAttribute('normal', new THREE.BufferAttribute(get('noseNor'), 3));
    ng.setIndex(new THREE.BufferAttribute(get('noseIdx'), 1));
    ng.translate(-BONES[5].p[0], -BONES[5].p[1], -BONES[5].p[2]);
    const nm = charlieLit(
      new THREE.MeshPhysicalMaterial({ color: 0x4a3f3c, roughness: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      0.75,
      s => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <common>',
            `
#include <common>
              varying vec3 vO;
              float cell(vec3 p) {
                vec3 i = floor(p), f = fract(p);
                float d = 9.;
                for (int x = -1; x < 2; x++)
                  for (int y = -1; y < 2; y++)
                    for (int z = -1; z < 2; z++) {
                      vec3 g = vec3(x, y, z);
                      vec3 h = fract(sin(vec3(dot(i + g, vec3(127.1, 311.7, 74.7)), dot(i + g, vec3(269.5, 183.3, 246.1)),
                                              dot(i + g, vec3(113.5, 271.9, 124.6)))) *
                                     43758.5);
                      d = min(d, length(g + h - f));
                    }
                return d;
              }
            `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
#include <normal_fragment_maps>
              {
                vec3 q = vO * 1700.;
                float e = .35, b = cell(q);
                vec3 g = vec3(cell(q + vec3(e, 0, 0)) - b, cell(q + vec3(0, e, 0)) - b, cell(q + vec3(0, 0, e)) - b);
                normal = normalize(normal - .42 * (viewMatrix * vec4(g, 0.)).xyz);
                diffuseColor.rgb *= mix(1.3, .75, b);
              }
            `,
          );
      },
    );
    this.nose = new THREE.Mesh(ng, nm);
    this.nose.castShadow = this.nose.receiveShadow = true;
    head.add(this.nose);
    // --- lower lip: a soft dark curve that lifts at the corners
    const local2 = ([x, y, z]) =>
      new THREE.Vector3(HEAD[0] + x - BONES[6].p[0], HEAD[1] + y - BONES[6].p[1], HEAD[2] + z - BONES[6].p[2]);
    const lipPts = [...Array(13)].map((_, i) => {
      const u = i / 6 - 1;
      return local2([u * 0.0096, -0.0315 - 0.0026 * u * u, 0.0592 - 0.0085 * u * u]);
    });
    this.lip = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lipPts), 32, 0.0011, 8),
      charlieLit(
        new THREE.MeshPhysicalMaterial({ color: 0x2b1c1b, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
        0.5,
      ),
    );
    this.lip.receiveShadow = true;
    jaw.add(this.lip);
    // --- tongue
    const tg = new THREE.SphereGeometry(1, 40, 24),
      tp = tg.attributes.position;
    for (let k = 0; k < tp.count; k++) {
      let x = tp.getX(k),
        y = tp.getY(k),
        z = tp.getZ(k);
      y *= 0.17;
      y -= 0.06 * Math.exp(-x * x * 14) * (y > 0 ? 1 : 0.2);
      y += 0.12 * x * x;
      tp.setXYZ(k, x * 0.0088, y * 0.0082, z * 0.017);
    }
    tg.computeVertexNormals();
    this.tongue = new THREE.Mesh(
      tg,
      charlieLit(
        new THREE.MeshPhysicalMaterial({
          color: 0xa8434c,
          roughness: 0.75,
          clearcoat: 0.12,
          clearcoatRoughness: 0.45,
          specularIntensity: 0.4,
        }),
        0.25,
      ),
    );
    this.tongueHome = new THREE.Vector3(0, -0.0022, 0.029);
    this.tongue.position.copy(this.tongueHome);
    this.tongue.castShadow = true;
    jaw.add(this.tongue);
  }

  #collar() {
    const g = new THREE.Group();
    this.collar = g;
    const band = [];
    const R = 0.0535,
      hgt = 0.0052;
    for (const [r, y] of [
      [R, -hgt],
      [R + 0.0022, -hgt],
      [R + 0.0026, 0],
      [R + 0.0022, hgt],
      [R, hgt],
      [R, -hgt],
    ])
      band.push(new THREE.Vector2(r, y));
    const strap = new THREE.Mesh(
      new THREE.LatheGeometry(band, 72),
      charlieLit(new THREE.MeshStandardMaterial({ color: 0x1d3434, roughness: 0.6, side: THREE.DoubleSide }), 0.8),
    );
    const metal = charlieLit(new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 0.22, metalness: 1 }), 2.2),
      brass = charlieLit(new THREE.MeshStandardMaterial({ color: 0xb0946a, roughness: 0.36, metalness: 0.65 }), 2.2);
    const ring = (r, t, m) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 36), m);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0135, 0.003), metal);
    buckle.position.set(0.023, 0, 0.0482);
    buckle.rotation.y = 0.45;
    this.tag = new THREE.Group();
    this.tag.position.set(0, -0.005, R + 0.006);
    const r1 = ring(0.0068, 0.0008, metal);
    r1.position.y = -0.0065;
    const r2 = ring(0.0042, 0.0007, metal);
    r2.position.y = -0.0165;
    r2.rotation.y = 1.2;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.0112, 0.0112, 0.0014, 40), brass);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = -0.031;
    const lug = ring(0.0026, 0.0009, brass);
    lug.position.y = -0.0203;
    this.tag.add(r1, r2, disc, lug);
    g.add(strap, buckle, this.tag);
    g.traverse(o => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    g.position.set(0, 0.012, 0.014);
    g.rotation.x = 0.62;
    g.scale.set(0.93, 1, 1);
    this.bones.neck.add(g);
  }

  /** Push the current pose to the GPU. The second row trails behind, which is what makes hair swing. */
  commit(dt, sun, sunCol, floorY, camera, pxHeight) {
    this.scene.updateMatrixWorld(true);
    const n = BONES.length,
      m = new THREE.Matrix4(),
      d = this.boneRows,
      k = this.first ? 1 : 1 - Math.exp(-dt * 13);
    this.first = false;
    // hair trails his body by a few centimetres at most, however fast he runs: carry the trailing copy along with the
    // rest of the distance
    const at = this.group.position,
      was = (this.wasAt ??= at.clone()),
      go = Math.hypot(at.x - was.x, at.z - was.z),
      raw = go / Math.max(dt, 1e-3) / 13,
      keep = go > 0.4 ? 0 : raw > 0.001 ? (0.034 * Math.tanh(raw / 0.034)) / raw : 1,
      cx = (at.x - was.x) * (1 - keep),
      cz = (at.z - was.z) * (1 - keep);
    was.copy(at);
    for (let i = n; i < 2 * n; i++) {
      d[i * 12 + 3] += cx;
      d[i * 12 + 11] += cz;
    }
    for (let i = 0; i < n; i++) {
      m.multiplyMatrices(this.list[i].matrixWorld, this.inv[i]);
      const e = m.elements;
      for (let j = 0; j < 12; j++) {
        const v = e[(j >> 2) + (j & 3) * 4],
          q = (n + i) * 12 + j;
        d[i * 12 + j] = v;
        d[q] += (v - d[q]) * k;
      }
    }
    const u = this.fur.uniforms;
    u.uSunDir.value.copy(sun);
    u.uSunCol.value.copy(sunCol);
    u.uFloor.value = floorY;
    u.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / pxHeight;
    // from further away hairs are finer than a pixel: draw fewer, wider ones that cover the same area
    const far = this.group.position.distanceTo(camera.position),
      F = this.fur,
      count = Math.floor(
        Math.min(F.count, F.full * THREE.MathUtils.clamp(HAIR / (u.uPx.value * far * T.hair), T.hairMin, 1)) * F.share,
      );
    u.uWidth.value = (HAIR * F.full) / count;
    F.mesh.geometry.instanceCount = count;
    F.mesh.geometry.userData.detail(far < T.hairClose);
  }

  setBlink(v) {
    for (const e of this.eyes) {
      e.up.rotation.x = -0.64 + v * 0.84;
      e.lo.rotation.x = 0.98 - v * 0.73;
      e.up.rotation.z = -e.side * 0.12;
    }
  }
}
