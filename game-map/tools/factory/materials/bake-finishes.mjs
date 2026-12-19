// 마감 24종을 512² 무손실 WebP 세 장으로 굽는다(설계 6.2의 배열 원본): color = 알베도 RGB, data = 법선 x·y와 거칠기, extra = AO와 금속성.
// 알파 없이 세 장으로 나누는 까닭은 캔버스가 알파가 낮은 화소의 색을 지우기 때문이다. 불러올 때 RGBA 두 배열로 다시 합친다.
//   node game-map/tools/factory/materials/bake-finishes.mjs [출력 폴더=game-map/public/assets/facades]
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { KINDS, SIZE, synthesize, synthesizeGrime } from '../../../src/world-real/factory/texture-synth.js';

const here = dirname(fileURLToPath(import.meta.url)), out = process.argv[2] ?? join(here, '../../../public/assets/facades');
mkdirSync(out, { recursive: true });
const manifest = { v: 1, size: SIZE, repeatM: 4, finishes: [] };
const write = async (name, bytes, channels) => {
  const png = await sharp(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), { raw: { width: SIZE, height: SIZE, channels } }).webp({ lossless: true, effort: 4 }).toBuffer();
  writeFileSync(join(out, name), png);
  return { file: name, bytes: png.length, sha256: createHash('sha256').update(png).digest('hex') };
};
for (const kind of KINDS) {
  const s = synthesize(kind.id, SIZE);
  const n = SIZE * SIZE, color = new Uint8Array(n * 3), data = new Uint8Array(n * 3), extra = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    color.set([s.color[i * 4], s.color[i * 4 + 1], s.color[i * 4 + 2]], i * 3);
    data.set([s.data[i * 4], s.data[i * 4 + 1], s.data[i * 4 + 2]], i * 3);
    extra.set([s.data[i * 4 + 3], s.color[i * 4 + 3], 0], i * 3);
  }
  manifest.finishes.push({ id: kind.id, layer: kind.layer, mean: s.mean.map(v => +v.toFixed(4)), color: await write(`finish-color-${kind.id}.webp`, color, 3), data: await write(`finish-data-${kind.id}.webp`, data, 3), extra: await write(`finish-extra-${kind.id}.webp`, extra, 3) });
}
const grime = synthesizeGrime(SIZE), rgb = new Uint8Array(SIZE * SIZE * 3), a = new Uint8Array(SIZE * SIZE * 3);
for (let i = 0; i < SIZE * SIZE; i++) { rgb.set([grime[i * 4], grime[i * 4 + 1], grime[i * 4 + 2]], i * 3); a.set([grime[i * 4 + 3], 0, 0], i * 3); }
manifest.grime = { rgb: await write('finish-grime.webp', rgb, 3), a: await write('finish-grime-a.webp', a, 3) };
writeFileSync(join(out, 'finishes.json'), JSON.stringify(manifest, null, 1));
console.log(out, manifest.finishes.length + '종', Math.round(manifest.finishes.reduce((n, f) => n + f.color.bytes + f.data.bytes + f.extra.bytes, 0) / 1024) + ' KiB');
