// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 서울의 고가도로와 다리(world-real/viaducts.js). 윤곽과 높이가 단면 목록으로 들어 있어, 단면을 이어 약 32m 마다 한 칸으로 나눈다. 칸의 체력과 떨어지는 움직임은 decks.js 가 맡는다.
// 칸이 끊기면 그 고가만 합친 메쉬에서 지우고, 남은 구간과 끊긴 칸의 두 조각을 지도가 고가를 지을 때 쓴 함수로 다시 짓는다.
import * as THREE from 'three';
import { boxOf } from '../mapped/area-index.js';
import { viaductSteps } from '../world-real/viaducts.js';
import { drain } from '../world-real/steps.js';
import { rubbleGroup } from '../../../game-mode/src/world/buildings.js';
import { cutRows, middle } from './strip-shape.js';

/** 단면 목록을 지도의 고가 함수로 짓는다. 무리의 원점은 `at` 이다. */
function build(strip, rows, from, mats, [x, y, z]) {
  const group = new THREE.Group(), made = { ...strip, from, p: rows.map(({ l, r, y: top, left, right }) => [(l[0] - x) * 100, (l[1] - z) * 100, (r[0] - x) * 100, (r[1] - z) * 100, (top - y) * 100, left << 2 | right]) };
  drain(viaductSteps(group, { viaducts: { strips: [made], piers: [] }, surface: { water: [] }, elevation: { waterY: 0 } }, () => 1e4, mats));
  group.position.set(x, y, z);
  group.userData.unit = true;
  return group;
}
const discard = group => { group?.removeFromParent(); group?.traverse(({ geometry }) => geometry?.dispose()); };

export function wireStrips({ mats }) {
  /** 끊긴 칸을 뺀 나머지 구간을 한 무리로 다시 짓는다. */
  function rest(bridge) {
    discard(bridge.rest);
    const { strip, rows, marks, spans } = bridge, all = bridge.rest = new THREE.Group();
    all.userData.unit = true;
    for (let i = 0; i < spans.length;) {
      if (spans[i].state !== 'intact') { i++; continue; }
      let to = i;
      while (to + 1 < spans.length && spans[to + 1].state === 'intact') to++;
      all.add(build(strip, cutRows(rows, marks, spans[i].low, spans[to].high), strip.from + spans[i].low, mats, [spans[i].x, 0, spans[i].z]));
      i = to + 1;
    }
    rubbleGroup.add(all);
  }
  return {
    /** 칸 하나를 두 조각으로 나눈다. */
    halve(b) {
      const { strip, rows, marks } = b.bridge, mid = (b.low + b.high) / 2;
      b.halves = [[b.low, mid, 1], [mid, b.high, -1]].map(([from, to, inner]) => {
        const part = cutRows(rows, marks, from, to), ends = [middle(part[0]), middle(part.at(-1))], center = [0, 1].map(k => (ends[0][k] + ends[1][k]) / 2), ring = [...part.map(({ l }) => l), ...part.map(({ r }) => r).reverse(), part[0].l], grp = build(strip, part, strip.from + from, mats, [center[0], b.deckY, center[1]]);
        rubbleGroup.add(grp);
        return { grp, center, ring, holes: [], box: boxOf({ ring }), inner, half: (to - from) / 2 };
      });
    },
    rest, discard,
  };
}
