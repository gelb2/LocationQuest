/* global document */
// 정본: [오프닝](../design/BATTLE-CANON.md#오프닝)
/** 투입할 준비가 끝나는 대로 키를 눌러 오프닝을 넘긴다. `page.addInitScript(skipOpening)` 으로 걸거나, 이미 연 페이지에서는 출격하기를 누르기 앞서 `page.evaluate(skipOpening)` 으로 부른다. */
export function skipOpening() {
  new PerformanceObserver(list => {
    if (list.getEntriesByName('오프닝 뒤 준비 끝').length) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
  }).observe({ type: 'mark' });
}
