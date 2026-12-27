// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { Frustum, Matrix4, Vector3 } from 'three';
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { damageBuilding } from '../../../../game-mode/src/world/buildings.js';
import { behind } from '../../battle/camera-motion.js';
import { camera, scene } from '../../battle/scene.js';

const reach = 400, nearby = [], hit = new Vector3(), way = new Vector3();
const frustum = new Frustum(), seen = new Matrix4();

/** 다리와 육교를 맞히고, 스스로 달리게 하고, 살아 있는데 그리지 않는 유닛을 찾는다. */
export function openGround(navigation) {
  let kept;
  /** 그리는 메쉬의 수. 그리는 층을 비운 것과 셀 것이 없는 묶음은 뺀다. */
  function drawnIn(root) {
    let n = 0;
    root.traverseVisible(object => { if ((object.isMesh || object.isSprite) && object.layers.mask && object.geometry && (object.count ?? 1) > 0) n++; });
    return n;
  }
  function attached(object) { for (let at = object; at; at = at.parent) { if (at === scene) return true; if (!at.visible) return false; } return false; }
  return {
    /** 가까운 온전한 상판 한 칸에 게임의 피해 함수로 큰 한 발을 넣는다. 맞힌 칸의 이름을 돌려준다. */
    breakDeck() {
      const { x, z } = tankRoot.position;
      let best, least = Infinity;
      for (const b of field.near(x, z, reach, nearby)) {
        if (!b.isDeck || b.lasting || b.state !== 'intact') continue;
        const away = Math.hypot(b.x - x, b.z - z);
        if (away < least) { least = away; best = b; }
      }
      if (!best) return;
      hit.set(best.x, best.deckY, best.z); way.set(best.x - x, 0, best.z - z);
      damageBuilding(best, 5000, hit, way);
      return { name: best.name, kind: best.bridge.foot ? '육교' : '다리', away: Math.round(least), down: best.state !== 'intact' };
    },
    /** 가까운 온전한 건물 `n` 채에 게임의 피해 함수로 큰 한 발씩 넣는다. 다 무너졌는지 보고 남은 것을 다시 맞히는 함수를 준다. 두 판을 견주는 장면(verification/cheat/pair-scene.js)과 같은 규칙이다. */
    fell(n) {
      const { x, z } = tankRoot.position, away = b => Math.hypot(b.x - x, b.z - z);
      const chosen = [...field.near(x, z, 260)].filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').sort((a, b) => away(a) - away(b)).slice(0, n);
      return {
        again() { let left = 0; for (const b of chosen) { if (b.state !== 'ruined') left++; if (b.state === 'intact') damageBuilding(b, b.maxHp * 4, hit.set(b.x, b.baseY + 3, b.z)); } return !left; },
        get down() { return chosen.filter(b => b.state === 'ruined').length; },
      };
    },
    drive() { field.startAutomaticDrive(); },
    /** 지금 자리와 방향. */
    home: () => ({ at: [tankRoot.position.x, tankRoot.position.z], y: tankRoot.position.y, yaw: tankRoot.rotation.y }),
    /** `at` 에서 400m 넘게 떨어진 가장 가까운 목적지. 바퀴마다 같은 곳으로 떠나 같은 길을 달린다. */
    goalFrom(at) {
      kept = { stops: field.navigation.stops.slice() };
      const far = place => Math.hypot(place.at[0] - at[0], place.at[1] - at[1]), found = (navigation.presets ?? []).filter(place => far(place) > 400).sort((a, b) => far(a) - far(b))[0];
      if (!found) throw new Error('400m 밖의 목적지가 없습니다');
      return found;
    },
    /** 전차와 시점만 `spot` 으로 되돌리고 `goal` 로 다시 떠난다. 적과 잔해, 부순 건물, 도로의 웨이브는 그대로다. */
    backTo(spot, goal) {
      field.placeTank(spot); late.steeringPolicy.reset();
      late.camTarget.copy(late.tgtLook).add(tankRoot.position);
      late.camYaw = late.tgtYaw = behind(spot.yaw);
      field.navigation.set([goal], false); field.startAutomaticDrive();
    },
    freeGoal() { if (kept) field.navigation.set(kept.stops, false); kept = undefined; },
    /** 호위전차를 모두 거둔다. 다시 부르면 처음처럼 내려온다. */
    dismiss() { field.squad?.clear(); field.escort?.stop(); },
    get speed() { return Math.abs(late.steeringPolicy.linearVel); },
    get spot() { return [tankRoot.position.x, tankRoot.position.z]; },
    /** 화면 안에 살아 있는데 그리는 메쉬가 하나도 없는 유닛. `escorts` 는 살아 있는 호위전차의 수다. */
    vanished() {
      const lost = [];
      frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      // 다음 출격을 기다리는 전투기는 게임이 일부러 숨긴다(jets.js).
      const resting = e => e.jetPhase === 'delay' || e.jetPhase === 'cooldown';
      for (const e of enemies) if (e.alive && !resting(e) && frustum.containsPoint(e.root.position) && !(attached(e.root) && drawnIn(e.root))) lost.push({ id: e.id, kind: e.isJet ? 'jet' : e.kind, name: e.spec?.id, shown: e.root.visible, away: Math.round(camera.position.distanceTo(e.root.position)) });
      const live = (field.squad?.units ?? []).filter(unit => unit.live), body = scene.children.find(child => child.name === 'Battle escorts')?.children.find(child => child.name === 'Escort body');
      const drawn = body?.visible && body.layers.mask ? body.geometry.instanceCount : 0;
      if (live.length && live.some(unit => frustum.containsPoint(unit.root.position)) && (drawn < live.length || live.some(unit => !unit.root.visible))) lost.push({ id: 'escort', kind: 'escort', live: live.length, drawn });
      return lost;
    },
  };
}
