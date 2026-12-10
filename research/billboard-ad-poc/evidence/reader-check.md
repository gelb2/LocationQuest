# 3D 광고판 시험 안내 독자 확인

[기록](../../../CANONICAL.md#문서-등급) · 2026-12-10 · [LocationQuest PRD](../../../PRD.md) · [시험 안내](../README.md)

README만 읽은 개발자 역할의 독자가 6문항에 모두 맞게 답했다.

| 확인할 질문 | 독자 답과 기대값 | 안내의 위치 |
| --- | --- | --- |
| 실행 환경은 무엇인가? | Node.js, `three`, `playwright-core`, 설치된 Chrome이다. 자동 시험은 헤드리스 Chrome을 쓴다. | 준비 |
| 자동 시험은 어떻게 시작하는가? | 저장소 루트에서 `node research/billboard-ad-poc/measure.mjs /tmp/locationquest-billboard`를 실행한다. | 실행 1 |
| 결과와 오류는 어디서 읽는가? | 지정 폴더의 `results.json`, `processes.json`과 PNG 5장을 읽는다. 실패해도 측정과 오류가 남는다. | 실행 2 |
| 외부 추적 주소의 요청을 누가 받는가? | 로컬 기록기가 대신 받는다. | 실행 2 |
| 프로세스와 링크는 어떻게 정리하는가? | 빈 `shutdown.remaining`으로 종료를 확인한다. 임시 링크는 `unlink node_modules`로 제거한다. | 실행 3 |
| 시험 화면을 직접 열려면? | `server.mjs`를 실행하고 출력된 `page` 주소를 연다. 같은 터미널에서 Ctrl-C로 닫는다. | 실행의 직접 조작 안내 |
