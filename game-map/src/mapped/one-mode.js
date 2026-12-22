// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)

/** 터치 기기에서는 탐색과 전투를 한 페이지에 함께 올리지 않는다. 다른 모드로 갈 때 페이지를 새로 열어 앞 모드의 메모리를 모두 놓는다. */
export const oneMode = () => matchMedia('(pointer: coarse)').matches;
