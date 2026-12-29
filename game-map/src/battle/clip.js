// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 삼각형 목록을 평면으로 자른다. 화면과 작업 스레드(cut-worker.js)가 같은 계산을 쓰므로 three.js 를 부르지 않는다.
import { battleWork, fieldNames, fields } from './work.js';

/** 작업 기록의 값을 따로 잡은 배열로 옮긴다. 작업 자리를 주지 않고 부른 곳만 쓴다. */
export function copied(record) {
  const out = { count: record.count };
  for (const name of fieldNames) if (record[name]) out[name] = record[name].slice(record.first * fields[name], (record.first + record.count) * fields[name]);
  return out;
}
// 자르는 동안의 작업 자리: 통째로 남는 삼각형의 번호, 걸친 것을 자른 꼭짓점(배정밀도), 자르는 다각형 두 벌.
const stride = fieldNames.reduce((sum, name) => sum + fields[name], 0), keptRoom = 8192;
let whole, kept, polygon, next, short = 0;
/** 자를 때 쓰는 자리를 로딩에서 잡는다. */
export function clipRoom() {
  if (whole) return;
  whole = new Int32Array(16384);
  kept = new Float64Array(keptRoom * stride);
  polygon = new Float64Array(16 * stride);
  next = new Float64Array(16 * stride);
}
export function releaseClipRoom() { whole = kept = polygon = next = undefined; }
const present = new Array(fieldNames.length);
/** 평면들의 안쪽(nx·x + ny·y + nz·z >= d)만 남긴다. 통째로 안에 든 삼각형은 배열째 옮기고, 걸친 것만 자른다.
 * `work` 를 주면 작업 자리의 기록을 돌려주고, `start`~`end` 구간이 한 번에 담기지 않으면 null 이다. */
export function clip(from, planes, work, start = 0, end = from.count) {
  if (!work) {
    const shared = battleWork(), mark = shared.mark();
    try {
      const out = clip(from, planes, shared, start, end);
      if (!out) throw new RangeError(`절단 작업 자리 부족 ${from.count}`);
      return copied(out);
    } finally { shared.rewind(mark); }
  }
  clipRoom();
  let names = 0, size = 0;
  for (const name of fieldNames) if (from[name]?.length !== undefined) { present[names++] = name; size += fields[name]; }
  const at = from.position, base = from.first ?? 0;
  let wholes = 0, keeps = 0;
  for (let i = base + start; i < base + end; i += 3) {
    let cut = false, out = false;
    for (let j = 0; j < planes.length; j++) {
      const plane = planes[j], a = plane[0], b = plane[1], c = plane[2], d = plane[3];
      let inside = 0;
      for (let k = i * 3; k < i * 3 + 9; k += 3) if (at[k] * a + at[k + 1] * b + at[k + 2] * c - d >= 0) inside++;
      if (!inside) { out = true; break; }
      if (inside < 3) cut = true;
    }
    if (out) continue;
    if (!cut) { if (wholes === whole.length) return null; whole[wholes++] = i; continue; }
    for (let v = 0, to = 0; v < 3; v++) for (let f = 0; f < names; f++) {
      const source = from[present[f]], width = fields[present[f]];
      for (let c = 0; c < width; c++) polygon[to++] = source[(i + v) * width + c];
    }
    let poly = polygon, other = next, length = 3;
    for (let j = 0; j < planes.length; j++) {
      const plane = planes[j], a = plane[0], b = plane[1], c = plane[2], d = plane[3];
      let made = 0;
      for (let k = 0; k < length; k++) {
        const here = k * size, there = (k + 1) % length * size;
        const sp = poly[here] * a + poly[here + 1] * b + poly[here + 2] * c - d, sq = poly[there] * a + poly[there + 1] * b + poly[there + 2] * c - d;
        if (sp >= 0) { for (let e = 0; e < size; e++) other[made * size + e] = poly[here + e]; made++; }
        if (sp * sq < 0) { const t = sp / (sp - sq); for (let e = 0; e < size; e++) other[made * size + e] = poly[here + e] + (poly[there + e] - poly[here + e]) * t; made++; }
      }
      const spent = poly; poly = other; other = spent;
      length = made;
      if (length < 3) break;
    }
    if (length < 3) continue;
    if (keeps + (length - 2) * 3 > keptRoom) return null;
    for (let k = 2; k < length; k++) for (let v = 0; v < 3; v++, keeps++) {
      const corner = v === 0 ? 0 : (k - 2 + v) * size;
      for (let e = 0; e < size; e++) kept[keeps * size + e] = poly[corner + e];
    }
  }
  const count = wholes * 3 + keeps;
  if (count > work.free) return null;
  const out = work.open();
  out.count = count;
  let offset = 0;
  for (let f = 0; f < names; f++) {
    const name = present[f], width = fields[name], array = out[name] = work.buffers[name], source = from[name];
    let to = out.first * width;
    for (let w = 0; w < wholes; w++) for (let k = whole[w] * width, stop = k + width * 3; k < stop; k++) array[to++] = source[k];
    for (let v = 0; v < keeps; v++) for (let c = 0; c < width; c++) array[to++] = kept[v * size + offset + c];
    offset += width;
  }
  work.seal(out, count);
  return out;
}
/** 잘라서 `draw` 에 넘기고 자리를 되감는다. 한 번에 담기지 않으면 구간을 반씩 나눠 자르고 그 횟수를 센다. 새 배열은 잡지 않는다. */
export function clipEach(from, planes, work, draw, start = 0, end = from.count) {
  const mark = work.mark(), out = clip(from, planes, work, start, end);
  if (out) draw(out);
  else {
    short++;
    if (end - start <= 3) throw new RangeError(`절단 작업 자리 부족 ${from.count}`);
    const middle = start + Math.ceil((end - start) / 6) * 3;
    clipEach(from, planes, work, draw, start, middle);
    clipEach(from, planes, work, draw, middle, end);
  }
  work.rewind(mark);
}
/** 한 번에 담기지 않아 구간을 나눈 횟수. */
export const clipShort = () => short;
