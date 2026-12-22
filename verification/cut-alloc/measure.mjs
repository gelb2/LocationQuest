// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 건물 한 채가 무너질 때 새로 잡는 것. 실행: node verification/cut-alloc/measure.mjs
// 형식 배열은 생성자를 감싸 정확히 세고, 자바스크립트 힙은 V8 표본(64바이트 간격, 거둬진 것 포함)으로 파일별로 더한다.
import { Session } from 'node:inspector/promises';

const typed = { count: 0, bytes: 0, views: 0, by: new Map() };
let counting = false;
const where = () => {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 20;
  const line = new Error().stack.split('\n').find(l => /\/(game-map|game-mode)\/src\//.test(l));
  Error.stackTraceLimit = limit;
  return line?.match(/src\/(.+?):\d+/)?.[1] ?? '그 밖';
};
const note = bytes => {
  if (!counting) return;
  counting = false;
  const key = where(), row = typed.by.get(key) ?? { count: 0, bytes: 0, views: 0 };
  if (bytes < 0) { typed.views++; row.views++; }
  else { typed.count++; typed.bytes += bytes; row.count++; row.bytes += bytes; }
  typed.by.set(key, row);
  counting = true;
};
for (const name of ['Float32Array', 'Float64Array', 'Int8Array', 'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int32Array']) {
  const Native = globalThis[name];
  globalThis[name] = { [name]: class extends Native { constructor(...args) { super(...args); note(args[0] instanceof ArrayBuffer ? -1 : this.byteLength); } } }[name];
}
const transfer = ArrayBuffer.prototype.transfer;
if (transfer) ArrayBuffer.prototype.transfer = function (size) { note(size); return transfer.call(this, size); };

const { battle, realBuildings, seedRandom } = await import('./fixture.mjs');
seedRandom();
const g = await battle(), { field } = g;
g.quiet();
field.puff = field.grain = field.crack = () => {};
const pick = (tile, count) => [...realBuildings(tile)].sort((a, b) => b.heightM - a.heightM).slice(0, count);
const sets = [['low', realBuildings('10_10').slice(0, 10)], ['tall', pick('10_20', 10)], ['mid', realBuildings('11_17').slice(20, 30)]];
const toward = { x: 1, z: 0, lengthSq: () => 1 };

const session = new Session();
session.connect();
let buildings = 0, record = false;
const heap = new Map();
let samples = 0;
async function run() {
  for (const [name, list] of sets) {
    const tile = g.open(name, list);
    for (const b of [...tile.houses]) {
      seedRandom(100 + buildings);
      if (record) {
        await session.post('HeapProfiler.startSampling', { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
        counting = true;
      }
      field.beforeCollapse(b, toward, { x: b.x, y: 2, z: b.z });
      g.step(740);
      if (record) {
        counting = false;
        const { profile } = await session.post('HeapProfiler.stopSampling');
        samples += profile.samples.length;
        (function walk(node, owner) {
          const file = node.callFrame.url.match(/\/(?:game-map|game-mode)\/src\/(.+)$/)?.[1] ?? (/node_modules\/three/.test(node.callFrame.url) ? 'three' : null);
          // three 안에서 잡은 것은 부른 쪽 파일에 붙인다.
          const key = file && file !== 'three' ? file : owner;
          if (node.selfSize) heap.set(key, (heap.get(key) ?? 0) + node.selfSize);
          for (const child of node.children) walk(child, key);
        })(profile.head, '그 밖');
        buildings++;
      }
      field.restoreBuildings();
    }
    field.closeBuildings(tile);
    field.tiles.delete(name);
  }
}
await run();   // 처음 한 번은 코드 준비분이라 세지 않는다
record = true;
await run();

const files = new Set([...typed.by.keys(), ...heap.keys()]);
const rows = [...files].map(file => ({ 파일: file, ...typed.by.get(file), 힙바이트: heap.get(file) ?? 0 }))
  .sort((a, b) => (b.bytes ?? 0) + b.힙바이트 - (a.bytes ?? 0) - a.힙바이트);
console.log('건물', buildings, '채. 한 채 평균');
for (const r of rows) console.log([r.파일.padEnd(36), ((r.count ?? 0) / buildings).toFixed(1).padStart(8), ((r.bytes ?? 0) / buildings).toFixed(0).padStart(10), ((r.views ?? 0) / buildings).toFixed(1).padStart(8), (r.힙바이트 / buildings).toFixed(0).padStart(10)].join(' '));
console.log('합계 형식 배열', (typed.count / buildings).toFixed(1), '개', (typed.bytes / buildings).toFixed(0), '바이트, 보기', (typed.views / buildings).toFixed(1), '개, 힙', ([...heap.values()].reduce((a, b) => a + b, 0) / buildings).toFixed(0), '바이트');
