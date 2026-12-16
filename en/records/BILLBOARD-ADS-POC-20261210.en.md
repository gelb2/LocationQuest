# LocationQuest 3D Billboard Ad Delivery and Impression Tests

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/BILLBOARD-ADS-POC-20261210.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-10 · [LocationQuest PRD](../PRD.en.md) · [Billboard Monetization Research](BILLBOARD-ADS-RESEARCH-20261210.en.md)

1. We displayed an image served with a header allowing cross-origin access, along with the image and title from OpenRTB Native 1.2, on WebGL billboards.
2. The 640×360 video from Google's public VAST sample played to the end. The local logger recorded 1 event each for start, first quartile, and completion. CORS blocked the video from the public IAB sample.
3. Reading the document, copying the iframe to a canvas, and uploading it to WebGL each produced an error for the cross-origin iframe. The iframe overlaid with CSS3D remained visible over the building in front of it.
4. The front-facing billboard sent 1 viewable impression after meeting the viewability conditions. When Chrome hid the document, the accumulated time reset to 0ms. Timing restarted when Chrome restored the same document.
5. In a standalone 390×844 scene, p95 frame intervals for 0·3·10 billboards were 16.7·16.8·16.7ms. We will verify provider approval, valid impressions, and reconciliation with payment records after connecting the account.

## Creative Delivery and Tracking

We ran the test at 2026-12-10 13:50 KST on an Apple M4 Pro, using the installed Google Chrome 159.0.8154.58 in headless mode. Two loopback origins served the same image with different response headers. We used Three.js r187 and WebGL 2.0. We reviewed PRD LQ-05 and the canonical map spec. Billboard ad delivery is a standalone test excluded from deployment, so the existing product requirements and rendering rules still apply. [How to Run the Test](../research/billboard-ad-poc/README.en.md) · [All Measurements and Errors](../../research/billboard-ad-poc/evidence/results.json)

| Input | Result | Evidence |
| --- | --- | --- |
| CORS-enabled image | We received the 512×256 image from a different port. There was 1 texture upload to a 4:1 mesh and 0 WebGL errors. Two sampled pixels changed from the fallback creative's color to the source image's color. | [Image Billboard](../../research/billboard-ad-poc/evidence/image-open.png) |
| Image without CORS headers | Image decoding failed in cross-origin mode. Loading the image through a regular image element and then uploading it directly to WebGL also failed. Two sampled pixels matched the fallback creative. | [Fallback Creative](../../research/billboard-ad-poc/evidence/image-fallback.png) |
| OpenRTB Native 1.2 | We used the asset IDs, title, and body text from section 6.1 of the spec and replaced the image and tracking URLs with local URLs. We drew the image and title on a 2:1 billboard. We received image-based standard and viewable impressions at the times shown below. JavaScript-based tracking recorded 0 calls. | [Native Ad Billboard](../../research/billboard-ad-poc/evidence/native.png) · [Spec Section 6.1](https://www.iab.com/wp-content/uploads/2018/03/OpenRTB-Native-Ads-Specification-Final-1.2.pdf#page=28) |

CORS lets a server allow the browser to read resources across origins. Chrome reported the following errors for the image that lacked the required header.

```text
EncodingError: The source image cannot be decoded.
SecurityError: Failed to execute 'texImage2D' on 'WebGL2RenderingContext': The image element contains cross-origin data, and may not be loaded.
```

We measured the native request timings in the browser from when the page opened. `imptrackers` is the legacy array of standard impression tracking URLs. `eventtrackers` specifies the event type and delivery method. The test read `method=1`, the image-based method, and sent requests to the specified URLs on the local logger. [Native 1.2 Spec Sections 5.1, 5.8, 7.6, and 7.7](https://www.iab.com/wp-content/uploads/2018/03/OpenRTB-Native-Ads-Specification-Final-1.2.pdf)

| Event | Time Since Page Open | Local Log |
| --- | ---: | ---: |
| First render call with the texture uploaded returned | 142.40ms | — |
| `imptrackers` standard impression | 142.50ms | 1 event |
| `eventtrackers` standard impression (`event=1`) | 142.60ms | 1 event |
| `eventtrackers` viewable impression (`event=2`) | 1145.60ms | 1 event |

### Public VAST Samples

The Google IMA Single Inline Linear tag returned VAST 3.0 and a 640×360 MP4. The test server fetched the sample tag at runtime, and Chrome opened the video URL directly. The browser received HTTP 206 for the media range request. There were 0 errors in 300 WebGL frame uploads from `VideoTexture`. The tracking logger recorded the hosts from the original URLs and received the tracking calls as local requests. [Google IMA Test Tag](https://developers.google.com/interactive-media-ads/docs/sdks/html5/client-side/tags#single-inline-linear) · [Raw Measurements](../../research/billboard-ad-poc/evidence/results.json)

| Event | Video Playback Position | Requests Received Locally |
| --- | ---: | ---: |
| First frame and start (`start`) | 0.015 seconds | 1 start event, 1 standard impression |
| First quartile (`firstQuartile`, threshold 2.502 seconds) | 2.516 seconds | 1 event |
| Completion (`complete`) | 10.008 seconds | 1 event |

The IAB VAST 4.2 event test tag returned HTTP 200. Chrome reported that the linked S3 video lacked a header allowing CORS. The test could not read the first frame, so it displayed the fallback creative and recorded 0 playback tracking events. [Public IAB Sample](https://github.com/InteractiveAdvertisingBureau/VAST_Samples/blob/master/VAST%204.2%20Samples/Event_Tracking-test.xml)

```text
Access to video at 'https://iab-publicfiles.s3.amazonaws.com/vast/VAST-4.0-Short-Intro-low-resolution.mp4' from origin 'http://127.0.0.1:57617' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
Error: MediaError 4:
Failed to load resource: net::ERR_FAILED
```

## Cross-Origin Iframes and Building Occlusion

With the same camera, we placed the building at z=1, the iframe at z=0.05, and the WebGL billboard at z=0. Raycasting showed that the WebGL billboard was fully occluded. CSS3DRenderer positioned the HTML in 3D without using the building's depth information. The center pixel of the capture with CSS3D enabled was pink, RGBA 209·57·126·255. After we hid CSS3D, the same pixel showed the building's blue-gray color, RGBA 150·169·182·255. [View With CSS3D Enabled](../../research/billboard-ad-poc/evidence/iframe-css3d.png) · [View With Only the WebGL Building Visible](../../research/billboard-ad-poc/evidence/iframe-webgl.png)

```text
SecurityError: Failed to read a named property 'document' from 'Window': Blocked a frame with origin "http://127.0.0.1:57617" from accessing a cross-origin frame.
TypeError: Failed to execute 'drawImage' on 'CanvasRenderingContext2D': The provided value is not of type '(CSSImageValue or HTMLCanvasElement or HTMLImageElement or HTMLVideoElement or ImageBitmap or OffscreenCanvas or SVGImageElement or VideoFrame)'.
TypeError: Failed to execute 'texImage2D' on 'WebGL2RenderingContext': Overload resolution failed.
```

## Viewable Impressions

Under the IAB and MRC criteria, the visible portion must cover at least 50% of the ad and at least 1.5% of the screen for 1 continuous second for static ads or 2 continuous seconds of playback for video ads. The guidelines recommend staying within 55° on each axis. The test divided the billboard into a 16×8 grid and checked whether a ray from the camera hit the building before reaching the center of each cell. We added up the projected areas of the cells that remained visible. We approximated the viewing angle with a single angle between the front of the mesh and the camera. The grid and angle approximations still need to be checked against depth-based measurements on the actual map. [IAB and MRC In-Game Advertising Measurement Guidelines, Section 3.2](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf#page=16) · [Viewability Check Code](../../research/billboard-ad-poc/viewability.mjs)

| Scene | Visible Ad Area | Screen Coverage | Angle |
| --- | ---: | ---: | ---: |
| Front-facing | 100% | 10.54% | 0° |
| Fully occluded by the building | 0% | 0% | 0° |
| Partially occluded by the building | 50.00% | 5.27% | 0° |
| Clipped by the right edge of the screen | 43.75% | 4.61% | 10.85° |
| Scaled to 35% | 100% | 1.29% | 0° |
| Angled billboard | 100% | 4.55% | 65° |

At 65°, waiting more than 1.15 seconds yielded 0 viewable impressions. After the front-facing billboard accumulated 316.6ms, we navigated to another page in the same tab. The browser fired a real visibility event when the document became hidden, and the recorded time reset to 0ms. Waiting 1.25 seconds while the document was hidden yielded 0 impressions. When the browser restored the same billboard from the back-forward cache, the billboard sent 1 viewable impression after 1016.7ms. After another 1.1 seconds, the total was still 1 impression. The Google VAST video met the viewability conditions for 2012.29ms of continuous playback and recorded 1 viewable impression locally. [Browser Log](../../research/billboard-ad-poc/evidence/results.json)

## Standalone Scene Performance

The test used the ANGLE Metal renderer on an Apple M4 Pro, a viewport of 390×844 CSS px, a pixel ratio of 1, a moving camera, and 1 opaque building. For each condition, the test measured 180 frames after a 45-frame warm-up. The p95 frame interval is the interval at or below which 95% of the samples fall. Draw calls count how many times the CPU asks the GPU to draw. CPU render call time is measured separately from the time spent waiting for the GPU to finish. The benchmark used only static textures and excluded visibility calculations and video decoding. [Benchmark code](../../research/billboard-ad-poc/measure.mjs) · [Raw benchmark results](../../research/billboard-ad-poc/evidence/results.json)

| Billboards | p95 frame interval | p95 CPU render time | Draw calls | Total textures | Estimated billboard texture memory |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 16.7ms | 0.1ms | 1 | 1 | 0MiB |
| 3 | 16.8ms | 0.1ms | 4 | 4 | 1.5MiB |
| 10 | 16.7ms | 0.1ms | 11 | 11 | 5MiB |

The memory estimate assumes 1 mipmap-free 512×256 RGBA8 texture per billboard at 4 bytes/pixel. The estimate uses the total texture count reported by Three.js, minus 1 baseline texture unrelated to the billboards. Measure map assets, driver allocations, and video buffers separately on the production map.

## Files to Update for the LocationQuest Map

| File | Changes to make |
| --- | --- |
| [Map 3D scene](../../game-map/src/world-real/map.js) | Tie the module that receives ad creatives from providers to the scene lifecycle. Add the billboards to `world.scene`, render the frame with `world.film.render`, and then measure visibility. Release videos and textures through the existing scene cleanup. |
| [Building exteriors](../../game-map/src/world-real/buildings.js) · [Map compositing](../../game-map/src/world-real/film.js) | Add billboard coordinates and rotations for each building. Verify how the billboards interact with occluding objects during tile merging and in the shadow, reflection, and depth passes. |
| [Map response policy](../../next.config.mjs) | Allow approved origins only in the `connect-src`, `img-src`, and `media-src` directives needed for the requests. Review provider origins for `script-src` and `frame-src` only in configurations that use the vendor SDK and the human verification prompt. |

## Test Shutdown

In the interruption test before Chrome connected, shutdown took more than 30 seconds. The fix lets a termination signal initiate shutdown as soon as the browser PID is available. After both a normal run and a retest that sent SIGTERM immediately after startup, none of the recorded server or Chrome PIDs remained. [Shutdown record](../../research/billboard-ad-poc/evidence/shutdown.json)

## Checks After Connecting the Vendor Account

The adapter's transport interface documents the `GET /ads/v1/serve` and `POST /ads/v1/events` formats from MetaMoa's public documentation. The request takes a space, a publisher key, a placement, and an optional browser ID. The response returns `ad: null` when no ad is available. The event format includes `imp`, `time`, and `click`, along with the counting results `accepted` and `excluded`. Implement live requests and responses after the vendor grants approval. The public SDK's models, buildings, and characters follow the provider's scene placement workflow, so using flat textures as an ad format requires separate approval. [MetaMoa API](https://metamoa.com/ads/llms.txt) · [Integration interface](../../research/billboard-ad-poc/adapters.mjs)

- Use the MetaMoa account and registered domain to test placement activation, delivery of approved campaigns, CORS for creatives, token issuance, and the human verification prompt.
- When redisplaying the same ad, switching tabs, or occluding the ad, cross-check SDK counts, invalid traffic exclusions, and the impressions and payout details in production reports.
- For other providers, confirm tracking signals and billing units after they approve custom WebGL playback and native asset placement. Measure occlusion errors and frame cost again on the actual LocationQuest map and on mobile phones.
