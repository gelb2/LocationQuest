// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#dusksortie-모형과-비행)
// DuskSortie의 L 30 비행선과 C-130J 수송기 모형을 DuskSortie 원본 코드로 만들어 지도가 읽는 바이너리로 굽는다.
// DuskSortie 저장소는 읽기만 한다. 지도는 모형 코드를 싣지 않고 이 파일만 받는다(로딩 화면에서 읽는다).
// node game-map/tools/ads/sky-models.mjs [DuskSortie 저장소]   → game-map/public/ads/sky-models.bin
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as THREE from 'three';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(process.argv[2] ?? '/Users/sokol/Git/ProjectGameDev-Hub/DuskSortie');
const game = join(repo, 'prototypes/dusk-patrol');
const output = resolve(here, '../../public/ads/sky-models.bin');
const files = ['gfx/shared.js', 'gfx/parts.js', 'gfx/targets.js', 'gfx/targets-air.js'];
// DuskSortie 단위: 아군기 12.38단위 = 22.18m(gfx/craft.js).
const unitsPerMetre = 12.38 / 22.18;

// r128 전역 스크립트를 node에서 돌린다. 그림판(문자 표식)은 쓰지 않으므로 캔버스는 아무것도 그리지 않는 대역이다.
const context2d = new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => {}), set: (target, key, value) => { target[key] = value; return true; } });
const sandbox = {
  THREE: { ...THREE }, console, Math, Object, Array, Map, WeakMap, Set, Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Number, String, JSON, Error,
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => context2d }) },
  DuskGfx: { airScale: Object.freeze({ playerMetres: 22.18, unitsPerMetre }), seaScale: Object.freeze({ unitsPerMeter: .2 }) },
  innerHeight: 844, devicePixelRatio: 1,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const file of files) vm.runInContext(readFileSync(join(game, file), 'utf8'), sandbox, { filename: file });

const commit = execFileSync('git', ['-C', repo, 'log', '-1', '--format=%h', '--', ...files.map(file => join('prototypes/dusk-patrol', file))], { encoding: 'utf8' }).trim();
const models = [['airship', 'gunboat'], ['transport', 'transport']];
const header = { schemaVersion: 1, source: { repository: 'DuskSortie', commit, files: files.map(file => 'prototypes/dusk-patrol/' + file) }, units: 'm', models: {} };
const chunks = [];
let offset = 0;
const push = array => {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), at = offset;
  chunks.push(bytes);
  offset += bytes.byteLength;
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(new Uint8Array(pad)); offset += pad; }
  return at;
};
for (const [name, role] of models) {
  const made = sandbox.DuskGfx.targets.make('air', role, {});
  const lods = [];
  made.object.traverse(object => { if (object.isMesh && /근거리|원거리/u.test(object.name)) lods.push(object); });
  lods.sort((a, b) => (/근거리/u.test(a.name) ? 0 : 1) - (/근거리/u.test(b.name) ? 0 : 1));
  header.models[name] = { role, name: lods[0].name.replace(/ 근거리$/u, ''), lods: [] };
  for (const mesh of lods) {
    const g = mesh.geometry, count = g.attributes.position.count;
    // 모형은 DuskSortie 단위로 만들어진다. 지도는 m이므로 여기서 바꾼다.
    const position = Float32Array.from(g.attributes.position.array, value => value / unitsPerMetre);
    const normal = Int8Array.from(g.attributes.normal.array, value => Math.round(value * 127));
    const color = Uint8Array.from(g.attributes.color.array, value => Math.round(Math.min(1, Math.max(0, value)) * 255));
    const index = g.index ? (count > 65535 ? Uint32Array.from(g.index.array) : Uint16Array.from(g.index.array)) : null;
    g.computeBoundingBox();
    const box = g.boundingBox;
    header.models[name].lods.push({ detail: /근거리/u.test(mesh.name) ? 'near' : 'far', vertices: count, triangles: (index ? index.length : count) / 3,
      bounds: [...box.min.toArray(), ...box.max.toArray()].map(value => +(value / unitsPerMetre).toFixed(3)),
      position: push(position), normal: push(normal), color: push(color), index: index ? push(index) : null, indexType: index ? (index instanceof Uint32Array ? 32 : 16) : null, indexCount: index?.length ?? 0 });
  }
}
const json = new TextEncoder().encode(JSON.stringify(header));
const lead = new Uint32Array([json.byteLength]);
const pad = (4 - ((4 + json.byteLength) % 4)) % 4;
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, Buffer.concat([Buffer.from(lead.buffer), Buffer.from(json), Buffer.alloc(pad), ...chunks.map(chunk => Buffer.from(chunk))]));
console.log(JSON.stringify({ output, bytes: 4 + json.byteLength + pad + offset, source: header.source.commit,
  models: Object.fromEntries(Object.entries(header.models).map(([name, model]) => [name, model.lods.map(lod => `${lod.detail} ${lod.triangles} 트리스`)])) }));
