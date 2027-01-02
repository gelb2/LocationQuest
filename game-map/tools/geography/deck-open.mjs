// 고가의 방호벽이 서울시 상판의 차로를 가로막는 구간을 잰다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
import { edgeDistance } from '../../src/mapped/bridge-grade.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { sections } from '../../src/mapped/viaducts.js';

/** 상판 안쪽으로 들어간 깊이, 높이 차의 한도, 바깥으로 같은 상판이 이어져야 하는 길이(m). */
export const inside = .5, slab = .35, beyond = 2.5;
const short = 15, gap = .25;

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** 고가의 가장자리(0 왼쪽, 1 오른쪽)를 따라 `gap`마다 본 점. `stands`는 방호벽이 선 구간인지이다. */
export function samples(strip, side) {
  const rows = sections(strip), out = [];
  let s = 0;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i], mid = row => mix(row.l, row.r, .5), long = Math.hypot(mid(b)[0] - mid(a)[0], mid(b)[1] - mid(a)[1]);
    const key = side ? 'right' : 'left', stands = !(a[key] && b[key]), count = Math.max(1, Math.ceil(long / gap));
    for (let k = i === 1 ? 0 : 1; k <= count; k++) {
      const t = k / count, edge = mix(side ? a.r : a.l, side ? b.r : b.l, t), center = mix(mid(a), mid(b), t), width = Math.hypot(edge[0] - center[0], edge[1] - center[1]) || 1;
      out.push({ s: s + long * t, edge, out: [(edge[0] - center[0]) / width, (edge[1] - center[1]) / width], y: a.y + (b.y - a.y) * t, stands, at: i });
    }
    s += long;
  }
  return out;
}

/** 그 점의 방호벽이 같은 높이의 상판 차로 위에 서 있는지. `point`와 `out`은 조각 좌표를 도시 좌표로 바꾼 것이다. */
export function blocks(decks, [x, z], [ux, uz], y) {
  return decks.some(deck => Math.abs(deck.y - y) <= slab && containsPoint(deck, [x, z]) && edgeDistance(deck, x, z) >= inside
    && [beyond / 2, beyond].every(reach => containsPoint(deck, [x + ux * reach, z + uz * reach])));
}

/** 고가 하나에서 여는 구간 `[쪽, 시작 cm, 끝 cm]`. 거리는 고가의 첫 단면에서 가운데 선을 따라 잰다.
 * 열린 자리 사이에 남은 15m 아래의 토막도 연다(viaducts.py의 clear_lanes와 같은 규칙). */
export function openEdges(strip, decks, out = p => p) {
  if (strip.foot || strip.rail) return [];
  const found = [];
  for (const side of [0, 1]) {
    const all = samples(strip, side).map(item => {
      const edge = out(item.edge), cut = item.stands && blocks(decks, edge, item.out, item.y);
      return { s: item.s, cut, bare: !item.stands || cut };
    });
    for (let i = 0; i < all.length; i++) {
      if (all[i].bare) continue;
      let end = i;
      while (end + 1 < all.length && !all[end + 1].bare) end++;
      if (i > 0 && end + 1 < all.length && all[end].s - all[i].s < short && (all[i - 1].cut || all[end + 1].cut)) for (let k = i; k <= end; k++) all[k].cut = true;
      i = end;
    }
    for (let i = 0; i < all.length; i++) {
      if (!all[i].cut) continue;
      let end = i;
      while (end + 1 < all.length && all[end + 1].cut) end++;
      // 표본 사이에 남는 조각이 서지 않게 양 끝을 표본 간격의 두 배만큼 넓힌다.
      found.push([side, Math.max(0, Math.round((all[i].s - 2 * gap) * 100)), Math.round((all[end].s + 2 * gap) * 100)]);
      i = end;
    }
  }
  return found;
}
