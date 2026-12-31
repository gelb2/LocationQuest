// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 전투는 자를 도형의 배열도 GPU에 올린 뒤 놓는다. 무너질 때 읽는 순간 GPU에서 되읽고, 한동안 쓰지 않으면 다시 놓는다.
import { mapBuffers } from './mapped/buffer-pool.js';

const heldArray = Symbol('heldArray');
/** 페이지에 지금 있는 배열. 놓은 배열은 되읽지 않는다. */
export const onPage = attribute => attribute?.resting ? null : attribute?.array;
/** 페이지에 남은 바이트. 계측은 배열을 사용한 시각을 바꾸지 않는다. */
export function pageBytes(attribute) {
  const peek = attribute?.[heldArray];
  return (peek ? peek() : onPage(attribute))?.byteLength ?? 0;
}
/** 읽을 수 있는지. 놓은 배열은 읽는 순간 돌아온다. */
export const readable = attribute => Boolean(attribute && (attribute.resting || attribute.array));

/** 배열을 다시 놓기까지 `settle` 을 부른 횟수. 1초에 한 번 부른다. */
const idle = 12;
/** GPU 버퍼를 지울 때 이만큼씩 덮어쓰는 0. */
const nothing = new Uint8Array(65536);

/** 배열의 `from` 부터 `count` 개를 0으로 지운다. `kept` 면 지우기 전 값으로 되돌리는 함수를 준다.
 * 지우고 되돌린 것을 `attribute.onBlank(from, count, 지웠는지)` 로 알린다. 같은 물건을 먼 상자로도 세우는 쪽(detail-range/boards.js)이 듣는다. */
export function blank(attribute, from, count, kept) {
  const back = wipe(attribute, from, count, kept);
  attribute.onBlank?.(from, count, true);
  return back && attribute.onBlank ? () => { back(); attribute.onBlank(from, count, false); } : back;
}
/** 놓은 배열은 되읽지 않고 GPU 안에서 지운다. 되읽으면 페이지가 GPU에 밀린 장을 다 기다린다. */
function wipe(attribute, from, count, kept) {
  if (attribute.resting) return attribute.blank(from, count, kept);
  const { array } = attribute;
  if (!array) return undefined;
  const was = kept ? array.slice(from, from + count) : undefined;
  array.fill(0, from, from + count);
  attribute.addUpdateRange(from, count);
  attribute.needsUpdate = true;
  return was && (() => {
    if (!readable(attribute)) return;
    attribute.array.set(was, from);
    attribute.addUpdateRange(from, count);
    attribute.needsUpdate = true;
  });
}

/** 한 속성이 한 번에 올리는 구간의 수. */
const ranges = 64;
/** 여러 칸이 구간을 나눠 쓰는 속성에서, 바뀐 구간 `[start, start + count)` 를 올릴 목록에 더한다. three.js 는 올린 뒤에 목록을 비운다. 구간의 객체는 속성마다 돌려 쓴다. */
export function touch(attribute, start, count) {
  const { updateRanges: list } = attribute, last = list[list.length - 1];
  attribute.needsUpdate = true;
  if (last?.start === start) { last.count = Math.max(last.count, count); return; }
  if (list.length < ranges) {
    const range = (attribute.touched ??= [])[list.length] ??= { start: 0, count: 0 };
    range.start = start; range.count = count;
    list.push(range);
    return;
  }
  // 한 장에 이만큼 바뀌면 처음부터 끝까지를 한 번에 올린다.
  let low = start, high = start + count;
  for (let i = 0; i < list.length; i++) { low = Math.min(low, list[i].start); high = Math.max(high, list[i].start + list[i].count); }
  list.length = 1;
  list[0].start = low; list[0].count = high - low;
}

export function gpuArrays(gl) {
  const awake = new Set();
  let tick = 0, reads = 0, readBytes = 0;

  /** `attribute` 는 아직 GPU에 올리지 않은 것이다. 올린 뒤 고친 배열은 그 고친 것이 다시 올라가기 전에는 놓지 않는다. */
  function keep(attribute, isIndex) {
    const { array: { constructor: Type, length } } = attribute, spares = new Set();
    let held = attribute.array, buffer = null, sent = -1, used = 0;
    const entry = {
      bytes: held.byteLength,
      rest() {
        if (sent !== attribute.version || tick - used < idle) return false;
        entry.letGo();
        return true;
      },
      letGo() {
        mapBuffers.recycle(held);
        held = null;
        attribute.resting = Boolean(buffer);
      },
      close() {
        for (const spare of spares) gl.deleteBuffer(spare);
        spares.clear();
        buffer = null;
        awake.delete(entry);
        if (held) entry.letGo();
        attribute.resting = false;
      },
    };
    attribute.resting = false;
    attribute[heldArray] = () => held;
    Object.defineProperty(attribute, 'array', {
      configurable: true,
      enumerable: true,
      get() {
        used = tick;
        if (held || !buffer) return held;
        held = mapBuffers.array(Type, length);
        gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
        gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, held);
        gl.bindBuffer(gl.COPY_READ_BUFFER, null);
        attribute.resting = false;
        awake.add(entry);
        reads++;
        readBytes += held.byteLength;
        return held;
      },
      set(value) { held = value; },
    });
    /** 배열의 일부. 놓은 배열은 통째로 되읽지 않고 그 구간만 되읽는다. */
    attribute.read = (from, count) => {
      if (held || !buffer) return held.subarray(from, from + count);
      const some = new Type(count);
      gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, from * Type.BYTES_PER_ELEMENT, some);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      reads++;
      readBytes += some.byteLength;
      return some;
    };
    /** 놓은 배열의 일부를 GPU 안에서 지운다. `kept` 면 지우기 전 값을 작은 버퍼로 옮겨 두고 되돌리는 함수를 준다. */
    attribute.blank = (from, count, kept) => {
      const at = from * Type.BYTES_PER_ELEMENT, size = count * Type.BYTES_PER_ELEMENT;
      let spare;
      gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
      if (kept) {
        spares.add(spare = gl.createBuffer());
        gl.bindBuffer(gl.COPY_WRITE_BUFFER, spare);
        gl.bufferData(gl.COPY_WRITE_BUFFER, size, gl.STATIC_COPY);
        gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, at, 0, size);
        gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
      }
      for (let done = 0; done < size; done += nothing.length) gl.bufferSubData(gl.COPY_READ_BUFFER, at + done, nothing, 0, Math.min(nothing.length, size - done));
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      return spare && (() => {
        if (!spares.delete(spare)) return;
        gl.bindBuffer(gl.COPY_READ_BUFFER, spare);
        if (held) {
          // 그사이 되읽은 배열이 있으면 거기에도 적어, 다음에 올릴 때 지운 값이 다시 올라가지 않게 한다.
          gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, held, from, count);
          attribute.addUpdateRange(from, count);
          attribute.needsUpdate = true;
        } else {
          gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer);
          gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, at, size);
          gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
        }
        gl.bindBuffer(gl.COPY_READ_BUFFER, null);
        gl.deleteBuffer(spare);
      });
    };
    attribute.onUpload(() => {
      sent = attribute.version;
      if (buffer) return;
      buffer = gl.getParameter(isIndex ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING);
      entry.letGo();
    });
    return entry;
  }

  return {
    /** `geometry` 의 `attribute` 를 올린 뒤 놓게 한다. 도형을 버리면 빌린 배열도 돌려준다. */
    keep(geometry, attribute) {
      if (!attribute?.array || 'resting' in attribute || attribute.isInstancedBufferAttribute || attribute.isInterleavedBufferAttribute) return;
      const entry = keep(attribute, attribute === geometry.index);
      geometry.addEventListener('dispose', entry.close);
    },
    /** 다 쓴 배열을 놓는다. */
    settle() {
      tick++;
      for (const entry of awake) if (entry.rest()) awake.delete(entry);
    },
    counts() {
      let bytes = 0;
      for (const entry of awake) bytes += entry.bytes;
      return { awake: awake.size, bytes, reads, readBytes };
    },
  };
}
