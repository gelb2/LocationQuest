# 1,000 Additional LocationQuest Tasks

[기록](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../AUDIT-EXPANSION.md)

[Record](CANONICAL.en.md#document-tiers) · [Top-level product planning canonical spec](PRD.en.md) · [Existing 100 tasks](AUDIT-BACKLOG.en.md) · [Execution record](AUDIT-FOLLOWUP.en.md)

| Additional ID | Count | Task |
| --- | ---: | --- |
| A0001–A0551 | 551 | For each building, compare the original footprint with the area and orientation of its 3D triangles. After replacing the building data on 2026-12-04, we reassigned the tasks to an evenly distributed set of 551 buildings from the official dataset. The [map test](../game-map/src/mapped.test.js) compares the areas of all remaining buildings. |
| A0552–A0842 | 291 | For each street tree, check the base of the trunk against the source position, inspect branch junctions, and check for overlap with water surfaces. |
| A0843–A0887 | 45 | For each bike path, compare the outline with the area and vertex heights of the mesh composited onto the terrain. |
| A0888–A0901 | 14 | For each bridge, check the deck outline, railing start and end points, piers, and face normals against the source data. |
| A0902–A0917 | 16 | For 2 water surfaces, 11 green spaces, and 3 river regions, check the net area of each outline after subtracting its holes. |
| A0918–A0921 | 4 | For each displayed place, verify that the source outline and regional position are kept separate from display coordinates for verification. |
| A0922–A1000 | 79 | Add cases with different inputs and observations for the web app and map, place registration, mission issuance and photos, accounts, and recovery. |

Record the unique ID of each feature in the fixed Gyeongancheon Stream version. Each task number continues to refer to its feature after map updates. Preserve failures for each feature. Use the criteria for the relevant work to determine whether a feature can be built and fits the site. [Terrain handoff canonical spec](design/TERRAIN-DATA-CANON.en.md) · [Feature task list](../verification/audit-cases.tsv) · [Execution results by feature](../evidence/audit-map-results.ndjson)

`npm run check:audit` cross-checks the existing 100 tasks, the additional 1,000 tasks, the latest feature rerun results, and the [evidence for decisions](../evidence/audit-run-receipts.json) on reviewed tasks. `npm run check:audit -- --complete` fails if any task is in progress, has failed, or lacks evidence.

## Product and Operations Acceptance Testing

| ID | Task | Pass criteria |
| --- | --- | --- |
| A0922 | Trace the scripts at the 3D entry URL. | The module URLs declared in the build HTML serve JavaScript from the same version. |
| A0923 | Trace the styles at the same URL. | The CSS declared in the build HTML is served as CSS with its original bytes and formatting intact. |
| A0924 | Trace the module preload links in the HTML. | Every module is served as JavaScript without an HTML error response. |
| A0925 | Check the dynamic 2D chunks for the map entry module. | The bundles required by the 2D map are available at the URLs specified by the build, and their bytes match. |
| A0926 | Check the dynamic 3D chunks for the map entry module. | The files served for the 3D map and WebGL resources match the build's dependency list. |
| A0927 | Diagnose the old port that is missing the map module. | A server whose HTML returns 200 and whose scripts return 404 is excluded from the healthy candidates. |
| A0928 | Open 3D directly in a new Safari tab. | The selection buttons and the Gyeongancheon Stream 3D canvas appear together in the browser UI. |
| A0929 | Open the close-up view of Songjeong Bridge in daytime 3D mode. | Songjeong Bridge is selected, and the deck, railings, and both approaches are visible. |
| A0930 | Switch to evening at Songjeong Bridge, then open 2D. | The selected place and evening setting persist, and the canvas switches to 2D. |
| A0931 | Observe the OPEN CRAB water surface in the same Safari browser. | Record how foreground waves, highlights, and distance fog differ from the Gyeongancheon Stream water surface in a side-by-side comparison. |
| A0932 | Fix the black triangle at the left approach in the Songjeong Bridge close-up. | Identify and remove gaps and overlapping faces in daytime and evening oblique views and in views looking down on the deck. |
| A0933 | Compare the gaps in the middle of the Songjeong Bridge railings with the source structural data. | Each break in the railing can be identified as a real opening or an assembly error. |
| A0934 | Check foreground pavement wear on Songjeong Bridge against the source data. | The roadway edges, walkway seams and stains, and lane marking scale are distinguishable up close. |
| A0935 | Adjust the contrast in distant views of Cheongseok Park. | The foreground grass, midground tree canopies, and distant boundary show distinct levels of contrast under the same lighting. |
| A0936 | Inspect repeating windows in reflections from multiple directions on the Gwangju-daero façade. | The actual bands of glazing and separate window sections are distinguishable in both head-on and oblique views. |
| A0937 | Record the camera used for the daytime 120-frame measurements. | The measurements correspond to the location and camera used for that sample. |
| A0938 | Check map zoom accessibility using the keyboard in Safari. | Both buttons change the zoom as expected, and focus stays within the map controls. |
| A0939 | Check for duplicate WebGL canvases immediately after switching modes. | After quickly switching 2D→3D→2D, only the canvas for the final mode remains. |
| A0940 | Check that the map attribution list is reachable by keyboard. | The focus order of buttons and links matches their visual order. |
| A0941 | Open only the regional map with location permission denied. | All four displayed places can be selected without the participant's current location. |
| A0942 | Check whether directions use the map marker. | Quest directions use the reviewed entrance and exclude the map marker from distance calculations. |
| A0943 | Check a report of a shop name change against the existing business record. | The previous name stays in the alias list and history. Only the primary name in the public version changes. |
| A0944 | Register the same business name on multiple floors of one building. | Routes for each floor and distinct entrances can be recorded separately. |
| A0945 | Quarantine a source data row for a shop whose coordinates fall in the middle of the road. | The row remains a candidate and stays unpublished as a participant photo location. |
| A0946 | Combine a shared market entrance with a photo requirement for an individual shop. | The UI clearly distinguishes the entrance used for directions from the subject of the photo. |
| A0947 | Check precedence between an existing business observation and an older observation that arrives late. | The latest reviewed information survives the late arrival of an older value. |
| A0948 | Look up an existing game that was open when a new address version was approved. | The issued mission retains the entrance description from the time of acceptance and the original photo requirement. |
| A0949 | Include a shop across the street with the same business name in the alternative suggestions. | The mission record stays linked to the correct shop without merging the two shops. |
| A0950 | Measure variety at the same time on the same day each week. | Record the number of unique combinations returning participants see in that time slot and when they run out. |
| A0951 | Propose the same action in different words. | A proposal with the same place, action, and verification point is treated as an existing mission. |
| A0952 | Compare different reviewed photo tasks at the same place. | When the required action and verification criteria differ, the tasks remain separate candidates and their limits apply independently. |
| A0953 | Replay a seeded run after deleting a candidate from the current set. | The previous run can be reproduced, and new suggestions exclude the deleted candidate. |
| A0954 | Observe what happens when only one alternative candidate remains. | The system offers the last approved candidate when needed and stops prompting participants to accept again once it runs out. |
| A0955 | Unpublish the round immediately after saving a participant's mission issuance. | Existing receipts stay available, and the round stops issuing new missions. |
| A0956 | Restore an older browser tab while a newer offer is available. | Restoring the tab does not silently issue a different mission under the existing tab ID. |
| A0957 | Compare the remaining time shown when opening two rounds in succession. | Each issued mission uses its own server deadline independently of the timer on the most recently opened screen. |
| A0958 | Use the Back button to check the photo receipt finalized at the deadline. | The date, receipt, and operator decision still match after navigating through browser history. |
| A0959 | After uploading a photo, sign in to a different account and open the receipt. | The original photo and submission result from the previous account stay inaccessible. |
| A0960 | Compare results for two JPEGs that differ only in compression level. | Record the results of byte-level duplicate detection and image similarity checks independently. |
| A0961 | Check orientation tag 6 in an iOS photo. | The subject appears upright in the operator's portrait preview. |
| A0962 | Check the horizontal mirror orientation tag in an iOS photo. | Sign text appears in the orientation intended when the photo was taken. |
| A0963 | Lock the device while the Safari camera screen is open, then return to it. | The UI distinguishes a file already received from an active camera, and the deadline stays the same. |
| A0964 | Close the picker on Android, then reopen the camera. | Canceling the selection creates neither an empty photo submission nor a duplicate session record. |
| A0965 | Test selecting a HEIC file with no MIME type specified. | The UI reports whether the file is accepted or could not be read, based on the actual file header and policy. |
| A0966 | Submit an original photo whose EXIF location differs from the browser location. | The UI shows the source of each location separately, and the submission requires manual approval. |
| A0967 | Review an original photo that shows signs of manipulation but contains the correct person. | The reason for the hold and the reason for the actual decision are saved separately. |
| A0968 | Submit files with the same hash in quick succession immediately after selecting a photo. | A retry of the same request can be distinguished from a new capture attempt. |
| A0969 | Inject a failure that affects only the processing message after the photo checker creates a preview. | The retry finds the correct preview without storing a duplicate file. |
| A0970 | Open a quarantined, corrupted object in the operator UI. | The UI shows the file check failure and the next action without falling back to an original-file download. |
| A0971 | Have a second reviewer save while the first reviewer is editing the reason. | The stale view handles the conflict without overwriting either of the two final decision reasons. |
| A0972 | Check the payout guide with a screen reader. | The test reward unit and payout confirmation status match the button names. |
| A0973 | Reproduce a failure to open the next mission after claiming a reward. | The claimed test reward is retained, and only the next mission can be reopened. |
| A0974 | Verify what happens when a participant loses eligibility after mission issuance. | Existing submissions and rewards are handled separately under the existing permission rules. |
| A0975 | Register the same external subject for the web app and MCP with different authorization servers. | The internal participant is found only when both the issuer and subject match the registered pair. |
| A0976 | Use the existing cookie after relinking the sign-in to a different internal account. | The existing game session cannot retrieve tasks for the newly linked account. |
| A0977 | Use the browser's Back button to resend the sign-in authorization response. | The second authorization code is ignored, and the existing session is preserved. |
| A0978 | Sign out of only one of two independent browser sessions. | Only the signed-out session ends, and the other session stays linked to its account. |
| A0979 | Test a third-party AI request for expanded consent scopes. | The AI gains only permission to read missions. |
| A0980 | Restore the cached AI authorization indicator without a user connection. | The game makes no AI calls for mission issuance, review, or rewards even if the indicator remains visible. |
| A0981 | Compare two browsers when the external AI service reaches its spending limit. | Game mission processing continues, and the service responsible for the cost and failure is identifiable. |
| A0982 | Refresh the tool list after revoking the live host connection. | A revoked account can no longer access the tools. |
| A0983 | Check whether server secret environment variables leak into built assets. | The test marker is absent from JS, CSS, source maps, and map data. |
| A0984 | Send a photo upload while waiting for a DB connection from the pool. | The system distinguishes the object upload from the metadata commit failure and allows the request to be retried. |
| A0985 | Check map-only access and mission offer lookup on a server with restricted writes. | Maps and offers remain readable, and game data changes require separate permissions. |
| A0986 | Stagger batch lease expirations across two photo checker instances. | The old lease token cannot commit results for the new lease. |
| A0987 | Test recovery when the photo object for a successful submission and the DB snapshot are from different times. | Recovery detects missing objects and distinguishes them from valid previews. |
| A0988 | Restore a state in which an object version exists but production read access has been revoked. | Recovery does not reinstate previous public access. |
| A0989 | Compare authorization callbacks for preview and production hosts on the initial hosting setup. | Credentials obtained on the test host cannot establish a production participant session. |
| A0990 | Request stale static HTML from the production candidate. | The browser receives the modules for that version or a consistent newer HTML response, and the page works. |
| A0991 | Test the return flow after signing in again through live Android App Links. | As soon as authorization succeeds, the participant returns to the mission URL they were accessing. |
| A0992 | Resend the same key immediately after moving the production candidate to different physical cloud infrastructure. | The original receipt committed in the previous DB can be retrieved with the same ID. |
| A0993 | Close the access segment because of planned construction along the course. | Hide the closed segment from new participants and show the change to existing participants. |
| A0994 | Compare sign readability on site in morning sunlight and in the evening. | Record the photo retake rate for each time of day and separately log photos missed because of glare. |
| A0995 | Hand over details of the facilities shown on the map and those that are inaccessible on site. | Keep the visual landmarks and exclude them from consideration for missions. |
| A0996 | Verify the location during manual on-site review without contacting the participant. | Record which evidence cannot be found using the review screen alone and what caused the extra time needed to fill the gaps. |
| A0997 | In the Sass materials, link the map version and evidence from the actual location in the same entry. | The observation data and the product capture version can be located separately for each representative building. |
| A0998 | After changing the 3D surface, compare it with the baseline again at the same resolution. | The measurements and captures for both the original and the candidate document the foreground, midground, background, and material changes. |
| A0999 | Record actual AI usage costs separately from game server costs. | For the same query, verify the AI charge, the game read cost, and the period covered by each piece of evidence. |
| A1000 | Check the 1100 objectives for omissions and false passes. | All IDs for the existing 100 and the additional 1,000 are linked to their original evidence, and every pass is backed by evidence. |
