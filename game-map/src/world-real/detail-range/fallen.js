// 정본: [묶음과 단계](../../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
// 무너져 지운 장식의 삼각형을 칸의 색인 뒤로 보내고, 칸이 보내는 길이를 줄인다. 되돌리면 색인과 길이도 처음과 같다.
import { onPage, touch } from '../../gpu-arrays.js';
import { steps } from '../span-ranks.js';

/** 묶음 하나에 담는 삼각형의 수. 길이를 16비트로 적는다. */
const longest = 65535;
/** 칸 하나를 다시 늘어놓는 자리. 칸을 나눌 때 가장 큰 칸에 맞추고 모든 메시가 함께 쓴다. */
let scratch16 = new Uint16Array(0), scratch32 = new Uint32Array(0);

/** 칸마다 원본에서 이어지고 단계가 같은 삼각형을 한 묶음으로 센다. `runs` 를 주면 첫 삼각형, 개수, 단계를 적는다. */
function layRuns({ start, whole, first, low, high }, sorted, kept, runs) {
  let n = 0;
  for (let i = 0; i < whole.length; i++) {
    first[i] = n;
    low[i] = kept.length;
    for (let at = start[i], end = at + whole[i], last = -2, level = -1, size = 0; at < end; at += 3) {
      const t = sorted[at] / 3;
      if (t !== last + 1 || kept[t] !== level || size === longest) {
        level = kept[t]; size = 0;
        if (runs) { runs.from[n] = t; runs.level[n] = level; }
        n++;
      }
      size++; last = t;
      if (runs) runs.size[n - 1] = size;
      if (t < low[i]) low[i] = t;
      if (t >= high[i]) high[i] = t + 1;
    }
  }
  return first[whole.length] = n;
}

/** 칸 `i` 에서 삼각형 `[a, b)` 의 상태를 바꾼다. 칸 안의 차례로 처음과 마지막에 바뀐 자리를 `state` 에 적고, 바뀐 것이 있는지 답한다. */
function flip(state, i, a, b, gone) {
  const { cells: { first }, runs, dead, bits } = state;
  state.head = -1;
  for (let r = first[i], order = 0; r < first[i + 1]; r++) {
    const from = runs.from[r], size = runs.size[r];
    for (let t = Math.max(from, a), end = Math.min(from + size, b); t < end; t++) {
      const bit = 1 << (t & 31);
      if (Boolean(bits[t >> 5] & bit) === gone) continue;
      bits[t >> 5] ^= bit;
      dead[i] += gone ? 1 : -1;
      state.tail = order + t - from;
      if (state.head < 0) state.head = state.tail;
    }
    order += size;
  }
  return state.head >= 0;
}

/** 칸 `i` 의 남은 삼각형을 원래 차례로 앞에, 지운 것을 뒤에 늘어놓고 단계마다의 길이를 고친다. 자리가 바뀐 구간만 보낸다. */
function lay(state, i) {
  const { cells: { start, whole, first }, runs, dead, bits, sizes, joined, head, tail, triVerts, u16 } = state, all = whole[i] / 3, end = first[i + 1], scratch = u16 ? scratch16 : scratch32;
  let alive = 0, fallen = all - dead[i], order = 0, level = steps - 1, low = 0, still = 0;
  for (let r = first[i]; r < end; r++) {
    for (; level > runs.level[r]; level--) sizes[i * steps + level] = alive * 3;
    for (let t = runs.from[r], to = t + runs.size[r]; t < to; t++, order++) {
      if (order === head) low = alive;
      const gone = bits[t >> 5] >> (t & 31) & 1, at = (gone ? fallen++ : alive++) * 3;
      if (gone && order > tail) still++;
      if (triVerts) { const k = t * 3; scratch[at] = triVerts[k]; scratch[at + 1] = triVerts[k + 1]; scratch[at + 2] = triVerts[k + 2]; }
      else { scratch[at] = t * 3; scratch[at + 1] = t * 3 + 1; scratch[at + 2] = t * 3 + 2; }
    }
  }
  // 한 명령으로 여러 구간을 보내지 못하는 기기에서는, 이웃 칸과 이어 붙던 단계의 길이를 그대로 둔다. 줄이면 명령이 둘로 갈린다. 뒤에 남는 것은 넓이가 없는 삼각형이다.
  for (; level >= 0; level--) sizes[i * steps + level] = joined ? whole[i] : alive * 3;
  send(state, start[i], low * 3, (all - still) * 3);
}

/** `scratch` 의 `[low, high)` 를 색인의 `start` 칸에 적는다. 페이지에서 놓은 색인은 GPU의 버퍼에 바로 적는다. */
function send({ index, gl, buffer, u16 }, start, low, high) {
  // WebGL2의 bufferSubData는 길이 0을 배열의 끝까지로 읽는다.
  if (high <= low) return;
  const scratch = u16 ? scratch16 : scratch32, array = onPage(index);
  if (array) {
    for (let i = low; i < high; i++) array[start + i] = scratch[i];
    touch(index, start + low, high - low);
    return;
  }
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer);
  gl.bufferSubData(gl.COPY_WRITE_BUFFER, (start + low) * scratch.BYTES_PER_ELEMENT, scratch, low, high - low);
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
}

/** 좌표의 `[from, from + count)` 를 지웠거나 되돌렸다는 알림을 받는다. 세 꼭짓점이 모두 든 삼각형만 센다. */
function hear(state, from, count, gone) {
  let a, b;
  if (state.triVerts) {
    const owners = state.owners, vFrom = Math.ceil(from / 3), vTo = Math.floor((from + count) / 3);
    let lo = 0, hi = owners.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (owners[mid][1] + owners[mid][2] <= vFrom) lo = mid + 1;
      else hi = mid;
    }
    if (lo < owners.length && owners[lo][1] === vFrom && owners[lo][2] === vTo - vFrom) { a = owners[lo][3]; b = owners[lo][4]; }
    else {
      a = Infinity; b = -1;
      for (let i = lo; i < owners.length; i++) {
        const [, start, len, triFrom, triTo] = owners[i];
        if (start >= vTo) break;
        if (start >= vFrom && start + len <= vTo) { if (triFrom < a) a = triFrom; if (triTo > b) b = triTo; }
      }
      if (!(a < b)) return;
    }
  } else { a = Math.ceil(from / 9); b = Math.floor((from + count) / 9); }
  const { low, high, whole } = state.cells, able = onPage(state.index) || state.buffer;
  for (let i = 0; i < whole.length; i++) if (low[i] < b && high[i] > a && flip(state, i, a, b, gone)) {
    if (able) lay(state, i);
    // 색인을 고칠 길이 없으면 칸을 통째로 보낸다. 지운 삼각형은 넓이가 없고, 되돌린 것은 빠지지 않는다.
    else state.sizes.fill(whole[i], i * steps, (i + 1) * steps);
  }
}

/** 구간을 보내는 쪽(part-spans.js 의 spanSender)이 제 그래픽 연결을 준다. 그전에 지운 칸은 길이를 이 연결에 맞춰 다시 적는다. */
function connect(state, gl, multi) {
  state.gl = gl;
  if (!multi) return;
  state.joined = false;
  if (!onPage(state.index)) return;
  const { cells: { whole }, dead } = state;
  for (let i = 0; i < whole.length; i++) if (dead[i]) { state.head = 0; state.tail = whole[i]; lay(state, i); }
}

/** 색인 없는 장식을 칸으로 나눈 `packed` 가 지운 좌표를 따라가게 한다. `kept` 는 삼각형마다의 단계다.
 * 쓰는 배열은 여기서 모두 잡고, 지우고 되돌릴 때는 새로 잡지 않는다. 그래픽 연결은 `spans.connect` 로 한 번만 받고, 받기 전에는 페이지의 색인을 고친다. */
export function followFallen(packed, kept, weld, rawSorted) {
  const { index, attributes: { position }, userData: { spans } } = packed, { count, start, sizes } = spans, u16 = index.array instanceof Uint16Array;
  const cells = { start, whole: new Uint32Array(count), first: new Uint32Array(count + 1), low: new Uint32Array(count), high: new Uint32Array(count) };
  let widest = 0;
  for (let i = 0; i < count; i++) widest = Math.max(widest, cells.whole[i] = sizes[i * steps]);
  if (u16) { if (scratch16.length < widest) scratch16 = new Uint16Array(widest); }
  else if (scratch32.length < widest) scratch32 = new Uint32Array(widest);
  const source = rawSorted ?? index.array, many = layRuns(cells, source, kept), runs = { from: new Uint32Array(many), size: new Uint16Array(many), level: new Uint8Array(many) };
  layRuns(cells, source, kept, runs);
  let state = { cells, runs, sizes, index, u16, gl: null, buffer: null, joined: true, dead: new Uint32Array(count), bits: new Int32Array(Math.ceil(kept.length / 32)), head: -1, tail: -1,
    ...weld && { triVerts: weld.cornerToVert.slice(), owners: weld.owners } };
  // 색인을 올린 직후, 페이지의 배열을 놓기 전에 불린다(webgl-resources.js 의 dropArray).
  index.landed = () => { if (state?.gl && !state.buffer) state.buffer = state.gl.getParameter(state.gl.ELEMENT_ARRAY_BUFFER_BINDING); };
  spans.connect = (gl, multi) => { spans.connect = undefined; connect(state, gl, multi); };
  const before = position.onBlank;
  position.onBlank = (from, size, gone) => {
    before?.call(position, from, size, gone);
    if (state) hear(state, from, size, gone);
  };
  // 닫힌 조각을 늦게 되돌려도 알림은 온다. 듣는 함수는 남기고 그래픽 연결, 버퍼, 배열을 놓는다.
  packed.addEventListener('dispose', () => { state = null; index.landed = spans.connect = undefined; });
}
