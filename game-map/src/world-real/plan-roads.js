// 정본: [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 원 밖의 먼 땅에 덧칠할 조각의 길. 평면도를 GPU 로 보내면 페이지의 사본이 사라지므로, 보내기 전에 256² 단계만 칸마다 하나 남긴다.

/** 남기는 단계의 한 변(텍셀). 960m 조각에서 한 텍셀이 3.75m 다. */
export const roadTexels = 256;
/** 조각이 제 평면도에 쓰는 한 변. 이보다 고운 평면도는 같은 조각의 둘째 그림이라 남기지 않는다. */
const tilePlan = 1024;
// 평면도를 새로 남길 때마다 하나씩 는다. 칸이 달라도 겹치지 않으므로 먼 땅은 이 번호만 보고 다시 보낼지 정한다.
let drawn = 0;

/** 칸 하나의 사본. `mark` 가 0 이면 비었다. 배열은 칸과 함께 한 번 만들어 다음 조각이 이어 쓴다. */
export const roadCopy = streets => streets <= tilePlan ? { texels: new Uint16Array(roadTexels * roadTexels), mark: 0 } : undefined;

/** 이 칸의 사본을 더 쓰지 않는다. 조각이 떠날 때와 새 조각을 그리기 시작할 때 부른다. */
export function forgetRoads(copy) { if (copy) copy.mark = 0; }

/** 줄여 둔 단계(`levelsOf`) 가운데 256² 하나를 색마다 5비트(RGB5_A1)로 옮겨 담는다. `levels` 는 읽기만 한다. */
export function keepRoads(copy, levels) {
  if (!copy) return;
  copy.mark = 0;
  const level = levels.find(({ width }) => width === roadTexels);
  if (!level) return;
  const { data } = level, { texels } = copy;
  // RGB565 는 초록의 끝 비트만 버린다. 빨강과 초록은 자리가 같고 파랑이 한 칸 올라간다.
  if (data instanceof Uint16Array) for (let i = 0; i < texels.length; i++) texels[i] = data[i] & 0xffc0 | (data[i] & 31) << 1 | 1;
  else for (let i = 0, at = 0; i < texels.length; i++, at += 4) texels[i] = five(data[at]) << 11 | five(data[at + 1]) << 6 | five(data[at + 2]) << 1 | 1;
  copy.mark = ++drawn;
}
const five = value => (value * 31 + 127) / 255 | 0;
