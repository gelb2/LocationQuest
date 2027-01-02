// OpenStreetMap에 다리로 이어지는데 상판 사이가 끊기거나 높이가 어긋난 짧은 곳을 잇는 상판을 조각별로 만든다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/deck-links.mjs
//
// 읽는 것: 같은 폴더의 deck-links.json(verification/bridge-truth/links.py가 만든다). 쓰는 곳: game-map/src/world-real/bridges.json의 `links`.
// foot-links.json(bridge-decks.mjs가 쓴다)은 보행 상판의 끝을 잇는 경사 이음이다.
// `levels`가 있는 긴 이음(verification/bridge-truth/long-links.py)은 점마다 적힌 높이를 따르고 난간을 세운다. 교각은 pier-spots.mjs가 세운다.
// bridge-decks.mjs도 같은 함수로 적으므로 다리 목록을 다시 만들어도 남는다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const listed = () => ['deck-links.json', 'foot-links.json'].map(name => new URL(name, import.meta.url)).filter(url => existsSync(url)).flatMap(url => JSON.parse(readFileSync(url)));
/** 이어지는 두 상판에 걸치도록 끝을 늘리는 길이(m)와, 그 자리를 상판 윗면보다 낮추는 값(m). */
const LAP = 2, UNDER = .03;
/** 짧은 이음은 노면 위에 걸치므로 난간을 세우면 다른 상판의 차로나 횡단보도를 가로막는다. 그래서 양쪽 가장자리를 다른 상판과 만나는 자리(1, mapped/viaducts.js sections)로 적는다.
 * 긴 이음에서 난간을 비우는 양 끝(m). 그 사이에는 난간을 세우되, 연결로가 갈라지거나 붙는 자리(`open`: 어느 쪽, 시작부터의 거리 둘)는 비운다. */
const CLEAR = 10;

/** 목록의 이음마다 고가와 같은 꼴의 상판 하나를 만들어, 가운데가 든 조각에 적는다. */
export function linkStrips({ size, west, north }, list = listed()) {
  const tiles = {};
  for (const { way, name, kind, foot, width, lanes, oneway, y: [from, to], levels, open = [], path } of list) {
    const beyond = (a, b) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) * LAP / long, b[1] + (b[1] - a[1]) * LAP / long]; };
    const along = path.reduce((at, p, i) => i ? [...at, at[i - 1] + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1])] : [0], []), run = along.at(-1);
    const rows = [[beyond(path[1], path[0]), from - UNDER], ...path.map((p, i) => [p, (levels?.[i] ?? from + (to - from) * along[i] / run) - (i === 0 || i === path.length - 1 ? UNDER : 0)]), [beyond(path.at(-2), path.at(-1)), to - UNDER]];
    const [mx, my] = path[path.length >> 1], column = Math.floor((mx - west) / size), row = Math.floor((north - my) / size);
    const cx = west + (column + .5) * size, cy = north - (row + .5) * size, cm = v => Math.round(v * 100);
    const p = rows.map(([[x, n], y], i) => {
      const [ax, an] = rows[Math.max(0, i - 1)][0], [bx, bn] = rows[Math.min(rows.length - 1, i + 1)][0], long = Math.hypot(bx - ax, bn - an) || 1;
      const ox = -(bn - an) / long * width / 2, on = (bx - ax) / long * width / 2;
      const s = along[Math.max(0, Math.min(path.length - 1, i - 1))], edge = side => !levels || s <= CLEAR || s >= run - CLEAR || open.some(([at, a, b]) => at === side && s >= a && s <= b) ? 1 : 0;
      return [cm(x + ox - cx), cm(cy - n - on), cm(x - ox - cx), cm(cy - n + on), cm(y), edge('left') << 2 | edge('right')];
    });
    (tiles[column + '_' + row] ??= []).push({ id: 'link/' + way, name, kind, ...foot && { foot }, lanes, oneway, from: 0, ends: [1, 1], p });
  }
  return tiles;
}

/** 큰 다리의 높이를 지키며 간선도로를 건너는 이음의 앞부분: 외곽, 길이 방향, 높이. 도시 격자(동, 남) 좌표다. */
export function flatParts({ west, north }, list = listed()) {
  return list.filter(({ carries }) => carries).map(({ name, width, levels, path }) => {
    const line = path.slice(0, levels.findLastIndex(y => y === levels[0]) + 1).map(([x, n]) => [x - west, north - n]), [a, b] = [line[0], line.at(-1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]), axis = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const side = sign => line.map(([x, z]) => [x - axis[1] * width / 2 * sign, z + axis[0] * width / 2 * sign]), ring = [...side(1), ...side(-1).reverse()];
    return { name, y: levels[0], axis, ring: [...ring, ring[0]] };
  });
}

/** 조각별 목록의 `links`를 새로 적는다. */
export function withLinks(rows, grid, list) {
  for (const row of Object.values(rows)) delete row.links;
  for (const [id, links] of Object.entries(linkStrips(grid, list))) rows[id] = { ...rows[id], links };
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = new URL('../../src/world-real/bridges.json', import.meta.url), { grid } = JSON.parse(readFileSync(new URL('../../public/cities/seoul/tiles/index.json', import.meta.url)));
  const rows = withLinks(JSON.parse(readFileSync(path)), grid);
  writeFileSync(path, JSON.stringify(rows) + '\n');
  console.log(`이음 ${Object.values(rows).reduce((sum, row) => sum + (row.links?.length ?? 0), 0)}개`);
}
