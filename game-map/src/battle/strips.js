// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 서울의 고가도로와 다리(world-real/viaducts.js). 윤곽과 높이가 단면 목록으로 들어 있어, 단면을 이어 약 32m 마다 한 칸으로 나눈다. 칸의 체력과 떨어지는 움직임은 deck-spans.js 와 deck-fall.js 가 맡는다.
// 칸이 끊기면 그 고가만 합친 메쉬에서 지우고, 남은 구간과 끊긴 칸의 두 조각을 지도가 고가를 지을 때 쓴 함수로 다시 짓는다.
import * as THREE from 'three';
import { boxOf } from '../mapped/area-index.js';
import { withCutPoints } from './cut-points.js';
import { viaductSteps } from '../world-real/viaducts.js';
import { drain } from '../world-real/steps.js';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { bindPiece, cutCollector, eachPiece, releaseCuts, soup, stands } from './cut.js';
import { battleWork } from './work.js';
import { castLayer } from '../shared/unit-layers.js';
import { cutRows, middle } from './strip-shape.js';

const building = { state: 'intact' };
/** 단면 목록을 지도의 고가 함수로 짓는다. 무리의 원점은 `at` 이다. */
function build(group, strip, rows, from, mats, [x, y, z]) {
  const collector = cutCollector(), made = { ...strip, from, p: rows.map(({ l, r, y: top, left, right }) => [(l[0] - x) * 100, (l[1] - z) * 100, (r[0] - x) * 100, (r[1] - z) * 100, (top - y) * 100, left << 2 | right]) };
  withCutPoints(() => drain(viaductSteps(collector, { viaducts: { strips: [made], piers: [] }, surface: { water: [] }, elevation: { waterY: 0 } }, () => 1e4, mats)));
  group.position.set(x, y, z);
  // 다 지을 때까지는 멀쩡한 상판으로 친다. 먼저 담은 조각을 뒤의 조각이 거두지 않는다.
  const work = battleWork(), { userData } = group, { house } = userData;
  userData.house = building;
  for (const source of collector.children) {
    const mark = work.mark();
    eachPiece(soup(source, undefined, undefined, work), source.material, undefined, mesh => {
      mesh.name = source.name;
      mesh.castShadow = source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      if (!mesh.castShadow) mesh.layers.disable(castLayer);
      bindPiece(mesh, group);
    });
    work.rewind(mark);
  }
  userData.house = house;
  return group;
}

/** `lost` 는 칸이 모자라 그림을 내준 조각을 받는다. 그 조각을 밟던 면도 함께 치운다. */
export function wireStrips({ mats, lost }) {
  function retire(grp) {
    releaseCuts(grp.userData);
    if (grp.userData.owner) grp.userData.owner.grp = null;
    grp.userData.owner = grp.userData.house = null;
  }
  /** 끊긴 칸의 조각은 칸 하나만 내주어도 통째로 치운다. 멀쩡한 상판의 그룹은 그대로 둔다. */
  function lose(grp) {
    const { owner } = grp.userData;
    if (!owner || stands(grp.userData)) return false;
    discard(owner);
    lost?.(owner);
    return true;
  }
  const poses = new ReusePool(384, () => {
    const grp = new THREE.Group();
    grp.userData.cuts = [];
    grp.userData.lose = () => lose(grp);
    return grp;
  }, retire);
  /** `house` 는 이 그림이 붙은 칸이다. 칸이 멀쩡한 동안에는 절단 칸을 거두지 않는다. */
  function take(owner, house) {
    // 자세가 모자라면 끊긴 칸의 조각 가운데 오래된 것을 치운다.
    if (poses.active === poses.items.length) for (let i = poses.first; i !== -1 && !lose(poses.items[i]); i = poses.next[i]);
    const grp = poses.dequeue();
    grp.userData.owner = owner;
    grp.userData.house = house;
    owner.grp = grp;
    grp.position.set(0, 0, 0);
    grp.quaternion.identity();
    for (let i = 0; i < 4; i++) Math.random();
    return grp;
  }
  function discard(owner) {
    if (Array.isArray(owner)) { for (const each of owner) discard(each); owner.length = 0; return; }
    const grp = owner?.grp;
    if (!grp || grp.userData.owner !== owner) return;
    retire(grp);
    poses.release(grp);
  }
  /** 끊긴 칸을 뺀 나머지 구간을 한 무리로 다시 짓는다. */
  function rest(bridge) {
    discard(bridge.rest);
    const { strip, rows, marks, spans } = bridge, all = bridge.rest ??= [];
    for (let i = 0; i < 4; i++) Math.random();
    for (let i = 0; i < spans.length;) {
      if (spans[i].state !== 'intact') { i++; continue; }
      let to = i;
      while (to + 1 < spans.length && spans[to + 1].state === 'intact') to++;
      const section = {};
      all.push(section);
      build(take(section, spans[i]), strip, cutRows(rows, marks, spans[i].low, spans[to].high), strip.from + spans[i].low, mats, [spans[i].x, 0, spans[i].z]);
      i = to + 1;
    }
  }
  return {
    /** 칸 하나를 두 조각으로 나눈다. */
    halve(b) {
      const { strip, rows, marks } = b.bridge, mid = (b.low + b.high) / 2;
      b.halves = [[b.low, mid, 1], [mid, b.high, -1]].map(([from, to, inner]) => {
        const part = cutRows(rows, marks, from, to), ends = [middle(part[0]), middle(part.at(-1))], center = [0, 1].map(k => (ends[0][k] + ends[1][k]) / 2), ring = [...part.map(({ l }) => l), ...part.map(({ r }) => r).reverse(), part[0].l];
        const half = { center, ring, holes: [], box: boxOf({ ring }), inner, half: (to - from) / 2 };
        build(take(half, b), strip, part, strip.from + from, mats, [center[0], b.deckY, center[1]]);
        return half;
      });
    },
    rest, take, discard, counts: () => poses.counts(),
  };
}
