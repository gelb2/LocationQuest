// 정본: [호위전차](../../../game-mode/README.md#호위전차)
// 호위전차 투입(ESCORT_DEPLOY). 로딩 화면에서 전차 네 대와 컨테이너 네 기를 만들어 두고, 부르면 자리를 정해 내려보낸다.
import { buildEscortTankMesh, idleEscortTank } from '../../../game-mode/src/escort/mesh.js';
import { createMolotDrop } from '../../../game-mode/src/escort/molot.js';
import { escortPosts } from '../../../game-mode/src/escort/landing.js';
import { shtoraLensMat } from '../../../game-mode/src/tank/hull.js';
import { escortDraw } from './escort-draw.js';

// 현장무전은 앞 무전이 다 읽힌 뒤에 올린다. 컨테이너가 내려온 다음이다.
const secondCall = 13;
const idle = (tank, dt) => idleEscortTank(tank, dt, shtoraLensMat.emissiveIntensity);

/** 컨테이너 자리를 고를 때 묻는 땅. 고가가 겹친 곳에서는 하늘에서 먼저 닿는 상판이 답이다. */
export function landingGround(field) {
  const sky = 1e5, found = [];
  return {
    ready: (x, z) => field.ready2(x, z),
    height: (x, z) => field.height(x, z, sky),
    water: (x, z) => field.deckAt(x, z, sky) ? 0 : field.waterBody(x, z),
    buildings(x, z, reach) {
      let count = 0;
      for (const b of field.near(x, z, Math.max(3.1, reach), found)) {
        if (b.state !== 'intact' || b.isDeck || field.gap(b, x, z) > reach) continue;
        // 무너지지 않는 건물 위에는 내리지 않는다.
        count += b.lasting ? 5 : 1;
      }
      return count;
    },
  };
}

/** `radio(line)` 는 티커의 몇째 줄을 올릴지 받는다. `onReady(index, position, heading)` 는 한 대가 출격을 마칠 때마다 부른다. */
export function openEscort({ field, tank, lifetime, radio = () => {}, random = Math.random }) {
  const tanks = escortPosts.map(({ slot }) => buildEscortTankMesh(slot));
  for (const { root } of tanks) root.visible = false;
  const escort = { onReady: undefined };
  const drop = createMolotDrop({ tanks, center: tank, ground: landingGround(field), random, onReady: (index, position, heading) => escort.onReady?.(index, position, heading) });
  const draw = escortDraw({ tanks, pods: drop.pods, lifetime });
  let callAt = Infinity;
  Object.assign(escort, {
    tanks, drop, draw,
    /** 조준과 무관한 움직임. 레이더, 반동, 기관총 반동, 배출 해치, 붉은 후광이다. */
    idle,
    /** 강하를 시작한다. `list` 는 내려보낼 기체 번호(0 북 agl, 1 서 kashtan, 2 동 cram, 3 남 hmg)다. 먼저 부른 강하가 끝나지 않았으면 false 다. */
    deploy(list) {
      if (!drop.deploy(list)) return false;
      radio(0);
      callAt = field.clock + secondCall;
      return true;
    },
    step(dt) {
      if (field.clock >= callAt) { callAt = Infinity; radio(1); }
      if (drop.active) drop.update(dt);
      // 출격을 마친 뒤에는 전투 쪽이 `idle` 을 부른다.
      for (let i = 0; i < tanks.length; i++) if (drop.pods[i].state === 'rollout') idle(tanks[i], dt);
    },
    /** 땅에 닿은 기체와 컨테이너의 접지 그늘. `put(x, z, 방향, 폭, 길이, 높이)`. */
    shades(put) {
      for (let i = 0; i < tanks.length; i++) {
        const { root } = tanks[i], pod = drop.pods[i];
        if (root.visible) put(root.position.x, root.position.z, root.rotation.y, 5, 8.8, root.position.y);
        if (pod.root.visible && pod.alt === 0 && pod.state !== 'sinking') put(pod.spot.x, pod.spot.z, pod.spot.heading, 6.6, 9.2, pod.groundY);
      }
    },
    stop() {
      callAt = Infinity;
      drop.clear();
      for (const { root } of tanks) root.visible = false;
    },
  });
  field.escortDrop = escort;
  lifetime.defer(() => { if (field.escortDrop === escort) field.escortDrop = undefined; });
  return escort;
}
