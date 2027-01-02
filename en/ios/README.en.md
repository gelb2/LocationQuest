# iPhone and iPad Apps

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../ios/README.md)

[Guide](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md) · Canonical Spec: [Platform folders](../AGENTS.en.md#platform-folders) · [App names](../AGENTS.en.md#app-name) · [Cheat verification build](../design/BATTLE-CANON.en.md#cheat-verification-build)

Installs Seoul Atlas, Seoul Breach and SB Cheat on iPhone and iPad. The Tauri code shared with the Mac and Windows apps is in `tauri/`, and the iPhone- and iPad-only code, Xcode settings and build commands are in this folder. Find signing and verification scope per platform in [Native app candidates and installation](../INFRASTRUCTURE-MIGRATION-CANON.en.md#native-app-candidates-and-installation), and measurement records in the [frame handover](../../records/FRAME-HANDOVER-20261228.md#아이폰).

| App | Home screen name | Bundle ID | What it does |
| --- | --- | --- | --- |
| Atlas release | Seoul Atlas | `studio.sass.argos.seoulatlas` | Starts exploration with `둘러보기` (Explore) on the Seoul flight screen |
| Atlas development | Seoul Atlas Dev | `studio.sass.argos.seoulatlas.dev` | Saves exploration records in a space dedicated to the development build |
| Breach release | Seoul Breach | `studio.sass.argos.seoulbreach` | Starts battle with `아르고스 투입` (ARGOS Deploy) on the Seoul flight screen. Continues using the progress records of the existing combined app |
| Breach development | Seoul Breach Dev | `studio.sass.argos.seoulbreach.dev` | Saves operation records in a space dedicated to the development build |
| Test build | SB 치트 (SB Cheat) | `studio.sass.argos.seoulbreach.validation` | Holds several copies of the finished web build, selects one by launch condition and writes the measured results. Launched by tapping on the home screen, it does not measure and opens the first screen of the first build (sound and FPS display on). Saved data is emptied on every launch |

| Location | What it does |
| --- | --- |
| [host](../../ios/host) | Rust that exists only on iPhone. Screen settings (`screen`), reviving after the web view is shut down (`revive`), the test build's measuring features (`validation`), the script that runs before the game (`start.js`) |
| [native](../../ios/native) | XcodeGen settings, the `main.mm` and icons shared by the two apps and SB Cheat, and the commit of the Swift package Tauri uses (`Package.resolved`) |
| [LQSharedHost](../../ios/packages/LQSharedHost) | Local Swift package providing first-screen recovery and trackpad and external keyboard input |
| [scripts](../../ios/scripts) | Packing (`pack`), building (`build`; Rust is `rust` and `borrow`, Xcode's command is `xcode`), installing and running (`device`; on Mac, `mac`), alternating measurement (`pair`) and memory (`memory`), Instruments recording (`trace`), simulator rounds and verdicts (`round`; reading records is `scaled`) |
| [tests](../../ios/tests) | Tests of the scripts and Rust. Included in `npm test` |

The measured scenes use [pair-scene.js](../../verification/cheat/pair-scene.js) and the [extreme test](../../game-map/src/cheat/stress.js).

## Requirements

You need Xcode, XcodeGen and Rust. The Rust version is set by `tauri/rust-toolchain.toml`. Fetch these only once, the first time.

```sh
cd tauri
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
cargo fetch --locked --manifest-path src-tauri/Cargo.toml
```

On the first build, one package that Tauri uses in its Swift code, [swift-rs](https://github.com/Brendonovich/swift-rs), is downloaded from GitHub. The commit to download is written in [Package.resolved](../../ios/native/Package.resolved), and the build stops if a different commit was used after building.

## Order

- [Building and installing Seoul Atlas and Seoul Breach](#seoul-atlas-and-seoul-breach)
- [Building and installing SB Cheat and the existing combined app](#sb-cheat-and-the-existing-combined-app)
- [Launching on Mac](#launching-on-mac)

## Seoul Atlas and Seoul Breach

`node ios/scripts/workspace.mjs` connects two Xcode projects and the local Swift package in `.local-data/ios/workspace/LocationQuest.xcworkspace`. The `SeoulAtlas` and `SeoulBreach` schemes use the Release configuration, and the `SeoulAtlasDev` and `SeoulBreachDev` schemes use the Development configuration. Debug also uses the development names and IDs. To build directly in Xcode, first prepare the Rust library and web files for the product, channel and SDK with the build command below.

```sh
node ios/scripts/build.mjs --product=atlas --channel=dev --for=simulator
node ios/scripts/verify-variant.mjs --product=atlas --channel=dev --for=simulator
node ios/scripts/device.mjs install "sim:iPad (A16)" --product=atlas --channel=dev
node ios/scripts/device.mjs open "sim:iPad (A16)" --product=atlas --channel=dev
node ios/scripts/device.mjs stop "sim:iPad (A16)" --product=atlas --channel=dev
```

For `--for`, specify one of `simulator`, `unsigned`, `device`, `mac`, `archive`. `device` and `mac` sign, and `--register` is added only when requesting device registration. `mac` makes an iPad app that runs on Apple Silicon. `archive` makes an unsigned bundle for archiving. `--built` uses the already made shared web build. Input files and results per product and channel are kept in `.local-data/ios/variants/<product>/<channel>/`.

The verification command checks the app's name and bundle ID, the product, channel and mode markers in the executable, and the input class. It finds the web files required for each mode and compares the prepared folder and the file list and SHA-256 hashes in `staged-manifest.json` with the finished app.

On real devices, use `iphone` or `ipad` in place of the simulator name. Use `remove` to delete the app and its saved records. Measurement, code transfer and Instruments tracing are used with SB Cheat commands.

## SB Cheat and the Existing Combined App

Launching by tapping the icon or with `--scene=open` waits at the first screen. When you start a two-build comparison, load test or per-item measurement in the verification build, the measurement script presses **아르고스 투입** (ARGOS Deploy) on the first screen. After departing from the operation screen, it confirms the specified time and position and starts recording.

Packing one app build includes all of Seoul and Gyeonggi Gwangju, the ad pictures and the sounds. Changing the city on the first screen and pressing `둘러보기` (Explore) downloads no more files. Bundles that compare the performance of several builds select only the zones used in the test on the Seoul map and their surroundings.

For the `--files` of packing, put in one or more lists of files recorded while entering from the first screen. Find `/` or `/game-map/home.html` in the `files.json` left by `verification/cheat/stress.mjs`. A record started from the deploy address is missing the tiles needed for the first flight.

Add `--before=<old-build-name>` only when comparing, in `pair.mjs` and `round.mjs`, an old build that opened directly at the deploy address. If there are several old builds, join them with commas. The battles of the two builds start at different times, so when comparing enemy movement too, deploy both builds by the same route.

```sh
# 1. Pack the two builds to put into the test build. --files is the list of files called by a previously measured build (*files.json left by android/tools/stress-phone.mjs or verification/cheat/stress.mjs). For bundles that will run Han River rounds, also append the list from stress.mjs --at=37.5284,126.9329 with a comma.
node ios/scripts/pack.mjs --builds=y70=build-folder,h5=build-folder --files=list.json --around=1

# 2. Build. device is for installing on registered devices, mac is for running as an iPad app on Mac, and both are signed. unsigned only checks that it builds for devices without signing.
#    The first time you make a signed build, add --register to register this Mac or a connected device to the developer account.
node ios/scripts/build.mjs --for=simulator
node ios/scripts/build.mjs --for=unsigned
node ios/scripts/build.mjs --for=mac
node ios/scripts/build.mjs --for=device

# 3. Measure alternately. Write the device as iphone or ipad, and a simulator like "sim:iPad (A16)", installing it first. mac is not installed and launches right away.
node ios/scripts/pair.mjs mac --order=y70,h5,h5,y70 --seconds=60 --fell=40
node ios/scripts/device.mjs install iphone
node ios/scripts/pair.mjs iphone --order=y70,h5,h5,y70 --seconds=60 --fell=40

# 4. Record with Instruments and extract long-running functions.
node ios/scripts/trace.mjs record mac --build=h5 --kind=cpu --of=web --seconds=50
node ios/scripts/trace.mjs record iphone --build=h5 --kind=cpu --seconds=50
node ios/scripts/trace.mjs hot .local-data/ios/traces/record.trace

# 5. Measure by breakdown what uses the time of one frame. Change only the arguments without reinstalling the app.
node ios/scripts/device.mjs run iphone --name=parts-h5 --build=h5 --scene=parts --commit=a5a781e44
node verification/cheat/parts-sheet.mjs .local-data/ios/runs/iphone-parts-h5.json

# 6. Delete the app when done.
node ios/scripts/device.mjs remove iphone
```

Add `--app` for the existing combined app. This app and the Seoul Breach release use the same bundle ID, so installing one replaces the other. `build.mjs` makes and puts in the web build with the same [script](../../tauri/scripts/stage.mjs) as the Mac app. Adding `--built` uses an already made web build.

```sh
node ios/scripts/build.mjs --app --for=simulator
node ios/scripts/device.mjs install "sim:iPad (A16)" --app
node ios/scripts/device.mjs open "sim:iPad (A16)" --app
```

`--app --for=archive` goes as far as making the unsigned archive bundle `.local-data/ios/app/SeoulBreach.xcarchive`. Signing registers the release app's bundle ID in the developer account, which is hard to undo. Signing, exporting and uploading are done after confirming with the user when putting the app on the App Store.

For each built app, the name, bundle ID, version number, iPhone and iPad support, both landscape orientations and minimum iOS 17.0 are compared. For the release app, it also checks that the web files equal the build and that there is no test build code or cheat. Any difference fails.

## Contribution Breakdown

`--scene=parts` runs only in the cheat build. Launching the app makes it create a scene on its own, turn items off and on in the [set order](../design/BATTLE-CANON.en.md#contribution-breakdown) while measuring, and then write the results every 10 seconds. The app feeds the thermal state and low power mode into the page every 10 seconds and whenever the thermal level changes. Two laps plus extra measurement take about 8 minutes, so the waiting limit is set to 900 seconds.

| Argument | Meaning | If not given |
| --- | --- | --- |
| `--items=1,6.flak` | Numbers of the items to measure | 1–13 |
| `--view=기본` | `움직이는 전투` (moving battle: a lap of driving, zooming and fighting), `기본` (default, 34m), `탑뷰` (top view, 185m), `가까이` (close, 9m). Set separately with `--dist` and `--pitch` | 움직이는 전투 (moving battle) |
| `--fell=40` | Number of buildings to collapse first | 40 |
| `--level=6` · `--escort=1` · `--foes=0` | Wave level, escort tanks, number of enemies always kept filled | 6 · 1 · 0 |
| `--pour=dust,flak` | Effects to keep pouring in: `muzzle`, `flak`, `blast`, `dust`, `grit`, `rods` | none |
| `--each=2` · `--settle=0.6` · `--extra=120` | Time to measure one segment, time discarded, upper limit of extra measurement (seconds) | 2 · 0.6 · 120 |
| `--shuffle=1` | Seed of the order. The scene seed is `--seed` | 1 |
| `--mix=0` | Skip laps that turn off two or three at a time | 1 |
| `--rounds=5` | Runs only this many laps without turning anything off. Not used with `--items` or `--view` | none |
| `--adding=1` | Also measures segments that add one at a time to the scene with everything off | 0 |
| `--build` · `--commit` · `--device` | Build, commit and device type to write in the results | first build · none · none |

## Simulator Rounds

A pass for iPhone and iPad is decided by simulator rounds, and a pass for Mac by Mac app rounds. The criteria and multipliers are in the [Rendering Strategy Canonical Spec](../design/RENDERING-STRATEGY-CANON.en.md#converting-simulator-values-to-device-values).

```sh
node ios/scripts/round.mjs "sim:iPhone Air" --build=build
node ios/scripts/round.mjs "sim:iPad Air 13-inch (M4)" --build=build --base=compare-build
node ios/scripts/round.mjs "sim:iPhone Air" --build=build --river
node ios/scripts/round.mjs mac --build=build
```

- It takes the measurement lock and ends without measuring if there is other heavy work or another simulator. It measures after a short lap that checks picture size, FPS display, script speed and where WebGL is drawn.
- It runs no tracer, Time Profiler, Metal System Trace, and Allocations and Leaks in turn, then three more rounds turning items off one at a time. Items can be excluded with `--items=none`, but that round is not a pass. There is no river downtown, so water is written as `장면에 없음` (not in scene) and counted as 0ms. The water budget is seen in the round beside the Han River with `--river`.
- Mac rounds run with the cheat app built by `node desktop/tauri/scripts/app.mjs cheat` copied into `.local-data/mac/apps/<build>/`. It does not measure if a simulator is running. Rounds that turn items off are not run; only the segment values are compared with the Mac budget. If macOS does not let a memory tracer attach to the web process, memory is written as `안 잼` (not measured) and frames are judged. The code that launches the app is [mac-app.mjs](../../tauri/scripts/mac-app.mjs).
- `--laps=4` is the number of laps used for the verdict, `--river` drives in Hangang Park and uses its budget table, and `--long` runs 10 more minutes without a tracer, only for builds that passed.
- The exit code is 0 for pass, 1 for fail, 2 for wrong usage and 3 for unable to measure.
- Results are created in a new folder under `.local-data/ios/rounds`. `sheet.md` is the table, `floor-iphone.json` (`floor-iphone-river.json` for the Han River, `floor-desktop.json` for Mac) is the raw data to submit to the deployment gate, and `run.json` holds the command, exit code, commit and file hashes.

## Input and Output

- Input: the test build takes web build folders (containing `game-map/` and `game-mode/`). Signed builds (`device`, `mac`) and devices use `{ "team": team-value, "devices": { "iphone": id, "ipad": id } }` in `.local-data/ios/local.json`. Neither value is committed.
- Output: the test build creates, in `.local-data/ios/trial` (the release app in `.local-data/ios/app`), the files to put in (`assets/web`), library (`rust`), project, built app (`derived-*`) and build records (`build-*.log`). Results are in `.local-data/ios/runs` and records in `.local-data/ios/traces`.
- Memory: written together in the `pair` table only for `mac` and simulators. For real devices, see it with `trace.mjs record iphone --kind=activity`.
- If Instruments cannot attach to the web view process, record all processes together with `--of=all`. `hot` lists only the web view and app processes among them.

## How the Build Works

`build.mjs` builds the library with `cargo rustc --crate-type staticlib`, and the project made from [project.yml](../../ios/native/project.yml) bundles it and the web files into one app. Xcode does not notice when only the library or web files change, so the previous build is deleted and bundled from scratch.

Tauri's commands (`tauri ios init`, `tauri ios build`) are not used. This was decided after reading the sources of Tauri CLI 2.12.4 and cargo-mobile2 0.22.5 inside it.

| What was checked | Location |
| --- | --- |
| The Xcode project is created in `gen/apple` inside the Rust package folder. No value that changes this location is passed in the Tauri settings. This conflicts with the [folder rule](../AGENTS.en.md#platform-folders) that keeps the Xcode project only in `ios/` | cargo-mobile2 [config/mod.rs line 20](https://github.com/tauri-apps/cargo-mobile2/blob/cargo-mobile2-v0.22.5/src/apple/config/mod.rs#L20), CLI [ios/mod.rs lines 211–234](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-cli/src/mobile/ios/mod.rs#L211-L234) |
| `init` installs Rust targets, xcodegen, libimobiledevice and cocoapods on its own. This app does not use the last two | CLI [ios/project.rs lines 44–64](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-cli/src/mobile/ios/project.rs#L44-L64), cargo-mobile2 [deps/mod.rs lines 25–29](https://github.com/tauri-apps/cargo-mobile2/blob/cargo-mobile2-v0.22.5/src/apple/deps/mod.rs#L25-L29) |

The commit of the package that Tauri's Swift code downloads is placed in the Tauri folder of `~/.cargo/registry/src` only while building. Tauri apps in other repositories also use that place, so [borrow.mjs](../../ios/scripts/borrow.mjs) restores it when done. It restores even on failure or interruption, and if it was force-stopped, restores it first on the next build.

## External Keyboard

[Keyboard.mm](../../ios/packages/LQSharedHost/Sources/LQSharedHost/Keyboard.mm) receives external keyboard presses and releases from Apple's GameController and reports them to the page as `lq:key` events. This is so the game can hear keys even while the web view does not receive them. If the web view also reports the same key, the [web input code](../../game-mode/src/input/hardware-keys.js) uses only one. [Driving input Canonical Spec](../design/BATTLE-CANON.en.md#driving-input-and-blocked-paths)

- The keys sent are W·A·S·D, Q, R, H, arrow keys, Space, Tab, Esc, Enter, 1–4 and Shift. Other keys and typed characters are not sent. The app does not know what each key does.
- Presses while Cmd, Ctrl or Alt is held are not sent. Releases are always sent.
- When the keyboard disconnects, the app leaves the foreground or the web view changes, a cancel is sent. The page releases all pressed keys. On reconnection it receives again.
- Even when the web view cannot receive keys, Tab and Shift+Tab move focus, arrow keys move the volume bar, Enter and Space press buttons and Esc closes windows. The [web code](../../game-mode/src/input/key-defaults.js) does this.
- When focus is on a text field, presses reported by the app are not used. Characters, and Tab and Esc in that field, work only when the web view receives keys.

## Reviving

The release app reads progress records from the app's storage folder. The test build empties its own progress folder at startup. After recovering the release app's first screen, check that existing progress can be opened and continued. [Storage path](../../ios/host/mod.rs) · [Reading and recovering saved data](../../tauri/src-tauri/src/progress.rs) · [First-screen recovery check](../../ios/tests/start.test.mjs)

iOS shuts down the web view process when memory runs short. Tauri's default is to reload as soon as it is shut down. The release app reloads right away only when in the foreground, and if shut down in the background, reloads after returning to the front. If it is shut down again within 1 minute, it opens the first screen. If iOS discards the screen of a background app and reattaches it, the window is created anew.

Tapping the SB Cheat icon shows `NOW LOADING` and a progress indicator as soon as the window is created. A dark backing sized to fit the text and progress indicator is placed over the web view and lets touches pass through. When the loading text or menu takes its place on screen while the web view is visible, the iOS text is removed. On automatic reopening it changes to `첫 화면 다시 여는 중` (reopening the first screen), and the text is cleared when the reopen button appears.

- When launched by icon, it watches whether the web view shuts down until the menu of the [first screen](../design/UI-CANON.en.md#preparing-the-home-screen) appears. In the foreground app it checks that the window and web view are properly connected and recovers a hidden or zero-size screen. If the web view shuts down, or the startup document read to the end has neither body nor script, it reopens the first screen address right away. Otherwise it reopens when there is no first-draw signal of the loading screen for 20 seconds while the app is in the foreground. The number of automatic reopenings is one in total for both cases. If shut down in the background, it waits until it comes to the front. Once the loading screen appears, it does not interrupt even if map preparation takes long. If it fails again, the first screen is reopened with the button iOS shows.
- When launch conditions such as `--scene=open` are given, only the time the web view shut down is recorded. Reopening automatically would mix the failed measurement with the next one.

Launching by icon leaves this run's record in the app's Documents as `run-app.json` and the one previous record as `run-previous-app.json`. In `lines`, distinguish when the document was opened, the loading screen's draw request and preparation stages, the menu, and web view shutdown and recovery. A draw request alone does not tell whether the actual screen was visible. After installing an update, launch by icon and confirm the first menu, then close and relaunch the app and compare the two records. `node ios/scripts/device.mjs pull iphone run`, with the last argument of the same command changed to `run-previous`, fetches the previous record. A directly launched session has no `run.json` measurement result.

## Known Tauri Defects

Decided after reading the sources of Tauri 2.12.5 and tao 0.37.2 and the official issues.

| Defect | In this app |
| --- | --- |
| An app built with the iOS 27 SDK quits on launch if `UISceneConfigurations` in Info.plist is empty ([tauri #15719](https://github.com/tauri-apps/tauri/issues/15719)) | tao's `TaoSceneDelegate` is written in the scene settings. `build.mjs` fails if the built app lacks this value |
| tao does not register the scene delegate for an app that uses only one scene ([tao #1308](https://github.com/tauri-apps/tao/issues/1308)) | The issue is open, but the 0.37.2 source always registers it |
| On iOS 27 a window with `fullscreen` on stays black ([tao #1366](https://github.com/tauri-apps/tao/pull/1366)) | `fullscreen` is turned off in the iOS settings. The screen is filled by hiding the status bar and home indicator |
| Installing a Tauri app with the same bundle ID over a non-Tauri app can leave the screen black ([tao #1491](https://github.com/tauri-apps/tao/pull/1491)) | On devices with the earlier Swift test app installed, delete it with `device.mjs remove` before installing |

## Signing

An agent's shell sometimes runs in launchd's Background session. In that session the login keychain is locked, so `codesign` fails with `errSecInternalComponent`. Running the same `codesign` in the session of the screen logged into the Mac (Aqua) succeeds. This was confirmed on 2026-12-28 with the three certificates on this Mac.

So for signed builds, [aqua.mjs](../../tauri/scripts/aqua.mjs) runs `xcodebuild` in the screen session. If already in that session it runs directly; otherwise it loads it into launchd as a one-time job and unloads it when it finishes, fails or is interrupted. Anything left from a forced stop is unloaded the next time it runs. The files used for loading exist only in `.local-data/aqua` and are deleted with it. Keychain passwords and settings and login items are not touched. It stops if no one is logged into the Mac's screen. Only specified environment variables are passed, and the team number, certificate and device names are masked in records.

Other commands can be run the same way. The first line must print `Aqua`.

```sh
node tauri/scripts/aqua.mjs launchctl managername
node tauri/scripts/aqua.mjs codesign --force --sign certificate file
```

A developer account must be logged in under Xcode's Accounts. `xcodebuild` fetches the profiles needed for signing. Devices are registered only in builds with `--register`. The number of devices that can be registered in a year is 100 per type, and [the slots cannot be reclaimed that year](https://developer.apple.com/help/account/devices/devices-overview/). A Mac must also be registered to build with `--for=mac`. A free account can install up to three development apps per device. Other apps already on the two devices are not deleted or overwritten.

## Launching on Mac

These are the commands to build the Seoul Atlas development build on an Apple Silicon Mac, launch it and then quit it. Use `--product=breach` for Seoul Breach and `--channel=prod` for the release build.

```sh
node ios/scripts/build.mjs --for=mac --product=atlas --channel=dev
node ios/scripts/device.mjs open mac --product=atlas --channel=dev
node ios/scripts/device.mjs stop mac --product=atlas --channel=dev
```

macOS does not open a device app directly. It opens it only when it is a bundle, like an iPad app from the App Store, with the app placed in a `Wrapper` folder and a `WrappedBundle` link. [mac.mjs](../../ios/scripts/mac.mjs) makes that bundle on every launch, starts it with `open`, and when done quits only the process of the launched app and deletes the bundle. Xcode is not opened. This method is not in Apple's documentation. We followed [NativeScript](https://github.com/NativeScript/nativescript-cli/pull/6205) and [Expo](https://github.com/expo/expo/pull/53219) after reading that they launch the same way.
