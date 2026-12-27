// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 총구와 겨눈 점을 잇는 조준선. 끝점이 매 장 바뀌므로 화면 밖을 거르는 공도 끝점과 함께 적는다.
import * as THREE from '../compat/three.js';

/** 만들 때는 숨어 있다. */
export function fcsLine(color) {
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  geometry.boundingSphere = new THREE.Sphere();
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.62 }));
  line.visible = false;
  return line;
}

/** 선을 세계 좌표의 두 점에 걸고 보인다. */
export function stretch(line, from, to) {
  const { attributes: { position }, boundingSphere: ball } = line.geometry;
  position.setXYZ(0, from.x, from.y, from.z);
  position.setXYZ(1, to.x, to.y, to.z);
  position.needsUpdate = true;
  ball.center.addVectors(from, to).multiplyScalar(0.5);
  ball.radius = from.distanceTo(to) / 2;
  line.visible = true;
}
