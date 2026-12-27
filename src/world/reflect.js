// Planar mirror for whichever polished floor Charlie is standing on.
import * as THREE from 'three';
import { U } from '../lighting.js';
import { T } from '../tier.js';
export class FloorReflection {
  constructor(matrix) {
    this.cam = new THREE.PerspectiveCamera();
    this.rt = new THREE.WebGLRenderTarget(512, 512, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.M = matrix;
  }
  resize(w, h) {
    this.rt.setSize(Math.round(w / T.mirror), Math.round(h / T.mirror));
  }
  render(r, scene, camera, y, on, hide, before, after) {
    U.uReflectOn.value = 0;
    U.uReflect.value = null;
    if (!on) return;
    const c = this.cam;
    camera.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    const p = camera.position,
      t = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(p);
    c.position.set(p.x, 2 * y - p.y, p.z);
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    c.up.y *= -1;
    c.lookAt(t.x, 2 * y - t.y, t.z);
    c.updateMatrixWorld();
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(c.projectionMatrix)
      .multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane()
        .setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(
            0,
            y - 0.002,
            0,
          ) /* keeps the undersides of walls, so sky can't show through where they meet the floor */,
        )
        .applyMatrix4(c.matrixWorldInverse),
      v = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant),
      m = c.projectionMatrix,
      e = m.elements;
    const q = new THREE.Vector4(
      (Math.sign(v.x) + e[8]) / e[0],
      (Math.sign(v.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    );
    v.multiplyScalar(2 / v.dot(q));
    e[2] = v.x;
    e[6] = v.y;
    e[10] = v.z + 1;
    e[14] = v.w;
    c.projectionMatrixInverse.copy(m).invert();
    const vis = hide.map(o => o.visible);
    hide.forEach(o => (o.visible = false));
    before();
    const cut = U.uCutA.value.w;
    U.uCutA.value.w = 0;
    const au = r.shadowMap.autoUpdate,
      tm = r.toneMapping;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, c);
    r.setRenderTarget(null);
    r.shadowMap.autoUpdate = au;
    r.toneMapping = tm;
    hide.forEach((o, i) => (o.visible = vis[i]));
    after();
    U.uCutA.value.w = cut;
    U.uReflect.value = this.rt.texture;
    U.uReflectY.value = y;
    U.uReflectOn.value = 1;
  }
}
