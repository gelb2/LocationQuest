// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 크기 알림 하나를 다음 장으로 미뤘다는 브라우저의 통지. 예외가 아니라서 실패로 치지 않고 따로 센다. 글이 이것과 똑같을 때만이다.
export const deferredResize = 'ResizeObserver loop completed with undelivered notifications.';

/** 통지면 `notices` 에 세고 참을 돌려준다. */
export function countNotice(notices, message) {
  if (message !== deferredResize) return false;
  notices[message] = (notices[message] ?? 0) + 1;
  return true;
}
