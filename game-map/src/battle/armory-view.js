// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 무장고의 시점: 고른 무장으로 옮겨 가기, 끌기·벌리기·휠, 전차를 왼쪽(또는 위) 화면 가운데에 두기. 전투의 카메라를 빌려 쓰고 닫을 때 돌려놓는다.
import * as THREE from 'three';
import { boxOf } from '../../../game-mode/src/landscape.js';

const goal = new THREE.Vector3(), look = new THREE.Vector3(), savedPosition = new THREE.Vector3(), savedTarget = new THREE.Vector3(), savedTurn = new THREE.Quaternion();
const lift = 3;
const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

/** `stage` 는 전차를 보이는 자리다. `centred()` 는 투영의 중심을 옮겼을 때 부른다. */
export function armoryView({ stage, canvas, camera, late, field, tank, turret, signal, centred }) {
  // 고른 곳을 향해 부드럽게 옮긴다. 끌기와 확대는 목표값을 바꾼다.
  const view = { yaw: 0, pitch: 0, dist: 0 }, want = { yaw: 0, pitch: .42, dist: 30 }, saved = { yaw: 0, pitch: 0, dist: 0 };
  let anchor = null, on = false;
  function focus(part, yaw, dist = 17) {
    anchor = part;
    want.yaw = tank.rotation.y + turret.rotation.y + yaw;
    want.pitch = .5; want.dist = dist;
  }
  function focusSlot(point) {
    const { x, z } = point.pos, base = point.parent === turret ? 0 : -turret.rotation.y;
    focus(point.ring, base + Math.atan2(x, z) + (Math.abs(x) < .5 ? .5 : 0));
  }

  /** 전차가 왼쪽(또는 위) 화면의 가운데에 오도록 투영의 중심을 옮긴다. */
  function centre() {
    if (!on) return;
    const whole = boxOf(canvas), part = boxOf(stage);
    if (!whole.width || !part.width) return;
    camera.setViewOffset(whole.width, whole.height, whole.width / 2 - (part.left - whole.left + part.width / 2), whole.height / 2 - (part.top - whole.top + part.height / 2), whole.width, whole.height);
    centred();
  }
  const observer = new ResizeObserver(centre);
  observer.observe(stage); observer.observe(canvas);

  const pointers = new Map();
  let spread = 0;
  const clamp = () => { want.pitch = Math.max(.08, Math.min(1.3, want.pitch)); want.dist = Math.max(9, Math.min(70, want.dist)); };
  const apart = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  stage.addEventListener('pointerdown', event => {
    if (pointers.size >= 2) return;
    stage.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) spread = apart();
  }, { signal });
  stage.addEventListener('pointermove', event => {
    const at = pointers.get(event.pointerId);
    if (!at) return;
    const dx = event.clientX - at.x, dy = event.clientY - at.y;
    at.x = event.clientX; at.y = event.clientY;
    if (pointers.size === 2) { const next = apart(); want.dist *= spread / next; spread = next; }
    else { want.yaw -= dx * .0065; want.pitch += dy * .0055; }
    clamp();
  }, { signal });
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(kind, event => pointers.delete(event.pointerId), { signal });
  stage.addEventListener('wheel', event => { event.preventDefault(); want.dist *= Math.exp(event.deltaY * .0012); clamp(); }, { passive: false, signal });

  return {
    focus, focusSlot, centre,
    /** 열기 전의 카메라를 적고, 앞 왼쪽 위에서 전차 전체를 본다. */
    open() {
      on = true;
      savedPosition.copy(camera.position); savedTurn.copy(camera.quaternion); savedTarget.copy(late.camTarget);
      saved.yaw = late.camYaw; saved.pitch = late.camPitch; saved.dist = late.camDist;
      anchor = null;
      look.copy(tank.position).y += lift;
      view.yaw = want.yaw = tank.rotation.y - .7;
      view.pitch = want.pitch = .42;
      view.dist = want.dist = 34;
    },
    move(dt) {
      if (anchor) anchor.getWorldPosition(goal); else goal.copy(tank.position).y += lift;
      const ease = dt ? 1 - Math.exp(-dt * 5) : 1;
      look.lerp(goal, ease);
      view.yaw += turn(want.yaw - view.yaw) * ease;
      view.pitch += (want.pitch - view.pitch) * ease;
      view.dist += (want.dist - view.dist) * ease;
      late.camTarget.copy(look);
      late.camYaw = view.yaw; late.camPitch = view.pitch; late.camDist = view.dist;
      field.placeCamera(camera, 0, 0);
      camera.lookAt(look);
      camera.updateMatrixWorld();
    },
    leave() {
      on = false;
      pointers.clear();
      late.camYaw = saved.yaw; late.camPitch = saved.pitch; late.camDist = saved.dist; late.camTarget.copy(savedTarget);
      camera.position.copy(savedPosition); camera.quaternion.copy(savedTurn);
      camera.clearViewOffset();
      camera.updateMatrixWorld();
    },
    dispose() { observer.disconnect(); },
  };
}
