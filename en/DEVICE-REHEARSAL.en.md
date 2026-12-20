# Rehearsal on a Real Device

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../DEVICE-REHEARSAL.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD](PRD.en.md) · [Customer Demo Runbook](DEMO-SCRIPT.en.md) · [Phone Check and Field Test](FIELD-CHECK-GUIDE.en.md) · [Operator Guide](OPERATOR-GUIDE.en.md)

Run through the steps below once within 30 minutes using one phone and one laptop you’ll use for the demo. If a row differs from its expected result, capture and send what’s listed under `안 되면 보낼 것` (What to send if it fails). The automated tests on the Mac mini (Playwright Chromium and WebKit, plus Chrome for Mac under mobile test conditions) couldn’t verify these items. The people responsible marked them for testing on a real device or in the field. See the [table at the bottom](#collected-evidence-and-sources) for sources.

This runbook reflects the state of the production site (`https://locationquest.rainmaker8492.workers.dev`) on 2026-12-06. The participant AI integration (`/mcp`, the endpoint Claude and ChatGPT use to read game records) was enabled on 2026-12-07. The privacy policy is closed, so the game doesn’t ask for location consent before opening the camera. If the rehearsal location is more than 15m from the photo spot, the photo goes to an operator for review.

## Day-Before Preparation

| Preparation | What to check |
| --- | --- |
| Operator account and password | [Initial setup in the Operator Guide](OPERATOR-GUIDE.en.md#initial-setup). Operators sign in at `/admin/login` with a username and password. For an account without a password (the preconfigured `admin`), the password entered at first sign-in becomes the account’s password. Other operators sign in with accounts the super admin creates in `계정·권한` (Accounts and permissions). |
| Phone settings | Use Safari on iPhone and Chrome on Android. Turn off Low Power Mode (on iPhone it caps the 3D map at 30 frames per second). Turn off silent mode and set the volume to at least halfway. Leave the text size at its default. |
| Screen reader shortcut | On iPhone, go to `설정` (Settings) → `손쉬운 사용` (Accessibility) → `손쉬운 사용 단축키` (Accessibility Shortcut) → `VoiceOver` (press the side button three times). On Android, go to `설정` (Settings) → `접근성` (Accessibility) → `TalkBack` → shortcut (hold both volume buttons for 3 seconds). With the screen reader on, swipe right to move to the next item and double-tap to activate it. |
| Delete records | Rehearsal records are stored in the production database. Use a private window as described in the [demo runbook](DEMO-SCRIPT.en.md#by-the-day-before). When you finish, delete the records from that window via `내 기록` (My records) → `저장된 내 정보` (My stored information) → `계정 지우기` (Delete account). |

## 30-Minute Runbook

| Time | Task | Device |
| --- | --- | --- |
| 0:00 | [Setup](#000-setup) | Phone, laptop |
| 0:02 | [Phone check](#002-phone-check), covering camera permission, location accuracy, and 3D map load time and frame times | Phone |
| 0:06 | [Join and take the first photo](#006-join-and-take-the-first-photo), covering camera permission and capture, text legibility in the photo, location status, and sound | Phone |
| 0:11 | [3D map rendering time](#011-3d-map-rendering-time) | Phone, laptop stopwatch |
| 0:14 | [Screen reader](#014-screen-reader), covering reading order, focus when the camera opens, and a single submission announcement | Phone |
| 0:20 | [Operator photo review](#020-operator-photo-review), plus sound and vibration on the success screen | Laptop, phone |
| 0:26 | [Maximum device text size](#026-maximum-text-size-on-the-device) | Phone |
| 0:28 | [Time remaining alerts](#028-time-remaining-announcement), once each for `마감 임박` (Deadline approaching) and `제출 시간 종료` (Submission time ended) | Phone |
| 0:30 | Send the output from `결과 복사` (Copy results) in `/check` and anything you captured during the rehearsal. Delete the account. | Phone |

Run the field check (a photo within 15m) and test the Claude and ChatGPT integration [separately](#checks-outside-the-30-minute-walkthrough) outside the 30-minute rehearsal.

### 0:00 Setup

1. Open `https://locationquest.rainmaker8492.workers.dev/check` in a private window on the phone (Safari `탭` (Tabs) → `개인 정보 보호` (Private), Chrome `새 시크릿 탭` (New Incognito Tab)).
2. On the laptop, open `https://locationquest.rainmaker8492.workers.dev/admin/login` and sign in with the operator username and password. The dashboard opens, and the session lasts 12 hours.
3. Open a stopwatch on the laptop.

### 0:02 Phone Check

Tap `점검 시작` (Start check) and grant camera and location permissions. The check ends after the 3D map covers the screen and disappears. Review the results, tap `결과 복사` (Copy results), and paste them into a notes app. The results exclude coordinates and photos. [How to run the check](FIELD-CHECK-GUIDE.en.md#phone-checks) · [Criteria](FIELD-CHECK-GUIDE.en.md#3d-map-frame-timing)

| Row | Expected result | What to send if it fails |
| --- | --- | --- |
| Camera | The permission prompt appears once. `정상` (OK), `뒤쪽, 가로×세로(긴 쪽 1200 이상), 걸린 초` (Rear camera, width×height (long side at least 1200), elapsed seconds) | Screenshot of the permission prompt and the result row |
| Photo storage | `정상` (OK), size and elapsed seconds | Result row |
| Location | `정상` (OK), location error of 30m or less, and distance to the nearest photo spot. If the error exceeds 30m indoors, run the check again near a window or outside. | Result row and where you stood (indoors or outdoors) |
| 3D map | `…초에 열림` (Opened in … seconds). Under mobile test conditions on the Mac mini, it took 2.8~4.7 seconds. The [rendering canonical spec](design/RENDERING-STRATEGY-CANON.en.md#measurements-on-this-map) sets an upper limit of 3.5 seconds. Record the value as shown. | Result row |
| 3D descent, ground-level view, and overhead view | All three rows show `정상` (OK) if p95 is 25ms or less (at 60 frames per second, no more than one frame is missed) | Result rows. No measurements have been taken on a real phone yet. |
| Vibration | Android shows `울림` (Vibrated), and you can feel it in your hand. iPhone shows `참고` (For reference) because Safari lacks web vibration support. | Whether you felt no vibration on Android |
| Storage space | At least 100MB. If `문제` (Problem) appears only in a private window, recheck this row in a regular window. | Result row |

### 0:06 Join and Take the First Photo

In `/check`, tap `게임 열기` (Open game) → `참가하기` (Join) on the `경안천 한 바퀴` (Gyeongancheon Stream Loop) start screen → `가입하지 않고 시작` (Start without signing up) on the signup and sign-in screen (tap `회원가입` (Sign up) to see the signup flow) → `미션 수락` (Accept mission) (if you’re far away, the game suggests `길 찾기` (Get directions) first, and a second tap accepts the mission) → `카메라 열기` (Open camera) → `사진 찍기` (Take photo) → `사진 제출` (Submit photo). This matches steps 3~5 of the [field test procedure](FIELD-CHECK-GUIDE.en.md#phone-checks).

| Check | Expected result | What to send if it fails |
| --- | --- | --- |
| Camera permission | If the permission prompt appears, grant access. If you deny access, the game displays `카메라 권한이 꺼져 있습니다. 브라우저 설정에서 카메라를 켜세요.` (Camera access is off. Enable it in your browser settings.) | The message shown and a screenshot |
| Camera screen | The rear camera view fills the screen. The time remaining appears at the top, followed by the mission text. Below that are `촬영 지점까지 약 …m` (About …m to the photo spot), `사진 찍기` (Take photo), and `카메라 닫기` (Close camera). | Screenshot |
| Photo | In the preview, you can read text on a sign or notice 1~2m away. Some missions ask you to photograph text, such as a bus stop number. | Screenshot of the preview |
| Location status | The distance to the photo spot appears. If the location error exceeds 30m, the game displays `위치 오차가 약 …m입니다. 하늘이 보이는 곳에서 잠시 기다리세요.` (The location error is about …m. Wait a moment where you can see the sky.) | The status row and where you stood |
| Location after capture | After you tap `사진 찍기` (Take photo), the location status changes to `촬영 지점 안에서 찍었습니다.` (Photo taken within range of the photo spot.) or `촬영 지점까지 약 …m입니다. …` (You’re about …m from the photo spot. …). The game attaches only a location fix obtained within 30 seconds before capture. If the fix is older, the game spends 4 seconds trying to get a fresh one. Stand still with the camera open for more than 30 seconds, then take another photo. If the game can’t get a fresh fix, it displays `위치를 확인하지 못했습니다. 사진을 제출하면 운영자가 확인합니다.` (We couldn’t verify your location. An operator will review the photo if you submit it.) [Automatic approval criteria](QUEST-SYSTEM-CANON.en.md#capture-radius-and-metadata) | The message you saw after standing still and taking the photo, and how long you waited |
| Submission | `사진 보내는 중` (Sending photo) → `제출 확인 중` (Verifying submission) → `기한 내 사진 접수 · 시각` (Photo received before the deadline · time) and `사진 심사 중` (Photo under review). You can tap `다음 미션 보기` (View next mission) right away. | The button where you got stuck and the error message |
| Sound and vibration | Accepting a mission plays two rising notes, the shutter clicks twice, and a bell sounds when the submission is received. Android also vibrates. On iPhone, the silent switch mutes the sounds. [Sound table](design/UI-CANON.en.md#sound-and-vibration) | When the sound failed to play |

If an error appears on screen, the operator screen also logs the error type and browser under `현장 오류` (Field errors). Return to `/check` via `내 기록` (My records) → `휴대폰 점검` (Phone check) and select `됨` (Worked) or `안 됨` (Failed) for opening the course, accepting the mission, and submitting the photo.

### 0:11 3D Map Rendering Time

At the bottom of the mission screen, tap `코스 보기` (View course), then start the stopwatch the moment you tap `3D 지도에서 보기` (View on 3D map).

| Check | Expected result | What to send if it fails |
| --- | --- | --- |
| First render | The 3D scene appears in about the same time as the `3D 지도` (3D map) value in `/check`. The map builds and renders one terrain tile at the current viewpoint first, so you initially see the photo spot pin, nearby buildings and roads, and Gyeongancheon Stream. The lighting matches the local time in Gwangju. If it’s nighttime, try switching to `아침` (Morning). | A 30-second screen recording starting when you tap |
| Surrounding terrain | Nearby terrain tiles load in sequence until no blank terrain (gray or black) remains out to the edges of the screen. Record the time when that happens. With headless software rendering on the Mac mini, some terrain had rendered by 15 seconds and most by 30 seconds (see the screenshot captions in the [demo runbook](DEMO-SCRIPT.en.md#10-minute-walkthrough)). If blank terrain remains after 30 seconds on a phone using its GPU, send the recording. | The same screen recording and the times of the first render and full coverage |
| Controls | Drag to pan, twist with two fingers to rotate, spread two fingers to zoom in, and slide two fingers up or down to tilt. The map moves smoothly while you drag. | A screen recording showing the gesture that stutters |
| My location | Tap `내 위치` (My location). Outside Gwangju, a message says you’re off the map. Inside Gwangju, a marker appears where you’re standing. | The displayed location and your actual location |
| Memory | From the `개발자용` (Develop) menu in Safari on the Mac, attach Web Inspector to the map tab on the iPhone. Enable `Memory` in `Timelines`, press ⌘R to reload the Gyeongan Market map (`/game-map/index.html?view=3d&spot=37.409817,127.258279&name=경안시장`), and record until 10 seconds after the view reaches ground level. In all three runs, the page stays open without reloading, and `3D 지도가 중단됐습니다.` (The 3D map stopped.) never appears. Then move around the map for 1 minute with it open. The page stays open without reloading on its own. ([How to measure on a real device](design/RENDERING-STRATEGY-CANON.en.md#how-to-measure-on-a-physical-device)) | Peak memory, when the memory pressure indicator appeared, when the page reloaded, the reading and action immediately before the reload, and the device and iOS version |

### 0:14 Screen reader

Turn on VoiceOver or TalkBack. Return to the course screen and accept the next mission (Gyeongan-dong Post Office). [Automated check results](AUDIT-FOLLOWUP.en.md#webkit-accessibility-checks-and-region-button-order)

| Check | Expected result | What to send if it fails |
| --- | --- | --- |
| Mission screen reading order | Starting at the top, swipe right to hear `본문으로 이동` (Skip to main content) → `LocationQuest` → `지도` (Map) → `순위` (Rankings) → `내 기록` (My record) → `소리` (Sound) → map image (`… 촬영 지점과 현재 위치 지도` (… map of the photo spot and current location)) → place name (heading) → `남은 시간` (Time remaining) and the remaining minutes and seconds → mission instructions → distance → `3D 지도` (3D map) → `길 찾기` (Directions) → `카메라 열기` (Open camera) → `코스 보기` (View course) → `이 장소 건너뛰기` (Skip this place) | A note with the exact order you heard or a screen recording with audio |
| Time remaining | While you leave the screen alone, the screen reader stays quiet as the seconds tick down. | The text it kept reading |
| Focus when opening the camera | Double-tap `카메라 열기` (Open camera). The camera opens and the screen reader immediately reads `사진 찍기` (Take photo). As you swipe, it reads only the time remaining, mission instructions, distance, `사진 찍기` (Take photo), `카메라 닫기` (Close camera), and `이 장소 건너뛰기` (Skip this place). It skips the hidden top bar and map (`본문으로 이동` (Skip to main content) can still be read). | What you heard immediately after opening the camera and what the screen reader read from the hidden screen |
| Submission announcement | After `사진 찍기` (Take photo) → `사진 제출` (Submit photo), the screen reader reads `기한 내 사진 접수` (Photo received before the deadline) and the time once. The check fails if you hear the announcement two or more times or miss it entirely. | The number of times you heard it and what it said |
| Region buttons | Use `다음 미션 보기` (View next mission) → `LocationQuest` at the top to return to the home screen, then swipe to the city map under `다른 코스` (Other courses). On the map, the screen reader reads from top to bottom in this order. `남종 1개 코스` (Namjong, 1 course) → `남한산성 1개 코스` (Namhansanseong, 1 course) → `퇴촌` (Toechon) → `시내` (City center) → `초월` (Chowol) → `태전·오포` (Taejeon and Opo) → `신현` (Sinhyeon) → `곤지암` (Gonjiam) → `도척` (Docheok). The number is the course count for the region. | The order you heard |
| Navigating between screens | You may hear the new screen title once (the Next.js route announcement). If you hear the same title twice, note it. | The screen whose title you heard twice |

When finished, accept the next mission (Gyeongan-dong Administrative Welfare Center, 10-minute time limit) from the course screen and **write down when you accepted it.** The [time remaining announcement](#028-time-remaining-announcement) is due 8 minutes later. Turn off the screen reader and leave the mission screen open.

### 0:20 Operator photo review

[Operator Guide 1. Sign in](OPERATOR-GUIDE.en.md#1-login) · [7. Photo review](OPERATOR-GUIDE.en.md#7-photo-review)

| Check | Expected result | What to send if it fails |
| --- | --- | --- |
| Photo review | In `오늘 할 일` (Today's tasks), select `심사할 사진` (Photos to review) → the two photos you just submitted. The distance to the photo spot, location accuracy, and EXIF status are visible. Enter the reason for your decision and approve the photos. | A screenshot of the photo review screen |
| Success screen | On your phone, open `내 기록` (My record) → `광주종합터미널` (Gwangju Bus Terminal). The stamp, the course progress lighting up, `+10점` (+10 points), and the new rank (if you move up) appear in sequence within 1.3 seconds, with sounds in the same order. Android also vibrates. Reopening the screen does not replay the feedback. After checking, use the browser's Back button twice to return to the Gyeongan-dong Administrative Welfare Center mission screen. | Which sounds or vibrations were missing, and a screen recording |

If you can reopen the success screen with the iPhone's silent switch on, check that it stays quiet. No one has heard the sound on a physical phone yet.

### 0:26 Maximum text size on the device

| Device | What to do | Expected result |
| --- | --- | --- |
| iPhone | In Safari's address bar, select `가가` (page settings) → the highest zoom level. The site sets font sizes in rem and does not use `-apple-system-body`, so it does not follow the iOS `더 큰 텍스트` (Larger Text) setting. If changing that setting leaves the text unchanged, that is the current behavior. | The mission and home screens have no horizontal scrolling. Button text stays visible and does not overlap. The top bar stays on one line. |
| Android | Go to `설정` (Settings) → `디스플레이` (Display) (or `접근성` (Accessibility)) and set the font size to the largest option. If the text in Chrome stays the same size, go to Chrome `설정` (Settings) → `접근성` (Accessibility) and set the text size to the largest option. | Same |

If the check fails, send a screenshot showing the clipping or overflow and the zoom level you selected. On 2026-12-05, Chromium at 200% zoom and 320px width showed no horizontal overflow, low contrast, or undersized tap targets ([record](AUDIT-FOLLOWUP.en.md#a-pixel-art-neighborhood-map-for-the-participant-screens), [390px check](AUDIT-FOLLOWUP.en.md#390px-accessibility-check)). After checking, restore the default size.

### 0:28 Time remaining announcement

Turn the screen reader back on and wait on the Gyeongan-dong Administrative Welfare Center mission screen.

| When | Expected result | What to send if it fails |
| --- | --- | --- |
| 8 minutes after acceptance (2:00 remaining) | The screen reader reads `마감 임박` (Deadline approaching) once. The time remaining field turns red. | The number of times you heard it and whether you switched to another app in the meantime |
| 10 minutes after acceptance (0:00) | The screen reader reads `제출 시간 종료` (Submission time expired) once, and the timeout sound plays (two ticks and a descending tone). The mission times out and can be accepted again once. | The number of times you heard it and what it said |

When finished, send the output from `결과 복사` (Copy results) on `/check`, the times you noted during this walkthrough, and the screen captures you took. In that window, go to `내 기록` (My record) → `저장된 내 정보` (My saved information) → `계정 지우기` (Delete account) to clear the rehearsal records.

## Checks outside the 30-minute walkthrough

| Item | When to check | Expected result | What to send if it fails |
| --- | --- | --- | --- |
| Operator on-site verification | When you visit the photo spot with the place manager role. [Guide section 15](OPERATOR-GUIDE.en.md#15-verify-place-features) | If you are within 15m of the photo spot and the reported location error is 30m or less, taking a photo with `사진 찍고 확인하기` (Take photo and verify) enables `확인 결과 저장` (Save verification result). Beyond 15m, the button stays disabled and the distance appears. Saving a positive result writes to the production database, so save it only after verifying the spot in person. | The disabled Save button and the distance line, plus where you were actually standing |
| Participant auto-approval within 15m and location error | At the first three stops on the Gyeongancheon Stream loop. [Field test](FIELD-CHECK-GUIDE.en.md#field-test) | Photos submitted within 15m show `미션 성공` (Mission complete) after a short delay. Photos submitted from 30m away go to review. Check whether the distance shown in photo review matches where you were standing. | The distance shown under `현장 결과` (Field results) on the operator screen and where you were actually standing |
| Claude and ChatGPT connection | When participant AI connections (`/mcp`) are enabled (starting 2026-12-07). [Connection guide](AI-CONNECT-GUIDE.en.md) | With a registered account, follow `내 기록` (My record) → `AI 연결` (AI connections) → `Claude·ChatGPT에 연결하는 방법` (How to connect to Claude and ChatGPT). The same instructions appear at the bottom of the home screen and in `AI 채팅` (AI chat). The connection screen opened by the AI app lists three permissions and shows `연결하기` (Connect). After connecting, the app name appears under `AI 연결` (AI connections) in `내 기록` (My record). After you select `끊기` (Disconnect), the app loses access to your records. Add the ChatGPT connection only from a desktop browser. | A screenshot of the connection screen and the error message from the AI app |
| KakaoTalk in-app browser and home screen icon | If you have time. See the last table in [Phone checks](FIELD-CHECK-GUIDE.en.md#phone-checks). | When you open `/check` in KakaoTalk, `브라우저` (Browser) shows `문제` (Issue) and tells you to open the page in another browser. When you open `/check` from the home screen icon, `홈 화면` (Home screen) shows `정상` (OK). | The output from `결과 복사` (Copy results) in both cases |
| Other operating system | If you used an iPhone, repeat on Android (or vice versa) | Same sequence and expected results | Same |

## Collected evidence and sources

| Item | Where it was recorded | Automated coverage |
| --- | --- | --- |
| Camera permission and photo capture | [Server record — phone checks](evidence/server-record.en.md#phone-check-and-photo-size), [Capture on one screen](AUDIT-FOLLOWUP.en.md#taking-a-photo-and-checking-the-result-on-one-screen) | Test camera in Chrome on Mac and Playwright Chromium. WebKit used a drawing as the camera feed ([demo walkthrough](DEMO-SCRIPT.en.md#10-minute-walkthrough)). |
| 3D map loading, frame rate, and memory | [Graphics record](evidence/verification.en.md#map-memory-and-stutter-while-loading-the-surrounding-area--2026-12-05), [Server record — 3D map frame measurements](evidence/server-record.en.md#3d-map-frame-measurements), [Rendering canonical spec](design/RENDERING-STRATEGY-CANON.en.md#measurements-on-this-map) | Chrome on a Mac mini M4 Pro (390×844, CPU throttled to one-quarter speed) and WebKit with iPhone 15 settings. The tests used the Mac's graphics chip. |
| Location error and the 15m decision threshold | [Auto-approval by photo location](AUDIT-FOLLOWUP.en.md#automatic-approval-based-on-capture-location), [Mission location and my location](AUDIT-FOLLOWUP.en.md#showing-the-mission-location-and-my-location-on-the-game-map), [Location correction plan](QUEST-SYSTEM-CANON.en.md) | Preset test locations (5m, 14m, 16.5m, 60m error, no location) |
| VoiceOver and TalkBack reading order, single announcements, camera focus, and region button order | [Automated accessibility checks for participant screens](AUDIT-FOLLOWUP.en.md#automated-accessibility-checks-for-participant-screens) | Chromium accessibility tree and WebKit (iPhone 15 settings) checks for accessible names, tab order, focus indicators, and contrast ([WebKit checks](AUDIT-FOLLOWUP.en.md#webkit-accessibility-checks-and-region-button-order)). The actual spoken output still needs to be checked with a screen reader. |
| Maximum text size on the device | [390px accessibility check](AUDIT-FOLLOWUP.en.md#390px-accessibility-check) | Chromium at 200% zoom and 320px width |
| Operator on-site verification (photo within 15m) | [Guide section 15](OPERATOR-GUIDE.en.md#15-verify-place-features) | Playwright Chromium virtual camera and preset locations (40m, 3m) |
| Sound and vibration | [Sound and vibration record](AUDIT-FOLLOWUP.en.md#sound-and-vibration), [Success moment](AUDIT-FOLLOWUP.en.md#the-success-animation-and-collection-goals) | Rendered audio waveform and one vibration request in the Chrome test |
| Camera in KakaoTalk and adding to the home screen | [A new player's first mission](AUDIT-FOLLOWUP.en.md#a-new-players-first-mission), [Reading the public URL](AUDIT-FOLLOWUP.en.md#ai-app-connection-guide-and-search-and-share-previews-for-the-public-url) | Checks using the KakaoTalk browser name, and Chromium's install detection |
| Claude and ChatGPT connection | [Participant AI connection guide](AI-CONNECT-GUIDE.en.md), [Connection guide canonical spec](USER-LLM-CANON.en.md#connection-guide) | Connection screen in a disposable app with MCP enabled. Live AI account connections remain untested (participant AI connections are disabled on the production URL). |

When the results come in, record them by device in [Physical device check screens and steps](AUDIT-FOLLOWUP.en.md#real-device-check-screen-and-steps).
