# 아이폰·아이패드 앱

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · 정본: [플랫폼 폴더](../AGENTS.md#플랫폼-폴더) · [앱 이름](../AGENTS.md#앱-이름) · [치트 검증판](../design/BATTLE-CANON.md#치트-검증판)

아이폰과 아이패드에 Seoul Atlas, Seoul Breach, SB 치트를 설치한다. 맥·윈도 앱과 함께 쓰는 타우리 코드는 `tauri/`에 있고, 아이폰·아이패드 전용 코드와 Xcode 설정, 빌드 명령은 이 폴더에 있다. [네이티브 앱 후보와 설치](../INFRASTRUCTURE-MIGRATION-CANON.md#네이티브-앱-후보와-설치)에서 플랫폼별 서명과 확인 범위를, [프레임 인계](../records/FRAME-HANDOVER-20261228.md#아이폰)에서 측정 기록을 찾는다.

| 앱 | 홈 화면 이름 | 번들 ID | 하는 일 |
| --- | --- | --- | --- |
| Atlas 정식판 | Seoul Atlas | `studio.sass.argos.seoulatlas` | 서울 비행 화면의 `둘러보기`로 탐색을 시작한다 |
| Atlas 개발판 | Seoul Atlas Dev | `studio.sass.argos.seoulatlas.dev` | 개발판 전용 공간에 탐색 기록을 저장한다 |
| Breach 정식판 | Seoul Breach | `studio.sass.argos.seoulbreach` | 서울 비행 화면의 `아르고스 투입`으로 전투를 시작한다. 기존 통합 앱의 진행 기록을 이어 쓴다 |
| Breach 개발판 | Seoul Breach Dev | `studio.sass.argos.seoulbreach.dev` | 개발판 전용 공간에 작전 기록을 저장한다 |
| 시험판 | SB 치트 | `studio.sass.argos.seoulbreach.validation` | 완성된 웹 빌드를 여러 벌 담아 실행 조건으로 고르고, 잰 결과를 적는다. 홈 화면에서 눌러 켜면 재지 않고 첫 판의 첫 화면을 연다(소리와 FPS 표시 켬). 저장은 켤 때마다 비운다 |

| 자리 | 하는 일 |
| --- | --- |
| [host](host) | 아이폰에만 있는 러스트. 화면 설정(`screen`), 웹 화면이 꺼진 뒤 되살리기(`revive`), 시험판의 재는 기능(`validation`), 게임보다 먼저 도는 글(`start.js`) |
| [native](native) | XcodeGen 설정, 두 앱과 SB 치트가 함께 쓰는 `main.mm`과 아이콘, 타우리가 쓰는 Swift 패키지의 커밋(`Package.resolved`) |
| [LQSharedHost](packages/LQSharedHost) | 첫 화면 복구, 트랙패드와 외장 키보드 입력을 제공하는 로컬 Swift 패키지 |
| [scripts](scripts) | 묶기(`pack`), 굽기(`build`, 러스트는 `rust`와 `borrow`, Xcode의 명령은 `xcode`), 깔고 돌리기(`device`, 맥에서는 `mac`), 번갈아 재기(`pair`)와 메모리(`memory`), Instruments 기록(`trace`), 시뮬레이터 회차와 판정(`round`, 기록 읽기는 `scaled`) |
| [tests](tests) | 대본과 러스트의 시험. `npm test`에 들어 있다 |

재는 장면은 [pair-scene.js](../verification/cheat/pair-scene.js)와 [극단시험](../game-map/src/cheat/stress.js)을 가져다 쓴다.

## 갖출 것

Xcode, XcodeGen, 러스트가 있어야 한다. 러스트의 판은 `tauri/rust-toolchain.toml`이 정한다. 처음 한 번만 받는다.

```sh
cd tauri
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
cargo fetch --locked --manifest-path src-tauri/Cargo.toml
```

첫 굽기 때 타우리가 제 Swift 코드에 쓰는 꾸러미 [swift-rs](https://github.com/Brendonovich/swift-rs) 하나를 GitHub에서 받는다. 받을 커밋은 [Package.resolved](native/Package.resolved)에 적어 두었고, 구운 뒤에 다른 커밋이 쓰였으면 멈춘다.

## 차례

- [Seoul Atlas와 Seoul Breach 빌드·설치](#seoul-atlas와-seoul-breach)
- [SB 치트와 기존 통합 앱 빌드·설치](#sb-치트와-기존-통합-앱)
- [맥에서 켜기](#맥에서-켜기)

## Seoul Atlas와 Seoul Breach

`node ios/scripts/workspace.mjs`는 `.local-data/ios/workspace/LocationQuest.xcworkspace`에 두 Xcode 프로젝트와 로컬 Swift 패키지를 연결한다. `SeoulAtlas`와 `SeoulBreach` 스킴은 Release, `SeoulAtlasDev`와 `SeoulBreachDev` 스킴은 Development 설정을 쓴다. Debug도 개발판 이름과 ID를 쓴다. Xcode에서 직접 빌드하려면 먼저 아래 빌드 명령으로 해당 제품·채널·SDK의 Rust 라이브러리와 웹 파일을 준비한다.

```sh
node ios/scripts/build.mjs --product=atlas --channel=dev --for=simulator
node ios/scripts/verify-variant.mjs --product=atlas --channel=dev --for=simulator
node ios/scripts/device.mjs install "sim:iPad (A16)" --product=atlas --channel=dev
node ios/scripts/device.mjs open "sim:iPad (A16)" --product=atlas --channel=dev
node ios/scripts/device.mjs stop "sim:iPad (A16)" --product=atlas --channel=dev
```

`--for`에는 `simulator`, `unsigned`, `device`, `mac`, `archive` 중 하나를 지정한다. `device`와 `mac`은 서명하며, 기기 등록을 요청할 때만 `--register`를 붙인다. `mac`은 Apple Silicon에서 실행하는 iPad 앱을 만든다. `archive`는 서명 없이 보관용 묶음을 만든다. `--built`는 만들어 둔 공용 웹 빌드를 사용한다. 제품·채널별 입력 파일과 결과는 `.local-data/ios/variants/<product>/<channel>/`에 둔다.

확인 명령은 앱의 이름과 번들 ID, 실행 파일의 제품·채널·모드 표식과 입력 클래스를 검사한다. 모드별 필수 웹 파일을 찾고, 준비한 폴더와 `staged-manifest.json`의 파일 목록 및 SHA-256 해시를 완성된 앱과 대조한다.

실기기에서는 시뮬레이터 이름 자리에 `iphone` 또는 `ipad`를 쓴다. 앱과 저장 기록을 지울 때는 `remove`를 쓴다. 측정, 코드 전송, Instruments 추적은 SB 치트 명령에서 쓴다.

## SB 치트와 기존 통합 앱

아이콘을 누르거나 `--scene=open`으로 켜면 첫 화면에서 기다린다. 검증판에서 두 판 비교, 부하 시험, 항목별 측정을 시작하면 측정 대본이 첫 화면의 **아르고스 투입**을 누른다. 작전 화면에서 출발한 뒤 지정한 시각과 위치를 확인하고 기록을 시작한다.

앱 한 판을 묶으면 서울과 경기 광주 전역, 광고 그림과 소리가 함께 들어간다. 첫 화면에서 도시를 바꿔 `둘러보기`를 눌러도 파일을 더 받지 않는다. 여러 판의 성능을 비교하는 묶음은 서울 지도에서 시험에 쓴 구역과 그 둘레만 고른다.

묶음의 `--files`에는 첫 화면부터 들어가며 기록한 파일 목록을 한 벌 이상 넣는다. `verification/cheat/stress.mjs`가 남긴 `files.json`에서 `/` 또는 `/game-map/home.html`을 찾으면 된다. 투입 주소에서 시작한 기록에는 첫 비행에 필요한 조각이 빠진다.

`pair.mjs`와 `round.mjs`에서 투입 주소로 바로 열리던 구판을 견줄 때만 `--before=구판이름`을 붙인다. 구판이 여럿이면 쉼표로 잇는다. 두 판의 전투가 시작되는 시점이 다르므로 적의 이동까지 대조할 때는 두 판 모두 같은 경로로 투입한다.

```sh
# 1. 시험판에 넣을 빌드 두 벌을 묶는다. --files 는 앞서 잰 판이 부른 파일 목록(android/tools/stress-phone.mjs 나 verification/cheat/stress.mjs 가 남긴 *files.json)이다. 한강 회차를 돌릴 묶음에는 stress.mjs --at=37.5284,126.9329 의 목록도 쉼표로 이어 준다.
node ios/scripts/pack.mjs --builds=y70=빌드폴더,h5=빌드폴더 --files=목록.json --around=1

# 2. 굽는다. device 는 등록된 기기에 깔 것, mac 은 맥에서 iPad 앱으로 켤 것이고 둘 다 서명한다. unsigned 는 서명 없이 기기용으로 구워지는지만 보는 것이다.
#    서명하는 굽기를 처음 할 때는 --register 를 붙여 이 맥이나 이어 둔 기기를 개발자 계정에 등록한다.
node ios/scripts/build.mjs --for=simulator
node ios/scripts/build.mjs --for=unsigned
node ios/scripts/build.mjs --for=mac
node ios/scripts/build.mjs --for=device

# 3. 번갈아 잰다. 기기는 iphone, ipad, 시뮬레이터는 "sim:iPad (A16)"처럼 적고 먼저 깐다. mac 은 깔지 않고 바로 켠다.
node ios/scripts/pair.mjs mac --order=y70,h5,h5,y70 --seconds=60 --fell=40
node ios/scripts/device.mjs install iphone
node ios/scripts/pair.mjs iphone --order=y70,h5,h5,y70 --seconds=60 --fell=40

# 4. Instruments 로 기록하고 오래 걸린 함수를 뽑는다.
node ios/scripts/trace.mjs record mac --build=h5 --kind=cpu --of=web --seconds=50
node ios/scripts/trace.mjs record iphone --build=h5 --kind=cpu --seconds=50
node ios/scripts/trace.mjs hot .local-data/ios/traces/기록.trace

# 5. 무엇이 한 장의 시간을 쓰는지 나눠 잰다. 앱을 다시 깔지 않고 인자만 바꾼다.
node ios/scripts/device.mjs run iphone --name=parts-h5 --build=h5 --scene=parts --commit=a5a781e44
node verification/cheat/parts-sheet.mjs .local-data/ios/runs/iphone-parts-h5.json

# 6. 끝나면 앱을 지운다.
node ios/scripts/device.mjs remove iphone
```

기존 통합 앱에는 `--app`을 붙인다. 이 앱과 Seoul Breach 정식판은 같은 번들 ID를 쓰므로 설치할 때 서로 교체된다. `build.mjs`가 맥 앱과 같은 [대본](../tauri/scripts/stage.mjs)으로 웹 빌드를 만들어 넣는다. `--built`를 더하면 만들어 둔 웹 빌드를 쓴다.

```sh
node ios/scripts/build.mjs --app --for=simulator
node ios/scripts/device.mjs install "sim:iPad (A16)" --app
node ios/scripts/device.mjs open "sim:iPad (A16)" --app
```

`--app --for=archive`는 서명하지 않은 보관용 묶음 `.local-data/ios/app/SeoulBreach.xcarchive`까지 만든다. 서명하면 정식 앱의 번들 ID가 개발자 계정에 등록되고, 이것은 되돌리기 어렵다. 서명, 내보내기, 올리기는 앱스토어에 올릴 때 사용자에게 확인하고 한다.

구운 앱마다 이름, 번들 ID, 판 번호, 아이폰·아이패드 겸용, 가로 두 방향, 최소 iOS 17.0을 견준다. 정식 앱에서는 웹 파일이 빌드와 같은지, 시험판의 코드와 치트가 없는지도 본다. 하나라도 다르면 실패한다.

## 기여도 분해

`--scene=parts`는 치트 빌드에서만 돈다. 앱을 켜면 스스로 장면을 만들고 [정해진 차례](../design/BATTLE-CANON.md#기여도-분해)로 끄고 켜며 잰 뒤 결과를 10초마다 적는다. 앱은 열과 저전력 모드를 10초마다, 그리고 열의 단계가 바뀔 때 페이지에 넣는다. 두 바퀴와 더 재기까지 8분쯤 걸려 기다리는 상한을 900초로 둔다.

| 인자 | 뜻 | 주지 않으면 |
| --- | --- | --- |
| `--items=1,6.flak` | 잴 항목의 번호 | 1~13 |
| `--view=기본` | `움직이는 전투`(달리고 줌하고 싸우는 바퀴), `기본`(34m), `탑뷰`(185m), `가까이`(9m). `--dist`와 `--pitch`로 따로 정한다 | 움직이는 전투 |
| `--fell=40` | 먼저 무너뜨릴 건물 수 | 40 |
| `--level=6` · `--escort=1` · `--foes=0` | 웨이브 단계, 호위전차, 늘 채워 둘 적의 수 | 6 · 1 · 0 |
| `--pour=dust,flak` | 계속 넣을 이펙트: `muzzle`, `flak`, `blast`, `dust`, `grit`, `rods` | 없음 |
| `--each=2` · `--settle=0.6` · `--extra=120` | 한 구간을 재는 시간, 버리는 시간, 더 재는 상한(초) | 2 · 0.6 · 120 |
| `--shuffle=1` | 차례의 씨앗. 장면의 씨앗은 `--seed`다 | 1 |
| `--mix=0` | 둘씩, 셋씩 끄는 바퀴를 뺀다 | 1 |
| `--rounds=5` | 아무것도 끄지 않고 이 수만큼만 바퀴를 달린다. `--items`, `--view`와 함께 쓰지 않는다 | 없음 |
| `--adding=1` | 모두 끈 장면에 하나씩 넣는 구간도 잰다 | 0 |
| `--build` · `--commit` · `--device` | 결과에 적을 판, 커밋, 기기 종류 | 첫 판 · 없음 · 없음 |

## 시뮬레이터 회차

아이폰과 아이패드의 합격은 시뮬레이터 회차로, 맥의 합격은 맥 앱 회차로 정한다. 기준과 배수는 [렌더링 전략 정본](../design/RENDERING-STRATEGY-CANON.md#시뮬레이터-값을-기기-값으로-바꾸는-법)에 있다.

```sh
node ios/scripts/round.mjs "sim:iPhone Air" --build=판
node ios/scripts/round.mjs "sim:iPad Air 13-inch (M4)" --build=판 --base=견줄판
node ios/scripts/round.mjs "sim:iPhone Air" --build=판 --river
node ios/scripts/round.mjs mac --build=판
```

- 측정 잠금을 잡고, 다른 무거운 일이나 다른 시뮬레이터가 있으면 재지 않고 끝낸다. 짧은 바퀴로 그림 크기, FPS 표시, 스크립트 속도, WebGL을 그린 곳을 본 뒤 잰다.
- 추적기 없음, Time Profiler, Metal System Trace, Allocations와 Leaks를 차례로 돌리고, 항목을 하나씩 끄며 세 번을 더 돌린다. 항목은 `--items=none`으로 뺄 수 있지만 그 회차는 합격이 아니다. 도심에는 강이 없으므로 물은 `장면에 없음`으로 적고 0ms로 친다. 물의 예산은 `--river`를 준 한강 옆 회차에서 본다.
- 맥 회차는 `node desktop/tauri/scripts/app.mjs cheat`로 구운 치트 앱을 `.local-data/mac/apps/판/`에 복사해 두고 돌린다. 켜진 시뮬레이터가 있으면 재지 않는다. 항목을 끄는 회차는 돌리지 않고 구간의 값만 맥의 예산과 견준다. macOS가 웹 프로세스에 메모리 추적기를 붙이지 못하게 하면 메모리는 `안 잼`으로 적고 프레임을 판정한다. 앱을 켜는 코드는 [mac-app.mjs](../tauri/scripts/mac-app.mjs)다.
- `--laps=4`는 판정에 쓸 바퀴 수, `--river`는 한강공원에서 달리며 그곳의 예산표를 쓰는 것, `--long`은 합격한 판만 추적기 없이 10분을 더 달린다.
- 끝난 번호는 합격 0, 불합격 1, 쓰는 법이 틀림 2, 재지 못함 3이다.
- 결과는 `.local-data/ios/rounds`의 새 폴더에 생긴다. `sheet.md`는 표, `floor-iphone.json`(한강은 `floor-iphone-river.json`, 맥은 `floor-desktop.json`)은 배포 관문에 낼 원자료, `run.json`은 명령, 끝난 번호, 커밋, 파일 해시다.

## 입력과 출력

- 입력: 시험판은 웹 빌드 폴더(`game-map/`과 `game-mode/`가 든 것). 서명하는 굽기(`device`, `mac`)와 기기는 `.local-data/ios/local.json`의 `{ "team": 팀 값, "devices": { "iphone": 번호, "ipad": 번호 } }`. 두 값은 커밋하지 않는다.
- 출력: 시험판은 `.local-data/ios/trial`, 정식 앱은 `.local-data/ios/app`에 넣을 파일(`assets/web`), 라이브러리(`rust`), 프로젝트, 구운 앱(`derived-*`), 굽기의 기록(`build-*.log`)이 생긴다. 결과는 `.local-data/ios/runs`, 기록은 `.local-data/ios/traces`에 있다.
- 메모리: `mac`과 시뮬레이터에서만 `pair`의 표에 함께 적는다. 실기기는 `trace.mjs record iphone --kind=activity`로 본다.
- Instruments가 웹 화면 프로세스에 붙지 못하면 `--of=all`로 모든 프로세스를 함께 기록한다. `hot`은 그 가운데 웹 화면과 앱의 프로세스만 적는다.

## 굽는 방식

`build.mjs`는 `cargo rustc --crate-type staticlib`로 라이브러리를 굽고, [project.yml](native/project.yml)로 만든 프로젝트가 그것과 웹 파일을 앱 하나로 묶는다. 라이브러리나 웹 파일만 바뀌면 Xcode가 알아채지 못하므로 앞서 구운 것을 지우고 처음부터 묶는다.

타우리의 명령(`tauri ios init`, `tauri ios build`)은 쓰지 않는다. 타우리 CLI 2.12.4와 그 안의 cargo-mobile2 0.22.5의 원본을 읽고 정했다.

| 확인한 것 | 자리 |
| --- | --- |
| Xcode 프로젝트를 러스트 꾸러미 폴더 안의 `gen/apple`에 만든다. 타우리 설정에서 이 자리를 바꾸는 값을 넘기지 않는다. Xcode 프로젝트를 `ios/`에만 두는 [폴더 규칙](../AGENTS.md#플랫폼-폴더)과 어긋난다 | cargo-mobile2 [config/mod.rs 20줄](https://github.com/tauri-apps/cargo-mobile2/blob/cargo-mobile2-v0.22.5/src/apple/config/mod.rs#L20), CLI [ios/mod.rs 211~234줄](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-cli/src/mobile/ios/mod.rs#L211-L234) |
| `init`이 러스트 타깃과 xcodegen, libimobiledevice, cocoapods를 스스로 깐다. 이 앱은 뒤의 둘을 쓰지 않는다 | CLI [ios/project.rs 44~64줄](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.4/crates/tauri-cli/src/mobile/ios/project.rs#L44-L64), cargo-mobile2 [deps/mod.rs 25~29줄](https://github.com/tauri-apps/cargo-mobile2/blob/cargo-mobile2-v0.22.5/src/apple/deps/mod.rs#L25-L29) |

타우리의 Swift 코드가 받을 꾸러미의 커밋은 굽는 동안만 `~/.cargo/registry/src`의 타우리 폴더에 놓는다. 다른 저장소의 타우리 앱도 쓰는 자리라 [borrow.mjs](scripts/borrow.mjs)가 끝나면 원래대로 돌려놓는다. 실패하거나 끊겨도 돌려놓고, 강제로 꺼졌으면 다음에 구울 때 먼저 돌려놓는다.

## 외장 키보드

[Keyboard.mm](packages/LQSharedHost/Sources/LQSharedHost/Keyboard.mm)이 애플의 GameController에서 외장 키보드의 누름과 뗌을 받아 페이지에 `lq:key` 사건으로 알린다. 웹 화면이 키를 받지 못하는 동안에도 게임이 키를 듣게 하려는 것이다. 웹 화면이 같은 키를 함께 알리면 [웹의 입력 코드](../game-mode/src/input/hardware-keys.js)가 하나만 쓴다. [주행 입력 정본](../design/BATTLE-CANON.md#주행-입력과-길-막힘)

- 보내는 키는 W·A·S·D, Q, R, H, 방향키, Space, Tab, Esc, Enter, 1~4, Shift다. 다른 키와 적은 글자는 보내지 않는다. 키마다 할 일은 앱이 모른다.
- Cmd, Ctrl, Alt를 누른 동안의 누름은 보내지 않는다. 뗌은 늘 보낸다.
- 키보드가 떨어지거나, 앱이 앞에서 물러나거나, 웹 화면이 바뀌면 취소를 보낸다. 페이지는 누른 키를 모두 놓는다. 다시 이으면 이어서 받는다.
- 웹 화면이 키를 받지 못해도 Tab·Shift+Tab으로 초점을 옮기고, 방향키로 음량 막대를 움직이고, Enter·Space로 단추를 누르고, Esc로 창을 닫는다. 이 동작은 [웹의 코드](../game-mode/src/input/key-defaults.js)가 한다.
- 글자를 적는 칸에 초점이 있으면 앱이 알린 누름은 쓰지 않는다. 글자와 그 칸의 Tab·Esc는 웹 화면이 키를 받을 때만 된다.

## 되살리기

정식 앱은 앱의 저장 폴더에서 진행 기록을 읽는다. 시험판은 시작할 때 자기 진행 폴더를 비운다. 정식 앱의 첫 화면을 복구한 뒤 기존 진행을 이어 열 수 있는지 확인한다. [저장 경로](host/mod.rs) · [저장 읽기와 복구](../tauri/src-tauri/src/progress.rs) · [첫 화면 복구 검사](tests/start.test.mjs)

iOS는 메모리가 모자라면 웹 화면의 프로세스를 끈다. 타우리의 기본은 꺼지자마자 다시 읽는 것이다. 정식 앱은 앞에 있을 때만 바로 다시 읽고, 뒤에서 꺼졌으면 앞으로 돌아온 뒤에 읽는다. 1분 안에 또 꺼지면 첫 화면을 연다. 뒤에 있던 앱의 화면을 iOS가 버렸다가 다시 붙이면 창을 새로 만든다.

SB 치트의 아이콘을 누르면 창을 만드는 즉시 `NOW LOADING`과 진행 표시를 띄운다. 웹 화면 위에 글자와 진행 표시가 들어갈 크기의 짙은 바탕을 두고 터치를 통과시킨다. 웹 화면이 보이는 상태에서 로딩 문구나 메뉴가 화면 안에 자리를 잡으면 iOS의 글자를 걷는다. 자동으로 다시 열 때는 `첫 화면 다시 여는 중`으로 바꾸고, 다시 열기 단추가 나올 때는 글자를 지운다.

- 아이콘으로 켜면 [첫 화면](../design/UI-CANON.md#첫-화면의-준비)의 메뉴가 뜨기 전까지 웹 화면이 꺼지는지 살핀다. 앞에 있는 앱에서 창과 웹 화면이 제대로 연결됐는지 확인하고, 숨었거나 크기가 0인 화면을 복구한다. 웹 화면이 꺼지거나 마지막까지 읽은 시작 문서에 본문과 스크립트가 모두 없으면 첫 화면 주소를 바로 다시 연다. 그 밖에는 앱이 앞에 있는 동안 로딩 화면의 첫 그리기 신호가 20초 동안 없을 때 다시 연다. 자동으로 다시 여는 횟수는 두 경우를 합쳐 한 번이다. 뒤에서 꺼졌으면 앞으로 올 때까지 기다린다. 로딩 화면이 뜨면 지도 준비가 길어져도 중단하지 않는다. 다시 실패하면 iOS가 띄운 단추로 첫 화면을 다시 연다.
- `--scene=open`을 비롯해 실행 조건을 주면 웹 화면이 꺼진 시각만 적는다. 자동으로 다시 열면 실패한 측정과 다음 측정이 섞인다.

아이콘으로 켜면 앱의 Documents에 이번 기록은 `run-app.json`으로, 직전 기록 한 건은 `run-previous-app.json`으로 남는다. `lines`에서 문서가 열린 때, 로딩 화면의 그리기 요청과 준비 단계, 메뉴, 웹 화면 종료와 복구를 구분한다. 그리기 요청만으로 실제 화면이 보였는지는 알 수 없다. 업데이트 설치 뒤 아이콘으로 켜서 첫 메뉴를 확인하고, 앱을 닫고 다시 켠 뒤 두 기록을 대조한다. `node ios/scripts/device.mjs pull iphone run`과 같은 명령의 마지막 인자를 `run-previous`로 바꾸면 직전 기록을 가져온다. 직접 켠 회차에는 측정 결과인 `run.json`이 없다.

## 타우리의 알려진 고장

타우리 2.12.5와 tao 0.37.2의 원본, 공식 이슈를 읽고 정했다.

| 고장 | 이 앱에서 |
| --- | --- |
| iOS 27 SDK로 구운 앱은 Info.plist의 `UISceneConfigurations`가 비어 있으면 켤 때 꺼진다([tauri #15719](https://github.com/tauri-apps/tauri/issues/15719)) | 장면의 설정에 tao의 `TaoSceneDelegate`를 적는다. 구운 앱에 이 값이 없으면 `build.mjs`가 실패한다 |
| 장면을 하나만 쓰는 앱에 tao가 장면의 대리자를 등록하지 않는다([tao #1308](https://github.com/tauri-apps/tao/issues/1308)) | 이슈는 열려 있지만 0.37.2의 원본은 늘 등록한다 |
| iOS 27에서 `fullscreen`을 켠 창이 검게 남는다([tao #1366](https://github.com/tauri-apps/tao/pull/1366)) | iOS 설정에서 `fullscreen`을 끈다. 화면은 상태 막대와 홈 막대를 숨겨 가득 채운다 |
| 타우리가 아닌 앱 위에 같은 번들 ID의 타우리 앱을 깔면 화면이 검게 남는 일이 있다([tao #1491](https://github.com/tauri-apps/tao/pull/1491)) | 앞의 Swift 시험 앱이 깔린 기기에서는 `device.mjs remove`로 지운 뒤 깐다 |

## 서명

에이전트의 셸은 launchd의 Background 세션에서 도는 일이 있다. 이 세션에서는 로그인 키체인이 잠겨 있어 `codesign`이 `errSecInternalComponent`로 실패한다. 같은 `codesign`을 맥에 로그인한 화면의 세션(Aqua)에서 돌리면 성공한다. 2026-12-28에 이 맥의 인증서 셋으로 확인했다.

그래서 서명하는 굽기는 [aqua.mjs](../tauri/scripts/aqua.mjs)가 `xcodebuild`를 화면의 세션에서 돌린다. 이미 그 세션이면 바로 돌리고, 아니면 한 번 도는 일로 launchd에 올렸다가 끝나거나 실패하거나 끊기면 내린다. 강제로 꺼져 남은 것은 다음에 돌릴 때 내린다. 올릴 때 쓰는 파일은 `.local-data/aqua`에만 있고 함께 지운다. 키체인의 암호와 설정, 로그인 항목은 건드리지 않는다. 맥의 화면에 로그인되어 있지 않으면 멈춘다. 환경 변수는 정한 것만 넘기고, 기록에서는 팀 번호와 인증서, 기기의 이름을 가린다.

다른 명령도 같은 길로 돌릴 수 있다. 첫 줄은 `Aqua`가 나와야 한다.

```sh
node tauri/scripts/aqua.mjs launchctl managername
node tauri/scripts/aqua.mjs codesign --force --sign 인증서 파일
```

Xcode의 Accounts에 개발자 계정이 로그인되어 있어야 한다. 서명에 드는 프로필은 `xcodebuild`가 받아 온다. 기기는 `--register`를 붙인 굽기에서만 등록한다. 한 해에 등록할 수 있는 기기는 종류마다 100대이고 [그해에는 자리를 되돌릴 수 없다](https://developer.apple.com/help/account/devices/devices-overview/). 맥도 `--for=mac`으로 구우려면 등록해야 한다. 무료 계정은 기기마다 개발용 앱을 세 개까지 깐다. 두 기기에 이미 있는 다른 앱은 지우거나 덮어쓰지 않는다.

## 맥에서 켜기

Apple Silicon 맥에서 Seoul Atlas 개발판을 빌드하고 켠 뒤 끄는 명령이다. Seoul Breach는 `--product=breach`, 정식판은 `--channel=prod`를 쓴다.

```sh
node ios/scripts/build.mjs --for=mac --product=atlas --channel=dev
node ios/scripts/device.mjs open mac --product=atlas --channel=dev
node ios/scripts/device.mjs stop mac --product=atlas --channel=dev
```

macOS는 기기용 앱을 바로 열지 않는다. App Store에서 받은 iPad 앱처럼 `Wrapper` 폴더에 앱을 넣고 `WrappedBundle` 링크를 단 묶음이어야 연다. [mac.mjs](scripts/mac.mjs)가 켤 때마다 그 묶음을 만들어 `open`으로 켜고, 끝나면 켠 앱의 프로세스만 끄고 묶음을 지운다. Xcode는 열지 않는다. 애플의 문서에 있는 방법은 아니다. [NativeScript](https://github.com/NativeScript/nativescript-cli/pull/6205)와 [Expo](https://github.com/expo/expo/pull/53219)가 같은 방법으로 켜는 것을 읽고 따랐다.
