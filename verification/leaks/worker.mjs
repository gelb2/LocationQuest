// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 게임의 작업 스레드 파일을 Node 스레드에서 돌린다. 브라우저의 `postMessage`와 `onmessage`를 이어 준다.
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { setTimeout as rest } from 'node:timers/promises';
import { parentPort, workerData } from 'node:worker_threads';
import { serveFiles } from './open-map.mjs';
import { openPage } from '../battle-open/open.mjs';

// 유닛의 그림을 칠하는 데 이 스레드가 쓰는 시간과 메모리의 대부분이 든다. 모형만 세는 검사는 칠하지 않는다.
if (workerData.blank) registerHooks({ load: (url, context, next) => /\/factory\/skin\.js$/.test(url) ? { shortCircuit: true, format: 'module', source: readFileSync(new URL(url), 'utf8').replace('export function paintSkin(', 'export function colours(')
  + "\nexport const paintSkin = ({ size }, parts, paint, marks, make, detail = size) => Object.fromEntries([['color', size], ['normal', detail], ['surface', detail]].map(([name, side]) => [name, Object.assign(make(), { width: side, height: side })]));\n" } : next(url, context) });

openPage(workerData.search);
serveFiles();
const Canvas = globalThis.OffscreenCanvas;
// 그림의 내용은 세지 않는다. 크기만 넘긴다.
globalThis.OffscreenCanvas = class extends Canvas { transferToImageBitmap() { return { width: this.width, height: this.height }; } };
const listeners = new Set();
let open;
Object.assign(globalThis, {
  self: globalThis, onmessage: null,
  postMessage(data, transfer) {
    const list = Array.isArray(transfer) ? transfer : transfer?.transfer ?? [];
    parentPort.postMessage(data, [...new Set(list.filter(item => item instanceof ArrayBuffer))]);
  },
  addEventListener(kind, work) { if (kind === 'message') listeners.add(work); },
  removeEventListener(kind, work) { listeners.delete(work); },
});
// 스레드마다 정해진 난수를 쓴다. 같은 일을 맡으면 늘 같은 모형을 만든다.
let seed = workerData.seed;
Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
/** 맡은 일을 받은 차례로 하나씩 하고, 마칠 때마다 다 했다고 알린다. 부른 쪽은 이것으로 어느 일의 답인지 안다. */
async function deliver(data) {
  try { await Promise.all([globalThis.onmessage?.({ data }), ...[...listeners].map(work => work({ data }))]); } finally { parentPort.postMessage({ finished: true }); if (workerData.blank) globalThis.gc?.(); }
}
let last = new Promise(done => { open = done; });
parentPort.on('message', data => { last = last.then(async () => { if (workerData.lag) await rest(randomInt(workerData.lag)); await deliver(data); }); });
await import(workerData.url);
parentPort.postMessage({ finished: true });
open();
