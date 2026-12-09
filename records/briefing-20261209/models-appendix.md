# 별첨: 사용한 AI 모델

[기록](../../CANONICAL.md#문서-등급) · 2026-12-09 · [LocationQuest PRD](../../PRD.md) · [기술 브리핑 한 장 요약](summary.md)

2026-12-09 · 근거: Claude Code 대화 기록(`~/.claude/projects/` 아래 LocationQuest 조정 세션 본문과 하위 에이전트 241개 기록), Codex 실행 기록(`~/.codex/sessions/`), 저장소 커밋 꼬리말

## 모델별 사용처

실제 작업은 Claude Opus 5.5와 Codex gpt-6.2-sol 두 모델이 했습니다. Astra와 Fable은 아래처럼 시작 직후 한 번씩 거쳤을 뿐 산출물에 기여하지 않았습니다.

| 도구 | 모델 | 쓴 곳 |
| --- | --- | --- |
| Claude Code | Claude Opus 5.5 | 조정 세션 전체와 하위 에이전트 대부분. Claude 꼬리말이 있는 커밋 368개(9f5c65e8 기준, 병합 제외 352개 + 병합 16개)가 모두 Opus 5.5 |
| Claude Code | Claude Haiku 5.5 | 하위 에이전트 1개(웹 문서 읽기 도구, 사진·자료 라이선스 확인, 12-07) |
| Codex | gpt-6.2-sol | 12-02~12-04 초기 구현과 12-07 실기기 확인(아이폰 미러링·갤럭시), 전수 진단 |
| Codex | gpt-6-astra | 12-02 첫 Codex 세션의 첫 대화 1회 |
| Claude Code | Claude Fable 5.2 | 12-07 서울 진단 에이전트 4개를 띄웠다가 한도에 걸려 바로 멈춤. 결과물 없음 |

## 확인한 내용

- **Opus 5.5:** 조정 세션 본문의 응답 기록 8,364개가 모두 Opus 5.5입니다. 하위 에이전트 기록 가운데 주 모델이 Opus 5.5인 것이 115개입니다.
- **Astra:** 2026-12-02 20:35에 시작한 첫 Codex 세션이 gpt-6-astra로 열렸습니다. 첫 대화 1회(게임데브 허브 하위 저장소 조사, 도구 호출 22번, 근거 자료 66개를 LocationQuest에 모음)를 이 모델로 했고, 다음 대화부터 같은 세션 안에서 gpt-6.2-sol로 바뀌어 67회를 이어 갔습니다. LocationQuest 기능 구현, 지도, 서버, 문서에는 Astra를 쓰지 않았습니다. 이 첫 대화는 다른 게임 저장소 자료 66개를 LocationQuest에 모은 사전 조사였고, 다른 게임 자료 폴더 `references/`는 그다음 커밋(12-03 00:49, `e8f9116f`)에서 처음 들어갔습니다.
- **Fable:** 2026-12-07 서울 확장 진단 에이전트 4개를 Fable 5.2로 띄웠습니다. 4개 모두 첫 요청에서 Fable 사용 한도 오류(HTTP 429)로 멈췄고, 같은 지시로 Opus 5.5에서 다시 띄워 진단을 끝냈습니다. Fable이 만든 결과물은 없습니다.
- **Sonnet:** LocationQuest 기록에는 없습니다.
- 12-02 20:35~12-04 12:42의 커밋 77개에는 Claude 꼬리말이 없습니다. 같은 기간 Codex 기록과 시각이 맞아 Codex(gpt-6.2-sol) 작업입니다.
