// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 휴대폰 전투는 자를 도형의 배열도 GPU에 올린 뒤 놓는다. 무너질 때 읽는 순간 GPU에서 되읽고, 한동안 쓰지 않으면 다시 놓는다.
import { mapBuffers } from './mapped/buffer-pool.js';

/** 페이지에 지금 있는 배열. 놓은 배열은 되읽지 않는다. */
export const onPage = attribute => attribute?.resting ? null : attribute?.array;
/** 읽을 수 있는지. 놓은 배열은 읽는 순간 돌아온다. */
export const readable = attribute => Boolean(attribute && (attribute.resting || attribute.array));

/** 배열을 다시 놓기까지 `settle` 을 부른 횟수. 1초에 한 번 부른다. */
const idle = 12;

export function gpuArrays(gl) {
  const awake = new Set();
  let tick = 0, reads = 0, readBytes = 0;

  /** `attribute` 는 아직 GPU에 올리지 않은 것이다. 올린 뒤 고친 배열은 그 고친 것이 다시 올라가기 전에는 놓지 않는다. */
  function keep(attribute, isIndex) {
    const { array: { constructor: Type, length } } = attribute;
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
        buffer = null;
        awake.delete(entry);
        if (held) entry.letGo();
        attribute.resting = false;
      },
    };
    attribute.resting = false;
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
