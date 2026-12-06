# 공통 UI

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../../PRD.md) · 정본: [UI의 글자·여백·버튼](../../../design/UI-CANON.md#글자여백버튼)

업무와 무관하게 여러 화면에서 쓰는 버튼, 링크, 알림과 소리다.

| 파일 | 담당 정본 |
| --- | --- |
| [`ButtonLink.tsx`](ButtonLink.tsx), [`Link.tsx`](Link.tsx), [`Icon.tsx`](Icon.tsx), [`ConnectionNotice.tsx`](ConnectionNotice.tsx) | [글자·여백·버튼](../../../design/UI-CANON.md#글자여백버튼) · [링크를 미리 읽는 범위](../../../WEB-ARCHITECTURE-CANON.md) |
| [`sound.ts`](sound.ts), [`sound-synth.ts`](sound-synth.ts), [`SoundToggle.tsx`](SoundToggle.tsx), [`CueOnce.tsx`](CueOnce.tsx) | [소리와 진동](../../../design/UI-CANON.md#소리와-진동) |
| [`FailureReports.tsx`](FailureReports.tsx), [`report-failure.ts`](report-failure.ts) | [현장 시험의 화면 오류](../../../FIELD-CHECK-GUIDE.md#현장-시험) |
| [`kept-input.ts`](kept-input.ts), [`SignOutForm.tsx`](SignOutForm.tsx) | [편집 입력 보존](../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본) |
| [`InstallButton.tsx`](InstallButton.tsx), [`ManifestLink.tsx`](ManifestLink.tsx) | [웹과 지도의 홈 화면 추가](../../../PRD.md#첫-시험-범위) |
| [`PublicFrame.tsx`](PublicFrame.tsx) | 참가자 사이트의 머리말·알림·바닥글. `/admin` 운영 사이트에는 그리지 않는다. [브라우저 BFF와 응답](../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답) |
