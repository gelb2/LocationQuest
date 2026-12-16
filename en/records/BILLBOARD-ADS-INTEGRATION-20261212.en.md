# LocationQuest Map Billboard Integration and Live Map Measurements

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-12 · [LocationQuest PRD](../PRD.en.md) · [Billboard Research](BILLBOARD-ADS-RESEARCH-20261210.en.md)

Ads will launch in Seoul before Gwangju (user, 2026-12-12). The 72 Seoul Namsan tiles contain 1,511 shelters with 3,022 ad faces. [Aerial Ads and Seoul Ad Meshes](BILLBOARD-ADS-AERIAL-20261212.en.md) covers aerial ad formats and ground-level ad meshes in Seoul.

1. The front and back faces of bus shelter ad boxes are the surfaces available for billboards on the current map. The 556 Gwangju terrain tiles contain 973 shelters with 1,946 faces (0.98m wide · 1.6m high). Shop, hospital, and public building signs were excluded because they display real names.
2. With 0·3·10 billboards on the live map, the p95 frame interval was 16.7~16.8ms on both the Mac (390×844, 4× CPU slowdown) and the Galaxy S25 FE. Checking billboard visibility against the map's existing depth buffer took 0.6~1.4ms per check. Rendering the scene again for the check took 10.9~26.2ms and worsened the p95 frame interval to 33.3~33.4ms in the main tests on the Galaxy and Mac.
3. On a phone in portrait orientation, a shelter face exceeds the impression threshold (1.5% of the screen) within about 11m when viewed head-on. The map's default bus stop view (8m·67°) fell below the threshold. The head-on view at 7m counted 1 impression after 1,096ms on the Mac and 1,011ms on the Galaxy.
4. The test adapter supports Metamoa's manual integration (serve·report) and TargetPick's publisher API (native 640×960 image). Metamoa caps placements at 30 per space and has face aspect ratio constraints (the bus stop billboard in its public model catalog is portrait at 512:1024). TargetPick requires a business account, a tax invoice, and a server-side proxy that forwards the user's IP address and browser information.
5. Metamoa settles monthly in KRW and pays after review. For individuals, it uses their resident registration numbers to report tax withholding. On 2026-12-12, 69 Gold-tier (8:2) slots remained. New contracts use a 6:4 split starting 2027-01-01. The minimum payout, payment date, payout fee, and applicable tax rate are undisclosed and can be checked after opening an account. The current access password blocks space listing review and `ads.txt` publication.

## Candidate Ad Placements

The counts came from reading the terrain tile data with the same functions the map uses to read tiles and select bus stop locations. The Seoul Namsan tiles landed in develop on the evening of 2026-12-12 and were counted with the same command (1,511 shelters, 3,022 faces). [Seoul Results](../../research/billboard-ad-poc/evidence/slots-seoul.json) [Placement Counting Script](../../research/billboard-ad-poc/slots.mjs) · [Gwangju Results](../../research/billboard-ad-poc/evidence/slots-gwangju.json)

| Candidate Surface | Where the Map Creates It | Face Size and Aspect Ratio | Gwangju Count | Decision |
| --- | --- | --- | --- | --- |
| Front and back faces of shelter ad boxes | Ad box (`both(1.97, .082, …)`) in [Shelter Geometry](../../game-map/src/world-real/bus-stops.js) and [Poster Artwork](../../game-map/src/world-real/stop-prints.js) (350×500, a view of "Gwangju, Gyeonggi-do") | 0.98×1.6m, 0.61:1 portrait. The map artwork is 0.7:1 | 973 shelters, 1,946 faces. 224 tiles with shelters, at most 18 per tile (12_18·13_16), median 4 | **First choice.** Real bus shelters also use these boxes for ads. Keep the current artwork when no ad is available. |
| Shelter arrival display and route board | `screen` (0.92×0.43m) and `routes` (0.66×0.95m) in the same shelter | 2.1:1, 0.69:1 | 1 of each per shelter | Exclude. These surfaces display bus information. |
| Shop signs and projecting signs | `signMaterial` and `bladeMaterial` in [Ground-Floor Shops](../../game-map/src/world-real/ground-floor.js) | Storefront bay width × 0.72m | 15,058 commercial buildings, 11,612 business names | Exclude. These surfaces display registered business names, so an ad could be mistaken for that shop's own advertising. [Article 3 of the Act on Fair Labeling and Advertising](https://www.law.go.kr/법령/표시·광고의공정화에관한법률/제3조) |
| Public building and terminal name signs, and hospital building signs | [Public Buildings](../../game-map/src/world-real/civic.js), [Hospital Building Signs](../../game-map/src/world-real/street-buildings/ga-tower-boards.js) | Varies by building | Public building names, 11 hospitals | Exclude. These are real institution and hospital names. |

Shelter ad boxes render only within 62m of the camera (`nearRange`). At 62~400m, the map renders simplified shelters without ad boxes. In the map viewport (390×574 CSS pixels, 57° vertical field of view), one face viewed head-on occupies a fraction of the screen given by `1.958 ÷ 거리(m)²`, so it covers 1.5% at about 11.4m and 0.05% at 62m. At 7m head-on, the calculated coverage was 4.0% and the measured projected coverage was 3.95%. [Live Map Measurements](#measurements-on-the-live-map)

| Distance from Camera to Face | What the Map Renders | Head-On Screen Coverage |
| ---: | --- | ---: |
| 7m | Ad box and artwork | 4.0% |
| 11.4m | Ad box and artwork | 1.5% |
| 62m | Rendering limit for ad box and artwork | 0.05% |
| 62~400m | Simplified shelter without an ad box | Less than 0.05% |

## Integration Design

The flow runs from bus stops on terrain tiles through settlement by the ad engine.

```mermaid
flowchart LR
  tile[Terrain tile bus stop layer] -->|Select shelters| sites[Select shelter locations]
  sites -->|Coordinates for two faces| faces[Ad face coordinates]
  faces -->|Register by tile| registry[Ad placement registry]
  registry -->|Front face within 62m of the camera| near{Nearby front face}
  near -->|HTTPS serve| engine[Ad engine]
  engine -->|ad=null| fallback[Current poster artwork]
  engine -->|Creative and token| adapter[Normalize in adapter]
  adapter -->|CORS-enabled image| texture[Upload texture]
  depth[Map depth buffer] -->|Every 200ms| measure{Check visibility}
  texture -->|Render ad face| measure
  measure -->|1.5%·50%·55°·1 second| report[Send events]
  report -->|HTTPS events| verify[Ad engine server validation]
  verify -->|Valid impressions| payout[Monthly settlement and payout]
  close[Unload tile] -->|Discard tokens and textures| registry
```

The map registers ad faces when a tile loads. It requests ads only for front faces within 62m of the camera and sends the ad engine only the results of visibility checks that use the map's existing depth buffer.

<details>
<summary>Diagram Nodes and Edges</summary>

| id | Name | Type | Column | Row | Measurements |
| --- | --- | --- | --- | --- | --- |
| tile | Terrain tile bus stop layer | Source | 0 | 1 | 1,110 bus stops in Gwangju |
| sites | Select shelter locations | Process | 1 | 1 | 973 shelters |
| faces | Ad face coordinates | Process | 2 | 1 | 1,946 faces |
| registry | Ad placement registry | Process | 3 | 1 | 28 faces loaded in the test scene |
| near | Nearby front face | Decision | 4 | 1 | 62m ad box rendering distance |
| engine | Ad engine | External | 5 | 1 | No record (before account setup) |
| fallback | Current poster artwork | Result | 6 | 0 | No record |
| adapter | Normalize in adapter | Process | 6 | 1 | 2 public sample responses passed |
| texture | Upload texture | Process | 7 | 1 | 512×832, 1.70MB per texture |
| depth | Map depth buffer | Source | 7 | 2 | 0.6~1.4ms per check |
| measure | Check visibility | Decision | 8 | 1 | 3.09%·78% at 7m head-on |
| report | Send events | Process | 9 | 1 | 1 impression (local) |
| verify | Ad engine server validation | External | 10 | 1 | No record (before account setup) |
| payout | Monthly settlement and payout | Result | 11 | 1 | No record (before account setup) |
| close | Unload tile | Process | 3 | 2 | 16 tile slots |

| from | to | Label | Supporting Data |
| --- | --- | --- | --- |
| tile | sites | Select shelters | 973 of 1,110 stops |
| sites | faces | Coordinates for two faces | 2 faces per shelter |
| faces | registry | Register by tile | At most 18 shelters per tile |
| registry | near | Front face within 62m of the camera | `nearRange` 62m |
| near | engine | HTTPS serve | Metamoa `GET /ads/v1/serve` |
| engine | fallback | ad=null | No ad assigned |
| engine | adapter | Creative and token | Metamoa `faces[].image_url`·`token` |
| adapter | texture | CORS-enabled image | Origin with the required CORS headers |
| depth | measure | Every 200ms | Metamoa SDK check interval |
| texture | measure | Render ad face | At least 1 draw call per billboard |
| measure | report | 1.5%·50%·55°·1 second | IAB·MRC static ad criteria |
| report | verify | HTTPS events | Batches of 20 events |
| verify | payout | Valid impressions | CPM of 8,000 won per 1,000 impressions |
| close | registry | Discard tokens and textures | 16 tile slots |

</details>

### Map runtime integration points

The production code was left unchanged. The table below lists the files and functions that would change during integration. The [test injection code](../../research/billboard-ad-poc/map-probe.js) ran the same logic outside the production code.

| Step | File and function | Changes | Owner |
| --- | --- | --- | --- |
| Ad face coordinates | Ad box in `shelter()` and `inside` array in `assembleBusStops()` in [shelter geometry](../../game-map/src/world-real/bus-stops.js) | Export the positions, orientations, and dimensions of both faces as constants (`x 2.052/1.888, y 1.18, z −1.58, 0.98×1.6m`). Render the ad panel separately, 4mm in front of the existing image. The existing image remains visible when no ad is available. | graphics |
| Ad slot registry | First `near` step in `prepare()` in the [tile map](../../game-map/src/world-real/tile-world.js), immediately after the `assembleBusStops` call. For region maps, use the equivalent point in `buildScene()` in the [scene](../../game-map/src/world-real/scene.js). | Use `stops.filter(stop => stop.roofed)` and `seat(stop, roadAt, { across: 1.2 })` to calculate the face coordinates, pass them to `ads.add(tile, faces)`, and add `tile.lifetime.push(() => ads.drop(tile))`. | graphics |
| Depth for visibility checks | `picture` in [screen compositing](../../game-map/src/world-real/film.js), the render target with a depth texture attached | Expose the depth texture so other modules can read it. Keep using the same texture when the frame budget disables MSAA (`samples`). | graphics |
| Frame loop | After `world.film.render` in `draw()` in the [map](../../game-map/src/world-real/map.js), and in `lifetime.defer` | Call `ads.measure(camera, now)` every 200ms. Compile the visibility shader before the first frame (the first check took 287.5ms in an earlier test run on a Mac with a 4× slowdown). Also pass the tab’s hidden state, window focus, and the number of camera inputs. | graphics |
| Integration module | New folder `game-map/src/ads/` for the slot registry, visibility checks, and per-engine adapters | Engine response → normalized creative → texture → visibility → reporting. Terrain and building loaders do not depend on ad requests. [Test adapters](../../research/billboard-ad-poc/adapters.mjs) | graphics (map) and ads (design) |
| TargetPick request proxy | New API `src/app/api/ads/` | Attach the user’s IP and browser information and send the request to the TargetPick server. Pass the response through to the map unchanged. | server |

The visibility check combines all ad panels into a single mesh and renders it once to a small target at half the screen size, using a different color for each panel. It discards pixels more than 5cm behind the map’s depth buffer, then reads and counts the remaining pixels asynchronously. The map clears the CPU-side vertex arrays after uploading them to the GPU ([GPU-only storage](../../game-map/src/webgl-resources.js)), so raycasting could not measure occlusion. On the first attempt, the raycast tried to read an empty array and threw an error.

### Tile streaming and impression token lifetime

```mermaid
stateDiagram-v2
  [*] --> Registered: Register faces during the tile's near stage
  Registered --> Requesting: Front face within 62m of the eye
  Requesting --> ExistingImage: ad=null or error
  Requesting --> Displaying: Creative and token arrive
  Displaying --> ImpressionSent: Meets visibility criteria for 1 continuous second
  ImpressionSent --> Displaying: Report visible time every 5 seconds
  Displaying --> Discarded: Beyond 120m, tile closes, or 30 minutes elapse
  ImpressionSent --> Discarded: Beyond 120m, tile closes, or 30 minutes elapse
  ExistingImage --> Discarded: Tile closes
  Discarded --> Registered: The same tile opens again
  Discarded --> [*]
```

Each token covers one display of one ad face. When the tile closes, abort any in-flight request and discard the token and texture.

- Make a single request when the face is within 62m of the eye and its front side faces the viewer. Do not request an ad on every frame. The ad is discarded beyond 120m, so moving back and forth within 62~120m does not trigger another request.
- When a tile closes, `close(tile)` invokes `tile.lifetime`. Use that teardown to abort the request (`AbortController`), release the texture, and discard the token. If the same tile opens again, do not reuse the previous token for the new display.
- Metamoa counts an impression only after about 2 seconds have passed since serving the ad. It counts one impression, one click, and one entry per token. The SDK gets a new token every 30 minutes. The token validity period is unpublished. [Metamoa ad guide](https://metamoa.com/ads/llms.txt)
- Each Metamoa space can have up to 30 operator-managed slots and up to 5 slots created through the SDK that are pending approval. Gwangju’s 1,946 faces cannot each have their own registered slot. Once an account is available, check whether a few fixed-name slots can be assigned to whichever faces are currently nearby.

### Access password, CSP, and privacy policy

| Item | Current configuration | Changes for ad integration | Owner |
| --- | --- | --- | --- |
| Access password | The [request gateway](../../src/proxy.ts) requires a password cookie for all URLs except `/access`, `/api/access`, `/mcp`, and a few others. `/game-map` and `/ads.txt` also return 401. | Metamoa enables ads after it lists the space and verifies ownership. With password protection enabled, reviewers and regular visitors cannot open the map. If using programmatic supply such as Borellion, add `/ads.txt` to the list of public URLs. Once an account is available, check how to submit the map for review with password protection enabled. | server, with the user deciding when to make it public |
| Map CSP | `mapPolicy` in the [response policy](../../next.config.mjs) sets `default-src 'none'`, `script-src 'self'`, `connect-src 'self'`, and `img-src 'self' data:`. It has no `frame-src`. | For Metamoa, add `https://metamoa.com` to `script-src`, `connect-src`, `img-src`, and `frame-src`. The human verification frame requires `frame-src`. For TargetPick, requests go through our server, so `connect-src 'self'` applies. Creative images and tracking URLs can use different hosts for each bid, so `img-src https:` is required. | server |
| Referrer | Site default `strict-origin-when-cross-origin` | The Metamoa SDK sets `no-referrer-when-downgrade` on every request and sends the full URL. For a `vercel.app` space, the hostname must match exactly. City URLs differ only in `?city=`, so check whether each city can have its own space once an account is available. | server |
| Privacy policy | The [privacy policy page](../../src/app/privacy/page.tsx) discloses login cookies and access logs. | Metamoa (Float Inc.) receives the referrer, a group of access IP addresses, and a browser ID from `localStorage`, and uses a Cloudflare Turnstile frame for human verification. For TargetPick (CJ MezzoMedia), our server forwards the IP address, browser information, screen size, OS, page URL, and age level −1 (unknown). Document the recipients, data fields, purposes, retention periods, cross-border transfers, and how to opt out. Do not send GPS data, photos, or camera paths from location missions. | product |

## Adapter comparison

I fed example responses from the public docs into the [test adapters](../../research/billboard-ad-poc/adapters.mjs) and used the [verification script](../../research/billboard-ad-poc/adapters.check.mjs) to check that they produced the values the map’s ad panels use (image URL, click URL, impression and viewability tracking, and token). Docs accessed on 2026-12-12.

| Item | Metamoa manual integration | TargetPick publisher API |
| --- | --- | --- |
| Request | Browser SDK `ads.serve(name)` → `GET /ads/v1/serve?space=&key=mm_adpub_…&slot=&vid=` | Our server → `POST https://ssp.mman.kr/ssp.mezzo/?pub=&media=&section=&used_type=api`. Test server `ssp-stg.mman.kr`. Request body includes `device` (ua, ip, w, h, and os required), `site` (domain and page_url), `ad` (section, w, and h, plus `assets` for native ads), and `user.age_level`. |
| Response | `ad` or `null`. `ad.token`, `enter_url`, `kind`, `building_id`, `mode`, `faces[].image_url` | `seatbid[0].bid[0]` contains `adm` (native ad JSON), `price`, `w` and `h`, `ext.eventtrackers`, `ext.viewability { impression, time }`, and `ext.product_no`. |
| Image fit on the shelter face | The public `busstop-shelter` model (bus stop ad panel) has a portrait image face of 512:1024 (0.5:1). Scaling it to the height of the shelter face (0.61:1) leaves space on both sides. The billboard models (1024:944, 2048:784, 2048:848, 2048:1136) are landscape. In the first version, I looked only at the billboard models and wrote “all are landscape.” I reread the full public model table and corrected it the same day. | Product 89 `Native_외부판매용(CPM)_640x960_이미지` (Native ad for external sales (CPM), 640x960 image) (0.67:1). Scaling it to the height of the portrait face makes it 9% wider than the face. |
| Impression reporting | `report(name, { type:'imp', token, ms, area, inside, vis, focus, inputs, wd })`. Use `time` for visible time and `click` for clicks. The SDK sends events to `POST /ads/v1/events` in batches of 20. | Call the `event:1` URL on display and the `event:6` URL on click. Call `viewability.impression` after the ad has been visible for `time` (e.g., 2,000ms). If the URL is never called, the event is not counted. |
| Human verification | Metamoa holds impressions when the hidden Metamoa frame (Turnstile) has no verification pass. It releases them if the share that could not be verified is 20% or less at month-end. | The public docs do not describe this. |
| Adapter output | `metamoaFace()` returns the image URL, token, and entry URL. | `targetpickNative()` returns the image URL, impression, click, and viewability tracking, and the viewability duration. |

[Metamoa ad guide](https://metamoa.com/ads/llms.txt) · [Metamoa developer docs](https://metamoa.com/ads/docs) · [TargetPick publisher integration API](https://docs.targetpick.io/api/common.md) · [TargetPick documentation index](https://docs.targetpick.io/llms.txt)

## Measurements on the live map

2026-12-12 15:10~15:45 KST, we built the map from the develop version (5e1a5980) in this working folder and opened it locally. We used the Gyeonggi Gwangju Station Entrance stop (ID 54150) in tile 12_18, which has the most bus shelters. After the map positioned the camera in front of the stop, we waited 15 seconds. We placed 0, 3, or 10 billboards on the shelter faces, starting with those closest to the camera, using 512×832 images from another origin with CORS enabled. We measured 240 frames per condition. We alternated between devices for 3 runs on the Mac and 2 on the Galaxy. [Measurement script](../../research/billboard-ad-poc/map-measure.mjs) · [Raw Mac data](../../research/billboard-ad-poc/evidence/map-mac.json) · [Raw Galaxy data](../../research/billboard-ad-poc/evidence/map-galaxy.json)

| Device | Browser and GPU | Viewport | Time to first render |
| --- | --- | --- | ---: |
| Mac | Chrome 159 headless, Apple M4 Pro (ANGLE Metal), 4× CPU slowdown | 390×844 CSS, DPR 3, map area 390×574 | 3.5 seconds |
| Galaxy S25 FE (SM-S731N, Android 17) | Chrome 158, Samsung Xclipse 940 (ANGLE Vulkan) | 384×692 CSS, DPR 2.81 | 5.9 seconds |

| Device | Billboards | Visibility check | p95 frame interval | Draw calls | Median CPU time per check (max) |
| --- | ---: | --- | --- | --- | --- |
| Mac | 0 | None | 16.7 · 33.3 · 16.7ms | 201 · 208 · 210 | — |
| Mac | 3 | Depth comparison | 16.7 · 16.7 · 16.7ms | 203 · 210 · 214 | 0.8~1.4ms (2.6ms) |
| Mac | 10 | Depth comparison | 16.7 · 16.7 · 16.7ms | 215 · 222 · 228 | 0.8~1.1ms (2.5ms) |
| Mac | 10 | Off | 16.8ms | 216 | — |
| Mac | 10 | Scene redraw | 33.3 · 16.7ms | 216 · 222 | 13.0ms (18.4ms) · 10.9ms |
| Galaxy | 0 | None | 16.8 · 16.8ms | 208 · 212 | — |
| Galaxy | 3 | Depth comparison | 16.8 · 16.8ms | 212 · 239 | 0.6~0.7ms (1.0ms) |
| Galaxy | 10 | Depth comparison | 16.8 · 16.8ms | 224 · 277 | 0.6~0.7ms (0.9ms) |
| Galaxy | 10 | Off | 16.8ms | 226 | — |
| Galaxy | 10 | Scene redraw | 33.4ms | 226 | 26.2ms (36.4ms) |

- `·` separates values from different runs. The p95 frame interval is the 95th percentile of the time between browser screen updates. Draw calls are the 120-frame average reported by the map's performance overlay. The single 33.3ms reading for the Mac with 0 billboards occurred in the no-billboard condition.
- Across all three Mac runs and the first Galaxy run, draw calls increased by +2~+4 with 3 billboards and +12~+18 with 10. In the second Galaxy run, nearby tiles were built and the triangle count also rose from 428,000 to 549,000. Draw calls increased by +27·+65. The baseline also rose between runs for the same reason. We did not separately count how many times the planar reflection pass redrew billboards.
- The second Mac scene-redraw result (16.7ms, 10.9ms per check) comes from the rerun described below.
- Each billboard image uses 512×832×4 bytes = 1.70MB without mipmaps, and 10 images use 17.0MB. Off-screen billboards were not uploaded to the GPU. When we went from 0 to 10 billboards, the map counted +8 textures in the second Mac run and +9 in the first Galaxy run, including 1 render target for the visibility check. The JS heap ranged from 71.8~108.1MB on the Mac and 77.1~124.0MB on the Galaxy and did not vary with the billboard count.
- After we placed the billboards, the first visibility check took 4.3~13.3ms of CPU time on the Mac and 16.0~22.2ms on the Galaxy. An earlier test run on the same Mac took 287.5ms. The production code compiles the visibility shader before the map's first render.

| Viewpoint | Ad face | Screen coverage | Visible fraction | Angle | Result |
| --- | --- | ---: | ---: | ---: | --- |
| Default map view at the stop (8m from the camera) | Outer face | 1.42% | 100% | 67° | Missed both thresholds (1.5% and 55°) |
| Default map view at the stop | Inner face | 0% | 0% | 114° | Back-facing |
| Default map view at the stop | Shelter face 120m away | 0% | 0% | 10° | Projected coverage 0.10%, 0 visible pixels because a building blocked it |
| Head-on view from 7m (Mac) | Outer face | 3.09% | 78% | 3° | 1 impression after 1,096ms |
| Head-on view from 7m (Galaxy) | Outer face | 2.73% | 77% | 3° | 1 impression after 1,011ms |

In the head-on view, 78% of the face was visible because a person sitting on the bench blocked its lower part. The scene-redraw check in the original measurement left the sky background in place. The fifth face had the same ID as the background color, so the check counted the entire screen as that face. After we changed the check to clear the background and reran the test, both methods returned the same visible pixel count for all 10 billboards. [Raw rerun data](../../research/billboard-ad-poc/evidence/map-mac-recheck.json) · [Mac head-on screenshot](../../research/billboard-ad-poc/evidence/map-mac-facing.jpg) · [Galaxy head-on screenshot](../../research/billboard-ad-poc/evidence/map-galaxy-facing.jpg) · [Mac default-view screenshot](../../research/billboard-ad-poc/evidence/map-mac-default.jpg)

We measured the Galaxy on a physical phone connected via adb around 2026-12-12 15:20 KST. Following the user's instruction that day ("Use emulator or browser tests until I tell you otherwise"), we used only the Mac browser (390×844) and the Android emulator for later measurements and changed the measurement script to connect only to the emulator (`adb -e`). The Galaxy already had a tab and an adb port forward (43920) from another work session. We ran the measurement in one new tab. Afterward, we closed only that tab and removed only the three port forwards created for this measurement (43950, 43951, 43959).

## Payout terms

Accessed 2026-12-12. We confirmed the same revenue shares in Article 4-4 of Metamoa's terms, its advertising guide, and its priority registration page. We cross-checked TargetPick's settlement terms against Articles 11 and 12 of its terms, its FAQ, and its publisher guide.

| Item | Metamoa | TargetPick (CJ MezzoMedia) |
| --- | --- | --- |
| Operator signup | List the space → verify ownership → accept the terms again → enter payout details (type and contact information), then opt in to serving ads. Enabling ads without payout details returns `409 payout_info_required`. | Members are "advertisers and publishers registered on the business member management site" (Article 2 of the terms). TargetPick issues pub, media, and section IDs after reviewing the property. |
| Pricing | CPM of 8,000 won per 1,000 valid impressions, CPA of 700 won per click and 1,000 won per entry, and 1,000 won per 1,000 seconds of visible time (before VAT) | CPC for banners and CPM+ for video impressions after 5 seconds (Article 11 of the terms). TargetPick sets the rates and payment term based on the property's tier after an impression test, then notifies the publisher. |
| Revenue share | Operator to Metamoa split is 9:1 for Platinum (0/10 spots left), 8:2 for Gold (69/90), 7:3 for Silver, and 6:4 for Bronze on new contracts from 0:00 on 2027-01-01. The split applies to the amount before VAT, after excluding invalid traffic. | No standard split published |
| Settlement cycle | Monthly settlement, with payment after a review period (Article 4-4 of the terms) | Settlement at month end, with a settlement statement within 5 business days of the following month. Settlement email on the 1st of every month → request payment → issue a tax invoice. |
| Payment date | Undisclosed | Default payment term of 60 days (FAQ) |
| Minimum payout | Undisclosed | Undisclosed |
| Payout fee | No fee for ad revenue payouts is disclosed. The 100 won payout request fee applies to product sales (Flow payments). | Undisclosed |
| Tax withholding | For individuals, Metamoa uses the resident registration number only to report withholding under the Income Tax Act. The payout record includes the amount withheld, VAT, payout amount, and payment date. Metamoa does not disclose the income category or tax rate. The National Tax Service withholding rates are 3% for business income and 20% for other income. Local income tax is 10% of the income tax. | Requires a tax invoice. No payout process is published for individuals without a registered business. |
| Required documents and information | Individuals provide their name, date of birth, contact information, resident registration number, payout account details (bank, account number, and account holder), and a copy of the bankbook if uploaded. Businesses provide their name, business registration number, representative, business address, tax status, tax invoice email address, and a copy of their business registration certificate. | Business registration and tax invoice details |

[Metamoa terms, Article 4-4](https://metamoa.com/terms) · [Ad revenue settlement in Metamoa's privacy policy](https://metamoa.com/privacy) · [Metamoa priority registration](https://metamoa.com/ads/partners) · [Metamoa pricing](https://metamoa.com/ads/llms.txt) · [TargetPick terms, Articles 2, 11, and 12](https://targetpick.io/Service/servicecenter/service_terms) · [TargetPick FAQ](https://targetpick.io/Service/servicecenter/faq_list) · [TargetPick publisher guide](https://targetpick.io/Service/about/about_aplus_publisher) · [National Tax Service withholding rates](https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7703)

For 1,000 valid impressions, the operator receives 4,800 won at the 2027 Bronze split of 6:4, or 6,400 won if they register by the end of 2026 at the Gold split of 8:2 (before withholding). Metamoa assigns tiers in the order operators first opt in to serving ads. The assigned tier stays fixed. [Revenue share tiers](https://metamoa.com/ads/llms.txt)

## Checks After Account Setup

| Item | Vendor | What to verify |
| --- | --- | --- |
| Rendering on an existing mesh | Metamoa | Whether rendering `faces[].image_url` on the shelter ad box counts as a billable impression when using the existing mesh in place of the vendor’s model, and whether a 0.5:1 bus stop ad image can be placed with padding on a vertical 0.61:1 face |
| Number of placements | Metamoa | Whether fixed-name placements can be reassigned to nearby shelter faces within the limit of 30 per space, and whether each city can have a separate space |
| Token lifetime | Metamoa | How long a serve token remains valid. The current design discards it when the tile closes. |
| Access password | Metamoa | Whether a password-protected map can pass listing review and ownership verification |
| Payouts | Metamoa | Minimum payout, payout date, payout fees, income classification for individuals (business income or other income), and withholding tax rates |
| Live ad delivery | Metamoa | Live serving for approved campaigns, CORS for ad creatives, the human verification prompt, and reconciliation of valid and excluded impression counts in the operations report with the payout statement |
| Individual signup | TargetPick | Whether individual publishers without a business registration can sign up and receive payouts |
| 3D ad inventory | TargetPick | Whether the vendor will approve a web map that renders native ad images on shelter faces, and the unit price, payment terms in days, and minimum amount for the 640×960 image ad product |

## Unverified Items

| Item | Reason | How and when to verify |
| --- | --- | --- |
| iPhone frame rate | This round of testing covered only Mac and Galaxy devices | Measure in the simulator when adding the ad integration to the production code |
| Map rendered using a live ad engine response | No vendor account | See the live ad delivery row in the Checks After Account Setup table |
</content>
