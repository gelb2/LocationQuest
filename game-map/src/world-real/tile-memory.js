// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { touch } from './picture-size.js';
import { emptyPools } from './plan-textures.js';

/** 로딩이 남긴 쓰레기를 화면을 열기 전에 비우는 두 때. `collection` 은 이 지도의 수거 살피기(collection-watch.js)다. */
export const settling = (collection, handheld = touch) => ({
  /** 로딩의 끝. 데스크톱의 첫 화면에서는 하지 않는다. 수거한 뒤 하강 첫 0.6초의 95백분위가 16.8ms에서 33ms로 늘었다. */
  settleMemory: () => handheld ? collection.whole() : undefined,
  /** 데스크톱에서 전투 화면을 열기 직전. 빈 배열을 비운 뒤 수거를 요청하고, 전투를 열 때 수거 통지를 기다리지 않는다. 터치 기기는 로딩의 끝에서 이미 수거했고, 투입할 때 더 불러도 줄지 않았다. */
  settleBattle() {
    if (handheld) return undefined;
    emptyPools();
    collection.requestWhole();
  },
});
