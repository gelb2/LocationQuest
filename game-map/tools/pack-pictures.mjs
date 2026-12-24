// 정본: [기기별 그림 크기](../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
// 태블릿과 휴대폰이 받는 그림을 빌드 때 만든다. 기기는 원본을 받아 줄이지 않고 자기 등급의 파일 하나만 받는다.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { astcLevels } from '../src/pictures/astc-rgba.js';
import { eacBlocks } from '../src/pictures/eac.js';
import { etcBlocks } from '../src/pictures/etc.js';
import { pictureSizes } from '../src/world-real/picture-size.js';

/** 밉 단계마다 모든 층을 잇는다. 배열 텍스처가 한 단계씩 받는 순서다. */
const stacked = layers => layers[0].mipmaps.map((_, level) => Buffer.concat(layers.map(({ mipmaps }) => mipmaps[level].data)));

/** 마감재 24종의 색(금속은 넷째 칸), 값(법선 둘·거칠기·차폐), 때 그림을 한 파일에 차례로 담는다. */
async function finishPictures(folder, manifest, size) {
  const read = async ({ file }) => sharp(readFileSync(join(folder, file))).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();
  const mixed = (rgb, last, channel) => { const out = new Uint8Array(rgb); for (let i = 0; i < out.length; i += 4) out[i + 3] = last[i + channel]; return out; };
  const color = [], data = [];
  for (const finish of [...manifest.finishes].sort((a, b) => a.layer - b.layer)) {
    const [c, d, e] = await Promise.all([read(finish.color), read(finish.data), read(finish.extra)]);
    color.push(mixed(c, e, 1));
    data.push(mixed(d, e, 0));
  }
  const [rgb, a] = await Promise.all([read(manifest.grime.rgb), read(manifest.grime.a)]);
  return { color, data, grime: mixed(rgb, a, 0) };
}

/** 마감재의 등급별 파일을 쓰고 목록(finishes.json)에 이름을 적는다. */
export async function packFinishes(folder) {
  const list = join(folder, 'finishes.json'), manifest = JSON.parse(readFileSync(list)), packed = {};
  const write = (name, size, bytes) => {
    const file = `finishes-${name}-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.bin`;
    writeFileSync(join(folder, file + '.gz'), gzipSync(bytes, { level: 9 }));
    packed[name] = { file, size, bytes: bytes.length };
  };
  for (const name of ['phone', 'tablet']) {
    const size = pictureSizes[name].finish, { color, data, grime } = await finishPictures(folder, manifest, size);
    // 색은 금속 칸만 따로 움직이면 되고, 값은 네 칸이 서로 다르다.
    write(name, size, Buffer.concat([
      ...stacked(color.map(each => astcLevels(each, size, size, { srgb: true, alpha: true }))),
      ...stacked(data.map(each => astcLevels(each, size, size, { separate: [0, 1, 2, 3] }))),
      ...stacked([astcLevels(grime, size, size, { separate: [0, 1, 2, 3] })]),
    ]));
    if (name === 'phone') write('plain', size, Buffer.concat([...color, ...data, grime]));
  }
  manifest.packed = packed;
  writeFileSync(list, JSON.stringify(manifest));
}

/** 땅·콘크리트·잔디·금속 사진의 휴대폰용과 태블릿용. 데스크톱 파일의 머리글을 그대로 쓰고 크기와 단계만 바꾼다. */
export async function packPhotos(folder) {
  for (const file of readdirSync(folder).filter(name => name.endsWith('.webp'))) {
    const head = readFileSync(join(folder, file.replace('.webp', '.etc.ktx'))).subarray(0, 64), whole = head.readUInt32LE(36);
    for (const name of ['phone', 'tablet']) {
      const side = whole * pictureSizes[name].photo, parts = [];
      for (let size = side; size; size >>= 1) {
        // 파일의 첫 줄은 그림의 맨 아래다.
        const rgb = await sharp(readFileSync(join(folder, file))).removeAlpha().flip().resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer();
        const blocks = etcBlocks(rgb, size, size), length = Buffer.alloc(4);
        length.writeUInt32LE(blocks.length);
        parts.push(length, blocks);
      }
      const own = Buffer.from(head);
      for (const [at, value] of [[36, side], [40, side], [56, parts.length / 2], [60, 0]]) own.writeUInt32LE(value, at);
      writeFileSync(join(folder, file.replace('.webp', `.${name}.etc.ktx`)), Buffer.concat([own, ...parts]));
    }
  }
}

/** 먼 땅 그림의 휴대폰용과 태블릿용을 만들고 목록(ground.json)에 이름을 적는다. */
export async function packFarPicture(root) {
  const list = join(root, 'far/ground.json');
  if (!existsSync(list)) return;
  const meta = JSON.parse(readFileSync(list)), source = readFileSync(join(root, 'far', meta.picture.file));
  for (const name of ['phone', 'tablet']) {
    const size = pictureSizes[name].far, bytes = await sharp(source).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 90, effort: 5 }).toBuffer();
    const file = `ground-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.webp`;
    writeFileSync(join(root, 'far', file), bytes);
    meta.picture[name] = file;
  }
  writeFileSync(list, JSON.stringify(meta));
}

/** 한강 가림 그림 한 장: 폭과 높이 네 바이트씩, 그 뒤에 EAC R11 블록. 밉 단계는 쓰지 않는다. */
export async function packHanCover(root) {
  const source = join(root, 'far/han.webp');
  if (!existsSync(source)) return;
  const { data, info } = await sharp(readFileSync(source)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const head = Buffer.alloc(8);
  head.writeUInt32LE(info.width, 0);
  head.writeUInt32LE(info.height, 4);
  writeFileSync(join(root, 'far/han.r11.gz'), gzipSync(Buffer.concat([head, eacBlocks(new Uint8Array(data), info.width, info.height)]), { level: 9 }));
}
