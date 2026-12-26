// OpenStreetMap에 다리로 이어지는데 상판 사이가 끊기거나 높이가 어긋난 짧은 곳을 잇는 상판을 조각별로 만든다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/deck-links.mjs
//
// 읽는 것: 같은 폴더의 deck-links.json(verification/bridge-truth/links.py가 만든다). 쓰는 곳: game-map/src/world-real/bridges.json의 `links`.
// bridge-decks.mjs도 같은 함수로 적으므로 다리 목록을 다시 만들어도 남는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const listed = () => JSON.parse(readFileSync(new URL('deck-links.json', import.meta.url)));
/** 이어지는 두 상판에 걸치도록 끝을 늘리는 길이(m)와, 그 자리를 상판 윗면보다 낮추는 값(m). */
const LAP = 2, UNDER = .03;
/** 양쪽 가장자리를 다른 상판과 만나는 자리로 적는다(mapped/viaducts.js sections). 이음은 노면 위에 걸치므로 난간을 세우면 다른 상판의 차로나 횡단보도를 가로막는다. */
const OPEN = 1 << 2 | 1;

/** 목록의 이음마다 고가와 같은 꼴의 상판 하나를 만들어, 가운데가 든 조각에 적는다. */
export function linkStrips({ size, west, north }, list = listed()) {
  const tiles = {};
  for (const { way, name, kind, width, lanes, oneway, y: [from, to], path } of list) {
    const beyond = (a, b) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) * LAP / long, b[1] + (b[1] - a[1]) * LAP / long]; };
    const along = path.reduce((at, p, i) => i ? [...at, at[i - 1] + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1])] : [0], []), run = along.at(-1);
    const rows = [[beyond(path[1], path[0]), from - UNDER], ...path.map((p, i) => [p, from + (to - from) * along[i] / run - (i === 0 || i === path.length - 1 ? UNDER : 0)]), [beyond(path.at(-2), path.at(-1)), to - UNDER]];
    const [mx, my] = path[path.length >> 1], column = Math.floor((mx - west) / size), row = Math.floor((north - my) / size);
    const cx = west + (column + .5) * size, cy = north - (row + .5) * size, cm = v => Math.round(v * 100);
    const p = rows.map(([[x, n], y], i) => {
      const [ax, an] = rows[Math.max(0, i - 1)][0], [bx, bn] = rows[Math.min(rows.length - 1, i + 1)][0], long = Math.hypot(bx - ax, bn - an) || 1;
      const ox = -(bn - an) / long * width / 2, on = (bx - ax) / long * width / 2;
      return [cm(x + ox - cx), cm(cy - n - on), cm(x - ox - cx), cm(cy - n + on), cm(y), OPEN];
    });
    (tiles[column + '_' + row] ??= []).push({ id: 'link/' + way, name, kind, lanes, oneway, from: 0, ends: [1, 1], p });
  }
  return tiles;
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
