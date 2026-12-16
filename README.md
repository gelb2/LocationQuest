# 개발 포기

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [문서 관계도](CANONICAL.md)

**사유**

> 내가 멍청해서 도저히 이정도 규모의 프로젝트는 클로드 코덱스 잡도리 해서 마무리가 불가능함

## LocationQuest

[첫 화면](https://locationquest-self.vercel.app/) · [경기도 광주시 3D 지도](https://locationquest-self.vercel.app/game-map/index.html?city=gwangju&view=3d) · [서울시 3D 지도](https://locationquest-self.vercel.app/game-map/index.html?city=seoul&view=3d) · [기술 구현과 원천자료](records/PROJECT-20261216.md)

지도를 보고 실제 장소를 찾아가 제한 시간 안에 사진을 찍어 제출하는 모바일 웹 게임이다. 2026년 12월 15일 개발을 종료했다. 지금은 로그인 없이 두 도시의 지도를 볼 수 있다. 공개 코스와 사진 미션은 중단했고 서울에는 플레이할 코스를 등록하지 않았다.

## 운영 화면

2026년 12월 16일 운영 사이트에서 두 도시를 같은 크기(1440 × 900)로 열어 캡처했다. 그림을 누르면 해당 도시의 3D 지도가 열린다.

### 경기도 광주시 · 경안천 수변

[![경안천 양쪽의 도로와 건물, 송정교와 청석공원이 보이는 광주시 지도](records/screens-20261216/gwangju.jpg)](https://locationquest-self.vercel.app/game-map/index.html?city=gwangju&view=3d)

### 서울특별시 · 남산

[![남산 정상의 N서울타워와 숲, 주변 시가지를 내려다본 서울시 지도](records/screens-20261216/seoul.jpg)](https://locationquest-self.vercel.app/game-map/index.html?city=seoul&view=3d)

### 마지막 작업본 · N서울타워

아래는 저장소에 남긴 12월 15일 수정 전후 화면이다. 왼쪽은 수정 전, 오른쪽은 수정 후다. 전망대 외벽과 안테나 철골을 고쳤다. 이 변경은 위 운영 지도에 배포하지 않았다.

![N서울타워 전망대와 안테나를 같은 각도에서 비교한 네 장면](evidence/namsan-tower-1215.webp)

## 개발을 멈춘 시점

프로젝트 책임자는 다음과 같이 판단해 개발을 종료했다.

> Claude와 Codex에 원천자료 65종을 제공했지만, 두 도구 모두 서울을 광주시 수준의 정확도로 재현하지 못했다. 내가 확인하라고 지정한 자료도 보지 않았고 검증 하네스도 무시했다. 이 상태로는 프로젝트를 더 개발할 수 없다.

종료 시점에 남산 건물 5,103건 중 5건이 종합 검사를 통과했고 5,098건이 실패했다.

남산 장소 후보 523곳을 지도 자료에 등록했지만, 개별 건물의 모양과 높이, 실제 사진까지 대조하는 작업은 끝내지 못했다. [건물별 검사 결과와 미완성 범위](records/PROJECT-20261216.md#남산에서-확인한-한계)

## 구현과 자료

- [기술 구현 기록](records/PROJECT-20261216.md)에서 지도 제작, 퀘스트 발급, 사진 심사와 운영 구조를 설명한다.
- [장소 원천자료 65건](db/places/sources.csv)과 [서울 수집 기록](records/SEOUL-SOURCES-20261212.md)에 제공처와 내려받은 판본을 남겼다. [지형 자료 목록](design/TERRAIN-DATA-CANON.md#원천-자료)은 실제 가공한 자료와 받아 놓고 쓰지 않은 자료를 구분한다.
- [SaaS 인계 자료](sass/README.md)에 초기 요구와 시험 근거를 모았다.

| 하려는 일 | 읽을 문서 |
| --- | --- |
| 요구와 범위 확인 | [PRD](PRD.md) |
| 규칙을 정한 정본 찾기 | [문서 관계도](CANONICAL.md)의 요구별 담당 정본·코드·검사와 [문서 등급](CANONICAL.md#문서-등급) |
| 에이전트·개발자 작업 규칙 | [작업 진입](AGENTS.md) |
| 운영 화면 사용 | [운영자 안내서](OPERATOR-GUIDE.md) |
| 게임 지도 실행 | [게임 지도](game-map/README.md) |
| 조사·시험 기록 | [안내와 기록 문서](CANONICAL.md#안내와-기록-문서) · [후속 실행 기록](AUDIT-FOLLOWUP.md) |
| 다른 저장소에서 가져온 비교용 사본 | [자료 색인](SOURCE-INDEX.md) |

2026-12-02 조사 시작 시 작업 파일은 0개였으며 `.git`만 있었다. 기존 초기 커밋은 `e16796aa`, 브랜치는 develop이었다. 자료 작업은 브랜치 `research/feasibility-inventory-20261202`에서 진행했다. 기존 GameDev 프로젝트와 연구 자료에서 지도 제작 근거를 비교했고, 2026-12-02에 받은 스크린샷과 영상으로 현실 장소 미션의 제작 방식을 검토했다. [제공 화면 검토](records/FIELD-QUEST-REVIEW-20261202.md)
