# 서울 건물 자동 제작기

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../../PRD.md) · 정본: [지형 데이터와 렌더러 인계](../../../design/TERRAIN-DATA-CANON.md)

미완성이다. 2026-12-19에 작업을 중단했고, 자료 읽기부터 지도 반영까지 이어서 돌아간 적이 없다. 경위는 [경위서](../../../records/INCIDENT-SEOUL-FACTORY-20261219.md)에 있다.

실행기는 `run`, 자료는 `sources`, 건물 대조는 `facts`, 땅과 시설은 `layers`, 모양은 `shape`, 조립은 `materials`, 검사는 `verify`와 `audit`, 명소는 `landmarks`·`agents`·`models`, 고가도로와 다리는 [viaducts.py](../geography/viaducts.py)([정본](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)), 지도 연결은 `mapuse`·`draw`, 서버 기록은 `store`에 있다. 자료를 다시 대조해 고친 건물과 해체를 마친 정비구역은 `run/corrections.json`에 있고 `run`의 "확인해 고친 값" 단계가 건다. 명소는 "명소 번호 잇기"와 "명소 잇기와 모형" 단계가 이름·용도·층수·거리로 잇고, 안 맞는 연결이 남으면 그 단계가 실패한다([청량리 구역 건물](../../../design/landmarks/CHEONGNYANGNI-CANON.md)).
