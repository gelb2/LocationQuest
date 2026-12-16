# Presentation notes: 30-minute briefing agenda (product)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/presenter-notes.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-09 · Baseline commit on develop `9f5c65e8` · Chapter order follows the reading order in the [one-page summary](summary.en.md)

The production URL is offline, so we'll demo a disposable local app on the laptop (with real courses loaded) and use 13 [demo screenshots](../../../evidence/demo/) (2026-12-06, phone 390px · desktop 1280px). The screenshots predate the sign-up screen (12-07). We'll open the 3D map using a local map server.

| Time | What to say | What to show |
| --- | --- | --- |
| 0:00~2:00 | One-line summary: We built a mobile web app for walking 30 courses in Gwangju and submitting photos, an operator site, an AI integration, and a citywide 3D map of Gwangju in six days. We took production offline on 12-07 | Home screen screenshot (8 stops on the Gyeongancheon Stream loop) |
| 2:00~7:00 | Participant flow and timing rules: Viewing an offer makes 0 writes, the server locks in the deadline on acceptance, and the screen only refreshes the display, like `CADisplayLink` | Local app at phone size: Course → `미션 수락` (Accept Mission) (starts the 13-minute timer) → `카메라 열기` (Open Camera) → `사진 제출` (Submit Photo) → `사진 심사 중` (Photo Under Review) and the next mission |
| 7:00~10:00 | Review rules: Automatic approval uses 15m, 30m, and 30 seconds. There are 4 reasons to hold a submission for review. The demo location is outside 15m, so it goes to an operator | Operator home screen → Photo review (distance 30,518m, accuracy, EXIF status) → Result `+10점` (+10 points) → Rankings |
| 10:00~17:00 | Map: Answer to “Wouldn't it be like The Sims if you brought the camera down to street level?” Opening a mission brings the camera down from above the neighborhood to the photo spot and centers the subject. Chapter 2 covers the 556 tiles, the draw distance, and the level of detail by distance | 3D map: Camera descent to Gwangju Bus Terminal, distant terrain seen from above |
| 17:00~21:00 | Source data and course rules: 15m for the two data sources, 8m for transit stops, half the stops, walking routes that cross streets only at crosswalks, and cross-checking place stories against their sources | Yellow dots on the course map (walking route), plus place facts and sources on the success screen |
| 21:00~25:00 | How decisions were made: The PRD quotes the user's policy decisions verbatim, and the canonical spec records development decisions in one place. Table of decisions changed by user instructions (added an authenticator app, then removed it after “Did I tell you to do this crap?”, and 100 places were missing from the 3D list after validation was turned off) | Chapter 4 timeline in 4.1 and table in 4.2.6 |
| 25:00~28:00 | Limits: 9 of 12 location spoofing tests passed, 0 of 232 places were verified on site, 3D frame rate was never measured on a physical iPhone, and the ChatGPT integration was never tested with a real account (Chapter 3, Section 6) | Chapter 4 location spoofing table in 4.3 |
| 28:00~30:00 | Questions. How work was split among agents and the deployment queue (Chapter 3), minimum baseline | Baseline chapter |
