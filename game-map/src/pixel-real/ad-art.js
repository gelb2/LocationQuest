// 정본: [2D 지도 광고](../../../SKY-ADS-CANON.md#2d-지도-광고)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { argosAtlasSize, argosCreative, argosTextureUrl } from '../ads/argos-ci.js';
import { advertisers, sheetAdvertisers } from '../ads/catalog.js';
import { argosAdvertiser } from '../ads/ground-art.js';
import { cells, formatNames, formats, page } from '../ads/sheet.js';
import { tier } from '../world-real/picture-size.js';

/** 한 장을 여러 면이 쓴다. 지도에서 나간 뒤에 다 읽은 그림도 돌려준다. */
export function adPictures(base, signal, changed) {
  const pages = new Map();
  const load = async (key, url) => {
    const response = await fetchAgain(url, { signal });
    if (!response.ok) return;
    const image = await createImageBitmap(await response.blob());
    if (signal.aborted) return image.close();
    pages.set(key, image);
    changed();
  };
  load('ci', argosTextureUrl(base, tier !== 'desktop')).catch(() => {});
  sheetAdvertisers.forEach(({ id }, layer) => load(layer, base + 'ads/' + id + '-' + tier + '.webp').catch(() => {}));
  signal.addEventListener('abort', () => {
    for (const image of pages.values()) image.close();
    pages.clear();
  }, { once: true });
  return pages;
}

const regular = formatNames.map(name => {
  const [x, y, width, height] = cells[name];
  return { x, y, width, height, ratio: formats[name] };
});

/** 원본 비율을 지킨다. 모서리를 돌아가는 판은 한 그림에서 그 면의 가로 몫만 쓴다. */
export function panel(ctx, pages, { layer, shape, variant, kind, share }, x, y, w, h) {
  ctx.fillStyle = advertisers[layer].far;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  if (Math.min(w, h) < 2) return;
  const ci = layer === argosAdvertiser, image = pages.get(ci ? 'ci' : layer);
  if (!image) return;
  const art = ci ? argosCreative(kind, variant) : regular[shape];
  const ratio = ci ? art.width / art.height : art.ratio, scale = image.width / (ci ? argosAtlasSize : page[0]);
  const start = share?.[0] ?? 0, end = share?.[1] ?? 1;
  const whole = w / (end - start), dw = Math.min(whole, h * ratio), dh = dw / ratio;
  const gutter = (whole - dw) / 2, left = Math.max(gutter, whole * start), right = Math.min(whole - gutter, whole * end);
  if (left >= right) return;
  ctx.drawImage(image, (art.x + (left - gutter) * art.width / dw) * scale, art.y * scale,
    art.width * (right - left) / dw * scale, art.height * scale, x - w / 2 + left - whole * start, y - dh / 2, right - left, dh);
}
