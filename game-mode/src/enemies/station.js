// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import * as THREE from '../compat/three.js';
import { field } from '../field/hook.js';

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
/**
 * 사본이 새 적으로 나올 때 앞 생애에 적은 것을 지운다. 적 객체는 사본마다 하나를 다시 쓴다.
 * 옛 길이 남으면 처음부터 그 길로 가다 건물에 걸리고, 표시가 남으면 막힘을 사본마다 한 번만 센다. 길 객체는 새로 만들지 않고 비운다.
 */
export function renewState(e, x, z) {
  e.stuck = e.lost = e.buried = e.inWall = e.close = e.dived = false;
  e.fall = 0; e.fellAt = -9; e.deckY = NaN;
  e.foe = e.foeAt = e.foeSeen = e.foeSeenAt = e.seen = e.seenAt = undefined;
  e.shownAt = e.roofAt = e.orbitTight = e.orbitGoal = e.pace = undefined;
  const { nav } = e;
  if (!nav) return;
  nav.path = null; nav.none = nav.parked = nav.near = nav.firing = false; nav.i = nav.wait = nav.pass = nav.turn = nav.join = 0; nav.at = nav.askAt = nav.closeAt = -99; nav.aside.length = 0; nav.through = nav.trailing = undefined;
  nav.from[0] = x; nav.from[1] = z; nav.mark = field.clock;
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
