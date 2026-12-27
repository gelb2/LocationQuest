// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 모은 부품을 층 높이에서 잘라 층 묶음에 건다. 갈라진 자리의 단면은 만들 일만 `b.tears` 에 적어 두고 나중에 하나씩 만든다.
import { field } from '../../../game-mode/src/field/hook.js';
import { storeys } from '../mapped/facade-grid.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch } from '../world-real/geometry.js';
import { bindPiece, clip, clipEach, cutSource, eachPiece, roomFor, soup } from './cut.js';
import { withCutPoints as quiet } from './cut-points.js';
import { skipId } from './skip-id.js';
import { brokenFloor, tornEdge, underside } from './torn.js';
import { battleWork } from './work.js';

// 건물 하나를 자르는 동안 다시 쓰는 것: 층 높이, 자르는 평면, 바닥판을 적는 묶음.
const levels = [], planes = [], under = [0, 1, 0, 0], over = [0, -1, 0, 0], halfOnly = [undefined], still = [0, 0, 0];
const floorBatch = new GeometryBatch();
const batchValues = [floorBatch.positions, floorBatch.normals, floorBatch.rimValues, floorBatch.skins, floorBatch.tints, floorBatch.trims, floorBatch.uvs];
function emptyBatch() {
  for (let i = 0; i < batchValues.length; i++) batchValues[i].length = 0;
  floorBatch.low.fill(Infinity);
  floorBatch.high.fill(-Infinity);
  return floorBatch;
}

/** 층수 나누기는 원본과 같고, 나누는 높이는 그 건물의 층에 맞춘다. */
function markLevels(h, floor) {
  const count = h >= 60 ? 7 : h >= 40 ? 6 : h >= 26 ? 5 : h > 16 ? 4 : 2;
  levels.length = 0;
  levels.push(-Infinity);
  for (let t = 1; t < count; t++) { const level = t === 1 ? Math.max(1, Math.round(Math.min(4.2, h * .28) / floor)) * floor : Math.round((h / count * t) / floor) * floor; if (level > (levels.at(-1) === -Infinity ? 0 : levels.at(-1)) + .5 && level < h - .5) levels.push(level); }
  levels.push(Infinity);
}

/** 큰 부품은 원본을 꼭짓점 `reach` 개씩 훑어 자르고, 자른 것은 가장 큰 칸 `boxes` 개만큼씩 조각에 담는다. 그 사이마다 멈출 수 있다. */
const reach = 12288, boxes = 4;
/** 꼭짓점 하나를 조각에 담는 시간은 한 번 훑는 시간의 두 배다(맥미니의 노드에서 1ms에 5만 개와 10만 개). */
const laying = 2;
const tiersOf = b => { markLevels(b.h, storeys(b.item).height); return (levels.length - 1) * (b.isTall ? 1 : 2); };

export function buildingTiers(mats, trims, cover) {
  // 자르는 중인 부품의 결과. 구간마다 작업 자리에 이어 적어 두고, 다 훑으면 한꺼번에 조각으로 나눈다. 조각 수가 한 번에 자를 때와 같다.
  const cut = { part: null, first: 0, mark: 0, b: null, grp: null, material: null, work: null };
  const bind = mesh => { bindPiece(mesh, cut.grp); cover?.add(mesh, true, cut.b.tile, cut.b.id); };
  const draw = part => eachPiece(part, cut.material, still, bind);
  function clear() {
    if (!cut.part) return;
    cut.part.first = cut.first;
    cut.work.rewind(cut.mark);
    cut.part = null;
  }
  /** 모은 것 가운데 `most` 개를 조각에 담고 담은 수를 돌려준다. 다 담으면 작업 자리를 돌려준다. */
  function lay(most = Infinity) {
    const { part } = cut;
    if (!part) return 0;
    const all = part.count, count = Math.min(all, most);
    part.count = count;
    draw(part);
    part.first += count;
    part.count = all - count;
    if (count === all) clear();
    return count;
  }
  /** 원본의 한 구간을 잘라 모은 것 뒤에 잇는다. 작업 자리에 담기지 않으면 모은 것을 먼저 담고 그 구간은 반씩 나눠 바로 담는다. */
  function gather(from, start, end) {
    const { work, part } = cut, mark = work.mark(), out = clip(from, planes, work, start, end);
    if (!out) { lay(); clipEach(from, planes, work, draw, start, end); }
    else if (part) part.count += out.count;
    else { cut.part = out; cut.first = out.first; cut.mark = mark; }
  }
  /** 윤곽을 채운 바닥판을 작업 자리에 만든다. `half` 가 있으면 그쪽만 남긴다. */
  function slab(work, local, height, spacing, half) {
    const source = quiet(() => { const batch = emptyBatch(); batch.floor(local, height, spacing); return cutSource(batch, mats.bridge); });
    const made = soup(source, undefined, undefined, work);
    if (!half) return made;
    halfOnly[0] = half;
    const cut = clip(made, halfOnly, work);
    if (!cut) throw new RangeError(`절단 작업 자리 부족 ${made.count}`);
    return cut;
  }

  /** 층마다 부품을 자른다. 한 일을 내주며 멈춘다. 일은 훑은 꼭짓점의 수로 세고, 담은 꼭짓점은 두 배로 센다. 층 높이와 자르는 평면을 함께 쓰므로 한 채를 다 자른 뒤에 다음 채를 연다. */
  function* stack(b, parts, work) {
    const { x, z, h, item } = b, floor = storeys(item).height;
    markLevels(h, floor);
    const local = { ring: b.ring.map(([px, pz]) => [px - x, pz - z]), holes: b.holes.map(hole => hole.map(([px, pz]) => [px - x, pz - z])) };
    // 낮은 건물은 맞은 쪽과 먼 쪽 두 덩이로도 자른다. 맞은 쪽이 먼저 무너진다.
    const [px, pz] = b.push ?? [Math.sin(b.yaw), Math.cos(b.yaw)], halves = b.isTall ? [null] : [[-px, 0, -pz, 0], [px, 0, pz, 0]];
    let state = hashId('torn' + b.id) % 2147483646 + 1;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    // 깨진 단면은 무너지기 시작할 때 보인다(crumble.js). 떼어 내는 프레임이 길어지지 않게 한 프레임에 하나씩 만든다.
    // 윤곽보다 가는 탑(N서울타워)은 자료에 적힌 높이 위에서 슬래브를 만들지 않는다.
    const tear = (grp, make, foot, level) => b.special && level > item.heightM + 1 || b.tears.push(() => {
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
      planes.length = 0;
      if (low > -Infinity) { under[3] = low; planes.push(under); }
      if (high < Infinity) { over[3] = -high; planes.push(over); }
      if (half) planes.push(half);
      still[1] = foot;
      // 자르다 그만두어도 건 조각을 모두 돌려주도록 층을 먼저 적는다.
      // 원본은 부서진 층의 재질을 회갈색 하나로 바꾼다. 지도의 건물은 그 건물의 벽을 그대로 둔다.
      b.tiers.push({ grp, far: half === halves[1], localY: foot, h: Math.min(h, high) - foot, origMats: [] });
      for (let i = 0; i < parts.length; i++) {
        const { from, material } = parts[i];
        Object.assign(cut, { b, grp, material, work });
        let spent = 0;
        for (let start = 0; start < from.count; start += reach) {
          const end = Math.min(from.count, start + reach);
          gather(from, start, end);
          spent += end - start;
          if (end < from.count) { yield spent; spent = 0; }
        }
        while (cut.part) {
          spent += lay(roomFor('detail', Infinity) * boxes) * laying;
          if (cut.part) { yield spent; spent = 0; }
        }
        yield spent;
      }
      if (high < Infinity) {
        // 층이 갈라지면 보이는 슬래브 윗면.
        tear(grp, work => brokenFloor(slab(work, local, (u, v) => high - .04 - .55 * Math.abs(Math.sin(u * 1.7 + v * .6) * Math.sin(v * 1.3 - u * .4 + b.yaw)), grid, half), random, work), foot, high);
        tear(grp, work => tornEdge(local, high, 1, b.hue, random, floor, side, undefined, work), foot, high);
      }
      if (low > -Infinity) {
        tear(grp, work => underside(slab(work, local, () => low + .06, undefined, half), work), foot, low);
        tear(grp, work => tornEdge(local, low, -1, b.hue, random, floor, side, undefined, work), foot, low);
      }
    }
  }
  return {
    /** 자르다 그만두면 모으던 것을 버린다. */
    *steps(b, parts, work) { try { yield* stack(b, parts, work); } finally { clear(); } },
    /** 모으던 것을 바로 조각에 담아 작업 자리를 비운다. */
    lay,
    /** 꼭짓점 `count` 개짜리 모형을 다 자르기까지 `steps` 가 내줄 일. 층에 걸친 삼각형이 갈라져, 담는 꼭짓점은 원본의 1.24배다(서울에서 큰 24채). */
    weigh: (b, count) => count * (tiersOf(b) + 1.24 * laying),
  };
}
