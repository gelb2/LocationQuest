// 정본: [광고 그림과 텍스처](../../../SKY-ADS-CANON.md#광고-그림과-텍스처)
// 아르고스는 argos-ci.mjs에서만 굽는다. 나머지 세 광고주의 규격 일곱 장을 한 장씩에 모아, 데스크톱·태블릿·휴대폰이 받는 파일을 하나씩 만든다. 기기는 자기 등급의 파일만 받는다.
// node game-map/tools/ads/ad-sheets.mjs <그림 폴더>   → game-map/public/ads/<광고주>-<등급>.webp
// 그림 폴더에는 광고주(catalog.js의 id) 이름의 폴더마다 screen.png, board.png, column.png, pole.png, shelter.png, banner.png, side.png 가 있다.
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { sheetAdvertisers } from '../../src/ads/catalog.js';
import { cells, formatNames, formats, page } from '../../src/ads/sheet.js';
import { pictureSizes } from '../../src/world-real/picture-size.js';

const here = dirname(fileURLToPath(import.meta.url)), output = resolve(here, '../../public/ads');
/** 정류장 그림의 작은 글자가 뭉개지지 않는 품질. */
const quality = 86;

/** 광고주 하나의 시트. `print`: 등급마다의 비율(picture-size.js). */
async function sheetOf(folder, print) {
  const [width, height] = page.map(value => value * print);
  const parts = await Promise.all(formatNames.map(async name => {
    const file = join(folder, name + '.png');
    if (!existsSync(file)) throw new Error('그림이 없습니다: ' + file);
    const source = sharp(file), { width: w, height: h } = await source.metadata();
    if (Math.abs(w / h / formats[name] - 1) > .02) throw new Error(`${file}: 비율이 ${(w / h).toFixed(3)}입니다. ${name}은 ${formats[name].toFixed(3)}이어야 합니다.`);
    if (!(await sharp(file).stats()).isOpaque) throw new Error(file + ': 투명한 곳이 있습니다. 바탕을 끝까지 채웁니다.');
    const [left, top, across, down] = cells[name].map(value => value * print);
    return { input: await source.removeAlpha().resize(across, down, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer(), left, top };
  }));
  return sharp({ create: { width, height, channels: 3, background: '#000' } }).composite(parts).webp({ quality, smartSubsample: true, effort: 6 });
}

const [folder] = process.argv.slice(2);
if (!folder) { console.error('쓰는 법: node game-map/tools/ads/ad-sheets.mjs <그림 폴더>'); process.exit(1); }
let total = 0;
const ready = sheetAdvertisers.filter(({ id }) => formatNames.some(name => existsSync(join(folder, id, name + '.png'))));
for (const { id } of sheetAdvertisers) if (!ready.some(each => each.id === id)) console.log(`${id}: 그림이 아직 없어 지금 파일을 그대로 둔다`);
for (const { id } of ready) for (const [tier, { print }] of Object.entries(pictureSizes)) {
  const file = join(output, `${id}-${tier}.webp`);
  await (await sheetOf(join(resolve(folder), id), print)).toFile(file);
  const { size } = statSync(file);
  total += size;
  console.log(`${id}-${tier}.webp ${(size / 1024).toFixed(0)}KB`);
}
console.log(`모두 ${(total / 1e6).toFixed(2)}MB`);
