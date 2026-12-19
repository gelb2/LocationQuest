// 비교 그림: closeups가 만든 `<id>-photo-<n>.jpg`(열 4 × 행 2, 칸 960×600: 실물 · 한낮 · 노을 · 밤, 윗줄 근접, 아랫줄 중거리)에서 칸을 잘라
// 사진, 우리 화면, 합친 그림을 따로 낸다. 파일마다 해시를 남긴다(설계 20절 13번: 같은 그림 돌려쓰기를 찾는다).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const W = 960, H = 600;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const tile = (sheet, col, row) => sharp(sheet).extract({ left: col * W, top: row * H, width: W, height: H }).jpeg({ quality: 90 }).toBuffer();
const label = (text, width = W) => Buffer.from(`<svg width="${width}" height="26"><rect width="${width}" height="26" fill="#000a"/><text x="8" y="18" font-size="16" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);

/** 시트에서 칸을 자른다: photoNear photoMid oursDayNear oursDuskNear oursNightNear oursDayMid oursDuskMid oursNightMid. */
export async function tilesOf(sheetFile) {
  const sheet = readFileSync(sheetFile);
  return {
    photoNear: await tile(sheet, 0, 0), oursDayNear: await tile(sheet, 1, 0), oursDuskNear: await tile(sheet, 2, 0), oursNightNear: await tile(sheet, 3, 0),
    photoMid: await tile(sheet, 0, 1), oursDayMid: await tile(sheet, 1, 1), oursDuskMid: await tile(sheet, 2, 1), oursNightMid: await tile(sheet, 3, 1),
  };
}

/** 사진 칸을 다른 사진으로 바꾼다(일부러 틀린 그림). 라벨은 원래 칸과 같은 모양으로 단다. */
export async function retag(photoFile, text) {
  return sharp(photoFile).resize(W, H, { fit: 'cover' }).composite([{ input: label(text), top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer();
}

/**
 * 합친 그림 한 장과 따로 쓴 칸을 `dir`에 쓴다. 돌려주는 값은 파일 이름·해시.
 * photo는 사진 칸(근접·중거리), ours는 우리 화면 칸.
 */
export async function writeCompare(dir, { photoNear, photoMid, oursDayNear, oursDuskNear, oursDayMid, oursDuskMid }) {
  mkdirSync(dir, { recursive: true });
  const grid = await sharp({ create: { width: W * 3, height: H * 2, channels: 3, background: '#111' } })
    .composite([[photoNear, 0, 0], [oursDayNear, 1, 0], [oursDuskNear, 2, 0], [photoMid, 0, 1], [oursDayMid, 1, 1], [oursDuskMid, 2, 1]].map(([input, col, row]) => ({ input, left: col * W, top: row * H })))
    .resize({ width: 2400 }).jpeg({ quality: 88 }).toBuffer();
  // 사진 위에 우리 화면을 반투명(50%)으로 겹친 그림: 어긋난 부위를 찾는 데 쓴다.
  const blend = await sharp(photoNear).composite([{ input: await sharp(oursDayNear).ensureAlpha(0.5).png().toBuffer() }]).jpeg({ quality: 88 }).toBuffer();
  const files = { 'compare.jpg': grid, 'blend.jpg': blend, 'photo.jpg': photoNear, 'ours-day-near.jpg': oursDayNear, 'ours-day-mid.jpg': oursDayMid };
  const out = {};
  for (const [name, bytes] of Object.entries(files)) { writeFileSync(join(dir, name), bytes); out[name] = { file: join(dir, name), sha256: sha(bytes) }; }
  return { compare: out['compare.jpg'], blend: out['blend.jpg'], photo: out['photo.jpg'], ours: out['ours-day-near.jpg'], oursMid: out['ours-day-mid.jpg'] };
}
