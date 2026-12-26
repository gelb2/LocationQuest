// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 게임의 작업 스레드 파일을 Node 스레드에서 돌린다. 브라우저의 `postMessage`와 `onmessage`를 이어 준다.
import { parentPort, workerData } from 'node:worker_threads';
import { serveFiles } from './open-map.mjs';
import { openPage } from '../battle-open/open.mjs';

openPage(workerData.search);
serveFiles();
const Canvas = globalThis.OffscreenCanvas;
// 그림의 내용은 세지 않는다. 크기만 넘긴다.
globalThis.OffscreenCanvas = class extends Canvas { transferToImageBitmap() { return { width: this.width, height: this.height }; } };
const listeners = new Set(), waiting = [];
let open = false;
Object.assign(globalThis, {
  self: globalThis, onmessage: null,
  postMessage(data, transfer) {
    const list = Array.isArray(transfer) ? transfer : transfer?.transfer ?? [];
    parentPort.postMessage(data, [...new Set(list.filter(item => item instanceof ArrayBuffer))]);
  },
  addEventListener(kind, work) { if (kind === 'message') listeners.add(work); },
  removeEventListener(kind, work) { listeners.delete(work); },
});
function deliver(data) {
  globalThis.onmessage?.({ data });
  for (const work of listeners) work({ data });
}
parentPort.on('message', data => { if (open) deliver(data); else waiting.push(data); });
await import(workerData.url);
open = true;
for (const data of waiting.splice(0)) deliver(data);
