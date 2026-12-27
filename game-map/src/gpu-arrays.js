// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 휴대폰 전투는 자를 도형의 배열도 GPU에 올린 뒤 놓는다. 무너질 때 읽는 순간 GPU에서 되읽고, 한동안 쓰지 않으면 다시 놓는다.
import { mapBuffers } from './mapped/buffer-pool.js';

/** 페이지에 지금 있는 배열. 놓은 배열은 되읽지 않는다. */
export const onPage = attribute => attribute?.resting ? null : attribute?.array;
/** 읽을 수 있는지. 놓은 배열은 읽는 순간 돌아온다. */
export const readable = attribute => Boolean(attribute && (attribute.resting || attribute.array));

/** 배열을 다시 놓기까지 `settle` 을 부른 횟수. 1초에 한 번 부른다. */
const idle = 12;
/** GPU 버퍼를 지울 때 이만큼씩 덮어쓰는 0. */
const nothing = new Uint8Array(65536);

/** 배열의 `from` 부터 `count` 개를 0으로 지운다. `kept` 면 지우기 전 값으로 되돌리는 함수를 준다.
 * 놓은 배열은 되읽지 않고 GPU 안에서 지운다. 되읽으면 페이지가 GPU에 밀린 장을 다 기다린다. */
export function blank(attribute, from, count, kept) {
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

export function gpuArrays(gl) {
  const awake = new Set();
  let tick = 0, reads = 0, readBytes = 0, open;

  /** 옮기기를 부탁한 것들이 GPU에서 끝났는지. 같은 때 부탁한 것은 표시(fence) 하나를 함께 쓰고, 표시는 다시 물을 때 세운다. */
  function passed(mark) {
    if (mark.done) return true;
    if (mark === open) open = undefined;
    mark.sync ??= gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (gl.getSyncParameter(mark.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(mark.sync);
    return mark.done = true;
  }

  /** WebGL은 색인 버퍼를 색인 버퍼로만 옮긴다. 새 버퍼를 색인 자리에 한 번 걸어 종류를 정하고, 지금 걸린 정점 연결은 그대로 돌려놓는다. */
  function nameIndex(spare) {
    const drawing = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, spare);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindVertexArray(drawing);
  }

  /** `attribute` 는 아직 GPU에 올리지 않은 것이다. 올린 뒤 고친 배열은 그 고친 것이 다시 올라가기 전에는 놓지 않는다. */
  function keep(attribute, isIndex) {
    const { array: { constructor: Type, length } } = attribute, spares = new Set(), asked = new Map();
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
        forget();
        buffer = null;
        awake.delete(entry);
        if (held) entry.letGo();
        attribute.resting = false;
      },
    };
    /** 버퍼의 `[from, from + count)` 이 달라지면 거기서 미리 옮겨 둔 것을 버린다. */
    function forget(from = 0, count = length) {
      for (const [key, each] of asked) if (each.from < from + count && from < each.from + each.count) { gl.deleteBuffer(each.spare); asked.delete(key); }
    }
    attribute.resting = false;
    Object.defineProperty(attribute, 'array', {
      configurable: true,
      enumerable: true,
      get() {
        used = tick;
        if (held || !buffer) return held;
        forget();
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
      const some = new Type(count), key = from + ':' + count, ready = asked.get(key);
      gl.bindBuffer(gl.COPY_READ_BUFFER, ready ? ready.spare : buffer);
      gl.getBufferSubData(gl.COPY_READ_BUFFER, ready ? 0 : from * Type.BYTES_PER_ELEMENT, some);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      if (ready) { gl.deleteBuffer(ready.spare); asked.delete(key); }
      reads++;
      readBytes += some.byteLength;
      return some;
    };
    /** `read` 가 GPU를 기다리지 않고 그 구간을 줄 수 있으면 참. 처음 물을 때 읽기용 버퍼로 옮기기 시작하고, 몇 장 뒤 다 옮겨지면 참이 된다.
     * 그리는 버퍼를 바로 되읽으면 페이지가 GPU에 밀린 장을 다 기다린다. */
    attribute.ahead = (from, count) => {
      if (held || !buffer) return true;
      const key = from + ':' + count, known = asked.get(key);
      if (known) return passed(known.mark);
      const spare = gl.createBuffer(), { BYTES_PER_ELEMENT: wide } = Type;
      open ??= { sync: undefined, done: false };
      asked.set(key, { spare, from, count, mark: open });
      if (isIndex) nameIndex(spare);
      gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, spare);
      gl.bufferData(gl.COPY_WRITE_BUFFER, count * wide, gl.STREAM_READ);
      gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, from * wide, 0, count * wide);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      return false;
    };
    /** 놓은 배열의 일부를 GPU 안에서 지운다. `kept` 면 지우기 전 값을 작은 버퍼로 옮겨 두고 되돌리는 함수를 준다. */
    attribute.blank = (from, count, kept) => {
      const at = from * Type.BYTES_PER_ELEMENT, size = count * Type.BYTES_PER_ELEMENT;
      let spare;
      forget(from, count);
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
        forget(from, count);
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
