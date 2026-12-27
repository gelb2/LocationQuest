// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 버퍼만 흉내 낸 GPU. 배열을 GPU에만 두는 시험이 함께 쓴다.

/** three의 버퍼 올리기와 같은 순서로 부르는 작은 GPU. */
export function smallGpu() {
  const kept = new Map(), bound = {}, sent = new Map();
  const bytes = array => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  const gl = { ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, COPY_READ_BUFFER: 3, COPY_WRITE_BUFFER: 4, ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, getParameter: target => bound[target], bindBuffer(target, buffer) { bound[target] = buffer; },
    getBufferSubData(target, from, into, at = 0, count = into.length - at) { const { BYTES_PER_ELEMENT: wide } = into; bytes(into).set(bytes(kept.get(bound[target])).subarray(from, from + count * wide), at * wide); },
    createBuffer: () => ({}), deleteBuffer(buffer) { kept.delete(buffer); },
    bufferData(target, size) { kept.set(bound[target], new Uint8Array(size)); },
    bufferSubData(target, to, from, at, count) { bytes(kept.get(bound[target])).set(from.subarray(at, at + count), to); },
    copyBufferSubData(source, target, from, to, size) { bytes(kept.get(bound[target])).set(bytes(kept.get(bound[source])).subarray(from, from + size), to); } };
  const draw = (attribute, target = gl.ARRAY_BUFFER) => {
    const at = sent.get(attribute);
    if (at?.version === attribute.version) return;
    const { array } = attribute, buffer = at?.buffer ?? {};
    gl.bindBuffer(target, buffer);
    kept.set(buffer, array.slice());
    attribute.onUploadCallback();
    sent.set(attribute, { buffer, version: attribute.version });
  };
  return { gl, draw, kept };
}

/** 색인 버퍼의 종류, 읽기용 버퍼, 표시(fence)까지 따지는 GPU. `finish()` 를 부르기 전에는 시킨 일이 끝나지 않는다. */
export function strictGpu() {
  const gpu = smallGpu(), { gl } = gpu, kinds = new Map(), uses = new Map(), bound = {}, stalls = [], syncs = new Set(), { bindBuffer, bufferData, copyBufferSubData, getBufferSubData, deleteBuffer } = gl;
  let vao = 'drawing', done = 0, now = 0;
  Object.assign(gl, { STREAM_READ: 10, STATIC_COPY: 11, SYNC_GPU_COMMANDS_COMPLETE: 12, SYNC_STATUS: 13, SIGNALED: 14, UNSIGNALED: 15, VERTEX_ARRAY_BINDING: 16,
    getParameter: target => target === 16 ? vao : bound[target], bindVertexArray(next) { vao = next; },
    bindBuffer(target, buffer) {
      if (target === gl.ELEMENT_ARRAY_BUFFER && vao === 'drawing' && gpu.watching) throw new Error('그리던 정점 연결의 색인이 바뀐다');
      if (buffer && target <= 2 && !kinds.has(buffer)) kinds.set(buffer, target);
      bound[target] = buffer; bindBuffer.call(gl, target, buffer);
    },
    bufferData(target, size, use) { uses.set(bound[target], use); bufferData.call(gl, target, size); },
    copyBufferSubData(source, target, ...rest) {
      if ((kinds.get(bound[source]) === 2) !== (kinds.get(bound[target]) === 2)) throw new Error('색인 버퍼와 다른 버퍼를 섞어 옮긴다');
      copyBufferSubData.call(gl, source, target, ...rest);
    },
    getBufferSubData(target, ...rest) { if (uses.get(bound[target]) !== gl.STREAM_READ || !done) stalls.push(bound[target]); getBufferSubData.call(gl, target, ...rest); },
    fenceSync() { const sync = { at: ++now }; syncs.add(sync); return sync; }, deleteSync: sync => syncs.delete(sync),
    getSyncParameter: sync => sync.at <= done ? gl.SIGNALED : gl.UNSIGNALED, deleteBuffer });
  return Object.assign(gpu, { stalls, syncs, finish() { done = now; } });
}
