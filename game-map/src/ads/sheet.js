// 정본: [광고 그림과 텍스처](../../../SKY-ADS-CANON.md#광고-그림과-텍스처)
// 광고 그림의 규격 일곱과 그림 한 층에서 규격마다 차지하는 칸. 지도와 그림을 굽는 도구(tools/ads/ad-sheets.mjs)가 함께 읽는다.

/** 규격마다 그림의 가로세로비. */
export const formats = Object.freeze({ screen: 16 / 9, board: 2, column: 1 / 2, pole: 9 / 16, shelter: 1024 / 1664, banner: 2048 / 683, side: 4 });
export const formatNames = Object.keys(formats);
/** 가로세로비가 가장 가까운 규격의 번호. */
export function nearestFormat(aspect) {
  let best = 0;
  for (let i = 1; i < formatNames.length; i++) if (Math.abs(Math.log(formats[formatNames[i]] / aspect)) < Math.abs(Math.log(formats[formatNames[best]] / aspect))) best = i;
  return best;
}
/** 층 하나의 크기(데스크톱 픽셀). */
export const page = Object.freeze([1152, 1408]);
/** 규격마다 [왼쪽, 위, 가로, 세로]. 32의 배수라 밉맵 다섯 단계까지 칸의 경계가 픽셀 경계와 맞는다. 칸의 가로세로비가 그림과 달라도 판에서는 그림의 비율로 되돌아온다. */
export const cells = Object.freeze({
  shelter: [0, 0, 512, 800], pole: [512, 0, 320, 608], column: [832, 0, 320, 608], banner: [512, 608, 640, 192],
  screen: [0, 800, 608, 352], board: [608, 800, 544, 352], side: [0, 1152, 1152, 256],
});
