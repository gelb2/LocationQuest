// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [묶음과 단계](../../../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
// 터치 기기는 화면에서 좁은 면을 빼고 보내지만 데스크톱은 모두 보낸다(world-real/part-spans.js 의 `narrowest`).
// 켜면 데스크톱의 화면에서도 1화소보다 좁은 면을 빼고, 차이가 1화소보다 작은 먼 기와지붕은 성근 것을 보낸다. 그림자 지도는 그대로다.
import { desk } from '../../world-real/part-spans.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:desk-span');
/** 위에서 내려다보는 휴대폰의 화면과 같은 폭(화소). */
export const thin = 1;

export function openDeskSpan({ count }) {
  return {
    has: () => true,
    start() {
      const { pixels } = desk;
      // 묶음 하나의 면을 고를 때마다 한 번 읽는다. 터치 기기는 읽지 않아 세지 않는다.
      Object.defineProperty(desk, 'pixels', { configurable: true, enumerable: true, get() { count(); return thin; } });
      return () => Object.defineProperty(desk, 'pixels', { value: pixels, writable: true, configurable: true, enumerable: true });
    },
  };
}
