// 정본: [벽과 지붕의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 먼 벽이 읽는 창 그림. 창 종류마다 한 장이고, 로딩에서 한 번 굽는다. 색을 넣지 않고 벽, 창틀, 살, 유리가 한 칸을 얼마씩 덮는지 적는다.
// 색은 꼭짓점과 셰이더가 주므로 벽 색과 저녁 불빛이 가까운 벽과 이어진다. 한 장을 모든 건물이 함께 읽는다.
import * as THREE from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';
import { dropOnUpload } from '../webgl-resources.js';
import windows from './factory/windows.json' with { type: 'json' };
import { openingOf } from './factory/window-geometry.js';

const { size: sheet, columns, rows } = facadeGrid, wide = 25, tall = 42;
export const cardSize = 256;
/** 벽의 그늘은 1보다 밝은 띠까지 담도록 이만큼 나눠 적는다. */
export const shadeScale = 1.25;

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 층마다 벽에 지는 그늘: 창 아래 돌출 띠와 그 밑, 띠 윗면이 받는 하늘빛. facade-skin.js 의 식과 같다. */
const ledge = y => 1 - .24 * (step(37.4, 38.2, y) * (1 - step(38.2, 42, y)) + (1 - step(0, 1.6, y)) * .5) + .10 * step(35.6, 36, y) * (1 - step(36.4, 36.8, y));

/** 길이 `sheet` 인 축을 `size` 칸으로 나눠, [from, to] 가 칸마다 덮는 몫을 적는다. */
function shares(size, spans) {
  const out = new Float32Array(size), scale = size / sheet;
  for (const [from, to] of spans) for (let i = Math.max(0, Math.floor(from * scale)); i < Math.min(size, Math.ceil(to * scale)); i++) out[i] += Math.max(0, Math.min(i + 1, to * scale) - Math.max(i, from * scale));
  return out;
}
const repeat = (count, pitch, spans) => Array.from({ length: count }, (_, i) => spans.map(([from, to]) => [i * pitch + from, i * pitch + to])).flat();

/** 창 종류마다 [벽 × 그늘, 창틀, 살, 유리와 살]의 몫. 살은 가까이에서만 보이고 멀어지면 유리가 된다. 첫 장은 창이 없는 벽이다. */
export function cardBytes(size = cardSize) {
  const bytes = new Uint8Array(size * size * 4 * windows.length), shade = new Float32Array(size);
  for (let y = 0; y < size; y++) for (let k = 0; k < 4; k++) shade[y] += ledge(((y + (k + .5) / 4) * sheet / size) % tall) / 4;
  windows.forEach((kind, layer) => {
    const { rect } = kind, opening = rect && openingOf(kind), across = spans => shares(size, repeat(columns, wide, spans)), down = spans => shares(size, repeat(rows, tall, spans));
    const none = new Float32Array(size), box = rect ? [across([[rect.x, rect.x + rect.width]]), down([[rect.y, rect.y + rect.height]])] : [none, none];
    let pane = [none, none], bars = [none, none];
    if (rect) {
      const { corner: [x, y], span: [w, h] } = opening, { mullions, transoms } = kind;
      pane = [across([[x, x + w]]), down([[y, y + h]])];
      // 창호지의 살은 색에 넣는다. 멀어져도 유리가 되지 않는다.
      if (kind.id !== 'lattice') bars = [across(Array.from({ length: mullions }, (_, m) => { const at = x + w * (m + 1) / (mullions + 1); return [at - .6, at + .6]; })), down(Array.from({ length: transoms }, (_, t) => { const at = y + h * (t + 1) / (transoms + 1); return [at - .5, at + .5]; }))];
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const at = ((layer * size + size - 1 - y) * size + x) * 4, glass = pane[0][x] * pane[1][y], whole = Math.max(glass, box[0][x] * box[1][y]), lines = Math.min(1, bars[0][x] * pane[1][y] + bars[1][y] * pane[0][x]) * glass;
      bytes[at] = Math.round((1 - whole) * shade[y] / shadeScale * 255); bytes[at + 1] = Math.round((whole - glass) * 255); bytes[at + 2] = Math.round(lines * 255); bytes[at + 3] = Math.round(glass * 255);
    }
  });
  return bytes;
}

/** 모든 벽이 함께 읽는 창 그림 배열. 밉맵까지 5.2MB다. */
export function wallCards(anisotropy = 4, size = cardSize) {
  const texture = new THREE.DataArrayTexture(cardBytes(size), size, size, windows.length);
  texture.userData.exact = true;
  return dropOnUpload(Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, needsUpdate: true }));
}

/** 마감마다 [가려진 빛의 평균, 금속의 몫]. public/assets/facades 의 값 그림을 평균한 것이고, wall-cards.test.js 가 그림과 대조한다. */
export const finishShade = {
  stucco: [.958, 0], brick: [.831, 0], tile: [.921, 0], stone: [.975, 0], panel: [.850, .593], glass: [.967, .324], tower: [.954, 0], 'long-brick': [.821, 0], block: [.945, 0], concrete: [.991, 0],
  'stone-rough': [.965, 0], 'stone-large': [.982, 0], 'metal-cassette': [.982, .739], 'metal-rib': [.885, .593], terracotta: [.967, 0], louver: [.691, .528], wood: [.980, 0], hanok: [.954, 0],
  'stucco-line': [.954, 0], mosaic: [.821, 0], 'glass-block': [.920, 0], 'roof-tile': [.974, 0], slate: [.851, 0], 'metal-roof': [.973, .749],
};
