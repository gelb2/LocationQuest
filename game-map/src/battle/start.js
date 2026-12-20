// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 탱크가 서는 첫 자리를 지도 조각의 자료에서 고른다. tools/battle-starts.mjs 가 구역마다 한 번 골라 starts.json 에 적고, 지도는 적힌 자리를 읽는다.
import { areaIndex, boxIndex, boxOf } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { groundSampler } from '../mapped/spatial.js';
import { sections } from '../mapped/viaducts.js';

/** 이보다 좁은 길에서는 시작하지 않는다(왕복 네 차로). */
export const leastWidth = 12;
// 앞으로 비어 있어야 하는 거리, 탱크 둘레, 길이 이보다 가파르면 산길로 본다.
const ahead = 60, around = 18, steepest = .05;
const main = new Set(['primary', 'secondary', 'trunk', 'tertiary', 'carriageway']);

/** 조각 하나에서 고를 수 있는 자리들. 좌표는 조각 가운데가 원점이고, 앞은 (sin yaw, cos yaw) 쪽이다. */
export function startSpots(data, half) {
  const ground = groundSampler(data.elevation), shapes = list => boxIndex(list.map(item => [...boxOf(item, around + 2), item]));
  const built = shapes(data.structures.buildings), water = shapes(data.surface.water), decks = shapes(data.mobility.bridges.map(deck => ({ ring: deck.ring, holes: [] }))), over = shapes((data.viaducts?.strips ?? []).flatMap(strip => {
    const rows = sections(strip);
    return rows.slice(1).map((b, i) => ({ ring: [rows[i].l, b.l, b.r, rows[i].r, rows[i].l], holes: [] }));
  }));
  const touches = (index, x, z, reach) => index(x, z).some(([, , , , item]) => containsPoint(item, [x, z]) || edgeDistance(item, x, z) < reach);
  const open = (x, z, wide) => Math.abs(x) < half && Math.abs(z) < half && !touches(built, x, z, wide) && !touches(water, x, z, around) && !touches(over, x, z, around) && !touches(decks, x, z, around);
  const roads = data.mobility.roads.filter(road => main.has(road.role) && road.widthM >= leastWidth && road.centerlines?.length), onRoad = areaIndex(roads.map(road => ({ ring: road.ring, holes: road.holes ?? [] }))), spots = [];
  for (const road of roads) for (const line of road.centerlines) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, length = Math.hypot(dx, dz);
    for (let at = length % 12 / 2; at < length; at += 12) {
      const x = ax + dx * at / length, z = az + dz * at / length;
      if (!open(x, z, around)) continue;
      for (const way of [1, -1]) {
        const ux = dx / length * way, uz = dz / length * way;
        let free = true;
        for (let d = -10; d <= ahead && free; d += 10) free = open(x + ux * d, z + uz * d, 8) && Boolean(onRoad(x + ux * d, z + uz * d));
        if (!free || Math.abs(ground(x + ux * 30, z + uz * 30) - ground(x - ux * 10, z - uz * 10)) / 40 > steepest) continue;
        spots.push({ at: [x, z], yaw: Math.atan2(ux, uz), widthM: road.widthM, road: road.name ?? null });
      }
    }
  }
  return spots;
}

/** 넓은 길을 먼저 보고, 폭이 같으면 구역 가운데에서 가까운 자리를 고른다. 1m 넓은 것은 60m 가까운 것과 같다. */
export const bestSpot = spots => spots.reduce((best, spot) => !best || spot.away - spot.widthM * 60 < best.away - best.widthM * 60 ? spot : best, undefined);
