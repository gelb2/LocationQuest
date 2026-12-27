// 정본: 설계서 6.1 (건물 설정이 지도에 들어가는 자리). 설정 형식은 src/shared/buildings/contract.mjs의 1.6.
// 순수 함수와 파일 읽기만 있다. DOM과 three.js를 부르지 않는다.
import seoulZones from '../../geodata/cities/seoul/zone-tiles.json' with { type: 'json' };
import { drain } from '../world-real/steps.js';
import { checkSettings, mergeSettings } from '../../../src/shared/buildings/contract.mjs';
import { patience } from './patience.js';

// 제작기와 같은 구역 분할표로 서울 전체 지도를 구분한다. 편집기와 일부 구역만 실은 지도는 설정도 일부만 실을 수 있다.
const seoulIds = Object.values(seoulZones).flat();
export function publishedBuildingTiles(city, index, editor) {
  if (city?.id !== 'seoul' || editor || !seoulIds.every(id => Object.hasOwn(index.tiles, id))) return;
  return index.tiles;
}

/** 서버가 압축을 풀어 보낸 응답도 있다. */
export const zipped = bytes => bytes[0] === 0x1f && bytes[1] === 0x8b;
async function unpacked(response, unpack = inflate, alive) {
  const bytes = alive ? await arriving(response, alive) : new Uint8Array(await response.arrayBuffer());
  if (!zipped(bytes)) return bytes;
  const plain = await unpack(bytes);
  mapBuffers.give(bytes.buffer);
  return plain;
}
/** 본문을 오는 대로 모은다. 한 덩이가 올 때마다 `alive` 를 부른다. */
async function arriving(response, alive) {
  const reader = response.body.getReader(), chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    alive();
    if (done) break;
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function readBody(response, unpack, alive) {
  const bytes = await unpacked(response, unpack, alive), body = JSON.parse(new TextDecoder().decode(bytes));
  mapBuffers.give(bytes.buffer);
  return body;
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasFile = (list, id) => typeof list?.tiles[id] === 'string' && list.tiles[id].length > 0;

/** 머리글도 본문도 이만큼 오지 않으면 멈춘 연결이다. 전투 준비가 기다리는 30초(shared/while-loading.js)보다 짧아 그 안에 다시 받는다. */
const stall = 20000;

/** `work(signal, alive)` 를 기다린다. 느린 응답은 끊지 않고, `alive` 가 `stall` 동안 불리지 않은 연결만 끊는다. 취소를 무시한 늦은 응답은 버린다. */
async function unlessStalled(work, signal) {
  const controller = new AbortController(), cancel = () => controller.abort(signal.reason);
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new DOMException('건물 설정 목록의 연결이 멈췄습니다.', 'TimeoutError')), stall);
  };
  const stopped = new Promise((_, reject) => controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true }));
  signal.addEventListener('abort', cancel, { once: true });
  alive();
  try {
    return await Promise.race([work(controller.signal, () => { if (!controller.signal.aborted) alive(); }), stopped]);
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal.removeEventListener('abort', cancel);
  }
}

/** 발행 목록 자체가 없는 도시만 빈 설정이다. 전송 오류와 5xx는 한 번 더 받는다. */
async function fetchJson(url, { fetcher, signal, unpack, optional = false, published = false }) {
  for (let again = false; ; again = true) {
    signal.throwIfAborted();
    let response;
    const read = async (signal, alive) => {
      const reply = await fetcher(url, published ? { signal, cache: 'no-cache' } : { signal });
      signal.throwIfAborted();
      response = reply;
      alive?.();
      if (response.ok) {
        const body = await readBody(response, unpack, alive);
        signal.throwIfAborted();
        return body;
      }
      if (optional && response.ok === false && (response.status === 404 || response.status === undefined)) return;
      throw new Error(`건물 설정을 받지 못했습니다. ${response.status} ${url}`);
    };
    try {
      return await (published ? unlessStalled(read, signal) : read(signal));
    } catch (error) {
      const retryable = !response || response.ok || response.status >= 500 || (published && response.status === 404);
      if (again || signal.aborted || !retryable) throw error;
      await beforeMapRetry(signal);
      if (signal.aborted) throw error;
    }
  }
}

/** 운영자가 관리자 화면에서 올린 건물 설정(src/shared/buildings/publish.mjs). 없는 도시에는 주지 않는다. */
export const publishedSettings = '/api/map/buildings/seoul/';

// 겹치기 전의 설정. 편집기의 초안은 이미 올린 값이 아니라 배포 파일의 값 위에 얹는다.
const originals = new WeakMap();
/** 조각의 설정에 고친 건물만 겹친 새 목록. 빈 수정은 배포 파일의 값으로 돌리고, 합친 값이 범위를 벗어나면 겹치지 않는다. */
export function withEdits(entries, edits) {
  if (!edits || !Object.keys(edits).length) return entries;
  const out = { ...entries };
  for (const [key, edit] of Object.entries(edits)) {
    const base = originals.has(out[key]) ? originals.get(out[key]) : out[key];
    if (base) out[key] = base; else delete out[key];
    if (!Object.keys(edit).some(name => name !== 'v')) continue;
    // keep은 제작기가 손대지 않은 건물이라는 표시다. 운영자가 고친 건물에는 남기지 않는다.
    const { keep, o, ...automatic } = base ?? {}, merged = mergeSettings(automatic, edit);
    if (!checkSettings(merged).ok) { console.error('고친 건물 설정을 쓸 수 없습니다. ' + key); continue; }
    out[key] = { ...merged, o: 1 };
    originals.set(out[key], base);
  }
  return out;
}

/** 고친 조각 목록을 한 번 받고, 그 조각의 파일만 받는다. 받지 못하거나 3초 안에 오지 않으면 배포 파일만 쓴다. */
function publishedEdits(place, { fetcher, signal, unpack }) {
  const optional = (work, fallback) => {
    const wait = patience(3000);
    return Promise.race([work.catch(() => fallback), wait.done.then(() => fallback)]).finally(wait.stop);
  };
  const list = !place ? Promise.resolve({}) : optional(fetchJson(place + 'edits', { fetcher, signal, optional: true })
    .then(found => found?.v === 1 && record(found.edits) ? found.edits : {}), {});
  return {
    any: () => list.then(edits => Object.keys(edits).length > 0),
    files: ids => list.then(edits => ids.filter(id => Object.hasOwn(edits, id) && edits[id]).map(id => `${place}edits/${id}-${edits[id]}`)),
    async tile(id, local) {
      const hash = Object.hasOwn(await list, id) && (await list)[id];
      if (!hash) return;
      return optional(fetchJson(`${place}edits/${id}-${hash}`, { fetcher, signal: local, unpack })
        .then(file => file?.v === 1 && file.tile === id && record(file.buildings) ? file.buildings : undefined));
    },
  };
}

/** 서울 전체 지도는 목록을 못 받아도 재질을 준비하고, 필요한 조각이 목록을 다시 요청한다. */
export async function loadBuildingSettings({ base = '/', fetcher = fetch, signal = new AbortController().signal, requiredTiles, unpack, unpackModels, published } = {}) {
  const place = base + 'buildings/', url = place + 'current.json';
  const edited = publishedEdits(published, { fetcher, signal, unpack });
  let list, refreshing, failure, retryAt = 0;
  async function readList() {
    const next = requiredTiles ? await fetchJson(url, { fetcher, signal, published: true }) : await fetchJson(url, { fetcher, signal, optional: true });
    if (!requiredTiles && next === undefined) return;
    if (next?.v !== 1 || !record(next.tiles) || (requiredTiles && next.city !== 'seoul')) throw new Error('건물 설정 목록의 형식이 다릅니다.');
    if (list && next.revision < list.revision) throw new Error('이전 건물 설정 목록입니다.');
    // 갱신 도중 더 짧은 목록을 받아도 이미 쓸 수 있던 조각의 파일명을 잃지 않는다.
    if (list && Object.keys(list.tiles).some(id => hasFile(list, id) && !hasFile(next, id))) {
      throw new Error('갱신한 건물 설정 목록에 기존 조각이 없습니다.');
    }
    list = next;
    failure = undefined;
  }
  try { await readList(); } catch (error) {
    if (!requiredTiles || signal.aborted) throw error;
    failure = error;
  }
  if (!list && !requiredTiles) return emptySettings();

  // 한 조각의 누락으로 정상 조각을 막지 않는다. 같은 시점에 빠진 조각들은 목록 요청 하나를 공유한다.
  function refresh() {
    if (refreshing) return refreshing;
    if (performance.now() < retryAt) return;
    refreshing = beforeMapRetry(signal).then(readList).catch(error => { failure = error; })
      .finally(() => { refreshing = undefined; retryAt = performance.now() + 500; });
    return refreshing;
  }
  async function readTile(id, local) {
    // publish-model.mjs의 모형 전용 목록은 명소 밖 조각에 설정이 없다.
    const required = requiredTiles && Object.hasOwn(requiredTiles, id);
    if (required && list?.finishes !== false && !hasFile(list, id)) {
      await refresh();
      local.throwIfAborted();
      if (list?.finishes !== false && !hasFile(list, id)) throw failure ?? new Error('건물 설정 목록에서 조각이 빠졌습니다. ' + id);
    }
    if (!list || !Object.hasOwn(list.tiles, id)) return {};
    const hash = list.tiles[id];
    if (!hasFile(list, id)) throw new Error('건물 설정 파일명이 없습니다. ' + id);
    const file = await fetchJson(`${place}tiles/${id}-${hash}.json.gz`, { fetcher, signal: local, unpack });
    local.throwIfAborted();
    if (file?.v !== 1 || file.tile !== id || !record(file.buildings)) throw new Error('건물 설정 조각의 형식이 다릅니다. ' + id);
    return file.buildings;
  }
  const cache = new Map(), models = new Map();
  signal.addEventListener('abort', () => {
    for (const entry of cache.values()) entry.controller.abort();
    cache.clear();
  }, { once: true });
  return {
    get revision() { return list ? list.revision ?? 0 : null; },
    // 발행 목록이 finishes: false를 달면(모형만 있는 설정) 새 마감 목록은 읽지 않는다.
    get has() { return list?.finishes !== false && (Boolean(requiredTiles) || Object.keys(list.tiles).length > 0); },
    from: place,
    /** 부품 모형 파일(설계 1.7). 없거나 형식이 다르면 던진다. */
    model(hash) {
      if (!models.has(hash)) {
        if (models.size >= 64) models.delete(models.keys().next().value);
        const request = fetchJson(`${place}models/${hash}.json.gz`, { fetcher, signal })
          // 배포한 뒤에 올린 모형은 발행본에만 있다.
          .catch(async error => {
            if (signal.aborted || !await edited.any()) throw error;
            return fetchJson(`${published}models/${hash}`, { fetcher, signal });
          })
          .then(file => { if (file?.v !== 1 || !Array.isArray(file.ops)) throw new Error('부품 모형 ' + hash + '를 읽지 못했습니다.'); return file; })
          // 받지 못한 파일은 기억하지 않는다: 조각을 다시 지을 때 다시 받는다.
          .catch(error => { if (models.get(hash) === request) models.delete(hash); throw error; });
        models.set(hash, request);
      }
      return models.get(hash);
    },
    release(id) {
      const entry = cache.get(id);
      cache.delete(id);
      entry?.controller.abort();
    },
    /** 빌드가 미리 세운 조각의 모형 묶음(tools/bake-landmarks.mjs)을 `unpackModels`로 푼 것. 없으면 null이고 지도가 그 자리에서 세운다. */
    async meshes(id, kept) {
      if (kept?.has(id)) return kept.get(id);
      const hash = list?.meshes?.[id];
      if (!hash) return null;
      try {
        const response = await fetcher(`${place}meshes/${id}-${hash}.bin.gz`, { signal });
        if (!response.ok) return null;
        const made = await (unpackModels ? response.arrayBuffer().then(buffer => unpackModels(new Uint8Array(buffer))) : unpacked(response));
        kept?.set(id, made);
        return made;
      } catch (error) {
        if (signal?.aborted) throw error;
        return null;
      }
    },
    /** 운영자가 고친 조각의 설정을 받아 브라우저에 간직하게만 한다. `whole` 이면 배포한 설정과 모형 묶음도 받는다. 풀거나 기억하지 않는다. */
    async receive(ids, { whole = false, progress } = {}) {
      const files = [...await edited.files(ids), ...whole ? ids.flatMap(id => [hasFile(list, id) && `${place}tiles/${id}-${list.tiles[id]}.json.gz`, list?.meshes?.[id] && `${place}meshes/${id}-${list.meshes[id]}.bin.gz`]).filter(Boolean) : []];
      await Promise.all([0, 1, 2, 3].map(async () => {
        for (let file; (file = files.shift());) {
          const response = await fetcher(file, { signal });
          if (!response.ok) throw new Error('건물 설정 파일을 받지 못했습니다. ' + file);
          await response.arrayBuffer();
          progress?.();
        }
      }));
    },
    /** 조각의 설정 `{건물키: 설정}`. 목록에 있는 조각은 정상 응답만 기억한다. */
    tileSettings(id) {
      if (signal.aborted) return Promise.reject(signal.reason);
      if (!cache.has(id)) {
        const controller = new AbortController();
        const request = Promise.all([readTile(id, controller.signal), edited.tile(id, controller.signal)])
          .then(([entries, edits]) => { controller.signal.throwIfAborted(); return withEdits(entries, edits); })
          .catch(error => { if (cache.get(id)?.request === request) cache.delete(id); throw error; });
        cache.set(id, { request, controller });
      }
      return cache.get(id).request;
    },
  };
}

export function emptySettings() {
  return { revision: 0, has: false, from: null, release() {}, receive: () => Promise.resolve(), meshes: () => Promise.resolve(null), tileSettings: () => Promise.resolve({}), model: () => Promise.reject(new Error('부품 모형이 없습니다.')) };
}

import { mapBuffers } from './buffer-pool.js';
import { beforeMapRetry, inflate } from './load-scene.js';
import { gable, tiledRoof } from './roof-forms.js';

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

function near(a, b) {
  const dx = a[0] - b[0], dz = a[1] - b[1];
  return Math.abs(dx) <= .1 && Math.abs(dz) <= .1 && Math.hypot(dx, dz) <= .1;
}

/** 이웃한 점이 10cm 안이면 하나로 한 닫힌 윤곽. 짧은 변이 있으면 jongno/facade-kit.js의 faces가 그 변을 버려 창·지붕 부품이 변마다 짝을 맞추지 못하고, 건물 하나가 조각 전체의 벽 만들기를 멈춘다. */
export function dedupeRing(ring) {
  const out = [];
  for (let i = 0; i < ring.length - 1; i++) {
    if (!out.length || !near(ring[i], out[out.length - 1])) out.push(ring[i]);
  }
  while (out.length > 1 && near(out[0], out.at(-1))) out.pop();
  if (out.length < 3) return ring;
  out.push(out[0]);
  return out;
}

// 정본: [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
const turnOf = ring => { let sum = 0; for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]; return sum; };
const turned = (ring, sign) => turnOf(ring) * sign < 0 ? ring.toReversed() : ring;
/** 건물 윤곽은 한 방향으로, 마당은 반대 방향으로 돈다. 창틀·문·기둥은 이 방향으로 벽의 바깥쪽을 안다. OSM과 수치지도에서 온 윤곽에는 거꾸로 도는 것이 섞여 있다. */
export const outward = building => {
  const ring = turned(building.ring, 1), holes = building.holes?.map(hole => turned(hole, -1));
  return ring === building.ring && !holes?.some((hole, i) => hole !== building.holes[i]) ? building : { ...building, ring, ...(holes && { holes }) };
};

/** 설정의 문 자리(변 번호 `wall`, 변 위의 0~1 `at`)를 `from` 윤곽에서 `to` 윤곽의 가장 가까운 변으로 옮긴다. 짧은 변을 지우거나 방향을 바꾸면 변 번호가 밀린다. */
export function movedDoor(door, from, to) {
  if (!Number.isInteger(door?.wall) || door.wall + 1 >= from.length) return door;
  const [ax, az] = from[door.wall], [bx, bz] = from[door.wall + 1], at = Number.isFinite(door.at) ? door.at : .5, x = ax + (bx - ax) * at, z = az + (bz - az) * at;
  let best;
  for (let wall = 0; wall + 1 < to.length; wall++) {
    const [cx, cz] = to[wall], dx = to[wall + 1][0] - cx, dz = to[wall + 1][1] - cz, t = Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz || 1))), far = Math.hypot(cx + dx * t - x, cz + dz * t - z);
    if (!best || far < best.far - 1e-9) best = { wall, at: t, far };
  }
  return { ...door, wall: best.wall, ...(Number.isFinite(door.at) && { at: +best.at.toFixed(3) }) };
}

/** 짧은 변을 정리하고 방향을 맞춘 건물의 윤곽과, 거기에 맞춰 옮긴 문 자리. */
function settleRing(item, settings) {
  const before = item.ring, { ring, holes } = outward({ ring: dedupeRing(before), holes: item.holes });
  item.ring = ring;
  if (holes) item.holes = holes;
  const door = settings?.entrance;
  if (!door || ring.length === before.length && turnOf(before) > 0) return settings;
  return { ...settings, entrance: { ...movedDoor(door, before, ring), ...(door.more && { more: door.more.map(each => movedDoor(each, before, ring)) }) } };
}

/** 점 셋 아래이거나 두 방향 모두 50cm가 안 되는 윤곽: 도형이 아니라 점이다(자료의 12cm짜리 5층 건물 등). */
export function pointLike(ring) {
  if (!ring || ring.length < 4) return true;
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
  for (const [x, z] of ring) {
    west = Math.min(west, x); east = Math.max(east, x);
    north = Math.min(north, z); south = Math.max(south, z);
    if (east - west >= .5 || south - north >= .5) return false;
  }
  return east - west < .5 && south - north < .5;
}

/**
 * 조각의 설정을 건물 값에 건다. 높이, 층수, 윤곽, 지붕을 건물 값에 쓰고 나머지는 `item.settings`에 둔다.
 * `entries`는 `{건물키: 설정}`이고 설정에 `o: 1`이 있으면 덮어쓰기다. 건 건물 수를 돌려준다.
 */
export function applyBuildingSettings(data, entries) {
  return drain(buildingSettingsSteps(data, entries));
}

/** 주행 중에는 조각 조립기가 128개마다 남은 프레임 시간을 확인한다. */
export function* buildingSettingsSteps(data, entries) {
  // 이웃 건물 수백 채가 이 조각의 설정에 없다. 건물마다 전체 키를 다시 세지 않는다.
  if (!entries || !Object.keys(entries).length) return 0;
  const lists = [data.structures.buildings, data.edge?.buildings ?? []];
  let count = 0, batch = 0;
  for (const list of lists) {
    for (const item of list) {
      if (batch === 128) { batch = 0; yield; }
      batch++;
      const entry = entries[item.sourceId];
      // 손으로 만든 모형이 서거나 한옥으로 서 있는 건물은 윤곽 한 점도 바꾸지 않는다(제작기 run/standing.mjs).
      if (entry?.keep) { count++; if (item.ring) Object.assign(item, outward(item)); continue; }
      // 설정이 있는 조각에서는 설정이 없는 건물도 짧은 변을 정리한다: 새 마감의 부품이 변마다 짝을 맞춘다.
      if (!entry) { if (item.ring) settleRing(item); continue; }
      count++;
      // 옆 건물의 전용 모형이 이 건물까지 대신한다(models/links/*.json의 hide). 그 건물의 윤곽이 이 자리를 덮는다.
      if (entry.part) { item.part = entry.part; continue; }
      const { o, ...settings } = entry, { facts, roof } = settings;
      if (facts) {
        if (Number.isInteger(facts.floors)) { item.floors = facts.floors; item.registeredStoreys = true; }
        if (typeof facts.heightM === 'number') item.heightM = facts.heightM;
        if (typeof facts.roofRiseM === 'number') { item.roofRiseM = facts.roofRiseM; item.vworldTop = true; }
        if (Array.isArray(facts.outline) && item.point) { item.ring = outlineRing(item, facts.outline); item.vworldOutline = true; }
      }
      if (roof?.shape) item.roof = roofKind(roof.shape, item.roof);
      item.settings = item.ring ? settleRing(item, settings) : settings;
      item.overridden = o === 1;
    }
  }
  // 다른 모형에 들어간 건물과 점만 남은 건물은 그리지 않는다. 점은 새 마감의 부품이 변을 찾지 못해 조각 전체의 벽 만들기를 멈춘다.
  for (const list of lists) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (batch === 128) { batch = 0; yield; }
      batch++;
      if (list[i].part || pointLike(list[i].ring)) list.splice(i, 1);
    }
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
