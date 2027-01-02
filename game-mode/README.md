# 게임 모드

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · [지도 전투 정본](../design/BATTLE-CANON.md) · [게임 모드 계획](../records/GAME-MODE-PLAN-20261219.md)

전차만 조작해 보려면 `/game-mode`를, 도시에서 싸우려면 [지도 전투](#지도-전투)를 연다. 전차 시안은 사용자가 Gemini와 만든 HT-03 3연장 초중전차다. 이 저장소의 모듈판은 three.js 0.187로 실행하고, 받은 원본은 three.js r128 파일 그대로 보관한다. [전차 시안 원본](../references/Gemini/ht_03_3_3d.html)

`npm run build:game-mode`는 `public/game-mode/`에 만든다. `npm run build`와 `npm run build:cloudflare`도 이 빌드를 함께 만든다. 명령은 저장소 최상위에서 실행한다.

```sh
npm run build:game-mode
npm run build && npm run start -- --port 43960   # /game-mode 로 연다
```

## 코드 나눔

원본 스크립트의 위에서 아래 순서를 그대로 모듈로 옮겼다. 앞 모듈은 뒤 모듈의 함수를 `late`(`src/late.js`)로 부른다. 지도 장면에 얹을 때는 탱크·무기·효과·적·소리·입력 폴더 단위로 가져간다.

| 폴더 | 내용 |
| --- | --- |
| `src/tank/` | 재질, 차체·궤도·포탑·주포, 부포 슬롯과 모듈, 차동 궤도 주행(`steering.js`) |
| `src/weapons/` | 무기 목록(`catalog.js`: 피해·반경·사거리·탄속·발사 간격·선회·교전 규칙), 투사체, 주포 일제사격, 측면 미사일 포드 |
| `src/effects/` | 연기·충격파·파편·탄피 생성과 갱신 |
| `src/enemies/` | 적 재질·모양, 전투기·폭탄, 웨이브·피해·화력관제. `factory/`는 기종을 짓는 뼈대와 텍스처, `units/`는 기종 값 |
| `src/escort/` | 호위전차와 강하 컨테이너의 모양, 자리, 사격, 이동 |
| `src/textures/` | 장갑의 색·법선·거칠기 텍스처 |
| `src/world/` | 지형, 건물·랜드마크와 4가지 붕괴, 배치 |
| `src/audio/` | 원본 합성음(`synth.js`), 소리 파일 모음(`library.js`), 진입점(`index.js`) |
| `src/input/` | 마우스(`pointer.js`), 키보드(`keyboard.js`), 앱이 알리는 외장 키(`hardware-keys.js`)와 그 키의 기본 동작(`key-defaults.js`), 글자 칸 판별(`typing.js`), 키보드와 스틱이 함께 쓰는 주행 방향(`drive-keys.js`), 입력 방식 판별(`mode.js`), 터치(`touch.js`), 누르고 있는 주포 단추(`held-trigger.js`) |
| `src/ui/` | 패널 버튼·슬라이더, 시험실(`lab.js`) |
| `src/field/hook.js` | 지도 전투(`game-map/src/battle`)와 만나는 자리 |
| `src/compat/three.js` | r128 과 같은 그림을 내기 위한 three 0.187 맞춤 |
| `src/frame.js` | 한 번의 갱신(`update`). 원본 화면과 지도 전투가 함께 부른다 |
| `src/main.js` | 원본 화면의 프레임(`animate`)과 시작 |

## r128 에서 0.187 로 맞춘 것

| 차이 | 맞춤 |
| --- | --- |
| 16진수 색을 0.187 은 sRGB 로 보고 선형으로 바꾼다 | `ColorManagement.enabled = false`, 출력만 `outputColorSpace = SRGBColorSpace` |
| sRGB 텍스처를 r128 은 필터링한 뒤 선형으로 바꾼다 | 텍스처는 `NoColorSpace` 로 올리고 `map`·`emissiveMap` 셰이더에서 필터링 뒤에 변환 |
| 모든 빛에 r128 이 π 를 곱한다 | 셰이더의 주변광·반구광·방향광·점광에 π 를 곱함 |
| 점광 거리 감쇠식과 `decay` 기본값(1 → 2) | r128 식으로 교체, 기본값 1 |
| `PCFSoftShadowMap` 이 없어졌다 | `BasicShadowMap` 위에 r128 의 3×3 쌍선형 PCF 를 셰이더로 옮김 |
| `texture.encoding`, `renderer.outputEncoding` | `colorSpace`, `outputColorSpace` |
| 0.187 은 `scene.environment` 를 쓰는 재질의 `envMapIntensity` 를 무시한다 | 재질을 만들 때 환경 맵을 재질의 `envMap` 으로 건다 |
| 0.187 은 직접광 확산 성분에 `(1 − F)` 와 다중 산란 보정을 곱한다 | 셰이더에서 두 곱셈을 뺀다 |

## 조작

| 방식 | 조작 |
| --- | --- |
| 데스크톱 | 원본 그대로: WASD·방향키 주행, Space 주포, Q 미사일 포드, F 부포, T 자동조준, V 적 반격, E 웨이브, J 공습, C 압사 표적, K 전멸, B 건물 복구, R 위치 리셋, 왼쪽 드래그 시점, 오른쪽 드래그 자유시점, 휠 확대, 부포 드래그 |
| 태블릿 키보드 | 데스크톱과 같다. Cmd/Ctrl/Alt 가 눌린 키와 한글 입력 중 키는 가로채지 않아 브라우저 단축키가 그대로 동작한다 |
| 태블릿·휴대폰 터치 | 왼쪽 아래를 짚으면 스틱이 나타나 주행(W·A·S·D), 화면 드래그는 시점과 조준, 두 손가락은 확대와 자유시점, 오른쪽 아래 버튼은 주포(누르고 있으면 재장전이 끝날 때마다 다시 쏜다)·미사일·부포·자동조준, 부포는 손가락으로 끌어 옮긴다. 나머지 기능은 `패널` 버튼으로 연다 |

입력 방식은 마지막으로 쓴 입력으로 정한다(`body[data-input]`: touch, pointer, keyboard). 터치 화면의 패널은 휴대폰에서 접힌 채 시작한다.

남은 차이: 환경 맵(PMREM)을 만드는 방식이 r128 과 달라 위를 향한 거친 면의 환경 반사가 다르다(같은 구에서 읽은 값은 작업 기록 비교 표). 같은 난수·같은 시간으로 찍은 정지 장면은 눈으로 구별되지 않는다.

## 소리

`src/audio/index.js` 는 소리마다 원본 함수 이름에서 `play` 를 뺀 이름을 붙이고, `public/audio/sounds.json` 에 같은 이름의 파일이 있으면 파일을 재생한다. 파일이 없거나 아직 풀리지 않았으면 원본 합성음을 낸다. 소리는 첫 터치·키·클릭 뒤에 켜진다(iOS 포함). 파일 소리는 카메라와 소리 위치의 거리로 줄고 좌우로 놓이며, 이름마다 동시 재생 수가 있다. 파일에 적은 `gain` 은 그 파일을 틀 때만 곱한다.

```json
{ "version": 1, "sounds": {
  "CannonBlast": { "files": [{ "ogg": "CannonBlast_v1.ogg", "gain": 0.4 }, "CannonBlast_v2.ogg"], "gain": 1, "maxVoices": 4, "priority": 2 },
  "Drive_slow": { "files": [{ "ogg": "Drive_slow.ogg", "m4a": "Drive_slow.m4a" }], "gain": 0.8, "loop": { "start": 0.0, "end": 4.0 } }
} }
```

이름: CannonBlast, ShellWhoosh, ImpactExplosion_weak·_strong, AGLShot, FlameBurst, AutocannonShot, GatlingShot, MissileLaunch, HatchSound_open·_close, VehicleCrush_small·_large, BuildingChip, BuildingCollapse_low·_tall, EnemyCannon, EnemyMG, HmgShot, CasingDrop_small·_large, CasingPile, KashtanFire_start·_loop·_end, CramFire_start·_loop·_end, BulletWhiz, BulletHit_concrete·_metal·_ground, JetApproach_loop(반복), JetFlyby, JetAway, JetStrafe, BombWhistle, BreachLaunch, RodDescent, RodImpact, SalvoRush, SalvoBurst, WaterEnter, WaterWade, WaterExit, RadioSquelch_open·_close, Drive_slow·_fast·_pivot(반복), LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop, CruiseLaunch, HaropLaunch, CruiseDive, CruiseImpact, LocaasSplit, CruiseFly_loop(반복), HaropLoiter_loop(반복), LoFiBGM(반복). `files` 의 파일은 `sounds.json` 이 있는 폴더를 기준으로 한다. 파일 항목이 `{ogg, m4a}` 이면 브라우저가 Ogg Opus 를 재생할 수 있을 때 ogg, 아니면 m4a 를 쓴다. 미디어룸이 만든 소리는 `public/audio/` 에 넣는다. 무장고 부포의 여덟 소리(LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop)는 미디어룸이 난수 잡음·필터·음량 변화로 합성한 것이며(simpleMediaRoom `projects/locationquest-weapons-v2`) 외부 녹음이 없고 게임에 복사·편집·배포할 수 있다. `gain` 은 250Hz 위 50ms 최댓값을 기존 주포·기관총에 맞춰 정했다. 순항미사일의 일곱 소리(CruiseLaunch, HaropLaunch, CruiseDive, CruiseImpact, LocaasSplit, CruiseFly_loop, HaropLoiter_loop)도 같은 방식으로 합성한 것이다(simpleMediaRoom `projects/locationquest-weapons-v3`).

### 연사 무기와 전폭기

[연사 무기와 전폭기 정본](../design/BATTLE-CANON.md#연사-무기와-전폭기).

### 배경음악

`LoFiBGM` 은 완성곡 파일 하나를 이음매 없이 무한 반복한다(`loop` 구간이 있으면 그 구간). `BGM` 버튼이 켜고 끄고, 파일이 없으면 원본 로파이 합성음을 튼다.

## 음악 플레이어

[음악 플레이어 정본](../design/BATTLE-CANON.md#음악-플레이어).

## 시험실

패널 맨 아래 `시험실 열기`, L 키, 주소 끝 `?lab` 으로 연다(`src/ui/lab.js`). `/game-mode/` 페이지와 지도 전투의 [치트 빌드](../design/BATTLE-CANON.md#치트-검증판)에 있다. 소리 이름마다 버튼이 있어 하나씩 들을 수 있고(파일이 있으면 파일, 없으면 원본 합성음이며 어느 쪽인지 표시), 주행음 3종과 BGM 켜기·끄기, 유닛 하나씩 전시(적 주력전차·장갑차·헬기·전투기, 돌려 보기)가 있다. 새 음원은 `public/audio/` 와 `sounds.json` 에 넣고, [유닛 자동기계](#유닛-자동기계)가 만든 기종은 모두 시험실에 나온다.

## 유닛 자동기계

적 유닛은 기종 이름 하나로 만든다(2026-12-20 사용자 지시). 명령 하나가 사진 찾기부터 게임 등록과 보고서 그림까지 끝낸다.

```sh
npm run unit-factory -- run "Leopard 2A7"          # 목록의 번호, 영어 이름, 한국어 이름 어느 것이든
npm run unit-factory -- run --list KOR             # 한 나라의 네 종류
npm run unit-factory -- run --all                  # 8개국 32칸
npm run unit-factory -- run "K2 흑표" --fresh       # 받은 사진과 기존 등록 파일을 남기고 첫 단계부터 다시 실행
npm run unit-factory -- run "K2 흑표" --from 맞추기  # 그 단계부터
npm run unit-factory -- run --new "Merkava Mk 4" --kind tank --country ISR
npm run unit-factory -- pair T-90M                 # 실물과 모형을 같은 방향으로 크게
npm run unit-factory -- status
```

기종 목록은 [units.json](tools/unit-factory/units.json) 하나다. 글과 사진에서 저절로 읽히지 않은 값은 그 기종의 `facts`에 근거와 함께 적는다. 받은 사진·도구·중간 결과는 저장소 밖 캐시(`LQ_UNIT_CACHE`, 없으면 `~/Library/Caches/locationquest-unit-factory`)에 있고, 저장소에는 사진마다 출처·이용 조건·만든 이를 적은 [출처 목록](tools/unit-factory/sources)과 기종 값([units](src/enemies/units))만 남는다. 사진은 치수와 색을 재는 데만 쓰고 텍스처로 붙이지 않는다. macOS와 설치된 크롬, Xcode 명령줄 도구가 있어야 한다.

| 공정 | 하는 일 | 파일 |
| --- | --- | --- |
| 찾기 | 위키백과 제원표와 위키데이터에서 치수, 위키미디어 공용에서 퍼블릭 도메인·CC BY·CC BY-SA 사진. 40장이 안 되면 오픈버스에서 채운다 | `find.py` |
| 고르기 | macOS Vision으로 배경을 지우고 잘린 것, 작은 것, 병기가 아닌 것을 거른다. 헬기는 회전날개를 깎는다 | `pick.py`, `mask.swift` |
| 재기 | 사진마다 카메라를 찾아 옆면을 펴고 바퀴 간격과 수, 치마 아랫선, 위장색과 무늬 크기를 잰다. 포탑·회전날개 수 같은 특징은 글에서 읽고 근거 글귀를 남긴다 | `measure.py`, `traits.py` |
| 짓기 | 뼈대 넷(전차, 장갑차, 공격헬기, 전투기)이 값을 받아 덩어리로 짓는다 | `src/enemies/factory/` |
| 맞추기 | [외곽선 자료](#외곽선-자료)가 있으면 모양은 두고 사진마다 카메라만 찾는다. 없으면 모형을 사진과 같은 자리에서 그려 외곽선이 겹치도록 값과 카메라를 함께 고친다. 글로 정하지 못한 모양(앞날개, 꼬리날개 수)은 둘 다 지어 사진과 겨룬다 | `fit.mjs`, `raster.mjs` |
| 칠하기 | 잰 색과 무늬 크기를 그림 값으로 옮긴다 | `paint.py` |
| 검사 | 아래 기준을 잰다 | `check.mjs` |
| 등록 | 검사를 통과하면 실물 사진과 모형을 나란히 놓은 `report.jpg`를 만든다. 보고서를 완성한 뒤 게임이 읽는 기종 값과 출처를 함께 갱신한다. `--new`로 만든 기종은 두 파일과 장부를 저장한 뒤 목록에 추가한다. | `report.py`, `run.py`, `common.py` |

[기종의 치수·부품·삼각형 검사](../design/BATTLE-CANON.md#적-기종과-3면도).

### 외곽선 자료

기종의 모양은 사진을 직접 보고 [forms/<기종>.json](tools/unit-factory/forms/rus-t-90m.json)에 적는다. `form.js`가 그 외곽선을 그대로 세우고, 등록 단계가 게임이 읽는 칸을 기종 값(`src/enemies/units/<기종>.json`의 `form`)에 옮긴다. 기종을 더할 때 공용 코드는 고치지 않는다. 자료가 없는 기종은 값으로 짓는 뼈대를 쓴다.

단위는 미터와 도다. 원점은 차체 가운데의 땅이고 z는 앞, y는 위, x는 차체의 왼쪽이다(앞에서 마주 보면 오른쪽). 포탑에 붙는 부품은 포탑 축(`turret.at`)이 원점이다. `two`를 적으면 반대쪽에 거울처럼 하나 더 놓는다.

| 칸 | 뜻 |
| --- | --- |
| `seen` | 눈으로 본 그 형식의 사진. 값은 차체의 `앞`·`뒤` 가운데 보이는 쪽이고, 일부만 찍힌 사진은 빈 글자다. 맞추기는 앞뒤를 적은 사진만 쓴다 |
| `features` · `matched` | 닮아야 하는 특징 목록과, 나란히 놓고 맞춘 것. 둘이 같아야 통과한다 |
| `turret.layers` | 위에서 본 포탑 외곽선을 낮은 것부터. `y`는 높이, `plan`은 x가 양수인 절반의 [x, z] 점 8~16개를 앞에서 뒤로. 점 수는 층마다 같다. 좌우가 다르면 `half: false`로 온 둘레를 적는다 |
| `turret.side` | 옆에서 본 포탑 외곽선 [z, y]. `top`을 넘거나 `bottom`보다 낮은 점은 그 선에 맞춘다 |
| `gun` | `y`는 포의 높이, `line`은 [포탑 축에서의 z, 반지름]을 차례로, `rings`는 띠의 z |
| `gear` | 궤도 차량은 `wheels`(보기륜 z), `idler`·`drive`([z, y, 반지름]), `x`(궤도 가운데), `w`(너비), `r`(보기륜 반지름), `ribs`(바퀴살 수). 바퀴 차량은 `wheels` 대신 `tyres` |
| `hull` | 차체 덩어리와 등·격자 |
| `fenders` | 흙받이. `strip`은 옆에서 본 굽은 선에 두께를 준 판 |
| `skirt` | 옆치마. `z`는 칸의 경계(앞에서 뒤로), `y`는 [아래, 위], `low`는 칸 아래 톱니가 내려온 길이, `tiles`는 칸마다 붙는 네모 장갑의 [가로, 세로] 수 |
| `era` | 반응장갑. `tiles`의 `corners`는 덮는 면의 네 모서리, `n`은 [가로, 세로] 수 |
| `screens` | 바구니(`basket`), 철망(`slats`), 그물(`net`), 포탑 뒤 상자. 원점은 포탑 축 |
| `roof` | 조준경, 해치, 기관총, 연막탄(`smoke`), 안테나. 원점은 포탑 축 |
| `stowage` | 통나무, 연료통 같은 짐 |
| `paint` | `colors`(바탕과 무늬색), `cut`(색마다 나뉘는 자리 0~1), `kind`(`solid`·`blotch`·`stripe`·`pixel`), `scale`(무늬 크기), `dust`·`wear`(0~1), `ink`(글자색), `nose`(기수를 무늬색 `color` 하나로 두는 앞뒤 자리. `to`보다 앞은 한 색이고 `from`까지 무늬가 늘어난다) |
| `marks` | 국가 표식과 번호의 자리, 보는 쪽, 크기 |
| `ports` | 기관총구(`mg`)·동축기관총(`coax`)·탄피(`eject`)가 나오는 자리 |
| `varies` | 사진마다 있다 없다 하는 자리의 상자 [`lo`, `hi`]. 몸통 겹침에서 뺀다 |
| `height` | 실물 높이를 재는 자리의 높이 |

공중 기종은 같은 좌표 방향을 쓴다. 원점은 비행 중인 동체 안에 둔다. 동체, 캐노피, 흡입구와 노즐은 따로 만들고 `body`에 넣는다. 앞날개가 있는 기종도 `foils`에 넣는다.

| 칸 | 뜻 |
| --- | --- |
| `body[].sections` | z 위치마다 앞에서 본 단면 `outline`을 [x, y] 점 8~16개로 적는다. 모든 단면은 같은 점 수와 같은 시작 방향을 쓴다. `caps`로 첫 단면과 마지막 단면을 열 수 있다 |
| `foils` | 날개와 꼬리날개의 [x, z] 외곽선 `plan`, 두께 `thick`, 위로 꺾이는 각 `dihedral`, 이음선 `seams`를 적는다. `profile`을 켜면 둥근 앞전과 얇은 뒷전을 만들고 `tip`으로 끝의 두께 비율을 정한다. `controls`에는 조종면의 너비 범위와 앞뒤 위치를 적는다. 세로판은 `rot`으로 세운다. 움직이는 앞전은 `hinge`에 `at` 기준 축의 z 위치를 적는다 |
| `rotors` · `tailRotor` | 축의 위치 `at`, 반지름 `radius`, 날개 수 `blades`, 허브의 반지름과 높이 `hub`를 적는다. 겹축은 `rotors`에 아래·위 순서로 두 축을 둔다. `sculpt`를 켜면 허브 관절, 연결봉, 처짐이 있는 날개를 그린다. 원통 속 꼬리 로터는 `ducted`를 켜고 덮개를 `details`에 둔다 |
| `fittings` · `cockpits` | 가까이에서 그리는 흡입구와 노즐, 현가 장치와 점검구, 장착물의 위치와 크기를 적는다. 좌석과 계기판은 캐노피 아래에 놓고 점검구는 동체 표면을 따라 붙인다 |
| `details` · `chin` · `ports` | 착륙 장치, 장착물, 센서와 기관포는 `details`에 둔다. `chin`은 기관포 축, `ports.muzzle`은 축에서 총구까지의 z, `ports.pod`는 동체 기준 발사 표시 위치다. 봉은 `from`과 `end`를 잇는다 |
| `bombs` · `burners` · `shade` | 폭탄과 분리할 모양은 `bombs`의 `at`과 `parts`에 둔다. 동체 안에 있는 폭탄은 위치만 적는다. `burners`는 배기 효과의 위치와 반지름, `shade`는 그림자의 동체 폭과 날개 위치·길이다 |
| `ground` · `lengthWithRotor` | 바퀴를 접은 전투기의 전고는 착륙 사진을 보고 잡은 지면 y부터 잰다. 로터를 돌릴 때의 전장을 제원으로 쓰는 헬기는 `lengthWithRotor`를 켠다 |

공중 기종 16종은 직접 적은 외곽선으로 세운다. 미국과 영국의 AH-64E는 같은 외형과 도장을 쓰고 국가 표식만 바꾼다. Ka-52의 겹축 로터는 반대 방향으로 돈다. LAH는 꼬리 로터를 원통 안에 둔다. 타이거 HAD와 UHT는 `bodyRef`로 같은 동체를 읽는다. HAD는 지붕 조준경과 기수 포를 쓰고 UHT는 로터 기둥 조준경을 쓴다. 모든 공중 기종은 가까이·중간·멀리 세 거리 단계에서 기존 전투와 시험실 진입점을 쓴다. 바퀴 다리, 날개 밑 무장, 흡입구, 점검구는 세 단계에 모두 있고, 화면에서 3화소가 안 되는 부품만 빠진다.

헬기 유리의 아랫단과 뒤 끝단은 세 거리 단계에서, 전투기 유리는 가까운 단계에서 동체와 4cm 안에 있어야 한다. AH-1S 스키드 다리의 끝은 받침에서 2cm 안에 있어야 한다. 유리에 `frameFollow`를 적으면 그 길이(m)보다 긴 변의 가운데를 한 번 더 짚어 창틀을 유리에 붙이고, 앞뒤로 달리는 창틀의 끝을 막는다.

[공중 기종 기준](../design/BATTLE-CANON.md#적-기종과-3면도) · [공중 기종 시험](tools/unit-factory/tests/air.test.mjs) · [이음 시험](tools/unit-factory/tests/air-joins.test.mjs)

덩어리(`is`)는 `stack`(높이마다의 외곽선), `side`(옆 외곽선을 너비만큼 민 것), `strip`, `tiles`, `box`, `tube`, `lathe`, `ball`, `rod`, `cable`이다. 부품(`part`)은 `hatch`, `station`, `mg`, `block`, `smoke`, `antenna`, `basket`, `grille`, `lamp`, `shackle`, `slats`, `net`, `skirt`다. `mat`은 재질(`paint`·`pad`·`rubber`·`steel`·`gun`·`lens`·`cloth`), `to`가 1 이상이면 그림자를 드리우고, `loose`는 겹침에서 빼는 짐이다.

중간과 먼 모형은 자료를 따로 적지 않고 같은 자료로 짓는다. 그 모형이 가장 크게 그려질 때(중간 700화소, 먼 280화소. 잔해가 산 적보다 가까이에서 쓴다)의 화소로 재어 가장 긴 변이 3화소가 안 되는 부품만 뺀다. 두 화소 값은 [그리는 조건표](../game-map/src/shared/draw-rules.js)에서 읽는다. 둥근 부품은 본래 모양에서 0.55화소 넘게 벗어나지 않는 만큼 나누고, 한 화소보다 얇은 판은 앞뒤 면만 둔다. [부품을 짓는 코드](src/enemies/factory/kit.js)

도면을 사용한 기종은 `npm run unit-factory -- plan "KF-21" --output ./KF-21-plan.jpg`로 검사한다. 위·옆·앞에서 근거리 메시를 직교 투영한다. 도면 또는 모형 한쪽에만 들어가는 면적을 합집합으로 나눈 값이 오차다. 공통 면은 짙은 남색, 도면에만 있는 면은 주황, 모형에만 있는 면은 파랑이다. 실기 사진 세 장과 같은 방향의 모형을 아래에 놓는다. `--before`에 수정 전 기종 값 JSON을 주면 같은 도면에서 수정 전후 오차를 잰다.

[3면도 오차 기준](../design/BATTLE-CANON.md#적-기종과-3면도).

`forms`의 `plan.views`에 `top`, `side`, `front` 순서로 외곽선을 기록한다. 도면에서 위·옆은 전장, 앞은 전폭으로 한 축척을 잡고, 게임 모형 원점에서 잰 거리를 전장으로 나눈다. 좌표축은 위 `[-z, x]`, 옆 `[-z, -y]`, 앞 `[x, -y]`다. 기준점은 도면의 좌표와 모형에서 읽을 단면·날개 꼭짓점·부품 위치를 함께 적는다. `plan.parts`는 부위에 해당하는 모형 부품과 도면 윤곽 또는 그 부위가 드러난 범위를 지정한다. 캐노피는 실제로 보이는 유리 면적을 잰다. 이 자료는 게임에 내보내는 기종 값에서 뺀다. 원본의 저자·주소·이용 조건은 `sources`에 적는다. 실기 사진과 촬영 방향은 기존 사진 캐시를 읽는다.

전투기 여덟 종의 가까운 모형을 도면에서 잰 오차다(2026-12-25). 면적은 %, 기준점은 캐노피 여섯 점 가운데 가장 큰 오차를 전장의 %로 적는다.

| 기종 | 위 | 옆 | 앞 | 캐노피 옆 | 캐노피 앞 | 동체 앞 | 꼬리 앞 | 기준점 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| KF-21 | 2.3 | 2.2 | 5.6 | 6.5 | 8.7 | 12.5 | 9.8 | 0.65 |
| F-22 | 2.4 | 2.9 | 9.8 | 9.0 | 42.0 | 20.1 | 28.4 | 0.84 |
| Su-57 | 1.4 | 2.3 | 8.8 | 2.9 | 7.7 | 17.8 | 13.2 | 0.22 |
| J-20 | 2.4 | 2.8 | 11.8 | 9.3 | 20.5 | 18.9 | 18.6 | 0.84 |
| F-2 | 2.5 | 2.2 | 4.8 | 8.5 | 18.6 | 7.0 | 13.1 | 0.62 |
| 타이푼 | 2.2 | 1.4 | 7.9 | 6.3 | 6.0 | 10.6 | 1.7 | 0.68 |
| 라팔 | 2.4 | 2.5 | 9.5 | 9.0 | 26.7 | 13.9 | 28.1 | 0.99 |
| 토네이도 | 2.2 | 2.4 | 10.0 | 8.8 | 28.1 | 10.8 | 5.6 | 0.78 |

캐노피 기준점과 옆 캐노피 면적은 여덟 종 모두 목표 안이다. 정면 캐노피는 KF-21·Su-57·타이푼이 10% 안이다. 정면 꼬리는 타이푼이 5% 안이고, 정면 동체는 여덟 종 모두 5%를 넘는다. 앞 전체 면적은 J-20을 뺀 일곱 종이 10% 안이다.

J-20은 옆 도면의 배 아래선이 앞 도면보다 0.36m 낮다. 모형은 옆 도면을 따르므로 앞 도면의 배보다 낮은 자리가 앞 면적 오차 11.8% 가운데 4.9%다. F-22도 같은 차이가 0.21m이고 앞 면적 오차의 2.0%다.

전투기 동체의 단면은 점 10개다. 위 모서리와 어깨 사이에 점을 한 쌍 두어 캐노피 옆의 오목한 어깨를 그린다. 도면에 맞출 때는 이웃한 단면이 매끄럽게 이어지고 유리 아랫단이 동체에 붙는 범위에서만 점을 옮긴다. F-22의 정면 캐노피를 이 조건 없이 맞추면 14%까지 줄지만 기수 위에 혹이 생긴다.

F-22·라팔·토네이도·J-20은 옆 도면과 앞 도면의 캐노피 높이가 다르다. 최고점의 차이는 전장의 1.3%, 0.9%, 0.6%, 0.7%다. F-2의 옆 도면은 고정 앞유리를 뺀 덮개만, 앞 도면은 앞유리까지 캐노피로 그린다. 정면 동체의 윤곽에는 날개 뿌리와 수직 꼬리가 가린 자리도 들어 있다. 그 넓이는 기종에 따라 도면 칸의 2~12%다.

3면도가 있는 헬기는 전투기처럼 `plan.views`의 위·옆·앞 외곽선과 `plan.parts.canopy-side`를 적는다. 회전하는 로터와 축머리, 떼었다 붙이는 무장과 파일런, 기관포 총열은 빼고 위·옆·앞 면적 오차와 옆 캐노피 세 점을 판정한다. 모형의 무장 부품에는 `loose`를 켜고, 외곽에 넣어 잴 다리와 조준경에는 `"thin": false`를 적는다. 3면도가 없는 헬기는 `plan.sideSurvey`에 옆모습과 조종석을 잰 사진을 적고 옆 한 방향을 잰다.

기종 하나를 더하는 차례다.

```sh
npm run unit-factory -- run "99A식"                 # 1. 사진과 치수를 모으고 값으로 지은 초안까지
# 2. 캐시의 units/<기종>/photos 를 열어 보고 tools/unit-factory/forms/<기종>.json 을 적는다
npm run unit-factory -- run "99A식" --from 짓기     # 3. 적은 외곽선으로 세운다
npm run unit-factory -- pair "99A식"                # 4. 실물과 나란히 놓은 pair.jpg 를 보고 3번부터 되풀이
# 5. 맞춘 특징을 matched 에 옮기고 3번을 한 번 더 돌려 통과를 확인한 뒤 커밋한다
```

기종별 텍스처는 한 번 그린다(`skin.js`). 부품을 앞·뒤·좌·우·위 다섯 판으로 펴고 바탕색 → 위장 무늬 → 판 이음과 볼트 → 모서리 벗겨짐 → 번호와 국가 표식 → 긁힘·때·기름·흙먼지를 차례로 쌓아 색, 법선, 거칠기·금속 세 장을 만든다. 표식은 손잡이나 상자가 지나지 않는 면을 찾아 놓는다. 시험실의 원본 크기는 2048, 손가락으로 쓰는 기기는 1024다. 지도 전투의 크기는 [웨이브](../design/BATTLE-CANON.md#웨이브)의 표를 따른다.

지도 전투의 모형 전환은 [거리 단계](../design/BATTLE-CANON.md#60프레임)를 따른다. 체력·피해·속도·사거리·맞는 반지름은 기종이 달라도 종류마다 같다. [기종 목록](src/enemies/units/index.js)의 `fleet`이 지도 전투에 나오는 기종을 정한다.

### 줄인 모형

적과 잔해가 그리는 삼각형은 단계마다 미리 골라 `src/enemies/slim.json`에 구워 둔다. 로딩의 [작업자](../game-map/src/battle/unit-worker.js)가 기종 자료로 부품을 지은 뒤 [구운 목록을 입힌다](src/enemies/factory/slim.js). 모형을 고친 기종은 다시 굽는다. 지은 부품의 삼각형 수가 구울 때와 다르면 목록을 쓰지 않고 지은 그대로 그린다.

```sh
node game-mode/tools/unit-factory/slim/make.mjs 1 2 kor-k2   # 단계(0 가까이, 1 중간, 2 멀리)와 기종. 적지 않으면 모두 굽는다
node game-mode/tools/unit-factory/slim/escort.mjs 0 body     # 호위전차 body, 부포 agl·kashtan·cram·hmg, 컨테이너 pod·door
```

호위전차와 부포, 강하 컨테이너는 코드로 짓는 모형이라 따로 굽는다. 결과는 `game-map/src/battle/escort-slim.json`이고 [게임이 합친 도형](../game-map/src/battle/escort-parts.js)에 입힌다. 네 대뿐이고 우리 전차 곁에 늘 있어, 중간과 먼 모형도 윤곽을 1화소까지만 어긋나게 둔다. 모형을 고치고 다시 굽지 않으면 [시험](../game-map/src/battle-escort-draw.test.js)이 실패한다.

- 포탑을 돌리고, 포탑과 차체를 떼어 낸 자세까지 300번 보아 한 번도 나오지 않은 면을 뺀다. 유리 너머로 보이는 면은 남긴다.
- 이웃한 정점을 하나로 모은다. 윤곽은 137방향(공중 기종은 74방향)에서 견준다. 그 단계가 가장 크게 그려질 때 가까운 모형은 1화소, 중간과 먼 모형은 3화소 넘게 어긋나는 모으기를 하지 않는다. 가까운 모형은 카메라가 가장 가까이 가는 9m의 화소로 잰다. 잘 보이는 면이 처음 자리에서 벗어나는 거리도 3화소까지다.
- 허용치는 업계의 수치를 따른다. [Simplygon](https://simplygon.com/posts/dd10914d-b7a4-4a78-9b3c-35eec441495d)은 1화소가 보수적인 기본값이고 3~5화소도 바뀌는 순간이 대개 보이지 않는다고 적는다. [안드로이드 문서](https://developer.android.com/games/optimize/geometry)는 단계마다 삼각형을 절반으로 줄이고, 삼각형 하나를 10화소 넓이보다 크게 두라고 한다. 값은 `carve.mjs`의 `loose`에 있다.
- 가는 부품은 통째로 빼지 않는다. 포신, 안테나, 로터처럼 폭이 허용치보다 좁은 부품은 그 자리에서 허용치 안에 남은 것이 있어야 한다.
- 칠과 재질은 원래 삼각형의 것을 잇는다. 피격 상자, 약점 자리, 총구 자리는 기종 자료에서 읽으므로 바뀌지 않는다.
- 도구는 구운 모형을 줄일 때와 다른 방향에서 다시 재어, 가장 큰 어긋남(화소), 허용치를 넘은 윤곽의 몫(%)과 그 자리, 카메라를 향한 삼각형 하나의 평균 넓이(화소), 여덟 화소가 넘는데 빠진 부품(`gone`)을 적는다.

### 그림자 도형

유닛의 그림자는 따로 지은 도형 둘이 드리운다. 규칙과 세모의 상한은 [유닛의 그림자](../design/BATTLE-CANON.md#유닛의-그림자)에 있다. 모형을 고친 기종은 도형을 다시 짓는다. 모형과 도형의 그림자가 가까운 것 4%, 먼 것 12%보다 다르면 [시험](../game-map/src/battle-unit-shades.test.js)이 막는다.

```sh
node game-mode/tools/unit-factory/shades/make.mjs kor-k2 kor-lah   # 적. 기종을 적지 않으면 32종을 모두 짓는다
node game-mode/tools/unit-factory/shades/own.mjs tank escort       # 내 전차, 호위전차, 강하 컨테이너(pod, door), 부포(무기 id)
```

적의 도형은 `src/enemies/shades.json`, 나머지는 `game-map/src/battle/shadow-own.json`에 적힌다. 꼭짓점은 1cm 정수이고 넷째 값은 함께 움직이는 무리의 번호다.

<a id="광주-지도-전투"></a>

## 지도 전투

모든 기기가 [첫 화면](../design/UI-CANON.md#서비스-화면)의 로딩에서 서울 지도와 작전 지도, 기본 경로, 전투 모형과 효과음을 [준비한다](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김). 로딩을 마치면 도시를 고르고 `둘러보기`나 `아르고스 투입`을 누른다. 데이터 절약이나 움직임 줄이기를 켜면 서울 상공의 정지 그림을 유지한다.

효과음 파일은 로딩 중에 재생할 수 있게 변환한다. 첫 터치나 키 입력으로 오디오 장치를 켠다. `둘러보기`을 고르면 하강을 마친 뒤 [지도 배경음](../design/UI-CANON.md#소리와-진동)을 재생한다.

지도나 전투 주소를 직접 열면 첫 화면이 나온다. 서울에서는 `아르고스 투입`을 누르고 작전과 출발 지점을 고른다. 광주에서는 같은 단추로 광주 전투를 시작한다.

전투는 지도(`game-map/src/world-real`)의 장면, 960m 조각, 지형, 건물, 나무, 물, 다리, 도로, 해, 그림자, 하늘과 시간대를 그대로 쓴다. 이 폴더에서 탱크·무기·효과·적·소리·조작을 더한다. 도시 안에서는 조각을 넘나들며 달린다. 목적지까지 길을 잇지 못하면 가까운 도로로 먼저 이동하고 길을 다시 찾는다.

| 주소 | 하는 일 |
| --- | --- |
| `battle=1` | 탱크가 스스로 싸우고, 이동을 조작하면 직접 몬다([스스로 싸우는 탱크](#스스로-싸우는-탱크)). 옛 주소 `battle=auto` 도 같다 |
| `to=위도,경도;위도,경도` | 탱크가 좌표를 순서대로 경유한다. 서울의 끝은 신림동이다 |
| `region=` | 서울에서 시작하는 구역. 적지 않으면 종로·광화문이다 |
| `at=위도,경도` | 탐색에서 본 지도 중심을 전투에 넘긴다. 전투에서 탐색으로 돌아올 때는 전차 위치를 넘긴다. |
| `seed=2` | 탱크와 적이 뽑는 난수를 씨앗에서만 뽑아 같은 전투를 다시 낸다. 시험과 프레임 측정에 쓴다. 없으면 할 때마다 다르다 |
| `nosmoke=1` | 연기와 불길을 만들지도 그리지도 않는다. 연기가 프레임에서 차지하는 몫을 견줄 때 쓴다. 피해, 무너짐, 파편, 소리는 그대로다 |
| 시계 | 지도의 [타임랩스](../design/LIGHTING-EFFECTS-CANON.md#타임랩스)다. 돌리면 시각이 가고 위쪽 꼭지를 누르면 시간이 흐른다. 휴대전화와 터치 태블릿에서는 작은 시계를 눌러 펼친다. 작은 시계를 끌거나 편 시계의 꼭지를 끌면 옮겨지고, 기본 자리 가까이 놓으면 돌아간다. 스페이스는 주포 그대로다 |
| `debug` | 치트 빌드(`npm run build:cheat`)에서 `window.__battle` 을 연다. 운영 빌드에는 없다. `__battle.field.report()` 는 집계를 준다. `parts=1` 을 붙이면 합치지 않은 원본 부품으로 그려 화소를 대조한다 |

### 지도 전투 조작

- **로그와 음악.** 왼쪽 위 로그는 데스크톱에서 화면 너비의 42%와 440px 중 작은 너비에 최대 18줄을 쓴다. 휴대전화에서는 화면 너비의 31%(높이 376px 미만은 24%)에 10px 글자로 4줄까지 쓴다. 음악과 시각은 데스크톱에서 키 안내 바로 위, 태블릿 터치 화면에서 조종 원판 오른쪽에 둔다. 휴대전화와 태블릿의 자리와 여는 방식은 [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면)을 따른다.

- **메인화면으로 나가기.** 2D와 3D 둘러보기에서는 오른쪽 위 단추로, 전투에서는 [멈춤 화면](../design/BATTLE-CANON.md#멈춤과-음량)에서 첫 화면으로 나온다. 다른 모드는 [첫 화면의 두 단추](../design/UI-CANON.md#화면-배치)로 시작한다.
- **늘 쓰는 것.** WASD·방향키 또는 왼쪽 조종 원판으로 주행한다. Space는 주포, Q는 미사일, R은 표적 전환 신호를 보낸다. 터치에서는 오른쪽 단추를 쓴다. 두 손가락으로 확대·축소한다.
- **명령.** Tab을 누르거나 터치 화면의 명령 단추를 짚으면 메뉴가 열린다. 손을 뗀 뒤 방향키·WASD 또는 화면의 칸으로 고른다. Tab, Esc 또는 메뉴 밖을 눌러 닫는다. Esc와 화면의 `멈춤` 단추는 [전투를 멈춘다](../design/BATTLE-CANON.md#멈춤과-음량). Tab을 누른 채 방향을 두 번 입력해도 된다. 터치에서는 명령 단추를 짚은 채 한 방향으로 48px 넘게 민 뒤 잠깐 멈추거나 방향을 바꿔 다시 민다. 한 번에 길게 밀면 첫 방향만 고른다. 칸을 눌러 화면이 바뀐 뒤 0.35초 안의 누름은 받지 않는다. 첫 방향은 목적지(↑), 조종(↓), 시점(←), 사격(→)이다. 조종에서 자동(↑), 직접(↓), 도시 복구(→)를 고른다. 도시 복구는 시험실과 같은 동작으로 건물, 다리, 거리 시설을 되돌린다. 메뉴가 닫혀 있을 때 Esc를 누르면 조종 메뉴가 열리고 선택하거나 닫을 때까지 전투를 멈춘다. 직접 조종은 선택을 저장한다. [명령 메뉴 정본](../design/BATTLE-CANON.md#명령-메뉴).
- **무장고.** 작전 지도의 `무장고` 탭이나 멈춤 화면의 `무장고` 단추로 연다. 전차 화면을 끌어 돌리고 휠·두 손가락으로 확대하며, 자리를 고른 뒤 부포를 `장착`·`해제`·`구매`하고 그 자리의 교전 규칙을 지상·공중·양용으로 고른다. Esc나 ×로 닫는다. 6연장 로켓은 부포 가운데 가장 먼 286m까지 쏘고, 여섯 발을 쏜 뒤 0.25초 만에 다시 여섯 발을 쏜다(2026-12-27 사용자 지시). 토마호크·LOCAAS·HAROP 순항미사일은 올라간 뒤 위에서 내려친다(2026-12-24 사용자 지시). [무장고 정본](../design/BATTLE-CANON.md#무장고) · [화면](../game-map/src/battle/armory.js) · [무기 목록](src/weapons/catalog.js)
- **무장고 저장.** 격파·거점 스캔으로 잔해가 올라도 메모리만 바꾼다. `flush()` 하나가 멈춤 화면·무장고 열고 닫기, 루프 리셋, `visibilitychange`·`pagehide`, 바뀐 뒤 25초 때에 레코드 하나를 적는다. [저장 규칙](../design/BATTLE-CANON.md#무장고) · [상태](../game-map/src/battle/armory-state.js)
- **키 안내.** 왼쪽 아래 Tab 안내는 명령을 처음 고르면, R 안내는 다른 적으로 표적을 처음 바꾸면 사라진다. 두 기록을 브라우저에 따로 저장한다. 조작 표시가 숨을 때도 남은 키 안내는 보인다. 휴대전화와 터치 조작 화면에서는 키 안내를 숨긴다.
- **포탑별 표적.** 사격에서 포탑별(↓)을 고르면 주포·미사일포드와 부포를 끼운 자리의 줄이 열린다. 같은 부포를 두 자리에 끼웠으면 줄도 둘이고 따로 바뀐다. Tab이나 손을 떼도 목록은 열린 채로 둔다. ↑↓(W·S)로 줄을 고르고 ←→(A·D)로 양용·지상·공중을 바꾼다. 줄을 누르면 다음 값으로 바뀐다. Tab, Esc, 목록 밖 누르기로 닫는다. 목록을 조작할 때도 탱크는 전투와 주행을 이어 간다.
- **사격 값.** 전부(↑), 지상(→), 공중(←)은 모든 포탑에 같은 값을 저장한다. 포탑별 목록에서 양용은 초록, 지상은 주황, 공중은 하늘색이다. 유탄발사기와 화염방사기도 사거리 안의 공중 표적을 고를 수 있다. 주포·미사일 포드와 지금 장착한 부포의 값이 섞이면 첫 명령 화면의 사격 옆에 포탑별로 표시한다. 다음 전투는 브라우저에 저장한 각 포탑의 값을 읽는다.
- **저절로 되는 것.** 부포 장착·사격, 주포 자동조준, 적 반격·웨이브, 고도에 따른 조준, 안정기와 도심 건물이 켜져 있다. 자동 조종 중 3초 동안 입력이 없으면 조작 표시가 사라진다. 숨은 단추를 처음 짚으면 표시가 돌아온다. 조종 원판은 바로 듣는다.
- **시험실.** 치트 빌드에서 L로 열고 닫는다. 개발 패널과 F·T·V·E·J·C·B·K 키는 시험실에서 쓴다. J로 전투기를 직접 부르려면 시험실을 연다. 위치 초기화는 패널 단추를 쓴다. 시험실에서 옮긴 부포는 저장하지 않으며, 시험실을 닫으면 무장고에 저장한 장착으로 돌아간다.

`command.add(direction, { label, value, choices })`로 명령을 등록한다. 방향은 `up`, `right`, `down`, `left`다. `value()`는 화면에 표시할 현재 값이다. `choices`는 방향별 `{ label, value, run }`이며 `value`가 현재 값과 같으면 주황색으로 표시한다. `list: true`인 선택은 방향 명령 대신 목록을 연다.

### 아르고스 기록

[아르고스 기록 정본](../design/BATTLE-CANON.md#아르고스-기록).

### 수동 전술 지정 타격

[수동 전술 지정 타격 정본](../design/BATTLE-CANON.md#수동-전술-지정-타격).

### 호위전차

이동과 교전, 강하와 출격은 [호위전차 정본](../design/BATTLE-CANON.md#호위전차)을 따른다.

- **그리기.** 전차, 컨테이너, 재질은 로딩 화면에서 다 만든다. 네 대는 `game-map/src/battle/escort-draw.js`가 묶어 그린다. 움직이는 무리의 행렬을 텍스처 한 장에 적고 셰이더가 읽으므로 기체 수가 늘어도 드로우는 늘지 않는다. 궤도판은 가까운 기체의 것만 그린다. 부르기 전과 모두 사라진 뒤에는 아무것도 그리지 않는다.
- **부르는 법.** `field.escort.deploy(번호들)`이 강하를 시작한다. 한 대가 나올 때마다 `field.escort.onReady(번호, 자리, 방향)`을 부른다. 그때부터 레이더와 반동은 전투 쪽이 `idle(전차, 초)`로 움직인다. `tanks[번호]`의 `turretYaw`, `gunPitch`, `auxMgHead`, `slotMod`를 돌리면 그대로 그려지고, 달린 거리는 `roll(왼쪽, 오른쪽)`에 넘긴다. `soot`을 1로 두면 검게 탄다.
- **시험실.** `/game-mode`의 시험실에서 네 기체와 컨테이너를 돌려 보고 네 대 강하를 재생한다.

### 네 언어

[네 언어 정본](../design/BATTLE-CANON.md#네-언어).

### 아르고스 문구

[아르고스 문구 정본](../design/BATTLE-CANON.md#아르고스-문구).

### 스스로 싸우는 탱크

[스스로 싸우는 탱크 정본](../design/BATTLE-CANON.md#스스로-싸우는-탱크).

### 목적지와 경유지

첫 화면이나 서울 탐색에서 ARGOS 투입을 누르면 작전 지도가 열린다. 장소나 지도 지점을 눌러 출발점을 바꾸고, 실제 도로 거리가 표시된 세 길 중 하나를 고르거나 직접 짠다. 탐색에서 열면 지금 자리를 먼저 고른다. 입력 없이 10초가 지나면 을지로3가에서 중간 길로 출발한다. 입력하면 초 읽기가 멈춘다. 다른 앱에 갔다 오면 10초를 새로 센다. 다음 투입에서는 이어서 또는 처음부터를 고를 수 있다. 스마트폰은 세로로 들어도 같은 가로 화면을 돌려 그린다. 운영 화면에서 [만든 코스와 새 장소](../design/BATTLE-CANON.md#만든-코스와-새-장소)도 같은 지도에 나온다.

작전 지도를 보는 동안 고른 출발점의 지도 조각을 준비한다. 전차·적 모형과 셰이더는 첫 화면에서 미리 준비한다. 출발을 확정하면 [오프닝](#오프닝)이 화면을 덮고, 오프닝이 끝나면 전차가 대기하는 곳에서 전투를 시작한다.

데스크톱 작전 지도는 화면 높이 대부분을 쓰며 장소 이름은 13px 이상, 정류장 목록은 14px 이상으로 표시한다.

전투 중 길을 고르면 이미 들른 곳이 있어도 그 길의 경유지를 처음부터 모두 지난다. 자동 조종을 다시 고르면 가던 다음 정류장으로 이어 간다. 직접 몰 때는 경유지 반경에 들어가면 바로 스캔한다. [신림동에 도착하거나 을지로3가로 복귀할 때](../design/BATTLE-CANON.md#목적지와-경유지)는 정차해야 한다. 안내한 길과 다른 길로 와도 장소 반경 안의 도로 종점이나 장소 중심에 멈추면 정차 시간을 센다. 신림동은 6초, 을지로3가는 4.5초를 채우면 스캔을 마친다. 아래 줄과 두 지도에는 남은 길을 표시한다.

[목적지와 경유지 정본](../design/BATTLE-CANON.md#목적지와-경유지).

아르고스 장소의 진입·스캔 완료·이탈은 `lq:argos-place`의 `id`, `tier`, `phase`로 전달한다. 한강 본류와 한강 다리 진입은 `lq:argos-water`를 보낸다. 길을 다시 찾으면 현재 길에서 벗어난 거리(미터)를 `lq:argos-route`로 보낸다. 신림동 최종 기록이 `lq:argos-reboot`를 보내면 `lq:argos-loop`로 마친 바퀴 수를 전달하고 을지로3가로 출발한다. 경로를 적용하면 도로망 계산 뒤 `lq:argos-route-selected`로 정류장 이름 배열 `stops`와 전체 거리 `km`를 한 번 보낸다. 거리는 km 소수점 첫째 자리까지 쓴다.

### 오프닝

[오프닝 정본](../design/BATTLE-CANON.md#오프닝).

### 도하

[도하 정본](../design/BATTLE-CANON.md#도하).

### 표적과 건카메라

작은 지도 아래의 건카메라는 조준된 적을 보여 준다. 모든 표적을 놓치면 창이 닫힌다. [표적과 건카메라 정본](../design/BATTLE-CANON.md#표적과-건카메라).

### 적 표시

[적 표시 정본](../design/BATTLE-CANON.md#적-표시).

### 서울

[서울의 전투 지형 정본](../design/BATTLE-CANON.md#서울의-전투-지형).

### 카메라와 화면

카메라와 탱크 사이를 가리는 건물은 벽과 지붕 전체를 약 0.2초에 걸쳐 점묘로 걷고, 다 걷히면 한 화소도 남기지 않는다. 건물이 시야를 벗어나면 서서히 되돌린다. 카메라 거리는 그대로 유지한다. 옅어질 수 있는 곳에 걸친 건물만 점묘 셰이더로 그린다. [가려진 면을 칠하지 않는다](../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)

[카메라와 화면 정본](../design/BATTLE-CANON.md#카메라와-화면).

### 깜박임과 카메라 거리 측정

[카메라와 해상도 정본](../design/BATTLE-CANON.md#카메라와-화면).

```sh
npm run -s build:map
npm run build:cheat
node game-map/tools/battle-flicker.mjs --out .local-data/battle-flicker/after --video
```

Chrome을 ANGLE Metal과 음소거로 연다. 실제 지도에서 같은 씨앗과 속도 1배로 세종대로, 강남대로, 성수동, 잠실, 광주를 각각 60초 주행한다. `--root`로 수정 전 빌드 폴더를 지정하면 같은 시험을 돌릴 수 있다. `--places`, `--seconds`, `--seed`로 장소, 시간, 씨앗을 바꾼다.

장면을 그릴 때마다 보이기와 인스턴스 수를 기록한다. 1초 안에 꺼지거나 줄었다가 이전 값으로 돌아오면 이름별로 센다. 캔버스의 본 그림을 128×72로 줄여 세 장씩 비교한다. 앞뒤 평균 밝기 차이가 3 미만이고 가운데 장의 평균 색 차이가 양쪽에 각각 6을 넘으며 앞뒤 차이의 2.5배를 넘으면 한 장이 튄 것으로 센다. 발사나 붕괴가 기록된 세 장은 이 계산에서 뺀다. 이동 중 카메라에서 주시점까지의 거리가 초당 5% 넘게 바뀐 구간도 센다. JSON에 그린 장수, 95백분위 프레임 간격, 해상도 배율과 오류를 남긴다. `--video`는 세종대로와 강남대로의 캔버스를 초당 최대 60장으로 저장한다. `--timing`은 화소, 장면의 보이기와 그리기 목록을 읽지 않고 프레임을 잰다. `--fresh`는 장소마다 저장한 배율을 지운 상태로 연다. 본 그림의 프레임마다 새로 그리기 목록에 들어온 메시 항목, 그리기 호출 수와 시점의 각도·CPU 시간을 기록한다. `--ratio`로 화소 배율을 고정해 시작 배율 후보를 잰다. `--inspect`는 튄 장면의 앞·가운데·뒤 세 장을 한 파일에 담고 그 사이에 폭발이 있었는지 기록한다. 항법등은 집계에서 뺀다. 포구 효과와 서로 다른 유닛이 같은 메시를 쓴 횟수는 따로 적는다. 나머지는 기종이나 시설 이름과 원인별로 집계하고, 건카메라를 그리는 동안 본 화면의 보이기·모양·개수가 바뀌었는지 확인한다.

### 60프레임

[60프레임 정본](../design/BATTLE-CANON.md#60프레임).

### 웨이브

[웨이브 정본](../design/BATTLE-CANON.md#웨이브).

### 지도와 만나는 자리

지도 빌드(`game-map/vite.config.js`)가 이 폴더의 `compat/three.js` 와 `scene.js` 두 파일만 `game-map/src/battle` 의 것으로 바꿔 잇는다. 나머지 모듈은 원본 화면과 같은 코드다. 원본 모듈은 `src/field/hook.js` 의 `field.ready` 가 참일 때 지도에 높이·건물·적의 길을 묻는다.

지도 화면, 전투, 시안은 한 페이지에 놓이고, 전투 준비는 탐색 중에 끝난다. 그래서 시안의 단추는 시안 조작판 안에서만 찾는다(`ui/original-keys.js`). `style.css`에서 `button`이나 `body`처럼 요소 이름만 쓴 규칙은 시안 페이지(`html`의 `data-original`), 전투(`body`의 `data-battle`), 작전 지도, 무장고 안에서만 듣는다. 탐색 화면의 글꼴, 단추 크기, 커서는 전투 준비가 끝나도 바뀌지 않는다. [시험](../game-map/src/shared-page.test.js)

| 파일(`game-map/src/battle/`) | 내용 |
| --- | --- |
| `index.js` | 준비와 한 걸음. 로딩 화면에서 유닛·파편·조각의 버퍼와 셰이더를 만들어 둔다 |
| `hooks.js` | 조각 지도와 만나는 자리: 조각이 서고 닫힘, 무너진 건물 번호, 잃은 차, 끊긴 다리. 차의 자리와 사람이 피할 자리는 투입할 때 끼우고 나갈 때 뺀다 |
| `three.js` · `scene.js` | 지도의 색 관리 안에서 원본의 색 값을 지키는 재질, 전투 카메라와 무리 |
| `shadow.js` | 지도의 해 그림자 맵 사본 위에 움직이는 물체를 프레임마다 덧그린다 |
| `merge.js` · `units.js` | 탱크와 적의 부품 합치기, 적 꺼내 쓰기 |
| `batch.js` · `sprites.js` | 파편·탄·탄피·충격파와 연기를 인스턴스로 그리기 |
| `ground.js` | 높이, 물, 시야선, 둘레 건물 |
| `ruins.js` | 건물이 맞고 무너지는 차례, 조각을 여닫을 때의 건물, 되돌리기를 전투가 부르는 이름에 잇기 |
| `ruin-cut.js` · `ruin-parts.js` · `ruin-tiers.js` · `cut.js` | 건물 한 채의 부품 모으기, 층 높이에서 자르기, 떼어 낸 건물의 목록 |
| `clip.js` · `tier-planes.js` | 평면으로 삼각형 자르기, 층을 나누는 높이. 화면과 작업 스레드가 함께 쓴다 |
| `cut-ahead.js` · `cut-worker.js` · `cut-job.js` | 큰 전용 모형을 [작업 스레드에서 미리 자르기](../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다) |
| `ruin-mounts.js` · `ruin-paint.js` | 떼어 낸 건물이 빌리는 묶음 64벌, 파괴용 도형과 재질 |
| `ruin-merged.js` · `ruin-landmarks.js` | 합친 메쉬에서 건물의 구간 지우고 되돌리기, 자기 모형이 선 건물 |
| `ruin-queue.js` · `ruin-book.js` | 무너질 차례, 무너진 건물의 기록 |
| `ruin-rubble.js` · `ruin-frame.js` | 무너진 자리의 잔해와 콘크리트 뼈대 |
| `building-record.js` | 전투가 쓰는 건물 기록과 건물 축의 점 |
| `crumble.js` | 들이받기·무너짐·갈기를 전투가 부르는 이름에 잇기 |
| `crumble-push.js` · `hold.js` | 전차와 호위전차가 미는 걸음, 버티는 시간 |
| `crumble-fall.js` | 떼어 낸 층이 눌려 내려앉는 동안의 기록 |
| `fall-takes.js` | 미리 계산한 층의 자세 |
| `crumble-grind.js` | 남은 잔해를 궤도로 갈기 |
| `crumble-dust.js` · `crumble-outline.js` | 부서질 때 나는 먼지·조각·금, 윤곽에서 자리 뽑기 |
| `flames.js` | 포구·착탄의 불길과 흙 줄기 |
| `flat-car.js` | 밟힌 차의 모양 |
| `drivers.js` · `driver-*.js` · `driving.js` | 민간 차량의 상태와 움직임, 값과 셈 |
| `torn.js` | 층이 갈라진 자리의 깨진 벽·철근·칸막이벽 |
| `dust.js` | 먼지·잔조각·금의 그림, 버퍼, 셰이더 |
| `models.js` | 전용 모형이 선 건물을 부수는 자리 |
| `recoil.js` | 주포 세 문의 진동 |
| `decks.js` · `deck-spans.js` · `deck-picture.js` · `deck-fall.js` · `strips.js` · `strip-shape.js` | 다리와 고가의 칸 나누기, 절단과 낙하 |
| `pier-stand.js` · `pier-ram.js` | 다리 기둥의 자리와 무너짐, 밀기와 비켜 가기 |
| `start.js` · `han.js` | 서울의 시작 자리, 한강 다리 |
| `streets.js` · `street-*.js` · `felled-trees.js` · `fallen-fixtures.js` · `crushed-cars.js` | 나무·가로등·전신주·신호등·표지판·가드레일·차·사람 |
| `contact-shades.js` | 접촉 그림자 |
| `roads.js` · `roads-worker.js` | 차도 길 잇기, 적의 등장과 이동 |
| `road-trail.js` · `deck-line.js` | 우리 전차가 지나온 길과 끊긴 자리 앞쪽 버리기, 차도 선이 60m 넘게 빈 상판의 가운데 선 |
| `../mapped/way-floors.js` | 길목이 선 바닥(땅이나 상판의 높이), 두 점 사이에 바닥이 이어지는지 |
| `field.js` · `tally.js` | 원본이 묻는 함수 잇기, 카메라 거리, 집계와 자동 조종 |

### 탱크와 적을 그리는 방법

원본 탱크는 부품 메쉬 396개다. 함께 움직이는 덩어리(차체, 포탑, 주포, 포신마다, 부포마다)를 한 메쉬로 합치고, 부품마다 다른 색·거칠기·금속·발광 값은 표 텍스처에서 읽어 한 재질로 그린다. 바퀴는 버텍스 셰이더가 궤도가 구른 거리로 돌린다. 화면에는 이 덩어리들과 궤도판을 다시 이어 [드로우콜 12회 안에서](../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법) 그린다. 탱크의 형상·법선·UV·재질 값은 원본과 같다. 적은 [유닛 자동기계](#유닛-자동기계)의 기종을 종류마다 같은 방법으로 합쳐 지오메트리를 나눠 쓴다.

### 파괴

[파괴 정본](../design/BATTLE-CANON.md#파괴).

### 들이받기와 무너짐

[들이받기와 무너짐 정본](../design/BATTLE-CANON.md#들이받기와-무너짐).

### 포구와 착탄의 불길

[포구와 착탄의 규칙](../design/BATTLE-CANON.md#전투-효과음과-불길).

위키미디어 공용의 사진을 보고 맞췄다. [M1A1 사격](https://commons.wikimedia.org/wiki/File:M1-A1_Abrams_Fire.jpg)에서 차체 길이만큼 뻗어 찢기는 불길을, [CALFEX 전차 사격](https://commons.wikimedia.org/wiki/File:CbR_IV_CALFEX_150625-A-BS310-187.jpg)에서 주황 조각이 곧바로 검은 연기로 바뀌는 모습을, [5인치 함포](https://commons.wikimedia.org/wiki/File:5-54-Mark-45-firing.jpg)에서 연기 앞으로 먼저 나가는 줄기를, [위치타 일제 사격](https://commons.wikimedia.org/wiki/File:USS_Wichita_(CA-45)_firing_broadside_c1944.png)에서 이어진 포연을, [.50 기관총](https://commons.wikimedia.org/wiki/File:US_Navy_070822-F-8678B-105_Builder_Constructionman_Apprentice_Jonathan_Dibiasi_lights_up_the_night_sky_with_the_M2_.50-caliber_machine_gun_while_Steelworker_Constructionman_Apprentice_Steven_A._Amador_provides_cover_with_his_M1.jpg)에서 길고 뾰족한 총구 불꽃을 따랐다.

### 민간 차량

[민간 차량 정본](../design/BATTLE-CANON.md#민간-차량).

### 원본에 없어서 정한 값

[원본에 없어서 정한 값 정본](../design/BATTLE-CANON.md#원본에-없어서-정한-값).

### 진행률 뉴스

[진행률 뉴스 정본](../design/BATTLE-CANON.md#진행률-뉴스).

## 원본과 비교

`?debug` 를 붙이면 `window.__lq`(scene, camera, renderer)가 열린다. 같은 난수 씨앗·가상 시계로 원본과 새 판을 같은 시점에 찍어 화소 차이를 잰다.
