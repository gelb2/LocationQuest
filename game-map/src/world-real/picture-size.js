// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
/** 터치 기기는 가까이에서도 화면의 픽셀이 적고 탭이 쓸 수 있는 메모리가 작다. 이름판, 건물 마감재, 작은 지도의 도로 그림은 가로세로를 반으로 줄인다. */
export const pictureRatio = globalThis.matchMedia?.('(pointer: coarse)').matches ? .5 : 1;
