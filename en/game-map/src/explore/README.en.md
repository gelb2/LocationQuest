# Exploration Features of Normal Mode

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../game-map/src/explore/README.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [PRD](../../../PRD.en.md) · Canonical Spec: [Seoul tour courses](../../../QUEST-COURSE-CANON.en.md#seoul-sightseeing-courses)

Each feature uses one folder. Code in this folder does not import `battle/` or `game-mode/`. From outside, only each folder's `index.js` is called.

| Folder | What it does | Rules |
| --- | --- | --- |
| [courses](../../../../game-map/src/explore/courses/) | Viewing Seoul tour courses | [Course rules](../../../QUEST-COURSE-CANON.en.md#seoul-sightseeing-courses) · [Screen](../../../design/UI-CANON.en.md#seoul-sightseeing-course-screen) |
| [events](../../../../game-map/src/explore/events/) | Seoul events held near the place being viewed | [Data](../../../SOURCE-PIPELINE-CANON.en.md#collecting-district-news) · [Screen](../../../design/UI-CANON.en.md#seoul-events-on-the-map) |
