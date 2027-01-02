// 정본: [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 원 밖의 먼 땅에 덧칠할 조각의 길, 주차장, 물. 평면도를 GPU 로 보내면 페이지의 사본이 사라지므로, 보내기 전에 줄인 그림 한 벌을 칸마다 남긴다.
// 빨강·초록·파랑은 차도·보도·자전거길이 덮은 몫이고, 알파는 차선·정지선·횡단보도의 칠이 덮은 몫의 두 배다(빨강을 넘지 않는다).
// 남는 두 값에 주차장(빨강과 파랑을 함께)과 수면(색 없이 알파만)을 담는다. 수면의 몫은 알파 − 빨강, 주차장의 몫은 빨강과 파랑의 작은 값이다.
import { mapBuffers } from '../mapped/buffer-pool.js';
import { makeCanvas } from '../mapped/canvas.js';
import { lines, markStretch } from '../mapped/lane-paint.js';
import { inMetres } from './street-plan.js';
import { sizes } from './picture-size.js';

/** 남기는 가장 큰 단계의 한 변(텍셀). 휴대폰은 256(960m 조각에서 한 텍셀 3.75m), 태블릿과 데스크톱은 512(1.875m)다. */
export const roadTexels = sizes.road;
/** 조각이 제 평면도에 쓰는 한 변. 이보다 고운 평면도는 같은 조각의 둘째 그림이라 남기지 않는다. */
const tilePlan = 1024;
/** 횡단보도 줄무늬가 덮는 몫(너비 .46m, 간격 .95m). */
const zebraCover = .46;
// 평면도를 새로 남길 때마다 하나씩 는다. 칸이 달라도 겹치지 않으므로 먼 땅은 이 번호만 보고 다시 보낼지 정한다.
let drawn = 0;

/** 모든 단계를 이은 텍셀의 수. */
export const roadLength = size => (4 * size * size - 1) / 3;

/** 칸 하나의 사본. `mark` 가 0 이면 비었다. 배열은 평면도가 올 때 풀에서 빌린다. */
export const roadCopy = (streets, size = roadTexels) => streets <= tilePlan ? { size, texels: undefined, levels: undefined, mark: 0 } : undefined;

/** 이 칸의 사본을 더 쓰지 않는다. 조각이 떠날 때와 새 조각을 그리기 시작할 때 부른다. */
export function forgetRoads(copy) {
  if (!copy) return;
  copy.mark = 0;
  if (copy.texels) mapBuffers.give(copy.texels.buffer);
  copy.texels = copy.levels = undefined;
}

/** 작업자가 묶어 보낸(`packRoads`) 텍셀을 칸의 사본으로 바꿔 든다. 옛 배열은 풀로 돌려준다. */
export function keepRoads(copy, texels) {
  if (!copy) { if (texels) mapBuffers.give(texels.buffer); return; }
  forgetRoads(copy);
  if (texels?.length !== roadLength(copy.size)) { if (texels) mapBuffers.give(texels.buffer); return; }
  mapBuffers.adopt(texels.buffer);
  copy.texels = texels;
  copy.levels = [];
  for (let size = copy.size, at = 0; size >= 1; at += size * size, size /= 2) copy.levels.push(texels.subarray(at, at + size * size));
  copy.mark = ++drawn;
}

/** 조각의 덮은 몫을 `size` 의 캔버스 한 장에 그린다. 빨강은 차선, 정지선, 횡단보도의 칠, 초록은 주차장, 파랑은 수면이다.
 * 점선은 roads.js 와 같이 선의 시작부터 [칠, 주기]로 센다. 글자는 빼고, 그린 선은 선 폭 그대로라 화소보다 가늘면 옅게 남는다. */
export function drawRoadMarks(data, bounds, size) {
  const canvas = makeCanvas(size, size), ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  inMetres(ctx, bounds);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#f00';
  const trace = (points, close) => {
    ctx.beginPath();
    points.forEach(([x, z], i) => i ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
    if (close) ctx.closePath();
  };
  const stroke = (path, width, dash) => {
    ctx.lineWidth = width;
    ctx.setLineDash(dash ? [dash[0], dash[1] - dash[0]] : []);
    trace(path);
    ctx.stroke();
  };
  for (const road of data.mobility?.roads ?? []) {
    for (const stretch of road.middles ?? []) markStretch({}, stretch, undefined, (_, path, __, width, dash) => stroke(path, width, dash));
    for (const { type, points } of road.markings ?? []) {
      if (type === 'text') continue;
      if (type === 'fill') {
        ctx.fillStyle = '#f00';
        trace(points, true);
        ctx.fill();
        continue;
      }
      const [, width, dash] = lines[type] ?? lines.separator;
      stroke(points, width, dash);
    }
  }
  const grey = Math.round(zebraCover * 255);
  const area = shape => {
    ctx.beginPath();
    for (const ring of [shape.ring, ...shape.holes ?? []]) {
      ring.forEach(([x, z], i) => i ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
      ctx.closePath();
    }
    ctx.fill('evenodd');
  };
  ctx.fillStyle = `rgb(${grey},0,0)`;
  for (const shape of data.street?.crosswalks ?? []) if (!shape.unpainted && shape.ring) area(shape);
  ctx.fillStyle = '#0f0';
  for (const shape of data.street?.parkingLots ?? []) area(shape);
  ctx.fillStyle = '#00f';
  for (const shape of data.surface?.water ?? []) area(shape);
  return canvas;
}

// 8비트를 4비트의 가장 가까운 값으로, 565 의 5비트·6비트를 8비트로 옮긴다.
const four = value => (value * 15 + 127) / 255 | 0, wide5 = value => (value << 3) | value >> 2, wide6 = value => (value << 2) | value >> 4;

/** 평면도의 줄인 그림(`levelsOf`)과 덮은 몫의 캔버스(`drawRoadMarks`)를 RGBA4444 의 모든 단계로 이어 담는다. 캔버스는 비운다.
 * 평면도에 `size` 단계가 없으면 undefined 다. 칠·주차장·수면의 몫은 8비트로 평균낸 뒤 옮긴다. 겹치면 수면, 길, 주차장의 차례로 남고 칠의 알파는 두 배 하되 빨강을 넘지 않는다. */
export function packRoads(levels, canvas, size) {
  const first = levels.findIndex(({ width }) => width === size);
  if (first < 0 || !levels[first].data) { canvas.width = canvas.height = 0; return; }
  const source = canvas.getContext('2d').getImageData(0, 0, size, size).data;
  const mark = mapBuffers.array(Uint8Array, size * size), lots = mapBuffers.array(Uint8Array, size * size), wet = mapBuffers.array(Uint8Array, size * size);
  for (let i = 0; i < mark.length; i++) { mark[i] = source[i * 4]; lots[i] = source[i * 4 + 1]; wet[i] = source[i * 4 + 2]; }
  mapBuffers.give(source.buffer);
  canvas.width = canvas.height = 0;
  const texels = mapBuffers.array(Uint16Array, roadLength(size));
  for (let width = size, level = first, at = 0; width >= 1; at += width * width, width /= 2, level++) {
    const { data } = levels[level], packed = data instanceof Uint16Array;
    for (let i = 0; i < width * width; i++) {
      const c = packed ? data[i] : 0;
      let r = packed ? wide5(c >> 11) : data[i * 4], g = packed ? wide6(c >> 5 & 63) : data[i * 4 + 1], b = packed ? wide5(c & 31) : data[i * 4 + 2];
      const keep = 255 - wet[i];
      if (keep < 255 || lots[i] || mark[i]) {
        r = r * keep / 255; g = g * keep / 255;
        const lot = Math.min(lots[i], Math.max(0, keep - r - g)), red = r + lot;
        b = Math.round(Math.max(Math.min(b * keep / 255, 255 - red), lot));
        const paint = Math.min(mark[i] * 2, r);
        r = Math.round(red); g = Math.round(g);
        texels[at + i] = four(r) << 12 | four(g) << 8 | four(b) << 4 | four(Math.min(255, Math.round(wet[i] + paint)));
      } else texels[at + i] = four(r) << 12 | four(g) << 8 | four(b) << 4;
    }
    // 다음 단계의 덮은 몫. 쓰는 자리는 늘 읽은 자리보다 앞이다.
    for (const cover of [mark, lots, wet]) for (let y = 0, half = width / 2; y < half; y++) for (let x = 0; x < half; x++) {
      const from = (y * width + x) * 2;
      cover[y * half + x] = cover[from] + cover[from + 1] + cover[from + width] + cover[from + width + 1] + 2 >> 2;
    }
  }
  for (const cover of [mark, lots, wet]) mapBuffers.give(cover.buffer);
  return texels;
}
