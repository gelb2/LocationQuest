// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 지상역의 승강장과 지붕(world-real/street-rails.js). 8m 토막마다 체력이 있어 맞은 토막만 무너진다.
// 땅에 선 토막은 건물처럼 전차를 막고, 고가 위의 토막은 밑으로 지나간다. 받치던 상판이 끊기면 함께 떨어진다.
import { blank } from '../gpu-arrays.js';
import { boxOf } from '../mapped/area-index.js';
import { trackNames } from '../world-real/street-rails.js';
import { gap, place, unplace } from './ground.js';
import { holdOf } from './hold.js';
import { spanBox } from './ruin-merged.js';
import { addBox, emptyBox } from './shadow-patch.js';
import { upright, wallDamage } from './wall-damage.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import * as THREE from './three.js';
import { rubbleMat, spawnBuildingDebris, spawnFloorDust } from '../../../game-mode/src/world/buildings.js';

/** 선로 위 전차선의 높이(m). 상판에서 이 높이까지가 그 칸에 놓인 것이다. */
const wireHigh = 9;
const shaded = new Float64Array(6);

/** `redraw` 는 무너진 토막이 그림자를 드리우던 상자를 받는다. */
export function wireHalts(redraw) {
  const fallen = new Map(), crossed = new Set(), marks = wallDamage(), zero = new THREE.Vector3(), whole = new THREE.Group(), away = [0, 0, 0];
  /** 합친 메쉬에서 주인이 `id` 인 구간을 지운다. */
  function erase(tile, id) {
    for (const { at, start, count } of tile.owned?.get(id) ?? []) blank(at, start * 3, count * 3);
  }
  function fall(b) {
    const { tile, box: [w, n, e, s] } = b;
    addBox(spanBox(emptyBox(shaded), tile, b.id), w, b.baseY, n, e, b.baseY + b.h, s);
    b.state = 'ruined';
    if (!fallen.has(tile.id)) fallen.set(tile.id, new Set());
    fallen.get(tile.id).add(b.id);
    erase(tile, b.id);
    audio.playBuildingCollapse(false);
    spawnFloorDust(b.x, b.baseY, b.z, Math.max(b.w, b.d) * .5, 12);
    spawnBuildingDebris(b.x, b.baseY, b.z, b.w, b.h, b.d, 18, zero);
    field.onCollapse(b);
    redraw(shaded);
  }
  /** 토막 하나가 전투에서 갖는 값. 체력과 밀리는 시간은 같은 크기의 건물과 같다. */
  function record(tile, { id, ring: own, x: px, z: pz, base, top, over }) {
    const [ox, oz] = tile.offset, ring = own.map(([x, z]) => [x + ox, z + oz]), box = boxOf({ ring }), h = top - base, hp = Math.round(125 + h * 2.5);
    const b = {
      isHalt: true, isPier: true, isTall: false, isLandmark: false, over, name: '승강장', id, key: tile.id + '|' + id, tile, item: { id, ring, holes: [], heightM: h }, ring, holes: [], box, x: px + ox, z: pz + oz, yaw: 0, w: box[2] - box[0], d: box[3] - box[1], baseY: base, h,
      hold: 0, hp, maxHp: hp, damageStage: 0, state: fallen.get(tile.id)?.has(id) ? 'ruined' : 'intact', group: whole, pivot: null, model: null, coreMesh: null, rubbleMesh: null, facadeMat: rubbleMat, hitMeshes: [], tiers: [], craters: [], ruinH: 0,
      leanAxis: upright, leanAngle: 0, targetLean: 0, shake: 0, hitCooldown: 0, smokeAcc: 0, pushed: 0, push: null, fall: () => fall(b),
    };
    b.hold = holdOf(b.w * b.d, h);
    return b;
  }
  /** 칸 `b` 가 조각 `tile` 의 선로(가운데에서 500m)에 닿는지. */
  const meets = ({ box: [w, n, e, s] }, { offset: [ox, oz] }) => w < ox + 500 && e > ox - 500 && n < oz + 500 && s > oz - 500;
  /** 끊긴 칸 위의 선로, 침목, 자갈, 전선, 전주를 지운다. */
  function clear(b, tile = b.bridge.tile, group = tile.group) {
    const [ox, oz] = tile.offset, low = b.baseY - 1, high = b.baseY + b.h + wireHigh, on = (x, y, z) => y > low && y < high && gap(b, x + ox, z + oz) < .3;
    tile.details?.take((x, z, mesh, matrices, at) => (mesh.name === trackNames.rails || mesh.name === trackNames.sleepers) && on(x, matrices[at + 13], z), [b.x - ox, b.z - oz, Math.max(b.w, b.d) + 8]);
    group.traverse(({ geometry }) => {
      const part = geometry?.userData.track, at = geometry?.attributes.position, array = part && at.array;
      if (!array) return;
      let first = Infinity, last = -1;
      for (let i = part.start; i < part.start + part.count; i += part.size) {
        away[0] = away[1] = away[2] = 0;
        for (let k = 0; k < part.size * 3; k++) away[k % 3] += array[i * 3 + k] / part.size;
        if (!on(away[0], away[1], away[2])) continue;
        array.fill(0, i * 3, (i + part.size) * 3);
        first = Math.min(first, i); last = i + part.size;
      }
      if (last < 0) return;
      at.addUpdateRange(first * 3, (last - first) * 3);
      at.needsUpdate = true;
    });
    for (const { id, x, z } of tile.rails?.masts ?? []) if (gap(b, x + ox, z + oz) < .3) erase(tile, id);
  }
  /** 조각 가장자리의 선로는 옆 조각이 그린다. 끊긴 칸에 닿는 옆 조각에서도 지운다. */
  function beside(b) {
    for (const tile of field.tiles.values()) if (tile !== b.bridge.tile && tile.group && meets(b, tile)) { crossed.add(tile.id); clear(b, tile); }
  }
  const torn = tile => (tile.decks ?? []).flatMap(({ strip, split, spans }) => split && strip?.rail ? spans.filter(({ state }) => state !== 'intact') : []);
  return {
    /** 칸이 끊긴다: 그 위의 선로를 지우고 승강장과 지붕을 떨어뜨린다. */
    under(b) {
      clear(b);
      beside(b);
      for (const halt of b.bridge.tile.halts ?? []) if (halt.state === 'intact' && halt.baseY > b.baseY - 1 && halt.baseY < b.baseY + b.h + wireHigh && gap(b, halt.x, halt.z) < .3) halt.fall();
    },
    open(tile) {
      tile.halts = (tile.railPlan?.halts ?? []).map(halt => record(tile, halt));
      for (const b of tile.halts) { place(b); if (b.state !== 'intact') erase(tile, b.id); else marks.open(b); }
    },
    /** 다시 지은 조각에서 무너진 토막과, 이 조각과 옆 조각의 끊긴 칸 위 선로를 지운다. */
    join(tile, group) {
      for (const id of fallen.get(tile.id) ?? []) erase(tile, id);
      for (const b of torn(tile)) { clear(b, tile, group); beside(b); }
      for (const other of field.tiles.values()) if (other !== tile) for (const b of torn(other)) if (meets(b, tile)) { crossed.add(tile.id); clear(b, tile, group); }
    },
    /** 닫힌 조각의 토막은 버리되, 맞거나 밀린 값은 건물처럼 다음에 열 때까지 남긴다. */
    leave(tile) { for (const b of tile.halts ?? []) { unplace(b); marks.leave(b); } tile.halts = undefined; },
    /** 무너진 역이 있는 조각을 다시 짓게 한다. */
    restore(again) { for (const id of [...fallen.keys(), ...crossed]) again.add(id); crossed.clear(); for (const tile of field.tiles.values()) for (const b of tile.halts ?? []) Object.assign(b, { hp: b.maxHp, state: 'intact', damageStage: 0, pushed: 0, push: null, shake: 0 }); fallen.clear(); marks.clear(); },
  };
}
