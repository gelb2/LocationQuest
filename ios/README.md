# 아이폰·아이패드 시험 앱

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · 정본: [치트 검증판](../design/BATTLE-CANON.md#치트-검증판) · [플랫폼 폴더](../AGENTS.md#플랫폼-폴더)

완성된 웹 빌드를 묶어 WKWebView로 여는 앱이다. 아이폰과 아이패드에 같은 앱을 쓴다. 게임은 웹 게임(`game-map/`, `game-mode/`)의 빌드를 쓰고, 이 폴더에는 앱을 여는 코드와 대본만 있다. 홈 화면 이름은 SB 치트, 번들 ID는 `studio.sass.argos.seoulbreach.validation`이다. 묶을 때 화면에 보이는 이름을 [앱 이름](../AGENTS.md#앱-이름)으로 바꾼다.

| 자리 | 하는 일 |
| --- | --- |
| [project.yml](project.yml) | XcodeGen 설정. Xcode 프로젝트는 구울 때 `.local-data/ios`에 생기고 커밋하지 않는다 |
| [App](App) | 앱 시작과 실행 조건 읽기 |
| [WebHost](WebHost) | 웹 화면 띄우기, 묶은 파일 주기, 게임보다 먼저 도는 글(`start.js`) |
| [Report](Report) | 기기의 상태와 결과 적기, 맥에서 돌 때 결과 보내기(`HostLink`) |
| [scripts](scripts) | 묶기(`pack`), 굽기(`build`, 서명이 드는 것은 `xcode`), 깔고 돌리기(`device`, 맥에서는 `mac`), 번갈아 재기(`pair`)와 메모리(`memory`), Instruments 기록(`trace`) |
| [tests](tests) | 대본의 시험. `npm test`에 들어 있다 |

재는 장면은 [pair-scene.js](../verification/cheat/pair-scene.js)와 [극단시험](../game-map/src/cheat/stress.js)을 가져다 쓴다.

## 차례

```sh
# 1. 빌드 두 벌을 묶는다. --files 는 앞서 잰 판이 부른 파일 목록(android/tools/stress-phone.mjs 가 남긴 *-files.json)이다.
node ios/scripts/pack.mjs --builds=y70=빌드폴더,h5=빌드폴더 --files=목록.json --around=1

# 2. 굽는다. device 는 이어 둔 기기에 깔 것, mac 은 맥에서 iPad 앱으로 켤 것이고 둘 다 서명한다. unsigned 는 서명 없이 기기용으로 구워지는지만 보는 것이다.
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

## 기여도 분해

`--scene=parts`는 치트 빌드에서만 돈다. 앱을 켜면 스스로 장면을 만들고 [정해진 차례](../design/BATTLE-CANON.md#기여도-분해)로 끄고 켜며 잰 뒤 결과를 10초마다 적는다. 앱은 열과 저전력 모드를 10초마다, 그리고 열의 단계가 바뀔 때 페이지에 넣는다. 두 바퀴와 더 재기까지 8분쯤 걸려 기다리는 상한을 900초로 둔다.

| 인자 | 뜻 | 주지 않으면 |
| --- | --- | --- |
| `--items=1,6.flak` | 잴 항목의 번호 | 1~13 |
| `--view=기본` | `기본`(34m), `탑뷰`(185m), `가까이`(9m). `--dist`와 `--pitch`로 따로 정한다 | 기본 |
| `--fell=40` | 먼저 무너뜨릴 건물 수 | 40 |
| `--level=6` · `--escort=1` · `--foes=0` | 웨이브 단계, 호위전차, 늘 채워 둘 적의 수 | 6 · 1 · 0 |
| `--pour=dust,flak` | 계속 넣을 이펙트: `muzzle`, `flak`, `blast`, `dust`, `grit`, `rods` | 없음 |
| `--each=2` · `--settle=0.6` · `--extra=120` | 한 구간을 재는 시간, 버리는 시간, 더 재는 상한(초) | 2 · 0.6 · 120 |
| `--shuffle=1` | 차례의 씨앗. 장면의 씨앗은 `--seed`다 | 1 |
| `--adding=1` | 모두 끈 장면에 하나씩 넣는 구간도 잰다 | 0 |
| `--build` · `--commit` · `--device` | 결과에 적을 판, 커밋, 기기 종류 | 첫 판 · 없음 · 없음 |

## 입력과 출력

- 입력: 웹 빌드 폴더(`game-map/`과 `game-mode/`가 든 것), `.local-data/ios/local.json`의 `{ "team": 팀 값, "devices": { "iphone": 번호, "ipad": 번호 } }`. 두 값은 커밋하지 않는다.
- 출력: 묶음 `.local-data/ios/web`, 구운 앱 `.local-data/ios/derived-*`와 `xcode`, 결과 `.local-data/ios/runs`, 기록 `.local-data/ios/traces`.
- 메모리: `mac`과 시뮬레이터에서만 `pair`의 표에 함께 적는다. 실기기는 `trace.mjs record iphone --kind=activity`로 본다.
- Instruments가 웹 화면 프로세스에 붙지 못하면 `--of=all`로 모든 프로세스를 함께 기록한다. `hot`은 그 가운데 웹 화면과 앱의 프로세스만 적는다.

## 서명

명령줄의 서명은 키체인에서 막혀 `--for=device`와 `--for=mac`은 Xcode 앱으로 굽는다. 대본이 켠 Xcode는 끝나면 끄고, 켜져 있던 Xcode에서는 이 프로젝트만 닫는다. 두 꼴은 같은 자리에 구워지므로 맥에서 잰 뒤 기기에 깔 때는 `--for=device`로 다시 굽는다. 실행할 기기를 이어 두어야 그 기기가 개발자 계정에 등록된다. 무료 계정은 기기마다 개발용 앱을 세 개까지 깐다. 두 기기에 이미 있는 다른 앱은 지우거나 덮어쓰지 않는다.
