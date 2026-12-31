// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 절단 조각의 속성을 GPU 에만 둔다. 조각의 종류마다 버퍼 하나를 두고, 칸은 그 안의 정해진 구간을 쓴다. 채울 때는 형식마다 하나인 작업 배열에 적어 그 구간만 올린다.
// 배열을 따로 들면 1,164칸이 GPU 와 같은 63MB를 페이지에 한 벌 더 쥔다.
import { GLBufferAttribute } from 'three';

/** `longest` 는 가장 큰 칸의 꼭짓점 수. */
export function cutBuffers(gl, longest) {
  const benches = new Map(), held = [];
  const types = new Map([[Float32Array, gl.FLOAT], [Uint8Array, gl.UNSIGNED_BYTE], [Int8Array, gl.BYTE], [Uint16Array, gl.HALF_FLOAT]]);
  let open = true;
  // 연결이 끊기면 버퍼도 함께 사라진다. 참조가 남으면 닫은 지도의 연결을 붙잡는다. 다음 전투는 새 연결에서 새로 만든다.
  function release(lost) {
    if (!open) return;
    open = false;
    gl.canvas?.removeEventListener('webglcontextlost', onLost);
    for (const attribute of held) {
      if (!lost && attribute.buffer) gl.deleteBuffer(attribute.buffer);
      attribute.buffer = null;
    }
    held.length = 0;
    benches.clear();
    gl = null;
  }
  function onLost() { release(true); }
  gl.canvas?.addEventListener('webglcontextlost', onLost, { once: true });
  return {
    dispose() { if (open) release(gl.isContextLost?.()); },
    /** 이 연결에서 만든 칸을 그대로 쓸 수 있는지. */
    fits: context => open && context === gl,
    /** 꼭짓점 `room` 개의 자리. `blank` 는 채우지 않는 성분이 가질 값이다(색의 네 번째 성분). */
    attribute(Type, size, room, normalized = false, blank = 0) {
      const key = `${Type.name}:${size}:${blank}`;
      let bench = benches.get(key);
      if (!bench) benches.set(key, bench = new Type(longest * size).fill(blank));
      const buffer = gl.createBuffer(), bytes = Type.BYTES_PER_ELEMENT;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, room * size * bytes, gl.STATIC_DRAW);
      const attribute = new GLBufferAttribute(buffer, types.get(Type), size, bytes, room, normalized);
      attribute.bench = bench;
      held.push(attribute);
      return attribute;
    },
    /** 바뀌지 않는 번호표(Uint16). 한 번 올리고 배열은 놓는다. */
    numbers(array) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      const attribute = new GLBufferAttribute(buffer, gl.UNSIGNED_SHORT, 1, array.BYTES_PER_ELEMENT, array.length);
      held.push(attribute);
      return attribute;
    },
    /** 작업 배열의 앞 `length` 개를 버퍼의 `at` 번째 값부터 올린다. */
    send(attribute, length, at = 0) {
      if (!open) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, attribute.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, at * attribute.elementSize, attribute.bench, 0, length);
    },
    /** 이미 칸의 형식으로 적힌 `bytes` 의 `from` 부터 `size` 바이트를 버퍼의 `at` 번째 값부터 그대로 올린다. */
    place(attribute, bytes, from, size, at = 0) {
      if (!open) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, attribute.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, at * attribute.elementSize, bytes, from, size);
    },
  };
}
