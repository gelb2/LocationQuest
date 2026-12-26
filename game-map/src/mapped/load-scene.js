// 정본: [수집부터 장면까지](../../../design/TERRAIN-DATA-CANON.md#수집부터-장면까지)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { layerNames, validateManifest, validateScene } from './contract.js';
import { mapBuffers } from './buffer-pool.js';
import { mapFetch } from './steady-fetch.js';
import { withHalls } from './halls.js';
import { within } from './spatial.js';
import { sha256 as portableHash } from '@noble/hashes/sha2.js';

export async function fetchChecked(url, fetcher, signal, max) {
  const response = await fetcher(url, { signal });
  if (!response.ok) throw Object.assign(new Error('지도 자료를 열 수 없습니다.'), { status: response.status });
  const reader = response.body?.getReader();
  if (!reader) throw new Error('지도 자료의 응답이 비었습니다.');
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw Object.assign(new Error('지도 자료 크기가 계약을 넘습니다.'), { oversize: true });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = mapBuffers.array(Uint8Array, size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** gzip을 풀어 지도 버퍼 풀의 배열에 바로 쓴다. 푼 크기는 gzip의 마지막 네 바이트에 있다. */
export async function inflate(packed) {
  const size = new DataView(packed.buffer, packed.byteOffset + packed.byteLength - 4, 4).getUint32(0, true);
  const bytes = mapBuffers.array(Uint8Array, size), reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.byteLength > size) { await reader.cancel(); throw new Error('지도 자료의 압축 크기가 다릅니다.'); }
    bytes.set(value, offset);
    offset += value.byteLength;
  }
  if (offset !== size) throw new Error('지도 자료의 압축 크기가 다릅니다.');
  return bytes;
}

// WebKit cancels fetches before dispatching pagehide. Give a navigation time to abort the
// owning map before a transient network failure can start a second request in the old document.
export async function beforeMapRetry(signal) {
  if (!signal || signal.aborted) return;
  await new Promise(resolve => setTimeout(resolve, 80));
}

/** The layer's bytes as they arrived: the build's gzip, or the plain layer. `packedLayers` keeps them for the next request. */
export async function fetchPacked(url, fetcher, signal, max, packedLayers) {
  const kept = packedLayers?.get(url);
  if (kept) return kept;
  const ask = () => fetchChecked(url + '.gz', fetcher, signal, max);
  // 압축 안 한 층은 압축본이 없는 도시에만 있다. 거절이나 끊긴 전송까지 그 이름으로 찾으면 404를 받아 '배포로 없어진 파일'로 잘못 안다.
  const packed = typeof DecompressionStream === 'function' ? await ask().catch(async error => {
    if (error instanceof TypeError || error.name === 'AbortError') await beforeMapRetry(signal);
    if (signal?.aborted) throw error;
    if (error instanceof TypeError) return ask();
    throw error;
  }).catch(error => {
    // 아주 작은 층은 압축본이 원본보다 커서 크기 제한을 넘는다.
    if (signal?.aborted || error.status !== 404 && !error.oversize) throw error;
  }) : undefined;
  const bytes = packed ?? await fetchChecked(url, fetcher, signal, max);
  packedLayers?.set(url, bytes);
  return bytes;
}

/** What `fetchPacked` brought, unpacked. A server that unpacks on its way leaves the plain bytes, which come back as they are. */
export const unpacked = async bytes => bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream === 'function' ? inflate(bytes) : bytes;

/** A layer as the build packed it, else as it is. The check after unpacking is the same. */
export async function fetchLayer(url, fetcher, signal, max) {
  const packed = await fetchPacked(url, fetcher, signal, max), bytes = await unpacked(packed);
  if (bytes !== packed) mapBuffers.recycle(packed);
  return bytes;
}

/** The layers of a scene or of its surroundings as they arrived, for a worker that draws from them. Dropped once used. */
export const layerBytes = new WeakMap();

export const readJson = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));

export async function sha256(bytes) {
  const digest = globalThis.crypto?.subtle
    ? await globalThis.crypto.subtle.digest('SHA-256', bytes)
    : portableHash(new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** The scene with the places its own ground reaches. A region's list may hold places elsewhere in the city, which only the map of tiles has ground for. */
function withinBounds(scene) {
  const { manifest: { bounds }, places } = scene, landmarks = places.landmarks.filter(({ point }) => within(bounds, point));
  return landmarks.length === places.landmarks.length ? scene : { ...scene, places: { ...places, landmarks } };
}

export async function loadMappedScene(base, { fetcher = fetchAgain, signal, hash = sha256 } = {}) {
  const manifest = validateManifest(readJson(await fetchChecked(base + 'manifest.json', fetcher, signal, 80_000)));
  if (!base.endsWith('/' + manifest.id + '/')) throw new Error('다른 구역의 장면입니다.');
  const raw = await Promise.all(layerNames.map(async name => {
    const file = manifest.layers[name];
    const bytes = await fetchLayer(base + file.file, fetcher, signal, file.bytes);
    if (bytes.byteLength !== file.bytes || await hash(bytes) !== file.sha256) {
      throw new Error('장면 레이어의 해시가 인계본과 다릅니다.');
    }
    const layer = readJson(bytes);
    if (layer.schemaVersion !== 1 || layer.layer !== name) throw new Error('다른 종류의 장면 레이어입니다.');
    return [name, layer.data, bytes];
  }));
  const scene = withinBounds(withHalls(validateScene(manifest, Object.fromEntries(raw.map(([name, data]) => [name, data])))));
  layerBytes.set(scene, { manifest, layers: Object.fromEntries(raw.map(([name, , bytes]) => [name, bytes])) });
  return scene;
}

const ringOf = base => base.replace(/\/data\/([a-z-]+)\/$/, '/rings/$1/');

/** 2D 지도와 걷는 길이 읽을 구역의 파일을 압축된 채 받아 든다. 풀지 않는다. 든 파일로 답하는 `fetch` 를 준다. 들지 않은 파일은 서버에서 받는다. */
export async function holdScene(base, { fetcher = fetchAgain, signal } = {}) {
  const held = new Map(), ringBase = ringOf(base);
  async function hold(url, options) {
    const response = await fetcher(url, options);
    // 압축본이 없는 층은 없다는 답까지 들어야 나중에 다시 묻지 않는다.
    if (!response.ok && response.status !== 404) return response;
    const body = response.ok ? await response.blob() : null;
    held.set(url, { body, status: response.status });
    return new Response(body, { status: response.status });
  }
  async function layers(from, manifest) {
    await Promise.all(Object.values(manifest.layers).map(async ({ file, bytes }) => { mapBuffers.recycle(await fetchPacked(from + file, hold, signal, bytes)); }));
  }
  await Promise.all([
    fetchChecked(base + 'manifest.json', hold, signal, 80_000).then(bytes => layers(base, validateManifest(readJson(bytes)))),
    // 둘레가 없는 구역도 2D로 열린다.
    fetchChecked(ringBase + 'manifest.json', hold, signal, 20_000).then(bytes => layers(ringBase, readJson(bytes))).catch(error => { if (signal?.aborted) throw error; }),
  ]);
  return async (url, options) => {
    const found = held.get(url);
    return found ? new Response(found.body, { status: found.status }) : fetcher(url, options);
  };
}

/** The features past a region's fixtures, fetched after the region opens. Checked the same way as the region. */
export async function loadMappedRing(base, scene, { fetcher = fetchAgain, signal, hash = sha256 } = {}) {
  const ringBase = ringOf(base);
  const manifest = readJson(await fetchChecked(ringBase + 'manifest.json', fetcher, signal, 20_000));
  if (manifest.schemaVersion !== 1 || manifest.id !== scene.manifest.id || manifest.scene !== scene.manifest.revision) throw new Error('다른 구역의 둘레입니다.');
  const layers = await Promise.all(Object.entries(manifest.layers).map(async ([name, file]) => {
    const bytes = await fetchLayer(ringBase + file.file, fetcher, signal, file.bytes);
    if (bytes.byteLength !== file.bytes || await hash(bytes) !== file.sha256) throw new Error('둘레 레이어의 해시가 인계본과 다릅니다.');
    const layer = readJson(bytes);
    if (layer.schemaVersion !== 1 || layer.layer !== name || !Object.hasOwn(scene, name)) throw new Error('다른 종류의 둘레 레이어입니다.');
    return [name, layer.data, bytes];
  }));
  // Seoul's standalone regions have an empty manifest. No outer scene is queued.
  if (!layers.length) return null;
  const ring = Object.fromEntries(layers.map(([name, data]) => [name, data]));
  layerBytes.set(ring, { layers: Object.fromEntries(layers.map(([name, , bytes]) => [name, bytes])) });
  return ring;
}

/** A scene and, if given, its surroundings, from the bytes `loadMappedScene` and `loadMappedRing` kept. Used by the worker. */
export function sceneFromBytes({ manifest, layers }, ring) {
  const scene = withinBounds(withHalls(validateScene(manifest, Object.fromEntries(Object.entries(layers).map(([name, bytes]) => [name, readJson(bytes).data])))));
  return ring ? withRing(scene, Object.fromEntries(Object.entries(ring.layers).map(([name, bytes]) => [name, readJson(bytes).data]))) : scene;
}

/** The region and its surroundings as one scene. The region's own object stays as it was. */
export function withRing(scene, ring) {
  const merged = { ...scene, complete: true };
  for (const [name, layer] of Object.entries(ring ?? {})) {
    merged[name] = { ...scene[name] };
    for (const [type, items] of Object.entries(layer)) merged[name][type] = [...scene[name][type] ?? [], ...items];
  }
  return merged;
}

/** What the tiled map needs of a region: its frame, its ground for the heights of places, and its places. Heights are above sea level as on the tiles. */
const steadyAgain = (url, options) => fetchAgain(url, { ...options, fetcher: mapFetch });
export async function loadRegionPlaces(base, { fetcher = steadyAgain, signal, hash = sha256 } = {}) {
  const manifest = validateManifest(readJson(await fetchChecked(base + 'manifest.json', fetcher, signal, 80_000)));
  if (!base.endsWith('/' + manifest.id + '/')) throw new Error('다른 구역의 장면입니다.');
  const [elevation, places] = await Promise.all(['elevation', 'places'].map(async name => {
    const file = manifest.layers[name];
    const bytes = await fetchLayer(base + file.file, fetcher, signal, file.bytes);
    if (bytes.byteLength !== file.bytes || await hash(bytes) !== file.sha256) throw new Error('장면 레이어의 해시가 인계본과 다릅니다.');
    const layer = readJson(bytes);
    if (layer.schemaVersion !== 1 || layer.layer !== name) throw new Error('다른 종류의 장면 레이어입니다.');
    return layer.data;
  }));
  const datum = elevation.datumM;
  return {
    manifest, lite: true,
    elevation: { ...elevation, heights: elevation.heights.map(value => value + datum), waterY: elevation.waterY + datum, datumM: 0 },
    places: { ...places, landmarks: places.landmarks.map(place => ({ ...place, baseY: place.baseY + datum })) },
  };
}
