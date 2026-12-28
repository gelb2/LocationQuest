// 정본: [차선과 정지선](../../../design/GRAPHICS-RENDERING-CANON.md#차선과-정지선)
import { lines, markStretch } from '../mapped/lane-paint.js';
import { fill, trace } from './raster.js';
import { land } from './world.js';

/** 도로 한쪽 끝이 화면에 걸릴 때도 차선이 이어지게 중심선은 조금 더 멀리서 찾는다. */
export function paintLanes(world, area, metres, { kinds, decks, width, height, local }) {
  const [x, z, east, south] = area, pad = 32;
  const around = [x - pad, z - pad, east + pad, south + pad];
  function line(colour, path, surface, size, dash) {
    // 점선은 조각에 들어온 자리 대신 원래 선의 시작부터 길이를 잰다.
    trace(local(path), (col, row, run) => {
      if (col < 0 || row < 0 || col >= width || row >= height || dash && run * metres % dash[1] >= dash[0]) return;
      const at = row * width + col;
      if (surface[at] === land.road || surface[at] === land.lane) surface[at] = colour;
    });
  }
  for (const stretch of world.middles(around)) markStretch(land, stretch, kinds, line);
  for (const mark of world.markings?.(around) ?? []) {
    if (mark.deck) markStretch(land, mark, decks, line);
    else if (mark.type === 'fill') {
      fill([local(mark.path)], width, height, (row, from, to) => {
        for (let at = row * width + from; at < row * width + to; at++) if (kinds[at] === land.road || kinds[at] === land.lane) kinds[at] = land.white;
      });
    } else {
      const [colour, size, dash] = lines[mark.type] ?? lines.separator;
      line(land[colour], mark.path, kinds, size, dash);
    }
  }
}
