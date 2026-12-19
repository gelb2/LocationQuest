// 명소 하나의 입력을 모은다: 명단 항목(1.5), 조각의 대조표 항목(1.3), 자동 설정(1.6), 쓸 수 있는 사진(1.5 references).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { F } from './paths.mjs';

export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const readGz = path => JSON.parse(gunzipSync(readFileSync(path)).toString('utf8'));

export const T = 960, W0 = 210240, N0 = 551040;
/** 조각 이름의 가운데 좌표(EPSG:5186 미터). */
export function tileCenter(tile) {
  const [x, z] = tile.split('_').map(Number);
  return [W0 + x * T + T / 2, N0 - z * T - T / 2];
}

export function loadList() {
  const bundle = readJson(join(F, 'landmarks/list.json'));
  return bundle.items ?? bundle;
}

export function findLandmark(id) {
  const found = loadList().find(item => item.id === id);
  if (!found) throw new Error(`명단에 없다: ${id}`);
  return found;
}

/** 그 명소 건물이 든 조각의 대조표와 설정을 찾는다. `tiles`는 후보 조각(구역의 조각). */
export function locateBuilding(entry, tiles) {
  const wanted = new Set(entry.keys);
  const osmIds = entry.keys.filter(key => key.startsWith('way/') || key.startsWith('relation/') || key.startsWith('node/'));
  let best = null;
  for (const tile of tiles) {
    const file = join(F, 'facts', `${tile}.json.gz`);
    if (!existsSync(file)) continue;
    const facts = readGz(file);
    for (const [key, building] of Object.entries(facts.buildings)) {
      let score = 0;
      if (wanted.has(key)) score += 10;
      const text = osmIds.length ? JSON.stringify(building) : '';
      for (const id of osmIds) if (text.includes(`osm/${id}`)) score += 6;
      if (building.name?.use && entry.name.replace(/\s/g, '') === String(building.name.use).replace(/\s/g, '')) score += 2;
      if (!score) continue;
      const area = building.id?.areaM2 ?? 0;
      if (!best || score > best.score || (score === best.score && area > best.area)) best = { tile, key, facts: building, score, area };
    }
  }
  if (!best) return null;
  const shapeFile = join(F, 'shape', `${best.tile}.json.gz`);
  const shape = existsSync(shapeFile) ? readGz(shapeFile).buildings?.[best.key] ?? null : null;
  const why = join(F, 'shape', `${best.tile}.why.json.gz`);
  return { ...best, shape, why: existsSync(why) ? readGz(why)[best.key] ?? null : null };
}

/** 같은 건물 확인에 필요한 근거 수(설계 20절 6번: 둘). 시험에서만 LQ_MIN_CUES로 낮추고, 낮춘 실행은 상태에 `relaxedCues`로 남는다. */
export const MIN_CUES = Number(process.env.LQ_MIN_CUES ?? 2);
export const sameBuildingOk = ref => MIN_CUES === 2 ? ref.sameBuilding?.ok === true : (ref.sameBuilding?.cues?.length ?? 0) >= MIN_CUES;

/** 쓸 수 있는 사진: 같은 건물이 확인되고, 시선이 그 건물에 먼저 닿고, 옛 모습이 아니고, 파일이 있다. */
export function usablePhotos(landmark) {
  const file = join(F, 'landmarks/references.json');
  if (!existsSync(file)) return [];
  const bundle = readJson(file);
  const items = Array.isArray(bundle) ? bundle : bundle.items;
  return items.filter(ref => ref.landmark === landmark && ref.file && existsSync(join(F, 'landmarks', ref.file)) && sameBuildingOk(ref) && ref.sightFirst !== false && !ref.oldLook && ref.state !== 'unused')
    .map(ref => ({ ...ref, path: join(F, 'landmarks', ref.file) }));
}

/** 명단의 순위(landmarks가 붙인다): 1 사진 대조·전용 모형까지, 2 설정값 맞추기, 3 자동 설정과 이름 간판. 필드가 없으면 명소는 1, 주요는 2. */
export function rankOf(item) {
  const raw = item.rank ?? item.priority ?? item['순위'];
  const rank = Number(raw);
  if ([1, 2, 3].includes(rank)) return rank;
  return item.class === '명소' ? 1 : 2;
}

/** 이 건물 둘레 `radius`m 안의 이름 있는 건물: 이름, 용도, 층수, 거리, 건물에서 본 방위(북 0, 동 90). 사진 속 옆 건물과 맞춰 보는 지도 근거. */
export function neighborsOf(where, tiles, radius = 400, limit = 14) {
  const [cx, cy] = where.facts.id.center;
  const out = [];
  for (const tile of tiles) {
    const file = join(F, 'facts', `${tile}.json.gz`);
    if (!existsSync(file)) continue;
    for (const [key, building] of Object.entries(readGz(file).buildings)) {
      if (key === where.key || !building.name?.use || !building.id?.center) continue;
      const dx = building.id.center[0] - cx, dy = building.id.center[1] - cy, dist = Math.hypot(dx, dy);
      if (dist > radius || (building.id.areaM2 ?? 0) < 250) continue;
      out.push({ name: building.name.use, use: building.use?.use ?? null, floors: building.floors?.use ?? null, areaM2: building.id.areaM2 ?? null, distM: Math.round(dist), bearing: Math.round((Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360) });
    }
  }
  return out.sort((a, b) => a.distM - b.distM).slice(0, limit);
}

/**
 * 건물 윤곽의 벽 목록: 벽 번호(설정의 `entrance.wall`과 같은 0부터), 길이(m), 그 벽이 바깥으로 향하는 방위(북 0, 동 90).
 * 윤곽은 run이 만든 조각의 structures 층에 있다(조각 가운데 기준 미터, x 동 · z 남). 만든 사람이 사진의 면과 지도의 벽을 맞추는 근거다.
 */
export function wallsOf(zone, where) {
  const root = join(F, 'run/tiles', zone, 'public/tiles');
  const index = join(root, 'index.json');
  if (!existsSync(index)) return null;
  const layer = readJson(index).tiles?.[where.tile]?.layers?.structures;
  if (!layer) return null;
  const base = join(root, where.tile, `structures-${layer[0].slice(0, 12)}.json`);
  const data = existsSync(base + '.gz') ? readGz(base + '.gz') : existsSync(base) ? readJson(base) : null;
  const item = data?.data?.buildings?.find(b => (b.sourceId ?? b.id) === where.key);
  if (!item?.ring) return null;
  const ring = item.ring, area = ring.slice(0, -1).reduce((sum, [x, z], i) => { const [x2, z2] = ring[i + 1]; return sum + (x * z2 - x2 * z); }, 0);
  // z가 남쪽이라 위에서 본 방향이 뒤집힌다: 넓이의 부호로 바깥쪽을 정한다.
  const sign = area > 0 ? 1 : -1;
  return ring.slice(0, -1).map(([x, z], i) => {
    const [x2, z2] = ring[i + 1], dx = x2 - x, dz = z2 - z, length = Math.hypot(dx, dz);
    const nx = sign * dz / length, nz = -sign * dx / length;
    return { wall: i, lengthM: Number(length.toFixed(1)), facesBearing: Math.round((Math.atan2(nx, -nz) * 180 / Math.PI + 360) % 360), from: [Number(x.toFixed(1)), Number(z.toFixed(1))] };
  }).filter(w => w.lengthM >= 4);
}

/** 만든 쪽이 돌려준 카메라 값에서 사진에 맞는 것을 찾는다. `photo`에 사진 번호가 아니라 파일 경로나 번호 앞부분을 써도 같은 사진으로 본다. */
export function cameraFor(cameras, photo) {
  const base = String(photo.file ?? '').split('/').pop();
  return (cameras ?? []).find(c => c.photo === photo.id || (c.photo && (String(photo.id).startsWith(c.photo) || (base && (c.photo.endsWith(base) || base === String(c.photo).split('/').pop()))))) ?? null;
}
