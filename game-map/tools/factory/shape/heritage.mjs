// 전각이 모인 문화재 구역: 대조표가 조각마다 잘라 둔 문화재지정구역 도형(OA-21137·OA-21138)과 OSM 건물 태그를 읽는다.
// 문화재 구역에는 궁궐뿐 아니라 북한산성·대학·근대 건물도 있다. 구조가 적힌 건물 가운데 목구조가 다수인 구역만 전각 구역으로 본다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isWood } from './classify.mjs';
import { pointInRing } from './geometry.mjs';
import { hash12 } from './io.mjs';
import { FACTS } from './paths.mjs';

const WOOD_SHARE = 2 / 3, WOOD_MIN = 3;
// 구조와 용도가 비어 있을 때 전각이 아니라고 알려 주는 OSM 태그와 이름.
const MODERN_BUILDING = /^(roof|toilets|warehouse|container|greenhouse|shed|garage|guardhouse|service|kiosk|retail|commercial|office|school|university|apartments|construction)$/;
const MODERN_NAME = /화장실|매표|관리|안내|창고|매점|카페|휴게|사무|주차|박물관|미술관|기념관/;

function shard(name, tile, inputs) {
  const folder = join(FACTS, 'work', 'shards', name), path = join(folder, `${tile}.ndjson`);
  if (!existsSync(folder)) throw Error('대조표의 조각 자료가 없다: ' + folder); // 닿는 도형이 없는 조각에는 파일만 없다
  if (!existsSync(path)) return [];
  const raw = readFileSync(path);
  inputs[`${name}/${tile}`] = hash12(raw);
  return raw.toString('utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

/** 조각에 닿는 문화재지정구역 도형([[둘레, [구멍…]]…])과 OSM 건물 태그. */
export function loadHeritage(tile, inputs) {
  const zones = shard('areas', tile, inputs).filter((a) => a.src.startsWith('문화재')).map((a) => a.p);
  return { zones, tags: zones.length ? new Map(shard('osm-buildings', tile, inputs).map((o) => [o.id, o.t])) : new Map() };
}

const within = (parts, point) => parts.some(([ring, holes]) => pointInRing(point, ring) && !holes.some((hole) => pointInRing(point, hole)));

/** 전각 구역의 도형만 남긴다. entries: 이 조각과 이웃 조각의 대조표 건물. */
export function woodenZones(zones, entries) {
  return zones.filter((zone) => {
    let wood = 0, known = 0;
    for (const entry of entries) {
      if (!entry.structure?.use || !entry.id?.center || !within(zone, entry.id.center)) continue;
      known += 1; wood += isWood(entry) ? 1 : 0;
    }
    return wood >= WOOD_MIN && wood / known >= WOOD_SHARE;
  });
}

/** 전각인가: 전각 구역 안의 2층 이하 건물 가운데 목구조이거나, 구조·용도 자료가 없으면서 현대 시설이라는 근거도 없는 건물. */
export function isPavilion(key, entry, zones, tags) {
  const center = entry.id?.center;
  if (!center || (entry.floors?.use ?? 1) > 2 || !zones.some((zone) => within(zone, center))) return false;
  if (isWood(entry)) return true;
  if (entry.structure?.use || (entry.use?.use && !/문화및집회|종교/.test(entry.use.use))) return false;
  const names = [entry.name?.use, entry.id.dong].filter(Boolean).join(' ');
  if (MODERN_NAME.test(names)) return false;
  return ![key, ...(entry.x?.osmIds ?? [])].some((id) => {
    const t = tags.get(id);
    return t && (t.amenity || t.shop || t.office || t.tourism === 'information' || t.tourism === 'museum' || MODERN_BUILDING.test(t.building ?? ''));
  });
}
