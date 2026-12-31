// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 모은 부품을 층 높이에서 잘라 층 묶음에 건다. 갈라진 자리의 단면은 만들 일만 `b.tears` 에 적어 두고 나중에 하나씩 만든다.
import { field } from '../../../game-mode/src/field/hook.js';
import { storeys } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch } from '../world-real/geometry.js';
import { bindPiece, clip, clipEach, cutSource, eachPiece, eachReady, soup } from './cut.js';
import { withCutPoints as quiet } from './cut-points.js';
import { skipId } from './skip-id.js';
import { halvesOf, markLevels, planesOf } from './tier-planes.js';
import { brokenFloor, tornEdge, underside } from './torn.js';
import { battleWork } from './work.js';

// 건물 하나를 자르는 동안 다시 쓰는 것: 조각의 원점, 바닥판을 적는 묶음.
const halfOnly = [undefined], still = [0, 0, 0];
const floorBatch = new GeometryBatch();
const batchValues = [floorBatch.positions, floorBatch.normals, floorBatch.rimValues, floorBatch.skins, floorBatch.tints, floorBatch.trims, floorBatch.uvs];
function emptyBatch() {
  for (let i = 0; i < batchValues.length; i++) batchValues[i].length = 0;
  floorBatch.low.fill(Infinity);
  floorBatch.high.fill(-Infinity);
  return floorBatch;
}

export function buildingTiers(mats, trims, cover) {
  /** 윤곽을 채운 바닥판을 작업 자리에 만든다. `half` 가 있으면 그쪽만 남긴다. */
  function slab(work, local, height, spacing, half) {
    const source = quiet(() => { const batch = emptyBatch(); batch.floor(local, height, spacing); return cutSource(batch, mats.foundation); });
    const made = soup(source, undefined, undefined, work);
    if (!half) return made;
    halfOnly[0] = half;
    const cut = clip(made, halfOnly, work);
    if (!cut) throw new RangeError(`절단 작업 자리 부족 ${made.count}`);
    return cut;
  }

  /** `ready` 는 작업 스레드가 미리 자른 조각(cut-ahead.js)이다. 있으면 `parts` 를 자르지 않고 그것을 건다. */
  return (b, parts, work, ready) => {
    const { x, z, h, item } = b, floor = storeys(item).height, levels = markLevels(h, floor);
    const local = { ring: b.ring.map(([px, pz]) => [px - x, pz - z]), holes: b.holes.map(hole => hole.map(([px, pz]) => [px - x, pz - z])) };
    const [px, pz] = b.push ?? [Math.sin(b.yaw), Math.cos(b.yaw)], halves = halvesOf(b.isTall, px, pz);
    let state = hashId('torn' + b.id) % 2147483646 + 1;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    // 깨진 단면은 무너지기 시작할 때 보인다(crumble.js). 떼어 내는 프레임이 길어지지 않게 한 프레임에 하나씩 만든다.
    // 윤곽보다 가는 탑(N서울타워)은 자료에 적힌 높이 위에서 슬래브를 만들지 않는다.
    const tear = (grp, make, foot, level) => b.special && level > item.heightM + 1 || b.tears.push(() => {
      if (!b.group || b.state === 'ruined' || !grp.visible) return;
      const work = battleWork(), mark = work.mark();
      eachPiece(make(work), trims, [0, foot, 0], mesh => {
        mesh.visible = b.state !== 'intact';
        mesh.userData.torn = true;
        bindPiece(mesh, grp);
        field.layer(mesh);
      });
      work.rewind(mark);
    });
    b.tears = [];
    // 넓은 바닥판은 칸을 넓혀 한 장이 400칸쯤을 넘지 않게 한다.
    const grid = Math.max(b.isTall ? 3 : 6, Math.sqrt(b.w * b.d / 400));
    for (let t = 0; t + 1 < levels.length; t++) for (const half of halves) {
      const side = half ? (u, v) => u * half[0] + v * half[2] >= 0 : undefined;
      const [low, high] = [levels[t], levels[t + 1]], foot = low === -Infinity ? 0 : low, grp = b.frame.levels[b.tiers.length];
      skipId();
      grp.visible = true;
      grp.position.set(0, foot, 0);
      grp.quaternion.identity();
      grp.scale.set(1, 1, 1);
      grp.userData.house = b;
      const planes = planesOf(low, high, half), hang = mesh => { bindPiece(mesh, grp); cover?.add(mesh, true, b.tile, b.id); };
      still[1] = foot;
      if (ready) { for (const row of ready.rows) if (row.tier === b.tiers.length) eachReady(ready.bytes, row, ready.materials[row.part], hang); }
      else for (let i = 0; i < parts.length; i++) clipEach(parts[i].from, planes, work, part => eachPiece(part, parts[i].material, still, hang));
      if (high < Infinity) {
        // 층이 갈라지면 보이는 슬래브 윗면.
        tear(grp, work => brokenFloor(slab(work, local, (u, v) => high - .04 - .55 * Math.abs(Math.sin(u * 1.7 + v * .6) * Math.sin(v * 1.3 - u * .4 + b.yaw)), grid, half), random, work), foot, high);
        tear(grp, work => tornEdge(local, high, 1, b.hue, random, floor, side, undefined, work), foot, high);
      }
      if (low > -Infinity) {
        tear(grp, work => underside(slab(work, local, () => low + .06, undefined, half), work), foot, low);
        tear(grp, work => tornEdge(local, low, -1, b.hue, random, floor, side, undefined, work), foot, low);
      }
      // 원본은 부서진 층의 재질을 회갈색 하나로 바꾼다. 지도의 건물은 그 건물의 벽을 그대로 둔다.
      b.tiers.push({ grp, far: half === halves[1], localY: foot, h: Math.min(h, high) - foot, origMats: [] });
    }
  };
}
