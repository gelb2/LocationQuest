// 정본: [수집부터 장면까지](../../../design/TERRAIN-DATA-CANON.md#수집부터-장면까지)
import { layerNames, validateManifest, validateScene } from './contract.js';
import { withHalls } from './halls.js';
import { sha256 as portableHash } from '@noble/hashes/sha2.js';

async function fetchChecked(url, fetcher, signal, max) {
  const response = await fetcher(url, { signal });
  if (!response.ok) throw new Error('지도 자료를 열 수 없습니다.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('지도 자료의 응답이 비었습니다.');
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new Error('지도 자료 크기가 계약을 넘습니다.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

const readJson = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));

async function sha256(bytes) {
  const digest = globalThis.crypto?.subtle
    ? await globalThis.crypto.subtle.digest('SHA-256', bytes)
    : portableHash(new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function loadMappedScene(base, { fetcher = fetch, signal, hash = sha256 } = {}) {
  const manifest = validateManifest(readJson(await fetchChecked(base + 'manifest.json', fetcher, signal, 80_000)));
  if (!base.endsWith('/' + manifest.id + '/')) throw new Error('다른 구역의 장면입니다.');
  const raw = await Promise.all(layerNames.map(async name => {
    const file = manifest.layers[name];
    const bytes = await fetchChecked(base + file.file, fetcher, signal, file.bytes);
    if (bytes.byteLength !== file.bytes || await hash(bytes) !== file.sha256) {
      throw new Error('장면 레이어의 해시가 인계본과 다릅니다.');
    }
    const layer = readJson(bytes);
    if (layer.schemaVersion !== 1 || layer.layer !== name) throw new Error('다른 종류의 장면 레이어입니다.');
    return [name, layer.data];
  }));
  return withHalls(validateScene(manifest, Object.fromEntries(raw)));
}
