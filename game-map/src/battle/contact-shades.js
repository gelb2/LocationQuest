// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 궤도와 바퀴가 닿는 곳의 접촉 그림자.
import * as THREE from 'three';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { unitLayer } from '../shared/unit-layers.js';
import { stages } from '../render/effect-view.js';
import { movingRows } from './moving-rows.js';
import { writeRow } from './row-uploads.js';

/** 지도의 달리는 차가 쓰는 것과 같은 방식이다: 가장자리가 부드러운 어두운 판을 땅에 붙인다(traffic.js). */
export function contactShades() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 64);
  for (let edge = 0; edge < 20; edge++) { ctx.fillStyle = `rgba(255,255,255,${edge / 110})`; ctx.beginPath(); ctx.roundRect(edge, edge, 64 - edge * 2, 64 - edge * 2, 20 - edge); ctx.fill(); }
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#0b0e11', alphaMap: new THREE.CanvasTexture(canvas), transparent: true, opacity: .8, depthWrite: false, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), 64);
  mesh.name = 'Battle contact'; mesh.layers.set(unitLayer); mesh.count = 0;
  const places = mesh.instanceMatrix, sent = movingRows(mesh, stages.unit.end, 20);
  const place = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();
  /** (cx, cz) 에 방향 yaw 로 폭 w, 길이 l 의 판을 땅의 기울기에 맞춰 놓는다. */
  function put(cx, cz, yaw, w, l, near) {
    if (mesh.count >= 64) return;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), h = (a, b) => field.height(cx + b * sin + a * cos, cz + b * cos - a * sin, near + 1);
    const front = h(0, l * .4), back = h(0, -l * .4), left = h(w * .4, 0), right = h(-w * .4, 0);
    z.set(sin * l * .8, front - back, cos * l * .8).normalize(); x.set(cos * w * .8, left - right, -sin * w * .8).normalize(); y.crossVectors(z, x).normalize(); x.crossVectors(y, z);
    q.setFromRotationMatrix(basis.makeBasis(x, y, z));
    place.compose(p.set(cx, (front + back) / 2 + .05, cz), q, s.set(w, 1, l));
    writeRow(places, mesh.count++, place.elements);
  }
  return {
    mesh,
    update(tracks) {
      mesh.count = 0;
      const { x: tx, y: ty, z: tz } = tankRoot.position, yaw = tankRoot.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
      if (!(tankRoot.userData.fall > 0)) for (const [lx, lz, half, long] of tracks) put(tx + lx * cos + lz * sin, tz - lx * sin + lz * cos, yaw, half * 2 + 1.1, long * 2 + 1.2, ty);
      put(tx + .4 * sin, tz + .4 * cos, yaw, 9.4, 15, ty);
      for (const e of enemies) if (e.kind !== 'air' && e.root.parent && e.root.visible !== false && mesh.count < 63 && !e.fall) { const r = e.root.position; put(r.x, r.z, e.root.rotation.y, 4.2, 8.4, r.y); }
      field.escort?.shades(put);
      sent(mesh.count);
    },
  };
}
