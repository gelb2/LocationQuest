// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 서울의 고가도로와 다리(world-real/viaducts.js). 윤곽과 높이가 단면 목록으로 들어 있어, 단면을 이어 약 32m 마다 한 칸으로 나눈다. 칸의 체력과 떨어지는 움직임은 decks.js 가 맡는다.
// 칸이 끊기면 그 고가만 합친 메쉬에서 지우고, 남은 구간과 끊긴 칸의 두 조각을 지도가 고가를 지을 때 쓴 함수로 다시 짓는다.
import * as THREE from 'three';
import { boxOf } from '../mapped/area-index.js';
import { deckDepth, sections } from '../mapped/viaducts.js';
import { viaductSteps } from '../world-real/viaducts.js';
import { drain } from '../world-real/steps.js';
import { rubbleGroup } from '../../../game-mode/src/world/buildings.js';
import { keyOf } from './han.js';
import han from './han.json' with { type: 'json' };

const lasting = new Set(han), spanLength = 32;
/** 한강을 건너는 다리인지. */
export const isLasting = item => lasting.has(keyOf(item));

const middle = ({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
/** 단면마다 시작부터의 거리. */
const marksOf = rows => { const marks = [0]; for (let i = 1; i < rows.length; i++) { const [ax, az] = middle(rows[i - 1]), [bx, bz] = middle(rows[i]); marks.push(marks[i - 1] + Math.hypot(bx - ax, bz - az)); } return marks; };
/** 거리 from..to 의 단면들. 끝은 이웃 단면 사이에서 잇는다. */
export function cutRows(rows, marks, from, to) {
  const at = s => { let i = 1; while (i < rows.length - 1 && marks[i] < s) i++; const a = rows[i - 1], b = rows[i], t = Math.max(0, Math.min(1, (s - marks[i - 1]) / (marks[i] - marks[i - 1] || 1))), mix = (p, q) => p + (q - p) * t, end = t < .5 ? a : b; return { l: [mix(a.l[0], b.l[0]), mix(a.l[1], b.l[1])], r: [mix(a.r[0], b.r[0]), mix(a.r[1], b.r[1])], y: mix(a.y, b.y), left: end.left, right: end.right }; };
  return [at(from), ...rows.filter((_, i) => marks[i] > from + .05 && marks[i] < to - .05), at(to)];
}
/** 단면 목록 위의 점에서 상판의 높이. */
export function topOf(rows) {
  const line = rows.map(row => [...middle(row), row.y]);
  return (x, z) => {
    let best = line[0][2], least = Infinity;
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ay] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), away = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
      if (away < least) { least = away; best = ay + (line[i][2] - ay) * t; }
    }
    return best;
  };
}

/** 고가 하나를 칸으로 나눈다. 좌표는 장면의 것이다. */
export function stripSpans(strip, [ox, oz]) {
  const rows = sections(strip).map(({ l, r, ...rest }) => ({ ...rest, l: [l[0] + ox, l[1] + oz], r: [r[0] + ox, r[1] + oz] })), marks = marksOf(rows), length = marks.at(-1), count = Math.max(1, Math.round(length / spanLength)), depth = deckDepth[strip.kind], spans = [];
  if (length < 1) return { rows, marks, spans };
  for (let i = 0; i < count; i++) {
    const low = length * i / count, high = length * (i + 1) / count, part = cutRows(rows, marks, low, high), ring = [...part.map(({ l }) => l), ...part.map(({ r }) => r).reverse(), part[0].l], [ax, az] = middle(part[0]), [bx, bz] = middle(part.at(-1)), long = Math.hypot(bx - ax, bz - az) || 1, heights = part.map(({ y }) => y);
    spans.push({ rows: part, low, high, ring, holes: [], box: boxOf({ ring }), x: (ax + bx) / 2, z: (az + bz) / 2, dir: [(bx - ax) / long, (bz - az) / long], w: high - low, d: Math.hypot(part[0].l[0] - part[0].r[0], part[0].l[1] - part[0].r[1]), deckY: heights.reduce((a, b) => a + b) / heights.length, depth, topAt: topOf(part), baseY: Math.min(...heights) - depth, h: Math.max(...heights) - Math.min(...heights) + depth });
  }
  return { rows, marks, spans };
}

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
