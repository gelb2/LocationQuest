# Local 3D Billboard Test

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../research/billboard-ad-poc/README.md)

[Record](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../PRD.en.md) · [Earlier billboard technical review](../../records/BILLBOARD-ADS-ADAPTER-REVIEW-20261210.en.md)

Run the test from the repository root to display a billboard in Chrome and record tracking event timing and frame times.

## Setup

You need the repository’s `three` and `playwright-core` dependencies, Node.js, and an installed copy of Google Chrome. If the dependencies are available only in the reference directory, create a symlink with the command below and remove only the symlink after the test and documentation checks finish. [Local runtime environment](../../ADR-001-MACOS-NATIVE.en.md)

```sh
ln -s /Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/node_modules node_modules
```

## Run the Test

1. Run the command from the repository root. The server listens at two loopback addresses, and the runner uses headless Chrome. The test fetches the public VAST tag and video at runtime and plays the video.

   ```sh
   node research/billboard-ad-poc/measure.mjs /tmp/locationquest-billboard
   ```

2. Check `results.json`, `processes.json`, and the 5 PNGs in the specified directory. The runner records observations and errors even if the test fails. It replaces the original tag’s tracking URLs with local recorder URLs and calls those instead.
3. The runner closes the Chrome instance and server it started on completion, failure, or interruption. An empty `shutdown.remaining` list in `results.json` means all recorded PIDs have exited. If you created a temporary symlink, remove it with `unlink node_modules`. [Test browser cleanup](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#browsers-used-for-checks)

For manual testing, run `node research/billboard-ad-poc/server.mjs` and open the `page` URL it prints. Use the buttons to check the creatives and occlusion. The automated run checks both the Google and IAB samples. Press Ctrl-C in the terminal where you started the server to stop it.

## Test on the Actual Map

Added on 2026-12-12. The test injects code into a local map build and leaves production code unchanged. See the [billboard integration record](../../records/BILLBOARD-ADS-INTEGRATION-20261212.en.md) for results and conclusions.

1. Count candidate ad placements. Use the same function as the map to select transit shelters from the terrain tiles.

   ```sh
   node research/billboard-ad-poc/slots.mjs game-map/public/tiles research/billboard-ad-poc/evidence/slots-gwangju.json
   ```

   When the Seoul tiles are available, pass the Seoul tile directory (`cities/seoul/tiles` in the city configuration).
2. Build the map and measure it in a Mac browser (390×844, 4× CPU slowdown) or an Android emulator. Per the user’s instruction (2026-12-12), use no connected physical phones until the user says otherwise. The script serves the static map files (`LQ_MAP_PORT`) and starts the creative server on a separate origin (`LQ_PORT`). It targets only the emulator with `adb -e`, sets up `adb reverse` for both ports and a DevTools forward, then removes only those three rules and closes only the tab it opened.

   ```sh
   npm run -s build:map
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/map-measure.mjs /tmp/lq-ads-map mac 4
   LQ_PORT=43950 LQ_MAP_PORT=43951 AD_ROUNDS=2 node research/billboard-ad-poc/map-measure.mjs /tmp/lq-ads-map emulator 1
   ```

3. Check the Metamoa and TargetPick adapters against response examples from the public docs using `node research/billboard-ad-poc/adapters.check.mjs`

4. Display and measure aerial ads (airships and banner-towing planes) and digital billboards on the Namsan map in Seoul. Pass the Seoul tile directory to `slots.mjs` and `seoul-sites.mjs` to count Seoul shelters and candidate sites for new digital billboards.

   ```sh
   node research/billboard-ad-poc/seoul-sites.mjs game-map/public/cities/seoul/tiles research/billboard-ad-poc/evidence/sites-seoul.json
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/aerial-measure.mjs /tmp/lq-ads-aerial 4
   ```

   Before displaying an aerial ad, the [aerial ad injection code](../../../research/billboard-ad-poc/aerial-probe.js) checks the depth of a strip along the top of the screen. It skips the ad if the strip is occluded.

5. Load the DuskSortie airship (L 30) and transport aircraft (C-130J) models and flight calculations from the DuskSortie repository in read-only mode. Display them on the Namsan map and attach billboards and placards. `DUSK_ROOT` points to the DuskSortie repository (the default is the path on this Mac).

   ```sh
   LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/dusk-measure.mjs /tmp/lq-ads-dusk 4
   ```

6. Check the aerial ads integrated into the map (game-map/src/ads/). Verify that Gwangju and Seoul with ads disabled fetch no ad files, and that Seoul with `ads=1` records impressions. Impressions are recorded only in a build that restores the `boards.measure()` call in [picture.js](../../../game-map/src/world-real/map/picture.js) ([impression criteria](../../SKY-ADS-CANON.en.md#impression-criteria)). Skip frame measurements. Run the check from a shell that holds the GPU measurement lock.

   ```sh
   npm run -s build:map
   bash .agents/team/tools/gpu-lock.sh take LocationQuest-ads $$ && LQ_MAP_PORT=43951 node research/billboard-ad-poc/sky-check.mjs /tmp/lq-sky 150; bash .agents/team/tools/gpu-lock.sh release $$
   ```

7. Check the ground-level ads and digital billboards integrated into the map. Verify that Gwangju and Seoul with ads disabled fetch no ad files. In Seoul with `ads=1`, position the camera at the viewpoints in the placement file. Save impression records and daytime and nighttime screenshots for wall-mounted digital billboards (intersection rules and OpenStreetMap), rooftop digital billboards, shelter ad panels, and the Namsan digital billboard. As in item 6, impression records require a build with the call restored. When map tiles or source data change, run the placement tool first. These tools produce the source data: [district permits and fund-raising billboards](../../../game-map/tools/ads/rooftop_permits.py), [confirmed screens and department stores](../../../game-map/tools/ads/real_screens.py), and [OpenStreetMap](../../../game-map/tools/ads/osm_ads.py).

   ```sh
   node game-map/tools/ads/ground-sites.mjs
   npm run -s build:map
   bash .agents/team/tools/gpu-lock.sh take LocationQuest-ads $$ && LQ_MAP_PORT=43951 node research/billboard-ad-poc/ground-check.mjs /tmp/lq-ground; bash .agents/team/tools/gpu-lock.sh release $$
   ```

   Pass a region (`gangnam`, `dongdaemun`) as the second argument to capture one site of each type in that region and one view from above. Pass a third argument (site types separated by commas, for example `roof-screen`) to check only those types again.

The [injection code](../../../research/billboard-ad-poc/map-probe.js) creates the billboard with an object constructor from the map bundle. It counts visible billboard pixels by comparing them with the depth buffer the map has already rendered. The map discards its CPU-side vertex arrays after uploading them to the GPU, so raycasting cannot measure occlusion.

## Local Fixed-Term Sponsorship Preview

Run from the repository root to see placements, modes, creative IDs, approval dates, and days for Seoul and Gyeonggi Gwangju. The preview selects the eligible creative. Whether a banner appears depends on the game camera and existing visibility rules. [Fixed-term sponsorship rules](../../SKY-ADS-CANON.en.md#fixed-term-sponsorship-trial) · [Fly Pieter case study](../../records/BILLBOARD-ADS-FLY-PIETER-20261229.en.md)

```sh
node research/billboard-ad-poc/sponsor-preview.mjs 2027-01-03
node --test research/billboard-ad-poc/sponsor-schedule.test.mjs
```

The preview loads the game's format helper through its existing `three` dependency. Copy the [sample campaign file](../../../research/billboard-ad-poc/sponsor-example.json), change the dates, modes, approval state, or creative, and pass the new JSON path as the second argument. The default date is 2027-01-03. On the end date the preview shows demo art or the next approved creative. Seoul's ground placements show the demo creative assigned by the game. The aerial fallback lists the existing rotation.

`--inventory` counts the full Seoul ground file by media kind and format and reports the eligible screen and billboard counts separately. Copy the `slot` and `fingerprint` fields from `--fingerprint` into the approval JSON. Pass that file as the final argument to `--site` to preview both modes. A missing or changed fingerprint falls back to the current placement’s demo art. Wrapped screens and incompatible formats are excluded from direct assignment.

```sh
node research/billboard-ad-poc/sponsor-preview.mjs --inventory
node research/billboard-ad-poc/sponsor-preview.mjs --fingerprint -19_0/wall-screen/1
node research/billboard-ad-poc/sponsor-preview.mjs --site -19_0/wall-screen/1 2027-01-03 data.json
```

## Ad Creatives and Tracking

```mermaid
flowchart LR
    engines["Image · VAST · Native"] --> normalize["Response adapter"]
    normalize --> display["Display texture on a Three.js mesh"]
    display --> timing["Render start · Playback timing · Visibility check"]
    timing --> record["Local tracking recorder"]
```

The adapter extracts the creative and tracking URLs from each provider response, and the billboard displays each creative as a texture in the same way. For VAST linear ads, the browser plays the MP4. For native ads, the texture comes from a canvas with the headline drawn below the image.

The visibility check uses raycasting (checking for objects in the line of sight) to determine which surfaces are visible. See the work record for current browser results and measurements. [Test results](../../records/BILLBOARD-ADS-POC-20261210.en.md)

## Test Plan

We reviewed PRD LQ-05 and the canonical specs for graphics rendering, rendering strategy, and web architecture. The test validates the ad delivery path in a standalone scene and preserves the product requirements and map rendering rules. Test code lives in `research/`, which is excluded from deployment. [Graphics rendering](../../design/GRAPHICS-RENDERING-CANON.en.md) · [Rendering strategy](../../design/RENDERING-STRATEGY-CANON.en.md) · [Web architecture](../../WEB-ARCHITECTURE-CANON.en.md)

| Input | What to verify |
| --- | --- |
| Cross-origin image with the response header enabled and disabled | Texture upload and fallback to the default creative |
| Public VAST and sample native responses | First frame, tracking event timing, web requests, and visible pixels |
| Cross-origin iframe and a building | Browser exceptions and two CSS3D scenes, one in front and one behind |
| Head-on view, occlusion, small visible area, steep angle, and hidden tab | Reset of the continuous visibility timer and a single viewable impression |
| 0·3·10 billboards | Frame intervals, render time, draw calls, and estimated memory use |
