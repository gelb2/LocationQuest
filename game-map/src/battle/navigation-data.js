export async function readRoads(response) {
  if (!response.ok) throw new Error('도로망을 읽지 못했습니다.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  // 운영 응답은 fetch가 gzip을 풀고, 정적 서버는 파일 그대로 보낸다.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return decodeRoads(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return decodeRoads(new Uint8Array(await new Response(stream).arrayBuffer()));
}

/** Coordinates and link indices use signed deltas. Water rings restart at their first point. */
export function encodeRoads({ grid, nodes, links, water }) {
  const bytes = [];
  function integer(value) {
    let n = (value << 1 ^ value >> 31) >>> 0;
    while (n > 127) { bytes.push(n & 127 | 128); n >>>= 7; }
    bytes.push(n);
  }
  function series(values, stride) {
    integer(values.length);
    for (let i = 0; i < values.length; i++) integer(values[i] - (values[i - stride] ?? 0));
  }
  grid.forEach(integer);
  series(nodes, 2); series(links, 3);
  integer(water.length);
  for (const ring of water) series(ring, 2);
  return Uint8Array.from(bytes);
}

export function decodeRoads(bytes) {
  let at = 0;
  function integer() {
    let n = 0;
    for (let shift = 0; shift < 35 && at < bytes.length; shift += 7) {
      const byte = bytes[at++];
      n |= (byte & 127) << shift;
      if (byte < 128) return n >>> 1 ^ -(n & 1);
    }
    throw new Error('도로망의 형식이 다릅니다.');
  }
  function count() {
    const n = integer();
    if (n < 0 || n > bytes.length - at) throw new Error('도로망의 길이가 다릅니다.');
    return n;
  }
  function series(stride) {
    const result = new Int32Array(count());
    for (let i = 0; i < result.length; i++) result[i] = integer() + (result[i - stride] ?? 0);
    return result;
  }
  const grid = [integer(), integer()], nodes = series(2), links = series(3), water = Array.from({ length: count() }, () => series(2));
  return { grid, nodes, links, water };
}
