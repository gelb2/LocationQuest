// 정본: 설계서 6.1 (건물 설정이 지도에 들어가는 자리). 설정 형식은 src/shared/buildings/contract.mjs의 1.6.
// 순수 함수와 파일 읽기만 있다. DOM과 three.js를 부르지 않는다.

async function unpacked(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const readBody = async response => JSON.parse(new TextDecoder().decode(await unpacked(response)));

/** 파일 하나. 없으면 null. 통신이 끊기거나 서버가 5xx로 답하면 한 번 더 받는다. */
async function fetchJson(url, { fetcher, signal }) {
  for (let again = false; ; again = true) {
    try {
      const response = await fetcher(url, { signal });
      if (response.ok) return await readBody(response);
      if (again || response.status < 500) return null;
    } catch (error) {
      if (!again) await beforeMapRetry(signal);
      if (signal?.aborted) throw error;
      if (again) return null;
    }
  }
}

/** 도시의 발행 목록을 한 번 받는다. 받지 못하면 빈 설정을 돌려주고 지도는 지금처럼 그린다. */
export async function loadBuildingSettings({ base = '/', fetcher = fetch, signal } = {}) {
  const place = base + 'buildings/', list = await fetchJson(place + 'current.json', { fetcher, signal });
  if (!list || list.v !== 1 || !list.tiles || typeof list.tiles !== 'object') return emptySettings();
  const cache = new Map(), models = new Map();
  return {
    revision: list.revision ?? 0,
    // 발행 목록이 finishes: false를 달면(모형만 있는 설정) 새 마감 목록은 읽지 않는다.
    has: list.finishes !== false && Object.keys(list.tiles).length > 0,
    from: place,
    /** 부품 모형 파일(설계 1.7). 없거나 형식이 다르면 던진다. */
    model(hash) {
      if (!models.has(hash)) {
        if (models.size >= 64) models.delete(models.keys().next().value);
        const request = fetchJson(`${place}models/${hash}.json.gz`, { fetcher, signal })
          .then(file => { if (file?.v !== 1 || !Array.isArray(file.ops)) throw new Error('부품 모형 ' + hash + '를 읽지 못했습니다.'); return file; })
          // 받지 못한 파일은 기억하지 않는다: 조각을 다시 지을 때 다시 받는다.
          .catch(error => { if (models.get(hash) === request) models.delete(hash); throw error; });
        models.set(hash, request);
      }
      return models.get(hash);
    },
    release(id) { cache.delete(id); },
    /** 빌드가 미리 세운 조각의 모형 묶음(tools/bake-landmarks.mjs)의 바이트. 없으면 null이고 지도가 그 자리에서 세운다. */
    async meshes(id, kept) {
      if (kept?.has(id)) return kept.get(id);
      const hash = list.meshes?.[id];
      if (!hash) return null;
      try {
        const response = await fetcher(`${place}meshes/${id}-${hash}.bin.gz`, { signal });
        if (!response.ok) return null;
        const bytes = await unpacked(response);
        kept?.set(id, bytes);
        return bytes;
      } catch (error) {
        if (signal?.aborted) throw error;
        return null;
      }
    },
    /** 조각의 설정 `{건물키: 설정}`. 목록에 없거나 받지 못하면 빈 객체. */
    tileSettings(id) {
      const hash = list.tiles[id];
      if (!hash) return Promise.resolve({});
      if (!cache.has(id)) {
        const drop = () => { if (cache.get(id) === request) cache.delete(id); return {}; };
        const request = fetchJson(`${place}tiles/${id}-${hash}.json.gz`, { fetcher, signal })
          .then(file => file?.v === 1 && file.tile === id ? file.buildings ?? {} : drop(), drop);
        cache.set(id, request);
      }
      return cache.get(id);
    },
  };
}

export function emptySettings() {
  return { revision: 0, has: false, from: null, release() {}, meshes: () => Promise.resolve(null), tileSettings: () => Promise.resolve({}), model: () => Promise.reject(new Error('부품 모형이 없습니다.')) };
}

import { beforeMapRetry } from './load-scene.js';
import { gable } from '../world-real/residential-roofs.js';
import { tiledRoof } from '../world-real/buildings.js';

/** 탑 둘레 1km 안의 경사 지붕 가운데 박공·기와로 잡히지 않는 것은 능선을 따라 그린다. */
export function markRidges(data) {
  const center = data.manifest.namsanTower;
  if (!center) return;
  for (const item of data.structures.buildings) {
    if (item.roof !== 'pitched' || item.holes.length || Math.abs(item.point[0] - center[0]) >= 1000 ||
        Math.abs(item.point[1] - center[1]) >= 1000 || gable(item) || tiledRoof(item)) continue;
    item.followRidge = true;
  }
}

const PITCHED = new Set(['gable', 'hip', 'shed', 'mansard', 'pyramid']);
/** 건물 값의 `roof`(flat, pitched, hanok)로 옮긴 지붕 모양. 나머지 모양은 `item.settings.roof.shape`로 읽는다. */
export function roofKind(shape, current) {
  if (shape === 'hanok') return 'hanok';
  if (PITCHED.has(shape)) return 'pitched';
  return shape ? 'flat' : current;
}

/** `outline`(가운데 점 기준 cm)을 조각 안 좌표의 닫힌 윤곽으로. */
export function outlineRing(item, outline) {
  const [x, z] = item.point;
  return outline.map(([east, south]) => [+(x + east / 100).toFixed(2), +(z + south / 100).toFixed(2)]);
}

/** 이웃한 점이 10cm 안이면 하나로 한 닫힌 윤곽. 짧은 변이 있으면 jongno/facade-kit.js의 faces가 그 변을 버려 창·지붕 부품이 변마다 짝을 맞추지 못하고, 건물 하나가 조각 전체의 벽 만들기를 멈춘다. */
export function dedupeRing(ring) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= .1, out = [];
  for (const point of ring.slice(0, -1)) if (!out.length || !near(point, out.at(-1))) out.push(point);
  while (out.length > 1 && near(out[0], out.at(-1))) out.pop();
  return out.length >= 3 ? [...out, out[0]] : ring;
}

/** 점 셋 아래이거나 두 방향 모두 50cm가 안 되는 윤곽: 도형이 아니라 점이다(자료의 12cm짜리 5층 건물 등). */
export function pointLike(ring) {
  if (!ring || ring.length < 4) return true;
  const xs = ring.map(point => point[0]), zs = ring.map(point => point[1]);
  return Math.max(...xs) - Math.min(...xs) < .5 && Math.max(...zs) - Math.min(...zs) < .5;
}

/**
 * 조각의 설정을 건물 값에 건다. 높이, 층수, 윤곽, 지붕을 건물 값에 쓰고 나머지는 `item.settings`에 둔다.
 * `entries`는 `{건물키: 설정}`이고 설정에 `o: 1`이 있으면 덮어쓰기다. 건 건물 수를 돌려준다.
 */
export function applyBuildingSettings(data, entries) {
  if (!entries) return 0;
  let count = 0;
  for (const list of [data.structures.buildings, data.edge?.buildings ?? []]) {
    for (const item of list) {
      const entry = entries[item.sourceId];
      // 손으로 만든 모형이 서거나 한옥으로 서 있는 건물은 윤곽 한 점도 바꾸지 않는다(제작기 run/standing.mjs).
      if (entry?.keep) { count++; continue; }
      // 설정이 있는 조각에서는 설정이 없는 건물도 짧은 변을 정리한다: 새 마감의 부품이 변마다 짝을 맞춘다.
      if (!entry) { if (item.ring && Object.keys(entries).length) item.ring = dedupeRing(item.ring); continue; }
      count++;
      const { o, ...settings } = entry, { facts, roof } = settings;
      if (facts) {
        if (Number.isInteger(facts.floors)) { item.floors = facts.floors; item.registeredStoreys = true; }
        if (typeof facts.heightM === 'number') item.heightM = facts.heightM;
        if (typeof facts.roofRiseM === 'number') { item.roofRiseM = facts.roofRiseM; item.vworldTop = true; }
        if (Array.isArray(facts.outline) && item.point) { item.ring = outlineRing(item, facts.outline); item.vworldOutline = true; }
      }
      if (roof?.shape) item.roof = roofKind(roof.shape, item.roof);
      if (item.ring) item.ring = dedupeRing(item.ring);
      item.settings = settings;
      item.overridden = o === 1;
    }
  }
  // 점만 남은 건물은 그리지 않는다: 새 마감의 부품이 변을 찾지 못해 조각 전체의 벽 만들기를 멈춘다.
  if (Object.keys(entries).length) for (const list of [data.structures.buildings, data.edge?.buildings ?? []]) {
    for (let i = list.length - 1; i >= 0; i--) if (pointLike(list[i].ring)) list.splice(i, 1);
  }
  return count;
}

/** 설정의 `entrance.wall`(0부터 센 선분 번호)을 지도의 벽 번호(`ring[index-1]→ring[index]`, 1부터)로. 정해지지 않았으면 undefined. */
export function entranceIndex(settings, which = 0) {
  const door = which === 0 ? settings?.entrance : settings?.entrance?.more?.[which - 1];
  return Number.isInteger(door?.wall) ? door.wall + 1 : undefined;
}

/** 1층 차양을 켜는지. `entrance.canopy`가 참일 때만 켠다. */
export const hasCanopy = settings => settings?.entrance?.canopy === true;

/** 건물 이름 간판들. 가게 간판은 지도가 따로 낸다. */
export const nameSigns = settings => settings?.signs ?? [];

/** 설정의 `model.id`가 `parts:<해시 12자>`이면 그 해시. 아니면 null. */
export function partsHash(settings) {
  const id = settings?.model?.id;
  return typeof id === 'string' && /^parts:[0-9a-f]{12}$/.test(id) ? id.slice(6) : null;
}
