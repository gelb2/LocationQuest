# Phone checks and field testing

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../FIELD-CHECK-GUIDE.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD LQ-06](PRD.en.md#first-trial-scope)

## Phone checks

On the full-game test server (`LOCATIONQUEST_FULL_GAME=on`), run the automated check, try five game actions, and copy the results from `/check` on both an iPhone and an Android phone. Production phone checks have been paused since December 12, 2026. [Service direction](../PRD.md#서비스-방향)

1. Open `/check` on the test server in Safari on iPhone or Chrome on Android.
2. Tap `점검 시작` (Start check) and allow camera and location access. The automated check ends when the 3D map fills the screen and then disappears.
3. Tap `게임 열기` (Open game). On the first screen, tap `참가하기` (Join) for a course you have yet to join. The course opens successfully if the first mission appears.
4. Tap `미션 수락` (Accept mission). If the game says you are too far away, tap it again. This step passes if the remaining time appears.
5. Tap `카메라 열기` (Open camera), answer the question about the location, then tap `사진 찍기` (Take photo) and `사진 제출` (Submit photo). This step passes if `사진 접수` (Photo received) appears.
6. From `다음 미션 보기` (View next mission), accept the next mission. Expand `이 장소 건너뛰기` (Skip this location) at the bottom, select a reason, and tap `건너뛰기` (Skip). This step passes if `건너뜀` (Skipped) appears.
7. In `내 기록` (My record) at the top, tap `휴대폰 점검` (Phone check) to return. The automated check results are still there. For each of steps 3~6, select `됨` (Worked) or `안 됨` (Didn’t work).
8. If you are within 15m of the photo spot, tap `미션 수락하고 카메라 열기` (Accept mission and open camera) and check whether the camera opens immediately. If you are off-site, select `못 해 봄` (Couldn’t test).
9. Tap `결과 복사` (Copy results) and send the results to the operator. The first line summarizes the results. The lines below list the measurements and follow-up actions for each item.

The summary line includes the browser, the number of issues, results for the camera, photo saving, and location error, p95 for the three 3D map views, and the answers for the five game actions. The next line lists device details (the model reported by Android Chrome, GPU name, screen size, and scale factor). The results exclude coordinates and photos. The server checks the automated test photo, then deletes it without creating a mission or a score. Missions accepted and photos submitted in steps 3~6 remain in that phone’s record. Photos submitted outside the photo spot appear under `사진 심사` (Photo review) on the operator screen.

If you have more time, open `/check` two more ways on the same phone and run only the automated check.

| Where to open it | What to check |
| --- | --- |
| URL sent to a KakaoTalk chat | Whether the camera and location work inside KakaoTalk |
| Icon added to the home screen | Whether they work the same way when the app is installed |

## 3D map frame timing

The phone check measures three 3D map views against a 60 fps benchmark (December 5, 2026 user instruction). Map and battle builds have separate release thresholds. During the `3D 지도` (3D map) step, the map opens full screen and descends to the Gwangju Bus Terminal photo spot, or the first photo spot if the terminal is outside the course. Tapping during the descent does not interrupt measurement. [Frame rate release thresholds](../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선)

| Row | What it measures |
| --- | --- |
| `3D 지도` (3D map) | Time until the map opens |
| `3D 내려오는 장면` (3D descent) | A 2.8-second window of the 3.4-second descent from above the neighborhood to the photo spot. Phones with Reduce Motion enabled skip this measurement because they skip the descent. |
| `3D 지면 시점` (3D ground-level view) | 2.5 seconds at the destination. The check changes the zoom slightly on each frame to force a redraw, as it would when moving the map by hand. |
| `3D 위에서 본 시점` (3D overhead view) | 2.5 seconds after `시점 복귀` (Return to previous view). The check measures this the same way as the ground-level view. |

For each of the three views, the check reports the median frame interval (p50), the 95th percentile (p95), which marks the slowest 5%, the number of pixels actually rendered, and the scale factor. On a 60Hz screen, an on-time frame arrives after 16.7ms, and a frame that misses one refresh arrives after 33.3ms. The check displays `정상` (Normal) when p95 is 25ms or less and `문제` (Issue) when it exceeds 25ms. The same threshold applies to phones that render every 8.3ms on a 120Hz screen. iPhone Low Power Mode caps rendering at 30 frames per second, so all views report intervals near 33ms. [Check code](../src/features/phone-check/map-frames.ts)

### Frame regression check

`node verification/check-map-frames.mjs` opens the built map and measures the same three views in Chrome (390×844, scale factor 3, 4× CPU slowdown) and WebKit (iPhone 15 settings). It measures both frame intervals and the time to render one frame. To measure the latter, the check calls the map’s frame function directly and waits for the GPU to finish. WebKit’s clock has 1ms resolution, so the check measures four frames at a time and divides the result by four. It compares the values with the [baseline file](../verification/map-frames-baseline.json).

- The check reruns the browser if the single-frame render time exceeds 1.3× its baseline plus 2ms, or if frame interval p50 or p95 exceeds 1.3× its baseline plus 4ms. The baseline values and margins stay the same. For each run, the check logs the GPU time and CPU cores used by other programs during the measurement. It marks a run as affected by other programs if they use at least 0.35 seconds of GPU time per second or at least 11 cores (0.9 of 12). Before retrying, it waits until usage stays below both thresholds for 5 seconds. A metric passes if it falls within the threshold on any run. It fails only if it exceeds the threshold on every run and at least two of those runs were unaffected. The check runs up to six times per browser. If it cannot acquire the lock within 20 minutes (`LOCATIONQUEST_FRAMES_PATIENCE`, in seconds), or if a value exceeds its threshold and the check cannot get two unaffected runs, it logs `맥이 바빠 3D 지도 프레임을 재지 못했습니다(성능 회귀 아님)` (The Mac was too busy to measure 3D map frames. No performance regression was established.), along with resource usage during the check and the values that exceeded their thresholds, and exits with code 75. A performance regression (both unaffected runs exceed the threshold) exits with code 1. `check:web` runs this check after all earlier checks pass. On code 75, it logs `맥이 바빠 재지 못했습니다` (The Mac was too busy to take measurements) and exits with 75. Retry the deployment when the Mac is quiet. With `--save`, the check exits with 75 and leaves the baseline file untouched if it cannot get two unaffected runs. With another process holding the lock and a 5-second timeout, the check exited with 75. The baseline file keeps the slower of the two unaffected runs.
- This Mac runs one frame check at a time. All working directories and deployment directories use the same `/tmp/locationquest-map-frames.lock` directory as a lock and wait for the check that acquired it first to finish. If a check exits while holding the lock and its PID no longer exists, the next check takes over the lock. [Machine lock](../verification/machine-lock.mjs) · [Lock test](../verification/check-machine-lock.mjs)
- The check calculates usage by other programs by taking the Mac’s total CPU time and the per-process GPU time that macOS reports (`AGXDeviceUserClient` in `ioreg`), then subtracting its own usage (node, processes started by node, and WebKit helper processes started by the check). It reads only PIDs and times. macOS starts WebKit’s rendering, GPU, and networking processes outside the browser’s process tree, so the check counts processes from the Playwright WebKit directory that start after the check begins as its own. That count also includes usage from other WebKit tests started at the same time.
- These measurements were taken on 2026-12-06 using the same version. When two checks ran concurrently without a lock, both exceeded the thresholds. Chrome’s ground-level p95 was 50ms·33.3ms (threshold 25.8ms), and single-frame render time reached 22.6ms (threshold 21.5ms). Both runs were flagged because other programs used 0.44 seconds of GPU time per second. With a shared lock, the second check waited 50 seconds before running, and both passed. A check run on its own passed while other programs were using 10 cores. The graphics (12-05 22:30) and product (12-06 03:02) deployments failed with WebKit ground-level single-frame render times of 14.8·13.8ms (threshold 11.5ms). There is no record of what else was running then, so the check now logs other programs’ usage for each run.
- Before measuring single-frame render time, the check renders 30 frames of the same moment back to back, then waits for the GPU once. Waiting for the GPU after each frame leaves it idle between frames, and macOS lowers its clock speed. On 2026-12-06, with no other programs using the GPU, WebKit took 13.3~15.3ms to render a ground-level frame across alternating runs in the same time window on the version before #291 (2c811766), develop, and a later working version (load average 11~111). While another Chrome window was rendering the map and using 0.5 seconds of GPU time per second, the time was 9.5ms. Rendering 30 frames first brought develop to 6.3ms. Hiding all objects brought it to 4.8ms. The time tracked how busy the GPU was. The baseline values stay the same. After adding the warm-up, the server run measured performance while the CPU was busy. With other programs using 4.6~6.6 cores and a 1-minute load average of 87~96, both Chrome and WebKit passed on the first run, and WebKit rendered a ground-level frame in 6.5ms. It also passed at 6.8ms with other programs using 6.9~7.3 cores and a load average of 24. The check therefore applies no wait condition based on CPU usage or load average. Before the warm-up was added, the server run measured WebKit ground-level single-frame render times on a quiet Mac, with other programs using 2.2~2.8 cores and a load average of 3.7~5.9. The map at the baseline version (6ba52152) took 6.5ms, and the develop map took 14.0~14.3ms.
- The check also reports any difference from the baseline render resolution. If the resolution changed intentionally or the change cannot be fixed, record the reason in the work record and save the baseline again with `--save`.
- The [cheat validation build](design/BATTLE-CANON.en.md#cheat-verification-build) measures the current screen and then also runs `node verification/check-map-frames.mjs --baseline-size`. The second check sets the screen to the window size written in the baseline file. If the device, the size actually rendered or the scale factor differs so that the comparison cannot be made under the same conditions, the check does not pass. Both checks use the existing time thresholds.
- The baseline values were saved again on 2026-12-24. The old values were rendered on a portrait screen at a scale factor of 2 on 2026-12-05. Since 2026-12-23 touch devices open in the [landscape screen](design/UI-CANON.en.md#landscape-screen) and the [resolution](design/RENDERING-STRATEGY-CANON.en.md#resolution) is fixed at 1,440 on the long side and 1,040 on the short side, so the old size can no longer be rendered. The new values were measured with `--save` on production v1.0.49 (`4141b3bbc`) in the same windows (Chrome at 390×844, scale factor 3 and 4× CPU slowdown; WebKit at the iPhone 15's 393×659). Each cell shows `single-frame ms / interval p50 / p95`.

| Browser | Baseline | Rendered size · scale factor | Descent | Ground level | From above |
| --- | --- | --- | --- | --- | --- |
| Chrome | Old | 780×1148·2 | 15.7 / 16.7 / 16.8 | 15 / 16.7 / 16.8 | 15 / 16.7 / 16.7 |
| Chrome | New | 1440×665·1.71 | 16.1 / 16.7 / 16.8 | 16.8 / 16.7 / 16.8 | 16.3 / 16.7 / 16.8 |
| WebKit | Old | 786×896·2 | 10 / 17 / 19 | 7.3 / 17 / 19 | 12.8 / 17 / 20 |
| WebKit | New | 1440×664·2.19 | 4.8 / 17 / 18 | 5.5 / 17 / 18 | 5.3 / 17 / 18 |

- The baseline was rendered on this Mac’s GPU (Apple M4 Pro). Use `/check` results to determine whether a phone reaches 60fps, since the baseline uses a Mac GPU. On other Macs, the check only prints the measured values.
- The check runs at the end of `LOCATIONQUEST_TEST_BROWSER=1 npm run check:web`. It takes measurements after the app and database stop. A single run takes about 40 seconds, or about 65 seconds with a retry. Waiting for a lock or for the Mac to quiet down adds to that time, so `check:web` waits up to 90 minutes for this check. It waits up to 30 minutes for the [GPU measurement lock](INFRASTRUCTURE-MIGRATION-CANON.en.md#gpu-measurement-lock) shared with other projects. If it still cannot acquire the lock, it exits with code 75 to indicate that the Mac was busy. The check was verified to fail with `LOCATIONQUEST_FRAMES_DELAY=8`, which adds 8ms to each map frame.

## Field test

On the first screen, join `경안천 한 바퀴` (Gyeongancheon Stream Loop). The first three locations span 410m in a straight line.

| Location | What to do | Expected result |
| --- | --- | --- |
| Gwangju Bus Terminal | Take a photo of the terminal building from within the designated photo spot and submit it. | After a short delay, `미션 성공` (Mission Complete) appears. On Android, the phone vibrates. |
| Gyeongan-dong Post Office | Take a photo about 30m from the designated photo spot and submit it. | The photo goes to an operator for review, and you can get the next mission. |
| Gyeongan-dong Administrative Welfare Center | Take a photo, turn on airplane mode, and submit it. Turn off airplane mode and submit it again. | The first submission reports a failure, and the second is accepted. |

Review the photo from the second location under `사진 심사` (Photo Review) on the admin screen. In `현장 결과` (Field Results), correct the photo spot coordinates for any location where the photo distance exceeds 15m.

Camera, location, photo upload, and display errors that occur during testing appear under `현장 오류` (Field Errors) on the admin screen. Check the error type, the phone's browser, and when the error last occurred.

[Check code](../src/features/phone-check/ui/checks.ts) · [Test](../verification/check_phone.py) · [3D map frame test](../verification/check-map-frames.mjs)
