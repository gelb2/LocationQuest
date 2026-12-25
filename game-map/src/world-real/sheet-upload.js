// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { DataTexture, RedFormat, RGFormat, Vector2 } from 'three';
import { paper } from './picture-size.js';

const stripBytes = 2e6, smallest = 1e6, nothing = { data: null, width: 1, height: 1 };

/** 조각마다 따로 그리는 큰 그림(지면 평면도와 그 가림 그림, 정류장 이름판, 도로 글씨)을 가로 띠로 나눠 GPU 에 올린다.
 * 한 장을 통째로 올리면 그 프레임이 수십 ms 멈춘다. 캔버스에 그린 글씨는 픽셀을 바로 꺼내 올린다.
 * Safari 는 캔버스를 다른 캔버스로 거쳐 올리면 띠 하나에 40ms 까지 멈춘다.
 * 조각의 길 평면도는 작업 스레드가 줄인 그림까지 배열로 보낸다. 그래픽 칩에 줄이게 하면 칩이 밀려 있을 때 한 장이 45ms 까지 멈춘다. */
export function sheetUploader(renderer) {
  const pixels = new DataTexture();
  const at = new Vector2(), begun = new WeakSet();

  /** 이미 올린 그림과 작은 그림은 뺀다. */
  function sheetsOf(root) {
    const found = new Set(), packed = new Set();
    root.traverse(({ material }) => {
      if (!material) return;
      for (const each of Array.isArray(material) ? material : [material]) for (const map of [each.map, each.emissiveMap, each.alphaMap]) {
        // 캔버스와, 글씨를 바이트로 옮긴 그림(letters.js).
        if (map?.userData.packing) continue;
        if (map?.isCompressedTexture) {
          if (map.mipmaps?.length && !begun.has(map.image) && !renderer.properties.has(map) && packedBytes(map) >= smallest) packed.add(map);
          continue;
        }
        const image = (map?.isCanvasTexture || map?.userData.strips) && map.image;
        if (image && !begun.has(map.image) && !renderer.properties.has(map) && image.width * image.height * texelBytes(map) >= smallest) found.add(map);
      }
    });
    return { found, packed };
  }

  const packedBytes = map => map.mipmaps.reduce((sum, level) => sum + level.data.byteLength, 0);
  // 풀에서 빌린 배열은 그림보다 길 때가 있어 길이로 세지 않는다.
  const texelBytes = map => map.isDataTexture ? { [RedFormat]: 1, [RGFormat]: 2 }[map.format] ?? 4 : 4;

  /** 자리만 먼저 잡는다. 줄인 그림의 단계 수도 이때 정해진다. 빈 그림을 줄이지는 않는다. */
  function reserve(map) {
    const { onUpdate, mipmapsAutoUpdate } = map;
    map.source.dataReady = map.mipmapsAutoUpdate = false;
    map.onUpdate = null;
    try { renderer.initTexture(map); } finally { map.source.dataReady = true; Object.assign(map, { onUpdate, mipmapsAutoUpdate }); }
  }

  function send(map, image, height, y, rows) {
    // 조각이 떠났거나 다른 조각의 그림으로 바뀌었다.
    if (map.image !== image || !image.width || image.data === null) return;
    const { width } = image, { generateMipmaps } = map;
    if (y === 0) reserve(map);
    const bytes = map.isDataTexture && texelBytes(map);
    if (bytes) pixels.image = { data: image.data.subarray(y * width * bytes, (y + rows) * width * bytes), width, height: rows };
    else pixels.image = paper(image).getImageData(0, y, width, rows);
    const last = y + rows >= height;
    // 줄인 그림은 마지막 띠를 올린 뒤 한 번만 만든다.
    map.generateMipmaps = generateMipmaps && last;
    try { renderer.copyTextureToTexture(pixels, map, null, at.set(0, map.flipY ? height - y - rows : y)); }
    finally { map.generateMipmaps = generateMipmaps; pixels.image = nothing; }
    // 원본은 GPU 가 다 받은 뒤 놓는다.
    if (!last) return;
    // 바이트 그림에 걸어 둔 정리(풀에 돌려주기)가 있으면 부르고, 없으면 바이트를 놓는다.
    if (bytes) { if (map.onUpdate) map.onUpdate(map); else image.data = null; }
    else image.width = image.height = 0;
  }

  /** 줄인 그림까지 배열로 온 그림. 한 번에 올리는 양을 넘지 않게 단계와 줄을 묶고, 단계마다 그 배열을 그대로 올린다. */
  function levels(map, add, sent) {
    const { image, mipmaps } = map, parts = [];
    for (const [level, { data, width, height }] of mipmaps.entries()) {
      const row = data.byteLength / height, most = Math.max(1, Math.floor(stripBytes / row));
      for (let y = 0; y < height; y += most) {
        const rows = Math.min(most, height - y), bytes = rows * row, last = parts.at(-1);
        const cut = { level, y, rows };
        if (last && last.bytes + bytes <= stripBytes) { last.bytes += bytes; last.cuts.push(cut); }
        else parts.push({ bytes, cuts: [cut] });
      }
    }
    for (const [i, { bytes, cuts }] of parts.entries()) add({ bytes, run() {
      // 조각이 떠났거나 다른 조각의 그림으로 바뀌었다.
      if (map.image === image && image.data?.length) {
        if (!i) reserve(map);
        for (const { level, y, rows } of cuts) {
          const { data, width, height } = mipmaps[level], stride = data.length / height;
          pixels.image = { data: data.subarray(y * stride, (y + rows) * stride), width, height: rows };
          renderer.copyTextureToTexture(pixels, map, null, at.set(0, y), 0, level);
        }
        pixels.image = nothing;
        if (i === parts.length - 1) map.onUpdate?.(map);
      }
      if (i === parts.length - 1) sent?.();
    } });
  }

  /** 그림 한 장을 띠로 나눈다. 다 올라가면 `sent` 를 부른다. 다음 조각이 이어 쓰는 그림은 자리를 비울 때 놓으므로 `drop` 을 두지 않는다. */
  function picture(map, add, sent) {
    if (map.isDataTexture && map.mipmaps.length) { levels(map, add, sent); return; }
    const { image } = map, { width, height } = image, bytes = texelBytes(map), rows = Math.max(1, Math.floor(stripBytes / (width * bytes)));
    for (let y = 0; y < height; y += rows) {
      const count = Math.min(rows, height - y), last = y + count >= height;
      add({ bytes: width * count * bytes, run() { send(map, image, height, y, count); if (last) sent?.(); } });
    }
  }

  return {
    picture,
    /** `root` 의 그림을 올리는 일을 띠마다 하나씩 `add` 에 준다. 올리다 만 조각이 닫히면 `drop` 으로 자리를 돌려준다. */
    each(root, add) {
      const { found, packed } = sheetsOf(root);
      // 간판의 텍스처는 다음 조각이 이어 쓴다. 떠난 조각의 띠는 자기 그림이 그대로 있을 때만 자리를 놓는다.
      const dropOf = map => { const { image } = map; return () => { if (map.image === image) map.dispose(); }; };
      // 압축한 그림은 이미 작아 한 번에 올린다. 다른 일과 같은 프레임에 겹치지 않게 차례만 받는다.
      for (const map of packed) { begun.add(map.image); add({ bytes: packedBytes(map), run() { if (map.mipmaps.length) renderer.initTexture(map); }, drop: dropOf(map) }); }
      for (const map of found) { const drop = dropOf(map); begun.add(map.image); picture(map, part => add({ ...part, drop })); }
    },
    dispose() {
      pixels.dispose();
    },
  };
}
