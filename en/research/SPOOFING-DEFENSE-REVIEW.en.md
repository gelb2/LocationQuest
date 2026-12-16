# Location Spoofing Defense Review

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/SPOOFING-DEFENSE-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-06 · [PRD LQ-03](../PRD.en.md#first-trial-scope) · [Location and Photo Validation](../QUEST-SYSTEM-CANON.en.md#capture-radius-and-metadata) · [Time Limits and Photo Intake](../TIMED-QUEST-EVIDENCE-CANON.en.md) · [Photo Verification Investigation](PHOTO-EVIDENCE-REVIEW-20261203.en.md)

**The web app currently cannot prevent location spoofing.** The server receives the location and photo data the browser sends. On 2026-12-06, a disposable local app automatically approved submissions using developer tools location overrides, coordinates sent directly to the submission API, gallery photos, and a virtual camera. The web app flags four things: reuse of the same file, movement above the speed threshold, a covered lens, and submission of the exact published coordinates. It sends these cases to an operator for review without rejecting them. Location spoofing defenses for the iOS and Android apps included in the user's estimate have yet to be developed. The user decides whether to proceed.

## 1. When the Web App Is Enough and When a Native App Is Needed

**When the web app is enough**

- When scores only count toward the game record and cannot be exchanged for money or prizes. This is the current policy ([PRD LQ-04](../PRD.en.md#first-trial-scope)). Spoofing a location can earn rankings, grades, and neighborhood stamps.
- When automatic approval is off and an operator reviews every photo. A super admin turns it off in the [Operations Switches](../OPERATOR-SECURITY-CANON.en.md#operations-switches). The operator checks whether the photo meets the mission requirements. The operator preview strips metadata, so the operator cannot use the photo to verify when it was taken.
- When it is enough to flag reuse of the same photo, instant jumps between locations, a covered lens, or submission of the exact published coordinates. All four cases currently go to an operator for review.

**When a native app is needed**

- When location spoofing has financial stakes, such as cash awards or prizes. The PRD leaves actual cash awards and payouts to a separate decision about public operations.
- When automatic approval must stay on and participation from home must be prevented. One account using overridden locations submitted photos for all 8 stops on the Opo course in 4.5 minutes. It waited just 3 seconds longer than the travel threshold for each leg, and all 8 submissions were automatically approved. The mission time limits for that course add up to 110 minutes.
- When previously saved photos and gallery photos must be excluded. The web server cannot tell whether a file came from the on-screen camera, and a virtual camera went through that same capture path.

**What a native app adds**

- The Android app uses `Location.isMock()` to detect locations supplied by mock location apps. With Play Integrity, the server checks whether a request came from an unmodified app recognized by Play and a certified device. The default quota is 10,000 requests per day across the app. If 1,000 participants each complete one 8-stop course in a day, photo submissions alone account for 8,000 requests, or 80% of the quota. Checking mission acceptance too, or serving more participants, requires applying for a quota increase.
- The iOS app uses `CLLocationSourceInformation.isSimulatedBySoftware` (iOS 15 or later) to detect software-generated locations and App Attest to check whether a request came from an unmodified app. Apple says to check for compatibility and skip App Attest on unsupported devices. Those devices get the same checks as the current web app.
- Requiring photos to be taken with the in-app camera removes the option to select them from the gallery.

**What remains with a native app**

- Devices with an OS modified by rooting or jailbreaking. Apple says attackers who modify the OS can bypass restrictions, and Google advises against relying solely on Play Integrity.
- Having someone else take the photo on site and sharing an account. Location and device signals cannot distinguish these cases.
- Server-side rules for things like photo reuse and travel speed are still needed with a native app.

The current Android release candidate opens the web app in a Trusted Web Activity. The shell in the repository contains only a manifest and the `androidbrowserhelper` dependency. It has no location or integrity code, so it gets locations through Chrome's web geolocation API. The Android features above require new native code. [Android Release Candidate](../ANDROID-DELIVERY-CANON.en.md)

## 2. Current Web Location and Photo Checks

A photo submission is automatically approved if it is within 15m of the capture point, the reported location accuracy is within 30m, and none of the holds below apply. A hold sends the submission to an operator for review. [Automatic Approval Criteria](../QUEST-SYSTEM-CANON.en.md#capture-radius-and-metadata)

| Stage | Check | Criteria | If the check is not met | Source code |
| --- | --- | --- | --- | --- |
| Mission acceptance | Current location | The server does not receive the location. If the participant is within 15m of the capture point, the UI shows `미션 수락하고 카메라 열기` (Accept mission and open camera). If the participant cannot walk there within the time limit, it shows `길 찾기` (Get directions) first. | UI guidance only. The acceptance API accepts requests without a location. | [Acceptance API](../../src/app/api/runs/[runId]/quests/route.ts) · [Mission Offer Screen](../../src/features/start-quest/ui/QuestOfferPanel.tsx) |
| Photo submission | Capture session | The server creates a 2-minute session when the camera opens. Upload and intake must finish within that session. | Rejects with 409 `CAPTURE_EXPIRED` | [Intake Function](../../db/migrations/003_evidence_receipts.sql) |
| | Deadline | The database time read after acquiring the lock is at or before the deadline. | Rejects with 409 `DEADLINE_PASSED` | Same function |
| | Distance 15m and accuracy 30m | The server uses the latitude and longitude sent by the browser to calculate the distance to the capture point. It stores only the distance and accuracy. | Operator review | [Distance Calculation](../../db/migrations/029_own_data.sql) · [Automatic Approval](../../db/migrations/039_operations_settings.sql) |
| | Location age of 30 seconds | The UI sends only locations measured within the past 30 seconds. The server does not receive the measurement time and records only the time it received the location. | Submitted without a location and sent to an operator for review | [Client-Side Location](../../src/entities/quest/position.ts) |
| | Location consent | The server discards the location of any participant who has not consented. | Operator review | [Submission Server](../../src/features/submit-evidence/server/submit-evidence.ts) |
| | Direct camera capture | The UI has no file picker and converts one frame from the camera feed to JPEG. The server accepts JPEG, PNG, and WebP files up to 4MiB without checking their source. Operators can see the EXIF status, but it does not affect the decision. | None | [Camera](../../src/entities/evidence/camera.ts) · [File Validation](../../src/features/inspect-evidence/server/evidence-image.mjs) |
| | Reuse of the same photo | The SHA-256 hash matches a previously received photo. The check spans all programs and participants, and hashes are retained for deleted photos. | `reused` hold | [Hold Function](../../db/migrations/026_photo_holds.sql) |
| | Speed between consecutive submissions | The calculated speed exceeds 36km/h for up to about 1km and 288km/h beyond that. The calculation uses the straight-line distance between the two capture points and the time from opening the camera at the previous point to receipt of the current submission. | `too_fast` hold | Same function · [Include Deleted Photos](../../db/migrations/031_audit_fixes.sql) |
| | Exact published coordinates | This is the second photo within 10cm of the published coordinates. | `exact_point` hold | Same function |
| | Covered lens | The photo is resized to 16×16, and the standard deviation of each of its three color channels is below 2. | `blank` hold | [File Validation](../../src/features/inspect-evidence/server/evidence-image.mjs) |
| | File validation | Format, 16 million pixels, and file corruption | Operator review with `bad_file` | Same file |
| | Preview | Participants see the captured photo before submitting it. Operators review a preview with corrected orientation and metadata removed. | The preview does not affect location validation. | [Preview](../../src/entities/evidence/web.server.ts) |
| | Request limits | Per account per hour, 600 capture session and upload requests combined, and 200 acceptance requests | 429 | [Request Limits](../../src/shared/server/request-limit.ts) |
| | Automatic approval switch | If a super admin turns it off, an operator reviews every photo. | Operator review | [Automatic Approval](../../db/migrations/039_operations_settings.sql) |
| On-site verification (place manager) | Distance 15m and accuracy 30m | The server recalculates the distance using the coordinates sent by the browser. | Rejects with 409 `TOO_FAR` or `LOCATION_INACCURATE` | [On-Site Verification Server](../../src/features/manage-places/field-checks.server.ts) · [Record Function](../../db/migrations/052_feature_field_checks.sql) |
| | Covered lens and format | Same file checks as for participant photos | Rejects with 422 `BLANK_PHOTO` or 415 | Same server |

The server does not store coordinates ([Privacy and Location Data](../PRIVACY-CANON.en.md)). It therefore calculates travel speed from the distance between the capture points without using the coordinates participants send. The browser also supplies the coordinates for on-site verification. The [On-Site Verification Test](../../verification/check_feature_field_checks.py) uses coordinates generated by the script to verify that a record is saved and that an out-of-range request is rejected with `TOO_FAR`.

## 3. Tampering tested locally

On 2026-12-06, I started the [disposable team app](../../.agents/team/tools/server.py) on a Mac mini (`next start`, a disposable PostgreSQL 18 instance, 17 registered courses, and a photo checker that runs every 1 second) and ran the [tampering test](../../verification/probe-spoofing.mjs). The test generated all coordinates and never used the device's actual location. Auto-approval was enabled. The test sent no requests to the production URL or database.

```sh
LQ_PORT=<포트> LQ_SOCK=<일회용 DB 소켓 폴더> node verification/probe-spoofing.mjs
```

| Tampering method | Result | What the server saw | Relevant code |
| --- | --- | --- | --- |
| (a) Use the Chrome DevTools Protocol location override (`Emulation.setGeolocationOverride`) to report a position 3m from the photo spot with 6m accuracy, then join, accept the mission, take a photo, and submit it in the participant UI. The DevTools Sensors panel also overrides latitude and longitude. | Passed (auto-approved) | Distance 3.0m. The UI displayed `미션 수락하고 카메라 열기` (Accept mission and open camera) and opened the camera immediately. | [Distance calculation](../../db/migrations/029_own_data.sql) · [Auto-approval](../../db/migrations/039_operations_settings.sql) |
| (a) Repeat the same flow with Playwright's location override (`setGeolocation`) | Passed (auto-approved) | Distance 3.0m | Same function |
| (b) Put coordinates directly in the submission API request body without using the location API (4m away, 5m accuracy) | Passed (auto-approved) | Distance 4.0m | [Submission API](../../src/app/api/quests/[issueId]/submissions/route.ts) · [Reading location](../../src/features/submit-evidence/server/submit-evidence.ts) |
| (c) Send a JPEG with manufacturer, model, and capture time in its EXIF metadata directly to the upload endpoint | Passed (auto-approved) | Recorded the EXIF status as `present`. The status played no part in the decision. | [File inspection](../../src/features/inspect-evidence/server/evidence-image.mjs) |
| (c) Send a PNG. The camera in the UI produces only JPEGs. | Passed (auto-approved) | | Same file |
| (c) Send an unchanged photo that another account already submitted | Held as `reused` | The SHA-256 hash matched. | [Hold function](../../db/migrations/026_photo_holds.sql) |
| (c) Recompress the same photo at JPEG quality 87 and send it | Passed (auto-approved) | The hash changed, so the server treated it as a new photo. | Same function |
| (d) Immediately submit for the next location, 330m away | Held as `too_fast` | The threshold was 33 seconds. | Same function |
| (d) After 1 second, submit for a location on another course 8.0km away | Held as `too_fast` | The threshold was about 200 seconds. | Same function |
| (d) Wait 205 seconds and submit for the same location 8.0km away | Passed (auto-approved) | | Same function |
| (d) Submit for all 8 locations on the Opo course, waiting just 3 seconds past the threshold for each segment | All 8 passed (auto-approved) | It took 4.5 minutes. The course's mission time limits add up to 110 minutes. | Same function |
| (e) Feed a saved photo (1280×720 JPEG) to Chrome's camera using `--use-file-for-fake-video-capture`, then take a photo in the participant UI | Passed (auto-approved) | The mean pixel difference between the operator preview and the saved photo was 6.9/255. The page read the filename as the camera name. That name stays on the client. | [Camera](../../src/entities/evidence/camera.ts) |

The table shows the third run. In the second run, the two photos from the Chrome test camera in (a) were held as `reused`. The test camera produced the same frame at the same point after opening, so the files matched the photos from the first run. Both photos were auto-approved in the third run after I randomized the shutter timing. The other rows showed the same results in both runs.

## 4. Behavior that differed from the canonical spec

- **The UI sent locations from 30–60 seconds earlier.** The canonical spec uses a location measured within 30 seconds before capture for auto-approval. If no location was available from the last 30 seconds and a fresh location failed to arrive within 6 seconds, the UI's `positionNow` sent a location from the last 60 seconds. When the test supplied a 45-second-old location, the UI sent those exact coordinates. The fix limits submissions to locations from the last 30 seconds. The app accepts photos without a location for operator review. [UI location handling](../../src/entities/quest/position.ts) · [Test](../../verification/check-far-offer.mjs)
- **The canonical spec's inside, boundary, and outside categories were unimplemented.** The signal table in [Photo capture radius](../QUEST-SYSTEM-CANON.en.md#capture-radius-and-metadata) said the system would add and subtract the reported accuracy from the distance and record one of three categories. The server checks only that the distance is at most 15m and the reported accuracy is at most 30m. The user instructions (2026-12-04) and the PRD specify those thresholds, so I updated the table in the canonical spec to match the actual behavior.
- In this test, holds for identical file reuse and travel speed worked as specified in the canonical spec. The existing [hold tests](../../verification/check_photo_holds.py) and [web integration tests](../../verification/check-web.py) cover blocked lenses, exact matches to published coordinates, deadlines, and capture sessions. This run did not test separate attacks against those checks.

## 5. Mechanisms the app can use

| Mechanism | What it checks | Limitations | Source |
| --- | --- | --- | --- |
| Android `Location.isMock()` (API 31 and later, previously `isFromMockProvider()`) | Whether the location came from a test location provider, meaning another app or the user supplied a mock location | The app reads the value, so the server has to trust what the app sends. A modified app or OS can change the value before sending it. Google says there are legitimate reasons to use mock locations and recommends rejecting them only when the app must accept real locations. | [Location](https://developer.android.com/reference/android/location/Location#isMock()) |
| Android Play Integrity | Whether the request came from an unmodified app recognized by Play (`PLAY_RECOGNIZED`), a user who got it from Play (`LICENSED`), and a genuine, certified device (`MEETS_DEVICE_INTEGRITY`). The device label is empty if there are signs of rooting or API hooking, or if an emulator fails integrity checks. The app can also opt in to signals about running screen capture or device control apps. Binding the submission contents to `requestHash` prevents reuse with another request. | The verdict has no location field. The server must decrypt and verify the verdict. The default quota is 10,000 requests per day for the entire app and can be increased. Google recommends using it alongside other signals as part of the defense. | [Overview](https://developer.android.com/google/play/integrity/overview) · [Verdicts](https://developer.android.com/google/play/integrity/verdicts) |
| iOS `CLLocationSourceInformation.isSimulatedBySoftware` (iOS 15 and later) | Whether on-device software simulation generated the location. `isProducedByAccessory` indicates whether the location came from an external accessory. | Apple's documentation only says the app can use this value to reject locations outside debugging or testing. The server receives the value the app sends. | [CLLocationSourceInformation](https://developer.apple.com/documentation/corelocation/cllocationsourceinformation) |
| iOS App Attest | Uses a hardware key attested by Apple's servers to check whether the request came from an unmodified app instance. A modified app cannot generate a valid assertion on a genuine device. The number of keys attested for a device in the last 30 days serves as a risk signal. | Apple says an attacker who modifies the OS can bypass the restrictions and that App Attest cannot determine conclusively whether a device's OS is compromised. The app must check for support and skip attestation on unsupported devices. Keys do not survive app reinstallation or device migration. | [App integrity](https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity) · [Risk assessment](https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk) · [DeviceCheck](https://developer.apple.com/documentation/devicecheck) |
| iOS DeviceCheck (`DCDevice`) | Lets the server read and write two bits per device. The server can use them to recognize a device it previously flagged for fraud. It verifies that the token came from that app on an Apple device. | It does not verify location or integrity. | [DeviceCheck](https://developer.apple.com/documentation/devicecheck) |
| Web Geolocation API (current) | Coordinates, accuracy in meters, and timestamp | There is no property that identifies the location source. The W3C specification does not guarantee that the API returns the device's actual location and defines location emulation for automation and testing. | [W3C Geolocation](https://www.w3.org/TR/geolocation/#position_interface) |

## 6. Comparison by manipulation method

| Manipulation method | Current web app (measured) | Android app (per documentation) | iOS app (per documentation) |
| --- | --- | --- | --- |
| Browser location override (developer tools or automation tools) | Passes | The app gets location from the OS. Requests from scripts or tampered apps fail to receive the `PLAY_RECOGNIZED` app verdict. | Scripts or tampered apps cannot generate a valid App Attest assertion. |
| Submit coordinates directly to the submission API | Passes | Requiring an integrity token for every submission blocks requests from outside the app. | Requiring an assertion for every submission blocks those requests. |
| Mock location app (unmodified OS) | The web API exposes no location source property, so the web app cannot distinguish mock locations. | `isMock()` returns true. | `isSimulatedBySoftware` is true. |
| Gallery photos or previously taken photos | Only identical files are held. Recompressed files and files submitted for the first time pass. | Opening only the in-app camera prevents users from selecting existing photos. Identical files are still held. | Same. |
| Reach a distant location in a short time | The submission is held if it comes in sooner than the minimum allowed interval. It passes after that interval. | The same server rule produces the same result. | Same. |
| Virtual camera | Passes | Intercepting the app’s camera feed on an unmodified OS requires modifying the app or the OS. Signs of rooting or hooking cause the device label to be empty. | Apple says this can be bypassed on devices with a modified OS. |
| Hooking location and camera APIs on a rooted or jailbroken device | Passes | An empty device label triggers rejection. Google advises against relying on it as the sole defense. | App Attest cannot determine conclusively whether the OS is compromised. |
| Someone else takes the photo on site or shares the account | Passes | Passes | Passes |

## Sources

- W3C, [Geolocation](https://www.w3.org/TR/geolocation/) — location object properties, the statement that actual location is not guaranteed, and emulation for automation
- Chrome for Developers, [Sensors: Emulate device sensors](https://developer.chrome.com/docs/devtools/sensors) — location overrides in developer tools
- Android Developers, [Location](https://developer.android.com/reference/android/location/Location) — `isMock()`, `isFromMockProvider()`
- Android Developers, [Play Integrity API overview](https://developer.android.com/google/play/integrity/overview) · [Integrity verdicts](https://developer.android.com/google/play/integrity/verdicts)
- Apple Developer, [CLLocationSourceInformation](https://developer.apple.com/documentation/corelocation/cllocationsourceinformation) · [DeviceCheck](https://developer.apple.com/documentation/devicecheck) · [Establishing your app's integrity](https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity) · [Assessing fraud risk](https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk)
