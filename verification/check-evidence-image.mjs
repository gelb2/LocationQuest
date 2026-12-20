// npm run check:photos 는 Node의 sharp와 워커의 Images 바인딩(wrangler의 로컬 흉내)으로 같은 사진을 검사한다.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { prepareEvidencePreview } from '../src/features/inspect-evidence/server/evidence-image.mjs';

const width = 32;
const height = 24;
const rgb = Buffer.alloc(width * height * 3);
for (let row = 0; row < height; row++) {
  for (let col = 0; col < width; col++) {
    const channel = row >= height / 2 ? 2 : Number(col >= width / 2);
    rgb[(row * width + col) * 3 + channel] = 255;
  }
}
const source = () => sharp(rgb, { raw: { width, height, channels: 3 } });
const plain = await source().jpeg().toBuffer();
const malformed = Buffer.concat([
  plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, 16]),
  Buffer.from('Exif\0\0XX'), Buffer.alloc(6), plain.subarray(2),
]);
const rotated = await source().withMetadata({ orientation: 6 }).jpeg().toBuffer();
const mirrored = await source().withMetadata({ orientation: 2 }).jpeg().toBuffer();
const cases = [
  ['plain', plain, 'absent'],
  ['malformed-exif', malformed, 'unreadable'],
  ['rotated', rotated, 'present', 6, height, width, 2],
  ['mirrored', mirrored, 'present', 2, width, height, 1],
  ['png', await source().png().toBuffer(), 'not_applicable'],
  ['unsupported', await source().gif().toBuffer(), undefined, null],
  ['too-large', await sharp({ create: { width: 4001, height: 4000, channels: 3, background: 'blue' } }).png().toBuffer(), undefined, null],
  ['damaged', plain.subarray(0, plain.length - 12), 'absent', null],
];

for (const [name, image, expectedStatus, orientation, expectedWidth = width,
  expectedHeight = height, cornerChannel = 0] of cases) {
  const inspection = await prepareEvidencePreview(image);
  assert.equal(inspection.exifStatus, expectedStatus, name);
  if (orientation === null) {
    assert.equal(inspection.result, 'bad_file');
    assert.equal(inspection.preview, undefined);
  } else {
    assert.equal(inspection.result, 'ready', name);
    if (orientation) assert.equal((await sharp(image).metadata()).orientation, orientation);
    const decoded = sharp(inspection.preview);
    const metadata = await decoded.metadata();
    assert.deepEqual([metadata.width, metadata.height], [expectedWidth, expectedHeight], name);
    for (const tag of ['exif', 'orientation', 'iptc', 'xmp', 'icc']) {
      assert.equal(metadata[tag], undefined, `${name} ${tag}`);
    }
    const pixels = await decoded.raw().toBuffer();
    const corner = (4 * expectedWidth + 4) * 3;
    assert.ok(pixels[corner + cornerChannel] > 200, name);
    assert.ok(pixels[corner + ((cornerChannel + 1) % 3)] < 50, name);
    assert.ok(pixels[corner + ((cornerChannel + 2) % 3)] < 50, name);
  }
  if (orientation !== null) assert.equal(inspection.blank, false, name);
  if (process.argv[2]) await writeFile(join(process.argv[2], name), image, { flag: 'wx', mode: 0o600 });
}
const covered = await sharp({ create: { width: 320, height: 240, channels: 3, background: '#0a0a0a' } }).jpeg().toBuffer();
assert.deepEqual(await prepareEvidencePreview(covered).then(({ result, blank }) => ({ result, blank })), { result: 'ready', blank: true });
console.log('합성 이미지 9건에서 EXIF, 방향, 비공개 미리보기와 지원하지 않는 형식·픽셀 초과·손상 파일, 한 가지 색 사진을 확인했습니다.');
