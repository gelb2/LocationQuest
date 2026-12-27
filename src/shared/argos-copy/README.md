# 아르고스 문구

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../../PRD.md) · 정본: [아르고스 문구](../../../design/BATTLE-CANON.md#아르고스-문구)

[칸 검사와 올리고 내려받는 형식](contract.mjs)은 운영 화면과 서버가 함께 쓴다. [저장소 문구 목록](defaults.json)은 `node scripts/argos-copy-defaults.mjs`로 게임의 네 언어 판과 [더한 문구 목록](../../../game-map/src/battle/copy/more/list.json)에서 만든다.

말풍선·왼쪽 로그·브리치·결산 판의 글은 [말풍선·로그 검사](talk.mjs)가 본다. [저장소 글](talk-defaults.json)과 [자리 이름](talk-slots.json)도 같은 명령이 [자리 표](../../../game-map/src/battle/copy/slots.js)에서 만든다. 정본: [말풍선·로그 문구](../../../design/BATTLE-CANON.md#말풍선로그-문구)

[새 장소의 자리](own-places.mjs)는 저장한 게임모드 코스에서 읽어 더한다.
