# Troubleshooting

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../TROUBLESHOOTING.md)

Find the issue under [Symptoms](#find-by-symptom) to see what caused it and what changed. Run commands from the repository root. Each browser check lists its URL and arguments near the top of the script.

“WebKit with iPhone 15 settings” refers to measurements taken in Playwright WebKit on a Mac with the iPhone 15 screen settings. Phone measurements identify the physical device and iOS version.

Commands run from the repository root. `node --test <file>` runs as written; addresses and arguments for browser checks are in the header comment of each script.

## Mode entry and recovery

In the development build, opening a battle URL or navigating Back or Forward can show the home screen. Choose a city and press Explore or Deploy ARGOS. Exit to the home screen from the upper right in either 2D or 3D exploration, or from the battle pause screen. In Seoul, confirm the exit in the debrief. If battle debris appears in exploration, compare the same site before battle and after exiting. A new sortie continues the ongoing battle. A battle that closed unexpectedly can resume through Deploy ARGOS in the same tab with the same city selected. [Mode entry](design/UI-CANON.en.md#choosing-a-city-on-the-home-screen) · [Browser history](../game-map/src/mapped/mode-history.js)

The 3D map prepares ads by default in Seoul and Gwangju. Gwangju uses aerial ads and trucks without Seoul’s digital screen sites or buses. Check for aircraft with a perspective camera and Reduce Motion turned off. The map opens even if advertising fails to prepare or reaches the 30-second limit. [Map ads](SKY-ADS-CANON.en.md)

## Find by symptom

| What you see | Entry |
| --- | --- |
| Missing stop after Hongdae | [Daeheung-dong route and dialogue](#the-daeheung-dong-log-never-appears-after-hongdae) |
| The iPhone or iPad tab dies | [Reopening the map in the same tab crashes the iPhone tab](#reopening-the-map-in-the-same-tab-crashes-the-iphone-tab) · [After the graphics context is lost, the old map stays in memory](#after-the-graphics-context-is-lost-the-old-map-stays-in-memory) · [The tab closes on the first screen (battle prepared in advance)](#the-tab-closes-on-the-first-screen-battle-prepared-in-advance) · [Tab memory passes 2GB a few minutes into battle](#tab-memory-passes-2gb-a-few-minutes-into-battle) · [Cutting large buildings ahead of time kills the graphics context in phone-size battles](#cutting-large-buildings-ahead-of-time-kills-the-graphics-context-in-phone-size-battles) |
| Memory grows the longer you drive | [Safari memory spikes on long drives](#safari-memory-spikes-on-long-drives) · [Every collapsing building allocates tens of megabytes](#every-collapsing-building-allocates-tens-of-megabytes) · [Assembling one map tile takes 1.1GB of temporary memory](#assembling-one-map-tile-takes-11gb-of-temporary-memory) |
| GPU memory is large and does not shrink | [Large scenes raise GPU memory in steps that never come down](#large-scenes-raise-gpu-memory-in-steps-that-never-come-down) · [Phone texture memory: formats and sizes](#phone-texture-memory-formats-and-sizes) · [Phones upload the same picture sizes as desktops](#phones-upload-the-same-picture-sizes-as-desktops) · [Deleting GPU buffers does not give memory back](#deleting-gpu-buffers-does-not-give-memory-back) · [Overlay canvases and blank images hold memory](#overlay-canvases-and-blank-images-hold-memory) · [Sign pictures stay after their map tile leaves](#sign-pictures-stay-after-their-map-tile-leaves) |
| Geometry data is large | [Flat ground is drawn 64 times finer than needed](#flat-ground-is-drawn-64-times-finer-than-needed) · [Geometry data holds the same values several times](#geometry-data-holds-the-same-values-several-times) · [Ground debris batches reserve 72 times the space](#ground-debris-batches-reserve-72-times-the-space) |
| It slows down over time | [Frames take longer in streets with many collapsed buildings](#frames-take-longer-in-streets-with-many-collapsed-buildings) · [A hot phone drops from 59 frames per second to the twenties](#a-hot-phone-drops-from-59-frames-per-second-to-the-twenties) · [A Galaxy stays at 24fps even at half resolution](#a-galaxy-stays-at-24fps-even-at-half-resolution) · [On a slow device the resolution drops once and stops](#on-a-slow-device-the-resolution-drops-once-and-stops) · [A phone opening for the first time lowers resolution too slowly](#a-phone-opening-for-the-first-time-lowers-resolution-too-slowly) · [A Galaxy gets blurry without getting faster](#a-galaxy-gets-blurry-without-getting-faster) · [iPhone battle falls from 58 to 35 frames per second after 30 to 40 seconds](#iphone-battle-falls-from-58-to-35-frames-per-second-after-30-to-40-seconds) · [Resolution changes during play and the iPhone picture is blurry](#resolution-changes-during-play-and-the-iphone-picture-is-blurry) · [A hot iPhone takes 34ms a frame even without post-processing and shadows](#a-hot-iphone-takes-34ms-a-frame-even-without-post-processing-and-shadows) · [Phones slow down 20 seconds into battle as fallen trees pile up](#phones-slow-down-20-seconds-into-battle-as-fallen-trees-pile-up) |
| It is always slow | [City hanok drawn as one mesh, including off screen](#city-hanok-drawn-as-one-mesh-including-off-screen) · [Frames are dropped on 4K screens](#frames-are-dropped-on-4k-screens) · [Reverted: batching unit shadows into one draw call](#reverted-batching-unit-shadows-into-one-draw-call) · [The city is drawn a second time every frame though the river is barely visible](#the-city-is-drawn-a-second-time-every-frame-though-the-river-is-barely-visible) · [Meshes with zero triangles still upload material and light values](#meshes-with-zero-triangles-still-upload-material-and-light-values) · [2,300 hidden battle objects are walked every frame](#2300-hidden-battle-objects-are-walked-every-frame) · [Distant ground and boxes keep being drawn after every nearby building is up](#distant-ground-and-boxes-keep-being-drawn-after-every-nearby-building-is-up) · [Galaxy drops to 32 fps with the camera at its highest](#galaxy-drops-to-32-fps-with-the-camera-at-its-highest) · [Smoke puffs paint corners nobody sees](#smoke-puffs-paint-corners-nobody-sees) · [Enemies and wrecks near the tank keep detailed models even when seen from far above](#enemies-and-wrecks-near-the-tank-keep-detailed-models-even-when-seen-from-far-above) |
| It stalls once, the first time | [The first battle frame stalls 0.37 seconds](#the-first-battle-frame-stalls-037-seconds) · [Only on a first visit, frames stall 70 to 180ms right after deployment](#only-on-a-first-visit-frames-stall-70-to-180ms-right-after-deployment) · [New shaders compiled during battle cause stutters](#new-shaders-compiled-during-battle-cause-stutters) · [The first collapse stalls](#the-first-collapse-stalls) · [A speech bubble opening stalls 9 to 24ms](#a-speech-bubble-opening-stalls-9-to-24ms) |
| It stalls or falls back when switching screens | [A stall when switching from exploration to battle](#a-stall-when-switching-from-exploration-to-battle) · [Returning from battle to exploration stalls 0.4 seconds](#returning-from-battle-to-exploration-stalls-04-seconds) · [Only touch devices show a loading screen again after deploying](#only-touch-devices-show-a-loading-screen-again-after-deploying) · [Only the Galaxy takes more than 45 seconds for the first loading](#only-the-galaxy-takes-more-than-45-seconds-for-the-first-loading) · [After merging fixes, moving to another neighborhood freezes the screen](#after-merging-fixes-moving-to-another-neighborhood-freezes-the-screen) · [Leaving battle for exploration falls back into battle](#leaving-battle-for-exploration-falls-back-into-battle) · [Going back after leaving a battle by its button starts that battle again](#going-back-after-leaving-a-battle-by-its-button-starts-that-battle-again) |
| It stutters while driving | [Stutter when new tiles arrive while driving](#stutter-when-new-tiles-arrive-while-driving) · [Planters, name plates and models of a new tile pile into one frame](#planters-name-plates-and-models-of-a-new-tile-pile-into-one-frame) · [Remaining stutter](#remaining-stutter) · [Driving or changing neighborhoods still compiles shaders after loading](#driving-or-changing-neighborhoods-still-compiles-shaders-after-loading) · [Driving past a mountain tile freezes the battle screen](#driving-past-a-mountain-tile-freezes-the-battle-screen) · [Building one Han River bridge takes a 14 to 26ms step](#building-one-han-river-bridge-takes-a-14-to-26ms-step) · [The last build step of a water tile takes 22ms](#the-last-build-step-of-a-water-tile-takes-22ms) |
| The battle screen closes at once | [A battle opened by address closes immediately](#a-battle-opened-by-address-closes-immediately) · [Opening the map by address rebuilds over 200 shaders on deployment](#opening-the-map-by-address-rebuilds-over-200-shaders-on-deployment) |
| Loading is slow or fails | [50 times slower on the test address only](#50-times-slower-on-the-test-address-only) · [One dropped file fails the whole first screen](#one-dropped-file-fails-the-whole-first-screen) · [Loading takes 87 seconds and looks frozen](#loading-takes-87-seconds-and-looks-frozen) · [Battle loading takes 105 seconds on a Galaxy](#battle-loading-takes-105-seconds-on-a-galaxy) · [Uploading a 2048 plan at once makes a 57ms frame](#uploading-a-2048-plan-at-once-makes-a-57ms-frame) · [Reopening into battle takes 8 to 10 seconds of loading](#reopening-into-battle-takes-8-to-10-seconds-of-loading) · [Returning to the first screen after destroying a building never finishes preparing](#returning-to-the-first-screen-after-destroying-a-building-never-finishes-preparing) · [The Seoul map does not open on a slow connection](#the-seoul-map-does-not-open-on-a-slow-connection) · [A file the server briefly refused is taken for a deleted file](#a-file-the-server-briefly-refused-is-taken-for-a-deleted-file) · [Three stalled tiles block all the others](#three-stalled-tiles-block-all-the-others) · [One missing sound effect keeps the first screen from opening](#one-missing-sound-effect-keeps-the-first-screen-from-opening) · [The first screen is cut off while still working on a slow device](#the-first-screen-is-cut-off-while-still-working-on-a-slow-device) · [A Safari private window downloads a music track again on every entry](#a-safari-private-window-downloads-a-music-track-again-on-every-entry) · [A shader fails only during loading and the battle is never prepared](#a-shader-fails-only-during-loading-and-the-battle-is-never-prepared) · [Loading never ends after entering battle from the first screen](#loading-never-ends-after-entering-battle-from-the-first-screen) |
| "Cannot open the map" appears | [The "cannot open the map" message is the same for every cause](#the-cannot-open-the-map-message-is-the-same-for-every-cause) · [The battle does not open after billboards are added](#the-battle-does-not-open-after-billboards-are-added) · [An iPhone drops the graphics context and the page blames the map data](#an-iphone-drops-the-graphics-context-and-the-page-blames-the-map-data) |
| Colors, patterns or water look wrong | [Moving to another neighborhood shows only identical box buildings](#moving-to-another-neighborhood-shows-only-identical-box-buildings) · [Box buildings remain at the edges of the phone map](#box-buildings-remain-at-the-edges-of-the-phone-map) · [Rooftop stair houses and water tanks come and go](#rooftop-stair-houses-and-water-tanks-come-and-go) · [Walls of standing buildings vanish, leaving floor slabs](#walls-of-standing-buildings-vanish-leaving-floor-slabs) · [Broken wall pieces come out white](#broken-wall-pieces-come-out-white) · [Roof colors change and collapse stutters](#roof-colors-change-and-collapse-stutters) · [Lane markings without pavement](#lane-markings-without-pavement) · [Cheonggyecheon looks like a painted blue floor](#cheonggyecheon-looks-like-a-painted-blue-floor) · [Waves and glitter vanish on the Han River at dusk](#waves-and-glitter-vanish-on-the-han-river-at-dusk) · [A grid pattern on nearby river water](#a-grid-pattern-on-nearby-river-water) · [The whole river turns flat while driving](#the-whole-river-turns-flat-while-driving) · [A grey block pokes through the roof of a collapsing building](#a-grey-block-pokes-through-the-roof-of-a-collapsing-building) · [News and military tickers lose their paired speech bubbles](#news-and-military-tickers-lose-their-paired-speech-bubbles) · [Speech bubbles appear without their paired ticker](#speech-bubbles-appear-without-their-paired-ticker) · [King Sejong's statue turns into a plain white building when debris hits it](#king-sejongs-statue-turns-into-a-plain-white-building-when-debris-hits-it) · [Turning off MSAA on phones blackens leaves in Safari and erases what is behind](#turning-off-msaa-on-phones-blackens-leaves-in-safari-and-erases-what-is-behind) · [Gwanghwamun disappears beyond 376m](#gwanghwamun-disappears-beyond-376m) · [Sungnyemun loses its stonework pattern and lower eaves when collapsing](#sungnyemun-loses-its-stonework-pattern-and-lower-eaves-when-collapsing) · [Tank turrets vanish after moving rigid bodies into a batch](#tank-turrets-vanish-after-moving-rigid-bodies-into-a-batch) · [Long speech bubbles cover the music player, clock and strike buttons on phones](#long-speech-bubbles-cover-the-music-player-clock-and-strike-buttons-on-phones) · [A speech bubble covers the fire button on phones](#a-speech-bubble-covers-the-fire-button-on-phones) · [iOS breaks lines in the middle of numbers](#ios-breaks-lines-in-the-middle-of-numbers) · [Broken walls and trees hide the tank for the first seconds of battle](#broken-walls-and-trees-hide-the-tank-for-the-first-seconds-of-battle) · [After using the neighborhood list, the tank shows as a glow and thin lines](#after-using-the-neighborhood-list-the-tank-shows-as-a-glow-and-thin-lines) · [Every car stands still while exploring](#every-car-stands-still-while-exploring) · [Escort tanks and shells stay frozen on the map after leaving battle](#escort-tanks-and-shells-stay-frozen-on-the-map-after-leaving-battle) · [The ring and light column of a chosen place appear in battle](#the-ring-and-light-column-of-a-chosen-place-appear-in-battle) · [The Han River and the ground change brightness abruptly in the evening](#the-han-river-and-the-ground-change-brightness-abruptly-in-the-evening) · [Namsan loses its building models when you arrive from another neighborhood](#namsan-loses-its-building-models-when-you-arrive-from-another-neighborhood) · [Hillside streams float in the air](#hillside-streams-float-in-the-air) · [Cars passing under a bridge jump up to the deck](#cars-passing-under-a-bridge-jump-up-to-the-deck) · [Breaking several viaducts makes intact decks disappear](#breaking-several-viaducts-makes-intact-decks-disappear) · [River parks and islands are covered by the Han River](#river-parks-and-islands-are-covered-by-the-han-river) · [Lanes on bridge decks are painted twice](#lanes-on-bridge-decks-are-painted-twice) · [Removing unsupported bridges shows a sky-blue hole in a stream](#removing-unsupported-bridges-shows-a-sky-blue-hole-in-a-stream) · [Lines with yellow dots float above the water of Hongje Stream](#lines-with-yellow-dots-float-above-the-water-of-hongje-stream) · [Windows of dedicated building models are lit on a winter day](#windows-of-dedicated-building-models-are-lit-on-a-winter-day) · [Reopening a heavily destroyed battle drops the frames of nearby ruins](#reopening-a-heavily-destroyed-battle-drops-the-frames-of-nearby-ruins) · [Deck lanes have 3m gaps, and the lane test fails on the day another fix rebakes them](#deck-lanes-have-3m-gaps-and-the-lane-test-fails-on-the-day-another-fix-rebakes-them) · [Stations and toll gates that stand over a road are missing](#stations-and-toll-gates-that-stand-over-a-road-are-missing) · [On phones, ground and buildings are missing beyond the nearby tiles](#on-phones-ground-and-buildings-are-missing-beyond-the-nearby-tiles) · [On a loop lane the side opposite the unpaved stretch is painted](#on-a-loop-lane-the-side-opposite-the-unpaved-stretch-is-painted) · [Rebaking the back streets breaks the paint into pieces at forks and bends](#rebaking-the-back-streets-breaks-the-paint-into-pieces-at-forks-and-bends) · [The yellow center line on Hannam Bridge jumps sideways](#the-yellow-center-line-on-hannam-bridge-jumps-sideways) · [Long weapon names spill out of the per-turret list in the command menu](#long-weapon-names-spill-out-of-the-per-turret-list-in-the-command-menu) · [Walls of fallen buildings are a different color from the standing walls](#walls-of-fallen-buildings-are-a-different-color-from-the-standing-walls) · [Parallel stripes cover the river when seen from high above](#parallel-stripes-cover-the-river-when-seen-from-high-above) · [A stream floats above the river or the land next to it](#a-stream-floats-above-the-river-or-the-land-next-to-it) · [A ditch between roads shows a cliff of soil instead of water](#a-ditch-between-roads-shows-a-cliff-of-soil-instead-of-water) · [White stones lie in several rows on a riverside lawn](#white-stones-lie-in-several-rows-on-a-riverside-lawn) · [Sky or a white line shows through the water at a tile border](#sky-or-a-white-line-shows-through-the-water-at-a-tile-border) · [World Cup Bridge has no pylon or lanes, and railings on large bridges are broken](#world-cup-bridge-has-no-pylon-or-lanes-and-railings-on-large-bridges-are-broken) · [On phones and tablets, distant buildings on the first screen are white lumps with no windows](#on-phones-and-tablets-distant-buildings-on-the-first-screen-are-white-lumps-with-no-windows) · [The city on the first screen looks like white clay and the river has no shine](#the-city-on-the-first-screen-looks-like-white-clay-and-the-river-has-no-shine) · [Walls of a large building cut over several frames vanish and only its top floats](#walls-of-a-large-building-cut-over-several-frames-vanish-and-only-its-top-floats) · [Merging stops with an error when two tiles are built in turns](#merging-stops-with-an-error-when-two-tiles-are-built-in-turns) · [In the evening the white walls of L7 Myeongdong burn out and the windows disappear](#in-the-evening-the-white-walls-of-l7-myeongdong-burn-out-and-the-windows-disappear) |
| Walking tours or event marks are in the wrong place or missing | [Walking tours go around demolished buildings after a rebake](#walking-tours-go-around-demolished-buildings-after-a-rebake) · [No place marks in a neighborhood full of events](#no-place-marks-in-a-neighborhood-full-of-events) · [Not a single event mark appears](#not-a-single-event-mark-appears) · [Tapping an event sends the list back near the top](#tapping-an-event-sends-the-list-back-near-the-top) |
| Buildings stand as the wrong kind | [Temples and the mosque carry crosses and bell towers](#temples-and-the-mosque-carry-crosses-and-bell-towers) · [An old building stands inside a dedicated model](#an-old-building-stands-inside-a-dedicated-model) |
| The autopilot shuttles or detours | [The tank shuttles for over 100 seconds before a destroyed bridge](#the-tank-shuttles-for-over-100-seconds-before-a-destroyed-bridge) · [Stuck on a ramp or in the gap of a split bridge](#stuck-on-a-ramp-or-in-the-gap-of-a-split-bridge) · [A collapsed neighbor bridge also closes the riverside road](#a-collapsed-neighbor-bridge-also-closes-the-riverside-road) · [The autopilot is stopped by bridge pillars](#the-autopilot-is-stopped-by-bridge-pillars) |
| Blocked or falling at bridges, tunnels or ground | [The tank falls off a bridge and Mapo bridge is disconnected](#the-tank-falls-off-a-bridge-and-mapo-bridge-is-disconnected) · [Low decks block the way under or over a bridge](#low-decks-block-the-way-under-or-over-a-bridge) · [Walls, cliffs and broken approaches after raising bridges](#walls-cliffs-and-broken-approaches-after-raising-bridges) · [The side of a bridge approach breaks into saw teeth and its kerb floats](#the-side-of-a-bridge-approach-breaks-into-saw-teeth-and-its-kerb-floats) · [A tunnel mouth is blocked by raised ground](#a-tunnel-mouth-is-blocked-by-raised-ground) · [The road drops sharply before a tunnel and lane markings float above the floor](#the-road-drops-sharply-before-a-tunnel-and-lane-markings-float-above-the-floor) · [Elevated stations lie on the ground and the tank drives through them](#elevated-stations-lie-on-the-ground-and-the-tank-drives-through-them) · [Routes on a bridge join the road below and the tank falls off the deck](#routes-on-a-bridge-join-the-road-below-and-the-tank-falls-off-the-deck) · [Yanghwa Bridge decks leave a gap at Seonyudo and the tank crosses it](#yanghwa-bridge-decks-leave-a-gap-at-seonyudo-and-the-tank-crosses-it) · [The tank drives through the World Cup Bridge pylon](#the-tank-drives-through-the-world-cup-bridge-pylon) · [The tank turns back and forth at the north end of Yanghwa Bridge](#the-tank-turns-back-and-forth-at-the-north-end-of-yanghwa-bridge) |
| The battle does not continue | [New enemies stop appearing on long drives](#new-enemies-stop-appearing-on-long-drives) · [From the second lap only air enemies appear](#from-the-second-lap-only-air-enemies-appear) · [Enemies that spawn again get stuck on buildings](#enemies-that-spawn-again-get-stuck-on-buildings) · [Coming back to the app, the enemies are gone and destroyed buildings stand again](#coming-back-to-the-app-the-enemies-are-gone-and-destroyed-buildings-stand-again) · [Enemy roads never arrive in neighborhoods with a footbridge](#enemy-roads-never-arrive-in-neighborhoods-with-a-footbridge) |
| Firing does no damage | [The flamethrower fires at the end of its range without damage](#the-flamethrower-fires-at-the-end-of-its-range-without-damage) |
| Allies do not fight | [Escort tanks follow without firing after rejoining](#escort-tanks-follow-without-firing-after-rejoining) · [Escort tanks circle and fall behind](#escort-tanks-circle-and-fall-behind) |
| Controls do not respond | [Pressing W does not move the tank](#pressing-w-does-not-move-the-tank) · [Auto fire is slower than holding space, and holding stacks salvos without reload](#auto-fire-is-slower-than-holding-space-and-holding-stacks-salvos-without-reload) · [A home screen app returns without the tank after being sent to the background](#a-home-screen-app-returns-without-the-tank-after-being-sent-to-the-background) · [A freshly launched home screen app skips the first screen and starts a battle](#a-freshly-launched-home-screen-app-skips-the-first-screen-and-starts-a-battle) · [Saved per-weapon targets return to older values](#saved-per-weapon-targets-return-to-older-values) · [Ground, air and both change together on two slots with the same weapon](#ground-air-and-both-change-together-on-two-slots-with-the-same-weapon) · [The music player covers the phone joystick](#the-music-player-covers-the-phone-joystick) · [Touching the time bar moves the tank](#touching-the-time-bar-moves-the-tank) · [A home screen app shows a blank map and the explore title while reopening](#a-home-screen-app-shows-a-blank-map-and-the-explore-title-while-reopening) · [Choosing two areas in a row ends at the first one](#choosing-two-areas-in-a-row-ends-at-the-first-one) · [Reloading after changing areas opens the old position](#reloading-after-changing-areas-opens-the-old-position) · [Zooming out while exploring backs away to 100km, and resetting the view goes to Yongsan](#zooming-out-while-exploring-backs-away-to-100km-and-resetting-the-view-goes-to-yongsan) · [Free exploration zooms differently depending on how it was entered](#free-exploration-zooms-differently-depending-on-how-it-was-entered) · [Pressing deploy while the 3D map is opening never starts the battle](#pressing-deploy-while-the-3d-map-is-opening-never-starts-the-battle) · [Turret missiles leave one at a time even with four loaded](#turret-missiles-leave-one-at-a-time-even-with-four-loaded) · [Choosing an alley from above sends the camera back into the sky](#choosing-an-alley-from-above-sends-the-camera-back-into-the-sky) · [With the music player open, the tools button shows nothing](#with-the-music-player-open-the-tools-button-shows-nothing) |
| The picture is blurry or text shrinks | [Resolution changes during play and the iPhone picture is blurry](#resolution-changes-during-play-and-the-iphone-picture-is-blurry) · [A Galaxy gets blurry without getting faster](#a-galaxy-gets-blurry-without-getting-faster) · [Text on the exploration screen shrinks once the battle is prepared](#text-on-the-exploration-screen-shrinks-once-the-battle-is-prepared) |
| Sounds are too quiet or different | [Main gun fire and impact sound quieter than other weapons](#main-gun-fire-and-impact-sound-quieter-than-other-weapons) · [The main gun sounds different from its original file](#the-main-gun-sounds-different-from-its-original-file) · [Restarting the playing track in Safari sticks on "Loading"](#restarting-the-playing-track-in-safari-sticks-on-loading) · [The new main gun buries the other weapons and the jets](#the-new-main-gun-buries-the-other-weapons-and-the-jets) · [Music keeps playing after leaving for the main screen](#music-keeps-playing-after-leaving-for-the-main-screen) · [Street sound stays on after returning from exploration to the first screen](#street-sound-stays-on-after-returning-from-exploration-to-the-first-screen) · [Jumping close to the end of a track cuts its last 0.66 seconds in Safari](#jumping-close-to-the-end-of-a-track-cuts-its-last-066-seconds-in-safari) |
| Operator edits are missing from the map, login is refused, or closed features still answer | [APIs of paused screens keep answering](#apis-of-paused-screens-keep-answering) · [Building settings published by an operator do not reach the map](#building-settings-published-by-an-operator-do-not-reach-the-map) · [The failed-login limit also locks out other operators](#the-failed-login-limit-also-locks-out-other-operators) · [Walls vanish for a moment every time an operator changes a building](#walls-vanish-for-a-moment-every-time-an-operator-changes-a-building) |
| Measurements are not believable, or checks end for no reason | [Fixes without a budget per item, and no verdict while waiting for physical phones](#fixes-without-a-budget-per-item-and-no-verdict-while-waiting-for-physical-phones) · [A leftover test tab closes the next map](#a-leftover-test-tab-closes-the-next-map) · [One drawing tool uses all the memory and every build and screen check stops](#one-drawing-tool-uses-all-the-memory-and-every-build-and-screen-check-stops) · [Deciding a cause from one measurement](#deciding-a-cause-from-one-measurement) · [Measuring while something else runs](#measuring-while-something-else-runs) · [The memory check counts another browser](#the-memory-check-counts-another-browser) · [Blaming the game for a limit a blank page also misses](#blaming-the-game-for-a-limit-a-blank-page-also-misses) · [The measuring tool changes the value](#the-measuring-tool-changes-the-value) · [A shader that failed to compile looks faster](#a-shader-that-failed-to-compile-looks-faster) · [Screen comparisons fail for unrelated reasons](#screen-comparisons-fail-for-unrelated-reasons) · [Comparing two builds at different temperatures and resolution ratios](#comparing-two-builds-at-different-temperatures-and-resolution-ratios) · [Waiting for a Galaxy to cool never ends](#waiting-for-a-galaxy-to-cool-never-ends) · [The entry check fails after going landscape only](#the-entry-check-fails-after-going-landscape-only) · [One test uses up the Mac's memory](#one-test-uses-up-the-macs-memory) · [Reporting a reduction from one count taken at different moments](#reporting-a-reduction-from-one-count-taken-at-different-moments) · [A measuring tool leaves device screens blurry](#a-measuring-tool-leaves-device-screens-blurry) · [Rendering stopped, yet it looks like 16.7ms](#rendering-stopped-yet-it-looks-like-167ms) · [A frozen scene got faster but the moving battle did not](#a-frozen-scene-got-faster-but-the-moving-battle-did-not) · [Opening an old comparison picture and concluding nothing was fixed](#opening-an-old-comparison-picture-and-concluding-nothing-was-fixed) · [Dropping a group for seconds at a time drowns in chip throttling](#dropping-a-group-for-seconds-at-a-time-drowns-in-chip-throttling) · [Profile share and command count fell but frames per second did not](#profile-share-and-command-count-fell-but-frames-per-second-did-not) · [A hidden button shows up in the layout check](#a-hidden-button-shows-up-in-the-layout-check) · [The redeploy check fails by timing out](#the-redeploy-check-fails-by-timing-out) · [The Rods from God check finds no ground enemies](#the-rods-from-god-check-finds-no-ground-enemies) · [The night drive check waits for tiles of the old route](#the-night-drive-check-waits-for-tiles-of-the-old-route) · [The escort main gun hit test fails now and then](#the-escort-main-gun-hit-test-fails-now-and-then) · [The play check waits for old sound counts and airframe lists and fails](#the-play-check-waits-for-old-sound-counts-and-airframe-lists-and-fails) · [Using a weapon on a Galaxy looks like 59 falling to 28 frames per second](#using-a-weapon-on-a-galaxy-looks-like-59-falling-to-28-frames-per-second) · [A newly built iPhone simulator test app closes on launch](#a-newly-built-iphone-simulator-test-app-closes-on-launch) · [A Python check run on its own passes without checking anything](#a-python-check-run-on-its-own-passes-without-checking-anything) · [A build that eases the iPhone bottleneck is no faster on a Galaxy](#a-build-that-eases-the-iphone-bottleneck-is-no-faster-on-a-galaxy) · [One broken queue file ends every waiting screenshot check](#one-broken-queue-file-ends-every-waiting-screenshot-check) · [A file missing from the test server looks like a first screen that never opens](#a-file-missing-from-the-test-server-looks-like-a-first-screen-that-never-opens) · [The drive simulator skips a game calculation and counts falls from a bridge](#the-drive-simulator-skips-a-game-calculation-and-counts-falls-from-a-bridge) · [A half-drawn picture looks like a station lost its rails and fences](#a-half-drawn-picture-looks-like-a-station-lost-its-rails-and-fences) · [The code that counts memory brings released arrays back](#the-code-that-counts-memory-brings-released-arrays-back) · [The music check misreads load time and playback position](#the-music-check-misreads-load-time-and-playback-position) · [A ResizeObserver notice that is not a failure stops the checks](#a-resizeobserver-notice-that-is-not-a-failure-stops-the-checks) · [The frame check times 0.2ms without drawing the map](#the-frame-check-times-02ms-without-drawing-the-map) · [Zero results from `git grep` are read as "nothing reads it"](#zero-results-from-git-grep-are-read-as-nothing-reads-it) · [Static files counted twice are judged to exceed the deployment file limit](#static-files-counted-twice-are-judged-to-exceed-the-deployment-file-limit) · [Draw calls read before the tiles are built look doubled](#draw-calls-read-before-the-tiles-are-built-look-doubled) · [The queue for builds and screen checks deadlocks](#the-queue-for-builds-and-screen-checks-deadlocks) · [A firing test that watches only 2 seconds fails five times in six](#a-firing-test-that-watches-only-2-seconds-fails-five-times-in-six) · [Two different addresses open the battle at the same starting point](#two-different-addresses-open-the-battle-at-the-same-starting-point) · [GPU readback shows 50ms in a browser without a frame rate cap](#gpu-readback-shows-50ms-in-a-browser-without-a-frame-rate-cap) · [A short recording makes the sound comparison fail with NaN](#a-short-recording-makes-the-sound-comparison-fail-with-nan) · [A check at the head of one queue waits its turn in another](#a-check-at-the-head-of-one-queue-waits-its-turn-in-another) · [Two battles with different enemy counts reverse the result of a draw call fix](#two-battles-with-different-enemy-counts-reverse-the-result-of-a-draw-call-fix) · [A phone is measured with the sound off because the screen was never touched](#a-phone-is-measured-with-the-sound-off-because-the-screen-was-never-touched) · [Seven speed changes measured on a Mac slow the iPhone down](#seven-speed-changes-measured-on-a-mac-slow-the-iphone-down) · [Switch measurements labelled with different views were all taken at 34m](#switch-measurements-labelled-with-different-views-were-all-taken-at-34m) · [Values measured with the FPS display off end up in the results](#values-measured-with-the-fps-display-off-end-up-in-the-results) · [The sky is still drawn after switching it off](#the-sky-is-still-drawn-after-switching-it-off) · [Battle record and wall fixture tests break after map data is rebaked](#battle-record-and-wall-fixture-tests-break-after-map-data-is-rebaked) |
| Deployment stops or does not take effect | [A failed login read stops the deployment](#a-failed-login-read-stops-the-deployment) · [Deployment cleanup deletes a test build's map data](#deployment-cleanup-deletes-a-test-builds-map-data) · [One file returning 502 stops the whole deployment](#one-file-returning-502-stops-the-whole-deployment) · [Exit code 0 but nothing deployed](#exit-code-0-but-nothing-deployed) · [A token value lands in the work log while looking for a process](#a-token-value-lands-in-the-work-log-while-looking-for-a-process) · [The GitHub intro video goes up without music](#the-github-intro-video-goes-up-without-music) · [A place update that passed on a disposable database is refused in production](#a-place-update-that-passed-on-a-disposable-database-is-refused-in-production) |

## Memory management rules

The source of these rules is the [rendering strategy](design/RENDERING-STRATEGY-CANON.en.md).

- **Create no new objects during battle.** Instead of `new`, `.clone()` or `scene.add/remove`, borrow objects made during loading with `dequeue()` from [`ReusePool`](../game-mode/src/reuse-pool.js). `release()` only returns the object to the pool and does not hide it, so hide it when you return it. The commit hook and `npm run check:hotpaths` reject allocations in repeated paths.
- **Borrow arrays over 16KB from the [buffer pool](../game-map/src/mapped/buffer-pool.js).** `ArrayBuffer.transfer()` cuts the old reference on return. A borrowed array is not zero-filled. On 2026-12-22, code that skipped the padding byte of normals inherited values from the previous tile. Fill every slot you use.
- **Drop the page copy after uploading to the GPU** for vertex arrays and images that never change. Arrays you need again are [read back from the GPU](../game-map/src/gpu-arrays.js).
- **Materials, textures and models made per map tile are created during loading** as `tile slots + spare` and reused. Sign slots, road letter cells and street props work this way.
- **A resource shared by several tiles is not disposed when one tile closes.** A tile once disposed the wave texture and the river turned flat.

### Reuse paths

| Resource | Who creates and returns it | Code |
| --- | --- | --- |
| Battle objects and effects | Flying debris borrows meshes from a pool prepared during loading. When a piece expires, it returns the slot and hides the mesh. | [Object pool](../game-mode/src/reuse-pool.js) · [Flying debris](../game-mode/src/effects/debris.js) |
| Map and unit array buffers | Map code borrows from the buffer pool and detaches the old references on return. Units merge and upload the models for each distance tier, then return the source buffers the finished model no longer references. | [Map buffer pool](../game-map/src/mapped/buffer-pool.js) · [Unit source return](../game-map/src/battle/unit-sources.js) |
| Cutting workspace and GPU buffers | Cutting writes vertices into the battle workspace. At the end of that work, it returns the record slots. Cut pieces are uploaded to GPU buffers and their coordinates can be read back when needed. | [Cutting workspace](../game-map/src/battle/work.js) · [GPU cutting buffers](../game-map/src/battle/cut-buffers.js) · [GPU readback](../game-map/src/gpu-arrays.js) |
| Debris batches | When a base battle batch fills, it borrows spare meshes from a shared pool. As the batch shrinks, it returns the meshes it no longer needs. | [Debris batches and spares](../game-map/src/battle/batch.js) |
| Map models and materials | Closing a tile releases its owned geometry, materials and textures. If a mesh has a return callback, that callback runs first. Textures shared across tiles remain available. | [Tile ownership and cleanup](../game-map/src/world-real/tile-resources.js) |
| Finish and building occlusion textures | The finish library prepares textures for the device tier and releases the page arrays after GPU upload. Occlusion rotates through four textures to avoid updating one the GPU is reading. | [Finish textures](../game-map/src/world-real/factory/finish-library.js) · [Post-upload cleanup](../game-map/src/webgl-resources.js) · [Occlusion textures](../game-map/src/world-real/occlusion.js) |

## Memory and tab termination

Safari on iPhone and iPad kills the tab process when it uses too much memory and reloads the page. When the graphics process ends, the page receives `webglcontextlost`. The kernel log of an iPad Air M2 on 2026-12-23 showed iPadOS killing a Safari graphics process that had passed its 300MB limit while free memory was below 0.9GB. In Mac WebKit textures and buffers are charged to the GPU process, but on the iPad graphics memory was charged to the tab process. Do not compare Mac tab numbers with device tab numbers.

### Reopening the map in the same tab crashes the iPhone tab

- **Symptom:** Reopening the same address in a tab that has run a battle kills the tab during loading, and Safari reloads the page.
- **Cause:** Safari opens the next screen of the same site in the same process as the previous one. On an iPhone Air (iOS 27.2.1) on 2026-12-23 the new map piled onto 1.6GB of the old one and the tab died at 1,975 to 1,983MB three times out of three. Dropping the graphics context and emptying 345MB of arrays before leaving only took 1,783MB down to 1,641MB.
- **Fix:** The worker alternates `Cross-Origin-Opener-Policy` on map screens so the next one opens in a new process. [Response header](../cloudflare/fresh-page.mjs) · [state hand-over](../game-map/src/mapped/fresh-page.js) · [`9ffbedb86`](https://github.com/gelb2/LocationQuest/commit/9ffbedb86). Side effect: Safari discards `history.state` here, so it moved to tab storage.
- **Before and after:** With a new process the old one fell to 592MB at once and the new screen peaked at 1,684MB. On production v1.0.44 on an iPhone on 2026-12-23 the first open peaked at 1,769MB, a reopen in the same tab at 1,841MB without crashing, and the value that rose downtown fell back to 1,632MB after leaving.
- **Check again:** `node --test cloudflare/fresh-page.test.mjs game-map/src/fresh-page.test.js`. On a device, open twice in one tab.

### After the graphics context is lost, the old map stays in memory

- **Symptom:** On an iPad the battle starts and shuts down, and reopening it shuts down again within 12 seconds.
- **Cause:** Calling `preventDefault()` on `webglcontextlost` asks for the context to be restored. Both our code and three.js called it. While a canvas is waiting for restoration, WebKit keeps the previous page's map and GPU data even after a reload.
- **Fix:** Do not ask for restoration; reopen the map page at once. [Failure handling](../game-map/src/mapped/open-failure.js) · [3D map opening](../game-map/src/mapped/opening/lost.js) · [`9068f6627`](https://github.com/gelb2/LocationQuest/commit/9068f6627). After two losses, a new screen with the map unloaded shows a message and a reopen button.
- **Before and after (Mac WebKit, tab/GPU left after reopening):** 904/1,428MB with the request, 223/102MB without. Killing the graphics process on an iPad Air M2 took the tab from 1,740MB to 479MB and graphics to 15MB.
- **A test that misled:** Calling `loseContext()` from the web inspector still left 2,582MB after the fix, because the inspector holds objects. Killing the graphics process released them. Also, when the test tool navigated with `location.href`, Safari kept the previous page (1.4GB) in the back/forward cache; the product code uses `pushState` and reload.
- **Check again:** `node --test game-map/src/open-failure.test.js`. On a device, detach the inspector and kill the Safari graphics process.

### Cutting large buildings ahead of time kills the graphics context in phone-size battles

- **Symptom:** In the integration build before release, a phone-size battle lost its WebGL context and stopped. It happened five times out of five in Chrome on a Mac at phone size.
- **Cause:** To keep the page from waiting on the GPU while cutting a large building, spans of the model were first copied into GPU buffers meant for reading ([`b864874d8`](https://github.com/gelb2/LocationQuest/commit/b864874d8)). With only that copy switched off, the battle survived four times out of four.
- **Fix:** The copy and the code that waited for it were removed ([`aff9a6f6c`](https://github.com/gelb2/LocationQuest/commit/aff9a6f6c), [`e2a5d0aa3`](https://github.com/gelb2/LocationQuest/commit/e2a5d0aa3)). The resulting build ran to the end four times out of four.
- **A second fault:** Removing the copy deleted a function but left one call to it, so every early cut failed with a `ReferenceError`. After a revert, search the whole codebase for names used without a definition.
- **Lesson:** Merge a change that creates new GPU buffers only with a record of a full phone-size battle. The stand-in GPU in unit tests never loses its context.

### The tab closes on the first screen (battle prepared in advance)

- **Symptom:** On iPhone, "A problem repeatedly occurred" appears while the first screen loads.
- **Cause:** The first screen prepared 32 enemy types, sound effects and shaders for battle, taking the tab to 2,527MB.
- **Fix:** Touch devices prepare only the map on the first screen, with a 440m tile distance, one sound variation and one model worker ([`2c32a100e`](https://github.com/gelb2/LocationQuest/commit/2c32a100e), [`fbce241fb`](https://github.com/gelb2/LocationQuest/commit/fbce241fb), [`2180b499b`](https://github.com/gelb2/LocationQuest/commit/2180b499b)). Opening a new page on every mode change showed "loading map" repeatedly, so the battle is now built in the same page on first deployment and kept ([`b42b9ea15`](https://github.com/gelb2/LocationQuest/commit/b42b9ea15), [mode split](../game-map/src/mapped/one-mode.js)).
- **Before and after (WebKit with iPhone settings, tab peak):** first screen 2,527MB → 1,048MB, battle 2,501MB → 1,919MB.
- **Changed later:** the exception that builds the battle later on touch devices only was measured again and removed on 2026-12-24. [Only touch devices show a loading screen again after deploying](#only-touch-devices-show-a-loading-screen-again-after-deploying)
- **Check again:** `node --test game-map/src/one-mode.test.js`, `node verification/check-entry-modes.mjs <address> <folder>`.

### Only touch devices show a loading screen again after deploying

- **Symptom:** On touch devices, pressing deploy after the first screen opened shows 3.5 more seconds of loading.
- **Cause:** For tab memory, only touch devices skipped preparing the battle on the first screen. A device exception broke the user's absolute rule: prepare everything at launch and load nothing more on later buttons.
- **Fix:** remove the exception so touch devices also prepare the battle on the first screen ([`d4ce186c1`](https://github.com/gelb2/LocationQuest/commit/d4ce186c1), [opening the map](../game-map/src/explore/page.js)).
- **Before and after (Mac WebKit with iPhone settings, two runs each, alternated):**

| Item | With the exception | Without it |
| --- | --- | --- |
| Peak tab memory | 1,999 · 2,321MB | 1,426 · 1,347MB |
| Peak GPU process | 1,523 · 1,683MB | 1,673 · 1,640MB |
| First loading | 6.5 · 6.6s | 14.8 · 10.1s |
| Loading screen after deploy | 3.5s | 0s |

- **Follow-up fix:** with the exception gone, the tiles on the road ahead were still fetched after deploying. The battle and the first screen now share one distance for the road ahead (2.5 tiles), the prepared tiles are held until the battle has found its route, and tiles that do not fit in the slots have their files fetched during the first loading ([`24c184dd7`](https://github.com/gelb2/LocationQuest/commit/24c184dd7), [`6bcb912df`](https://github.com/gelb2/LocationQuest/commit/6bcb912df), [`11998a78f`](https://github.com/gelb2/LocationQuest/commit/11998a78f)).
- **Result:** Mac WebKit, phone settings on the medium and long routes and desktop on the medium route: 0 loading screens and 0 new tiles after deploying.
- **Remaining:** opening the exploration map directly by address, without the first screen, still shows one loading screen on the first deploy.
- **Check again:** `node verification/check-launch-ready.mjs <address> <folder> webkit phone "긴 길"` (the last argument is the long route). It fails on any loading screen or new tile request after deploying.

### Only the Galaxy takes more than 45 seconds for the first loading

- **Symptom:** The same build opens in 10 to 16 seconds with phone settings on a Mac and in 45 to 49 seconds on a Galaxy.
- **Cause:** The Galaxy graphics driver lacks the extension that reports when a shader is ready (`KHR_parallel_shader_compile`). Without it, `compileAsync` in three.js waits 10ms even for materials that are already prepared. The 232 copies of 32 unit types each waited several times and spent 16 seconds. Map tiles were built at only 4ms per frame during loading, the same as during play.
- **Fix:** without the extension, draw right away instead of waiting ([`4189f6cc7`](https://github.com/gelb2/LocationQuest/commit/4189f6cc7), [unit preparation](../game-map/src/battle/unit-warm.js)). Before the flight starts, tiles may use up to 10ms per frame ([`ba1a774a3`](https://github.com/gelb2/LocationQuest/commit/ba1a774a3)).
- **Before and after (Galaxy, battery at 41 to 42°C):** copy preparation 17.1s → 4.2s, first loading 45 to 49s → 36 to 42s.
- **Tried without effect:** linking shaders in groups of 48 and drawing after a GPU fence (`fenceSync`) took 29.5 and 43.8s against 32.6 and 41.9s without it, so it was left out.
- **Check again:** open the cheat build with `?debug&spawnTrace=1` and read `copyDraw` in `__battle.field.spawnTrace.report().modelSteps`.

### Tab memory passes 2GB a few minutes into battle

- **Symptom:** The tab dies during battle on iPhone.
- **Cause:** Two things. The page held 371MB of geometry arrays from six tiles to cut collapsing buildings, and data discarded while building tiles piled up uncollected for 15 seconds.
- **Fix:** Return arrays to the pool right after upload and read them back from the GPU when the collapse code reads them ([`04ca57950`](https://github.com/gelb2/LocationQuest/commit/04ca57950), [read-back](../game-map/src/gpu-arrays.js)). Trigger a short collection within 4 seconds ([`fee63152c`](https://github.com/gelb2/LocationQuest/commit/fee63152c), [collection watch](../game-map/src/collection-watch.js)). Touch devices only.
- **Before and after (WebKit with iPhone 15 settings, first screen → deploy → 5 minutes of battle):** tab peak 2,154MB → 1,534MB, last-minute median 1,795MB → 1,341MB, GPU peak unchanged at 2,172MB and 2,163MB. Tile arrays 371MB → 66MB. Reading back 6MB takes 3 to 4ms, and 3,135 arrays read back were byte-identical to the uploads.
- **Wrong guess:** We suspected the 256MB empty array allocated to trigger collection made the peak, but shrinking it to 32MB did not lower it. The gain came from cutting the wait from 15 to 4 seconds.
- **Check again:** `node --test game-map/src/gpu-arrays.test.js game-map/src/collection-watch.test.js`.

### Safari memory spikes on long drives

- **Symptom:** The tab climbs to 4 to 6GB on long autopilot runs, differently from run to run.
- **Cause:** Not a leak but temporary arrays whose collection was late. A page at 4,185MB after 20km at 32x speed in WebKit fell to 2,456MB after a forced full collection. In the bad runs no collection ran for three minutes after loading. Why WebKit postpones it is not established.
- **Fix:** Remove temporary arrays (next two entries). When 4 tiles have left, or no short collection has run for 15 seconds of battle (4 on phones), or no full collection for 16 tiles, allocate a 256MB empty `ArrayBuffer` and release it with `transfer(0)` to bring collection forward. Nothing is written, so real memory does not grow ([`98c171a7d`](https://github.com/gelb2/LocationQuest/commit/98c171a7d), [`eb33781e9`](https://github.com/gelb2/LocationQuest/commit/eb33781e9)).
- **Before and after (short route of about 40km, WebKit 32x):** watching full collections only, two of three runs hit 4,454MiB and 4,234MiB. Watching short collections too, six runs peaked at 2,430 to 2,674MiB.
- **Check again:** `npm run check:cheat -- --all-routes`. A page over 4,096MiB or growth of 768MiB while driving fails ([rule](../verification/cheat/route-memory.mjs)).

### Every collapsing building allocates tens of megabytes

- **Symptom:** Memory grows through long battles and debris disappears early.
- **Cause:** Cutting a building created new arrays for triangle lists, cross-sections and rubble walls every time.
- **Fix:** Write into fixed [work areas](../game-map/src/battle/work.js) allocated during loading. Collapse records and 14 floors are reused through `ReusePool`. When slots run out, unseen ones are reclaimed first ([`957cdcbdf`](https://github.com/gelb2/LocationQuest/commit/957cdcbdf), [`e35f90fbc`](https://github.com/gelb2/LocationQuest/commit/e35f90fbc), [`29556b607`](https://github.com/gelb2/LocationQuest/commit/29556b607)).
- **Before and after (Node, new heap per building):** 70.0MB → 13.2MB → 6.2MB. Vertices of 15,134 Seoul buildings are byte-identical to before. When dozens collapse at once, some disappear early for lack of slots.
- **Check again:** `node verification/cut-alloc/measure.mjs`, `node --test game-map/src/battle-cut-same.test.js game-map/src/battle-cut-pool.test.js`.

### Assembling one map tile takes 1.1GB of temporary memory

- **Symptom:** Memory rises and the game hitches whenever a tile arrives while driving.
- **Cause:** New point and texture coordinate arrays per wall face, methods created per wall object, and window prop hashes computed by string concatenation; window prop code alone was 439MB. Each water tile also drew a wave texture and never disposed it.
- **Fix:** Reuse one workspace, move functions out of loops, and keep a single wave texture ([`3e03a29b3`](https://github.com/gelb2/LocationQuest/commit/3e03a29b3), [`6cf45a81f`](https://github.com/gelb2/LocationQuest/commit/6cf45a81f), [`827f452c8`](https://github.com/gelb2/LocationQuest/commit/827f452c8)).
- **Before and after (Node, three dense Seoul tiles):** new heap per tile 1,152MB → 369MB, typed arrays 29.1MB → 26.0MB. Geometry hashes of six tiles are identical.
- **Check again:** `node verification/tile-alloc/measure.mjs <tile id>`. `SRC=` measures the old code and `HASH=1` compares geometry. Array buffers do not appear in heap samples, so the tool wraps typed array constructors.

### Array allocations and byte comparisons in geometry

On 2026-12-22, the user asked to investigate memory growth alongside resource reuse and the math code. Comparing memory before and after a full collection on a long drive identified temporary arrays awaiting collection. The tile assembly and building collapse investigations then compared newly allocated array bytes and the resulting geometry separately. [Safari collection diagnosis](#safari-memory-spikes-on-long-drives) · [Building cut allocation measurements](#every-collapsing-building-allocates-tens-of-megabytes)

| Path | Change and comparison evidence |
| --- | --- |
| Ground draping and walls | `drape` and `walls` pass coordinates as numbers to reduce temporary arrays. The six tile geometry hashes come from the tile assembly case above. [Coordinate math](../game-map/src/world-real/geometry.js) · [Change 29556b607](https://github.com/gelb2/LocationQuest/commit/29556b607) · [Tile allocation and hash comparison](../verification/tile-alloc/measure.mjs) |
| Cuts and torn sections | `cut` and `torn` write into a fixed workspace. The comparison builds sections, cuts, floor slabs and undersides, then checks the bytes of the used position, normal, UV, color and rim arrays against the reference record. [Change 957cdcbdf](https://github.com/gelb2/LocationQuest/commit/957cdcbdf) · [Section and cut comparison](../verification/cut-alloc/scenario.mjs) |
| Ruins and collapse state | `ruins` reuses cutting records, and `crumble` reduces temporary arrays in collapse calculations. The battle comparison records building state, operation order, merged ruin coordinates and effects together. [Ruins change 957cdcbdf](https://github.com/gelb2/LocationQuest/commit/957cdcbdf) · [Collapse change e35f90fbc](https://github.com/gelb2/LocationQuest/commit/e35f90fbc) · [Battle path comparison](../verification/cut-alloc/ways.mjs) |
| Outline distance | `edgeDistance` replaced temporary point arrays with numeric calculations. The records contain no standalone before-and-after allocation or byte comparison for this function. [Outline distance calculation](../game-map/src/mapped/bridge-grade.js) · [Change 06c0958d0](https://github.com/gelb2/LocationQuest/commit/06c0958d0) |

The allocation counts and byte comparisons above come from Node runs. Before-and-after frame times and memory under the same conditions on the current physical iPhone and iPad remain unverified. The display refresh interval also masked the actual baseline cost in the four simulator laps with all switches off. [Frame handover](../records/FRAME-HANDOVER-20261228.md#13항목을-모두-끈-네-바퀴)

### Large scenes raise GPU memory in steps that never come down

- **Symptom:** The first large draw raises GPU memory by about 230MB at a time and it stays into battle. The footprint showed 5,068 blocks of exactly 128KB (634MB).
- **Cause:** A phone GPU records every triangle it receives at once before shading. The first screen drew 2.2 million in one pass.
- **Wrong guesses:** Adding buffers, indices, textures, render targets, bitmaps, sounds and MSAA one at a time did not grow that category. A test changing only triangle count found it: 1 million at once took 190MB, split in four 55MB, and drawing fewer later did not give it back.
- **Fix:** Phones flush every 250 thousand triangles ([`848e0827b`](https://github.com/gelb2/LocationQuest/commit/848e0827b), [split passes](../game-map/src/webgl-resources.js)).
- **Before and after (WebKit with iPhone 15 settings, GPU process peak, twice each):** first screen 1,452 and 1,469MB → 1,151 and 1,175MB, battle 2,297 and 2,296MB → 2,160 and 1,938MB. Zero pixel difference in the same scene.
- **Left:** 279MB of `(graphics)` in the same footprint did not move under any test condition. It is treated as a fixed screen cost.
- **Check again:** `node --test game-map/src/short-passes.test.js`.

### Flat ground is drawn 64 times finer than needed

- **Symptom:** The first screen draws about 3.66 million triangles per frame, using much memory and running slowly on phones.
- **Cause:** Areas around bridge approaches were approximated by boxes, which subdivided cells whose height equals the original ground.
- **Fix:** Cells with the original height are two triangles ([`bc5ba6b9a`](https://github.com/gelb2/LocationQuest/commit/bc5ba6b9a), [terrain mesh](../game-map/src/world-real/terrain-mesh.js)).
- **Before and after:** ground triangles of 700 Seoul tiles 31,438,736 → 13,761,286, open inner edges 226,926 → 0, first screen frame about 3.66 million → 2.21 million.
- **Check again:** `node --test game-map/src/terrain-mesh.test.js`.

### Geometry data holds the same values several times

- **Symptom:** Geometry buffers take 418MB in battle on a phone.
- **Cause:** The building ownership numbers were copied for every section of a large batch, part normals and colors were 32-bit floats, and untextured hanok roof frames got texture coordinates (29% of that batch).
- **Fix:** One copy of the numbers and 4 bytes per vertex for normals and colors ([`731d1d46f`](https://github.com/gelb2/LocationQuest/commit/731d1d46f), [small formats](../game-map/src/world-real/small-attributes.js)). Texture coordinates removed ([`b24348d3b`](https://github.com/gelb2/LocationQuest/commit/b24348d3b)).
- **Before and after:** 418MB → 380MB. Shrinking colors clipped roof colors and split shaders ([roof color entry](#roof-colors-change-and-collapse-stutters)).
- **Check again:** `node --test game-map/src/small-parts.test.js`.

### Frames take longer in streets with many collapsed buildings

- **Symptom**  An iPad player reported more frequent stutters after destroying many buildings in one area.
- **Cause**  Each building submitted its own remaining walls even when several buildings shared a material. A single visible fragment caused the renderer to draw a whole batch of ground debris.
- **Fix**  Draw [remaining walls](../game-map/src/battle/ruin-walls.js) together by material. Select visible [ground fragments](../game-map/src/battle/batch.js) individually. Keep shadows cast by objects outside the camera view.
- **Check**  Run `node --test --test-concurrency=2 game-map/src/battle-ruin-batch.test.js` to check shared materials, the edge of the view, distant walls and track marks. See the [comparison of 392 buildings](../verification/battle-ruins/RUINS-20261227.md).

### Ground debris batches reserve 72 times the space

- **Symptom:** Debris buffers take memory in a battle where nothing has collapsed.
- **Cause:** There were 72 batches, one per wall material and size, each with 4,736 slots.
- **Fix:** Each batch holds 256 slots and borrows from 96 shared spares when full ([`53b341668`](https://github.com/gelb2/LocationQuest/commit/53b341668), [batches](../game-map/src/battle/batch.js)).
- **Check again:** `node --test game-map/src/battle-debris.test.js`, which piles debris into one batch.

### Overlay canvases and blank images hold memory

- **Symptom:** Graphics memory on a phone holds images of sizes the game never creates.
- **Cause:** Full-screen transparent canvas layers (aim markers, enemy positions) were larger than the render resolution. `transferToImageBitmap()` in a worker leaves a blank image of the same size behind.
- **Fix:** Size layers to the render resolution and set transferred canvases to size 0 ([`96b35ca58`](https://github.com/gelb2/LocationQuest/commit/96b35ca58)). Aim markers and shading were later drawn into the game canvas ([4K entry](#frames-are-dropped-on-4k-screens)).
- **Before and after:** five layers measured 28MB (touch controls), 19MB (battle text), 27MB (aiming), 27MB (enemy positions) and 29MB (large map). An earlier belief that removing layers would free iPhone graphics memory was measured and was wrong.
- **Check again:** compare IOSurface in the GPU process with `footprint` under phone screen conditions.

### Phone texture memory: formats and sizes

- **Symptom:** GPU textures pass 250MB on touch devices.
- **Cause:** Images read as 1 or 2 bytes were uploaded at 4 bytes per texel, and phones and tablets got desktop-sized images.
- **Fix:** Enemy color textures in ASTC 4×4 ([`47a1d92b7`](https://github.com/gelb2/LocationQuest/commit/47a1d92b7)), far ground in ASTC ([`d8f2a0ac7`](https://github.com/gelb2/LocationQuest/commit/d8f2a0ac7)), road plans in RGB565 ([`df04a2d8d`](https://github.com/gelb2/LocationQuest/commit/df04a2d8d)), sign letters in R8 ([`6a6c9948b`](https://github.com/gelb2/LocationQuest/commit/6a6c9948b)), road lettering in RG8 ([`b37d83d4a`](https://github.com/gelb2/LocationQuest/commit/b37d83d4a)), sun shadow depth at 16 bits ([`14354b95f`](https://github.com/gelb2/LocationQuest/commit/14354b95f)). Next, the build makes separate images per phone and tablet class (97091a1e0, `perf/device-textures-1223`).
- **Before and after:** 32 unit types 75.7MB → 28.4MB, a 2048² plan 22.4MB → 11.2MB, 4096×2048 signs 44.7MB → 11.2MB, shadows 65MB → 39MB. With per-class images, texture totals counted in Mac WebKit went from 253.7MB to 144.5MB (phone) and 263.3MB to 172.6MB (tablet).
- **A counting mistake:** Arrays borrowed from the pool are longer than the image, so counting texel bytes by array length overstates. Count width × height × format bytes plus mipmaps.
- **Check again:** `node --test game-map/src/astc.test.js game-map/src/packed-picture.test.js game-map/src/letters.test.js`. Compare the screen with the clock frozen.

### Phones upload the same picture sizes as desktops

- **Symptom:** Close-ups on an iPhone show tank armor and facades at the same pixel sizes as a desktop. The user found it after we had reported that per-class pictures were done.
- **Cause:** The earlier work changed formats (ASTC, RGB565, R8) and split only the 12 facade finishes and the units. We checked download size per device and never compared the pixel sizes uploaded to the GPU. The tank, windows, stone walls, rubble, trees, signs and ground photographs were the same on all three classes, or on phones and tablets.
- **Fix:** One table, [picture-size.js](../game-map/src/world-real/picture-size.js), lists desktop, tablet and phone pixels for every picture, and the painters read only that. The build makes per-class files for the ground photographs and the distant ground (`perf/texture-tiers-1224`).
- **Found along the way:** A worker has no touch or screen information, so its class always comes out as desktop; the page now sends the size in a message. Edge shading on enemy units used a pixel count as its threshold and faded on small pictures; it now scales with the picture.
- **Check again:** `node --test game-map/src/device-pictures.test.js`. On screen, list the textures of all three classes and compare width and height. Do not judge by download size.

### Sign pictures stay after their map tile leaves

- **Symptom:** Each building change in the admin building editor leaves 7 textures behind (5 for signs, 2 for projecting signs), about 2.9MB. Ten changes take the count from 322 to 392. The 16 materials and 23 pictures added on every return from explore mode had the same cause.
- **Wrong first guess:** It showed up first in the editor, so it was reported as an editor fault. The editor only revealed it sooner because it replaces the same tile again and again. Every tile with signs drawn only at close range left its pictures behind.
- **How it was isolated:** Count the textures on the GPU after each building change, and read the names of the ones that were added.
- **Cause:** Sign materials are borrowed from a pool, and the function that returns them is stored on the mesh. The code that splits a sign mesh into squares replaced it with new meshes and did not carry that function over.
- **Fix:** The first square takes over the return function ([`dd0dacc99`](https://github.com/gelb2/LocationQuest/commit/dd0dacc99), [splitting into squares](../game-map/src/world-real/detail-range.js)). As of 2026-12-25 this is not deployed.
- **Before and after:** Measured on a local build in headless Chrome. After the fix, the count stays at 281 through ten changes. In day and night pictures, the lettering and background of two signs match before and after.
- **Check again:** `node --test game-map/src/letter-slots.test.js`. When adding code that replaces one mesh with another, check that the return function in `userData` moves to the new mesh.

### Deleting GPU buffers does not give memory back

- **Symptom:** Closing tiles and deleting buffers leaves the GPU process footprint almost unchanged.
- **Cause:** Measured during battle in WebKit with iPhone 15 settings, starting from 1,605MB and deleting by type: all buffers took it from 1,285MB to 1,275MB, all textures then to 882MB. The driver keeps buffer allocations; textures return about 390MB.
- **Fix:** Target textures, and upload less in the first place (tile distance, split passes). Phones close tiles beyond 560m ([`8c9b0c48f`](https://github.com/gelb2/LocationQuest/commit/8c9b0c48f)). The same test showed that sizing a buffer and then filling it piecewise with `bufferSubData` adds a 95MB copy per 100MB.
- **Check again:** compare footprints with a blank page that creates only triangles, buffers or textures.

## Loading

### 50 times slower on the test address only

- **Symptom:** Deployment preparation takes 95 seconds on the test build and 12 in production, and the game stutters in Safari on the same machine.
- **Cause:** Safari 27 disables JavaScript JIT on `http` addresses, and the test server used `http`.
- **Fix:** Measure speed on the production `https` address. No code change.
- **Check again:** open the same build over `http` and `https` and compare preparation time. Also: Safari blocks some ports as restricted, so use another port for test servers.

### One dropped file fails the whole first screen

- **Symptom:** Now and then the first screen does not open.
- **Cause:** A failed transfer of one file failed everything.
- **Fix:** Fetch dropped files again, and retry landing tiles for about 8 seconds ([`d1acdc4a4`](https://github.com/gelb2/LocationQuest/commit/d1acdc4a4), [boot](../game-map/src/boot.js)).
- **Before and after:** with transfers being cut, all 759 files opened in 20.8 seconds.
- **Check again:** `node --test game-map/src/fetch-again.test.js`.

### The battle does not open after billboards are added

- **Symptom:** On the billboard branch, opening a battle shows "cannot open the map". The error is `appendChild` of `null` (the `tex-grid` element in `armor-pbr.js`). Fixed before it reached develop.
- **Cause:** `battle/index.js` imported `boards.js` statically, and `boards.js` imports turret and effect modules, so a material module ran before the battle screen element existed.
- **Wrong judgement:** all of some 1,300 tests passed while the battle did not open. It showed only when opened in a real browser.
- **Fix:** load it with `import()` after `openHud` ([`9f0d5cc48`](https://github.com/gelb2/LocationQuest/commit/9f0d5cc48), [opening the battle](../game-map/src/battle/index.js)). A test follows static imports and rejects game modules outside six allowed ones.
- **Check again:** `node --test game-map/src/battle-boards.test.js`, then open a battle in a browser with `ads=1`.

### The "cannot open the map" message is the same for every cause

- **Symptom:** An old tab after a deployment, iPadOS 16.3 or earlier, and a device that cannot create a 3D context all see the same message.
- **Cause:** Missing files (404), missing decompression and WebGL failure shared one message, which led to a misdiagnosis on an iPad.
- **Fix:** A page that finds a missing file reloads once, and the message says what to do for each cause ([`a0e58a70a`](https://github.com/gelb2/LocationQuest/commit/a0e58a70a), [failure handling](../game-map/src/mapped/open-failure.js)).
- **Check again:** `node --test game-map/src/open-failure.test.js`.

### An iPhone drops the graphics context and the page blames the map data

- **Symptom:** On an iPhone "cannot open the map" appears, and the first screen says preparation did not finish.
- **Cause:** On 2026-12-24, Safari on an iPhone Air (iOS 27.2.1) dropped only the WebGL2 context created with `powerPreference: 'high-performance'`, as soon as it was created. Precision values were `null` and `isContextLost()` was `true`. In the same tab the default, the three.js default and `low-power` were fine, with the same result repeated on the error screen and on a blank text page. three.js throws a type error on a lost context, so the message came out as a map data failure. Why Safari drops only this setting is unknown.
- **First fix:** only detecting the lost context and reopening shortly after ([`d06ea8788`](https://github.com/gelb2/LocationQuest/commit/d06ea8788)). The user called it a patch over the problem, so contexts were created setting by setting to find the cause.
- **Fix:** touch devices do not request `high-performance` ([`d4ce186c1`](https://github.com/gelb2/LocationQuest/commit/d4ce186c1), [3D map](../game-map/src/world-real/map.js), [picture size](../game-map/src/world-real/picture-size.js)).
- **Check again:** on the affected device create WebGL2 contexts with the four settings and compare `isContextLost()`. `node --test game-map/src/open-failure.test.js`.

### Reopening into battle takes 8 to 10 seconds of loading

- **Symptom:** Reopening during a battle takes 8 to 10 seconds of loading.
- **Cause:** Every file was `no-store`, so 250 files and 11.6MB were downloaded again on each reopen (since 2026-12-20).
- **Fix:** files with a hash in the name are kept for a year, and the rest are checked for changes on open ([`ca1fb0f80`](https://github.com/gelb2/LocationQuest/commit/ca1fb0f80)).
- **Before and after:** on the same Mac, reopening to battle went from 10.8s to 8.8s (measured once each, with no download latency).
- **Tried and dropped:** cutting the memory cleanup wait at the end of loading (WebKit 2.5s, Chrome 4.2s, 0 to 0.1s on a first deploy) to 30 frames gave 7.7s but raised peak page memory from 1,557MB to 2,584MB. Calling it alongside graphics preparation gave 7.2s and 2,355MB. Both were dropped; that time is really spent freeing the previous page's data.
- **Check again:** reopen a battle on one device and measure files and bytes downloaded, time to battle and peak page memory together.

### Loading takes 87 seconds and looks frozen

- **Symptom:** On a slow device, switching between battle and exploration loads for a long time and ends at about 30 seconds with a "preparation stopped" message.
- **Cause:** Four things: shaders were prepared per object, the 4ms per-frame work budget stretched preparation on slow devices, an unseen flight kept rendering behind the loading cover, and no progress was reported while one tile took long.
- **Fix:** Prepare once per material, widen the budget on slow devices and report progress ([`14ec3b578`](https://github.com/gelb2/LocationQuest/commit/14ec3b578)). Skip rendering behind the cover ([`53b910b05`](https://github.com/gelb2/LocationQuest/commit/53b910b05)). Signal after each tile ([`e0b2fbcdb`](https://github.com/gelb2/LocationQuest/commit/e0b2fbcdb)).
- **Before and after (iPad, battle → exploration on the `http` test build):** 87.2s → 9.7s. The absolute values include the `http` slowdown of the first entry.
- **Also wrong:** What looked frozen was slow preparation hitting the test tool's 120-second limit.
- **Check again:** `node --test game-map/src/flight-preparation.test.js`.

### Battle loading takes 105 seconds on a Galaxy

- **Symptom:** Opening a battle takes 1 minute 45 seconds.
- **Cause:** Unit images were read back from the GPU (4 to 8 seconds per model), and a GPU that does not report shader completion was waited on in useless 10ms steps.
- **Fix:** Keep the images on the CPU and do not wait without a completion signal ([`b86049888`](https://github.com/gelb2/LocationQuest/commit/b86049888), [unit worker](../game-map/src/battle/unit-worker.js)).
- **Before and after:** 105s → about 36 to 40s; unit image per model 4 to 8s → 0.3 to 0.9s.
- **Check again:** time from the deploy button to the first battle scene. Note: WebKit's `gl.finish` does not wait for the GPU, so measure GPU time with `readPixels` on a 1×1 framebuffer.

### Uploading a 2048 plan at once makes a 57ms frame

- **Symptom:** A frame is late when a tile arrives.
- **Cause:** A 2048×2048 image was uploaded in one call. Going through a second canvas took up to 40ms per strip in Safari.
- **Fix:** Upload 2MB strips of pixels straight from the painted canvas ([`d41028413`](https://github.com/gelb2/LocationQuest/commit/d41028413), [`c9229e1c2`](https://github.com/gelb2/LocationQuest/commit/c9229e1c2), [`8659cd737`](https://github.com/gelb2/LocationQuest/commit/8659cd737), [sheet upload](../game-map/src/world-real/sheet-upload.js)).
- **Check again:** `node --test game-map/src/sheet-upload.test.js`.

### Returning to the first screen after destroying a building never finishes preparing

- **Symptom:** After destroying a building in battle and returning to the first screen, the "preparing" notice never goes away. It was still waiting for one tile after 28 seconds (up to v1.0.60).
- **Cause:** The first screen reserves all sixteen map tile slots and waits for the tiles one by one. The battle kept holding tiles with ruins after it ended, so one slot was missing and the last tile could not enter.
- **Fix:** Tiles with ruins are held only during battle and released on leaving ([`ab8989fa0`](https://github.com/gelb2/LocationQuest/commit/ab8989fa0), [entering and leaving battle](../game-map/src/battle/index.js)). Going back with the armory open now closes the armory before preparing the first screen ([`e9927f004`](https://github.com/gelb2/LocationQuest/commit/e9927f004)).
- **Check again:** `node --test game-map/src/entry-back.test.js`.

### Leaving battle for exploration falls back into battle

This issue describes the flow before mode separation. [Current behavior](#mode-entry-and-recovery)

- **Symptom:** Leaving from the debrief panel shows the "finishing graphics" notice and then returns to battle. Pressing again sometimes works. In headless WebKit on a Mac (1000×640), three of nine attempts fell back, after 14.3, 22.0 and 15.5 seconds. Real devices and Chrome were not checked.
- **Error:** `TypeError: null is not an object (evaluating 'r.byteLength')`. In an unminified build it reads `array.byteLength`, thrown in three's `createBuffer`.
- **Cause:** Before leaving, the map first lists the objects exploration will show, then draws them ahead of time over many frames. Battle keeps driving meanwhile and closes the map tiles it has passed. A closed tile's geometry has lost its GPU copy, and its arrays were emptied after the first upload. Drawing that geometry from the list uploaded an empty array again and threw. In a diagnostic build, a rail bed had its arrays emptied 12.0 seconds into preparation and threw at 20.7 seconds.
- **Not the cause:** We first suspected the 10-second limit on waiting for the GPU. The slowest measured GPU signal took 494ms. The limit could fail a preparation just for being late, so it was removed separately ([`cea3e2658`](https://github.com/gelb2/LocationQuest/commit/cea3e2658)).
- **Fix:** Record the tile of each object and skip objects of closed tiles at the moment of drawing. When only one object per shader kind is drawn, another standing object of the same kind takes its place ([`c6681d7b3`](https://github.com/gelb2/LocationQuest/commit/c6681d7b3), [drawing ahead in turns](../game-map/src/world-real/warm-turns.js)).
- **Before and after (one tile closed on purpose during preparation):** The build without the fix fell back with the same error on all three attempts. The fixed build left on the first attempt in 3.7 seconds. Two more exits without closing a tile on purpose took 3.3 and 18.4 seconds.
- **Unknown:** which version introduced this, and why one exit took 18.4 seconds. In two other runs leaving did not finish within 80 seconds; no console log was kept, so we do not know whether it was the same fault.
- **Check again:** `node --test game-map/src/warm-turns.test.js`.

### Going back after leaving a battle by its button starts that battle again

This issue describes the flow before mode separation. [Current behavior](#mode-entry-and-recovery)

- **Symptom:** After leaving a battle with the `서울 탐색` (explore Seoul) button, the browser's back button opens the battle that was just left, from the start. Production v1.0.62 does the same.
- **Cause:** Leaving added an exploration entry to the browser history. The battle address stayed in the entry right before it, and back opened that address.
- **Not used:** Rewinding the battle entry with `history.back()` was ruled out. The rewind finishes later and collides with a page that is being reopened or a mode change in progress.
- **Fix:** The entry of the battle being left is replaced with the exploration address. If the entry before it is already exploration, deploying again replaces it too ([`86dc0ec3e`](https://github.com/gelb2/LocationQuest/commit/86dc0ec3e), [browser history](../game-map/src/mapped/mode-history.js)). As of 2026-12-25 it is not deployed.
- **Before and after:** 9 of the 11 tests fail on the code before the fix, and all pass after it. On the game screen of a cheat build at 1280×800 and 844×390, after deploying and leaving twice, one step back reached the earlier exploration and two steps reached the first screen. Leaving did not lengthen the history. After deploying from 2D exploration and leaving, going back showed 2D in both the address and the screen.
- **Check again:** `node --test game-map/src/leave-history.test.js`. On screen, look at the address, the picture and `history.length` together after going back.

### Pressing deploy while the 3D map is opening never starts the battle

- **Symptom:** Press the 3D button on the 2D map, then `ARGOS 투입` (deploy) and `출발` (go) before the map opens. The map opens and only the exploration screen remains. After 90 seconds there is no battle, no message and no console error.
- **Wrong at first:** The first script delayed every tile by 6 seconds, so the battle could not start within 60 seconds. It did not record which step it stopped at, so a product fault and a script fault could not be told apart. The next script passed even the unfixed build. It held every tile request to keep the map from opening, which also kept the operation window closed, so `출발` was never pressed. The window opened only after the tiles were released and then started by itself, and the script looked only at whether a battle began. The record did hold a value saying that go had not been pressed.
- **How it was isolated:** One tile file was held until after `출발` was pressed. In headless Chrome at 1920×1080, production v1.0.62 and a pre-release build (fd67440dc) each failed once in the same order.
- **Cause:** The function that changes modes returned without a word while a map was opening. The chosen operation was dropped with it.
- **Fix:** Wait for the map that is opening, then start the battle with the chosen operation ([`1f5968bde`](https://github.com/gelb2/LocationQuest/commit/1f5968bde)). Keep the loading curtain up until the battle is fully set up ([`af301d4e8`](https://github.com/gelb2/LocationQuest/commit/af301d4e8)). Map and mode buttons pressed during a mode change are queued, and the last choice wins ([`90eec8899`](https://github.com/gelb2/LocationQuest/commit/90eec8899), [`527f96a72`](https://github.com/gelb2/LocationQuest/commit/527f96a72)). If the battle cannot be set up, show a message with `다시 열기` (reopen) and `닫기` (close) ([`276aee6c9`](https://github.com/gelb2/LocationQuest/commit/276aee6c9)). Shipped in v1.0.63.
- **Confirmed:** In the fixed build ([`1cbbf2ab7`](https://github.com/gelb2/LocationQuest/commit/1cbbf2ab7)), Chrome at the same size started the battle 16.9 seconds after go was pressed during opening (one run). At phone sizes the loading curtain covers the deploy button, so this order cannot be pressed.
- **Check again:** `node --test game-map/src/press-while-opening.test.js`. For a browser check, also confirm that the unfixed build fails under the same script, and do not count a run in which the script failed to press `출발` as a pass.

### The first screen is cut off while still working on a slow device

- **Symptom:** The first screen ends with "preparation has stopped". It happened twice in headless WebKit on a Mac and was not checked on real devices.
- **Cause:** The first screen ends preparation when no new result arrives for 30 seconds. The battle preparation inside it reported nothing until model assembly, shaders and GPU work had all finished. With the limit raised to 200 seconds, preparation continued past 30 seconds and the screen opened. It had not stopped; it was working.
- **Fix:** Report each time a piece of work finishes, a worker delivers a model, or a first draw completes. A caller that starts waiting for a preparation already under way hears the reports from then on ([`ae855f38f`](https://github.com/gelb2/LocationQuest/commit/ae855f38f), [preparation news](../game-map/src/world-real/preparation-news.js)).
- **Why the limit was not raised:** The 30-second limit exists to end a preparation that has really stopped. A longer limit makes people wait that much longer for a stopped one, and a slower device would hit the longer limit too. Only finished work is reported, never elapsed time, so a working preparation continues and a stopped one still ends at 30 seconds.
- **Unknown:** This preparation took 10 to 14 seconds five times and 45.6 seconds once. We do not know why that one was longer.
- **Check again:** `node --test game-map/src/battle-news.test.js`. A preparation that takes 40 seconds opens, and one that finishes no work is cut at 30 seconds.

### The Seoul map does not open on a slow connection

- **Symptom:** On a slow connection, buildings are missing or the map does not open (v1.0.33 to v1.0.59).
- **Cause:** The building settings list was cut off and requested again whenever the response took more than 2.5 seconds. With the response delayed to 2.6 and 4 seconds, the list was requested six times and the tile was given up at 23.3 seconds. At 2.4 seconds it opened normally.
- **Fix:** There is no limit on total time. Only a connection that delivers nothing for 20 seconds is cut ([`6b803a0a0`](https://github.com/gelb2/LocationQuest/commit/6b803a0a0), [fetching building settings](../game-map/src/mapped/building-settings.js)).
- **Check again:** `node --test game-map/src/building-settings-fetch.test.js`.

### A file the server briefly refused is taken for a deleted file

- **Symptom:** When the server answers 503, 429 or 403, the page reloads instead of requesting the file again (up to v1.0.59).
- **Cause:** Whatever the reason a compressed file failed, the map asked again under the uncompressed name. Seoul tiles have no such file, so a 404 came back and the map decided a deployment had removed the file.
- **Fix:** The uncompressed name is used only when the compressed file returns 404 or exceeds the size limit. A dropped transfer requests the compressed file again ([`a381bb382`](https://github.com/gelb2/LocationQuest/commit/a381bb382), [fetching tiles](../game-map/src/mapped/load-scene.js)).
- **Check again:** `node --test game-map/src/map-request.test.js`.

### Three stalled tiles block all the others

- **Symptom:** When responses stall without the connection dropping, no more tiles appear around you, and it does not recover while you stay there (up to v1.0.59).
- **Cause:** Tiles are fetched three at a time and the requests had no time limit. Three stalled requests took every slot.
- **Fix:** If no data arrives on any tile transfer, a request is cut and retried after 20 seconds waiting for a first response or 10 seconds in the middle of a body. Nothing is cut while other files are arriving ([`cff035e4a`](https://github.com/gelb2/LocationQuest/commit/cff035e4a), [cutting stalled transfers](../game-map/src/mapped/steady-fetch.js)).
- **Check again:** `node --test game-map/src/steady-fetch.test.js`.

### One missing sound effect keeps the first screen from opening

- **Symptom:** If a single sound file can never be fetched, the first screen ends with "Cannot open the map" (up to v1.0.59).
- **Cause:** The first screen also prepares the battle, and that step counted as done only when every sound had arrived.
- **Fix:** The map opens without the missing sounds and requests them again at the next preparation. It reports failure only when no sound arrived at all ([`4c3fc00bd`](https://github.com/gelb2/LocationQuest/commit/4c3fc00bd), [sound library](../game-mode/src/audio/library.js)).
- **Check again:** `node --test game-map/src/sound-library-prepare.test.js`.

### A Safari private window downloads a music track again on every entry

- **Symptom:** In the Safari private window mode (a Playwright ephemeral context), a second visit downloads a track again each time a battle is entered or a track is picked. Track requests went from 4 to 13.
- **Cause:** A track is downloaded once on the first load, put into Cache Storage, and played from that copy. After the page navigates, `caches.put()` resolves successfully but `match()` is empty.
- **Fix:** check that the entry stayed after putting it, and if not, keep it in memory while that screen is open ([`ba5351496`](https://github.com/gelb2/LocationQuest/commit/ba5351496), [soundtrack](../game-mode/src/ui/soundtrack.js)). Included in v1.0.64.
- **Check again:** `node --test game-map/src/music-soundtrack.test.js`. The screen check `verification/check-soundtrack.mjs` also opens WebKit as a normal window whose storage persists, and times the load on each visit.

### A shader fails only during loading and the battle is never prepared

- **Symptom:** The exploration map opens but the battle is not prepared. Nothing is shown on screen, and the error stays in the console. It happened in a build being merged, not in production.
- **How it was found:** A tool that compares timings had written one line saying the battle was not prepared.
- **Cause:** The shader that composes the final picture used `saturate`. three.js defines that name only in its tone mapping chunk, and the chunk is attached only when drawing straight to the screen. Loading draws the battle ahead of time to an unseen target, so the name was undefined and the compile failed. The same shader worked when drawing to the screen.
- **Fix:** `saturate` was replaced with GLSL's `clamp` ([`989552c53`](https://github.com/gelb2/LocationQuest/commit/989552c53)). A new test fails when a hand-written shader uses a name that exists only in three.js chunks. Included in v1.0.67.
- **Check again:** `node --test game-map/src/own-shaders.test.js`. After changing a hand-written shader, do not rely on the screen alone: see that the battle is prepared once loading ends, and look for shader errors in the console.

### Loading never ends after entering battle from the first screen

- **Symptom:** In a test build with the new first screen, the loading cover never lifted after pressing ARGOS deploy. It did not reach production.
- **Cause:** The number of map tiles open at once has an upper limit. The new first screen used all of them and released none, so the tiles at the battle start waited for a slot forever.
- **Fix:** When battle starts from the first screen, tiles that have moved behind the camera give up their slots first ([opening and closing tiles](../game-map/src/world-real/tile-world.js)). Tiles needed at the start are not closed.
- **Check again:** `node --test game-map/src/landing-spots.test.js game-map/src/mode-entry.test.js`

## Frame rate and stutter

### A hot phone drops from 59 frames per second to the twenties

- **Symptom:** 30 to 70 seconds after a battle starts it stutters and slows.
- **Cause:** Thermal throttling. On 2026-12-23 a Galaxy S25 FE ran 58fps at 41 seconds and 28fps after 71 seconds, with a skin temperature of 44 to 45.2°C (Android thermal status 2 to 3). An iPhone Air ran 59fps until 24 seconds and 20 to 24fps from 36 seconds at 40.3°C. Stopping the game logic still gave 21fps on the iPhone, so rendering was the cause.
- **Fix:** Draw less so the hot state is sustainable: resolution is [fixed per device](design/RENDERING-STRATEGY-CANON.en.md), so what gets reduced is the amount drawn, starting with [draw calls](#a-galaxy-stays-at-24fps-even-at-half-resolution).
- **Galaxy threshold:** on 2026-12-24 a Galaxy S25 FE reached thermal status 1 at a surface temperature of about 40°C and its fastest core was capped from 2.9GHz to 1.536GHz, so battle slowed after about 30 seconds. It recovers within a minute of rest. Values taken right after cooling differ from real play.
- **Check again:** open the production `https` address on a device and record fps for over 2 minutes. Cool the device and alternate between old and new builds.

### A Galaxy stays at 24fps even at half resolution

- **Symptom:** A hot Galaxy S25 FE runs 24 to 27fps and lowering resolution changes nothing. In the same test an iPhone Air went from 15 to 26fps.
- **Cause:** Two minutes into battle there were 906 draw calls, costing 28ms of CPU per frame: about 175 for shadows of units, collapsed pieces and debris; about 120 for buildings with their own models plus 20 shadows; 57 for hanok plus 13 shadows; 53 unnamed map meshes plus 53 shadows.
- **Wrong at first:** We counted only the 532 calls of the starting scene and missed the 906 after battle progressed.
- **Fix:** Jongno buildings individually and hanok per 320m zone so off-screen ones are culled ([`27db0801d`](https://github.com/gelb2/LocationQuest/commit/27db0801d)). Shadows of pieces and debris that have been still for twelve frames are drawn once onto a depth copy (ea3ccfaab, 87 fewer draw calls in a Mac test). Touch devices draw building models sharing a material once per tile (b7c30fff2).
- **Check again:** count `renderer.info.render.calls`, including shadow passes, after more than 2 minutes of battle.

### Galaxy drops to 32 fps with the camera at its highest

- **Symptom:** On a Galaxy S25 FE, a battle with the camera raised to its highest, 185 m, runs at 32 fps. The measurement started from a report that frames drop when smoke from the main guns, crashes, and explosions is on screen.
- **Cause:** Draw calls. Production v1.0.71 spends 12.7 ms on 442 calls per frame at a distance of 34 m, and 20.7 ms on 747 calls at 185 m. Raising the camera brings more units and street objects into view. Removing all smoke saves 1.5±1.0 ms. Removing every battle object except smoke saves 10.6±1.2 ms.
- **First wrong turn:** Smoke was assumed to be the cause, and drawing it at half size was built first. Two runs on a Mac were written up as proof that smoke was at fault. That was withdrawn after removing one kind at a time on the Galaxy.
- **Fix:** Reducing the draw calls of units and street objects is in progress. Smoke was fixed separately so that it [no longer paints empty corners](#smoke-puffs-paint-corners-nobody-sees).
- **Check again:** In a battle with the camera at its highest, remove one kind at a time and measure frame time ([measured values](design/RENDERING-STRATEGY-CANON.en.md#savings-per-kind-at-the-highest-camera)).

### Smoke puffs paint corners nobody sees

- **Symptom:** Smoke from the main guns, explosions, and mushroom clouds is dozens of overlapping transparent quads. Areas nobody can see are painted once for every layer.
- **Cause:** 61% of each cloud picture is empty, but the whole quad was painted and then discarded. Puffs that had fully faded were still drawn.
- **Fix:** During loading, the reach of the picture is measured in eight directions for each cell, and only that octagon is drawn. A fading puff shrinks its octagon, and a fully faded one is not drawn ([`a197030f8`](https://github.com/gelb2/LocationQuest/commit/a197030f8)).
- **First wrong turn:** The margin for reading a smaller mip was added equally to the whole cell, so distant puffs painted 97% of it again. The reach is now measured separately for each mip level ([`c7324229f`](https://github.com/gelb2/LocationQuest/commit/c7324229f)).
- **Before and after:** The painted area is 40–49% of the cell up close and 41–76% with the camera at its highest. Drawing the old and new code with the same values, at most 39 of the 3.82 million values in a 1440×664 frame differ. GPU time per frame did not drop on an M4 Pro ([measured values](design/RENDERING-STRATEGY-CANON.en.md#dust-overdraw)). The cost on an iPhone or a Galaxy is measured by comparing with the `nosmoke=1` address.
- **Check again:** `node --test game-map/src/battle-puff-rim.test.js`.

### Shell casings at rest ask for the ground height every frame

- **Symptom:** After a main gun shot, casings lying on the ground cost work every frame for 6 seconds until they disappear.
- **Cause:** Casings at rest kept asking for the ground height every frame so that they would fall if the bridge deck under them collapsed.
- **Fix:** A casing at rest checks the ground height once every 0.5 seconds ([`d5148e5f3`](https://github.com/gelb2/LocationQuest/commit/d5148e5f3)). Casings are taken from a pool and returned to it, so no new objects are created.
- **Check again:** `node --test game-map/src/battle-casing-sprite.test.js`.

### Reverted: batching unit shadows into one draw call

- **Symptom:** Many shadow draw calls, so unit shadow geometry went into one `BatchedMesh` buffer drawn once.
- **Result:** Shadow draw calls fell from 97.8 to 16, but the average frame on a Galaxy S25 FE went from 22.9ms to 24.0ms, so it was reverted (293f76a10, e3afb24ab).
- **Met along the way:** The first 180 thousand vertex buffer fit only half. The page copy was dropped after upload. Unit bodies were not batched because hull, turret and barrel move separately.
- **Lesson:** Judge by frame time on the target device, not by draw call count.
- **Check again:** alternate old and new builds on the same scene and record draw calls together with frame time.

### Resolution changes during play and the iPhone picture is blurry

- **Symptom:** Sharpness changes during battle. After the first fixed values, the iPhone was visibly blurry.
- **Cause:** An automatic control lowered resolution during play when slow. The first fixed values that replaced it ([`21743f020`](https://github.com/gelb2/LocationQuest/commit/21743f020)) multiplied a 1920×1080 cap by a device factor, 0.5 for iPhone, so an iPhone Air drew 960×442 (912×420 screen points). iPad was 0.8 and Android 1.
- **Fix:** Remove in-play control and fix touch devices within 1,440 (long side) by 1,040, desktop within 1,920×1,080 ([`67f6e195a`](https://github.com/gelb2/LocationQuest/commit/67f6e195a), [ratio](../game-map/src/world-real/draw-ratio.js), [canonical spec](design/RENDERING-STRATEGY-CANON.en.md)). Buttons and text use native resolution.
- **Before and after:** iPhone Air 960×442 → 1440×663, iPad Air 13 1152×864 → 1387×1040, Galaxy S25 FE 1920×869 → 1440×566 (old value on a 755×342 screen, new on Chrome at 755×297). Six minutes into battle the iPhone ran 26 to 29fps and the Galaxy 36 to 38fps; the gap to 60 is to be closed by drawing less.
- **Check again:** `node --test game-map/src/draw-ratio.test.js`. On a device, compare the drawing buffer size at the start of battle and minutes later.

### On a slow device the resolution drops once and stops

- **Symptom:** Battle runs at 16fps on an iPad Air M2 and the resolution does not drop further.
- **Cause:** The iPad started at 2388×1582 (3.78 million pixels) with 55ms frames, against 29ms at 1194×791. The controller counted only a 20% fall in late frames as progress, so a device where every frame is late stopped after one step. It also compared against a stale record after a recovery and gave up.
- **Fix:** Keep lowering while average frame time falls by 5% or more ([`78a32e721`](https://github.com/gelb2/LocationQuest/commit/78a32e721)). Phones start at 900 thousand pixels and tablets at 1.44 million, and lower again when heat raises average time by over 20% ([`b88c92936`](https://github.com/gelb2/LocationQuest/commit/b88c92936), [canonical spec](design/BATTLE-CANON.en.md#60-frames)).
- **Now:** All resolution adjustment was removed on 2026-12-23 and replaced with [fixed values per device](design/RENDERING-STRATEGY-CANON.en.md#resolution).
- **Check again:** `node --test game-map/src/draw-ratio.test.js`.

### A phone opening for the first time lowers resolution too slowly

- **Symptom:** A Galaxy opening for the first time runs 33 to 35fps and takes 30 seconds to reach 60.
- **Cause:** Touch devices followed the desktop pace: 10% at a time at least 8 seconds apart, with larger steps only above a 30ms average.
- **Fix:** Above a 20ms average, touch devices lower by the shortfall (0.75 to 0.9x) and look again after 4 seconds (e33f255af).
- **Now:** All resolution adjustment was removed on 2026-12-23 and replaced with [fixed values per device](design/RENDERING-STRATEGY-CANON.en.md#resolution).
- **Check again:** `node --test game-map/src/draw-ratio.test.js`. When comparing builds on a device, match the [stored ratio](#comparing-two-builds-at-different-temperatures-and-resolution-ratios).

### A Galaxy gets blurry without getting faster

- **Symptom:** As a battle goes on the Galaxy picture blurs while the frame rate stays the same.
- **Cause:** Switching the pixel ratio between 1x, 1.5x and 2x in one battle, the Galaxy (755×297 landscape) ran 26 to 57, 33 to 49 and 29 to 59fps, unrelated to the ratio: the processor was the limit. Resolution control looked only at late frames and lowered to 1x. An iPhone in the same test ran 33 to 45, 23 to 27 and 15 to 18fps, so pixels set its speed.
- **Fix:** On touch devices, if average frame time does not fall by 35% of the share of pixels removed, go back to the previous ratio and stop ([`5d672f01f`](https://github.com/gelb2/LocationQuest/commit/5d672f01f)).
- **Now:** All resolution adjustment was removed on 2026-12-23 and replaced with [fixed values per device](design/RENDERING-STRATEGY-CANON.en.md#resolution).
- **Check again:** `node --test game-map/src/draw-ratio.test.js`. On a device, first measure three ratios on one scene and see whether fps follows them.

### iPhone battle falls from 58 to 35 frames per second after 30 to 40 seconds

- **Symptom:** 30 to 40 seconds into a battle it slows down all at once.
- **Reproduction:** Drawing one frozen scene (442 draw calls, 1.5x) continuously takes 46ms per frame. After pausing rendering for 5 seconds it takes 17ms for about 19 seconds and returns to 46ms. Battery temperature was 40.8°C.
- **Cause (judgment):** iOS slows the GPU after sustained high power draw. The GPU clock was not read; the reproduction above is the evidence. Turning off material features one at a time changed 1 to 5ms, so no single feature is the cause.
- **Fix:** Chip throttling stays; the work per frame is reduced. [A hot iPhone takes 34ms a frame even without post-processing and shadows](#a-hot-iphone-takes-34ms-a-frame-even-without-post-processing-and-shadows) · [Phones slow down 20 seconds into battle as fallen trees pile up](#phones-slow-down-20-seconds-into-battle-as-fallen-trees-pile-up)
- **Check again:** freeze the scene, record frame time over more than 30 seconds of drawing, rest 5 seconds, draw again and compare.

### A hot iPhone takes 34ms a frame even without post-processing and shadows

- **Symptom:** In a production battle on 2026-12-24 an iPhone ran 55 to 60fps at first and 24 to 30fps after 35 seconds. Removing resolution, post-processing and shadows one at a time saved only 2 to 4ms.
- **Cause:** The `discard` of the shader that fades buildings hiding the tank was in every wall and roof material of the city. An Apple GPU also shades hidden faces for materials that contain `discard`.
- **Evidence:** With the device hot, recompiling without `discard` took 34.5ms to 17.5ms; restoring it gave 28.2ms. A Galaxy, limited by its processor, went from 31ms to 28ms.
- **Fix:** Only buildings touching places that may fade use the original material; the rest use a twin without `discard` ([`1fd5591c1`](https://github.com/gelb2/LocationQuest/commit/1fd5591c1), [material split](../game-map/src/world-real/cover-split.js), [canonical spec](design/RENDERING-STRATEGY-CANON.en.md)).
- **Wrong turns:** "Post-processing 20ms", measured right after cooling, was the effect of rest. Counting materials by the word `discard` in shader text also counts disabled `#ifdef` code and flags everything. Leaving building materials on spare meshes made `compileAsync` build them with empty geometry, and loading stopped on a shader error for missing normals.
- **Check again:** `node --test game-map/src/cover-split.test.js`. On a device, heat it first and alternate old and new frame times.

### Phones slow down 20 seconds into battle as fallen trees pile up

- **Symptom:** An iPhone runs 57 to 60fps for the first 20 seconds of battle and 28 to 31fps after. A Galaxy runs 31 to 43fps.
- **Reproduction:** Pausing rendering for 16 frames or more brings the iPhone back to 60fps, and 18 to 20 seconds later the whole device slows within about a second (the same GPU work 6ms → 19 to 27ms, script 22ms → 26 to 33ms). Pauses of 1 to 8 frames and periodic pauses have no effect.
- **Cause:** The chip lowers its speed after sustained heavy work. Part of that work was fallen trees: up to 480 were drawn as detailed models even off screen, and shadows of settled trees were redrawn every frame.
- **Fix:** Draw only trees in view and put the shadow of a settled tree onto the map shadow copy once ([`5d5dc1b54`](https://github.com/gelb2/LocationQuest/commit/5d5dc1b54), [felled trees](../game-map/src/battle/felled-trees.js)). The screen is not frozen; work per frame is reduced.
- **Before and after (Euljiro with 480 fallen trees, headless WebKit as iPhone 15 Pro landscape):** triangles per frame 1,162,127 → 717,683, trees 455,320 → 12,569. The matching group on a Galaxy went from 450 thousand to 94 thousand, 4.6ms → 2.5ms.
- **Left:** The Galaxy processor is full: of a 27ms frame, submitting 440 draw calls is 40% and the driver 18%. Five point lights cost 1.0ms on the iPhone and are skipped when already dark.
- **Check again:** `node --test game-map/src/battle-street-pool.test.js`.

### The city is drawn a second time every frame though the river is barely visible

- **Symptom:** In battles at Yongsan and Jamsil, 20 to 34% of draw calls are the river mirror (640×640) while visible water is 0.002 to 0.7% of the screen.
- **Cause:** The mirror was drawn every frame even when the river showed only as a thin strip on the horizon.
- **Fix:** Ask the chip whether any pixel was visible (occlusion query) and draw every 1, 3 or 6 frames by distance, split at 40m and 140m ([`f0729c44a`](https://github.com/gelb2/LocationQuest/commit/f0729c44a), [river visibility](../game-map/src/world-real/river-sight.js)). The query alone did not help, because the strip really was visible.
- **Before and after:** frames drawing the mirror: Yongsan 100% → 40%, Jamsil 100% → 46%.
- **Wrong at first:** Euljiro was assumed to draw it every frame because of Cheonggyecheon stream, but 65 seconds of counting gave 0%. This fix does nothing for the Euljiro drop to 30fps.
- **Check again:** `node --test game-map/src/river-sight.test.js`.

### Meshes with zero triangles still upload material and light values

- **Symptom:** In the Euljiro battle, 22 to 50 draws per frame draw nothing.
- **Cause:** A mesh that draws selected ranges, when out of view, skipped only the draw and still uploaded program, material and light values.
- **Fix:** Skip before `renderBufferDirect`. The first picture using a material is still sent so textures and shaders get ready ([`0edb608e5`](https://github.com/gelb2/LocationQuest/commit/0edb608e5), [range selection](../game-map/src/world-real/part-spans.js)).
- **Before and after (GL commands; battles differ slightly between runs):** 3,327 → 3,081 at 11 seconds, 4,103 → 3,482 at 26 seconds.
- **Check again:** `node --test game-map/src/part-spans.test.js`.

### 2,300 hidden battle objects are walked every frame

- **Symptom:** The main thread is blocked in Galaxy battles. Every frame three.js walks about 2,300 battle objects and draws 68.
- **Cause:** Objects built in advance and hidden in pools were part of the walk that builds the draw list.
- **Fix:** While drawing, the battle group's `children` becomes a list of only the visible meshes, lights, points and lines. The main and shadow passes share it ([`a2a32e5e0`](https://github.com/gelb2/LocationQuest/commit/a2a32e5e0), [visible list](../game-map/src/battle/shown.js)).
- **Before and after (Galaxy, 98 neighboring pairs within one battle):** frame interval 24.41ms → 23.43ms (difference 0.99±0.53ms). Time inside the render call 17.41ms → 13.63ms. Part of that time moved into building the list, so the gain is judged by the frame interval.
- **Dropped:** merging small draws of map tiles. Of 78 to 149 tile draws in battle about 15 were worth merging, worth 0.5ms.
- **Check again:** `node --test game-map/src/battle-shown.test.js`.

### Enemies and wrecks near the tank keep detailed models even when seen from far above

- **Symptom:** With the camera pulled back to 185m, enemies look tiny, yet enemies and wrecks close to the player's tank are still drawn with the most detailed model. In the stress test on an iPhone Air, the "low and far" view (185m) took 2,415 draw calls and 3.75 million triangles at 18.3 frames per second (2026-12-28).
- **Cause:** [`roll`, which picks the unit LOD](../game-map/src/battle/units.js), estimates size on screen from the distance to the player's tank instead of the distance to the camera. The two are close while the camera sits right behind the tank and drift apart as it moves away. Escort tanks already use the camera distance.
- **Fix:** Not fixed in the game as of 2026-12-28. A cheat switch, `units.eye`, puts the camera position in only while the level is picked, and is being measured ([`24ab80a60`](https://github.com/gelb2/LocationQuest/commit/24ab80a60), [PR #991](https://github.com/gelb2/LocationQuest/pull/991)). The saving in ms goes into the table of the [frame handover record](../records/FRAME-HANDOVER-20261228.md#토글로-잰-값).
- **Guard:** The switch test runs the `roll` written in `units.js` as it is. It passes only if the simplest level appears from far away and the most detailed one at 9m. When this goes into the game, change the sentence in the [battle canon](design/BATTLE-CANON.en.md) that estimates size from the distance to the tank.
- **Check again:** `node --test game-map/src/cheat-lod.test.js`

### City hanok drawn as one mesh, including off screen

- **Symptom:** Triangle counts stay high where no hanok is visible.
- **Cause:** Whole tiles were merged per material, so frustum culling removed nothing.
- **Fix:** Merge roofs and timber per 320m zone ([`27db0801d`](https://github.com/gelb2/LocationQuest/commit/27db0801d), [hanok village](../game-map/src/world-real/old-town.js)).
- **Before and after (Galaxy S25 FE battle):** 1.67 million → 1.41 million triangles.
- **Check again:** `node --test game-map/src/old-town-worker.test.js game-map/src/jongno-landmarks.test.js`.

### A battle opened by address closes immediately

This issue describes the flow before mode separation. [Current behavior](#mode-entry-and-recovery)

- **Symptom:** Opening the battle address directly closes the screen at once, while the deploy button on the first screen works.
- **Cause:** The occlusion shader code was inserted twice into the same material. Patched materials were recognized only by the end of `customProgramCacheKey` (`endsWith`), missing copies with distance and snow code appended. 13 shaders failed to compile.
- **Fix:** Search the whole key ([`943a1b7ce`](https://github.com/gelb2/LocationQuest/commit/943a1b7ce)).
- **Check again:** `node --test game-map/src/battle-cover.test.js`. On a new build, look for shader link errors in the console first.

### Opening the map by address rebuilds over 200 shaders on deployment

- **Symptom:** Open the map by address, skipping the first screen, then deploy: the loading cover comes back for a long time. Through the first screen, deployment is immediate.
- **Cause:** Only the first screen's flight prepared the battle. In WebKit at phone size, deploying compiled 213 shaders.
- **Fix:** A map opened by address also prepares the battle during its first loading. Shaders compiled on deployment went from 213 to 16 and no loading cover appears. The first loading grew from 2.9 to 12.6 seconds (Mac WebKit, phone size, `fix/explore-ready-1224`).
- **Stopped in review:** the page reopening without end when the graphics context is lost during preparation; picture quality stepping down because of late frames drawn behind the cover; the prepared launch tiles being held throughout exploration; a waiting loop reporting the same progress again and again and defeating the 90-second limit; preparation running on after the limit.
- **Check again:** open the exploration address, deploy, and count how long the cover shows and how many shaders are compiled.

### New shaders compiled during battle cause stutters

- **Symptom:** 7 to 40ms stalls on first deployment, first collapse, enemy appearance and new buildings entering view.
- **Cause:** three.js compiles a new program when any part of the key differs. What actually happened:
  - Point light count. Shadows were drawn with the previous light count, creating variants for zero. Hiding flash lights with `visible` made the warm-up scene have 4 and the real one 5, rebuilding 12.
  - Instance color buffers attached after the mesh.
  - Color item size 3 versus 4 gave two programs for one material.
  - The occlusion effect was applied at the moment of collapse.
  - Wall and rooftop prop batches with nothing on the first screen compiled when first seen.
  - First-use materials such as bus stop glass arrived while driving.
- **How it was found:** comparing the key of a late program character by character with those made during loading. The explanation changed twice before the key comparison settled it.
- **Fix:** Gather lights first during loading and draw one triangle per object ([`a80096554`](https://github.com/gelb2/LocationQuest/commit/a80096554), [`a8ccf7eb1`](https://github.com/gelb2/LocationQuest/commit/a8ccf7eb1), [battle preparation](../game-map/src/battle/on-map/warm.js)). Match color item sizes ([`b50def97a`](https://github.com/gelb2/LocationQuest/commit/b50def97a), [`bee6e0a3d`](https://github.com/gelb2/LocationQuest/commit/bee6e0a3d)). Prepare once per material ([`14ec3b578`](https://github.com/gelb2/LocationQuest/commit/14ec3b578)).
- **Before and after:** first frame after deployment 232ms → 112ms, GPU wait 65ms → 14ms (WebKit, 2026-12-22). Late shaders in production went from 1 to 0.
- **Check again:** compare `renderer.info.programs.length` after loading and after battle.

### Driving or changing neighborhoods still compiles shaders after loading

- **Symptom:** Within 20 seconds of a battle opening, three new shaders are compiled (headless Chrome on a Mac, five battles at unset locations): construction site debris, the tunnel mouth, and the bare soil over a tunnel. Changing neighborhoods brings more. The number of new shaders was counted; the length of the stalls was not measured.
- **Wrong at first:** Two unnamed shaders were guessed to belong to bridges, but they came from construction sites and tunnels. A 20-second count with the tank standing still gave 0 and looked like the end of it, but driving and changing neighborhoods brought more. Then only the shaders were held, and water, foam and glitter kept compiling again.
- **How it was isolated:** The keys (`cacheKey`) in `renderer.info.programs` were written down when loading ended, and keys that later appeared or vanished were counted. `renderBufferDirect` was wrapped to record the first object and material to use each new shader and where it was drawn (screen, shadow, river mirror). Each new key was compared field by field with the most similar old key.
- **Cause:** There were three.
  - Loading did not draw construction sites, tunnels, the waterside or railway tracks.
  - three.js shares one material for shadows, so depending on the drawing order during loading, some shadow shaders were missed.
  - Shaders compiled during loading were deleted when a map tile closed. For hand-written shaders, three.js numbers each source text and puts the number in the key. When the last material using that text is deleted, the number is dropped too. Holding only the shader does not help, because the next use gets a new number and compiles again.
- **Fix:** Two construction sites and two tunnels are drawn hidden during loading, and the right shadow shader is chosen for each object ([`848e4a88e`](https://github.com/gelb2/LocationQuest/commit/848e4a88e)). Shaders compiled during loading, and the materials that use their source texts, are held until the map closes, and water, foam, glitter, tracks, riverside stones and railing pieces are also drawn during loading ([`f361720f0`](https://github.com/gelb2/LocationQuest/commit/f361720f0)). As of 2026-12-25 this is not deployed.
- **Before and after:** New shaders while moving from Euljiro to Seongsu, then the Banpo riverside, then back to Euljiro. The earlier values come from an intermediate build that only held shaders, one run per browser. After the fix, standing still for 12 seconds and driving 1.2km also gave 0 new and 0 deleted.

  | Moved to | WebKit 844×390 | Chrome 1280×800 |
  | --- | --- | --- |
  | Seongsu | 6 → 0 | 5 → 0 |
  | Banpo riverside | 3 → 0 | 1 → 0 |
  | Back to Euljiro | 3 → 0 | 3 → 0 |
- **Check again:** `node --test game-map/src/program-hold.test.js game-map/src/street-rehearsal.test.js`. On screen, compare the keys right after loading with those after driving and changing neighborhoods, not with a tank standing still.

### Returning from battle to exploration stalls 0.4 seconds

- **Symptom:** The first screen after leaving battle is late.
- **Cause:** One leftover flash light made 58 exploration shaders be checked again.
- **Fix:** Turn the light group off with the battle, and prepare props and textures for the return view while driving ([`2e0243fc5`](https://github.com/gelb2/LocationQuest/commit/2e0243fc5)).
- **Before and after (Chrome):** 415.7ms → at most 71.6ms in the mode switch check (limit 150ms); first-use shaders 58 → 2.
- **Check again:** `node verification/check-entry-modes.mjs <address> <folder>`.

### A stall when switching from exploration to battle

- **Symptom:** One long stall right after deployment.
- **Cause:** Three things. A 1.7km jump of the view in one frame was read as driving speed, opening and closing twelve tiles up to 10.7km ahead. Departed tiles closed all at once. The first full draw of the battle view happened as the screen appeared.
- **Fix:** Treat speeds that would cover over 820m in 1.6 seconds as jumps, close tiles one at a time, and draw the first frame invisibly during loading ([`552e579ba`](https://github.com/gelb2/LocationQuest/commit/552e579ba), [tile selection](../game-map/src/world-real/tile-stream.js)).
- **Check again:** `node --test game-map/src/tile-surface.test.js game-map/src/tile-stream.test.js`.

### The first battle frame stalls 0.37 seconds

- **Symptom:** In Safari engines one frame is long when the descent ends and the controls appear.
- **Cause:** The shaders for enemy markers and aim boxes were first created here. In a WebKit profile, 368ms of a 677ms frame was the wait in `getProgramInfoLog`. The flight view does not draw these markers, so the loading draw missed them too. The three.js program key includes the output color space, so a shader prepared by drawing into a buffer is not reused when drawing to the screen. Closing the first screen, the first battle draw and opening the controls also shared one frame, taking 100 to 150ms in Chrome.
- **How it was found:** Every shader created after departure was logged per frame with its name and wait. The first fix had no effect because drawing into a buffer also marked the shader as ready; the same log showed it.
- **Fix:** Draw the markers once to the screen during loading, and mark them ready only after a screen draw ([`a18a48735`](https://github.com/gelb2/LocationQuest/commit/a18a48735), [`9caf4ac3c`](https://github.com/gelb2/LocationQuest/commit/9caf4ac3c), [markers](../game-map/src/battle/ink.js)). Spread the switch over three frames ([`5a2d0bdd7`](https://github.com/gelb2/LocationQuest/commit/5a2d0bdd7), [fade](../game-map/src/battle/on-page/mode-fade.js)). Draw the minimap once during loading ([`7b16728a6`](https://github.com/gelb2/LocationQuest/commit/7b16728a6)).
- **Before and after:** Two builds measured in alternation on a mac mini. WebKit, first screen to battle, 7 seconds, three runs each: longest frame 63, 199, 121ms → 36, 146, 33ms; frames over 50ms seven → one in total. Chrome descent check, six runs each: the longest display interval was 267ms in one run and 33ms in the other five before, and 17 to 33ms in all six after.
- **Check again:** `node --test game-map/src/flight-preparation.test.js`, `node verification/check-descent.mjs <address> <folder> 3 auto`.

### Only on a first visit, frames stall 70 to 180ms right after deployment

- **Symptom:** One or two frames take 70 to 180ms, 0.5 to 2 seconds after deployment. Repeating the same check makes the stall come and go.
- **Cause:** These are first-time shader builds. macOS keeps the built result, so the stall almost disappears from the second run. Four things overlapped.
  - Bus stops, name plates, signs and wires are built after landing, and loading never drew their materials.
  - `compileAsync` in three.js waits only for the last shader attached to a material. Earlier shaders of the same material were drawn while still being built.
  - Props without a model yet were prepared with an empty geometry, building five shaders that are never used.
  - Vehicle groups are hidden while being prepared, but the per-frame distance update switched them back on. Three shaders were then built in one frame, taking 165ms.
- **How it was found:** A uniform with a different name on every run was added to each shader so that no kept result could be used. The stall then came back every time, and the callers of `linkProgram` and the waits in `getProgramInfoLog` named the objects. The first fix had no effect because the materials were patched in a different order from real tiles; comparing `cacheKey` in `renderer.info.programs` showed the missing `reach` patch.
- **Fix:** Draw a hidden group holding one of each street material during loading ([`2432b575e`](https://github.com/gelb2/LocationQuest/commit/2432b575e), [rehearsal](../game-map/src/world-real/street-rehearsal.js)). Draw only after every shader being built is done ([`1be17b31d`](https://github.com/gelb2/LocationQuest/commit/1be17b31d), [waiting](../game-map/src/world-real/program-ready.js)). Switch vehicles on after preparation, and patch materials in the same order as real tiles ([`3c45ee3ed`](https://github.com/gelb2/LocationQuest/commit/3c45ee3ed)).
- **Before and after:** Chrome descent with no kept shader results: longest frame 178, 156, 70, 48, 56ms → 35, 72, 49ms (mac mini, 1920×1080).
- **Check again:** `node --test game-map/src/program-ready.test.js game-map/src/street-rehearsal.test.js`. After adding a material, look at the `cacheKey` of programs that appear in `renderer.info.programs` once battle has started.

### Stutter when new tiles arrive while driving

- **Symptom:** 30 to 150ms stalls at regular distances.
- **Cause:** Work piled into one frame: utility pole, hydrant and bench models rebuilt per tile; bus stop models and name plates made at once; building models with 1-byte normals read vertex by vertex instead of as arrays (20 to 29ms); decompression on the main thread (14 to 26ms); sign images uploaded through another canvas (40ms per strip in Safari).
- **Fix:** Build models once and copy, spread assembly over frames ([`8659cd737`](https://github.com/gelb2/LocationQuest/commit/8659cd737), [`d9194bb6f`](https://github.com/gelb2/LocationQuest/commit/d9194bb6f), [`ab35ff3ed`](https://github.com/gelb2/LocationQuest/commit/ab35ff3ed), [`198a9b1a2`](https://github.com/gelb2/LocationQuest/commit/198a9b1a2), [`551ead29b`](https://github.com/gelb2/LocationQuest/commit/551ead29b), [`dcc65bf82`](https://github.com/gelb2/LocationQuest/commit/dcc65bf82)). Move decompression to a worker ([`e08805ec6`](https://github.com/gelb2/LocationQuest/commit/e08805ec6)). Upload buffers over 3MB hidden in pieces and large images in 2MB strips ([`c9229e1c2`](https://github.com/gelb2/LocationQuest/commit/c9229e1c2), [`d41028413`](https://github.com/gelb2/LocationQuest/commit/d41028413), [sheet upload](../game-map/src/world-real/sheet-upload.js)). Rewriting one transparency texture makes Safari wait for the previous frame, so four are rotated.
- **Before and after:** large model read 20 to 29ms → 10 to 16ms. Sign upload median 3ms, max 8ms → median 1ms, max 1ms. Frames with over 17ms of computation 16 → 9 (mac mini WebKit, 1920×1080 at 2x, 60s, average of four alternating runs).
- **Check again:** `node --test game-map/src/sheet-upload.test.js game-map/src/tile-weave.test.js game-map/src/cut-soup.test.js`.

### Planters, name plates and models of a new tile pile into one frame

- **Symptom:** 20 to 58ms stalls right after the descent starts and when a new neighborhood opens during battle.
- **Cause:** Assembly was spread over frames but still held indivisible chunks: planters of small parks rebuilt per site (14 to 17ms), name plates drawn twelve at a time (35 to 45ms), sign lettering drawn eight lines at a time (13 to 14ms), and bytes of prebuilt building models gathered on the main thread (20 to 28ms). The first battle frame also requested four tiles at once (7 to 9ms).
- **Fix:** Build planter leaves once per shrub count and season and copy them. Check the remaining time after every name plate and every sign line. Unpack models and building settings on a worker ([`5a2d0bdd7`](https://github.com/gelb2/LocationQuest/commit/5a2d0bdd7), [`530feb9fe`](https://github.com/gelb2/LocationQuest/commit/530feb9fe), [model unpacking](../game-map/src/world-real/factory/baked.js)). During battle, request one new tile per frame ([`5ee8779d2`](https://github.com/gelb2/LocationQuest/commit/5ee8779d2)).
- **Before and after:** WebKit, 50 seconds of battle, two alternating runs each: longest frame 34, 45ms → 30, 31ms; frames over 33ms three → none in total. The 95th percentile stayed at 23ms (mac mini, 1920×1080 at 2x).
- **Check again:** `node --test game-map/src/tile-models.test.js game-map/src/planters.test.js game-map/src/tile-stream.test.js`.

### The first collapse stalls

- **Symptom:** One stall on the first building collapse.
- **Cause:** The code that detaches a building into floor batches took 8.7ms on first run, then a median 0.5ms and 2.2ms at the 90th percentile (Node, 21 buildings of tile 10_10). Detach and collapse also landed in one frame.
- **Fix:** Detach and restore one building within 80m during loading ([`1e23b6ef8`](https://github.com/gelb2/LocationQuest/commit/1e23b6ef8)). A building not yet detached is detached on the hit frame and collapses on the next ([`1eaa77094`](https://github.com/gelb2/LocationQuest/commit/1eaa77094)).
- **Check again:** `node verification/cut-alloc/measure.mjs`, `node --test game-map/src/battle-cut-same.test.js`.

### A speech bubble opening stalls 9 to 24ms

- **Symptom:** A frame is late when the bubble over the tank opens.
- **Cause:** Its size was read immediately on opening, forcing layout.
- **Fix:** Measure after layout ([`551ead29b`](https://github.com/gelb2/LocationQuest/commit/551ead29b), [bubble](../game-map/src/battle/argos/talk-bubble.js)).
- **Came back:** On 2026-12-24 opening took 11 to 14ms again in WebKit, because every page turn rewrote all 8 lines and 32 progress marks. Only changed lines and marks are written now ([`9caf4ac3c`](https://github.com/gelb2/LocationQuest/commit/9caf4ac3c)).
- **Check again:** look for forced layout inside scripts in a performance recording.

### Frames are dropped on 4K screens

- **Symptom:** Frames over 25ms are frequent at 1920×1080 2x.
- **Cause:** Enemy arrows, aim boxes and shading lived on two 3840×2160 transparent canvases cleared and composited every frame.
- **Fix:** Draw them into the game canvas after the scene, updating moving text every other frame ([`64fab5f42`](https://github.com/gelb2/LocationQuest/commit/64fab5f42), [`d4785f2f7`](https://github.com/gelb2/LocationQuest/commit/d4785f2f7), [ink](../game-map/src/battle/ink.js)).
- **Before and after (mac mini WebKit 60s, average of four alternating runs):** frames drawn 3,552 → 3,586, over 25ms 93 → 68, over 50ms 2.8 → 1.0. Computation time looked to have headroom, so only counting dropped frames showed the difference.
- **Check again:** count frames in 60 seconds (3,600 is full) and frames over 25ms and 50ms.

### After merging fixes, moving to another neighborhood freezes the screen

- **Symptom:** Moving to another neighborhood while exploring freezes the screen. It happened on 2026-12-25 on a branch that merged several fixes, and was fixed before deployment.
- **Cause:** `tile.river` was a flag for tiles with a river to mirror. The commit that corrected brook water levels ([`5e2e47622`](https://github.com/gelb2/LocationQuest/commit/5e2e47622)) stored a function returning the river height under the same name. A function also reads as true, so tiles without a river looked for a mirror. On tiles with a large river the flag overwrote the function instead, and the battle failed when it asked for the water height.
- **Wrong at first:** Every test passed after the merge. Only moving between neighborhoods in a browser showed it.
- **Fix:** The height function moved to `tile.riverLevel`. A test rejects code that puts anything but true in `tile.river` ([`5dfcb380e`](https://github.com/gelb2/LocationQuest/commit/5dfcb380e), [building tiles](../game-map/src/world-real/tile-world.js)).
- **Check again:** `node --test game-map/src/tile-modules.test.js`. On screen: `node verification/check-explore-move.mjs <local address> <output folder> chrome desktop`.

### Distant ground and boxes keep being drawn after every nearby building is up

- **Symptom:** While exploring, the hidden distant ground and box buildings are drawn every frame even after all surrounding tiles are up (v1.0.30 to v1.0.59).
- **Cause:** With no battle, the on/off expression gave `undefined` instead of `false`. three.js skips an object only when `visible` is `false`, so it kept drawing with the last computed mask.
- **Fix:** One function decides, and it always answers true or false ([`a13013cda`](https://github.com/gelb2/LocationQuest/commit/a13013cda), [when distant ground is on](../game-map/src/world-real/tile-stream.js)).
- **Check again:** `node --test game-map/src/far-shown.test.js`.

### Remaining stutter

Values left after the fixes of 2026-12-24, all measured on a mac mini.

- **Enemy appearance, 95th percentile 22 to 24ms (limit 16.8ms).** Unchanged. In this WebKit an empty page also exceeds the limit at 17 to 18ms, and the game's share is the drawing done in every frame. Work specific to the moment of appearance is about 1ms. Batching buildings that share a material on desktop too cut the average draw time per frame from 6.1–6.8ms to 4.0–4.2ms in WebKit at 1920×1080, and the 95th percentile around an appearance is now 20ms ([Batches and levels](design/RENDERING-STRATEGY-CANON.en.md#batches-and-levels)). Sorting materials by shader reduced shader switches but not time, so it was left out.
- **First battle draw, 52 to 56ms.** One frame while the white fade at the end of the descent is brightest. Script takes about 10ms; the rest waits for the GPU and compositing.
- **Shader waits of 20 to 30ms on a first visit.** They occur when street walls, grass, building trims and shop glass first come near. Builds are spread out, but `getProgramInfoLog` still waits once for each.
- **About 10ms at collapse, and 3 to 15ms of WebKit garbage collection** every 5 to 9 seconds.

Check again: `node verification/check-descent.mjs <address> <folder>`, `npm run check:spawn -- <address> <folder> webkit argos`.

### Driving past a mountain tile freezes the battle screen

- **Symptom:** Passing the northern mountain tiles (-13_-12 to -13_-11) raises `Cannot read properties of null (reading 'byteLength')` and nothing is drawn after that. Production had it too, since 1fd5591c1 on 2026-12-24. A sweep over the whole of Seoul found it.
- **Cause:** `release(tile)`, called when a tile closes, ran `if (!tile.coverOwners) return;` first. A tile without buildings has no `coverOwners`, so the removal from the occluder list written after it never ran. The discarded mesh stayed in the list and held memory, and when the line of sight to the tank reached that spot it tried to draw it again as a spare mesh. The geometry arrays had been emptied after upload to the GPU, so there was nothing to upload again.
- **Fix:** move the list removal to the top of the function, and do not draw a mesh that has been taken out of the scene as a spare ([`8ef566b5b`](https://github.com/gelb2/LocationQuest/commit/8ef566b5b), [occlusion](../game-map/src/world-real/occlusion.js), [spare meshes](../game-map/src/world-real/cover-split.js)). The test was first seen failing on the code before the fix. Included in v1.0.67.
- **Before and after:** passing the twenty-four tiles that used to freeze again on the new build gave 0 errors.
- **Why it went unfound:** checks that pick neighborhoods pass only tiles with buildings. The sweep over the whole of Seoul had not been run since 2026-12-21.
- **Check again:** `node --test game-map/src/cover-split.test.js`. Sweep the whole of Seoul for each release batch.

### Building one Han River bridge takes a 14 to 26ms step

- **Symptom:** When a tile with a long bridge arrives, one build step takes 14 to 26ms.
- **Cause:** For every rail post (radius 0.44m) the contact shadow was clipped against every triangle of the deck.
- **Fix:** Only triangles that touch the post are picked, with a pause every 64 posts ([`17d77b352`](https://github.com/gelb2/LocationQuest/commit/17d77b352), [contact shadows](../game-map/src/world-real/bridge-contacts.js)). Not merged into develop as of 2026-12-26.
- **Before and after:** Tile -10_2 went from 15.8 to 3.4ms and -9_2 from 25.8 to 4.8ms. The geometry of five bridge tiles is identical byte for byte.
- **Check again:** `node --test game-map/src/long-bridge-steps.test.js`.

### The last build step of a water tile takes 22ms

- **Symptom:** On a tile with a long waterfront one step takes 22ms.
- **Wrong first guess:** Splitting the water surface was suspected, and measured 1.5ms.
- **Cause:** The wet bank read the ground height of a point shared by six triangles six times, 9,264 reads in one step.
- **Fix:** The height of a shared point is read once, with a pause every 200 points, 24 shore spots and 32 walled-shore rows ([`17d77b352`](https://github.com/gelb2/LocationQuest/commit/17d77b352), [banks](../game-map/src/world-real/bank-join.js)). Not merged into develop as of 2026-12-26.
- **Before and after:** Ground height reads went from 9,264 to under 200 per step, and the last step of tile -13_4 from 10.3 to 1.5ms. The geometry of nine bank tiles is the same before and after.
- **Check again:** `node --test game-map/src/long-bridge-steps.test.js`.

## Wrong picture on screen

### Rooftop stair houses and water tanks come and go

- **Symptom:** In battle, nearby roofs are empty when the camera pulls back or turns. Stair houses and water tanks suddenly stand only on buildings that were hit.
- **Cause:** Props outside the picture were left out by a fan measured from the tank, not from the camera. The camera is behind the tank, so buildings beside and behind the tank were in the picture without their rooftop props. A building that was hit carries its own rooftop props, so only that building showed them.
- **Fix:** The rooftop batch holds everything in the camera's view, and is filled again when the camera moves 5m even if the tank stands still ([filling the batch](../game-map/src/world-real/facade-props.js)).
- **Before and after:** Gangnam-daero, WebKit 1920×1080, camera 120m away: rooftop props drawn went from 381 to 384 up to 594.
- **Tried and dropped:** Choosing window frames and awnings on walls the same way left the frames of a building faded for hiding the tank hanging in the air. Wall props still leave out what is behind the tank.
- **Check again:** `node --test game-map/src/rooftop-veil.test.js`.

### Broken wall pieces come out white

- **Symptom:** Pieces of brick, stone and tile buildings are white.
- **Cause:** Cutting a wall dropped its finish number. The color item size also differed from the wall, creating an extra shader.
- **Fix:** Carry the number and item size into the pieces ([`bee6e0a3d`](https://github.com/gelb2/LocationQuest/commit/bee6e0a3d), [cutting](../game-map/src/battle/cut.js)).
- **Check again:** `node --test game-map/src/battle-cut-fixed.test.js`.

### Walls of standing buildings vanish, leaving floor slabs

- **Symptom:** As a battle goes on, walls of intact buildings disappear and only floor slabs remain.
- **Cause:** For every detached building, the broken cross-sections seen only during collapse were built in advance and hidden. 1.41 million of 1.47 million live vertices were these, filling the 104 buffer slots that painted walls needed, so walls of standing buildings were reclaimed.
- **How it was found:** a temporary build with generous buffers measured the number and size of slots really needed.
- **Fix:** Build cross-sections at collapse time, drop invisible back faces (about 29% less), and redivide 282 slots into 752 (4881ea293).
- **Before and after (walls reclaimed in 1 minute of battle):** Euljiro 889 → 0, Hongdae 962 → 9.
- **Check again:** `node --test game-map/src/battle-cut-pool.test.js`.

### Breaking several viaducts makes intact decks disappear

- **Symptom:** After several viaducts are broken, the intact decks left on the ones broken earlier vanish from the screen. You can still drive over the empty spot. In headless WebKit on a Mac (1100×700), breaking six viaducts of one map tile in turn made decks vanish from the fourth onward. This was confirmed by counting the remaining decks; there is no picture of a gap, and real devices were not checked.
- **Cause:** Breaking a viaduct rebuilds the two fallen pieces and the remaining stretch in cut slots allocated during loading. Viaducts had 56 slots. When they fill up, the least important content is reclaimed first ([`957cdcbdf`](https://github.com/gelb2/LocationQuest/commit/957cdcbdf), v1.0.33), but an intact deck was not counted as standing, so off-screen decks went first. The driving surface is managed separately and stayed.
- **Fix:** Intact decks are reclaimed last, like the walls of standing buildings, and there are now 448 slots. When slots run out, a fallen piece is removed whole together with its driving surface. Ground-level bridges follow the same rule ([`e94ddd694`](https://github.com/gelb2/LocationQuest/commit/e94ddd694), [cut slots](../game-map/src/battle/cut.js), [breaking viaducts](../game-map/src/battle/strips.js)). The buffers allocated during loading grew from 61.97MB to 65.84MB.
- **Before and after:** In a calculation that breaks viaducts one by one on the 131 map tiles with three or more, tiles that lost a deck went from 68 to 0. The six viaducts above kept 4, 8, 0, 0, 8 and 8 decks before, and 8 each after.
- **Check again:** `node --test game-map/src/battle-viaduct-stays.test.js game-map/src/battle-deck-lost.test.js`.

### A grey block pokes through the roof of a collapsing building

- **Symptom:** A grey mass rises above the roof while a building collapses.
- **Cause:** The original building model hides its filled core (`coreMesh`) at the moment of collapse, but the Seoul map's collapse code (`crumble.js`) did not.
- **Fix:** Hide the core when the collapse starts (7ab2fc3c1).
- **Check again:** `node --test game-map/src/battle-crumble-tiers.test.js`.

### News and military tickers lose their paired speech bubbles

- **Symptom:** A bubble that belongs with a ticker line does not appear, or appears much later.
- **Cause:** From the second battle on, when other lines were picked, the interruption and intercept lines did not follow. Place and river-crossing tickers ran apart from their bubbles by up to 92 seconds.
- **Fix:** Open the paired bubble the moment its ticker appears, and tie interruption and intercept lines to the situation instead of the wording (d0e57130c).
- **Check again:** `node --test game-map/src/battle-argos-pairs.test.js` (on the same branch).

### Speech bubbles appear without their paired ticker

- **Symptom:** At Teheran-ro, Anam, Samcheong-dong, Seongsu-dong, Magok and Hoegi, only the tank's speech bubble appears from the second lap on, without its ticker. The ticker also came much later, or passed alone behind the large map (up to v1.0.59).
- **Cause:** Those six places have only one line, and a ticker line already heard was never picked again. When urgent battle radio was queued, the pair never got its turn. Tickers also kept running while the reading log or the large map covered the screen.
- **Wrong at first:** The canon and the tests fixed "once per operation" as correct behavior, so the tests passed.
- **Fix:** Pairs are picked regardless of what was heard, and wait only for the one broadcast on screen. While the screen is covered, the bubble and the ticker wait together ([`1ca4fd80f`](https://github.com/gelb2/LocationQuest/commit/1ca4fd80f), [broadcast order](../game-map/src/battle/argos/state.js)).
- **Before and after (simulated drive, twelve places over two laps):** Places missing a ticker 6 → 0. The latest ticker was 235 seconds behind in a three-lap simulation of the medium route with one kill per second, and 27 seconds in the two-lap simulation after the fix.
- **Check again:** `node --test game-map/src/battle-argos-pairs.test.js`.

### King Sejong's statue turns into a plain white building when debris hits it

- **Symptom:** When debris touches the statue, a white building stands in its place.
- **Cause:** The building record at that spot is the underground exhibit hall "Story of King Sejong" (OSM way 380883714). The map builds no walls there and places an instance model, but on a hit, if the battle could not read the model's parts, it built a plain building from the footprint.
- **Fix:** A spot without model parts is not destroyed and only blocks shells and the tank. A tile whose model is not up yet is read again later, and city restoration on redeployment keeps the model mark ([`7ffbd7b5a`](https://github.com/gelb2/LocationQuest/commit/7ffbd7b5a)). Found along the way: landmark buildings and gates that are instance models could not be read and never broke, so they now collapse from their own model triangles ([`1b7ae78ab`](https://github.com/gelb2/LocationQuest/commit/1b7ae78ab), [`08116425e`](https://github.com/gelb2/LocationQuest/commit/08116425e)). One building cuts at most 36,000 vertices, and statues and monuments do not count as buildings.
- **Check again:** `node --test game-map/src/battle-landmark-stays.test.js`.

### Turning off MSAA on phones blackens leaves in Safari and erases what is behind

- **Symptom:** After turning off MSAA on phones and tablets, only in Safari leaves turn into black clumps and the tank and road behind vanish. Chrome is fine.
- **Cause:** A `discard` in the middle of the shader dropped color but kept depth. Found by switching things off one at a time on a frozen scene.
- **Fix:** Mark pixels to cut and discard at the very end of the shader ([`112087399`](https://github.com/gelb2/LocationQuest/commit/112087399), [cut-away](../game-map/src/world-real/cut-away.js)). Writing `gl_FragDepth` directly also worked; flipping the comparison or writing color first did not.
- **Wrong guesses:** The still-picture cache and `alphaToCoverage` were not the cause; it stayed black with `alphaToCoverage` off.
- **Check again:** `node --test game-map/src/surface-light.test.js`, and look in Safari.

### Gwanghwamun disappears beyond 376m

- **Symptom:** In battle, Gwanghwamun disappears when far (seen at 376m).
- **Cause:** Battle ignored the distance ranges of landmarks built as near and far models, drawing both within 170m and removing them beyond 320m. The view test did not know model size and treated all as 14m radius.
- **Fix:** Show the far model beyond 170m and draw large landmarks while any edge is visible ([`ed42f7cea`](https://github.com/gelb2/LocationQuest/commit/ed42f7cea), [ranges](../game-map/src/world-real/detail-range.js)).
- **Wrong at first:** "Invisible until hit" was because the capture tool did not move the tank camera.
- **Check again:** `node --test game-map/src/detail-range.test.js`.

### Moving to another neighborhood shows only identical box buildings

- **Symptom:** After entering exploration from the first screen, moving to another neighborhood shows only white box buildings, even after 30 seconds. A map opened directly by address is fine (v1.0.59).
- **Cause:** The battle shader queue hides new tiles and shows them again only from battle frames. Once the first screen had prepared the battle, the queue also hid tiles during exploration, where no battle frame comes.
- **Wrong at first:** The first fix ([`fccfcddbc`](https://github.com/gelb2/LocationQuest/commit/fccfcddbc)) only asked whether a battle was running. Loading draws the battle view in advance and counts as battle, so tiles arriving then were still hidden.
- **Fix:** The queue first opened only while battle was on screen ([`df9f890ed`](https://github.com/gelb2/LocationQuest/commit/df9f890ed)). It then moved into the shared map. Exploration, battle, and flight frames all work through the same queue, and the map keeps drawing while any tile part is hidden. One module does all the hiding and showing ([hiding and showing](../game-map/src/world-real/tile-shown.js), [shader queue](../game-map/src/world-real/tile-weave.js)).
- **Before and after (Mac mini Chrome 1440×900, box buildings within 700m of the focus point 30 seconds after moving):** Hongdae 3,391 → 0, Namsan 718 → 0, Jamsil 1,237 → 0, Gangnam Station 999 → 0, Nowon 2,736 → 0.
- **Check again:** `node --test game-map/src/tile-weave.test.js`. On screen: `node verification/check-explore-move.mjs <local address> <output folder> chrome desktop`.

### Box buildings remain at the edges of the phone map

- **Symptom:** On phones, the middle of the exploration view has real buildings but the top and sides show white boxes.
- **Cause:** To save tab memory, touch devices opened only tiles within 440m of the focus point. Fog covers the rest in battle, but the overhead exploration view has no fog.
- **Fix:** Open tiles within 820m only when exploring from above. The range returns to 440m when deployment starts, and battle unloads tiles beyond 560m ([distances](../game-map/src/world-real/tile-stream.js)).
- **Before and after (WebKit with iPhone 15 settings, box buildings within 700m after moving):** Hongdae 409 → 0, Jamsil 490 → 0, Gangnam Station 30 → 0, Nowon 635 → 0; Namsan had none before or after. In Hongdae, Namsan and Jamsil, open tiles rose from 3, 4 and 2 to 8, 6 and 9, and the amount WebGL holds in Nowon from 372 to 562MB.
- **Memory in battle (same screen, 20 seconds after deploying by way of Hongdae, Jamsil and Nowon):** WebGL held 224 → 224MB of textures and 288 → 317MB of buffers (three runs each, within 1MB of each other). The buffers attached to the scene were 438MB in both, and drawing every mesh once brought both to 396MB. The 29MB is the start tiles, already drawn while exploring. After collection in Chrome the heap was 185 and 188 → 188 and 186MB, and arrays 389 and 391 → 364 and 362MB.
- **Process memory:** Peak tab memory up to 20 seconds of battle was 1,454–1,594 → 1,680–1,725MB, and the peak while moving 1,370–1,560 → 1,572–1,753MB. On the first screen, where WebGL holds exactly the same amount, it still ranged from 1,522 to 1,827MB between runs. A build that called for two more full collections on deployment stayed at 1,716MB, so that change was not kept.
- **Frame drops in battle:** Over 40 seconds of battle p95 was 18 → 18ms with 1 → 3 frames over 50ms, and after redeploying 21 → 21ms with 2 → 2 (one run each, with the Mac idle). With the Mac at load 187 the wider build measured p95 35ms and 42 frames.
- **Check again:** `node --test game-map/src/tile-stream.test.js`. On screen: `node verification/check-explore-move.mjs <local address> <output folder> webkit phone`.

### Sungnyemun loses its stonework pattern and lower eaves when collapsing

- **Symptom:** When Sungnyemun starts to collapse, the stone pattern and lower eaves vanish.
- **Cause:** Only the 12,000 largest of 142,826 triangles of the standing model were kept for cutting; 508m² of 1,971m² of stone face remained.
- **Fix:** Build a collapse model (11,898 triangles) with the same dimensions, stone layout and colors when the tile is built, and cut that ([`e1e8bbdc8`](https://github.com/gelb2/LocationQuest/commit/e1e8bbdc8), [collapse model](../game-map/src/world-real/gate-ruin.js)). Visitors and the name board in front disappear at collapse.
- **Before and after (orthographic comparison):** 1,990m² of stone face, 0.60% of wall and 0.71% of lower eaves missing.
- **Check again:** `node --test game-map/src/battle-gate-ruin.test.js`.

### Tank turrets vanish after moving rigid bodies into a batch

- **Symptom:** The first build that moved rigid bodies into a multi-draw batch lost tank turrets.
- **Cause:** three.js uploads one texture update range within a single row only.
- **Fix:** Give each row its own update range.
- **Outcome:** the batching was reverted. On a Mac main view draws fell from 369 to 327, but on a Galaxy, switching it on and off at random in runs of 30 frames within one battle, 79 pairs differed by 0.10±0.69ms in frame interval ([`b55e360ee`](https://github.com/gelb2/LocationQuest/commit/b55e360ee)). Opening the two builds in turn could not decide it: the same build varied by up to 10fps.
- **Check again:** change values spanning several rows and confirm objects from the second row on move too.

### Long speech bubbles cover the music player, clock and strike buttons on phones

- **Symptom:** On a phone in landscape, long speech bubbles overlap the music player, clock, strike buttons and radio text.
- **Cause:** One page held more text than the screen had room for. The layout check showed a short sample, so it missed the overlap in English and German.
- **Fix:** A line longer than one page breaks at a sentence end, then a comma, then between words. A phone page is 64 characters (116 in English and German), and bubble width and padding follow screen height. The check shows the actual longest page in four languages ([`4495a9f11`](https://github.com/gelb2/LocationQuest/commit/4495a9f11), [paging](../game-map/src/battle/argos/talk.js), [layout check](../verification/battle-layout/entry.js)).
- **Before and after:** 0 overlaps across 720 screens.
- **Check again:** `node --test game-map/src/battle-argos-memories.test.js`, `npm run check:hud`.

### A speech bubble covers the fire button on phones

- **Symptom:** On an iPhone in landscape the tank's speech bubble covers the orange target (fire) button.
- **Cause:** Bubble placement did not avoid the fire button. The overlap check skipped the bubble and fire button pair on the assumption that bubbles pass over buttons.
- **Fix:** The bubble moves left, then up, then below the left log, and narrows that one page when there is no room. A long bubble on a narrow screen sits in the free space below the strike buttons. The overlap check now includes the pair ([`de48ed713`](https://github.com/gelb2/LocationQuest/commit/de48ed713), [`facf145da`](https://github.com/gelb2/LocationQuest/commit/facf145da), [bubble](../game-map/src/battle/argos/talk-bubble.js), [layout check](../verification/check-battle-layout.mjs)).
- **Before and after:** with the pair added, 34 of 720 screens overlapped; after the fix, 0.
- **Check again:** `npm run check:hud`.

### A speech bubble covers the music and clock buttons that appear on touch

- **Symptom:** On a phone, touching the screen brings up the music and clock buttons below the left log, and a speech bubble already on screen covers them.
- **Cause:** Bubble placement did not leave room for buttons that were hidden at the time.
- **Fix:** A bubble shown while the buttons are visible stays below them until it closes ([`2cbbc30f9`](https://github.com/gelb2/LocationQuest/commit/2cbbc30f9)).
- **Before and after:** In 25 seconds of battle at phone size, a bubble was seen 46 times and never overlapped any of the five buttons.
- **Check again:** `node --test game-map/src/battle-argos.test.js`, `npm run check:hud`.

### iOS breaks lines in the middle of numbers

- **Symptom:** In iOS Safari the ticker and speech bubbles break as `4,|500원` and `(|경과`.
- **Cause:** `word-break: keep-all` on iOS also breaks after a comma inside a number and after an opening parenthesis.
- **Fix:** Drop `keep-all` and, with normal wrapping, put `U+2060` between every character inside a word ([`de48ed713`](https://github.com/gelb2/LocationQuest/commit/de48ed713), [word binding](../game-map/src/shared/copy/bind.js)).
- **Before and after:** 0 breaks on a test page in the iOS 27.2 simulator; text width unchanged at 605.7px.
- **Wrong guesses:** putting `U+2060` only into numbers, and `line-break: strict`, had no effect.
- **Check again:** look at line breaks in the iOS simulator; Playwright WebKit on a Mac does not reproduce this. `node --test game-map/src/battle-argos.test.js`.

### Broken walls and trees hide the tank for the first seconds of battle

- **Symptom:** A battle opened at Euljiro 2-ga has the inside of walls covering the screen until 22 to 27 seconds. The next run was shorter.
- **Cause:** `world.update` got page time (`performance.now`) during preparation and time counted from 0 while drawing. The occlusion code treated every time earlier than the previous one as "too early" and skipped, so it froze for as long as it had taken from opening the page to the start of battle.
- **Dropped guesses:** camera shake (0.14m at most, against a 1m threshold for reacquiring). A problem only with the remaining walls of collapsed buildings (intact buildings covered the tank too).
- **Fix:** preparation also passes 0 seconds, and the occlusion history is discarded when time goes backward ([`86536f92e`](https://github.com/gelb2/LocationQuest/commit/86536f92e), [occlusion](../game-map/src/world-real/occlusion.js)). When two places feed time into one function, they need one clock.
- **Before and after:** with the old code the hole drifted from the camera from 2.7m to 83m on the first run (clock offset -9.9s, at 10.8s of game time) and to 39.6m on the second (-5.0s, 5.6s), staying within 2.1m afterwards. After the fix, captures every 0.4s for 30 seconds at the same spot never showed the tank hidden.
- **Check again:** `node --test game-map/src/camera-occlusion.test.js`.

### Roof colors change and collapse stutters

- **Symptom:** After a memory reduction, bright roof colors darken and collapse stalls once.
- **Cause:** Roof color values exceed 1 and were clipped by a normalized 1-byte format. Differing item sizes gave two shaders.
- **Fix:** Store colors over 1 as half float ([`6efa88c74`](https://github.com/gelb2/LocationQuest/commit/6efa88c74)) and match item sizes ([`b50def97a`](https://github.com/gelb2/LocationQuest/commit/b50def97a), [small formats](../game-map/src/world-real/small-attributes.js)).
- **Lesson:** Measure the value range before shrinking a format. Models stored with 1-byte normals also slowed assembly ([tile stutter](#stutter-when-new-tiles-arrive-while-driving)).
- **Check again:** `node --test game-map/src/small-parts.test.js`.

### Lane markings without pavement

- **Symptom:** Lane lines are painted on bare ground.
- **Cause:** A whole road carried a "has record" flag, so sections without pavement data were not filled.
- **Fix:** Fill missing sections with asphalt ([`f8aa0f975`](https://github.com/gelb2/LocationQuest/commit/f8aa0f975), [`1ed0672b1`](https://github.com/gelb2/LocationQuest/commit/1ed0672b1), [road paving](../game-map/src/mapped/road-paving.js)).
- **Before and after:** 1,255 places in 222 tiles filled, 250,928m².
- **Check again:** `node --test game-map/src/road-paving.test.js game-map/src/lane-paving.test.js`.

### Waves and glitter vanish on the Han River at dusk

- **Symptom:** The river looks like a flat mirror in the evening.
- **Cause:** The evening tint applied last covered 94% of reflection, waves and glitter. The wave count had also dropped from four to two to save memory.
- **Fix:** Tint only water color and reflection and add sunlight, flashes and foam afterwards. Restore four wave sizes and coarsen the far water mesh, cutting vertex data from 222.9MiB to 65.2MiB ([`a6805cf37`](https://github.com/gelb2/LocationQuest/commit/a6805cf37), [water](../game-map/src/world-real/water.js)).
- **Check again:** `node --test game-map/src/water-surface.test.js`; view day and dusk side by side.

### Cheonggyecheon looks like a painted blue floor

- **Symptom:** Cheonggyecheon and other Seoul streams have no reflections or shine. The full width is one flat blue with white specks, while the Han River and Gwangju's rivers mirror nearby buildings and glitter. Seen in production v1.0.67 and v1.0.68.
- **Cause:** There were two. The single mirror lies at river height, so streams at other heights only reflected the sky. To remove green and muddy colors, stream depth had been fixed at one value, which erased the difference between bank and middle.
- **First fix** Streams gained reflections and the bed was hidden. In a battle view facing the water, GPU time per frame rose from 4.0 ms to 5.3 ms. Rendering all surroundings every frame took 6.5 ms.
- **What remained in v1.0.71** Depth stayed at or above 94% of its maximum even at the bank, hiding almost all gravel. Parts of Hongjecheon and Tancheon used the Han level because the records classified them as rivers. In Hongjecheon tile `-17_-3`, the surface of `osm/way/880952762` stood at 20.13 m and the mirror at 4.07 m. Stream cells received the same 7 cm lift twice. Cheonggyecheon and Jungnangcheon lost their current because the wide surfaces missed the flow lines stored on the first water record in each tile.
- **Fix** Only the Han uses the Han level in Seoul. Place the mirror on the stream surface and fit the Han depth profile to the distance from the bank to the middle. Show gravel texture and brightness through blue water. Share the recorded flow lines across the separate stream surfaces in each tile. Reuse the reflection when the view, light and surroundings stay the same. Draw waves and glints every frame. [Mirrors on Seoul streams](design/RENDERING-STRATEGY-CANON.en.md)
- **First mistake:** For v1.0.67, photos were checked only for blue water. Shine and waves were not compared side by side with the Han River before the work was reported as finished; the user pointed it out. The first fix with reflections kept 28% of the bed color, which turned the water green again. The first timing run never faced the water and reported only medians, so the mirror appeared to cost nothing.
- **Check again** Compare Cheonggyecheon, the Han and Gyeongancheon at 14:00, 17:20 and 21:00 from the bank and above. Check reflected buildings, glints, gravel near the bank and color in the middle. Run `node --test --test-concurrency=2 game-map/src/{water-surface,mirror-choice,water-mirror,river-sight}.test.js`. Face the water in battle and exploration. Measure mean and 95th percentile GPU time from before the mirror pass to the end of the frame.

### A grid pattern on nearby river water

- **Symptom:** A slanted, fabric-like grid repeats on the water.
- **Cause:** The wave normal texture used 9 waves whose directions and lengths overlapped regularly.
- **Fix:** 54 waves with varied directions and lengths ([`058490e0d`](https://github.com/gelb2/LocationQuest/commit/058490e0d), [normal texture](../game-map/src/world-real/water-normal.js)).
- **Check again:** look at 30m of water from a low view for repeats.

### The whole river turns flat while driving

- **Symptom:** After passing one water tile, all rivers are mirror-flat.
- **Cause:** A departing tile disposed the wave texture everyone shares; the disposed texture then failed to upload at 0×0.
- **Fix:** Own the shared texture apart from tiles ([`86a712454`](https://github.com/gelb2/LocationQuest/commit/86a712454)).
- **Check again:** `node --test game-map/src/water-surface.test.js`.

### Hillside streams float in the air

- **Symptom:** The water surface of streams on hillsides hangs above the ground, by up to 56m in Seoul and 108m in Gwangju (up to v1.0.60).
- **Cause:** The lower limit of the stream surface was the single water level stored for each map tile (`waterY`). On tiles with hillsides that value is higher than the valley floor.
- **Fix:** The stream surface follows the ground beneath it. Within 60m of a large river it blends into the river surface ([`5e2e47622`](https://github.com/gelb2/LocationQuest/commit/5e2e47622), [water levels](../game-map/src/mapped/water-level.js)).
- **Before and after (all tiles of both cities, computed on a 4m grid):** Streams more than 1.5m above the bed went from 239,680㎡ on 40 tiles to 256㎡ on 2 tiles in Seoul, and from 92,144㎡ on 27 tiles to 0㎡ in Gwangju.
- **Check again:** `node --test game-map/src/brook-level.test.js`.

### River parks and islands are covered by the Han River

- **Symptom:** Yeouido Hangang Park is drawn as river. Road edge lines and rows of trees float on the water, and bridge ends look cut off in it. Bamseom, Nodeulseom, Seonyudo and Nanji were under water too. Production v1.0.62 shows the same.
- **How it was isolated:** Three candidates were checked one by one. The ground at the east end of Yeouido is 5.3 to 10.0m high, above the water at 4.0m, so the ground was not too low, and the ground tiles were present. That left the extent of the water. Of the 3,805ha of water in 99 Han River tiles, OpenStreetMap records 360ha as land.
- **Cause:** The Seoul city river outline, which covers everything between the embankments, became the water. The two OpenStreetMap records of the Han River that should have corrected it were missing some lines within the downloaded area, and the tile builder dropped any record with a missing line, whole and without a word.
- **Fix:** Places that OpenStreetMap records as land, and that satellite data (ESA WorldCover 2021) also shows as more than half land, are taken out of the water, and the paths and greenery the water had cut away are restored. The build now stops if it would drop a record of wide water ([`6241cc461`](https://github.com/gelb2/LocationQuest/commit/6241cc461), [`8494f8c65`](https://github.com/gelb2/LocationQuest/commit/8494f8c65)). As of 2026-12-25 this is not in production.
- **Wrong while fixing:** three things.
  - Adding the restored riverside paths to the tank's road network made Gangnam to Itaewon 454m longer. The new network also brought back a 217m straight line joining the two ends of a curved deck at the Saetgang bridge west of Yeouido. Comparing only the distances of 11 long legs missed it; the tank fell in an 18-leg simulated drive. The restored paths are now only drawn, and the road network file stays as it was ([`202ef1fb9`](https://github.com/gelb2/LocationQuest/commit/202ef1fb9)).
  - Only 73 test files were run before handing over, and two tests failed in the full run. With less water, 64 decks had dropped out of the list of unbreakable ones ([`308aaaa56`](https://github.com/gelb2/LocationQuest/commit/308aaaa56)).
  - Three bridges in tiles with no river left disappeared from the distant view ([`d641d6010`](https://github.com/gelb2/LocationQuest/commit/d641d6010)).
- **Before and after:** 348ha of land came back in 79 tiles, and the Han River went from 3,804.8ha to 3,456.8ha. Before and after pictures were compared in headless Chrome for Yeouido, Nodeulseom, Seonyudo, Bamseom, Nanji, Banpo, Gayang, the Gimpo side and Godeok. The other tiles, the three bridges put back in the distant view, and real devices were not checked in pictures.
- **Remaining:** A white line shows along tile borders. The cause is being looked for.
- **Check again:** `node --test game-map/src/bridges.test.js game-map/src/battle-argos-navigation.test.js`. After rebuilding the road network, run the 18-leg simulated drive as well as comparing distances.

### Lanes on bridge decks are painted twice

- **Symptom:** Deck lanes appear in two overlapping sets, and some lanes run across the deck. Of the 58.2km of stretches on decks that get lanes in Seoul, 12.1km on 45 decks overlapped or were misaligned. On the ground, lanes and speed humps run up onto footways.
- **Cause:** Deck lanes are painted by measuring the deck width for each road in the road data. When two carriageways in opposite directions share one deck, the same width was measured twice and the lanes were painted twice. Roads crossing under a deck also became lanes on it.
- **Fix:** Keep the longest stretch first, and drop any part that lies again within the width of a kept stretch or is more than 30 degrees off it. Lanes and speed humps are cut inside footways ([`08f8d62cb`](https://github.com/gelb2/LocationQuest/commit/08f8d62cb)). As of 2026-12-25 this is not in production.
- **Wrong at first:** This fix also removed lanes from decks that had nothing to replace them. Comparing 398 decks with carriageways at least 6m wide before and after, 1,640m was left bare, and 9 decks lost more than 12m: Noryang Bridge 1,220m, Seongsan Bridge 164m, Dongjak Bridge 164m, Hannam Bridge 36m, and 12 to 16m on each of the other three. North of Seongsan Bridge, a long narrow side branch had removed a short wide carriageway. Narrow branches now come later, and stretches that curve are no longer cut in the middle ([`ae03fd04f`](https://github.com/gelb2/LocationQuest/commit/ae03fd04f)).
- **Before and after:** In the Gangnam Station tile, paint on footways went from 142㎡ to 5㎡. Hannam and Dongjak bridges were compared in pictures before and after the first fix. On Hannam Bridge two center lines and misaligned dashes became one set, and on Dongjak Bridge overlapping dashes became one set. After the second fix, the data shows the main carriageways of Seongsan and Walkerhill bridges are kept. There are no pictures after it.
- **Remaining:** A new count of all of Seoul, on the data of the bundle with the second fix, finds 1,512m still bare, 1,220m of it on Noryang Bridge.
- **Check again:** `node --test game-map/src/road-paint.test.js`. When removing overlaps, count per deck not only the length removed but also the length left with nothing in its place.

### After using the neighborhood list, the tank shows as a glow and thin lines

- **Symptom:** Tapping the neighborhood list while exploring and then deploying draws the tank as a glow and thin lines (up to v1.0.59).
- **Cause:** The control panel code from the original tank prototype searched the whole page for `data-view` buttons and attached its "view materials" action. The map's neighborhood list also uses `data-view`, so every tap switched the tank to debug wireframe materials.
- **Fix:** Prototype buttons are looked up only inside the prototype panel ([`59870a0e3`](https://github.com/gelb2/LocationQuest/commit/59870a0e3), [panel buttons](../game-mode/src/ui/original-keys.js)). A test rejects prototype code that searches the whole page for `data-*` buttons.
- **Check again:** `node --test game-map/src/battle-original-keys.test.js`. On screen, tap the neighborhood list once, deploy, and look at the tank.

### Text on the exploration screen shrinks once the battle is prepared

- **Symptom:** When battle preparation finishes during exploration, neighborhood names shrink from 28.8px to 11.5px and change typeface (v1.0.11 to v1.0.60). Releasing a mouse button also changes the map cursor.
- **Cause:** The CSS of the original tank prototype, read while preparing the battle, had rules on bare element names such as `button` and `body`, so they also applied to the buttons and text of the exploration screen ([`e257c605d`](https://github.com/gelb2/LocationQuest/commit/e257c605d)). The cursor changed because the prototype's pointer handler took every `pointerup` in the window even when no battle was on screen.
- **Fix:** Those CSS rules apply only on the prototype page, in battle, on the operation map and in the armory ([`1380ba18e`](https://github.com/gelb2/LocationQuest/commit/1380ba18e), [prototype CSS](../game-mode/style.css)). The pointer handler leaves the cursor alone during exploration ([`766629a43`](https://github.com/gelb2/LocationQuest/commit/766629a43), [pointer input](../game-mode/src/input/pointer.js)).
- **Check again:** `node --test game-map/src/shared-page.test.js`.

### Namsan loses its building models when you arrive from another neighborhood

- **Symptom:** When you move to Namsan from the first screen or another neighborhood, the dedicated models of the exhibits, the cable car station, Huam Church and the Hoehyeon Sports Center are missing, and so are the park flower beds. A nine-story box building with windows stands in place of Huam Church (up to v1.0.60).
- **Cause:** The neighborhood the map was opened in decided whether Namsan's height corrections and dedicated models were used. The first screen opens in Yongsan, and moving to another neighborhood does not reopen the map.
- **Fix:** Each tile decides by its distance from the summit tower. Tiles within 3,000m use Namsan's corrections and models no matter where the map was opened ([`b39deb113`](https://github.com/gelb2/LocationQuest/commit/b39deb113), [building construction](../game-map/src/world-real/buildings.js)).
- **Before and after (map opened in Hongdae, then moved to Namsan):** Of 11 loaded tiles, 0 were treated as Namsan before and all 11 after.
- **Check again:** `node --test game-map/src/namsan-move.test.js`.

### Every car stands still while exploring

- **Symptom:** No car on the road moves while exploring. It happens on a map where the battle has been prepared (v1.0.22 to v1.0.59). From v1.0.58 every device prepares the battle during the first load, so it also happened on the first exploration.
- **Cause:** Once the battle is prepared, cars ask the battle's drivers for their positions, and those advance only on battle frames.
- **Fix:** Cars follow the clock while exploring, and the battle's drivers take over from the visible positions on deployment ([`278aab882`](https://github.com/gelb2/LocationQuest/commit/278aab882), [car routes](../game-map/src/world-real/traffic.js)).
- **Before the fix (Node, two roads, 24 cars):** With the battle prepared, 0 cars moved in 60 seconds of exploring. Before preparation, all 24 moved within 2 seconds.
- **Check again:** `node --test game-map/src/mode-leftovers.test.js`.

### Cars passing under a bridge jump up to the deck

- **Symptom:** Cars and the mission guide line on a road under a bridge jump up to the deck and come back down (up to v1.0.60).
- **Cause:** Each point of a road took the height of the first deck above it. Roads crossing the bridge and roads passing under it were not told apart.
- **Fix:** The whole road is considered and the surface with the smallest height jumps is chosen: the ground when passing under, the deck when crossing ([`e1172455e`](https://github.com/gelb2/LocationQuest/commit/e1172455e), [road height](../game-map/src/mapped/road-height.js)).
- **Before and after (672 car routes in Seoul, computed):** Jumps of more than 2.5m went from 65 (17.1m at most) to 31 (7.9m at most). The remaining ones are steep ground and steps at deck ends.
- **Check again:** `node --test game-map/src/drives.test.js`.

### Escort tanks and shells stay frozen on the map after leaving battle

- **Symptom:** Back in exploration, escort tanks, shells and debris in flight, and collapsing floors stand frozen in their last pose (up to v1.0.59).
- **Cause:** The list of things to hide on leaving did not include escort tanks or the shell and debris batches. Those are switched off only on battle frames.
- **Fix:** Leaving switches off escort tanks, shells and debris, and finishes lowering any collapsing building, bridge or tree. Surviving escort tanks keep their number and health on redeployment ([`278aab882`](https://github.com/gelb2/LocationQuest/commit/278aab882), [entering and leaving battle](../game-map/src/battle/index.js)).
- **Check again:** `node --test game-map/src/mode-leftovers.test.js game-map/src/battle-session.test.js`.

### The ring and light column of a chosen place appear in battle

- **Symptom:** After choosing a place and deploying, a ring and a column of light stand there in battle (v1.0.30 to v1.0.59).
- **Cause:** The function that draws the marker takes "whether to hide it". Battle passed false, meaning "do not show", and that turned the marker on.
- **Fix:** The marker is off in battle and on the first screen ([`6f5d207d2`](https://github.com/gelb2/LocationQuest/commit/6f5d207d2), [place marker](../game-map/src/world-real/beacon.js)).
- **Check again:** `node --test game-map/src/mode-leftovers.test.js`.

### The Han River and the ground change brightness abruptly in the evening

- **Symptom:** With the clock running, the Han River turns to sunset color at once at 18:43 and to night color at once at 19:41. Right after sunset, the darkening ground brightens again before going dark (up to v1.0.59).
- **Cause:** The river's sunset strength was computed only while the time of day was named "dusk", and it was not zero when the name changed. On the ground, the fading sunlight was added to the sky light at full strength. A low sun gives flat ground only 17% of its strength, while sky light arrives in full.
- **Fix:** Sunset depends only on the height of the sun ([`0f4dff150`](https://github.com/gelb2/LocationQuest/commit/0f4dff150)). Sky light gains only as much as keeps the ground moving in one direction toward night ([`ddc121815`](https://github.com/gelb2/LocationQuest/commit/ddc121815), [light by time of day](../game-map/src/lighting.js)).
- **Before and after (Seoul, 13 August, computed with the light functions):** Before, the river's sunset strength went from 0 at 18:42 to 0.97 at 18:43, and shaded ground from 0.91 at 19:35 to 1.77 at 19:45 to 1.19 at 19:55. After, sunset strength differs by at most 0.05 between neighboring minutes across all 1,440 minutes of six days in the year.
- **Check again:** `node --test game-map/src/light-steps.test.js`.

### Removing unsupported bridges shows a sky-blue hole in a stream

- **Symptom:** Removing bridges that no data confirms exposed a sky-blue hole in a stream in Samseong-dong.
- **Wrong judgment:** it was taken for water without ripples, and the water data was looked at first.
- **How it was told apart:** hiding the objects on screen one at a time left the color of that spot unchanged, which showed that nothing was drawn there.
- **Cause:** a rule added on 2026-12-21 while joining the Han River surface (match the water height on a tile edge to the line between its two corners) was also applied to brooks. Water rose or sank at the edges of 519 of the 762 Seoul tiles, by up to 225m.
- **Fix:** use the rule only for rivers that run continuously across the city. A brook keeps its own height, and the gap to its neighbor is covered by a water curtain ([`b64501c65`](https://github.com/gelb2/LocationQuest/commit/b64501c65), [water geometry](../game-map/src/world-real/water-mesh.js)). The river geometry is byte-identical for all 169 in Seoul and 70 in Gwangju. Included in v1.0.68.
- **Check again:** `node --test game-map/src/water-surface.test.js`.

### Lines with yellow dots float above the water of Hongje Stream

- **Symptom:** Two lines with yellow dots float above the water of Hongje Stream. They were not visible in production.
- **Cause:** median lines on bridges come without a height, so they stood at the ground of that spot, which is the riverbed (27.8km in Seoul). Lowering the water to its own height exposed what had been under it.
- **Fix:** do not build guardrails on stretches over water ([`cc75e2d6e`](https://github.com/gelb2/LocationQuest/commit/cc75e2d6e), [road edges](../game-map/src/world-real/roads.js)). Included in v1.0.68.
- **What remains:** building them at deck height is for the next release batch.
- **Check again:** `node --test game-map/src/water-falls.test.js`.

### Windows of dedicated building models are lit on a winter day

- **Symptom:** A few windows on the dedicated building models around Yongsan Station glow cream in broad daylight. In production they were off.
- **Wrong judgment:** the two pictures were taken 45 minutes apart, so the sun height was blamed. Taken again at the same time of day, only the new build had them lit.
- **Cause:** while fixing windows of dedicated models that did not light at night, the value used for signs (`indoors`) was put in. That value is 0.55 even on a day with little sun. The test had checked only summer daylight.
- **Fix:** use the same value as ordinary building windows (`glow`), and test with low-sun daylight as well ([`cc75e2d6e`](https://github.com/gelb2/LocationQuest/commit/cc75e2d6e), [building assembly](../game-map/src/world-real/tile-buildings.js)). Included in v1.0.68.
- **Check again:** `node --test game-map/src/tile-buildings.test.js`. Take before and after pictures at the same time of day, and if they differ, read the material values of both builds and compare.

### Reopening a heavily destroyed battle drops the frames of nearby ruins

- **Symptom:** After closing and reopening a battle with 1,496 collapsed buildings, only 2 of the 116 ruins within 150m of the tank still had their columns and beams complete. Battles with 3 and 20 collapsed buildings were normal.
- **Cause:** the caps of the rubble batches were set as shares per material, and the share for concrete frames was 2,432. A small house uses about eight columns and beams, so 444 sites need 4,000. Overflowing pieces overwrote the earliest slots, which held the frames of the nearby houses.
- **Fix:** set the cap of every settled batch to the total across sites (128 sites × 150) ([`cc75e2d6e`](https://github.com/gelb2/LocationQuest/commit/cc75e2d6e), [rubble](../game-map/src/battle/ruin-rubble.js)). The spare buffers were already built to take that number, so GPU memory does not grow. Included in v1.0.68.
- **Check again:** `node --test game-map/src/battle-ruin-finish.test.js`. Test a total split into per-kind caps with a case that piles into one kind.

### Merging stops with an error when two tiles are built in turns

- **Symptom:** `Cannot read properties of undefined (reading 'next')` appeared once while photographing Yongsan. Opening the same place again did not repeat it.
- **Cause:** Merging buildings pauses every few milliseconds. During a pause, the merge of another tile wrote its own values into working arrays of the same name. When the first merge resumed, the 64m cell numbers and distance levels of its triangles belonged to the other tile. The mixed distance levels also existed in v1.0.72 and passed without an error. Pausing during the cell split as well turned it into an error.
- **Fix:** Each merge borrows its own set of working arrays and returns it when it finishes or is abandoned. Only as many sets exist as merges overlap. (cf6029f9b)
- **Check again:** `node --test game-map/src/part-spans.test.js` runs two merges one step at a time in turns and compares them with separate runs.

### Walls of a large building cut over several frames vanish and only its top floats

- **Symptom:** In a pre-release build, destroying the Grand Peace Palace made its lower walls disappear at once on the fifth frame. From the sixth frame only the two tower tops hung in the air. It never reached production.
- **When it appeared:** After large buildings were changed to be cut over six frames instead of one. In the same build, cutting in a single frame kept the walls intact.
- **Wrong lead:** Floors stay hidden while they are being cut, and their walls were reclaimed first when the slots for cut pieces ran short. This was taken as the cause and fixed (148283396). The piece and triangle counts of every floor became complete, but the walls still vanished on screen.
- **Cause:** Floors were hidden while pieces were attached to them. A cut piece turns itself on or off to match its floor each time the scene is walked (`cut.js`). A piece attached to a hidden floor turns off on the first walk. The battle's walk (`shown.js`) skips children that are off, so showing the floor later never turned the piece back on. Only the top floors, attached on the last frame and never hidden, stayed visible.
- **Why the test missed it:** The added test counted only the triangles and bounding boxes of the attached pieces, and it updated each piece directly before counting, which turned the hidden ones back on. The drop of the longest frame from 17-19ms to 6-8ms was also measured while the walls were not visible.
- **What was done:** Cutting over several frames was removed entirely (d24e283f9, e87a1cd76, 576d74eb9, b6d4355f0, 148283396). Since then a worker [cuts large buildings ahead of time](design/BATTLE-CANON.en.md#large-buildings-are-cut-in-advance), and the page attaches all pieces to visible floors in one frame.
- **Check again:** After changing how buildings are cut, destroy the Grand Peace Palace (37.598697, 127.052749), capture ten frames from the hit, and look at whether every floor still shows its walls. `node --test game-map/src/battle-cut-ahead.test.js` counts the triangles drawn on each floor after the same walk the game uses.

### Deck lanes have 3m gaps, and the lane test fails on the day another fix rebakes them

- **Symptom:** Rebaking the deck lanes to match the streams made the lane test fail. The stream fix had not touched lanes.
- **Cause:** on the evening of 2026-12-25 `deck-roads.mjs` was changed to cut a lane line where the width changes sharply, but it restarted from the next point after the cut, leaving a 3m gap at each spot. The data was not rebaked then, so production data was still the output of the earlier tool, and the problem showed on the first day of a new bake.
- **Fix:** restart from the end point of the previous line after a cut ([`e756e2d4b`](https://github.com/gelb2/LocationQuest/commit/e756e2d4b), [deck lane baking](../game-map/tools/geography/deck-roads.mjs)). Included in v1.0.68.
- **Before and after:** gaps numbered 75 in the production data before rebaking, 189 in the newly baked data, and 49 after the fix.
- **Check again:** `node --test game-map/src/deck-roads.test.js`. A commit that changes a baking tool includes the data rebaked with that tool.

### Stations and toll gates that stand over a road are missing

- **Symptom:** Stations, public offices and toll gates that span a road do not appear on the map. The Ttukseom "Jabeolle" building also loses its dedicated model.
- **Cause:** A battle rule that removes buildings overlapping the tank's roads removed 54 buildings across the whole Seoul map. The Jabeolle record was also missing.
- **Fix:** Structures over a road are raised 5m on columns so traffic passes underneath. Only underground shopping arcades are not drawn ([`5140bc476`](https://github.com/gelb2/LocationQuest/commit/5140bc476), [canon](design/TERRAIN-DATA-CANON.en.md)). Included in v1.0.67.
- **Check again:** After changing a rule that drops buildings, list the count and names of the dropped buildings across all of Seoul (`node verification/check-seoul-inventory.mjs`).

### On phones, ground and buildings are missing beyond the nearby tiles

- **Symptom:** In phone battle and ground-level exploration there is no ground or buildings from 440m to the draw limit (800m) (from v1.0.60).
- **Cause:** It surfaced after [the far ground kept being drawn](#distant-ground-and-boxes-keep-being-drawn-after-every-nearby-building-is-up) was fixed. The far ground and building boxes were switched on by the tile fetch distance (440m), so once the nearby tiles were up nothing was left beyond them. Until then the faulty switch had drawn them all the time and hidden the gap.
- **Fix:** They are switched on whenever a place inside the draw limit has no standing tile. At ground level the boxes are picked more than 240m past the draw limit so the front does not empty before the next pick ([`e6462b949`](https://github.com/gelb2/LocationQuest/commit/e6462b949)). Included in v1.0.67. From the same release, phone battle draws the far ground only when the fetch distance is not filled.
- **Before and after (computed at 4,000 places in Seoul):** Places with a gap inside the city went from 81.3% to 0%.
- **Check again:** `node --test game-map/src/far-shown.test.js`. When changing the switch, check the band between the fetch distance and the draw limit separately.

### On a loop lane the side opposite the unpaved stretch is painted

- **Symptom:** On a back street that returns to its start, the unpaved stretch stays empty and a band is painted on the other side. Baking 710 Seoul tiles left 69 places, 2.6km, empty. It came from the new back-street tool and is not in production.
- **Cause:** The piece was cut by the distances of its two ends measured from the loop's start point. When the empty stretch touches or crosses the start, the span between the two distances is the other side of the loop.
- **Fix:** If the cut piece is longer than the empty stretch, the empty stretch itself is used ([`b103c7509`](https://github.com/gelb2/LocationQuest/commit/b103c7509), tool `game-map/tools/geography/lane_lines.py`).
- **Check again:** `python3 -m unittest game-map/tools/geography/test_lane_lines.py`. Test tools that cut by distance along a line with a closed line.

### Rebaking the back streets breaks the paint into pieces at forks and bends

- **Symptom:** In a Seongsu-dong alley (37.54878, 127.05259) the paint stops at every fork and small pieces are scattered around. Across Seoul the pieces smaller than 80㎡ rose from 1,815 to 8,464. It came from the new back-street tool and is not in production.
- **Cause:** Paint was laid only where pavement was missing, so a short paved stretch on the same street stayed as a gap between two painted ones. Scraps left after cutting out the houses were painted as well.
- **Why it was nearly missed:** The checks counted the unpainted length and the paint on houses, not the number of pieces. It showed up in street photos of the new build.
- **Fix:** When two painted stretches of one street are less than 24m apart and the pavement between them covers less than 90% of the painted width, the gap is painted too. Gaps up to 1.5m are closed, and scraps under 20㎡ that no street line crosses are not painted ([`ba3e2c09e`](https://github.com/gelb2/LocationQuest/commit/ba3e2c09e), [canon](design/TERRAIN-DATA-CANON.en.md)).
- **Before and after:** Pieces smaller than 80㎡ went from 8,464 to 5,348. The street lines, the houses under paint (638) and the places without paint (32) did not change.
- **Check again:** `python3 -m unittest game-map/tools/geography/test_lane_lines.py`. When changing a paint rule, count the pieces along with the unpainted length.

### The yellow center line on Hannam Bridge jumps sideways

- **Symptom:** On Hannam Bridge (37.5262, 127.0135) the yellow center line shifts about one lane sideways at one spot. Above it there is one line, below it two.
- **Cause:** The boundary between the two directions on the deck was split by lane count, and the slip roads beside the deck were counted as lanes.
- **Fix:** When both sides have a through road, slip roads are not counted ([`ecb98b1bb`](https://github.com/gelb2/LocationQuest/commit/ecb98b1bb), [deck lanes](../game-map/src/mapped/deck-roads.js)).
- **Check again:** `node --test game-map/src/deck-roads.test.js`. It measures the center line's sideways position every 5m over the 370m where the slip roads join. It fails until the lane data is rebaked.

### Long weapon names spill out of the per-turret list in the command menu

- **Symptom:** At iPad size the 20mm quad anti-aircraft gun's name and the "both" label wrap onto two lines and the mount name leaves its cell. In German it wraps on phones too.
- **Cause:** The list width was fixed at 224px.
- **Why it was nearly missed:** The layout check opened only the first screen of the command menu, never the per-turret list, so it passed with zero findings in this state.
- **Fix:** The list width follows the longest name and the text stays on one line. On phones the status text below is hidden while the menu is open ([`0deb224b3`](https://github.com/gelb2/LocationQuest/commit/0deb224b3), [canon](design/BATTLE-CANON.en.md)).
- **Before and after:** A list state with the longest-named weapons mounted was added to the layout check. The old layout fails on all four screens, and the fixed one passes at every size in four languages.
- **Check again:** `node verification/check-battle-layout.mjs`. When a screen is added to a menu, add the opened screen to the check and confirm it fails on the old layout.

### Walls of fallen buildings are a different color from the standing walls

- **Symptom:** When a building falls, the walls and wall pieces in the rubble change to a different color from the outer wall that stood there. An ivory stucco apartment house at Gangnam Station fell as red brick.
- **How it was isolated:** In the middle 3×3 tiles of Gangnam Station, Euljiro, Nowon and Hongdae, the standing and fallen wall colors of 44,020 buildings with an outer wall finish setting were compared. 31,556 of them (72%) fell in a visibly different color (ΔE over 10).
- **Wrong while counting:** The first report said 29,993 of 41,650. That count had left out two packed tiles in Nowon and was corrected. The commit message still has the earlier values.
- **Cause:** Standing walls use the finish in the building settings, while rubble used an old palette of 12 chosen by use and year.
- **Fix:** Rubble walls choose their material with the same function as standing walls and carry over the finish, color and windows. Wall pieces use whichever of the 12 palette entries is closest to the wall in color and pattern ([`37494409c`](https://github.com/gelb2/LocationQuest/commit/37494409c)). Draw calls are unchanged, and the piece buffer grew from 65.8MB to 67.5MB. Included in v1.0.68.
- **Before and after:** average color difference of the wall pieces.

  | Neighborhood | Buildings that fell visibly different | Average difference (ΔE) |
  | --- | --- | --- |
  | Gangnam Station | 6,893 of 9,750 | 24.1 → 4.5 |
  | Euljiro | 9,271 of 12,112 | 24.7 → 4.7 |
  | Nowon | 3,571 of 5,605 | 21.5 → 4.3 |
  | Hongdae | 11,821 of 16,553 | 24.4 → 4.6 |
- **Check again:** `node --test game-map/src/battle-ruin-finish.test.js`. When counting buildings, first match the number of tiles to be sure the packed ones were read too.

### Parallel stripes cover the river when seen from high above

- **Symptom:** Looking down at the Han River from 900 m in exploration, parallel bands cover the whole river.
- **Cause:** The streaks of the current come from one picture that repeats every 71 m, smeared 48 m along the flow. The brightness left after the smearing falls in the same place every 71 m and scales the water by 0.62 to 1.42, so from far away it forms bands across the river.
- **Fix:** The streaks fade from an eye height of 180 m and keep one fifth of their strength at 600 m. Water seen from low down is unchanged ([`82d9ae95f`](https://github.com/gelb2/LocationQuest/commit/82d9ae95f)).
- **How to check:** Photograph the Han River at 37.5390,126.9200 and Gyeongancheon in Gwangju at 37.40913,127.26327 from 60 m, 300 m and 900 m, before and after.

### A stream floats above the river or the land next to it

- **Symptom:** The water at the mouth of Dorimcheon sits 4.59 m above Anyangcheon, and brooks in valleys at the edge of Seoul float 36 to 53 m above the ground.
- **Cause:** The unnamed water at the mouth (OpenStreetMap way 314992659) was classed as a lake and took a lake level of 9.39 m. The brooks joined only the heights at the corners of their banks, so they crossed the deep valley between two corners like a bridge.
- **Fix:** Water at a mouth takes the level of the river it meets and returns to its own level over 120 m ([`98e68d0a2`](https://github.com/gelb2/LocationQuest/commit/98e68d0a2)). A brook measures its level at every vertex ([`ba706e570`](https://github.com/gelb2/LocationQuest/commit/ba706e570)).
- **How to check:** `node --test game-map/src/water-mouths.test.js game-map/src/brook-level.test.js`

### A ditch between roads shows a cliff of soil instead of water

- **Symptom:** The ditch beside Olympic-daero in Cheonho 2-dong shows only soil walls 2 to 3 m high and no water. The ditches in Jamsil 6-dong also hold their water deep down.
- **Cause:** No wall is built where the records show none, but the water was still set 2.1 m down as if a wall stood there.
- **Fix:** The water of a Seoul brook far from any recorded wall lies 0.7 m below its bank. The brooks of Gwangju are unchanged ([`9dbc71c04`](https://github.com/gelb2/LocationQuest/commit/9dbc71c04)).
- **How to check:** `node --test game-map/src/water-walls.test.js`

### White stones lie in several rows on a riverside lawn

- **Symptom:** White stones lie in parallel rows on the grass of the Anyangcheon floodplain.
- **Cause:** Stones are placed along embankment and revetment lines. After the floodplain was taken out of the water, the embankment lines of the old shore stayed on the grass and kept their stones. In tile -22_4, 4,798 of 6,432 stone positions were more than 6 m from water.
- **Fix:** Embankment and revetment stones in Seoul are placed only within 6 m of water. One frame at this spot went from 896,000 to 736,000 triangles ([`9f59a92ef`](https://github.com/gelb2/LocationQuest/commit/9f59a92ef)).
- **How to check:** `node --test game-map/src/water-walls.test.js`

### Sky or a white line shows through the water at a tile border

- **Symptom:** A thin straight white line crosses the wide water at Toechon in Gwangju, and a sky-blue gap shows at the end of the bank of the stream in Samseong-dong.
- **Cause:** The same water was classed differently in each tile, so its level differed at the border: 23.75 m and 24.5 m at Toechon, up to 1.5 m in Samseong-dong. What lies behind showed through the gap.
- **Fix:** A river that continues past the border also drops a face down at the border ([`3f1d8fec8`](https://github.com/gelb2/LocationQuest/commit/3f1d8fec8)), and a bank that ends at a border has its cross-section closed ([`aa285a46b`](https://github.com/gelb2/LocationQuest/commit/aa285a46b)). The levels of the two tiles are matched by the table of shared levels ([`3522bf7f1`](https://github.com/gelb2/LocationQuest/commit/3522bf7f1)).
- **How to check:** `node --test game-map/src/water-surface.test.js game-map/src/water-falls.test.js game-map/src/water-seams.test.js`. After rebuilding tiles, run `node game-map/tools/geography/water-seams.mjs --check`

### From high above, white dots run along the tile borders on the Han River

- **Symptom:** Looking down on the Han River at 37.5390,126.9200 from 900 m, white dots line up where the tile changes.
- **Cause:** The ground of a tile hangs a 30 m wall from its sides. The ground inside the river lies at 5.00 m and the water at 4.07 m, so the top 0.93 m of the wall stands above the water. The ground shader drops ground inside water only above the surface, and it decides once per pixel. From 900 m one pixel holds 5.5 m of wall. A pixel kept for what lies below the surface therefore writes the wall's color into one of its four samples above the water.
- **What it was not:** Moving the foot of the water curtain 1 m out toward the neighbouring tile ([`bfaeacd16`](https://github.com/gelb2/LocationQuest/commit/bfaeacd16)) left the number of dots unchanged, so it was taken back. Moving the camera's near plane from 0.8 m to 40 m, which makes depth steps finer, changed nothing either.
- **Fix:** Where both ends of a wall lie in water, the wall starts more than 3 m below the surface ([ground mesh](../game-map/src/world-real/terrain-mesh.js)). The dots went from 70 to 10 on the eastern side and from 77 to 7 on the northern side. What remains equals the sparkle of the water 20 pixels away from the side (2 to 27).
- **How to check:** `node --test game-map/src/terrain-mesh.test.js`

### The water of Jungnangcheon and Tancheon floats above the floodplain and the ground

- **Symptom:** Jungnangcheon stands 24.5 m above the ground in tile -4_-3 and 4.6 m in -5_-4, and Tancheon stands 3.7 to 5.8 m above its bed in six tiles.
- **Cause:** Two faults met on Jungnangcheon. The level of a tile is blended with its neighbours, and the levels of a hilltop reservoir (99.41 m) and Seondongho pond (47.76 m) were blended in as well. The height along a tile side came from a line that ran to corners the river never reaches. On Tancheon the water area covered everything between the levees, so the level, which is measured on the ground at the water's edge, followed the levee tops.
- **Fix:** The level of a tile with no river around it is not blended into rivers ([`3748091bd`](https://github.com/gelb2/LocationQuest/commit/3748091bd)). The floodplain of Tancheon, 106.8 ha, is taken out of the water area ([`4110191e4`](https://github.com/gelb2/LocationQuest/commit/4110191e4)).
- **How to check:** `node --test game-map/src/river-field.test.js game-map/src/tancheon-water.test.js`

### World Cup Bridge has no pylon or lanes, and railings on large bridges are broken

- **Symptom:** World Cup Bridge (37.555851, 126.885491) shows only a bare deck. The pylon, cables and median are missing and 188m of the northbound lanes are empty. On other Han River bridges the railings stop and start and piers stand on one side only.
- **Cause:** No code drew the pylon and cables. The source data places the northbound road in the gap between two decks, so its lanes found no deck to lie on. Railings dropped every edge shorter than 18% of the longest one, and piers followed only the single longest edge. Deck outlines are cut into short edges, so railings covered 40% of the outline.
- **Fix:** Connected edges count as one line for railings and piers. The World Cup Bridge pylon, its 22 cables, the median and three lanes each way use figures published by the city of Seoul and positions measured on aerial photos ([`da90ff018`](https://github.com/gelb2/LocationQuest/commit/da90ff018), [bridge list](../game-map/src/world-real/han-bridges.json)).
- **Found along the way:** Beyond 300m the sidewalks and the median disappeared. Only the deck was drawn with its depth pulled toward the camera, which covered the sidewalk 0.17m above it. The sidewalk is now pulled by the same amount ([`ec3bbc920`](https://github.com/gelb2/LocationQuest/commit/ec3bbc920)).
- **Before and after:** Railings on 52 Han River decks went from 59.5km to 90.0km, and pier rows from 589 to 774. Seen from the World Cup deck, triangles went from 400,000 to 470,000 and draw calls from 353 to 288.
- **Check again:** `node --test game-map/src/han-bridges.test.js`.

### Walking tours go around demolished buildings after a rebake

- **Symptom:** In the batch that removed demolished buildings and added new ones, ten of the eleven walking tours no longer match the buildings on the map. Every check on the road and building data passed.
- **Cause:** Walking paths are precomputed from buildings and roads. The rebake script left out the tool that makes them (`courses/build.mjs`). One item in the full test run, which compares stored paths with freshly computed ones, caught it before release.
- **Fix:** The tour paths and the Namsan park maps were computed again ([`738413e0d`](https://github.com/gelb2/LocationQuest/commit/738413e0d)). The [canon](design/TERRAIN-DATA-CANON.en.md) now lists the six outputs derived from buildings and roads and the order to rebuild them ([`4c280e332`](https://github.com/gelb2/LocationQuest/commit/4c280e332)).
- **Check again:** `node --test game-map/src/explore-courses-paths.test.js`. After changing tile data, run the whole order in the canon.

### No place marks in a neighborhood full of events

- **Symptom:** A map opened at Gwanghwamun shows event marks only, with no museums or palaces. In Sillim-dong both appear.
- **Cause:** Events and places shared one limit of 60, and events came first. Events within 3km of Gwanghwamun filled all 60.
- **Fix:** Events and places have separate limits of 40 each. Events at the same spot share one mark, and so do places ([`223c0d3ca`](https://github.com/gelb2/LocationQuest/commit/223c0d3ca), [mark selection](../game-map/src/explore/events/marks.js)).
- **Found along the way:** Gyeongbokgung and Changdeokgung, already marked as places of the district, appeared twice. The two sources put them 385m and 529m apart, past the 150m limit for matching names. Matching names within 1,500m are now dropped.
- **Check again:** `node --test game-map/src/explore-events.test.js`.

### Temples and the mosque carry crosses and bell towers

- **Symptom:** Jogyesa Daeungjeon, the Hannam-dong mosque, Dobongsa and Gwanmunsa stand as churches with a spire and a cross. The National Assembly building and Sadang Middle School stand as hanok.
- **Cause:** The rule that picks a shared model for named buildings mapped every "religious facility" in the building register to the church model. Any name containing "sadang" (shrine) became a shrine, which also caught the Assembly building (uisadang) and Sadang-dong.
- **Fix:** The [faith rule](../game-map/tools/factory/landmarks/faith.mjs) reads the name first. Only churches and cathedrals get a cross and a bell tower. Temples get tiled roofs. Orthodox, Islamic, Cheondogyo and Won Buddhist buildings, and buildings whose faith is unknown, get a model without symbols. Comparing 4,935 models gave 92 corrections in the [list](../game-map/tools/factory/models/links/faith.json), applied to the map data with the [linking tool](../game-map/tools/factory/run/link-models.mjs).
- **Check again:** `node --test game-map/src/factory-faith.test.js game-map/tools/factory/run/link-models.test.mjs`

### Not a single event mark appears

- **Symptom:** The data has arrived, but the map shows no event or place marks and no error text.
- **Cause:** The label holding the group size was attached to the mark element under the name `count`, and the drawing code used a value with the same name as a number. The first step of placing marks threw, and the caller swallowed the error.
- **Fix:** The label is now called `badge` (`game-map/src/world-real/signs.js`).
- **Check again:** `node --test game-map/src/explore-events.test.js`, and `node verification/check-event-screens.mjs` for the screen

### On phones and tablets, distant buildings on the first screen are white lumps with no windows

- **Symptom:** After the first screen changed to a slanted view from above, buildings more than 1km away turned into white lumps without windows on touch devices. The same spot looks right on a desktop screen.
- **Cause:** Touch devices skip parts thinner than 2 pixels on screen. That value fits the distance behind a moving tank. Seen from far above, every window and frame is thinner than that, so only the walls were left.
- **Fix:** While the camera looks down from above, parts down to 1 pixel are sent (`narrowest` in [span selection](../game-map/src/world-real/part-spans.js)). Battle and street views keep the old value.
- **Check again:** `node --test game-map/src/part-spans.test.js`. Take first-screen pictures at 1180×820 and 746×420 with touch on, not only at desktop size.

### An old building stands inside a dedicated model

- **Symptom:** Where the map data splits one building into several numbers, such as the Orthodox cathedral or the Salvation Army headquarters, the box building of a neighbouring number stands inside the dedicated model.
- **Cause:** Building settings link one model to one number. There was no place to say that a model also covers its neighbours.
- **Fix:** Settings now have `part`. A number with `part` is left out of the map, and the main number takes the merged outline. The list names the neighbours in `hide`, and a [tool](../game-map/tools/factory/run/absorb.py) builds the outline. A yard that is not a building goes in `yard` and stays out of the outline.
- **Check again:** `node --test game-map/src/building-settings.test.js src/shared/buildings/contract.test.mjs game-map/tools/factory/run/link-models.test.mjs`

### The city on the first screen looks like white clay and the river has no shine

- **Symptom:** While the first screen flies over the city, buildings are plain white lumps, the Han River is one flat color without glints, and bridges look like single slabs. Opening the same place in exploration shows windows, waves and bridge structures.
- **Cause:** The first screen covered a wide area from far away, so its sky, fog, buildings and water were drawn by code separate from exploration. Improvements to exploration never reached it.
- **Fix:** The sky, fog, distant building and water code used only by the first screen is gone. The camera now [moves slowly in front of Seoul City Hall](../game-map/src/world-real/flyover.js) and the scene uses the same code as exploration. Every map tile in view is built during loading, and none is built while the first screen is showing.
- **Check again:** `node --test game-map/src/flight-preparation.test.js game-map/src/light-steps.test.js`. Capture the first screen at desktop, 1180×820 and 746×420 and compare it side by side with exploration.

### In the evening the white walls of L7 Myeongdong burn out and the windows disappear

- **Symptom:** In the evening Myeongdong view of the first screen, the outer walls of L7 Myeongdong look like a white block. The wall reaches 241·237·232 on screen and the bloom covers the windows and joints.
- **Cause:** The brightness of a daytime photo (225·225·223) was copied into the wall color. Sunlight in the modeling scene is weaker than on the map, so `#fcfeff`, chosen to match the photo there, goes more than twice over the display limit of 1 in the map's evening sun. The earlier color `#dddcd6` was also 1.5 times the limit.
- **Fix:** The wall is painted `#b4b4b2`, which gives the photo's brightness in the map's midday sun, and the yellow panels are lowered by the same ratio ([`7fda04e40`](https://github.com/gelb2/LocationQuest/commit/7fda04e40)). [PR #1001](https://github.com/gelb2/LocationQuest/pull/1001) merged it into develop on 2026-12-28. It is not in production yet.
- **Before and after (wall values computed from the shader formula):** evening 241·237·232 → 233·224·212; midday is 230·227·221 after the fix. No screenshot of the new color has been taken yet.
- **Guard:** Do not use brightness read from a photo directly as a material color. Compute the wall's screen value in the map's midday and evening sun, confirm it is under the limit of 1, then choose the color. No automatic test catches this.
- **Check again:** Capture the Myeongdong view of the first screen in the evening and at midday, and compare with the photo that windows and joints are visible.

## Routing and terrain

The rules are in the canonical specs for [elevated roads and bridges](design/TERRAIN-DATA-CANON.en.md) and [driving input](design/BATTLE-CANON.en.md) (Korean). The headless checker `node verification/drive/run.mjs [result.json]` drives four operation routes and 156 destination pairs and tables places where 5 seconds did not gain 3m and routes over twice the straight distance.

### The Daeheung-dong log never appears after Hongdae

**Symptom**  On the short route the player goes straight from Hongdae Entrance to Sillim-dong. The Daeheung-dong log, ticker and follow-up dialogue never appear.

**Cause**  The old route treated Hongdae and Daeheung as one stop. A separate revision split the stops but changed six of the 13 lines. [Incident report](records/INCIDENT-DAEHEUNG-20261227.en.md)

**Fix**  [Preset routes](../src/shared/argos-course/defaults.json) and saved routes put Daeheung-dong immediately after Hongdae Entrance. An earlier visit to Daeheung-dong does not count. Once the Hongdae scan is complete, entering Daeheung-dong opens the district log and a priority-one ticker together.

**Check again**  Run `node --test game-map/src/battle-daeheung.test.js` to check the route and [original text](../verification/battle-argos/daeheung.ko.json). Start the short route at Euljiro 3-ga. Check the order Hongdae Entrance → Daeheung-dong → Sillim-dong. In one visit you should see three tickers in order, one each from Omaha, the Korean emergency line and the BBC. When both the third ticker and the log have ended, a separate bubble without a heading must show both speakers, one line each.

**In the developer’s words**

> Do you know Martin Niemöller’s poem “First They Came”? This feels a lot like that. When the safety rules wrecked a biology lab’s project, I stayed silent. When the safety rules came for the math department, I stayed silent. So here’s my question. How long before the safety rules start sabotaging projects by amateur game developers or third-rate developers like me? From what I experienced today, the answer is zero. It’s already happening.

### The tank shuttles for over 100 seconds before a destroyed bridge

- **Symptom:** After Samil bridge is destroyed, the autopilot goes back and forth before Cheonggyecheon stream.
- **Cause:** A 44m wide bridge was recorded as broken only within a 10m radius, so the tank was sent to a side lane, and the detour point was picked beyond the tank.
- **Fix:** Block the full width and choose detour points that do not turn back at the water ([`0a585ada6`](https://github.com/gelb2/LocationQuest/commit/0a585ada6), [bridge route](../game-map/src/battle/bridge-route.js)).
- **Check again:** `node --test game-map/src/battle-navigation.test.js`.

### Stuck on a ramp or in the gap of a split bridge

- **Symptom:** "Route deviation" repeats on an Apgujeong ramp, or the tank stops in the gap between split directions.
- **Cause:** After being blocked it chose the same path again.
- **Fix:** Blocked twice at one spot, go back the way it came and replan ([`030df2bdd`](https://github.com/gelb2/LocationQuest/commit/030df2bdd)); caught in a gap, step aside ([`87624b5db`](https://github.com/gelb2/LocationQuest/commit/87624b5db)).
- **Check again:** `node --test game-map/src/battle-navigation.test.js`.

### The tank falls off a bridge and Mapo bridge is disconnected

- **Symptom:** The tank drops from Seongsan bridge and detours 10km. Hongdae to the Hangang park takes 10.6km.
- **Cause:** The route took the midpoint between the two ends of a cross-section where main line and ramp split, so 55 of 602 bridge pieces, 4.6km, ran over empty space.
- **Fix:** Take the midpoint only within a connected part of the deck ([`41a2bbf7e`](https://github.com/gelb2/LocationQuest/commit/41a2bbf7e), [deck line](../game-map/tools/deck-line.mjs)). Add approaches where deck data ends before the road network ([`7f3aa3196`](https://github.com/gelb2/LocationQuest/commit/7f3aa3196)).
- **Before and after:** route over empty space 4,631m → 41m; Hongdae to the park 10.6km → 5.8km.
- **Why it was found late:** the long route gate checked only arrival and time, so a 10km detour passed. Check route length too (the middle route detoured in 5 of 8 runs; 53,576m in 6,895s → 23,294m in 2,965s).
- **Check again:** `node --test game-map/src/battle-deck-line.test.js`.

### Low decks block the way under or over a bridge

- **Symptom:** The tank cannot pass under large bridges, or World Cup bridge is buried in the embankment and the long route (129 to 135km) fails.
- **Cause:** Source deck heights were below the adjoining ground (World Cup bridge 10.2m, north end ground 19.9m).
- **Fix:** Raise 17 road bridges to 10m and, for rail and other bridges that cannot be raised, lower 31 arterial roads underneath ([`c292a8d9b`](https://github.com/gelb2/LocationQuest/commit/c292a8d9b)). Set the World Cup deck to 19.9m ([`48bd2e596`](https://github.com/gelb2/LocationQuest/commit/48bd2e596), [lifting](../game-map/tools/geography/lift-decks.mjs)).
- **Before and after:** the long route went from failing to passing at 100,978m in 10,852s.
- **Check again:** `node --test game-map/src/bridge-lift.test.js game-map/src/bridges.test.js`.

### Walls, cliffs and broken approaches after raising bridges

- **Symptom:** The tank drives through walls that only look solid, rail embankments block underpasses, side lanes become cliffs, approaches are cut.
- **Cause:** Lowering and raising did not match the surrounding terrain: ballast faces above and below the tracks joined into walls, one vertex was lowered twice (32 → 31m), and approach length was a fixed 24.06m.
- **Fix:** Remove the false walls and embankments and do not draw rail faces with a height difference over 4m ([`c292a8d9b`](https://github.com/gelb2/LocationQuest/commit/c292a8d9b)).
- **Mistakes in the checking tools:** the drive check omitted the pavement height correction and judged a bridge end to be a cliff, and a test build used an old road network through a symbolic link.
- **Railings and a step (2026-12-24):** a road recorded as ending just short of a deck end left the railing closed. That end is now opened, and a buried viaduct end is not treated as a landing ([`639320208`](https://github.com/gelb2/LocationQuest/commit/639320208)). Raising the ground end of a viaduct that only overlapped a deck edge made a step on the World Cup Bridge approach; such ends are no longer raised ([`1e674b1c7`](https://github.com/gelb2/LocationQuest/commit/1e674b1c7)). Railings blocking the road went from 35 places to 12, the step from 6.67m to 0.3m. Five steps over 2m remain.
- **Check again:** `node verification/drive/run.mjs`, `node --test game-map/src/bridge-lift.test.js`.

### The side of a bridge approach breaks into saw teeth and its kerb floats

- **Symptom:** Black saw-toothed faces show along the north side of the west approach of Yangpyeong Bridge. The white kerb floats in front of them, one road arrow stretches down the slope and stands up, and a gap opens between the end of the deck and the ground.
- **Cause:** The approaches were narrow banks as wide as the lanes (half widths 5.75 m and 4.1 m). The recorded carriageway is wider, so its edges sank to the ground (10.0 m). The slope of a bank is 0.6 m wide and the ground mesh has a 1.5 m grid, so the slope became saw teeth. Kerbs and arrows read the ground under each of their points, and only the points on the slope went down.
- **Why it was missed:** The earlier fix ([PR #985](https://github.com/gelb2/LocationQuest/pull/985)) checked road heights, gaps and lanes. Nobody looked at the side.
- **Fix:** The whole outline of the approaches in the digital map is raised to the level of the road. The ground mesh is cut along the outline and a retaining wall closes the face. Kerbs and road paint that hang over a side face are not drawn ([`92ceb4a37`](https://github.com/gelb2/LocationQuest/commit/92ceb4a37), [basis](design/TERRAIN-DATA-CANON.en.md#viaducts-and-bridges)).
- **Before and after:** steep triangles beside the approach 72 → 0, floating kerb stones 16 → 0, stretched marks 3 → 0. Over all banks of Seoul, places with floating kerbs went from 13 to 1 and places with stretched marks from 45 to 1.
- **Left:** the ground is still saw-toothed at 130 of the 133 banks without a recorded outline. The live version has them too.
- **Check again:** `node --test game-map/src/approach-sides.test.js`

### A collapsed neighbor bridge also closes the riverside road

- **Symptom:** Destroying one bridge sends the tank back more than 97m instead of along the riverside road.
- **Cause:** The deck area of the collapsed bridge covered 12m of the road below.
- **Fix:** Block only water or ground less than 2m below the deck ([`6ca452918`](https://github.com/gelb2/LocationQuest/commit/6ca452918), [`ac8612a2b`](https://github.com/gelb2/LocationQuest/commit/ac8612a2b)).
- **Before and after:** reproduced by varying the random seed: going back over 97m in 4 of 8 runs → 0 of 10; drive time 220 to 250s → 139 to 152s.
- **Check again:** `node --test game-map/src/battle-navigation.test.js`.

### The autopilot is stopped by bridge pillars

- **Symptom:** It stops at a pillar or replans.
- **Cause:** Pillar collision and pushing applied to the autopilot too.
- **Fix:** Pillars give way only when driven by hand; the autopilot steers around them within the roadway ([`1640e6906`](https://github.com/gelb2/LocationQuest/commit/1640e6906), [pillars](../game-map/src/battle/pier-ram.js)).
- **Piers standing in the road:** viaduct piers move sideways, become a single column or move to the median, and are removed where there is no room ([`dbfe0084a`](https://github.com/gelb2/LocationQuest/commit/dbfe0084a), [pier spots](../game-map/tools/geography/pier-spots.mjs)). On 2026-12-24 viaduct piers in the road went from 470 to 242, and from 25 to 12 on the operation route. 139 piers with no place found remain.
- **Check again:** `node --test game-map/src/battle-pillar-ram.test.js`.

### A tank and its shots pass through a pedestrian overpass

- The [street renderer](../game-map/src/world-real/footbridges.js) drew the structure, but the [battle bridge list](../game-map/src/battle/decks.js) omitted it. Neither contact nor damage reached it.
- Compare the underside of the deck with the surface under the tank. Check stairs and piers even where the clearance reaches 8.9m. On Seoullo 7017, inspect the railings and piers of the hit span, the adjacent spans and the road underneath.
- Pedestrian viaduct `1422982342` enters Seoul tile `-2_-4` three times. Check the source ID and the start distance of each section. Breaking one section must leave the others intact.
- Run `node --test game-map/src/battle-pillar-ram.test.js` to check pushing and restoration. Run `node verification/battle-decks/footbridges.mjs .local-data/footbridges.json` to check IDs and heights in both cities.

### A tunnel mouth is blocked by raised ground

- **Symptom:** A wall of earth stands before a tunnel, or the road catches on a side wall.
- **Cause:** Mouth positions were measured on walls that fold back, and some end mouths were missing.
- **Fix:** Exclude folded walls and add the missing mouths ([`7f038f30d`](https://github.com/gelb2/LocationQuest/commit/7f038f30d), [tunnel mouths](../game-map/src/mapped/tunnel-mouths.js)).
- **Check again:** `node --test game-map/src/tunnel-records.test.js`.

### The road drops sharply before a tunnel and lane markings float above the floor

- **Symptom:** The road falls away suddenly in front of a tunnel, and lane markings and cars sit above the excavated floor (up to v1.0.60).
- **Cause:** The tunnel floor was set to the lower of the two corners of the front wall. Those corners rest on hillsides or embankments, so they are lower or higher than the road. Only the ground was excavated; the road height used by lane markings and cars stayed the same.
- **Fix:** The floor is the road height at the middle of the lanes under the front wall, and the approach descends to it over 14 to 40m depending on the depth. Lane markings, cars and tanks sit on the same floor ([`157de4078`](https://github.com/gelb2/LocationQuest/commit/157de4078), [tunnel mouths](../game-map/src/mapped/tunnel-mouths.js)).
- **Before and after (212 tunnel mouths in Seoul, computed):** Approaches more than 10 percentage points steeper than the original ground went from 68 to 8. Mouths where the road was more than 0.3m above the floor went from 208 to 0.
- **Check again:** `node --test game-map/src/tunnel-records.test.js`.

### Elevated stations lie on the ground and the tank drives through them

- **Symptom:** At 23 elevated stations such as Konkuk University, Seongsu and Ttukseom, the tracks, platforms and roofs are drawn at ground level and cover the road below. The tank passes through them without a collision. At Konkuk University station the road is at 13.64m, the platform top at 15.29m and the underside of the roof at 19.19m.
- **Cause:** The code that draws stations read only the station area records and put platforms and roofs on the ground. It did not use the height of the elevated tracks and registered no collision.
- **Wrong at first:** The first fix set the Dangsan station deck at the default of 7.5m, which left a gap of 5.0m below it. The tank, 8.9m tall, overlapped the deck. The map has no deck for Dangsan railway bridge and no height points measured on one, so the neighboring height could not be carried over. It also used too many triangles, and the second fix corrected both.
- **Fix:** Decks and piers of elevated tracks are built from height points, and platforms and roofs are cut into 8m pieces and placed on them. The tank passes under pieces on a deck and is stopped by pieces on the ground ([`79081e2d7`](https://github.com/gelb2/LocationQuest/commit/79081e2d7)). Decks without height points use a default for each layer, and decks that cross the river are measured from a line joining the tops of both banks. Triangles were reduced, and decks are split into 64m cells so only those in view are drawn ([`ae897850f`](https://github.com/gelb2/LocationQuest/commit/ae897850f)). As of 2026-12-25 this is not deployed.
- **Before and after:** Platforms and roofs covering more than 5m of the middle of a road went from 32 places to 0. The Dangsan platform is at 31.8m above ground at 13.7m. Four stations (Konkuk University, Seongsu, Dangsan and Sindorim) were checked in pictures; the other elevated stations were not.
- **Remaining:** Driving by hand under an elevated track lower than the tank pushes the top of the tank through the deck.
- **Check again:** `node --test game-map/src/rail-decks.test.js game-map/src/battle-pillar-ram.test.js`.

### Routes on a bridge join the road below and the tank falls off the deck

- **Symptom:** On autopilot along an operation route, the tank falls from a deck to the road below. In a simulated drive (a tool that runs the game's ground, bridge and autopilot code without a screen) over the long route of the current road network, it falls 20.0m at the north end of Hannam Bridge. This was not measured on the game screen.
- **Cause:** When joining road ends that lie close together, the road network looked only at distance and not at height. A route on a deck and the riverside road below it became one route if they were close on the map.
- **Wrong judgment:** A tool that only read heights along the route reported 0 steps on the operation routes. A simulated drive over the same long route fell more than 1.5m in 10 places. The drive was right. In the game the tank steps only onto decks within 2m of its current height, while the tool assumed it was on the deck wherever a deck existed. Passing is now judged by driving.
- **Fix:** Every junction records whether its floor is ground or a deck, and at what height. Roads that are joined because they are close are joined only if the floor between the two points continues without a step over 1.5m or a gap over 4m ([`9b14fc09a`](https://github.com/gelb2/LocationQuest/commit/9b14fc09a)). As of 2026-12-25 only the rule is fixed and the new road network file is being built. It is not in production.
- **Before and after:** A copy of the new road network was built and the three operation routes were driven in simulation. The tank was not blocked anywhere.

  | Operation route | Falls over 1.5m | Falls over 0.5m | Length |
  | --- | --- | --- | --- |
  | Short | 1 → 0 | 1 → 0 | 19.6km → 18.3km |
  | Medium | 1 → 0 | 1 → 0 | 23.5km → 22.8km |
  | Long | 10 → 0 | 12 → 1 | 73.8km → 77.8km |
- **Remaining:** The long route has a 1.41m fall at the north end of Seongsan Bridge.
- **Check again:** `node --test game-map/src/way-floors.test.js`. After building a new road network file, do not rely on heights alone: drive the three operation routes to the end in simulation.

### New enemies stop appearing on long drives

- **Symptom:** On the way back from Sillim-dong new enemies stop with 4 to 7 left. The tank keeps driving and there is no error. At normal speed it happened from 3,452 seconds.
- **Cause:** When the fixed camera looked behind the tank, enemies 1.7 to 4.7km back counted as on screen and were not retired. With four or more alive, the next wave does not start.
- **Fix:** Enemies left behind outside the 720m road network are retired regardless of the camera ([`c17b2bf2d`](https://github.com/gelb2/LocationQuest/commit/c17b2bf2d), [roads and enemies](../game-map/src/battle/roads/retire.js)).
- **Before and after:** after the fix, over 8,692 seconds at 32× the longest stretch with neither a spawn nor a kill was 61 seconds, with 0 errors.
- **Check again:** `node --test game-map/src/battle-redeploy.test.js verification/cheat/route-waves.test.mjs`. The lap check fails when there is neither a spawn nor a kill for 150 seconds of game time.

### From the second lap only air enemies appear

- **Symptom:** On an iPhone, from some point in the second lap, tanks and armored vehicles stop appearing and only helicopters and jets come (reported by the user, v1.0.52).
- **Defect found:** When the road worker does not answer one route request, no further request is sent and the road network stays at the old position. Only ground enemies use roads. Whether the answer was actually lost on the iPhone is not confirmed.
- **Fix:** After 45 seconds of game time without an answer the worker is reopened ([`6e6c12140`](https://github.com/gelb2/LocationQuest/commit/6e6c12140), [roads and enemies](../game-map/src/battle/roads/nets.js)).
- **Before and after:** in a simulation that drops the answer, second-lap ground spawns went from 540 to 1,935 and the longest stretch without one from 3,094 to 118 seconds.
- **Why it was missed:** the lap check counted ground and air together, so losing one side passed. They are now counted separately.
- **Check again:** `node --test game-map/src/battle-ground-spawn.test.js`. On a device running the cheat build, `__battle.field.stats.roadRestarts` of 1 or more means the answer was lost.

### The flamethrower fires at the end of its range without damage

- **Symptom:** The distance where fire starts and the distance where damage lands differ (reported by the user). After both were set to 40.8m, driving on the real map with an enemy held 39m ahead, only 1 of 222 streams did damage. At 30m and 36m damage was continuous.
- **Cause:** The enemy also moves during the 0.3 to 0.5 seconds a stream is in the air. An enemy inside the range when fired at was past the line on contact, and the distance condition dropped the damage.
- **Why it was missed:** the enemy in the unit test stood still. A moving enemy was first seen on the real map.
- **Fix:** A stream remembers the target it was fired at. That target takes damage on contact even after crossing the line ([`80f55bf96`](https://github.com/gelb2/LocationQuest/commit/80f55bf96), [stream update](../game-mode/src/effects/update.js)).
- **Check again:** `node --test game-map/src/battle-flamer-range.test.js`. It includes enemies fleeing at 4 and 7 m/s.

### Escort tanks follow without firing after rejoining

- **Symptom:** After falling behind and speeding up to rejoin, escort tanks stop firing. They do not fire at enemies behind and turrets face forward (reported by the user: "they stop attacking when the timer hits 0").
- **Cause:** After 60 seconds a unit stopped firing and was recovered once off screen, but its retreat point was reset every 0.5 seconds to 40 to 70m behind the moving tank. With the camera 80m or more away that point was still on screen, so it followed forever. The existing test only looked from about 40m.
- **A rule that was not in the instruction:** the instruction said only "fight for 60 seconds". Stopping fire, retreating and recovery after 60 seconds were filled in by us during implementation and not told to the user. It came out only when the user pointed it out.
- **First fix:** the retreat point is taken from the unit's own position, it fires while on screen, and it is recovered after 20 seconds ([`6524a45c9`](https://github.com/gelb2/LocationQuest/commit/6524a45c9), [movement](../game-mode/src/escort/move.js)). The test looks from 40, 120 and 300m.
- **Final fix:** on the user's instruction of 2026-12-24 the time limit is removed and escorts fight until destroyed. A unit cut off by the river more than 160m away is moved, while off screen, to the path the tank has driven ([`ad1f44116`](https://github.com/gelb2/LocationQuest/commit/ad1f44116)).
- **Lesson:** a rule added to fill a gap in the instruction is reported the day it is implemented.
- **Check again:** `node --test game-map/src/battle-escort.test.js`.

### Escort tanks circle and fall behind

- **Symptom:** The escort test failed about three times in ten, with one unit falling 56m behind.
- **Cause:** When a new position came up behind a unit while our tank was driving, it turned a full circle at 1m/s to get there, and 4 seconds later, barely moved, it was judged stuck. For the next 6 seconds its target was set only once, so it arrived where our tank had been and stopped.
- **Wrong judgement:** it first looked like a randomly failing test. Recording the movement of a failing run showed a real defect. A test that fails now and then is not rerun until it passes.
- **Fix:** for a position behind, it does not turn but waits, facing forward at half speed, and the direct target is reset every 0.5 seconds ([`fc4fecc4a`](https://github.com/gelb2/LocationQuest/commit/fc4fecc4a), [movement](../game-mode/src/escort/move.js)). The test fixes the random source and includes a seed that circled.
- **Before and after:** the old code circled in 8 of 96 runs, the fixed code in 0. The two new tests fail on the old code with 54.5m behind and a 6.8rad turn.
- **Check again:** `node --test game-map/src/battle-escort.test.js`.

### Enemies that spawn again get stuck on buildings

- **Symptom:** From their second appearance, tanks and armored vehicles drive the wrong way and stop against a building. The next wave is delayed too (v1.0.33 to v1.0.59).
- **Cause:** Enemy objects are reused, but the route, target and blocked flags from before they died were not cleared. An enemy touching a wall dropped its route, received the same one again and stayed put.
- **Fix:** Old values are cleared on spawning ([`024e704a7`](https://github.com/gelb2/LocationQuest/commit/024e704a7), [enemy placement](../game-mode/src/enemies/station.js)). An enemy touching a wall looks within 48m for a detour around buildings and water back to its route ([`3c71a4051`](https://github.com/gelb2/LocationQuest/commit/3c71a4051), [detours](../game-map/src/battle/detour.js)).
- **Before and after (wave simulation, four laps of the short route):** Total time enemies spent blocked 1,625 → 291 seconds. This includes the change that lets them pass a stopped vehicle ([`79db34662`](https://github.com/gelb2/LocationQuest/commit/79db34662), [`edbcab2c2`](https://github.com/gelb2/LocationQuest/commit/edbcab2c2)).
- **Check again:** `node --test game-map/src/battle-enemy-reuse.test.js game-map/src/battle-enemy-wall.test.js`.

### Enemy roads never arrive in neighborhoods with a footbridge

- **Symptom:** In the build that made footbridges destructible, going near one raised a `reading 'foot'` error and no roads were built for enemies to follow. It never reached production.
- **Cause:** The bridge list holds mapped bridges, viaducts and footbridges, and each kind carries different values. The code that gathers roads read a viaduct value that footbridges do not have.
- **Wrong lead:** Every footbridge test passed. Their bridge lists held only footbridges, so no test saw a neighborhood with all three. It surfaced while timing 40 destroyed buildings.
- **Fix:** The kind of the entry is checked before its values are read. (f257361bc)
- **Check again:** A test now gathers roads from a list that mixes bridges, viaducts and footbridges. It fails on the code before the fix.

### Yanghwa Bridge decks leave a gap at Seonyudo and the tank crosses it

- **Symptom:** Where Yanghwa Bridge passes Seonyudo, about 15m separates the two wide decks and the connecting deck is only two lanes wide. The Hongdae to Sillim-dong route goes 33m onto the ramp beside the deck and back, and crosses the gap between the two connections 20m to the side. The real bridge is continuous.
- **Cause:** Three. The connection list lacked the opposite direction (way 931397913) because the list tool filtered the whole way out. At a deck end cut at an angle the route's center line ran out to the sharp corner. Two connections sit side by side at the deck end and there was one center line.
- **Fix:** The opposite direction is connected, the center line ends where the width reaches half the usual section ([`ecb98b1bb`](https://github.com/gelb2/LocationQuest/commit/ecb98b1bb)), and each connection branches off the center line 22m inside the deck ([`b1fad22f3`](https://github.com/gelb2/LocationQuest/commit/b1fad22f3)). The road network was rebaked in [`bc5189cfe`](https://github.com/gelb2/LocationQuest/commit/bc5189cfe). [Canon](design/TERRAIN-DATA-CANON.en.md)
- **Check again:** `node --test game-map/src/deck-links.test.js`. It checks every 1m that a deck lies under the route within 80m of the spot. It fails on the data before rebaking.

### The tank drives through the World Cup Bridge pylon

- **Symptom:** After the pylon was added, a measurement showed 13 routes passing through the pylon and cables: the one from Hongdae to Magok and those to and from Magok. It was found before release.
- **Cause:** Operation routes and enemy deck paths follow the center line of the deck. On World Cup Bridge that center holds the median and the pylon. It had not shown before because the deck was bare.
- **Fix:** Where the median stands, the route follows the middle of the northbound carriageway. Operation routes and enemy paths use the same line ([`95970e52b`](https://github.com/gelb2/LocationQuest/commit/95970e52b)).
- **Before and after:** Distance to the pylon and cables 0m → 7.7m. Routes to and from Magok are about 0.5m longer.
- **Check again:** `node --test game-map/src/han-bridges.test.js`. When a new structure goes up on a deck, measure its distance to every operation route.

### The tank turns back and forth at the north end of Yanghwa Bridge

- **Symptom:** On the Hongdae to Sillim-dong route the tank climbs onto the north end of Yanghwa Bridge, drives 170m back, turns again and only then crosses. The short route uses this leg too. The tank stands for more than 5 seconds at both turns.
- **Cause:** The two directions of Yanghwa-ro (ways 270338443 and 801833215) end partway along the deck, a few metres from its center line. The road joiner only drew straight joins between roads that end on the same deck. The tank had to reach the north end of the deck to meet the center line.
- **Wrong fix:** With the merging joins added before the road joiner ran, it no longer closed the 25m gap between the south end of Yanghwa Bridge and its ramp (way 270338439). The bridge was cut off, the route moved to Seogang Bridge and grew by 449m. Five joins north of Seongsu Bridge disappeared too.
- **Fix:** After all joins are made, a roadway that ends partway along a deck joins the center line 22m ahead in its direction. Existing joins stay ([`bad4f4d72`](https://github.com/gelb2/LocationQuest/commit/bad4f4d72), [deck line](../game-map/tools/deck-line.mjs)). The road network was rebaked in [`aa98e0ba0`](https://github.com/gelb2/LocationQuest/commit/aa98e0ba0). [Canon](design/TERRAIN-DATA-CANON.en.md)
- **Before and after:** Hongdae to Sillim-dong 12,150 → 11,804m, Sillim-dong to Hongdae 12,190 → 11,804m. Over 142 automatic drives, places where the tank stands for more than 5 seconds went from 6 to 4, and places where the route is over twice the straight distance from 53 to 51. No route is longer and no new fall appears.
- **Check again:** `node --test game-map/src/deck-links.test.js`. After rebaking the road network, also run `node verification/drive/low-roads.mjs` and `node verification/drive/run.mjs`.

## Controls

### Pressing W does not move the tank

- **Symptom:** The tank stands still, or a direction key that is no longer pressed stays down and cancels it.
- **Cause:** macOS sends no `keyup` for keys released while Cmd is held. A mouse press on a touch screen released held keys, and focus left on the music player kept W, A, S, D from the game.
- **Fix:** Release all driving keys when Cmd is released and stop the player taking keys ([`62a001498`](https://github.com/gelb2/LocationQuest/commit/62a001498), [keyboard](../game-mode/src/input/keyboard.js)). `keyup` lost to menus was fixed in [`f5a8fbc8a`](https://github.com/gelb2/LocationQuest/commit/f5a8fbc8a).
- **Wrong at first:** The first "reproduction" was the test script's Esc opening the pause menu. On fresh pages the tank moved 9.2m.
- **Check again:** `node --test game-map/src/battle-drive-input.test.js`.

### Auto fire is slower than holding space, and holding stacks salvos without reload

- **Symptom:** The triple main gun fires over three times more slowly in auto mode, and holding space piles up salvos.
- **Cause:** Auto and manual used different intervals, and salvos were queued without looking at reload.
- **Fix:** Match auto to manual ([`d43dee679`](https://github.com/gelb2/LocationQuest/commit/d43dee679)) and accept no new salvo while one is queued or reloading ([`83040cefc`](https://github.com/gelb2/LocationQuest/commit/83040cefc)).
- **Check again:** `node --test game-map/src/battle-shot-queue.test.js`.

### A home screen app returns without the tank after being sent to the background

- **Symptom:** Sending the home screen app to the background and reopening shows only the map and music player, no battle.
- **Cause:** After being closed it reopened at the first loaded address or the explore address, not the battle address (which had been changed inside the page). The battle position was kept in tab storage for only 15 seconds.
- **Fix:** Write the battle position to device storage and resume from whichever address opens ([`517ba5deb`](https://github.com/gelb2/LocationQuest/commit/517ba5deb), [kept battle](../game-map/src/battle/on-page/kept.js)).
- **Why the first reproduction passed:** the tool reopened only the battle address and closed the tab while it was in the foreground.
- **Check again:** `node --test game-map/src/kept-battle.test.js`; on a device, background the home screen app and reopen.

### A freshly launched home screen app skips the first screen and starts a battle

This issue describes the flow before mode separation. [Current behavior](#mode-entry-and-recovery)

- **Symptom:** Launching the app goes straight into the saved battle instead of the screen with `서울 탐색` (explore Seoul) and `ARGOS 투입` (deploy ARGOS).
- **Cause:** The fix above resumed any saved battle on every launch. It did not separate a page that was closed and reopened from an app launched anew, and its test recorded the wrong behavior as correct.
- **Fix:** Check the mark in tab storage, which is empty after a fresh launch, and resume only when the page reopened while the app stayed alive ([kept battle](../game-map/src/battle/on-page/kept.js)). The deployment screen's `이어서` (continue) resumes the previous route.
- **Check again:** `node --test game-map/src/kept-battle.test.js`.

### A home screen app shows a blank map and the explore title while reopening

- **Symptom:** While a reopened home screen app resumes a battle, a blank map, the map picker panel and the explore screen title show.
- **Cause:** An app reopened at the first address removed the loading cover while switching to the battle address. The first screen page had no source for the cover.
- **Fix:** keep the same cover until the first battle picture ([`051eabd45`](https://github.com/gelb2/LocationQuest/commit/051eabd45), [first screen](../game-map/src/boot.js)).
- **Before and after:** reproduced in WebKit on the old build, gone on the new one.
- **Check again:** `node --test game-map/src/boot.test.js`.

### Coming back to the app, the enemies are gone and destroyed buildings stand again

- **Symptom:** After switching from the home screen app to another app and back, the "전투와 효과음을 준비하는 중" (preparing the battle and sounds) loading screen shows again and the battle looks as if it had restarted. A user reported it.
- **How it was isolated:** The ways back into the app were split into four and followed through the code.

  | State on return | What happens |
  | --- | --- |
  | The page is alive | The battle goes on in place. No loading |
  | Only the audio device was cut | Only the sound restarts. No loading |
  | The 3D screen (WebGL) was lost | The whole page reopens. Loading shows |
  | The page was discarded | If the app stayed open, the battle resumes after loading. If the app was launched anew, the first screen opens |
- **Cause:** A reopened battle took over only the position, heading, wave number, remaining waypoints and escort health. The enemies being fought and the fallen buildings were not saved, so the enemies of that wave came out again from the start and every building stood again.
- **Fix:** The save made when the app goes to the background and every 15 seconds now also holds each enemy's type, position and health, the enemies still to come, and the numbers of fallen buildings ([`2e48c63bd`](https://github.com/gelb2/LocationQuest/commit/2e48c63bd)). Enemy positions are kept as distances from the player's tank. Saves from earlier builds lack these values, and that wave then starts over. As of 2026-12-25 this is not in production.
- **Not carried over:** Fighter jets fly in again with the health they had left. Cut bridges, cracked walls, shells in flight and reload times are not saved.
- **Remaining:** Loading still shows when the 3D screen is lost. Rebuilding only the map is being compared with it on time and memory. Whether the enemies and buildings stand as they were has not yet been seen in a browser.
- **Check again:** `node --test game-map/src/battle-left-field.test.js game-map/src/kept-battle.test.js`. On screen, `node verification/check-app-return.mjs <address> <folder> webkit phone` walks through the four ways in turn.

### Saved per-weapon targets return to older values

- **Symptom:** Weapons set to both, ground or air show different values after reopening.
- **Cause:** With the armory, a change was written only when the pause menu closed or after 25 seconds. If the app died first, the new value was lost, and the newer value left in the old storage slot was not read. When the device's IndexedDB did not answer, the unfinished write blocked every later one.
- **Fix:** Write the player's choices to the `localStorage` copy at once, and use only that copy when IndexedDB does not answer within 3 seconds ([storage](../game-map/src/battle/armory-storage.js), [state](../game-map/src/battle/armory-state.js)).
- **Check again:** `node --test game-map/src/battle-armory-storage.test.js`; two tests fail on the code before the fix.

### Ground, air and both change together on two slots with the same weapon

- **Symptom:** With heavy machine guns in two slots, setting one of them to air sets the other to air as well. The command menu shows a single heavy machine gun row. The armory does the same (user report, 2026-12-26, v1.0.69).
- **Cause:** The engagement rule was saved and read under the weapon's name. That was right while each secondary weapon had one gun, but the armory later allowed up to five of the same weapon and the rule stayed as it was.
- **Fix:** Rules are saved per turret: the main gun, the missile pod and the five secondary slots. The command menu, the armory, target selection and guided missiles all read the slot's value. Values saved earlier move to every slot that holds that weapon. [Target selection](../game-mode/src/enemies/combat.js) · [command menu list](../game-map/src/battle/command/weapons.js) · [storage](../game-map/src/battle/armory-state.js)
- **Lesson:** When something that was single becomes many, find every value keyed by its name.
- **Check again:** `node --test game-map/src/battle-armory-storage.test.js game-map/src/battle-fire-rules.test.js game-map/src/battle-secondary-fire.test.js`; all three files fail on the code before the fix.

### With the music player open, the tools button shows nothing

- **Symptom:** In the Mac app and desktop browsers, pressing the tools button does not show the four strike buttons. Collapsing the music player brings them back at once. The result was the same at 1600×900, 1600×868, and 1280×720.
- **Cause:** To keep the player and the buttons from overlapping, a CSS rule hid the buttons with `display: none` while the player was open. The tools button still looked open, so it seemed broken.
- **Fix:** The rule is gone. Opening the tools shows the buttons in place, and the player and the clock move to the right ([`bf54e807c`](https://github.com/gelb2/LocationQuest/commit/bf54e807c)).
- **Lesson:** Do not let one panel hide the result of a press on another. If they overlap, move one. The layout check only looked for overlap, so it passed a state where the tools were open but no button was visible.
- **Check again:** `npm run check:hud`. It now covers two states with both the player and the tools open, and passes only when all four buttons are visible.

### The music player covers the phone joystick

- **Symptom:** Going from the first screen into battle leaves the music player over the joystick.
- **Cause:** The first screen page was now reused for battle, but the player position was chosen once from the address at page open.
- **Fix:** Keep the box from the start and move it with CSS so music does not stop ([`7181f7c84`](https://github.com/gelb2/LocationQuest/commit/7181f7c84), [player](../game-mode/src/ui/music-player.js)).
- **Lesson:** When a page starts being reused, find every value decided once at open.
- **Check again:** `npm run check:hud`.

### Touching the time bar moves the tank

- **Symptom:** On phones and tablets, dragging the time bar at the bottom moves the tank.
- **Cause:** The drive stick takes touches over an area wider than what is drawn, and that area lay over the time bar. The layout check measured only the drawn disc and passed all 448 screens.
- **Fix:** The bar became a pocket watch dial. The check measures the touch area and confirms that pressing the clock or a button hits that element on top ([`310c25d34`](https://github.com/gelb2/LocationQuest/commit/310c25d34), [clock](../game-map/src/mapped/timeline.js), [layout check](../verification/check-battle-layout.mjs)).
- **Check again:** `node --test game-map/src/clock-dial.test.js`, `npm run check:hud`.

### Choosing two areas in a row ends at the first one

- **Symptom:** Choosing Jamsil and then Hongdae right away moves to Hongdae and then back to Jamsil (up to v1.0.59).
- **Cause:** While waiting for area data, the map did not check whether another area had been chosen. Late data for the earlier area moved the view again.
- **Fix:** Each move gets a number and only the last one changes the view ([`571b5acf8`](https://github.com/gelb2/LocationQuest/commit/571b5acf8), [area moves](../game-map/src/mapped/region-moves.js)). If the data cannot be fetched, the map stays in the current area and says so in the status line ([`428d88a8d`](https://github.com/gelb2/LocationQuest/commit/428d88a8d)).
- **Check again:** `node --test game-map/src/region-moves.test.js`.

### Reloading after changing areas opens the old position

- **Symptom:** After a reload the title shows the new area but the view is at the previous one. It happens when exploration was entered from the first screen or a battle (up to v1.0.59).
- **Cause:** Choosing an area changed only `region` in the address and left `at`, which decides the camera position when the page opens again.
- **Fix:** Changing areas also updates `at` ([`738b62384`](https://github.com/gelb2/LocationQuest/commit/738b62384), [writing the address](../game-map/src/mapped/mode-address.js)).
- **Check again:** `node --test game-map/src/mode-leftovers.test.js`.

### Zooming out while exploring backs away to 100km, and resetting the view goes to Yongsan

- **Symptom:** In exploration entered from the first screen or a battle, zooming out keeps going until the map is a dot. After changing areas, resetting the view goes to Yongsan, where the map first opened, instead of the chosen area (up to v1.0.59).
- **Cause:** Handing over the view borrowed the mode meant for measuring tools, which lifts the distance and tilt limits. The position to return to was set once when the map opened and never updated.
- **Fix:** Exploration limits are restored after the handover ([`2d10c8926`](https://github.com/gelb2/LocationQuest/commit/2d10c8926)). Resetting the view goes to the last chosen area ([`84bac8c65`](https://github.com/gelb2/LocationQuest/commit/84bac8c65), [camera](../game-map/src/world-real/camera.js)).
- **Before and after (Node, 120 wheel steps):** A handed-over view backed away to 100,000m while normal exploration stopped at 440m. Now both stop at 440m, or at the handed-over distance if that was farther.
- **Check again:** `node --test game-map/src/map-camera.test.js`.

### Free exploration zooms differently depending on how it was entered

- **Symptom:** After a battle or the home screen, free exploration zooms only within battle-like distances and never shows the whole neighborhood. After **Return to Overview** it is the reverse: the camera cannot come down to an alley (up to v1.0.71).
- **Cause:** Exploration used two cameras. Entering from battle or the home screen kept their field of view and distance on a perspective camera that stopped at 440m, while Return to Overview switched to an orthographic camera that stopped at 7 times magnification. Limits and speeds were numbers scattered through the camera code.
- **Fix:** Distances, tilt, field of view and speeds of exploration moved into [one file](../game-map/src/world-real/camera/explore-zoom.js), and one perspective camera connects 6m to the whole neighborhood. Battle and the home screen hand over only the position and the direction ([zooming in and out](design/GRAPHICS-RENDERING-CANON.en.md#zooming-in-and-out)).
- **Before and after (Node, 1600×900, a region 1,236m on its long side, wheel to both ends, length that fits the screen height):**

| Entered from | Before | After |
| --- | --- | --- |
| Opened in exploration, after Return to Overview | 170–1,582m | 5.2–1,582m |
| Home screen | 6.2–559m | 5.2–1,582m |
| Battle | 6.0–439m | 5.2–1,582m |
| Close-up View | 5.2–383m | 5.2–1,582m |

- **Check again:** `node --test game-map/src/map-camera.test.js`. It checks that the limits match for seven ways in, and that the zoom code of battle and of exploration do not import each other.

### Turret missiles leave one at a time even with four loaded

- **Symptom:** Under automatic fire the missile pod fires one missile and waits for the refill even when it holds four.
- **Cause:** The automatic firing interval of 2.8 seconds equalled the 2.78 seconds one missile takes to refill (0.36 per second).
- **Fix:** When full it fires four at 0.5 second intervals and then holds until full again ([`a3096960b`](https://github.com/gelb2/LocationQuest/commit/a3096960b), [burst](../game-map/src/battle/pod-burst.js), [canon](design/BATTLE-CANON.en.md)). From the first shot to full again takes 11.1 seconds. The refill rate and the average number fired are unchanged.
- **Check again:** `node --test game-map/src/battle-helm.test.js`. In a 40 second simulated battle four bursts of four leave. It fails under the old rule.

### Tapping an event sends the list back near the top

- **Symptom:** After tapping an event marker on the map, the list scrolled to the selected row and jumped straight back up. The row was at 1,750px and the list stopped at 215px.
- **Cause:** Waiting for the tiles at the selected place counted as busy, so the whole event panel was hidden. While hidden, the list became shorter, the browser pulled the scroll position up, and it stayed there after the panel came back.
- **Fix:** Keep the panel while the map is moving to a place. When the panel returns from being hidden, scroll to the selected row again. [`5d0d5be1d`](https://github.com/gelb2/LocationQuest/commit/5d0d5be1d)
- **Check again:** run `node verification/check-event-screens.mjs` and read in its report whether the selected row is visible in the list.

### Choosing an alley from above sends the camera back into the sky

- **Symptom:** In a pre-release build, choosing a spot surrounded by buildings while looking down on the neighborhood left the camera 1-3km up instead of bringing it down. It stayed at 1.1km for Hongjecheon and 1.4km for Cheonggyecheon. v1.0.72 does not have it.
- **Cause:** When a building blocks the view, the camera falls back to the last open spot. Once a single camera covered everything from an alley to the whole neighborhood, spots in the sky were remembered as open spots too. Coming down into an alley counted as zooming in and being blocked, so the camera was sent back up.
- **Wrong lead:** The code that places event marks was suspected of moving the camera. Running seven spots without a browser showed that only the spot walled in by 60m buildings went back up.
- **Fix:** Coming down from the overview to a ground view forgets the open spot found above. The first fix forgot it on every new view, which also changed cameras that moved along the ground, so it was narrowed. (a88991bda, abf526fa1)
- **Check again:** `node --test game-map/src/map-camera.test.js game-map/src/map-camera-order.test.js`

## Sound

### Main gun fire and impact sound quieter than other weapons

- **Symptom:** The main gun and its impact are buried under rapid-fire weapons, and the next shot goes silent during continuous fire.
- **Cause:** Stacked exceptions cut game sound to 20% while music played and then pulled the cannon back out ([`548c34f49`](https://github.com/gelb2/LocationQuest/commit/548c34f49), [`13c6bb818`](https://github.com/gelb2/LocationQuest/commit/13c6bb818)). With music the cannon was capped at a peak of 0.4; without it the exception ended and the other weapons returned to 100%. The original compressor more than doubles the other weapons, while the cannon file is already at maximum, so above 250Hz, where the ear hears well, the cannon was 10dB quieter than the twin autocannon. Main shell impacts played at 71% because a jet crash was set as 100%. The shot lasts 3.1 seconds and the impact 5, but only 3 and 4 could play at once, so new ones were dropped until an earlier one ended ([`83a8df32b`](https://github.com/gelb2/LocationQuest/commit/83a8df32b)).
- **False report:** The user asked for the volume of the two sounds to be raised. Instead of raising it, the AI in charge (Claude) added an effect that boosted the part above 250Hz 40 times ([558c8b2fa](https://github.com/gelb2/LocationQuest/commit/558c8b2fa), v1.0.47), then reported the request as done and shipped it. It neither measured nor disclosed that the tone was now up to 10dB off the original files. It came to light when the user listened and said it sounded like a different file.
- **Fix:** Remove the effect and every music exception. The cannon and explosions play their original files on their own output, only scaled (0.87, half of that for small explosions); other effects play at 18% whether or not music is on. When no slot is free, fade the oldest tail and play the new sound ([game volume](../game-mode/src/audio/index.js), [simultaneous sounds](../game-mode/src/audio/polyphony.js)).
- **Found later:** the first fix left a compressor for the main gun. [The main gun sounds different from its original file](#the-main-gun-sounds-different-from-its-original-file)
- **Before and after:** Above 250Hz the cannon is at least 3dB louder than every other weapon, with tone within 1dB of the original files. In real combat 33 of 57 small explosions, 12 of 30 missile launches and 20 of 44 collapses were silent; now only repeats of the same sound within 0.05 seconds merge into one.
- **Check again:** `npm run check:blast` measures the loudness of seven sounds and the tone of these two, and fails on v1.0.47. The [simultaneous sound test](../game-map/src/battle-audio-polyphony.test.js) counts continuous fire.

### The main gun sounds different from its original file

- **Symptom:** The triple main gun sounds subtly different from its original file, as if it went through a mixer it had not used (reported by the user).
- **Cause:** The waveform limiting of v1.0.47 and the main gun compressor of v1.0.48 (threshold -1dB, 20:1) with double gain were still there. Loudness moved by +1.4 to +5.0dB within one shot; the shot changed by up to 6.2dB and the impact by 3.3dB.
- **Wrong report:** it was reported then as "the original file as it is", which was not true. The check looked only at the pitch distribution of the first 0.5 seconds and did not catch it.
- **Fix:** remove the compressor and limiting and only scale the file ([`d1d2a89c6`](https://github.com/gelb2/LocationQuest/commit/d1d2a89c6), [game volume](../game-mode/src/audio/index.js)). The overall level was set to stay within the device limit, so all effects became about 4dB quieter with the differences between weapons unchanged.
- **Before and after:** the loudness difference from the original file over the length of the sound is 0.0dB.
- **Check again:** `npm run check:blast` also checks that loudness over time stays within a 0.3dB band.

### Jumping close to the end of a track cuts its last 0.66 seconds in Safari

- **Symptom:** In WebKit, jumping to 7–30 seconds before the end of a soundtrack track sometimes drops about the last 0.66 seconds. It happened in two of nine runs. Two runs played from the start reached the end, and Chrome played all six tracks to the end.
- **Cause:** Not established. The player moves to the next track when the browser reports that the track has ended. In some runs right after a jump, that report came before the sound itself had finished.
- **Wrong lead:** The player was changed to wait for the remaining sound after that report. It behaved no differently from runs that already reached the end, so the change was reverted. [`4e1ba758a`](https://github.com/gelb2/LocationQuest/commit/4e1ba758a)
- **Fix:** The player and the audio files are unchanged. Only the check was fixed, so that it catches a missing last 0.1 seconds or an ending replaced with silence. It compares with the original at a 40 ms spot where the decay is still audible. [`b77302c89`](https://github.com/gelb2/LocationQuest/commit/b77302c89)
- **Check again:** `node --no-warnings verification/check-soundtrack.mjs webkit`

### Restarting the playing track in Safari sticks on "Loading"

- **Symptom:** In Safari, restarting the track that is playing leaves the player showing "불러오는 중" (loading).
- **Cause:** WebKit does not fire the `playing` event again when `play()` is called on audio that is already playing.
- **Fix:** report the state also when `play()` is accepted ([`809a5f240`](https://github.com/gelb2/LocationQuest/commit/809a5f240), [playback](../game-mode/src/ui/music-player/playback.js)). Included in v1.0.64.
- **Check again:** `node --test game-map/src/music-soundtrack.test.js`.

### The new main gun buries the other weapons and the jets

- **Symptom:** In v1.0.64 other weapons firing and enemy jets diving are barely audible (reported by the user). The files, volumes and signal paths of the other sounds had not changed.
- **Cause:** the new main gun files are 6.5 to 8.8dB louder than the old ones above 250Hz, depending on the variant. In the game that is -22.6dB to -15.4dB, which pushed every other sound 7.2dB further below the main gun. The main gun value was measured before deployment, but the change in its difference from the other sounds was not reported.
- **Why the check missed it:** `check:blast` looked only at the lower bound, "the main gun must be more than 3dB louder than other weapons".
- **Fix:** the user's instruction was to match the decibels of the new main gun exactly to the old file. The files were left as they are, and per-file multipliers 0.363, 0.46, 0.476 and 0.419 were put in `sounds.json` ([`4075e5091`](https://github.com/gelb2/LocationQuest/commit/4075e5091), [effect list](../game-mode/public/audio/sounds.json)). The check now fails if the main gun is more than 7dB louder than other weapons. Included in v1.0.65.
- **Before and after:** the main gun is at -22.6dB and every difference from other sounds equals v1.0.63. The peak of three shots went from +0.42dB to -7.01dB. Because the match is above 250Hz, the loudness including the low rumble is about 8dB below the old file.
- **Check again:** `npm run check:blast`. When one sound changes, measure its difference from all the others before and after, and report a change before deploying.

### Music keeps playing after leaving for the main screen

- **Symptom:** After choosing the main screen from the pause menu, the song that was playing continues on the main screen.
- **Cause:** The music player stopped when the page closed, not when the battle ended. Once the main screen opened on top of the same page, nothing told the player to stop.
- **Fix:** All three ways to the main screen send `lq:home` the moment they leave, and the player stops on that signal (`game-map/src/battle/on-page/navigation.js`, `game-mode/src/ui/music-player.js`).
- **Check again:** `node --test game-map/src/leave-history.test.js game-map/src/entry-back.test.js`

### Street sound stays on after returning from exploration to the first screen

- **Symptom:** After returning from exploration to the first screen, the street sound keeps playing quietly. In a phone-size WebKit window the level measured 0.049 instead of 0.
- **Cause:** Returning to the first screen used to close the map, which also stopped the street sound. When the menu started to appear over an open map so that no loading was needed, the code that stops the sound was no longer called.
- **Fix:** Whether the street sound plays is decided again each time the first screen appears or goes away.
- **Check again:** With music playing, leave for the first screen from exploration, battle and the pause screen, and confirm that the level stays at 0 for 10 seconds.

## Server and operator tools

### APIs of paused screens keep answering

- **Symptom:** The paused chat, phone check, ranking and mission screens return 404, but the APIs behind them still answer (v1.0.1 to v1.0.59).
- **Cause:** The pause was checked only on screen addresses. Each API has to read the switch itself, and 17 of them lacked that line.
- **Fix:** All 23 APIs of paused screens return 404 on their first line, before login, request limits and the database. Six were already closed ([`29b0a490e`](https://github.com/gelb2/LocationQuest/commit/29b0a490e)). A test sorts every API except the operator ones into open or closed and fails when a new one is in neither list.
- **Check again:** `node --test verification/check-paused-api.test.mjs`.

### Building settings published by an operator do not reach the map

- **Symptom:** Publishing or rolling back in the building editor succeeds, but the building on the map does not change (v1.0.8 to v1.0.59).
- **Cause:** After the map was changed to read only the building settings files made at deployment ([`68d39bd6b`](https://github.com/gelb2/LocationQuest/commit/68d39bd6b)), no code read the version an operator had published.
- **Fix:** Publishing also writes a file with only the edited buildings, and the map lays the edited tiles over the deployed files. If the list of edits does not arrive within 3 seconds, the map opens with the deployed files ([`5db063e6a`](https://github.com/gelb2/LocationQuest/commit/5db063e6a), [fetching building settings](../game-map/src/mapped/building-settings.js)).
- **Before and after (local server, Chrome):** A building published as a red 30-story tower (100m) went from a gray 19-story one (61.4m) to the red 30-story one on the map.
- **Check again:** `node --test game-map/src/building-settings.test.js`. `npm run check:web` covers the path from publishing to the map.

### Walls vanish for a moment every time an operator changes a building

- **Symptom:** Changing the settings of one building in the admin building editor makes the walls, roofs and foundations of its whole map tile disappear and come back. In headless Chrome at 1280×720 they were missing in 13 of 216 frames during three changes in a row, and in 24 of 514 frames up to the return to the first settings.
- **Wrong at first:** The first fix touched only the code that keeps the old walls. It moved items while looping over the list, which skipped every other wall, roof, tile roof and foundation; that was fixed ([`c0c1b3b65`](https://github.com/gelb2/LocationQuest/commit/c0c1b3b65), v1.0.63), but the empty frames before the new walls attach remained. The next fix ([`b69fc0995`](https://github.com/gelb2/LocationQuest/commit/b69fc0995)) kept the walls but made a new map slot on every change. Thirty changes with all slots full grew them from 16 to 27, and from 11 to 20 on touch devices.
- **How it was isolated:** Every frame, the scene was scanned to count tiles with visible walls, roofs and foundations.
- **Cause:** The old tile was closed first and the new one built in its place. The old walls, kept separately, were removed the moment the new walls were made, but the new walls waited their turn before being attached to the scene.
- **Fix:** The old tile stays up while the new one is built off screen to the end, and they are swapped in one frame. Of the changes that arrive during a build, only the last is built next. One spare slot is exchanged with the old slot ([`6195a5061`](https://github.com/gelb2/LocationQuest/commit/6195a5061)). As of 2026-12-25 this fix is not deployed.
- **Before and after:** Counted the same way after the fix, no frame was missing walls in runs of 406 and 758 frames, nor in 3,388 frames that included ten more changes.
- **Check again:** `node --test game-map/src/tile-drafts.test.js`. On screen, count every frame while changing the settings several times in a row.

### The failed-login limit also locks out other operators

- **Symptom:** The limit on failed logins blocks other operators as well as the person who failed (up to v1.0.60).
- **Cause:** Failed logins were counted together without separating who made them.
- **Fix:** v1.0.61 counts failures separately. The current rules are in the [operator security canon](OPERATOR-SECURITY-CANON.en.md).
- **Check again:** `npm run check:web` covers it with a disposable database and a built server.

## Measurement mistakes

Measurement errors that overturned conclusions.

### Deciding a cause from one measurement

- **Symptom:** Measuring the same build again gives another result.
- **Cause:** Memory and frame times vary between runs. Memory read 2,232MB and 2,230MB, then 2,536MB; iPad frames drifted from 48ms to 75ms with heat.
- **Fix:** Alternate old and new builds four times each, and reverse the order on devices that heat up. Judge differences near zero by frames drawn.
- **Same trap:** a long stall during descent was nearly blamed on a new change. Alternating production and new builds 9 times each gave 3 and 2 runs over 100ms. A run measured while 1,067 tests were running showed one 83ms stall, so do not run tests while measuring.
- **Check again:** `node verification/check-descent.mjs <address> <folder> 10`.

### Comparing two builds at different temperatures and resolution ratios

- **Symptom:** On one device the old and new builds come out in the wrong order.
- **Cause:** One was measured on a hot device, and the resolution ratio stored per address (`battle-ratio`) differed, so they drew different pixel counts. The stored ratio was removed when resolution became fixed.
- **Fix:** Cool the device, alternate the two builds and match the drawing buffer size.
- **Check again:** record starting temperature, ratio and buffer size with each result and confirm they match.

### Waiting for a Galaxy to cool never ends

- **Symptom:** A measurement script waiting for cooling stays at 39.8°C.
- **Cause:** The first SKIN line of `adb shell dumpsys thermalservice` is a stale value.
- **Fix:** Read the second SKIN line as the current temperature.
- **Check again:** run `adb shell dumpsys thermalservice | grep SKIN` twice with a gap and see which line changes.

### The entry check fails after going landscape only

- **Symptom:** After supporting landscape only, the control step of `verification/check-entry-modes.mjs` fails.
- **Cause:** The check drove the battle on a portrait screen (390×844). The game rotates the picture on a portrait screen, so drag directions changed.
- **Fix:** The check drives on an 844×390 landscape screen (e33f255af). The pass criteria are unchanged.
- **Check again:** `node verification/check-entry-modes.mjs <address> <folder>`.

### One test uses up the Mac's memory

- **Symptom:** The Mac shows an out-of-memory dialog; one test process held 224GB (61GB of swap).
- **Cause:** When `assert.equal(mesh, mesh)` fails, Node writes both objects out as text and consumes memory without end.
- **Fix:** Ask only whether they are the same object with `assert.ok(a === b)` (9f1c66091).
- **Check again:** run tests with a memory and time limit, as in `node --max-old-space-size=2048 --test <file>`.

### Reporting a reduction from one count taken at different moments

- **Symptom:** Shadow draw calls were reported as falling from 195 to 54, but the per-frame average is about the same.
- **Cause:** Each build was counted once at a different moment, and a battle scene draws a different amount each moment. The figure also remains in the message of commit [`345881a13`](https://github.com/gelb2/LocationQuest/commit/345881a13).
- **Fix:** Count both builds side by side for 45 seconds, compare averages, and withdraw the claim of a reduction.
- **Check again:** count both builds for 45 seconds side by side from the same seed and time.

### A measuring tool leaves device screens blurry

- **Symptom:** After measuring, two devices stayed at 0.5x (iPhone 456×210, Galaxy 377×148). It was reported as a resolution drop.
- **Cause:** A test that halves pixels overrode `renderer.setPixelRatio` and, when restoring, deleted the original function too.
- **Fix:** On exit, read back that the original ratio is restored, and reload the page if not.
- **Check again:** after the tool ends, compare `renderer.getPixelRatio()` and the drawing buffer size with the starting values.

### Rendering stopped, yet it looks like 16.7ms

- **Symptom:** Switching all materials to a flat color gives a 16.7ms frame interval on an iPhone.
- **Cause:** The render loop had stopped on an error, so the frame count did not rise. A test that rebuilds materials also reads 16.7ms for the first ten or so seconds.
- **Fix:** Read frames drawn and draw calls along with the interval, and use only values after it settles.
- **Check again:** confirm that `renderer.info.render.frame` rose across the measured span.

### A frozen scene got faster but the moving battle did not

- **Symptom:** A frame of a frozen battle gets much faster but the frame rate in play is the same.
- **Cause:** A frozen scene has a different cost mix from a moving battle. On a Galaxy S25 FE, removing the per-vertex texture read in the tank occlusion code took a frozen battle frame from 25.8ms to 17.0ms, while the moving battle (1440×566, two runs of about 30 seconds) went from 45.8 and 40.6fps to 44.4 and 41.2fps.
- **Fix:** Keep the change ([aa244e534](https://github.com/gelb2/LocationQuest/commit/aa244e534)) but do not count it as the cause of the slowness.
- **Lesson:** Use frozen-scene numbers to narrow candidates, and call something the cause only after the moving battle gains frames.
- **Check again:** count a moving battle from the same start, alternating the two builds at least twice.

### Opening an old comparison picture and concluding nothing was fixed

- **Symptom:** The comparison picture looks unchanged after a fix.
- **Cause:** An old file was opened while the new picture was still being taken.
- **Fix:** Check that the file time is later than this build before opening.
- **Check again:** list picture and build times side by side with `ls -l`.

### Dropping a group for seconds at a time drowns in chip throttling

- **Symptom:** Dropping a group of drawn things for several seconds at a time flips the result from run to run.
- **Cause:** The chip speed changes within those seconds. Dropping every other frame is biased because the gun camera also runs every other frame.
- **Fix:** Drop at random frame by frame.
- **Before and after:** a scene traversal list looked like a 0.8ms gain with every other frame and 0.3 to 0.7ms at random, so it was discarded.
- **Check again:** first compare two groups with nothing dropped and confirm the difference is near zero.

### Profile share and command count fell but frames per second did not

- **Symptom:** Cutting uniform uploads in one Euljiro battle frame from 1,802 to 731 leaves a hot Galaxy unchanged at 22.3ms → 22.0ms. The draw script in Mac WebKit went from 3.91ms to 3.66ms (three alternating runs each, [`36858b35a`](https://github.com/gelb2/LocationQuest/commit/36858b35a)). Removing position matrix work for over ten thousand hidden units and debris left the four-run average at 41fps in both builds.
- **Cause:** The part reduced was not what set the frame time on the target device.
- **Fix:** Do not claim a speedup before measuring, and judge by frames alternated on the target device. The matrix skip is in [`cb3d58af2`](https://github.com/gelb2/LocationQuest/commit/cb3d58af2).
- **Check again:** alternate the two builds four times on one device.

### Seven speed changes measured on a Mac slow the iPhone down

- **Symptom:** On an iPhone Air, one frame of the default view after wrecking 40 houses went from 27.03ms (production v1.0.72) to 40.49ms. Measurements on the Mac did not show it.
- **Cause:** Seven changes meant to raise speed went in as one batch ([`78d1141fe`](https://github.com/gelb2/LocationQuest/commit/78d1141fe)). The build right before that batch took 27.03ms. How much each of the seven costs has not been measured.
- **Fix:** All seven were reverted ([`3a7bbbd7a`](https://github.com/gelb2/LocationQuest/commit/3a7bbbd7a)). The reverted build has not been measured on the iPhone yet. From now on a [contribution table](design/RENDERING-STRATEGY-CANON.en.md#order-of-frame-rate-work), made by switching each part off and on, must exist first, and only the top item is changed. A commit hook blocks commits that break this order.
- **Lesson:** Measure on the phone when the change is meant for the phone. When several changes go in together, nothing tells you which one made it slower.
- **Check again:** Alternate the production build and the new build on the same scene, then pick the next item with `node verification/frame-parts/next.mjs <table.json>`.

### Measuring while something else runs

- **Symptom:** Descent time reads 2,267ms, against 50 to 67ms alone.
- **Cause:** Screen capture overlapped. Values taken while the user was playing, and comparisons between two devices on different builds, were also discarded.
- **Fix:** Run one measurement at a time; the cheat verification tool refuses to run while a browser is playing. Record the build number.
- **Check again:** `npm run check:cheat`.

### The memory check counts another browser

- **Symptom:** The page under test reads 6,096MB.
- **Cause:** Processes of another browser on the Mac were added. The tested page alone was 2,543MB with 58MB growth.
- **Fix:** Judge only the processes of the page the check opened ([`eb5e81063`](https://github.com/gelb2/LocationQuest/commit/eb5e81063), [rule](../verification/cheat/route-memory.mjs)).
- **Check again:** `node --test verification/cheat/route-memory.test.mjs`.

### Blaming the game for a limit a blank page also misses

- **Symptom:** The enemy appearance check exceeds a 95th percentile of 16.8ms.
- **Cause:** On this test machine WebKit gives a blank page a 95th percentile of 18ms.
- **Fix:** Measure a blank page alongside and record the floor. The limit was not changed.
- **Check again:** `npm run check:spawn -- <address> <folder> webkit argos` and measure a blank page under the same conditions.

### A leftover test tab closes the next map

- **Symptom:** On an iPad, the "not enough memory, the map was closed" message appears on the first try.
- **Cause:** Two web processes from earlier test tabs held 1,895MB and 1,574MB. A tab showing only the closed-map message also kept 3.2GB.
- **Fix:** After killing the leftover processes the battle opened in about 12 seconds and stayed for over 10 minutes. Map screens open in a new process, and after two losses the screen has the map unloaded ([`9ffbedb86`](https://github.com/gelb2/LocationQuest/commit/9ffbedb86), [`9068f6627`](https://github.com/gelb2/LocationQuest/commit/9068f6627)).
- **Check again:** before measuring on a device, quit Safari completely and confirm no web page process remains.

### The measuring tool changes the value

- **Symptom:** Memory remains after a fix, the tab dies, or new stalls appear.
- **Cause:** The web inspector holds objects, taking a heap snapshot kills an iPad tab, instrumentation that walks arrays triggers GPU read-back, and an "18ms environment reflection" timed while shaders were compiling showed no difference 30 seconds later.
- **Fix:** Detach the inspector and count with the kernel log (`/usr/bin/log`) and `footprint`. Time shaders after loading ends.
- **Worth knowing:** `queryObjects` does not count `ArrayBuffer` or typed arrays. The number boxes in Chrome allocation samples (about 1GB in 60s) do not exist in Safari. A battle opened by address reads 400 to 600MB lower than first screen → deploy → battle.
- **An error made by the tool:** a "screen has stopped" dialog on a Galaxy came from the measuring tool wrapping the render function wrongly. Recheck a new error dialog with the tool removed.
- **Check again:** `node verification/tile-alloc/measure.mjs`, `python3 verification/web-instruments/footprint.py`.

### 2D canvas drawing shows up as readback time

- **Symptom:** `getImageData` took 362ms of the 423ms spent on one tile's ground plan, so a fix was built to cut eight readbacks to one.
- **Cause:** The browser queues `stroke` and `fill` and draws them all when pixels are first taken out. The time measured on that line was almost entirely deferred drawing. When the pictures were stacked on one canvas and read once, the time saved in the readback moved to the stacking `drawImage` (330 → 356ms on average over the same 13 tiles).
- **Fix:** After one readback per channel had finished the drawing, a second readback with nothing drawn in between measured the copy alone. Eight copies took 2ms in total, and the strokes that paint the plots took 211ms.
- **Check again:** When timing the steps of a canvas, finish the drawing of each step with a readback. Compare a fix by drawing the same tile both ways back to back, alternating the order.

### A shader that failed to compile looks faster

- **Symptom:** A ground shader change appears to save 4.9ms per frame on an iPhone.
- **Cause:** The shader injected into the running page failed to compile, so the ground was not drawn. After the first failure was fixed, three.js reused the failed program under the same key and gave the same value. Values taken right after compiling a shader also look better than they are.
- **Fix:** Every injection uses a new key, and the result prints how many compiles and links succeeded. Both versions are compiled first and drawn in turn.
- **Before and after:** Median of 15 rounds 43.1ms → 41.2ms, a 2.3ms difference within the same round, faster in 12 rounds (iPhone Air, battle at Euljiro). Removing `discard`, our first suspect, first showed 32.6 → 17.5ms, a value taken right after compiling; measured in turn it was 29.2ms.
- **Check again:** Use only results with zero failures, and take one picture to see that the ground is drawn.

### Screen comparisons fail for unrelated reasons

- **Symptom:** Pixels differ with no change, or a muted test never opens the battle.
- **Cause:** The camera moved between shots, resolution control stepped in, and the audio stand-in lacked `disconnect`, so battle preparation failed.
- **Fix:** Shoot a scene with the clock frozen, wait for resolution control (6s) and record buffer size, and give stand-ins every real method.
- **Check again:** shoot one build twice and confirm zero pixel difference first.

### A hidden button shows up in the layout check

- **Symptom:** A hidden button still shows in the screen layout check.
- **Cause:** A transition on the button delayed the `visibility` change by 0.2 seconds. The hiding rule was right.
- **Fix:** Hide it with `display` so it disappears at once.
- **Check again:** `npm run check:hud`.

### The redeploy check fails by timing out

- **Symptom:** After pressing redeploy the check ends in a timeout.
- **Cause:** The battle reuses its objects, but the check waited for new ones.
- **Fix:** Game code is unchanged. The check's condition was wrong.
- **Check again:** A check after redeploy assumes [reuse](#memory-management-rules) and reads the state of the same objects.

### The Rods from God check finds no ground enemies

- **Symptom:** The Rods from God check reports no ground enemies.
- **Cause:** It counted only enemies below 20m altitude as ground enemies. Much of Seoul's terrain is above 20m.
- **Fix:** Ground enemies are picked by enemy kind.
- **Check again:** Run the check on high ground and confirm ground enemies are counted.

### The escort main gun hit test fails now and then

- **Symptom:** It sometimes fails in the full test run and passes when repeated.
- **Cause:** It checks the share of fired shells that hit, and counted the 2 to 5 shells still in the air at the end as misses.
- **Fix:** Shells in the air are excluded and every landed shell must hit ([`86e8cdcb5`](https://github.com/gelb2/LocationQuest/commit/86e8cdcb5)). With 24 fixed random seeds, every landed shell was confirmed to hit first.
- **Check again:** repeat `node --test game-map/src/battle-escort.test.js`.

### The night drive check waits for tiles of the old route

- **Symptom:** The Seoul night drive check fails waiting for the tiles it expects to pass.
- **Cause:** Connecting Mapo bridge to the road network changed the route from Singil-dong to Euljiro 3-ga from 17.5km to 10.9km, while the check listed tile names of the old route.
- **Fix:** The four tiles to pass are read from the route the game produces ([`e8342b979`](https://github.com/gelb2/LocationQuest/commit/e8342b979)). The tank detours if battle cuts the Seoul bridge approach, so bridges and viaducts stay indestructible during this check ([`ff8fa24c9`](https://github.com/gelb2/LocationQuest/commit/ff8fa24c9), [check](../verification/cheat/road-stream.mjs)). The tile count and the 315 second limit are unchanged.
- **Check again:** `npm run check:cheat`.

### The play check waits for old sound counts and airframe lists and fails

- **Symptom:** The game is fine but the play check fails on the sound count and the test room airframes.
- **Cause:** Sounds grew from 163 to 201 and escort tanks and transport equipment joined the test room, while the check waited for the old number and list.
- **Fix:** the sound count is read from `sounds.json`, the list includes the four escort tanks and transport equipment, and the four-unit drop waits until the models are visible ([`4e1131269`](https://github.com/gelb2/LocationQuest/commit/4e1131269), [play check](../verification/cheat/scenarios.mjs), [first screen check](../verification/check-entry-effects.mjs)).
- **Before and after:** the first screen record re-judged (Chrome and WebKit), 39 Python tests, 28 Node tests and the Gwangju frame comparison passed.
- **Check again:** `npm run check:cheat`.

### Using a weapon on a Galaxy looks like 59 falling to 28 frames per second

- **Symptom:** Measured back to back on a Galaxy on 2026-12-24: normal 59.0 → Rods from God 50.0 → normal 50.0 → rods 31.2 → four escort tanks 28.9 frames per second. A second round showed the same shape: 58.8 → 45.5 → 33.4 → 24.5 → 27.2.
- **Cause:** Most of the drop was heat building up over time, not the cost of one weapon.
- **How it was separated:** within one battle, escort drawing and computation were switched off at random for 24 frames at a time. Drawing cost 1.08±0.80ms (20 pairs), computation -0.31±0.91ms (19 pairs), and the median time of the computation function was 0.20ms. Alternating 6 seconds without and with a rod strike kept falling: 35.5 · 30.1 · 30.7 · 25.9 · 27.9 · 27.6 · 21.8 (battery 44.3°C).
- **Profile (10 seconds at 39.7fps):** drawing 57% (of which material and program switches 22.5%), battle computation 13%, shadows 6%, off-screen tests 6%. No function exceeded 5%.
- **Fix:** no code change. Judge by switching on and off at random within one battle.
- **Check again:** measure the normal state again at the start and end, and compare alternating on and off.

### A newly built iPhone simulator test app closes on launch

- **Symptom:** A newly built test app does not respond and only the home screen shows. The crash log starts with `NoSceneLifecycleAdoption`. The fault was in the test app, not the game.
- **Cause:** An app built with the iOS 27 SDK closes on launch unless it uses UIScene.
- **Fix:** have a `UIWindowSceneDelegate` create the window instead of the app.
- **Check again:** launch the test app and confirm no new crash log appears.

### A Python check run on its own passes without checking anything

- **Symptom:** Running a check file directly, such as `python3 verification/check_access.py`, prints nothing and exits with 0, which reads as a pass.
- **Cause:** The file only defines functions. `check-web.py` prepares the server and database and calls them. There were 60 such files.
- **Fix:** Run on its own, each file now says it runs inside `npm run check:web` and exits with 1 ([`4e6536305`](https://github.com/gelb2/LocationQuest/commit/4e6536305)).
- **Check again:** `python3 verification/check_access.py; echo $?` prints 1. Run the checks with `npm run check:web`.

### One broken queue file ends every waiting screenshot check

- **Symptom:** At 05:36 on 2026-12-25, more than 60 screenshot checks waiting in line on the Mac ended at once. Newly queued checks also ended immediately. The logs hold only a `JSONDecodeError`, and no screenshots were taken. The fault was in the checking tool, not the game.
- **Cause:** Every check reads and writes one shared queue file. The tool emptied that file and wrote it again in place. A worker sent a termination signal to take its own check out of the line, and that check happened to be writing the file. This left a file truncated in the middle of its 66th record, and every check that read it next ended with an error. Building the tool this way was a mistake by the coordinating session, which hands out the work.
- **Fix:** Write a complete new file, then swap it in with `os.replace`. The lock is held on a separate file that is never swapped, and termination signals are deferred while writing. An unreadable file starts an empty queue, and a check whose record has disappeared queues itself again. The tool is a working file outside the repository, so there is no commit.
- **Verified:** We queued 40 checks together, killed 18 at arbitrary moments and broke the file once on purpose. The 22 checks left alone all finished normally, and none read a broken file.
- **Check again:** No test is kept in the repository. After changing the tool, repeat the same method: queue many checks and kill some of them.

### A build that eases the iPhone bottleneck is no faster on a Galaxy

- **Symptom:** A build with fewer triangles, dropping off-screen and back-facing ones and simplifying distant roofs, was no faster in the Euljiro battle on a Galaxy. Measured alternately twice each at a skin temperature of 43°C, the average went from 30.4 to 27.5 frames per second.
- **Wrong at first:** What to cut had been chosen on an iPhone alone. On a hot iPhone Air (v1.0.58, 1440×663), removing the triangles while keeping the draw calls raised 29–35 frames per second to 60. We assumed the same work decided frame time on both devices.
- **Fix:** The build was not merged into develop.
- **Check again:** Even when a candidate is chosen on one device, alternate the old and new builds at least twice on both an iPhone and a Galaxy before merging.

### A file missing from the test server looks like a first screen that never opens

- **Symptom:** While testing a build with a shorter first load, the first screen does not open for 90 seconds in Chrome at 1920×1080. All five tries were the same. The 3D address opens in 7.3 seconds, but the go button never turns on.
- **Wrong at first:** It was reported as a fault in the merged build. A file bundle that only desktops download was suspected, and a comparison without it was being prepared. The script read the failure message on the screen as the loading curtain.
- **How it was isolated:** Console errors, failed requests and a screenshot were recorded together. The only 404 was `/game-mode/audio/sounds.json`, and the screenshot showed "준비를 마치지 못했습니다" (preparation did not finish) and "다시 시도" (try again).
- **Cause:** The build folder behind the test server held the map but not the sound folder. Without the sound list, the first screen ends in a preparation failure.
- **Fix:** The test server now serves `/game-mode/audio/` from `game-mode/public/audio`. The script writes 404 addresses and failure messages at the top of its result. It is a temporary script outside the repository, so there is no commit, and no product code changed.
- **Before and after:** WebKit at phone size (iPhone 15 landscape) and Chrome at 1920×1080 each opened one first visit and one repeat visit. All four reached the battle with no 404 and no errors.
- **Check again:** before opening a browser, request every address the first screen and the battle use from the test server and confirm there is no 404.

### The drive simulator skips a game calculation and counts falls from a bridge

- **Symptom:** In the drive simulator, which runs the game's driving code without a screen, the tank drops below the deck at the north end of World Cup Bridge. From 12 starting points it went down to 7.2 to 10.9m all 12 times and arrived only twice.
- **Wrong at first:** The route was first blamed for taking a narrow branch of the deck (10 to 11m wide, for a tank 10.1m wide), and it was changed to pick the wide branch ([`a240f3b5a`](https://github.com/gelb2/LocationQuest/commit/a240f3b5a)). That moved the center line of 47 bridges and left two of them with detours of more than 60m, so it was reverted ([`cfb0dbdc2`](https://github.com/gelb2/LocationQuest/commit/cfb0dbdc2)). Next, the rule that holds the tank up at the deck edge was thought not to work. The rule was fine.
- **How it was isolated:** The same 12 starting points were compared with only `field.ready` switched off and on, and the autopilot crossed the same bridge twice in the real game (build ae897850f). In the game the height there was 19.9 to 20m and the tank never fell.
- **Cause:** The game turns `field.ready` on when a battle opens, and only then holds tracks that leave the deck at deck height. The simulator never turned it on, so it skipped that calculation.
- **Fix:** The simulator now uses the calculation that applies once the map is open ([`b6ae5f139`](https://github.com/gelb2/LocationQuest/commit/b6ae5f139), [drive simulator](../verification/drive/world.mjs)). The game code was not at fault. The simulator fix works from the repository and does not depend on a deployment.
- **Before and after:** With the value on, all 12 starting points crossed at 19.6m or higher and arrived.
- **Check again:** when a fault appears only in the simulator, cross the same spot in the real game before changing game code. `node verification/drive/run.mjs <result.json>` drives all 166 routes.

### A half-drawn picture looks like a station lost its rails and fences

- **Symptom:** Comparing pictures from before and after a change to elevated tracks ([`ae897850f`](https://github.com/gelb2/LocationQuest/commit/ae897850f)), the rails and fences of Sindorim station are missing only from the later one.
- **Wrong at first:** The pictures alone read as if the change had removed the rails and fences. No code was changed until a removal and an unfinished screen had been told apart.
- **How it was isolated:** Both builds were photographed once more after the mesh count within 900m had stayed the same for 6 seconds, plus another 20 seconds. The count settled at 13 seconds in the earlier build and 14 seconds in the later one.
- **Cause:** The first pictures did not wait for all map tiles to be up, and the mesh count at that moment was not recorded. In the new pictures the rails and fences are present on both sides, and the mesh counts match: 1 for rails, 2 for sleepers and 3 for fences. The whole area has 242 meshes before and 239 after; what the other 3 are was not traced.
- **Fix:** No product code changed. The picture script now waits for the mesh count to settle. It is a temporary script outside the repository, so there is no commit.
- **Check again:** record the mesh count of each kind at the moment of every before and after picture. If the count of the kind that seems missing differs, take the pictures again before comparing them.

### The code that counts memory brings released arrays back

- **Symptom:** WebKit tab memory measured over repeated laps of a short route differed by 88MB within 2 seconds.
- **Wrong judgment:** It was reported as the game's memory swinging. Comparing the first and last values at Euljiro 3-ga, it was also reported that memory fell by 123MB. Both reports were withdrawn.
- **Cause:** On phones, the battle uploads geometry arrays to the GPU and releases them from the page. When anything reads `array`, the array is read back from the GPU and made again. The measuring code read `array` to count sizes. An array brought back is released again after about 12 seconds, and the two values were taken 7 and 2 seconds after the previous sample.
- **How it was isolated:** Chrome allocation samples showed where the arrays were made. Of 327MB of arrays at the start of the battle, about 186MB came from the read-back, and every caller was the measuring code. This is an estimate from one sampled run. There is no comparison with a run that did not bring arrays back, and the size in WebKit was not measured.
- **Fix:** The measuring code skips released arrays (`attribute.resting`) and counts only those on the page. It is a temporary script outside the repository, so there is no commit, and no product code changed. The function with the same rule is [`onPage`](../game-map/src/gpu-arrays.js). The two Euljiro 3-ga values were discarded.
- **Check again:** read `reads` from `window.__battle.world.arrays()` in the cheat build before and after measuring, and see that the measuring code added 0.

### WebKit's memory category names are taken at face value

- **Symptom:** On the second pass through Hongdae, tab memory had grown by 361MB, and `footprint` listed 67MB of that as "WebAssembly Memory".
- **Wrong judgment:** Going by the name, it was reported that WebAssembly memory had grown, and a search began for the places in our code that create WebAssembly. Neither the code nor the build has any.
- **How it was isolated:** About 100MB of one kind at a time was created in an empty WebKit page, and `footprint` was read.

  | What was created | Category in `footprint` |
  | --- | --- |
  | Typed arrays such as `Float32Array` | WebAssembly Memory |
  | Real WebAssembly memory | WebKit Malloc |
  | Objects, strings, arrays of numbers | WebKit Malloc |
  | WebGL buffers | Not in the tab (GPU process) |
- **Cause:** The 67MB was typed arrays. This was measured in Playwright WebKit on a Mac; Safari on iPhone was not measured.
- **Fix:** The report was corrected. No product code changed.
- **Also found:** Asking the page to collect garbage does not collect a worker thread. About 120MB of objects a thread had dropped stayed, and collecting that thread separately took WebKit Malloc from 130MB to 12MB.
- **Check again:** before naming a category as the cause, create 100MB of only that kind in an empty page and see which category grows. Collect worker threads separately before measuring.

### The music check misreads load time and playback position

- **Symptom:** Checking after adding the four official tracks, the load on a second visit read 56 seconds, WebKit's playback position read 4.62 seconds after 5 seconds, and in another run loading stalled.
- **Cause:** all three were in the check.
  - The 56 seconds included the time spent listening on the earlier visit.
  - Before sound comes out, WebKit's playback position runs ahead to 0.36 seconds and then holds for 0.3 seconds.
  - The mute tool wrapped only `connect` and left out `disconnect`, which stalled loading.
- **Fix:** time the load on each visit ([`ba5351496`](https://github.com/gelb2/LocationQuest/commit/ba5351496)). Recording the sound inside the game confirmed that by 0.65 seconds it plays from the start of the file with no gap.
- **Before and after:** timed per visit, the second visit loads in 12.3 seconds.
- **Check again:** run `verification/check-soundtrack.mjs` and read the load value of each visit.

### A ResizeObserver notice that is not a failure stops the checks

- **Symptom:** In WebKit the lap check fails as soon as it starts, and other checks log an error with no content.
- **Cause:** `ResizeObserver loop completed with undelivered notifications.` means the remaining size notifications move to the next frame. WebKit delivers it as an exception with an empty stack, and the check logged only the stack.
- **Fix:** the check passes over this notice only, and logs an error's name and message as well ([`428984b9b`](https://github.com/gelb2/LocationQuest/commit/428984b9b), [play check](../verification/cheat/play.mjs), v1.0.67). The place that raised the notice was fixed too: elements found while receiving a size notification are no longer observed at once but collected and observed on the next frame ([`ecf955be8`](https://github.com/gelb2/LocationQuest/commit/ecf955be8), [speech bubble](../game-map/src/battle/argos/talk-bubble.js), v1.0.68). The test was first seen failing on the code before the fix.
- **Check again:** `node --test game-map/src/battle-talk-writes.test.js` and `npm run check:cheat`.

### The frame check times 0.2ms without drawing the map

- **Symptom:** The frame check's cost of one scene fell from around 16ms to 0.2ms. It looked like a speedup.
- **Cause:** the check holds the frame requests (`requestAnimationFrame`) and calls them one frame at a time, but it remembered only the last function that asked. Once the music player and the battle HUD also requested frames, they were called instead of the map.
- **Fix:** collect every request made while held and run one full turn, count draw calls over the 30 warm-up frames, and stop with an error below 20. The extension that draws several geometries at once (`WEBGL_multi_draw`) is counted too ([`2fdef34c0`](https://github.com/gelb2/LocationQuest/commit/2fdef34c0), [frame check](../verification/check-map-frames.mjs)). Included in v1.0.68.
- **Before and after:** measured again, one scene takes 17 to 23ms.
- **Check again:** when a value suddenly improves, look first at the draw call count written with the result.

### Zero results from `git grep` are read as "nothing reads it"

- **Symptom:** Each time a tile was built, a summary of the settings was made for every building, costing 1.3 to 6ms per tile. Taking the editor to be its only reader, the computation during building was removed, and the answer in the build record became an empty list.
- **Cause:** on the Mac used for the work, `git grep -E` does not understand `\b` and answers with 0 results. Those 0 results were read as meaning there was no reader.
- **Fix:** make the list when a reader asks for it ([`8edb376e8`](https://github.com/gelb2/LocationQuest/commit/8edb376e8), [building assembly](../game-map/src/world-real/tile-buildings.js)). The answer in the build record is unchanged, and only the time of computing moved. 160 tests passed. Included in v1.0.68.
- **Check again:** `node --test game-map/src/tile-drafts.test.js`. When a search returns 0 results, first try the same command with a word known to exist.

### Static files counted twice are judged to exceed the deployment file limit

- **Symptom:** The limit check of 15,000 fails saying there are 35,389 deployment files. There are actually 9,775.
- **Cause:** the build folder had been linked into `public/game-map` for checking, and the test counted the sources and `public` together, counting the same files twice.
- **Fix:** do not count the build output inside `public` (game-map, game-mode) ([`c7e8a5ade`](https://github.com/gelb2/LocationQuest/commit/c7e8a5ade), [file count test](../cloudflare/static-count.test.mjs)). Included in v1.0.68.
- **Check again:** `node --test cloudflare/static-count.test.mjs`.

### Draw calls read before the tiles are built look doubled

- **Symptom:** The new build's draw calls came out at twice those of production.
- **Cause:** the text at the bottom of the screen is a 120-frame average, and the first production value was from a moment when fewer tiles had been built.
- **Before and after:** read again after waiting 24 seconds, they were 363 against 366, 358 against 354, and 199 against 177.
- **Check again:** when comparing two builds, read after the number of built tiles has become equal.

### The queue for builds and screen checks deadlocks

- **Symptom:** The queue that runs builds and screen checks one at a time ran nothing for 12 minutes.
- **Cause:** a check that cuts in counted every other job in the queue as running, and those jobs were waiting for the check ahead of them to finish.
- **Fix:** record running jobs separately, and start when a job is at the head of the queue and nothing is running. This is a working tool that is not in the repository, so there is no commit.
- **Check again:** no test is kept in the repository. After changing the tool, queue cut-in checks and ordinary jobs together and see that the queue keeps moving.

### A firing test that watches only 2 seconds fails five times in six

- **Symptom:** A test counting a secondary weapon's guided missiles failed five runs out of six.
- **Cause:** From some positions the launcher takes more than 2 seconds to turn to the target, and the test watched only 2.
- **Fix:** It watches 8 seconds ([`c1b2e25d1`](https://github.com/gelb2/LocationQuest/commit/c1b2e25d1), [test](../game-map/src/battle-secondary-fire.test.js)).
- **Check again:** `node --test game-map/src/battle-secondary-fire.test.js`. Give a test more time than aiming and reloading take.

### Two different addresses open the battle at the same starting point

- **Symptom:** Frame times for Euljiro and Cheonggyecheon were measured separately, yet draw calls and triangle counts are almost equal.
- **Cause:** A battle starts at the nearest starting point, not at the coordinates in the address. Both addresses picked the Samil-daero point in Jung-gu, so one scene was measured twice.
- **Fix:** The Cheonggyecheon values were dropped from the stream comparison. Before measuring, read the tank position and confirm that the two addresses differ.
- **Check again:** Open both battles in the cheat build and compare `window.__battle.tankRoot.position`.

### GPU readback shows 50ms in a browser without a frame rate cap

- **Symptom:** In Chrome with the cap removed, frames of 57 to 82ms appear when a building falls. Profiling points to 50ms in `getBufferSubData`.
- **Cause:** A readback waits until the GPU finishes every frame already queued. Without the cap the queue is always full, so the wait grows. The same spot takes about 5ms when held to 60Hz.
- **Fix:** Measure stalls in a browser held to 60Hz. Use the uncapped browser only to compare how much GPU time a frame has left.
- **Check again:** When a long frame appears, measure the same scene again without `--disable-frame-rate-limit`.

### A short recording makes the sound comparison fail with NaN

- **Symptom:** The check that compares the soundtrack with its files failed in WebKit with "quiet passage NaN".
- **Cause:** Recording stopped as soon as the next track was heard, so the last 0.25 seconds of the previous track were missing. Comparing against absent samples gave NaN.
- **Fix:** Keep recording after the next track is heard. If the recording is still short, report the missing seconds and fail. [`4e1ba758a`](https://github.com/gelb2/LocationQuest/commit/4e1ba758a)
- **Check again:** `node --no-warnings verification/check-soundtrack.mjs webkit`

### A check at the head of one queue waits its turn in another

- **Symptom:** Eighteen screen checks could not start for 50 minutes.
- **Cause:** a check holding the head of one queue waited at an ordinary place in another. The whole first queue stood still meanwhile.
- **Fix:** A job that holds the head of one queue takes the next place in the other. This is a working tool that is not in the repository, so there is no commit.
- **Check again:** no test is kept in the repository. Queue a job that passes through both queues and see that the first queue keeps moving.

### One drawing tool uses all the memory and every build and screen check stops

- **Symptom:** From 13:14 on 2026-12-27, no build, screen check or frame measurement could start for more than an hour. Memory pushed out to disk (swap) had reached 11.9GB, and new work starts only below 6GB.
- **Cause:** The tool that compares building models with photos matched an 8,400×6,300 photo by drawing a picture twice that size in one pass. That one tool used 24GB. It did not go through the queue for heavy work, so it did not appear in the queue's records.
- **Wrong guess:** We first suspected programs that had been open for a long time and held a lot of memory. Each held less than 1GB, and none matched the time the swap jumped. We found the tool by logging the time and working folder whenever a new program passed 1.5GB.
- **Fix:** The picture is drawn in 512-pixel blocks, and the tool stops instead of drawing more than 4 million pixels. Tools that use more than 1GB go through the queue for heavy work. This is a working tool that is not in the repository, so there is no commit.
- **Check again:** no test is kept in the repository. Measure the peak memory of a tool that handles large pictures with `/usr/bin/time -l` on its first run. If swap jumps, look first at programs that started at that moment.

### Two battles with different enemy counts reverse the result of a draw call fix

- **Symptom:** On a Galaxy S25 FE, the build with batched draw calls measured faster once and slower once.
- **Cause:** the battle with batching on had 5 enemies and the one with it off had 11. The difference in enemies was larger than the difference from the fix.
- **Before and after:** switching it on and off in the same frozen frame, eight times at each of four moments, cut CPU time by 0.2, 1.7, 0.6 and 0.7ms, 0.8ms on average. That missed the 2ms threshold set beforehand, so it was not merged.
- **Check again:** to measure a fix on a phone, stop the battle step and switch the fix on and off while drawing the same frame.

The December 29 simulator runs accounted for enemy and debris counts in each segment of a moving battle. Restoring the missing adjustment in the report tool reproduced the app's stored estimates from the same 150 segments. [Report fix #1031](https://github.com/gelb2/LocationQuest/pull/1031) · [Simulator runs](../records/FRAME-HANDOVER-20261228.md#2026-12-29-시뮬레이터의-13항목)

### A phone is measured with the sound off because the screen was never touched

- **Symptom:** A Galaxy measurement of the cost of sound gave the same result with sound on and off.
- **Cause:** a browser does not start audio until the user touches the screen. The script never touched it, so both runs were silent.
- **Before and after:** with one touch first, twelve alternating 15-second runs in the same battle gave 37.4 frames per second with sound and 36.1 without. Sound was not what slowed this battle.
- **Check again:** a device script touches the screen once and reads that the audio state is `running` before it starts measuring.

### Switch measurements labelled with different views were all taken at 34m

- **Symptom:** On an iPhone, a test that measures switches while zooming from 9m to 185m ran for 17 minutes without one usable lap (2026-12-28). The camera never left its starting distance of 34m. An earlier run that froze the battle and claimed the "low and far" view (185m) had shown 353 draw calls. The same view in the stress test takes 2,415.
- **Cause:** When the cheat functions are merged into one object, a later name silently replaces an earlier one. `look()`, which watches the weapons, replaced `look(distance, pitch)`, which moves the camera. The view column of the result held the requested value, so nothing looked wrong. The stress test moves the view through finger input and was not affected.
- **Fix:** The weapon function is now `lookGuns` ([`a23d37aa4`](https://github.com/gelb2/LocationQuest/commit/a23d37aa4)). It reached develop in [PR #998](https://github.com/gelb2/LocationQuest/pull/998) ([`d8b8d2123`](https://github.com/gelb2/LocationQuest/commit/d8b8d2123)). Do not use switch values labelled top view, close, low and far, or paused that came from a build with this fault.
- **Guard:** If two names collide during the merge, the cheat stops with an error as it opens. Every lap records the nearest and farthest camera distance, the angle turned and the distance driven, and a lap that falls short is thrown away. If all three warm-up laps fall short, the run ends at once.
- **Check again:** `node --test game-map/src/cheat-merge.test.js game-map/src/cheat-route.test.js`. On a device, see that `near` is 12m or less and `far` is 170m or more in the result.

### Values measured with the FPS display off end up in the results

- **Symptom:** Several runs measured frames with no frame rate shown on screen. Nobody could compare the number on screen with the result, so those values were discarded on 2026-12-28.
- **Cause:** The game's FPS display starts off. The scripts that open a battle and time its frames did not turn it on, and nothing checked whether it was off.
- **Fix:** The cheat build turns the display on when a battle opens ([PR #984](https://github.com/gelb2/LocationQuest/pull/984)). Scripts that open other builds turn on `lq-battle-fps` before the game starts ([`3e4a65970`](https://github.com/gelb2/LocationQuest/commit/3e4a65970), [PR #994](https://github.com/gelb2/LocationQuest/pull/994)).
- **Guard:** A [shared check](../verification/fps-meter.mjs) looks at the display before and after measuring and drops the run from results and averages if it is off. A [test](../verification/fps-meter.test.mjs) finds new measuring scripts that do not turn it on and fails. When comparing draw calls, use runs with the FPS overlay in the same state.
- **Check again:** `node --test verification/fps-meter.test.mjs`

### Fixes without a budget per item, and no verdict while waiting for physical phones

- **Symptom:** After days of speed fixes, one frame on iPhone Air still took 39.9 ms (25 fps) on 2026-12-28. 40 fps needs 25 ms. Nothing said how many ms walls, enemies, or effects had to come down to. Measuring often stopped to wait for a device to be connected, unlocked, or cool, and the release gate also required values from Galaxy, which was not to be measured, so no build could pass.
- **Cause:**
  1. There was a minimum frame rate but no limit per item. New models and effects each added time, and no limit in ms stopped them.
  2. Only the folder layout and the cheat app were taken from HeavyMach 1, not its measuring procedure. HeavyMach 1 runs Instruments on the simulator and judges by a budget of 16.67 ms per frame. The user had asked several times to follow HeavyMach 1's procedure, and the missing part was not reported.
  3. The previous release check took measurements directly from physical phones. It still required a result for the Galaxy after that device was dropped from testing.
- **Fix:** A [budget per item and simulator rounds](design/RENDERING-STRATEGY-CANON.en.md#performance-budget-and-simulator-rounds) are now set ([PR #1009](https://github.com/gelb2/LocationQuest/pull/1009), [PR #1010](https://github.com/gelb2/LocationQuest/pull/1010)). The same section lists each [difference from HeavyMach 1](design/RENDERING-STRATEGY-CANON.en.md#compared-with-heavymach-1).
- **Guard:** `ios/scripts/round.mjs` puts the items over budget and the phases over the pass line at the top, with their ms, and ends in failure. The [release gate](../verification/test-gate/gate.mjs) reads this result. An unmeasured cell does not count as a pass.
- **Check again:** `node --test verification/test-gate/*.test.mjs ios/tests/*.test.mjs`. The stored 39.9 ms record must fail, with the items over budget listed from the largest.

### The sky is still drawn after switching it off

- **Symptom:** In the contribution breakdown, switching off item 13 (sky and distant background) or `13.sky` leaves the sky on screen. The ms of item 13 covers everything in it except the sky.
- **Cause:** Switches find their targets by mesh name, and the sky mesh had no name. Item 13 also hides the distant background, so its count of hidden objects was not 0 and the miss did not show.
- **Fix:** The sky is found by the values its material reads (`cloudLight`, `zenith`) ([`b06e71dab`](https://github.com/gelb2/LocationQuest/commit/b06e71dab), merged in [`38cadd9ed`](https://github.com/gelb2/LocationQuest/commit/38cadd9ed), [PR #986](https://github.com/gelb2/LocationQuest/pull/986)). Values of item 13 measured before this do not include the sky.
- **Guard:** A test builds the game's sky mesh and checks that this method recognizes it. If a switch hides nothing, the result says it could not be switched off instead of 0ms. Meshes that fit no kind are listed by name and count under `unsorted` in the result. Read that field first when measuring an item that hides several kinds at once.
- **Check again:** `node --test game-map/src/cheat-sky-last.test.js`

### Battle record and wall fixture tests break after map data is rebaked

- **Symptom:** Three tests failed on develop on 2026-12-28: the record of the battle opening sequence, the wall fixture counts, and the text of the cheat entry line. The game itself behaved the same.
- **Cause:** Fixing Yangpyeong Bridge rebaked a map tile ([`d4032580a`](https://github.com/gelb2/LocationQuest/commit/d4032580a), [PR #985](https://github.com/gelb2/LocationQuest/pull/985)), but the two reference records were not written again. Seventeen lines of [golden.txt](../verification/battle-open/golden.txt) and [facade-capacity.json](../game-map/src/world-real/facade-capacity.json) kept the old data version. The cheat entry line changed in [PR #993](https://github.com/gelb2/LocationQuest/pull/993) while the text it is compared with stayed old.
- **Why it was missed:** Before merging, only tests close to the change were picked and run instead of the full set. The tests that would have failed were not on that list.
- **Fix:** The records were written again ([`2490c9386`](https://github.com/gelb2/LocationQuest/commit/2490c9386), [`88d9aacb9`](https://github.com/gelb2/LocationQuest/commit/88d9aacb9), [PR #995](https://github.com/gelb2/LocationQuest/pull/995)). Recounting 762 tiles gave the same wall fixture counts; only the version changed.
- **Guard:** A commit that bakes map data includes the output of `node verification/battle-open/record.mjs` and `node game-map/tools/facade-capacity.mjs`. Before merging, run `npm test` to the end without picking tests.
- **Check again:** `node --test game-map/src/battle-order.test.js game-map/src/facade-capacity.test.js verification/cheat/cheat-free.test.mjs`

## Deployment

### A failed login read stops the deployment

- **Symptom:** An upload of 16,147 map files stops on one failure. Production is unchanged.
- **Cause:** Parallel Wrangler processes refreshed the token at once, giving "No API token found".
- **Fix:** Retry a failed read once ([`e4a4f5966`](https://github.com/gelb2/LocationQuest/commit/e4a4f5966), [`dda754574`](https://github.com/gelb2/LocationQuest/commit/dda754574), [upload](../scripts/upload-map-store.mjs)).
- **Check again:** `node --test verification/check-map-store-upload.test.mjs`.

### One file returning 502 stops the whole deployment

- **Symptom:** A long storage server error on one file forces a restart.
- **Cause:** All four quick retries fell inside one outage. Sending all existence checks at once also draws 429.
- **Fix:** Files whose four attempts were all server errors are uploaded again after everything else (6a3771665). Existence checks run 12 at a time (230edf978).
- **Again on 2026-12-27:** One of 4,747 new files got a 401 and stopped the release, while the other 4,746 went up with the same login. The rule against retrying 4xx applied. A 401 from the storage address now counts as a request sent while the login was being refreshed and is tried once more. Two 401s in a row still fail.
- **Wrong at first:** Files with mixed 502 and 403 were deferred too; it was narrowed so permission errors fail at once.
- **Check again:** `node --test verification/check-map-store-upload.test.mjs`.

### Deployment cleanup deletes a test build's map data

- **Symptom:** After a deployment, the descent check of a test build fails with 404.
- **Cause:** Post-deployment cleanup removed the map data folder that a test build in another working copy pointed to.
- **Fix:** Test builds link to a separate copy of the map data outside the cleanup.
- **Check again:** open the test build and confirm no tile request returns 404.

### The GitHub intro video goes up without music

- **Symptom:** The GitHub intro video has no music.
- **Cause:** A version with music existed, and the AI picked and uploaded the sound-effects version without telling the user. It came to light when the user pointed it out.
- **Fix:** the file at the same address was replaced with the music version. When picking one of two outputs, say at once which and why.
- **Check again:** download the file from the published address and watch it from the start with sound on.

### A token value lands in the work log while looking for a process

- **Symptom:** A token value remains in the work log after an agent looked for a running process.
- **Cause:** `pgrep -fl` prints whole command lines, and one process had received a secret on its command line.
- **Fix:** Find processes by the PID you started and do not print whole command lines. Do not pass secrets as command line arguments.
- **Check again:** confirm that process lookups print no command lines or environment variables.

### Exit code 0 but nothing deployed

- **Symptom:** The command succeeds but production shows the old build.
- **Cause:** `wrangler` was not installed in the working copy, and the log said "DEPLOY STOPPED". A check log was once read as passing the same way.
- **Fix:** Run `npm ci` before deploying and read passed/failed and the completion line in the log instead of the exit code.
- **Check again:** compare the version at the production address with the deployed commit.

### A place update that passed on a disposable database is refused in production

- **Symptom:** The migration that changes the source of Seoul places stopped with `forbidden` in the dry run against the production database. Because it was a dry run, the production database and the live version did not change.
- **Cause:** The function that closes a place runs only for an account with place management rights. Those rights are granted for a registration and withdrawn afterwards. The disposable database had an account that still held them, so the test passed.
- **Fix:** Take the migration out of this release. The table of place pictures had already moved to the new names, so 177 old names were added to keep the pictures showing. [`e5bed72e9`](https://github.com/gelb2/LocationQuest/commit/e5bed72e9)
- **Check again:** withdraw the same rights in the disposable database before running the migration there.
