// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각의 층 하나는 2MB까지 간다. 작업자가 자를 자리를 찾아 두면 페이지는 한 도막씩 쉬어 가며 읽는다. 한 번에 읽으면 도로 층에서 14ms가 걸린다.
import { readJson } from './load-scene.js';

/** 한 도막의 크기(바이트)와, 따로 떼어 읽을 만한 목록의 크기. */
const piece = 200000, worth = 60000;
const quote = 0x22, back = 0x5c, open = 0x7b, close = 0x7d, list = 0x5b, end = 0x5d, comma = 0x2c;

/** `data` 바로 아래의 긴 목록마다 [이름, 시작, 끝, 자를 쉼표…]. 자리는 바이트로 세고 여는 괄호와 닫는 괄호는 들지 않는다. */
export function layerCuts(bytes) {
  const cuts = [];
  if (bytes.length <= piece) return cuts;
  let depth = 0, inData = false, keyFrom = 0, keyTo = 0, from = -1, last = 0, marks = [];
  for (let at = 0; at < bytes.length; at++) {
    const c = bytes[at];
    if (c === quote) {
      const start = ++at;
      while (bytes[at] !== quote) at += bytes[at] === back ? 2 : 1;
      if (depth < 3) { keyFrom = start; keyTo = at; }
    } else if (c === comma) {
      if (depth === 3 && from >= 0 && at - last >= piece) { marks.push(at); last = at + 1; }
    } else if (c === open || c === list) {
      depth++;
      if (depth === 2) inData = c === open && nameAt(bytes, keyFrom, keyTo) === 'data';
      else if (depth === 3 && c === list && inData) { from = last = at + 1; marks = []; }
    } else if (c === close || c === end) {
      if (depth === 3 && from >= 0) {
        if (at - from >= worth) cuts.push([nameAt(bytes, keyFrom, keyTo), from, at, ...marks]);
        from = -1;
      }
      depth--;
    }
  }
  return cuts;
}
const nameAt = (bytes, from, to) => String.fromCharCode(...bytes.subarray(from, to));

const cutsOf = new WeakMap();
/** 작업자가 찾은 자리를 그 층의 바이트에 붙여 둔다. */
export function keepCuts(bytes, cuts) { if (cuts?.length) cutsOf.set(bytes, cuts); return bytes; }

/** 층 하나를 도막마다 쉬며 읽는다. 자를 자리를 모르면 한 번에 읽는다. 값은 `readJson` 과 같다. */
export function* layerSteps(bytes) {
  const cuts = cutsOf.get(bytes);
  if (!cuts) return readJson(bytes);
  const decoder = new TextDecoder('utf-8', { fatal: true }), text = (from, to) => decoder.decode(bytes.subarray(from, to));
  let frame = '', at = 0;
  for (const [, from, to] of cuts) { frame += text(at, from); at = to; }
  const layer = JSON.parse(frame + text(at, bytes.length));
  for (const [name, from, to, ...marks] of cuts) {
    const whole = layer.data[name];
    let start = from;
    for (const stop of [...marks, to]) {
      yield;
      for (const item of JSON.parse('[' + text(start, stop) + ']')) whole.push(item);
      start = stop + 1;
    }
  }
  return layer;
}
