// 정본: [큰 건물은 미리 잘라 둔다](../../../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다)
// 전용 모형 한 채를 층마다 자르고 절단 칸(cut.js 의 detail)의 형식으로 적는다. 작업 스레드가 부르고, three.js 와 화면을 모른다.
import { clipEach, clipRoom } from './clip.js';
import { halvesOf, markLevels, planesOf } from './tier-planes.js';
import { fields, soupWork } from './work.js';

/** 꼭짓점 이만큼마다 상자를 적어 둔다. 절단 칸의 크기(300, 1,200, 4,200)는 모두 이 수의 배수라, 어디서 나누어 담아도 조각의 상자를 이 상자들로 셈한다. */
export const boxStep = 300;
/** 모형의 `slot` 은 부품 모형의 `skin` 과 폭이 같아 같은 자리에 담는다(cut.js). */
const seat = name => name === 'slot' ? 'skin' : name;

/** 다 쓴 배열의 자리를 쓰레기 수집을 기다리지 않고 바로 놓는다. 한 채에 수 MB라 여러 채가 이어지면 스레드에 쌓인다. */
export function release({ buffer }) { if (buffer.byteLength) buffer.transfer?.(0); }

const wide = new Float32Array(1), bits = new Uint32Array(wide.buffer);
let halves;
/** 반정밀도 실수를 푼 값 65,536개. three.js 의 `fromHalfFloat` 과 같은 값이다. */
function halfValues() {
  if (halves) return halves;
  halves = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const sign = i & 0x8000 ? -1 : 1, power = i >> 10 & 31, rest = i & 1023;
    halves[i] = power === 31 ? rest ? NaN : sign * Infinity : sign * (power ? 2 ** (power - 15) * (1 + rest / 1024) : 2 ** -14 * rest / 1024);
  }
  return halves;
}
/** three.js 의 `toHalfFloat` 과 같다: 65,504 로 막고, 나머지 자리는 버린다. */
export function toHalf(value) {
  wide[0] = Math.max(-65504, Math.min(65504, value));
  const f = bits[0], sign = f >> 16 & 0x8000, power = (f >> 23 & 255) - 127;
  if (power < -24) return sign;
  if (power < -14) return sign | (1024 >> -power - 14) + ((f & 0x7fffff) >> -power - 1);
  return sign | power + 15 << 10 | (f & 0x7fffff) >> 13;
}

/** 넘겨받은 묶음의 구간에서 이 건물의 삼각형만 풀어 건물 원점의 삼각형 목록으로 만든다. `soup(cutOut(...))` 의 결과와 값이 같다. */
export function modelSoup({ first, count, index, attributes, shift }) {
  let corners = 0;
  const kept = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] - first;
    if (a < 0 || a >= count || a === index[i + 1] - first) continue;
    kept[corners++] = a; kept[corners++] = index[i + 1] - first; kept[corners++] = index[i + 2] - first;
  }
  const out = { count: corners, uv: new Float32Array(corners * 2) }, table = halfValues();
  for (const { name, array, size: width, normalized, half, slotScale, colorGamma } of attributes) {
    const size = name === 'lift' ? 1 : fields[seat(name)];
    if (!size) continue;
    const full = normalized && !half ? array instanceof Int8Array ? 127 : 255 : 1, into = out[seat(name)] = new Float32Array(corners * size);
    for (let i = 0, to = 0; i < corners; i++, to += size) {
      const from = kept[i] * width;
      if (half) for (let c = 0; c < size; c++) into[to + c] = table[array[from + c]];
      else if (full !== 1) for (let c = 0; c < size; c++) into[to + c] = Math.max(-1, array[from + c] / full);
      else if (colorGamma) for (let c = 0; c < size; c++) into[to + c] = Math.sqrt(Math.min(1, Math.max(0, array[from + c] / colorGamma)));
      else if (slotScale) for (let c = 0; c < size; c++) into[to + c] = Math.min(1, Math.max(0, array[from + c] / slotScale[c]));
      else if (name === 'position') { into[to] = array[from] + shift[0]; into[to + 1] = array[from + 1] + shift[1]; into[to + 2] = array[from + 2] + shift[2]; }
      else for (let c = 0; c < size; c++) into[to + c] = array[from + c];
    }
  }
  release(kept);
  return out;
}

let work;
/** 다 자른 것을 적는 자리. 모자라면 늘린다. */
function writer(bytes) {
  let buffer = new ArrayBuffer(bytes), at = 0;
  return {
    /** 바이트 `size` 만큼의 자리. 4바이트에 맞춘다. */
    take(size) {
      if (at + size > buffer.byteLength) { const more = new ArrayBuffer(Math.ceil((at + size) * 1.25 / 4) * 4), old = new Uint8Array(buffer, 0, at); new Uint8Array(more).set(old); release(old); buffer = more; }
      const from = at;
      at += Math.ceil(size / 4) * 4;
      return from;
    },
    get buffer() { return buffer; },
    done() {
      if (at >= buffer.byteLength * .8) return buffer;
      const kept = buffer.slice(0, at);
      release({ buffer });
      return kept;
    },
  };
}
/** 자른 삼각형 목록 하나를 칸의 형식으로 적는다. 좌표는 층의 바닥에서 잰다. */
function lay(out, piece, tier, part, foot, paint, names) {
  const { count, first } = piece, row = { tier, part, count, paint, at: {}, boxes: 0 };
  for (const name of names) {
    const size = fields[name], from = piece[name], base = first * size;
    if (name === 'normal') {
      const start = row.at[name] = out.take(count * 4), into = new Int8Array(out.buffer, start, count * 4);
      for (let i = 0; i < count; i++) { for (let c = 0; c < 3; c++) into[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, from[base + i * 3 + c])) * 127); into[i * 4 + 3] = 0; }
      continue;
    }
    if (name === 'color') {
      if (paint === 4) {
        const start = row.at[name] = out.take(count * 8), into = new Uint16Array(out.buffer, start, count * 4);
        for (let i = 0; i < count; i++) { for (let c = 0; c < 3; c++) into[i * 4 + c] = toHalf(from[base + i * 3 + c]); into[i * 4 + 3] = 0x3c00; }
      } else {
        const start = row.at[name] = out.take(count * 4), into = new Uint8Array(out.buffer, start, count * 4);
        for (let i = 0; i < count; i++) { for (let c = 0; c < 3; c++) into[i * 4 + c] = Math.max(0, Math.min(255, Math.round(from[base + i * 3 + c] * 255))); into[i * 4 + 3] = 255; }
      }
      continue;
    }
    if (name === 'finish') {
      const start = row.at[name] = out.take(count * 8), into = new Uint16Array(out.buffer, start, count * 4);
      for (let i = 0; i < count; i++) { for (let c = 0; c < 3; c++) into[i * 4 + c] = toHalf(from[base + i * 3 + c]); into[i * 4 + 3] = 0x3c00; }
      continue;
    }
    if (name === 'skin' || name === 'rim') {
      const start = row.at[name] = out.take(count * size * 2), into = new Uint16Array(out.buffer, start, count * size);
      for (let i = 0; i < count * size; i++) into[i] = toHalf(from[base + i]);
      continue;
    }
    if (name === 'tint' || name === 'trim') {
      const start = row.at[name] = out.take(count * 4), into = new Uint8Array(out.buffer, start, count * 4);
      into.set(from.subarray(base, base + count * 4));
      continue;
    }
    const start = row.at[name] = out.take(count * size * 4), into = new Float32Array(out.buffer, start, count * size);
    into.set(from.subarray(base, base + count * size));
    if (name === 'position' && foot) for (let i = 1; i < into.length; i += 3) into[i] = from[base + i] - foot;
  }
  if (piece.lift || foot) {
    const start = row.at.lift = out.take(count * 2), into = new Uint16Array(out.buffer, start, count), src = piece.lift, step = foot || 0;
    for (let i = 0; i < count; i++) {
      const val = (src ? src[first + i] : 0) - step;
      into[i] = val ? toHalf(val) : 0;
    }
  }
  const blocks = Math.ceil(count / boxStep), start = row.boxes = out.take(blocks * 24), boxes = new Float32Array(out.buffer, start, blocks * 6), at = new Float32Array(out.buffer, row.at.position, count * 3);
  for (let block = 0; block < blocks; block++) {
    let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
    for (let i = block * boxStep * 3, end = Math.min(count, (block + 1) * boxStep) * 3; i < end; i += 3) {
      const x = at[i], y = at[i + 1], z = at[i + 2];
      if (x < a) a = x; if (x > d) d = x;
      if (y < b) b = y; if (y > e) e = y;
      if (z < c) c = z; if (z > f) f = z;
    }
    boxes.set([a, b, c, d, e, f], block * 6);
  }
  return row;
}

/** `job`: 층을 나눌 높이 `h`, 층고 `floor`, 높은 건물인지 `tall`, 맞은 방향 `push`, 재질마다의 부품 `parts`.
 * 모형이 `h` 보다 높으면 높이를 모형에 맞춘다. 층마다 자른 조각 `rows` 와, 그 값이 모두 든 `buffer` 하나를 돌려준다. */
export function cutJob({ h, floor, tall, push, parts }) {
  // 한 번에 담기지 않으면 clipEach 가 구간을 나눈다. 나누는 자리는 화면이 자를 때와 같다: 온전한 삼각형 16,384개와 걸친 꼭짓점 8,192개.
  work ??= soupWork(16384 * 3 + 8192, 64);
  clipRoom();
  const models = parts.map(modelSoup);
  for (const { position } of models) for (let i = 1; i < position.length; i += 3) if (position[i] > h) h = position[i];
  if (h > 16) tall = true;
  const total = models.reduce((sum, { count }) => sum + count, 0), out = writer(Math.ceil(total * 1.25) * 56 + 4096), rows = [];
  const names = models.map(model => Object.keys(fields).filter(name => model[name]));
  const levels = markLevels(h, floor), sides = halvesOf(tall, push[0], push[1]);
  let tier = 0;
  for (let t = 0; t + 1 < levels.length; t++) for (const half of sides) {
    const low = levels[t], foot = low === -Infinity ? 0 : low, planes = planesOf(low, levels[t + 1], half);
    for (let i = 0; i < models.length; i++) clipEach(models[i], planes, work, piece => { if (piece.count) rows.push(lay(out, piece, tier, i, foot, parts[i].paint, names[i])); });
    tier++;
  }
  for (const model of models) for (const name in model) if (name !== 'count') release(model[name]);
  return { h, tall, tiers: tier, rows, buffer: out.done() };
}

/** 로딩에서 코드를 데울 때 자르는 상자. 부품 모형과 벽 모형의 속성을 하나씩 갖는다. */
export function warmJob() {
  const side = 60, count = (side + 1) ** 2, position = new Float32Array(count * 3), index = new Uint32Array(side * side * 6);
  for (let i = 0; i < count; i++) { position[i * 3] = i % (side + 1) / 2; position[i * 3 + 1] = Math.floor(i / (side + 1)); }
  for (let i = 0, to = 0; i < side * side; i++) { const a = i + Math.floor(i / side), b = a + side + 1; for (const v of [a, a + 1, b, b, a + 1, b + 1]) index[to++] = v; }
  const shared = [{ name: 'position', array: position, size: 3 }, { name: 'normal', array: new Int8Array(count * 4).fill(64), size: 4, normalized: true }, { name: 'uv', array: new Float32Array(count * 2), size: 2 }];
  const part = (paint, ...more) => ({ first: 0, count, index, shift: [-15, 0, 0], paint, attributes: [...shared, ...more] });
  return { h: 60, floor: 3.3, tall: true, push: [1, 0], parts: [
    part(4, { name: 'color', array: new Uint16Array(count * 4).fill(0x3800), size: 4, half: true }, { name: 'finish', array: new Uint16Array(count * 4).fill(0x3800), size: 4, half: true }),
    part(4, { name: 'color', array: new Uint8Array(count * 4).fill(128), size: 4, normalized: true }, { name: 'slot', array: new Uint8Array(count * 4), size: 4, normalized: true }),
  ] };
}
