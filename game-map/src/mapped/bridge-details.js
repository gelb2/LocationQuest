import { boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

export const railTop = 1.155;
export const deckThickness = .82;

/** The level of the underside of the lowest bridge deck over a point, or undefined in the open. */
export function deckUndersides(bridges) {
  const near = boxIndex(bridges.filter(bridge => Number.isFinite(bridge.deckY)).map(bridge => [...boxOf(bridge), bridge]));
  return (x, z) => {
    let low;
    for (const [, , , , bridge] of near(x, z)) if (!(bridge.deckY - deckThickness >= low) && containsPoint(bridge, [x, z])) low = bridge.deckY - deckThickness;
    return low;
  };
}

/** Takes away the trees whose crown reaches a deck: `undersides` give the level of the underside over a point. */
export function clearDecks(rows, ...undersides) {
  for (let at = rows.length; at--;) {
    const row = rows[at];
    if (undersides.some(under => under(row.x, row.z) < row.y + row.height + .4)) rows.splice(at, 1);
  }
}

const pointAt = (a, b, fraction) => [
  a[0] + (b[0] - a[0]) * fraction,
  a[1] + (b[1] - a[1]) * fraction,
];

export function bridgePavingRing(links) {
  if (links.length !== 2) return [];
  const [[a, b], [c, d]] = links.map(({ hits }) => hits.map(hit => hit.point));
  const distance = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  const ring = distance(a, c) + distance(b, d) < distance(a, d) + distance(b, c) ? [a, b, d, c] : [a, b, c, d];
  const area = ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  if (area < 0) ring.reverse();
  return [...ring, ring[0]];
}

/** 차도의 중심선과 난간을 비울 폭의 절반. */
export const drivingLines = roads => roads.filter(road => !roadIsFootpath(road)).flatMap(({ centerlines, widthM }) =>
  (centerlines ?? []).filter(line => line.length > 1).map(line => ({ line, half: (widthM ?? 6) / 2 + .5 })));

/** `from`에서 `end`로 가던 길을 더 뻗은 점. 조각(960m) 경계에서 잘린 길은 경계 밖의 난간까지 20m, 그 밖에는 3m다. */
const beyond = (from, end) => {
  const long = Math.hypot(end[0] - from[0], end[1] - from[1]) || 1, far = end.some(value => Math.abs(Math.abs(value) - 480) < 1) ? 20 : 3;
  return [end[0] + (end[0] - from[0]) / long * far, end[1] + (end[1] - from[1]) / long * far];
};

/** 다리로 이어지는 차도가 지나는 자리를 비운 난간. 다리 끝을 가로막은 난간과, 상판 위에서 끝나는 길이 지나는 난간만 연다.
 * 상판을 가로질러 나가는 길은 다리 밑을 지나므로 옆 난간을 그대로 둔다. */
export function openRails(bridge, runs, lines) {
  if (!lines.length || !runs.length) return runs;
  const size = ({ start, end }) => Math.hypot(end[0] - start[0], end[1] - start[1]);
  const main = runs.reduce((a, b) => size(b) > size(a) ? b : a), long = size(main), axis = [(main.end[0] - main.start[0]) / long, (main.end[1] - main.start[1]) / long];
  return runs.flatMap(run => {
    const { start, end } = run, length = size(run), ux = (end[0] - start[0]) / length, uz = (end[1] - start[1]) / length;
    const across = Math.abs(ux * axis[0] + uz * axis[1]) < .6, gaps = [];
    for (const { line, half } of lines) {
      const ends = containsPoint(bridge, line[0]) || containsPoint(bridge, line.at(-1));
      // 상판 끝 바로 앞에서 끊겨 적힌 차도도 그 끝의 난간을 연다.
      const path = across || line.some(point => point.some(value => Math.abs(Math.abs(value) - 480) < 1)) ? [beyond(line[1], line[0]), ...line, beyond(line.at(-2), line.at(-1))] : line;
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1], [bx, bz] = path[i], a = (ax - start[0]) * uz - (az - start[1]) * ux, b = (bx - start[0]) * uz - (bz - start[1]) * ux;
        if (a > 0 === b > 0) continue;
        // 다리를 따라 달리는 길은 비스듬히 놓인 끝 난간도 연다. 다리를 가로지르는 밑길은 옆 난간을 그대로 둔다.
        if (!across && !ends && Math.abs((bx - ax) * axis[0] + (bz - az) * axis[1]) < .8 * Math.hypot(bx - ax, bz - az)) continue;
        const t = a / (a - b), along = (ax + (bx - ax) * t - start[0]) * ux + (az + (bz - az) * t - start[1]) * uz;
        // 비스듬히 지나는 길은 난간 위에서 더 넓은 자리를 차지한다. 옆 난간과 나란히 스치는 길은 다리를 따라 달리는 길이다.
        const turn = Math.abs(a - b) / Math.hypot(bx - ax, bz - az), lean = Math.max(.35, turn);
        if (!across && turn < .35) continue;
        if (along > 0 && along < length) gaps.push([along - half / lean, along + half / lean]);
      }
    }
    if (!gaps.length) return [run];
    const left = [];
    let from = 0;
    for (const [low, high] of [...gaps.sort((a, b) => a[0] - b[0]), [length, length]]) {
      if (low - from >= 1) left.push([from, low]);
      from = Math.max(from, high);
    }
    return left.map(([low, high]) => {
      const at = distance => [start[0] + ux * distance, start[1] + uz * distance];
      return { ...run, start: at(low), end: at(high), posts: run.posts.filter(([x, z]) => { const along = (x - start[0]) * ux + (z - start[1]) * uz; return along >= low && along <= high; }) };
    });
  });
}

export function bridgeRails(bridge, water = []) {
  const edges = bridge.ring.slice(1).map((b, index) => {
    const a = bridge.ring[index];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const longest = Math.max(...edges.map(edge => edge.length));
  const eligible = edges.filter(edge => edge.length >= Math.max(2.5, longest * .18));
  const crossing = eligible.filter(({ a, b }) => [.17, .36, .5, .64, .83].some(fraction =>
    water.some(body => containsPoint(body, pointAt(a, b, fraction))),
  ));
  const threshold = Math.max(3.5, Math.min(bridge.widthM * 1.16, longest * .7));
  const railEdges = crossing.length ? crossing : eligible.filter(({ length }) => length >= threshold);
  return railEdges.map(({ a, b, length }) => {
    const inset = Math.min(.25 / length, .09);
    const posts = Array.from({ length: Math.max(1, Math.ceil(length / 4.5)) }, (_, index) =>
      pointAt(a, b, (2 + index * 4.5) / (length + 4)));
    return { start: pointAt(a, b, inset), end: pointAt(a, b, 1 - inset), posts, normal: [(b[1]-a[1])/length, (a[0]-b[0])/length] };
  });
}
