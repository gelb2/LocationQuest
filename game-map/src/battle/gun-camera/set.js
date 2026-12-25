// 정본: [표적과 건카메라](../../../../design/BATTLE-CANON.md#표적과-건카메라)
// 표적을 찍는 장면: 땅, 빛, 카메라와 카메라를 놓는 자리.
import * as T from 'three';
import { field } from '../../../../game-mode/src/field/hook.js';
import { unitLayer } from '../../shared/unit-layers.js';
import { subjectBounds } from '../subject.js';

/** `mainCamera` 는 본 화면의 카메라다. 표적을 플레이어 쪽에서 비스듬히 본다. */
export function gunSet(mainCamera) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, .2, 420);
  camera.layers.enable(unitLayer);
  scene.background = new T.Color().setRGB(.46, .53, .57);
  scene.fog = new T.Fog(scene.background, 95, 380);
  const ground = new T.Mesh(new T.PlaneGeometry(850, 850), new T.MeshBasicMaterial({
    color: new T.Color().setRGB(.34, .40, .34),
  }));
  ground.rotation.x = -Math.PI / 2;
  const sun = new T.DirectionalLight(0xfff4df, 2.35);
  sun.position.set(2, 5, 3);
  scene.add(ground, sun, new T.HemisphereLight(0xe4f4ff, 0x89917d, 2.9));

  const center = new T.Vector3(), dir = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), point = new T.Vector3();
  function frame(target) {
    const { min, max } = subjectBounds(target), model = target.root.matrixWorld;
    center.addVectors(min, max).multiplyScalar(.5).applyMatrix4(model);
    dir.subVectors(mainCamera.position, center);
    const bearing = Math.atan2(dir.x, dir.z) + .34;
    dir.set(Math.sin(bearing), target.kind === 'air' ? .22 : .43, Math.cos(bearing)).normalize();
    right.set(dir.z, 0, -dir.x).normalize();
    up.crossVectors(dir, right);
    const scale = camera.projectionMatrix.elements[5] / (target.kind === 'air' ? .96 : .89);
    let distance = 3;
    for (let i = 0; i < 8; i++) {
      point.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(model).sub(center);
      distance = Math.max(distance, point.dot(dir) + scale * Math.max(Math.abs(point.dot(right)), Math.abs(point.dot(up))));
    }
    camera.position.copy(center).addScaledVector(dir, distance);
    camera.lookAt(center);
    ground.position.set(center.x, field.height(center.x, center.z, center.y) - .08, center.z);
    return distance;
  }
  return {
    scene, camera, ground, frame,
    dispose() { ground.geometry.dispose(); ground.material.dispose(); },
  };
}
