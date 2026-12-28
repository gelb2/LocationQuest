// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 현판과 이름판. 3D의 PrintSheet(world-real/print-sheet.js)에 넘기는 것과 같은 그리기 함수를 작업 스레드의 캔버스에 부르고, 그 그림을 색 있는 칸들로 옮긴다.
import * as THREE from 'three';

/** 칸의 크기(m). 2D 그림의 가장 가까운 화소와 같다. */
const cell = .3;

/** 네모 안 화소의 평균색. 절반 넘게 비었으면 undefined. */
function average({ data, width }, x0, y0, x1, y1) {
  let r = 0, g = 0, b = 0, solid = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const at = (y * width + x) * 4, alpha = data[at + 3] / 255;
    r += data[at] * alpha; g += data[at + 1] * alpha; b += data[at + 2] * alpha; solid += alpha;
  }
  return solid * 2 < (x1 - x0) * (y1 - y0) ? undefined : [r, g, b].map(value => value / solid / 255);
}

/** `PrintSheet` 의 `add` 와 `quads`. 캔버스가 없는 곳(Node, 옛 브라우저)에서는 판을 놓지 않는다. */
export function boardSheet(Canvas = globalThis.OffscreenCanvas) {
  const prints = new Map();
  function pictureOf(box) {
    const draw = prints.get(box), [, , width, height] = box, ctx = draw && Canvas && new Canvas(width, height).getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.textBaseline = 'middle';
    draw(ctx, width, height);
    return ctx.getImageData(0, 0, width, height);
  }
  return {
    add(width, height, draw) {
      const box = [0, 0, width, height];
      prints.set(box, draw);
      return box;
    },
    /** `run` 은 글이 나아가는 방향이고 `flat` 은 땅에 누운 판이다. 자리의 셈은 `PrintSheet.quads` 와 같다. */
    quads(list) {
      const positions = [], colors = [], tone = new THREE.Color(), geometry = new THREE.BufferGeometry();
      for (const { at: [x, y, z], run: [rx, rz], size: [width, tall], box, flat } of list) {
        const picture = pictureOf(box);
        if (!picture) continue;
        const cols = Math.min(picture.width, Math.ceil(width / cell)), rows = Math.min(picture.height, Math.ceil(tall / cell));
        const spot = (col, row) => { const s = col / cols - .5, t = .5 - row / rows; return [x + rx * width * s + (flat ? rz * tall * t : 0), y + (flat ? 0 : tall * t), z + rz * width * s - (flat ? rx * tall * t : 0)]; };
        for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
          const rgb = average(picture, Math.floor(col / cols * picture.width), Math.floor(row / rows * picture.height), Math.floor((col + 1) / cols * picture.width), Math.floor((row + 1) / rows * picture.height));
          if (!rgb) continue;
          tone.setRGB(...rgb, THREE.SRGBColorSpace);
          const [a, b, c, d] = [spot(col, row + 1), spot(col + 1, row + 1), spot(col + 1, row), spot(col, row)];
          positions.push(...a, ...b, ...c, ...a, ...c, ...d);
          for (let corner = 0; corner < 6; corner++) colors.push(tone.r, tone.g, tone.b);
        }
      }
      if (!positions.length) return geometry;
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      return geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    },
  };
}
