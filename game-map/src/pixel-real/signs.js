// 정본: [지도의 서울 행사](../../../design/UI-CANON.md#지도의-서울-행사)
import { rise } from './projection.js';

const still = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };

/** 지도의 [동, 높이, 남](m)을 화면의 -1~1로 옮기는 행렬(열 먼저). 2D 지도의 투영과 같다. `scale` 은 그림 화소 하나의 CSS 픽셀, `width`·`height` 는 화면의 CSS 픽셀이다. */
export function flatMatrix({ metres, left, top }, scale, width, height) {
  const across = 2 * scale / (metres * width), down = 2 * scale / (metres * height);
  return [across, 0, 0, 0, 0, down * rise, 0, 0, 0, -down, 0, 0, -2 * scale * left / width - 1, 1 + 2 * scale * top / height, 0, 1];
}

/** 2D 지도의 행사와 가 볼 곳 마크. 모양, 겹침, 누름은 3D 지도의 마크(world-real/signs.js)를 그대로 쓴다. 세울 것이 처음 생길 때 그 파일을 받는다. */
export function pixelSigns(stage, world, changed) {
  let made, loading, wanted = [], closed = false;
  function start() {
    loading ??= import('../world-real/signs.js').then(({ makeSigns }) => {
      if (closed) return;
      made = makeSigns(stage, world, changed);
      made.set(wanted);
    }).catch(error => { loading = undefined; console.error(error); });
  }
  return {
    set(next) {
      wanted = next;
      if (made) made.set(next);
      else if (next.length) start();
    },
    press: (x, y) => made?.press(x, y) ?? false,
    draw(camera, scale) {
      if (!made) return;
      made.settle(() => {});
      made.draw({ projectionMatrix: { elements: flatMatrix(camera, scale, stage.clientWidth || 1, stage.clientHeight || 1) }, matrixWorldInverse: still });
    },
    dispose() { closed = true; made?.dispose(); },
  };
}
