// 정본: [서울 건물 자동 제작기](./factory/README.md)
// 빌드의 한 단계: 건물 설정이 부품 모형(parts:<해시>)을 부르는 조각마다 모형을 미리 세워 buildings/meshes/<조각>-<해시>.bin.gz에 적고, current.json의 meshes에 이름을 넣는다.
// 지도는 이 파일을 받으면 모형을 새로 세우지 않는다(src/world-real/factory/baked.js). 입력과 코드가 같은 조각은 앞 빌드가 만든 것을 game-map/.bake에서 다시 쓴다.
//   node game-map/tools/bake-landmarks.mjs <빌드한 cities/seoul 폴더>
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync, gzipSync } from 'node:zlib';

const self = fileURLToPath(import.meta.url), source = new URL('../src/', import.meta.url).pathname;
const sha = (...parts) => { const hash = createHash('sha256'); for (const part of parts) hash.update(part); return hash.digest('hex').slice(0, 12); };
const unpack = file => JSON.parse(gunzipSync(readFileSync(file)));

/** 모형을 세우는 코드 파일 모두(서로 부르는 파일을 따라간다). 재질이나 화면 코드만 바뀌면 다시 세우지 않는다. */
function closure(files, seen = new Set()) {
  for (const file of files) if (!seen.has(file)) {
    seen.add(file);
    if (file.endsWith('.js')) closure([...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/gu)].map(([, name]) => join(dirname(file), name)), seen);
  }
  return [...seen].sort();
}

/** 조각 하나의 모형을 세워 바이트로. 세우지 못한 모형은 빼고, 지도가 그 자리에서 다시 세운다. */
async function bakeTile(root, id, settingsHash) {
  const [{ partsModel }, { packModels, readsBack, signOf }, { tileLayers, tileScene }, { applyBuildingSettings, partsHash }] = await Promise.all(
    ['world-real/factory/index.js', 'world-real/factory/baked.js', 'mapped/load-tiles.js', 'mapped/building-settings.js'].map(name => import(join(source, name))));
  const index = JSON.parse(readFileSync(join(root, 'tiles/index.json'))), layer = name => {
    const base = join(root, 'tiles', id, `${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`);
    return existsSync(base + '.gz') ? unpack(base + '.gz') : JSON.parse(readFileSync(base));
  };
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, layer(name)])));
  applyBuildingSettings(data, unpack(join(root, 'buildings/tiles', `${id}-${settingsHash}.json.gz`)).buildings);
  const rows = [];
  for (const item of data.structures.buildings) {
    const hash = partsHash(item.settings);
    if (!hash) continue;
    const context = { outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors };
    try { rows.push({ key: item.id, sign: signOf(hash, context), made: partsModel(unpack(join(root, 'buildings/models', hash + '.json.gz')), context) }); } catch (error) { console.error(`${id} ${item.id}: ${error.message}`); }
  }
  if (!rows.length) return null;
  const bytes = packModels(rows);
  if (!readsBack(bytes, rows)) throw new Error(`${id}: 묶음을 풀면 세운 모형과 다르다`);
  return bytes;
}

if (!isMainThread) {
  parentPort.on('message', async ({ id, hash, to }) => {
    const bytes = await bakeTile(workerData.root, id, hash);
    if (bytes) { writeFileSync(to + '.part', gzipSync(bytes, { level: 9 })); renameSync(to + '.part', to); }
    parentPort.postMessage({ id, made: Boolean(bytes) });
  });
}

/** 빌드한 도시 폴더(root)의 모형을 모두 세운다. */
export async function bakeLandmarks(root) {
  const listFile = join(root, 'buildings/current.json');
  if (!existsSync(listFile)) return;
  const list = JSON.parse(readFileSync(listFile)), index = JSON.parse(readFileSync(join(root, 'tiles/index.json'))), store = new URL('../.bake/', import.meta.url).pathname, out = join(root, 'buildings/meshes');
  mkdirSync(store, { recursive: true });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const code = sha(...closure(['world-real/factory/index.js', 'world-real/factory/baked.js', 'mapped/load-tiles.js', 'mapped/building-settings.js'].map(name => join(source, name))).map(file => readFileSync(file)), readFileSync(self));
  const jobs = Object.entries(list.tiles).filter(([id, hash]) => index.tiles[id] && Object.values(unpack(join(root, 'buildings/tiles', `${id}-${hash}.json.gz`)).buildings).some(each => each.model))
    .map(([id, hash]) => ({ id, hash, to: join(store, `${id}-${sha(code, hash, index.tiles[id].layers.structures[0])}.bin.gz`) }));
  const queue = jobs.filter(job => !existsSync(job.to));
  if (queue.length) await Promise.all(Array.from({ length: Math.min(queue.length, 4, availableParallelism()) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(self, { workerData: { root } }), next = () => { const job = queue.shift(); if (job) worker.postMessage(job); else worker.terminate().then(resolve); };
    worker.on('message', next).on('error', reject);
    next();
  })));
  const meshes = {};
  for (const { id, to } of jobs) if (existsSync(to)) { const hash = sha(readFileSync(to)); copyFileSync(to, join(out, `${id}-${hash}.bin.gz`)); meshes[id] = hash; }
  // 지금 쓰지 않는 앞 빌드의 묶음은 지운다.
  const used = new Set(jobs.map(job => job.to));
  for (const name of readdirSync(store)) if (!used.has(join(store, name))) rmSync(join(store, name));
  writeFileSync(listFile, JSON.stringify({ ...list, meshes }));
  return Object.keys(meshes).length;
}

if (isMainThread && process.argv[1] === self) console.log('미리 세운 조각', await bakeLandmarks(process.argv[2]));
