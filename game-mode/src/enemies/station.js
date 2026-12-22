// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import * as THREE from '../compat/three.js';

// 같은 사본은 재투입 때까지 장면의 같은 부모 밑에 둔다.
// 화면 바깥 비행의 위치는 게임에서 갱신하고 숨은 사본의 자식 행렬만 건너뛴다.
function register(parent, obj) {
  const update = obj.updateMatrixWorld;
  obj.visible = false;
  obj.updateMatrixWorld = function(force) {
    if (this.visible) update.call(this, force);
  };
  parent.add(obj);
  return () => {
    obj.removeFromParent();
    obj.updateMatrixWorld = update;
  };
}
export function stationUnit(made, enemyGroup) {
  made.state = { waveLevel: undefined };
  const removeRoot = register(enemyGroup, made.root);
  const removeShadow = made.shadowMesh && register(enemyGroup, made.shadowMesh);
  if (made.shadowMesh) {
    made.wheels ??= [];
    made.flight = { pass: { loop: null, over: false, away: false }, jetDir: new THREE.Vector3(), jetVel: new THREE.Vector3(), jetAim: new THREE.Vector3() };
  }
  made.stationed = true;
  return () => {
    made.stationed = false;
    removeShadow?.();
    removeRoot();
  };
}
