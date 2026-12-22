// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)

/** 화면 전체에 겹치는 캔버스의 크기를 맞춘다. Safari는 겹친 층을 기기 해상도로 따로 잡는다.
 * 그림이 기기보다 성기면 요소를 그림의 해상도만큼 줄여 놓고 화면 크기로 늘린다. 화면에 나오는 그림은 같다. */
export function fitOverlay(canvas, width, height, ratio) {
  const shrink = ratio / devicePixelRatio;
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  canvas.style.width = canvas.width / devicePixelRatio + 'px'; canvas.style.height = canvas.height / devicePixelRatio + 'px';
  canvas.style.transform = shrink < 1 ? `scale(${1 / shrink})` : '';
}
