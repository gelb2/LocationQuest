// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
// 먼 건물 상자의 색. 상세 조각의 벽을 멀리서 볼 때 셰이더(factory/facade-skin.js)가 내는 평균색을 같은 식으로 셈한다. 상자 파일을 만들 때만 쓴다.
import { Color } from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';
import { roofTone } from './buildings.js';
import { exteriorOf, paletteOf, windows } from './factory/exterior.js';
import wallLook from './factory/wall-look.json' with { type: 'json' };

const linear = hex => new Color(hex).toArray(), oldPane = linear('#31474b');
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const cell = facadeGrid.size / facadeGrid.columns * facadeGrid.size / facadeGrid.rows;

/** 벽에서 창이 차지하는 몫. 아파트의 긴 벽은 세 칸마다 한 칸이 창 없는 벽이다. */
function windowShare({ rect }, apartment) {
  return rect ? rect.width * rect.height / cell * (apartment ? 2 / 3 : 1) : 0;
}

/** 건물의 벽과 지붕을 멀리서 본 색(선형 RGB)과 창의 몫. `item` 은 설정을 건 지도의 건물이다. */
export function farTones(item) {
  const roof = linear(roofTone(item)), palette = paletteOf(item);
  if (!item.settings?.facade) {
    const share = 18 * 22 / cell;
    return { wall: mix(linear(palette.facade), oldPane, share), roof, share };
  }
  const look = exteriorOf(item), apartment = /공동주택/.test(item.use ?? '') && (item.floors ?? 1) >= 4;
  const paint = linear(look.wall), bright = .2126 * paint[0] + .7152 * paint[1] + .0722 * paint[2];
  const wall = paint.map(value => value * Math.min(1, wallLook.limit * (apartment ? wallLook.apartment : 1) / Math.max(bright, .001)));
  const share = windowShare(windows.find(({ id }) => id === look.window) ?? windows[1], apartment);
  return { wall: mix(wall, wallLook.pane, wallLook.window * share), roof, share };
}
