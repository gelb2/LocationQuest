// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 목표를 지도 안에 붙들고, 눈을 지붕과 땅 위로 올린다.
import * as THREE from 'three';
import { besideReach } from './roof-sight.js';

/** 지도를 끌 때 목표가 벗어나지 않게 한다. `board` 는 판으로 만든 지도, `free` 는 구역 밖으로 이어지는 지도다. */
export function holdTarget({ orbit, overview, board, free, ground, lower, upper }) {
  const clamped = new THREE.Vector3();
  return () => {
    // A map of tiles goes on past the region it opened with. Only the height of the aim is held there.
    if (board && orbit.object === overview) {
      // A finite board can disappear entirely after a pan. Keep an inset
      // that shrinks with the visible area so the edges remain reachable.
      const half = board.base.w;
      const limit = half - Math.min(half * .6, Math.min(overview.top, overview.right) / (2 * overview.zoom));
      const dx = orbit.target.x - board.center.x, dz = orbit.target.z - board.center.z;
      clamped.set(THREE.MathUtils.clamp(dx, -limit, limit) - dx, 0, THREE.MathUtils.clamp(dz, -limit, limit) - dz);
    } else if (board) clamped.set(0, 0, 0);
    else if (free) {
      const floor = ground(orbit.target.x, orbit.target.z);
      clamped.set(0, Math.min(Math.max(orbit.target.y, floor - 3), floor + 260) - orbit.target.y, 0);
    } else clamped.copy(orbit.target).clamp(lower, upper).sub(orbit.target);
    orbit.target.add(clamped);
    orbit.object.position.add(clamped);
  };
}

/** 트인 자리를 찾아 물러나 보는 가장 먼 거리(m). 여기까지 막혀 있으면 어느 쪽도 트이지 않은 골목이다. */
const lookOut = 440;
/** 위에서 이 거리(m)보다 멀리 두고 보면 화면 가운데가 지붕에 가려도 눈을 옮기지 않는다. 끌거나 확대할 때마다 시점이 튄다. */
const overlook = 160;

/** 가까이 볼 때 눈이 지붕에 가리거나 땅에 묻히지 않게 한다. 축소는 언제나 물러나고, 확대는 물러나지 않는다. `above()` 는 위에서 보는 모습인지다. */
export function clearEye({ orbit, close, ground, hidden, inside, above = () => false }) {
  const reach = new THREE.Vector3(), aim = new THREE.Vector3(NaN), stood = new THREE.Vector3(), stoodAim = new THREE.Vector3(), turned = new THREE.Spherical();
  const { position } = close, blocked = () => hidden(position, orbit.target, above() && position.distanceTo(orbit.target) > overlook);
  const end = () => Math.min(orbit.maxDistance, Math.max(far, lookOut));
  let last = Infinity, open = false, settled = false, zooming = false, far;
  const ways = {
    /** 똑바로 들어 올린다. 내려다보는 기울기의 한계를 넘기면 다음 장에 되돌아와 다시 막힌다. */
    lift() {
      const { x, y, z } = orbit.target, top = Math.min(position.y + 26, y + Math.hypot(position.x - x, position.z - z) / Math.tan(orbit.minPolarAngle));
      while (position.y + 1 <= top && blocked()) position.y += 1;
    },
    /** 같은 방향으로 물러나며 트인 자리를 찾는다. 목표가 건물 안이면 당길수록 벽 속이다. */
    back() { for (let away = far; away <= end() && blocked(); away += 1) position.copy(orbit.target).addScaledVector(reach, away / far); },
    /** 거리는 두고 위에서 내려다보는 쪽으로 세운다. */
    stand() {
      turned.setFromVector3(reach);
      while (turned.phi > orbit.minPolarAngle && blocked()) { turned.phi = Math.max(orbit.minPolarAngle, turned.phi - .03); position.setFromSpherical(turned).add(orbit.target); }
    },
    /** 세워도 높은 건물이 막으면 가장 가까운 트인 방향으로 돌아선다. */
    turn() {
      const { theta } = turned.setFromVector3(reach);
      turned.phi = orbit.minPolarAngle;
      for (let step = 1; step <= 62 && blocked(); step++) { turned.theta = theta + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * .1; position.setFromSpherical(turned).add(orbit.target); }
    },
    /** 같은 방향으로 다가가 막은 것의 앞에 선다. 가장 가까운 거리보다 안쪽이면 다음 장에 밀려나므로 거기까지만 간다. */
    pull() { for (let part = 1; part > .25 && part * far >= orbit.minDistance && blocked(); part -= .05) position.copy(orbit.target).addScaledVector(reach, part); },
    /** 어느 쪽도 트이지 않은 골목이다. 가린 채로 물러나되 건물 속은 피한다. */
    over() {
      for (let away = far; away <= end(); away += 1) if (!inside(position.copy(orbit.target).addScaledVector(reach, away / far))) break;
      settled = true;
    },
    /** 마지막으로 트여 있던 자리에 선다. */
    stay() { position.copy(stood); orbit.target.copy(stoodAim); },
  };
  /** 막혔을 때 해 볼 차례. */
  function order() {
    const within = inside(orbit.target), same = zooming || aim.distanceToSquared(orbit.target) < 1e-6;
    if (same && far > last + 1e-6) return within ? ['lift', 'back', 'stand', 'turn', 'over'] : ['lift', 'stand', 'turn', 'back', 'over'];
    // 확대할 때는 들어 올리지 않는다. 들어 올리면 멀어진다.
    if (same && open && far < last - 1e-6) return within ? ['stay'] : ['stand', 'pull', 'stay'];
    if (same && open) return ['lift', within ? 'stand' : 'pull', 'stay'];
    if (same && settled && far > last - 1e-6 && !inside(position)) return ['over'];
    return within ? ['lift', 'back', 'stand', 'turn'] : ['lift', 'pull'];
  }
  function rise() {
    far = reach.copy(position).sub(orbit.target).length();
    const tries = blocked() ? order() : [];
    settled = false;
    for (const way of tries) if (blocked()) ways[way]();
    position.y = Math.max(position.y, ground(position.x, position.z) + (position.distanceTo(orbit.target) < besideReach ? 1.5 : 3));
    aim.copy(orbit.target); last = position.distanceTo(orbit.target); open = !blocked();
    if (open) { stood.copy(position); stoodAim.copy(orbit.target); }
  }
  /** 확대하고 축소하는 동안에는 보는 곳이 옮겨 가도 지도를 끈 것으로 세지 않는다. */
  rise.zooming = on => { zooming = on; };
  /** 새 구도를 잡는다. 앞의 구도에서 트여 있던 자리는 잊는다. 남겨 두면 위에서 골목으로 내려온 것을 확대로 세어 다시 하늘로 돌려보낸다. */
  rise.forget = () => { aim.setScalar(NaN); last = Infinity; open = settled = false; };
  return rise;
}
