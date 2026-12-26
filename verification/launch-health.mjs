// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 투입 검사가 쓴다. 셰이더 하나가 엮이지 않으면 탐색 지도는 전투를 준비하지 못한 채 열리고 콘솔에 한 줄만 남는다. 뒤에 투입은 되므로 막과 새 파일만 보아서는 모른다.

/** 셰이더가 엮이지 않았다는 콘솔의 말. 브라우저는 오류가 아니라 주의로 적기도 한다. */
export const brokenShader = text => /컴파일할 수 없습니다|program not valid/i.test(text);

/** 페이지 안에서 돈다. 막이 걷힐 때까지 전투를 다 준비했으면 그 때, 아니면 0. 첫 화면은 비행과 함께, 주소로 연 지도는 막 뒤에서 준비한다. */
export const battleReadyAt = (lifted = performance.now()) => Math.max(0, ...['전투 첫 그림 준비', '첫 화면 준비 완료']
  .flatMap(name => performance.getEntriesByName(name)).map(({ startTime }) => startTime).filter(at => at <= lifted));
