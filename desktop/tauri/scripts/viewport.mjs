// 맥에서 기본 제목 줄(Visible)은 웹뷰를 제목 줄 밑까지 늘린다. Transparent는 둘을 분리한다.
export function checkViewport(events, requested, fullscreen) {
  const frame = events.find(row => row.event === 'frame');
  const page = events.find(row => row.event === 'viewport');
  if (!frame || !page) throw new Error('창과 웹 화면의 크기 기록이 없습니다.');
  if (frame.fullscreen !== fullscreen) throw new Error('전체 화면 설정과 창 상태가 다릅니다.');
  const expected = fullscreen ? frame.layout : requested;
  const same = (actual, target) => actual?.length === target.length && actual.every((value, i) => value === target[i]);
  for (const [label, actual] of [['표시 영역', frame.layout], ['창 안쪽', frame.inner.map(px => px / page.scale)],
    ['웹뷰', frame.webview.slice(2)], ['웹 문서', page.inside], ['첫 화면', page.home.slice(2)], ['게임 화면', page.canvas.slice(2)]]) {
    if (!same(actual, expected)) throw new Error(`${label} ${actual}와 기대 크기 ${expected}가 다릅니다.`);
  }
  if (![frame.webview, page.home, page.canvas].every(area => same(area.slice(0, 2), [0, 0]))) {
    throw new Error('화면이 창 구석에서 시작하지 않습니다.');
  }
}
