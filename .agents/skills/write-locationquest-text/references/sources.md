# 참고한 글쓰기 스킬과 비교

[기록](../../../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../../../PRD.md) · [글쓰기 스킬](../SKILL.md) · [보고서·제안서 스킬](../../write-locationquest-report/SKILL.md)

2026-12-06 사용자 지시("다른 프로젝트에서 글쓰기 스킬 가져와. 메타카피부터 면책성 문구까지 다 거르기.")로 아래 스킬 폴더의 `SKILL.md`와 참고 파일·스크립트를 읽고 비교했다. 다른 저장소는 읽기만 했다. 날짜는 그 폴더의 마지막 Git 커밋, Git 기록이 없으면 파일 수정 시각이다.

## 2026-12-28 세 게임의 글쓰기 적용

| 프로젝트 | LocationQuest에 적용한 내용 |
| --- | --- |
| [HeavyMach](https://github.com/gelb2/HeavyMach/blob/cf01b39668edfde6fbaa0134e722152c798770c5/.agents/skills/write-project-text/SKILL.md) | 첫 문장에 답·행동, 설치 입력과 명령, 작업 주체, 기능의 규모에 맞는 제목, 측정 환경과 결과, 영상의 근거, 공개 주소·캡션·다운로드 대조 |
| [HeavyMach 2](https://github.com/gelb2/HeavyMach2/blob/de1e7c81e0bd686bf657ab7b1fa8a2019cd7bdce/.agents/skills/write-project-text/SKILL.md) | 구현 제약은 담당 정본, 공개 소개는 동작과 결과, 실제 제한과 해결 행동, 기기·판본·시간, 번역의 화자와 완료 상태 |
| [MachDefense](https://github.com/gelb2/MachDefense/blob/0ca69ad1995b7ff5554bf37233c352b1fe314f4e/.agents/skills/write-project-text/SKILL.md) | 현재 정본과 원문 우선, 다른 게임에서 개발 동기나 개인 경험을 옮기지 않기, 공개 원고·번역·다운로드의 사실·수치·링크 대조 |

세 프로젝트의 [안전 연극·책임 회피 금지](../SKILL.md#안전-연극책임-회피-금지)는 LocationQuest 글쓰기와 작업에 적용한다. 게임별 설치·원본 배포 규칙은 각 저장소에서 적용한다. HeavyMach의 `tools/check_publication.py`와 HeavyMach 2의 `tools/check_docs.py`처럼 반복된 공개 문구는 검사에서 찾고 문장의 판정은 원문과 비교해 한다. LocationQuest에서는 [글쓰기 검사](../../../../verification/check_writing.py)와 [문서 링크 검사](../../../../verification/check-doc-links.mjs)를 쓴다.

## 2026-12-06 비교

| 스킬 | 날짜 | 메타카피 | 면책·얼버무림 | 자기합리화 | AI 상투문 | 과장 | 근거 없는 수치 | 보고서 형식 | 표현 목록·예시 | 검사 스크립트 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GameDev 허브 `write-project-text` | 2026-10-26 `82abaa7` | 불필요한 자기설명 삭제 | 선제적 면책 삭제. 얼버무림 규칙 없음 | 자기평가·변명 삭제 | 격언, 추상적 기여 약속, 일반 절차 나열 | 작은 기능의 큰 이름 금지, 예 4개 | 시간·비용·개선율은 근거가 있을 때만 | 문제→수정→결과, 질문에 답부터 | 제목 예 4개 | 없음 |
| HeavyMach `write-project-text` | 2026-10-28 `31c6a53d` | 허브와 같고, 작성자 준수 선언(`성과로 만들지 않는다`, `주장하지 않는다`) 삭제 | 측정값 해석을 지시하는 문장과 방어적 캡션 삭제, 진행 중이 아니면 `확인 중` 금지 | 허브와 같음 | 허브와 같음 | 허브와 같음 | 측정 대상·환경·수치로 쓰기 | 허브와 같고 설치·구현 범위 규칙 추가 | 측정 문장 예 1개 | 스킬 밖 `tools/check_publication.py`를 가리킴 |
| HeavyMach 2 `write-project-text` | 2026-11-22 `94c1175` | 작성자용 지침·준수 선언 삭제 | 선제적 면책 삭제, `확대하지 않는다` 대신 시간·기준 수치 | 자기합리화 삭제 | 반복·자기설명 삭제 | 과장 삭제 | 검사는 대상·조건·시간·결과 | 결과에 기기·판본·조건 | 참고 원문(Candidate 7.5절 사본)의 다섯 금지 유형 | 참고 원문이 다른 저장소의 공개면·관리자 문구 검사를 가리킴 |
| MachDefense `write-project-text` | 2026-11-04 `94b4a4c` | 제품 문구에 개발 과정 금지 | 방어적 설명 삭제 | 자기평가 삭제 | 불필요한 대조·문답체 삭제 | 과장된 제목 삭제 | 없음 | 결과·근거·미완료 | 없음 | 없음 |
| Grimoire `write-project-text` | 2026-11-21(Git 기록 없음) | 편집 방식·내부 절차 삭제 | 선제적 면책 삭제. 참고 원문(SaaS 2026-11-10 정본)의 면책성 카피(`자동 판정하지 않는다`, `완료를 뜻하지 않는다`) | 변명·교훈 삭제 | 참고 원문의 과잉 수사·잠언체, 추상적 기여 약속 금지 | 작은 수정에 비장한 제목 금지 | 참고 원문의 허위 구체성, `정합성을 보장합니다` 같은 선언에 조건·관측 붙이기 | 증상→원인→수정→재확인 | 참고 원문의 금지 예 | 없음. 참고 원문은 정규식을 후보 찾기로만 씀 |
| Lubyanka `write-project-text` | 2026-12-04 `72cdd49` | 사실을 미루는 예고 삭제 | 컴플라이언스 문체·준수 선언·반복 경고 삭제, 실제 제한은 조건과 결과 | 의도·노력·이전 판단 변호 삭제 | 비장한 결론, 갈등을 지우는 중립 결론 삭제 | 경구·선언 삭제 | 근거 없는 주장은 추상어로 바꾸지 않고 삭제 | 제목·도입·본문·표·캡션·결말 다시 읽기 | 바꿔 쓰기 예 5개 | 없음 |
| Lubyanka `gemini-writing` | 2026-12-02 `b235a28` | 해당 없음(모델 호출 스킬) | 해당 없음 | 지원동기·포부 지어내기 금지 | 회사 설명 재진술 금지 | 해당 없음 | 해당 없음 | 해당 없음 | 이력서 전용 금지 유형 6개 | `gemini-writing/scripts/resume_guard.py`(정규식, NFKC 정규화·서식 문자 제거, 12단어 원문 복제 검사), `test_resume_guard.py`, `draft.py`(Gemini CLI 호출) |
| Candidate `write-candidate-report` | 2026-10-23 `32a828e` | 성실성 설명·이전 답변 변호 삭제 | 법무식 면책·중복 경고 삭제, 불확실하면 `확인할 항목`·`담당자·확인 시점` | 태도 설명(`약속하지 않습니다`, `성공이라고 하지 않습니다`) 삭제 | 상투적 결론 삭제 | 과장된 선언 삭제 | 비용은 사용량 확인 뒤 계산 | 결정할 내용·비용·역할 먼저, 같은 경고 반복 금지 | 바꿔 쓰기 예 2개 | 없음 |
| LocationQuest `write-locationquest-text`(이번 전) | 2026-12-05 `cd007985` | 메타카피·준수 선언 삭제 | 면책·자기변호 삭제. 얼버무림 규칙 없음 | 자기변호에 포함 | 근거 없는 장점·문답체·경구 | AI 상투문에 포함 | 근거 없는 수치 금지 | 고객·개발 보고 한 문단 | 예 1개 | 없음 |

가장 늦게 바뀌고 범주가 가장 많은 Lubyanka `write-project-text`(2026-12-04)와 작성자 태도·측정 문장 규칙이 가장 엄격한 HeavyMach(2026-10-28)를 기준으로 삼았다. 보고서 형식은 Candidate, 제안서 금지 유형은 SaaS 정본(Grimoire 참고 원문의 2026-11-10판)에서 가져왔다.

## 가져온 규칙

| 규칙 | 출처 | LocationQuest에 둔 곳 |
| --- | --- | --- |
| 작성자 태도와 준수 선언 삭제, 측정 문장은 대상·환경·결과 | HeavyMach `마감`과 2026-10-28 기준, HeavyMach 2 | [전면 금지](../SKILL.md#전면-금지) |
| 얼버무림을 조건과 결과 또는 `확인할 항목 · 담당 · 확인 시점`으로 | Candidate | [전면 금지](../SKILL.md#전면-금지), [작업 기록과 내부 보고](../../write-locationquest-report/SKILL.md#작업-기록과-내부-보고) |
| 비장한 결론, 갈등을 지우는 문체 | Lubyanka | [전면 금지](../SKILL.md#전면-금지) |
| 면책성 카피, 허위 구체성, 절차 나열, 요구사항 재진술, 추상적 기여 약속 | SaaS 정본(Grimoire 참고 원문) | [전면 금지](../SKILL.md#전면-금지), [제안서](../../write-locationquest-report/SKILL.md#제안서) |
| 사용자 목소리를 기업·법무 문체로 순화하지 않음 | SaaS 정본 2.2절 | [전면 금지](../SKILL.md#전면-금지) 끝 문단 |
| 결정할 내용·비용·역할 먼저, 같은 경고 반복 금지 | Candidate | [첫머리](../../write-locationquest-report/SKILL.md#첫머리) |
| 예외는 파일·정확한 문장·쓰임·이유로만 두고 파일 전체를 면제하지 않음 | SaaS 정본의 이전 판(GameDev 허브 참고 원문 2.3절) | [예외 목록](../../../../verification/writing-exceptions.tsv) |
| 정규식은 후보 찾기, 판정은 문장 전체 | SaaS 화면 문구 검토, Lubyanka | [스스로 점검하는 순서](../SKILL.md#스스로-점검하는-순서) |
| 정규식 규칙 묶음, NFKC 정규화와 보이지 않는 서식 문자 제거 | Lubyanka `gemini-writing/scripts/resume_guard.py` | [검사](../../../../verification/check_writing.py) |

`resume_guard.py`의 규칙은 이력서·지원서 전용(지원동기, 회사 구조 재진술)이라 옮기지 않고 구조만 가져왔다. `draft.py`는 외부 모델을 부르는 도구라 가져오지 않았다. HeavyMach의 `tools/check_publication.py`와 다른 저장소의 공개면 문구 검사는 2026-12-06 조사 범위에서는 읽지 않았다.
