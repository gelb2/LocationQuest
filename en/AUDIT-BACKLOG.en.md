# 100 LocationQuest Action Items

[기록](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../AUDIT-BACKLOG.md)

[Record](CANONICAL.en.md#document-tiers) · [Top-Level Product Requirements Canonical Spec](PRD.en.md) · [Execution Record](AUDIT-FOLLOWUP.en.md)

Keep the existing numbering for 01–100. Items 101–106 are follow-up checks from earlier Galaxy and MCP work and count separately from the new 1,000 items. Item 107 is a map defect the user reported on 2026-12-07. [1,000 Additional Tasks](AUDIT-EXPANSION.en.md)

Start server and field testing in this order **11 → 01 → 12 → 13 → 21 → 22 → 26**. Run photo tasks **41 → 42 → 45 → 51 → 61** in parallel. Run graphics tasks in this order **81 → 82 → 83 → 84 → 88**. For each task, log the observations for its pass criteria, the code or deliverable, and the version in the execution record.

The current local seed for the fixed course contains 2 synthetic places and 2 quest definitions. The 1,134 features in the Gyeongancheon Stream scene include roads, trees, and buildings. Calculate how many quests can be issued by combining approved places, photo spots, and actions. [Local Seed](../verification/fixtures/quest-courses.sql) · [Map Handoff](../game-map/public/data/gyeongan/manifest.json)

## Local Data and On-Site Suitability

| No. | Task | Pass Criteria |
| --- | --- | --- |
| 01 | Fix the region boundary and starting point for the first course in Gyeongan-dong. | The system classifies samples inside, on, and just outside the boundary according to the rules. The approved course map shows the same boundary. |
| 02 | Verify the terms of use and update frequency for data on shops, tourist attractions, markets, and parks. | For each source, record which fields can be stored and redistributed, the version, the update date, and the request limits. |
| 03 | Collect real data rows from an authoritative source for one region. | The received and quarantined row counts match. The system preserves existing published rows when the API returns an empty response or an error. |
| 04 | Check for duplicate places using shop numbers, addresses, business categories, and coordinates. | Records from multiple sources for the same shop link to one place. Different shops at the same address stay separate. |
| 05 | Link places, entrances, and photo spots using separate IDs. | When the representative coordinates, building center, and designated entrance differ, the quest uses the designated photo spot. |
| 06 | Apply the same review rules to participant reports and entries created directly by administrators. | The system records the source, author, and person responsible for publication. Participants cannot publish their own reports directly. |
| 07 | Record observations of open, temporarily closed, and permanently closed businesses, along with their validity periods. | Permanent closure or expiry stops new quest issuance. Previously issued quests can still reproduce the place version used at issuance. |
| 08 | Record products and prices as separate observations. | The system displays prices only when the observation time, validity period, unit, and shop are recorded. If conditions change, it blocks acceptance of the previous offer. |
| 09 | Walk the pedestrian routes and verify where participants can take photos. | Record cases where river crossings, different floors, private property, or construction cause actual walking routes to differ from straight-line distances. |
| 10 | Reproduce provider changes and deletion of place data. | Reimporting the same source data creates 0 duplicates. Coordinate and name changes remain in the review record, and the approved version in service stays available. |

[Place Data Canonical Spec](PLACE-DATA-CANON.en.md) · [Business Listing API](https://www.data.go.kr/data/15012005/openapi.do)

## Quest Volume and Production

| No. | Task | Pass Criteria |
| --- | --- | --- |
| 11 | Count the missions that can be issued in each region. | Report separate counts for source features, published places, reviewed actions, unique missions, and missions that can be issued today. |
| 12 | Define the test period, daily issuance volume, and completion target. | For example, compare the minimum of 90 missions for 30 days × 3 scenarios with the measured count after applying region, time, and history filters. |
| 13 | Build a candidate generator based on place types and action patterns. | The same input regenerates candidates with distinct requirements, such as an entrance sign, a designated facility, or a product and its price. |
| 14 | Check safety and whether participants can take the required photo during candidate generation. | Exclude actions from the publication queue if they require entering a roadway, accessing private property, identifying a face, or are difficult to verify with one photo. |
| 15 | Count wording variants separately from actual missions. | Even with 100 wording variants, the same place, action, target, and evaluation criteria count as one unique mission. |
| 16 | Simulate candidate depletion across multiple dates and budgets. | Reproduce when candidates first run out and why each filter excludes candidates across combinations of normal days, weekends, closures, and low budgets. |
| 17 | Measure how heavily missions skew toward particular action types, places, or difficulty levels. | When one type dominates the input, the results show the intervals between repeats and the daily distribution. |
| 18 | Enable publishing, pausing, and replacing approved candidates. | Paused candidates do not appear in new offers. Previously issued missions use the wording and conditions in effect at issuance. |
| 19 | Provide separate selections for fixed and exploration courses. | Two participants can follow the same fixed course in the same order. Exploration courses can generate different sequences within the review policy. |
| 20 | Calculate how many additions each undersupplied region needs. | Show separate counts for additional places, actions, and time slots. The counts reflect candidates added by operators. |

[Quest Issuance and Photo Verification Canonical Spec](QUEST-SYSTEM-CANON.en.md)

## Regional Offers and Duplicate Prevention

| No. | Task | Pass Criteria |
| --- | --- | --- |
| 21 | Run the server’s offer flow with actual regional candidates. | When the same account switches between Gyeongan-dong and an adjacent region, the server offers only approved candidates in the selected region. |
| 22 | Filter candidates within the radius again using actual walking routes and travel times. | The server prioritizes a candidate reachable on foot within the time limit over a nearby point across the river. |
| 23 | Check the current time and action duration against the operating schedule. | The system applies the relevant policy to shops that close before the action can be completed, scheduled closures, and extended hours. |
| 24 | Check costs against the planned spending limit. | Show unverified prices, variable prices, and free options separately. Show the total for missions that require spending before acceptance. |
| 25 | Limit repeated mission assignments at the same place. | In free exploration, spacing limits for places and action types apply even when the targets differ. |
| 26 | Connect the reasons offers run out to fallback candidates. | Operational metrics distinguish no candidates, outside the region, duplicates, and closed businesses. The system presents a fallback only when an approved candidate is available. |
| 27 | Test race conditions between place or target merges and offer acceptance. | Concurrent acceptance using IDs from before and after a merge does not issue duplicate missions within the same program. |
| 28 | Test isolation across participant, program, and region scopes. | The system blocks duplicates across runs while preserving reproducibility for fixed courses in other approved seasons and for other participants. |
| 29 | Check whether viewing offers creates issuance records or timers. | Refreshing, opening two tabs, and going back result in 0 changed rows before acceptance. |
| 30 | Test simultaneous acceptance of different offers and of the same offer in two tabs. | Accepting the same offer returns the same ID, start time, and deadline. A changed offer requires fresh acceptance. |

## Time Limits and Submission Flow

| No. | Task | Pass Criteria |
| --- | --- | --- |
| 31 | Reproduce the submission cutoff using server time. | The server accepts submissions 1ms before and exactly at the deadline and rejects submissions 1ms after it. |
| 32 | Test a lost acceptance response and a page refresh. | Resending the same acceptance request does not move the start time or deadline later. |
| 33 | Resync the timer after switching apps, locking the device, or going offline. | The timer matches server state after reconnection. Updating the timer display produces 0 API requests and 0 database statements. |
| 34 | Reproduce multiple browser tabs reaching the deadline at the same time. | Overlapping status checks trigger only one database state transition. Received photos remain queued for review. |
| 35 | Reproduce a photo session expiring or a participant taking a long time at the permission prompt. | If the quest is still within its time limit, the UI guides the participant through the appropriate retry. An expired authorization cannot write files. |
| 36 | Disconnect during transmission and resubmit. | The system distinguishes upload status from server confirmation and retains one completed object and one receipt. |
| 37 | Move the device clock forward and backward. | Changing the device time or time zone does not change the server deadline or receipt. |
| 38 | Check the history of retake requests and existing submissions. | The system preserves the previous photo receipt and records the new photo as a separate attempt within the remaining time. |
| 39 | Finish the UI flow for interrupted or canceled courses. | The camera does not open for canceled missions. Participants can see the reason and the next action. |
| 40 | Use the submission screen on physical iOS and Android devices. | Record submission, failure, and retry states when granting or denying permissions, rotating to landscape, returning from the background, and using a slow network. |

[Time Limits and Photo Submission Canonical Spec](TIMED-QUEST-EVIDENCE-CANON.en.md)

## Photo, EXIF, and Manipulation Verification

| No. | Task | Pass criteria |
| --- | --- | --- |
| 41 | Measure how the web camera, file picker, canvas, and preview handle EXIF. | Record where the location, capture time, and orientation fields change across the original, upload, and preview for JPEG, HEIC, and WebP. |
| 42 | Store the EXIF status and display it on the submission and review screens. | Distinguish present, absent, read failed, and not applicable. Missing EXIF alone does not cause rejection. |
| 43 | Read only the required EXIF fields from the original and remove them from the preview. | Store only the location and capture time fields allowed by policy. No sensitive metadata is detected in the preview. |
| 44 | For the exact same file, distinguish a retried request from reuse with a different issuance. | A retried request returns the existing receipt. Reuse with a different issuance is logged as a review signal. File fingerprints are hidden from standard screens. |
| 45 | Build a photo manipulation review set with known ground truth for each original. | Each sample has a transformation history covering genuine captures, permitted edits, AI generation, partial edits, metadata removal, and photos taken of a screen. |
| 46 | Evaluate image similarity signals that survive resizing, cropping, and re-encoding. | Record detection and false positive rates by edit type. Record results separately for photos of the same sign taken by different people. |
| 47 | Test how valid, invalid, missing, and unsupported C2PA results are displayed. | Show what was verified about the issuer and edit history. Missing credentials alone do not cause rejection. |
| 48 | Compare candidate AI-generated photo detectors on a validation set. | Measure false positives, false negatives, deferred decisions, processing time, and cost by model and version. Compare the results with operator decisions. |
| 49 | Design a check to verify that the object in a submitted photo matches the mission. | Reviews produce consistent decisions for photos of the wrong store, the wrong product, a partly obscured sign, or a scene missing the required structure. |
| 50 | Test resource limits and corrupt-file handling in parsers and image processing. | Processing unsupported files, rotated images, very large images, and corrupt JPEGs does not block other submissions. |

[Photo Evidence Research](research/PHOTO-EVIDENCE-REVIEW-20261203.en.md) · [C2PA Specification Explainer](https://spec.c2pa.org/specifications/specifications/2.4/explainer/Explainer.html)

## Location Verification and Native App Scope

| No. | Task | Pass criteria |
| --- | --- | --- |
| 51 | Measure location accuracy on real devices by venue type. | Record accuracy distributions and miss rates for legitimate participants in open parks, market alleys, and multistory buildings. |
| 52 | Use samples to set the radius around the photo location and the adjustment for reported accuracy. | Compare pass and hold outcomes by radius and location age when distinguishing a valid visit from a visit to the store next door. |
| 53 | Store location permission separately from the location reading status. | Show distinct states for permission denied, no reading, stale reading, low accuracy, and outside the radius. |
| 54 | Verify how the timestamps for device location, the capture session, and server receipt relate to one another. | Hold the location evidence for review if the reading is insufficient or comes from another session. Keep the deadline comparison on the server. |
| 55 | Test on-site evidence that can substitute for GPS. | Record whether each option can be reused and how much staff time it takes for store confirmation, operator confirmation, and approved on-site markers. |
| 56 | Verify the native app's camera-only submission flow. | Distinguish gallery imports from direct captures. Confirm on real devices that photos taken of a screen can still get through. |
| 57 | Verify mock location flags and detection errors on iOS and Android. | Log OS-reported mock locations as a secondary signal. Measure false positives and misses when evaluating legitimate location readings. |
| 58 | Compare how App Attest and Play Integrity are tied to submissions. | Bind the app integrity response to the corresponding submission session. Verify how the product handles expired, reused, and unsupported responses. |
| 59 | Test retention, access, and deletion for actual locations and original photos. | Verify that access is blocked by role as required and check what happens to derived data and backups after deletion. |
| 60 | Quantify the criteria for keeping the mobile web app or adopting a native app. | Compare unresolved web false positives, staff verification time, and prize risk alongside cost. |

[Apple Mock Location Flag](https://developer.apple.com/documentation/corelocation/cllocationsourceinformation/issimulatedbysoftware) · [Android Mock Location Flag](https://developer.android.com/reference/android/location/Location#isMock())

## Operator Review and Rewards

| No. | Task | Pass criteria |
| --- | --- | --- |
| 61 | Build a review screen that lists photo evidence and mission requirements item by item. | Operators can view time, location, provenance, duplicate signals, and the actual reason for the decision separately. |
| 62 | Compare independent reviews by two operators. | Check agreement rates, hold rates, and differences in decision reasons by photo type. Adjust the review guide. |
| 63 | Define when uncertain signals should lead to a hold, a retake, or rejection. | Two operators see the same available actions for the same sample and deadline status. |
| 64 | Design a process for reexamining incorrect approvals and handling appeals. | The audit history shows the decision before and after review, who handled it, why, and the prior reward status. |
| 65 | Test duplicate reviews and reward claims using real requests. | Concurrent decisions by different operators and retried participant claims each result in a single stored record. |
| 66 | Distinguish submission, review, and reward statuses on the participant results page. | The page shows receipt, approval, and claim completion as distinct statuses. The receipt remains available after a refresh. |
| 67 | Verify the guide to the claim period and remaining rewards. | Participants can still view a valid unclaimed reward after moving on to the next mission and returning. |
| 68 | Track processing times for each participant in the field test. | Record photo retry rates, review wait times, and operator handling time per case by type. |
| 69 | Model event rankings and reward funding in separate scenarios. | Compare simulated outcomes for ties, early termination, and reward cancellation after confirmed fraud. |
| 70 | Define how to verify eligibility, payout, and reconciliation for actual cash prizes. | The docs and handoff checklist link to the rules for separating test points from payout status, handling retries, and reconciling payouts. |

## LLMs, Copy, and Cost

| No. | Task | Pass criteria |
| --- | --- | --- |
| 71 | Check every external call made during issuance and photo intake. | Core user flows still work in local tests with external network access blocked. |
| 72 | Measure the time operators spend on copy and the cost of generating it. | Use the same set of copy to compare approval rates, editing time, and costs for manual writing and batch generation. |
| 73 | Implement a default template that inserts only approved placeholder values. | Catch missing or out-of-range values for locations, prices, and actions before review. |
| 74 | Fix the copy cache key and generation version. | Reuse existing copy when the template, language, and values match. Generate new copy only when they change. |
| 75 | Compare decisions from rules, operators, and external models on a review sample. | Use the same photo set to measure accuracy, holds, false positives, and average cost separately for each approach. |
| 76 | Reproduce cases where the model invents a location, price, or required action. | Replace copy that goes beyond the approved fields with the default template before publication. |
| 77 | Test model outages, spending caps, and cache invalidation. | Issuance of candidates for approval, submission intake, and rewards continue through provider failures and when limits are reached. |
| 78 | Define which photos and location data can be sent externally. | Connect a path that can be enabled only after access permissions, storage scope, and costs are defined. |
| 79 | Validate the concept for a month's worth of prompts as a product. | Copy whose dates, regions, collection versions, and rights have been verified can be reproduced as buyer-facing material. |
| 80 | Calculate the support cost of using users' own AI keys. | An operations comparison table covers failures to provide a key, usage limits, revocation, and requirements that prohibit key storage. |

[Variety and Copy Handling Without an LLM](QUEST-SYSTEM-CANON.en.md#how-to-add-more-quest-types-without-an-llm)

### Galaxy Distribution and Optional AI Integration

| No. | Status | Task and Acceptance Criteria |
| --- | --- | --- |
| 101 | Verified | Verified the Chrome Custom Tab on Galaxy, the return to the LocationQuest launcher, and the local mission flow. [Android Distribution](ANDROID-DELIVERY-CANON.en.md) |
| 102 | Passed Locally | Verified that users could receive, accept, and reopen missions in Chrome on Galaxy without an AI connection. Rewards passed local server testing. Existing missions remained accessible after the MCP authorization server was stopped. |
| 103 | Passed Public HTTPS Testing | The test APK signature matched the public App Links file. Confirmed the `verified` status on Galaxy and that the signed test app received links. Apply the same procedure with the production domain and release signing key. |
| 104 | Passed SDK and Codex Read Tests | Verified approval, denial, revocation, and reconnection with synthetic test data. Confirmed 1 live MCP read call from Codex signed in with ChatGPT. Verified participant web sign-in and session revocation in an HTTPS test environment. Verify public HTTPS approval and revocation for the browser-based AI host on the production authorization server. |
| 105 | Passed Locally | Returned only the user's own missions for the registered issuer and user identifier. Rejected a registered identifier from another issuer, an unlinked internal UUID, and a valid token after its connection was removed. Responses and server and DB logs did not expose synthetic tokens, authorization codes, PKCE values, or service secrets. Recorded 0 writes to game state. |
| 106 | Verified Local Rate Limits and Outage Behavior, and Recorded Codex Usage | Verified the limit of 20 requests per minute per account and confirmed that the game screen kept working during an authorization outage. Recorded actual Codex usage for input, cached input, and output. The amount charged requires a separate billing record from a real account. |


## 2D and 3D Graphics

| No. | Task | Acceptance Criteria |
| --- | --- | --- |
| 81 | Isolate the cause of the dark gap visible from the road outside Songjeonggyo Bridge. | Reproduce the gap and identify its layer and coordinates in views with terrain occlusion, mesh joins, materials, and shadows disabled. |
| 82 | Build the shared cross-section of the approaches, roadway, and floodplain from a single dataset. | Check for missing triangles, overlaps, and surface flicker in views from both approaches and beneath the bridge. |
| 83 | Compare facades and roofs along Gwangju-daero one building at a time. | Link each building ID, street photo capture date, visible windows, awnings, floors, and exterior finishes, and any inferred details to the scene version. |
| 84 | Improve repeating window patterns and roof silhouettes on distant buildings. | Viewed along the length of the same block, distinct structures from the source data remain recognizable at different distances, and their appearance fits the representative buildings more closely. |
| 85 | Use materials and shading to connect buildings, roads, and terrain where they meet. | Check close oblique views for surfaces that appear to float and overly dark bands at wall bases and road edges. |
| 86 | Adjust large waves, ripples, wet edges, and spray independently. | At Cheongseok Park in daylight, evening light, and backlight, water detail is visible at different distances, and foam stays off the ground and structures. |
| 87 | Compare reflection and roughness settings for building glass and metal. | Glass, paint, and metal show distinct highlights up close, and the sun direction stays fixed as the camera rotates. |
| 88 | Recheck occlusion and ground-level pivots for 2D trees, bridges, and characters. | Verify the front-to-back order in three representative overlaps at the same on-screen size as in the Heavy Mech series reference view. |
| 89 | Verify that Blender, mesh, texture, and rigging assets can be regenerated. | Compare the results and hashes for axes, scale, bakes, poses, and materials from source→export→runtime. |
| 90 | Re-measure rendering performance by device and compare the framing with the source. | Record initial load, frame performance, draw calls, and heat on a Mac mini running Safari and on iOS and Android, using the same framing and resolution. |
| 107 | Fix the map freeze that occurs when users quickly drag the map with a finger in the Namhansanseong Temporary Palace region. Original user wording from 2026-12-07: "Fix later: if you keep dragging the map around like crazy with your finger in the Namhansanseong Temporary Palace region, the map freezes - looks like the asset loading process differs from how you damn well lay out the assets by region" | During extended panning across Namhansanseong, Gyeongan, and Gonjiam using touch drags on a phone screen (390×844, scale 3) and adb swipes on Galaxy, the map follows every drag and the page stays in place. A quick tap on a place marker selects that place. [Record](evidence/verification.en.md#namhansanseong-map-freeze--2026-12-07) |

[Rendering Canonical Spec](design/GRAPHICS-RENDERING-CANON.en.md) · [Asset Production Canonical Spec](design/ASSET-BUILD-CANON.en.md) · [Original OPEN CRAB](https://open-crab-canyon.vercel.app/)

## Testing, Infrastructure, and Delivery Evidence

| No. | Task | Acceptance Criteria |
| --- | --- | --- |
| 91 | Audit participant, operator, and administrator permissions and access to personal data. | Users cannot access other people's proposals, evidence, or rewards, and error messages and logs do not expose sensitive values. |
| 92 | Observe the combined load from timers, expiration, and photo jobs. | Confirm 0 DB requests while the timer is displayed, and measure the expiration batch limit, photo inspection latency, and cost of consecutive retries separately. |
| 93 | Model peak event load to forecast DB query volume and storage use. | Measure rows read and written, connection pool wait time, and bytes uploaded for each operation, then set limits for different participant counts. |
| 94 | Test the initial Vercel and Neon setup with photo storage. | Verify connection limits, external storage, cutoff times, job processing, and costs in the test environment. |
| 95 | Run Postgres restoration and photo object recovery together. | Restored receipts, statuses, photo references, and actual files match. Record recovery time and the amount of data lost. |
| 96 | Rehearse migration to GCP and rollback after writes resume. | Migrate the DB, objects, authentication, and job runners in order, then compare the results of the migration and recovery scenarios. |
| 97 | Check mobile web accessibility and status screens on real devices. | Users can accept missions, take and retake photos, and claim rewards with 200% zoom, landscape orientation, a screen reader, reduced motion, or denied permissions. |
| 98 | Audit traceability from canonical spec→code→tests→evidence. | Verify that the document links match the product's actual APIs, migrations, and asset versions, and update any rules that changed. |
| 99 | Have two participants complete the full on-site course independently. | For each mission, record the start, submission, elapsed time, photo retakes, review, reward claim outcome, and any points where participants dropped out. |
| 100 | Link the SaaS proposal materials to evidence for the implementation, verification, and on-site plan. | The environments, dates, candidate commits, and measurements cited in the proposal can be found in the original execution records. |

[Infrastructure and Migration Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md) · [SaaS Progress](sass/PROGRESS.en.md)
