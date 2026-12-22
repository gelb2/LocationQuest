import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { Box3, Matrix4, Vector3 } from 'three';

const box = new Box3(), local = new Matrix4(), inverse = new Matrix4();
const bounds = new Map();
// 적 32종과 전투기·연습 모형의 외곽. 새 종류가 들어오면 가장 오래된 항목만 비운다.
const models = new ReusePool(64, () => ({ box: new Box3(), key: null }), slot => bounds.delete(slot.key));

function measure(unit, kind) {
  const skip = new Set([unit.hpGroup, unit.muzzleFlash, unit.coaxFlash, unit.mgFlash, unit.navStrobe, ...unit.abCones ?? []]);
  const slot = models.dequeue(), model = slot.box.makeEmpty();
  slot.key = kind;
  unit.root.updateWorldMatrix(true, true);
  inverse.copy(unit.root.matrixWorld).invert();
  function visit(mesh) {
    if (skip.has(mesh)) return;
    if (mesh.isMesh && !mesh.userData.shadowOnly && !mesh.userData.isHitProxy) {
      if (mesh.isInstancedMesh && !mesh.boundingBox) mesh.computeBoundingBox();
      const geometry = mesh.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      model.union(box.copy(mesh.boundingBox ?? geometry.boundingBox).applyMatrix4(local));
    }
    for (const child of mesh.children) visit(child);
  }
  visit(unit.root);
  bounds.set(kind, model);
  return model;
}

export function subjectBounds(unit, key = unit.spec?.id ?? (unit.isJet ? 'jet' : unit.kind)) {
  return bounds.get(key) ?? measure(unit, key);
}

export function projectSubject() {
  const at = new Vector3(), matrix = new Matrix4();
  const screen = { left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, inside: false, share: 0 };
  return (unit, camera, width, height) => {
    const { min, max } = subjectBounds(unit);
    unit.root.updateWorldMatrix(true, false);
    matrix.multiplyMatrices(camera.matrixWorldInverse, unit.root.matrixWorld);
    screen.left = screen.top = Infinity;
    screen.right = screen.bottom = -Infinity;
    let front = false;
    for (let i = 0; i < 8; i++) {
      at.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(matrix);
      if (at.z >= 0) continue;
      front = true;
      at.z = Math.min(-camera.near, at.z);
      at.applyMatrix4(camera.projectionMatrix);
      const x = (at.x + 1) * width / 2, y = (1 - at.y) * height / 2;
      screen.left = Math.min(screen.left, x); screen.right = Math.max(screen.right, x);
      screen.top = Math.min(screen.top, y); screen.bottom = Math.max(screen.bottom, y);
    }
    screen.inside = front && screen.left <= width && screen.right >= 0 && screen.top <= height && screen.bottom >= 0;
    screen.share = screen.inside ? (Math.min(height, screen.bottom) - Math.max(0, screen.top)) / height : 0;
    if (front) {
      screen.x = (screen.left + screen.right) / 2;
      screen.y = (screen.top + screen.bottom) / 2;
    } else {
      at.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2).applyMatrix4(matrix);
      const dx = at.x || (at.y ? 0 : 1), dy = -at.y;
      const toEdge = 1 / Math.max(Math.abs(dx) / width, Math.abs(dy) / height);
      screen.x = width / 2 + dx * toEdge;
      screen.y = height / 2 + dy * toEdge;
    }
    return screen;
  };
}
