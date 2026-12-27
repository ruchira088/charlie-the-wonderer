// Neutral studio used to compare Charlie against the photos.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadCharlie } from './charlie/charlie.js';
import { U } from './lighting.js';
const q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight);
r.setPixelRatio(1);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.0;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFShadowMap;
document.body.append(r.domElement);
const s = new THREE.Scene();
s.background = new THREE.Color(0x8b8d8e);
s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
const sun = new THREE.DirectionalLight(0xfff4e6, 2.2),
  dir = new THREE.Vector3(0.45, 1, 0.75).normalize();
sun.position.copy(dir).multiplyScalar(3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 6 });
sun.shadow.bias = -0.0005;
sun.shadow.camera.layers.enable(1);
s.add(sun);
const fl = new THREE.Mesh(
  new THREE.PlaneGeometry(6, 6),
  new THREE.MeshStandardMaterial({ color: 0x77797a, roughness: 0.7, envMapIntensity: 0.5 }),
);
fl.rotation.x = -Math.PI / 2;
fl.receiveShadow = true;
s.add(fl);
[1.5, 1.3, 2.3, 0.8, 1.9, 1.1].forEach((v, i) => U.uAmb.value[i].set(v, v * 0.98, v * 0.95));
const c = await loadCharlie();
window.C = c;
s.add(c.scene);
c.setBlink(0);
c.bones.jaw.rotation.x = +(q.get('jaw') ?? 0);
const cam = new THREE.PerspectiveCamera(+(q.get('fov') ?? 28), innerWidth / innerHeight, 0.02, 50);
const v = (q.get('c') ?? '.45,.55,1.1').split(',').map(Number),
  t = (q.get('t') ?? '0,.2,0').split(',').map(Number);
cam.position.set(...v);
cam.lookAt(...t);
const e = (q.get('head') ?? '0,0,0').split(',').map(Number);
c.bones.head.rotation.set(...e);
if (q.has('nofur')) c.fur.mesh.visible = false;
for (let i = 0; i < 3; i++) {
  c.commit(0.1, dir, new THREE.Vector3(2.2, 2.1, 1.98), 0, cam, innerHeight);
  r.render(s, cam);
}
console.log('calls', r.info.render.triangles);
window.READY = true;
