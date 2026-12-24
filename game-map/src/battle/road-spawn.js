// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import { underDeck } from './bridge-route.js';
import { cellAt, packCells } from './road-net.js';
const cell = 80;
const key = (column, row) => column * 65536 + row;

/** 적이 나올 수 있는 길 위의 자리. 숫자 배열로 두어 작업 스레드에서 그대로 넘긴다. 땅의 길은 높이가 NaN이고, 다리 위의 길은 `above` 에 적힌 상판의 높이다. */
export function roadSpawns(nodes, links, above) {
  const cells = new Map(), spots = [];
  let count = 0;
  for (let i = 0; i < links.length; i += 3) {
    const a = Math.min(links[i], links[i + 1]), b = Math.max(links[i], links[i + 1]);
    const [ax, az, ay] = nodes[a], [bx, bz, by] = nodes[b], dx = bx - ax, dz = bz - az;
    const n = Math.max(1, Math.round(links[i + 2] / 14)), along = Math.atan2(dx, dz), deckY = above?.[i / 3] ?? NaN;
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n, x = ax + dx * t, z = az + dz * t;
      const y = !Number.isNaN(deckY) ? deckY : ay === undefined || by === undefined ? NaN : ay + (by - ay) * t;
      const id = key(Math.floor(x / cell), Math.floor(z / cell)), list = cells.get(id);
      spots.push(x, z, y, a, along);
      if (list) list.push(count++); else cells.set(id, [count++]);
    }
  }
  return { spots: Float64Array.from(spots), grid: packCells(cells) };
}

/** 둘레 칸에 든 자리의 번호. 자리 하나는 `spots` 의 [x, z, 높이, 길목, 방향] 다섯 값이다. */
export function nearbyRoadSpawns(spawns, x, z, radius, found = []) {
  found.length = 0;
  if (!spawns) return found;
  const { grid } = spawns;
  for (let col = Math.floor((x - radius) / cell); col <= Math.floor((x + radius) / cell); col++) {
    for (let row = Math.floor((z - radius) / cell); row <= Math.floor((z + radius) / cell); row++) {
      const at = cellAt(grid, key(col, row));
      if (at >= 0) for (let i = grid.from[at]; i < grid.from[at + 1]; i++) found.push(grid.items[i]);
    }
  }
  return found;
}

/** 높이 `roadY` 로 난 길을 받치는 상판의 높이. 상판이 겹친 곳에서는 위층을 고르지 않는다. 받치는 상판이 없으면 빈 값이다. */
export function roadDeck(field, x, z, roadY) {
  // 고가의 높이는 길목 사이를 곧게 이은 값이라 .6m 까지 어긋난다.
  if (field.deckAt(x, z, roadY + .6 - underDeck) && roadY - field.deckTop <= 2) return field.deckTop;
}
