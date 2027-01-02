// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { stopWorker, trackWorker } from '../worker-count.js';
import * as THREE from 'three';
import { drawPlan, planLayout } from './terrain-mask.js';
import { levelsOf, planLevels } from './plan-levels.js';
import { drawRoadMarks, forgetRoads, keepRoads, packRoads, roadCopy } from './plan-roads.js';
import { dropOnUpload } from '../webgl-resources.js';
import { mapBuffers, workerName } from '../mapped/buffer-pool.js';
import { roadWords } from '../mapped/road-words.js';
import { knownWoodland, woodland } from '../mapped/woodland.js';
import { keepCuts } from '../mapped/layer-pieces.js';
import { paintedTile, unpackLayer } from '../mapped/load-tiles.js';
import { tileShapes } from './tile-shapes.js';
import { settingsParts } from './settings-parts.js';
import { modelRows } from './factory/baked.js';
import { inflate } from '../mapped/load-scene.js';
import { zipped } from '../mapped/building-settings.js';
import { touch } from './picture-size.js';

// `failures` 는 답을 한 번도 받지 못하고 이어서 죽은 작업자의 수다.
let worker, asked = 0, idle, failures = 0;
// 지도가 가려진 동안 함께 일한다. 하나라도 실패하면 이 페이지에서는 새 보조 작업자를 띄우지 않는다.
const helpers = new Set(), sendingSettings = new Map();
let helping = 0, alone = false;
/** 함께 일할 작업자의 수. 휴대폰은 메모리가 좁아 하나, 데스크톱은 코어 넷마다 하나씩 둘까지다. */
export const helpersFor = (touch, cores = 4) => touch ? 1 : Math.min(2, Math.max(1, Math.floor(cores / 4)));
/** 지도가 가려진 동안 함께 그리는 작업자의 수. */
export const planWorkers = () => 1 + helpersFor(touch, globalThis.navigator?.hardwareConcurrency);

/** 길 평면도는 색 세 칸만 읽는다. 터치 기기는 텍셀 2바이트(RGB565)로 올린다: 크기는 그대로이고 한 칸 값의 차이는 255 가운데 4 이하다. */
function streetPicture(plan) {
  plan.flipY = false;
  if (touch) Object.assign(plan, { format: THREE.RGBFormat, internalFormat: 'RGB565' });
  return plan;
}
/** 조각의 길 평면도는 줄인 그림까지 배열로 받는다. 2바이트 텍셀도 작업자가 이미 묶어 보낸다. */
function levelPicture(plan) {
  Object.assign(plan, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, unpackAlignment: 4 });
  // three 는 묶은 형식의 이름을 WebGL 상수 이름 그대로 받는다.
  if (touch) Object.assign(plan, { format: THREE.RGBFormat, internalFormat: 'RGB565', type: 'UNSIGNED_SHORT_5_6_5' });
  return plan;
}
const waiting = new Map();
// 작업자가 이 조각에 양도한 배열만 다룬다. 건물 파괴에 쓰는 좌표는 조각이 떠날 때까지 필요하다.
// GPU에 올린 자료는 그때 풀로 돌아가 길이가 0이므로 칸이 참조해도 메모리를 붙들지 않는다.
const workerPools = new Map();

/** 살아 있는 작업자마다 마지막 응답의 풀 집계를 더한다. */
export function workerPoolCounts() {
  if (!workerPools.size) return;
  const total = {};
  for (const pool of workerPools.values()) {
    for (const [key, value] of Object.entries(pool)) total[key] = (total[key] ?? 0) + value;
  }
  return total;
}

function stopPlanWorker(thread) {
  workerPools.delete(thread);
  thread.onerror = null;
  stopWorker(thread);
}

function discard({ plan, buffers, bytes, roads }) {
  plan?.close?.();
  if (roads) mapBuffers.give(roads.buffer);
  if (bytes) mapBuffers.give(bytes.buffer);
  buffers?.forEach(buffer => mapBuffers.give(buffer));
}

export function releasePlanBuffers(slot) {
  // 조각이 떠난 칸의 길은 먼 땅이 더 읽지 않는다.
  forgetRoads(slot.roads);
  if (!slot.buffers) return;
  for (const buffer of slot.buffers) mapBuffers.give(buffer);
  slot.buffers = undefined;
}
// A flight can spend many seconds on the menu while the rest of the scene is
// prepared. Keep the same worker for the streaming map through that interval.
const liveMaps = new Set();
export function retainTilePlanWorker() {
  const owner = {};
  liveMaps.add(owner);
  clearTimeout(idle);
  return () => {
    if (liveMaps.delete(owner) && !liveMaps.size) closePlanWorker();
  };
}

const idleEnd = 1500;
function settled(namsan) {
  clearTimeout(idle);
  // A region's worker keeps the region's bytes for the coarse plan that comes after its surroundings.
  if (!liveMaps.size && !waiting.size && !sendingSettings.size && worker && !worker.keepsScene)
    idle = setTimeout(() => { if (!waiting.size && !sendingSettings.size && !liveMaps.size) closePlanWorker(); }, namsan ? 10000 : idleEnd);
}
// The fine plan cannot start until the close-up meshes finish. A completed mesh
// counts as activity during that gap, without creating a worker or retaining a scene.
export function keepNamsanPlanWorker() {
  if (worker && !waiting.size && !worker.keepsScene) settled(true);
}

/** 작업자를 하나 만든다. 죽으면 맡았던 일을 돌려주고 `died` 를 부른다. */
function startWorker(died) {
  const thread = trackWorker(new Worker(new URL('./plan-worker.js', import.meta.url), { type: 'module', name: workerName() }));
  thread.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (job?.by !== thread) { discard(data); return; }
    failures = 0;
    if (data.pool) workerPools.set(thread, data.pool);
    waiting.delete(data.id);
    settled(job.namsan);
    restHelpers();
    if (data.error) job.reject(new Error(data.error));
    else job.resolve(data);
  };
  thread.onerror = event => {
    event.preventDefault();
    for (const [id, job] of waiting) if (job.by === thread) { waiting.delete(id); job.reject(new Error('지면 평면도를 그리지 못했습니다.')); }
    stopPlanWorker(thread);
    died();
    for (const [id, by] of sendingSettings) if (by === thread) sendingSettings.delete(id);
    settled();
    restHelpers();
  };
  return thread;
}
function planWorker() {
  if (worker !== undefined) return worker;
  try {
    if (typeof OffscreenCanvas !== 'function' || !new OffscreenCanvas(1, 1).getContext('2d')) return worker = null;
    // 죽으면 다음 일에서 새로 만든다. 두 번 이어서 죽으면 이 기기에서는 작업자를 쓰지 않는다.
    worker = startWorker(() => {
      worker = ++failures < 2 ? undefined : null;
    });
  } catch {
    worker = null;
  }
  return worker;
}

/** 작업자가 맡아 그리고 있는 조각의 수. */
function given(thread) {
  let count = 0;
  for (const { by, tile } of waiting.values()) if (tile && by === thread) count++;
  return count;
}
/** 로딩에 필요한 보조 작업자를 띄운다. */
function raiseHelpers() {
  while (!alone && helpers.size + 1 < planWorkers()) try {
    const made = startWorker(() => { helpers.delete(made); alone = true; });
    helpers.add(made);
  } catch { alone = true; }
}
/** 조각을 맡길 작업자. 지도가 가려진 동안에는 조각을 가장 덜 맡은 쪽이다. */
function tileWorker() {
  const first = planWorker();
  if (first && helping) raiseHelpers();
  if (!first || !helping) return first;
  return leastBusy(first);
}
function leastBusy(first) {
  let best = first, least = given(first);
  for (const each of helpers) { const count = given(each); if (count < least) { best = each; least = count; } }
  return best;
}
/** 따로 띄우지 않는다. 기존 배정 순서대로 고른 작업자가 층 풀기 등 다른 답도 남겨 두지 않은 때만 앞당긴다. */
export function canStartFine() {
  if (!worker || !helping || !helpers.size) return false;
  const thread = leastBusy(worker);
  for (const { by } of waiting.values()) if (by === thread) return false;
  return true;
}
/** 지도에 가림막이 없으면 요청과 건물 설정을 다 처리한 보조 작업자를 닫는다. */
function restHelpers() {
  if (helping || !helpers.size) return;
  const busy = new Set(sendingSettings.values());
  for (const { by } of waiting.values()) busy.add(by);
  for (const each of helpers) {
    if (busy.has(each)) continue;
    helpers.delete(each);
    stopPlanWorker(each);
  }
}
/** 가림막이 있는 동안 여러 작업자가 그린다. 막을 걷으면 주 작업자가 새 조각을 맡는다. */
export function planHelper() {
  let on = false;
  return wanted => {
    if (wanted === on) return;
    on = wanted;
    helping += on ? 1 : -1;
    if (on && worker) raiseHelpers();
    else if (!on) restHelpers();
  };
}

/** 전투를 열기 직전에는 빈 배열만 돌려준다. 미리 전송한 설정과 그림은 계속 쓴다. */
export function emptyPools() {
  mapBuffers.clear();
  workerPools.clear();
  worker?.postMessage({ empty: 'buffers' });
  for (const each of helpers) each.postMessage({ empty: 'buffers' });
}

/** Lets the worker go once no plan is left to draw. */
export function closePlanWorker() {
  if (liveMaps.size) return;
  clearTimeout(idle);
  if (worker) stopPlanWorker(worker);
  for (const each of helpers) stopPlanWorker(each);
  helpers.clear();
  sendingSettings.clear();
  worker = undefined;
  failures = 0;
  for (const job of waiting.values()) job.reject(new Error('지면 평면도 작업자가 닫혔습니다.'));
  waiting.clear();
  mapBuffers.trimSurplus();
}

function postPlan(thread, send, { namsan, tile } = {}) {
  const id = ++asked;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, by: thread, namsan, tile });
    try {
      send(id);
    } catch (error) {
      waiting.delete(id);
      settled(namsan);
      restHelpers();
      reject(error);
    }
  });
}

function drawn(data, width, streets, bounds, bytes) {
  const thread = bytes && planWorker(), here = () => drawPlan(data, width, streets, bounds);
  if (!thread) return Promise.resolve().then(here);
  return postPlan(thread, id => {
    // The scene's bytes go once; a later plan of the same scene sends only its surroundings.
    const buffers = [bytes.scene, bytes.ring].flatMap(part => part ? Object.values(part.layers).map(layer => layer.buffer) : []);
    const landmarks = data.places.landmarks.map(({ point, live }) => ({ point, live }));
    thread.postMessage({ id, scene: bytes.scene, ring: bytes.ring, landmarks, width, streets, bounds }, buffers);
    if (bytes.scene) thread.keepsScene = true;
  }).catch(here);
}

/** 작업자에 일을 하나 보낸다. 작업자가 없으면 undefined 다. */
function ask(message) {
  const thread = tileWorker();
  if (thread) return postPlan(thread, id => thread.postMessage({ id, ...message }));
}

/** 건물 설정의 압축을 작업자에서 푼다. */
export function inflateInWorker(gzip) {
  return ask({ gzip })?.then(({ bytes }) => {
    mapBuffers.adopt(bytes.buffer);
    return bytes;
  }, () => inflate(gzip)) ?? inflate(gzip);
}

/** 미리 세운 모형 묶음을 작업자에서 풀어 모형별 배열로 받는다. 이 스레드에서 풀면 모형 하나에 20ms가 넘게 걸린다. */
export async function modelsInWorker(gzip) {
  const here = async () => {
    const bytes = zipped(gzip) ? await inflate(gzip) : gzip, { rows } = modelRows(bytes);
    mapBuffers.give(bytes.buffer);
    return rows;
  };
  return ask({ gzip, models: true })?.then(({ rows, buffers }) => {
    for (const buffer of buffers) mapBuffers.adopt(buffer);
    return rows;
  }, here) ?? here();
}

/** 조각의 층을 평면도 작업자에서 푼다. 작업자가 없거나 멈추면 이 스레드에서 푼다. */
export function unpackInWorker(layer) {
  // 압축본은 칸이 다시 쓰므로 복사해 보내고, 푼 배열은 양도받는다.
  const done = ask({ layer });
  return !done ? unpackLayer(layer) : done.then(({ bytes, cuts }) => {
    mapBuffers.adopt(bytes.buffer);
    return keepCuts(bytes, cuts);
  }, () => unpackLayer(layer));
}

/** The textures of the ground plan over `bounds`, made at once and filled when the drawing arrives (`ready`).
 * `bytes` are the scene's layers as they arrived ({ scene, ring }); with them the drawing happens in a worker. */
export function planTextures(data, width, streets, anisotropy, bounds = data.manifest.bounds, bytes) {
  const { area, height, planTexel } = planLayout(width, streets, bounds);
  const mask = () => {
    const texture = new THREE.DataTexture(null, width, height);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    return dropOnUpload(texture);
  };
  const texture = mask(), paved = mask(), plan = streetPicture(dropOnUpload(new THREE.Texture()));
  plan.anisotropy = anisotropy;
  const ready = drawn(data, width, streets, bounds, bytes).then(({ pixels, built, plan: picture, woods }) => {
    texture.image = { data: pixels, width, height };
    paved.image = { data: built, width, height };
    plan.image = picture;
    for (const each of [texture, paved, plan]) each.needsUpdate = true;
    if (woods) knownWoodland(data, woods);
  });
  return { texture, area: new THREE.Vector4(...area), paved, plan, planTexel, ready };
}

/** The plan textures of one tile slot. They are made once; every tile the slot takes is drawn into the same ones.
 * `roads` 는 원 밖의 먼 땅이 읽을 길 그림의 사본이다(plan-roads.js). */
export function slotTextures(width, streets, anisotropy) {
  const mask = () => {
    const texture = new THREE.DataTexture(null, width, width);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    return texture;
  };
  const plan = levelPicture(new THREE.DataTexture());
  plan.anisotropy = anisotropy;
  return { texture: mask(), paved: mask(), plan, width, streets, roads: roadCopy(streets) };
}

/** 조각의 건물 설정을 나누어 작업자에 먼저 보내고, 평면도 요청에 실을 표(`id` 는 번호, `by` 는 받은 작업자)를 돌려준다. 설정을 받은 작업자가 그 조각을 그린다. */
export function* sendSettingsSteps(entries, signal) {
  const thread = entries && !signal?.aborted && tileWorker();
  if (!thread) return entries;
  const id = ++asked;
  const cancel = () => {
    if (sendingSettings.delete(id)) { settled(); restHelpers(); }
  };
  sendingSettings.set(id, thread);
  signal?.addEventListener('abort', cancel, { once: true });
  let sent = false;
  try {
    yield* settingsParts(entries, settings => {
      if (sendingSettings.has(id)) thread.postMessage({ id, settings });
    });
    sent = sendingSettings.has(id);
    return sent ? new SentSettings(id, thread, entries) : entries;
  } finally {
    signal?.removeEventListener('abort', cancel);
    if (!sent) cancel();
  }
}
class SentSettings {
  constructor(id, by, entries) { Object.assign(this, { id, by, entries }); }
}

/** Draws a tile's plan into its slot's textures, in the worker where it can. Only the first plan (with a replacement set, even if empty) returns scene lists.
 * `bytes` are the tile's layers as they arrived; they go to the worker and are gone from the page after. `entries` are the settings, or what `sendSettingsSteps` gave back for them. */
export function drawTilePlan(slot, data, bytes, landmarks, replaced, namsan = false, entries, owned = false, current = () => true, town, early = false, skipShells = false) {
  // 설정을 받은 작업자가 그사이 죽었으면 설정을 통째로 실어 다른 작업자에 맡긴다.
  const sent = entries instanceof SentSettings, held = sent && sendingSettings.delete(entries.id), settings = held ? entries.id : sent ? entries.entries : entries;
  const { width, streets } = slot, bounds = data.manifest.bounds, thread = held ? entries.by : tileWorker();
  // 범위와 건물 번호가 든 조각은 셸을 재질별로 묶고 지면을 컬링 구간으로 나눈다.
  const packed = Boolean(owned);
  forgetRoads(slot.roads);
  const done = result => {
    // A recycled slot may already show a different tile. Discard only the incoming reply.
    if (!current()) { discard(result); return; }
    const { pixels, built, levels, woods, roadWords, shapes, buffers, roads } = result;
    if (buffers) {
      releasePlanBuffers(slot);
      buffers.forEach(buffer => mapBuffers.adopt(buffer));
      slot.buffers = buffers;
    }
    slot.texture.image = { data: pixels, width, height: width };
    slot.paved.image = { data: built, width, height: width };
    slot.plan.image = { data: levels.data, width: levels.width, height: levels.width };
    slot.plan.mipmaps = levelsOf(levels);
    keepRoads(slot.roads, roads);
    for (const each of [slot.texture, slot.paved, slot.plan]) {
      dropOnUpload(each);
      each.needsUpdate = true;
    }
    return { woods, roadWords, shapes };
  };
  const here = () => {
    const painted = { ...paintedTile(data), places: { landmarks } };
    const { pixels, built, plan } = drawPlan(painted, width, streets, bounds);
    // 이미 조립한 조각의 고운 평면도에는 그림만 필요하다. 작업자가 없을 때도 같은 목록을 다시 만들지 않는다.
    const fine = replaced === undefined;
    const levels = planLevels(plan, touch);
    const roads = slot.roads && packRoads(levelsOf(levels), drawRoadMarks(painted, bounds, slot.roads.size), slot.roads.size);
    return { pixels, built, levels, roads, woods: fine ? undefined : woodland(painted),
      roadWords: fine ? undefined : roadWords(data), shapes: replaced && tileShapes(data, replaced, owned, undefined, packed, skipShells) };
  };
  // 앞당긴 요청이 실패해도 작전창의 입력 스레드에서 큰 그림을 그리지 않는다. 원래 준비 차례에 다시 시도한다.
  const fallback = () => !early && current() ? done(here()) : undefined;
  if (!thread) return Promise.resolve().then(fallback);
  return postPlan(thread, id => {
    const spare = mapBuffers.spare();
    const tile = {
      manifest: data.manifest, layers: bytes, settings, viaducts: data.viaducts, seoul: data.tunnels, paving: data.tunnelPaving,
      roads: data.roadPaving, packed, lanes: data.lanePaving, tunnels: data.tunnelRecords, bridges: data.settledBridges, town, skipShells,
    };
    thread.postMessage({ id, spare, tile, landmarks, width, streets, bounds, replaced: replaced && [...replaced], owned, small: touch, roads: slot.roads?.size },
      [...Object.values(bytes).map(part => part.buffer), ...spare]);
  }, { namsan, tile: true }).then(done, fallback);
}
