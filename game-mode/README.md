# 게임 모드

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · [게임 모드 계획](../records/GAME-MODE-PLAN-20261219.md)

사용자가 Gemini와 만든 HT-03 3연장 초중전차 시안(원본 [`ht_03_3_3d.html`](../references/Gemini/ht_03_3_3d.html), three.js r128 한 파일)을 모듈로 나눠 프로젝트의 three 0.187 에서 돌린다. `npm run build:game-mode` 가 `public/game-mode/` 로 내보내고 `npm run build`와 Vercel 빌드가 함께 만든다. 운영 주소는 `/game-mode` 다. 원본 파일은 고치지 않는다.

```sh
npm run build:game-mode
npm run build && npm run start -- --port 43960   # /game-mode 로 연다
```

## 코드 나눔

원본 스크립트의 위에서 아래 순서를 그대로 모듈로 옮겼다. 앞 모듈은 뒤 모듈의 함수를 `late`(`src/late.js`)로 부른다. 지도 장면에 얹을 때는 탱크·무기·효과·적·소리·입력 폴더 단위로 가져간다.

| 폴더 | 내용 |
| --- | --- |
| `src/tank/` | 재질, 차체·궤도·포탑·주포, 부포 슬롯과 모듈, 차동 궤도 주행(`steering.js`) |
| `src/weapons/` | 투사체, 주포 일제사격, 측면 미사일 포드 |
| `src/effects/` | 연기·충격파·파편·탄피 생성과 갱신 |
| `src/enemies/` | 적 재질·모양, 전투기·폭탄, 웨이브·피해·화력관제 |
| `src/world/` | 지형, 건물·랜드마크와 4가지 붕괴, 배치 |
| `src/audio/` | 원본 합성음(`synth.js`), 소리 파일 모음(`library.js`), 진입점(`index.js`) |
| `src/input/` | 마우스(`pointer.js`), 키보드(`keyboard.js`), 입력 방식 판별(`mode.js`), 터치(`touch.js`) |
| `src/ui/` | 패널 버튼·슬라이더, 시험실(`lab.js`) |
| `src/field/` | 광주 시험장(`?field=gwangju`)과 자동 전투 |
| `src/compat/three.js` | r128 과 같은 그림을 내기 위한 three 0.187 맞춤 |
| `src/main.js` | 프레임 갱신(`animate`)과 시작 |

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
| 태블릿·휴대폰 터치 | 왼쪽 아래를 짚으면 스틱이 나타나 주행(W·A·S·D), 화면 드래그는 시점과 조준, 두 손가락은 확대와 자유시점, 오른쪽 아래 버튼은 주포(누르고 있으면 계속)·미사일·부포·자동조준, 부포는 손가락으로 끌어 옮긴다. 나머지 기능은 `패널` 버튼으로 연다 |

입력 방식은 마지막으로 쓴 입력으로 정한다(`body[data-input]`: touch, pointer, keyboard). 터치 화면의 패널은 휴대폰에서 접힌 채 시작한다.

남은 차이: 환경 맵(PMREM)을 만드는 방식이 r128 과 달라 위를 향한 거친 면의 환경 반사가 다르다(같은 구에서 읽은 값은 작업 기록 비교 표). 같은 난수·같은 시간으로 찍은 정지 장면은 눈으로 구별되지 않는다.

## 소리

`src/audio/index.js` 는 소리마다 원본 함수 이름에서 `play` 를 뺀 이름을 붙이고, `public/audio/sounds.json` 에 같은 이름의 파일이 있으면 파일을 재생한다. 파일이 없거나 아직 풀리지 않았으면 원본 합성음을 낸다. 소리는 첫 터치·키·클릭 뒤에 켜진다(iOS 포함). 파일 소리는 카메라와 소리 위치의 거리로 줄고 좌우로 놓이며, 이름마다 동시 재생 수가 있다.

```json
{ "version": 1, "sounds": {
  "CannonBlast": { "files": ["CannonBlast_v1.ogg", "CannonBlast_v2.ogg"], "gain": 1, "maxVoices": 4, "priority": 2 },
  "Drive_slow": { "files": [{ "ogg": "Drive_slow.ogg", "m4a": "Drive_slow.m4a" }], "gain": 0.8, "loop": { "start": 0.0, "end": 4.0 } }
} }
```

이름: CannonBlast, ShellWhoosh, ImpactExplosion_weak·_strong, CasingPing_small·_large, AGLShot, FlameBurst, AutocannonShot, GatlingShot, MissileLaunch, HatchSound_open·_close, VehicleCrush_small·_large, BuildingChip, BuildingCollapse_low·_tall, EnemyCannon, EnemyMG, ArmorRicochet_small·_large, JetFlyby, BombWhistle, Drive_slow·_fast·_pivot(반복), LoFiBGM(반복), Scream(건물 붕괴 때 멀리서). `files` 의 파일은 `sounds.json` 이 있는 폴더를 기준으로 한다. 파일 항목이 `{ogg, m4a}` 이면 브라우저가 Ogg Opus 를 재생할 수 있을 때 ogg, 아니면 m4a 를 쓴다. 미디어룸이 만든 소리는 `public/audio/` 에 넣는다.

### 배경음악

`LoFiBGM` 은 완성곡 파일 하나를 이음매 없이 무한 반복한다(`loop` 구간이 있으면 그 구간). `BGM` 버튼이 켜고 끄고, 파일이 없으면 원본 로파이 합성음을 튼다.

## 시험실

패널 맨 아래 `시험실 열기`, L 키, 주소 끝 `?lab` 으로 연다(`src/ui/lab.js`). 소리 이름마다 버튼이 있어 하나씩 들을 수 있고(파일이 있으면 파일, 없으면 원본 합성음이며 어느 쪽인지 표시), 주행음 3종과 BGM 켜기·끄기, 유닛 하나씩 전시(적 주력전차·장갑차·헬기·전투기, 돌려 보기)가 있다. 새 음원은 `public/audio/` 와 `sounds.json` 에 넣고, 새 유닛은 `lab.js` 의 `units` 목록에 한 줄을 더하면 시험실에 나온다. 도시 지도 이식은 사용자가 다시 지시할 때 시작하며, 그때까지 게임 모드는 이 페이지 안에 둔다.

## 광주 시험장

`/game-mode?field=gwangju` 는 광주 경안천 수변 구역의 지도 자료(`game-map/public/data/gyeongan`)로 전장을 세우고 원본의 탱크·무기·폭발·적 코드를 그대로 돌린다. 원본 화면(`/game-mode`)은 시험장 코드를 받지 않는다. 코드는 `src/field/` 에 있고, 원본 모듈은 `src/field/hook.js` 의 `field.ready` 가 참일 때만 시험장 함수를 부른다.

| 주소 | 하는 일 |
| --- | --- |
| `?field=gwangju` | 직접 조종한다. 키·터치·버튼은 원본과 같다(E 웨이브, B 복구, R 위치 리셋) |
| `?field=gwangju&sim=1&seed=2` | 탱크와 적이 180초 동안 스스로 싸운다. 같은 씨앗은 같은 결과를 낸다. `time=` 으로 초를 바꾼다 |
| `&debug` | `window.__field` 를 연다. `__field.paused = true; __field.run(60)` 은 그리지 않고 60초를 돌려 집계를 돌려준다 |

| 파일 | 내용 |
| --- | --- |
| `ground.js` | 고도·다리 진입 경사·물 바닥을 1.5m 격자로 굽고 높이, 시야선, 둘레 건물을 답한다 |
| `buildings.js` | 지도의 `buildingSteps` 로 한 채씩 만들어 240m 칸마다 묶는다. 처음 맞은 건물은 묶음에서 그 버텍스 구간만 지우고 층 묶음으로 바꾼다 |
| `bridges.js` | 상판을 교각 자리에서 칸으로 나눈다. 칸마다 체력이 있고 끊기면 두 조각이 꺾여 떨어진다 |
| `street.js` | 지형·차도·보도·차선·물, 쓰러지는 가로수와 가로등 |
| `network.js` | 지도의 `walkingNetwork`·`walkingRoute` 로 만든 차도 길, 적의 등장과 이동 |
| `sim.js` | 자동 조종과 집계 |

### 고가도로를 받는 형식

`makeDeck(deck, rails, dir, cuts)` 에 아래 값을 넣으면 다리와 같은 방법으로 끊긴다.

| 값 | 내용 |
| --- | --- |
| `deck.ring`, `deck.deckY`, `deck.widthM`, `deck.name` | 상판 윤곽, 윗면 높이, 폭, 이름 |
| `rails` | 난간 선의 양 끝점 `{ start, end }` |
| `dir` | 길이 방향 단위 벡터 |
| `cuts` | 교각 자리(`dir` 방향 거리) |

지금 코드는 칸 하나의 높이가 일정한 상판만 다룬다. 경사진 고가는 칸마다 양 끝 높이가 있어야 하고, 굽은 고가는 칸마다 방향이 있어야 한다. 길에는 도로 번호마다 올라가는 상판 번호를 적어야 적이 고가 위와 아래 도로를 구분한다. 상판 메쉬는 칸마다 따로 있거나 칸마다 버텍스 구간이 있어야 한 칸만 지울 수 있다.

### 원본에 없어서 정한 값

| 값 | 내용 |
| --- | --- |
| 다리 칸 체력 | 원본의 높은 건물 식에 상판 높이를 넣었다: 280 + 높이 × 3.5 |
| 물 깊이 | 강 1.6m, 개울 0.5m. 면적 5,000㎡가 넘는 개울은 강처럼 막는다 |
| 적 등장 | 원본 적 사거리(122m) 밖 190m 안의 도로. 원본의 거리(44~88m)는 멈춰 쏘는 거리로 쓴다 |
| 적 길 | 중전차 9m, 장갑차 6m 이상 도로. 오른쪽 차로 2.2m·1.4m, 앞차 간격 9m, 선회 0.9·1.5rad/초 |
| 헬기 | 지붕보다 8m 위를 지키고 도는 중심이 초속 4m로 탱크를 따라간다 |
| 넘어지는 건물 | 40m부터 원본의 전도 방식을 쓴다 |
| 잔해 높이 | 16m 이하 건물 0.7m, 더 높은 건물 1.1m. 탱크가 밟고 지나간다 |
| 남기는 파편 | 260개 |
| 나무·가로등 | 탱크 중심 5.4m, 주포 착탄 7m 안에서 쓰러진다 |
| 자동 조종 | 230m 안의 적이 3기 이하면 다음 웨이브, 적이 보이면 12초까지 멈춰 쏘고 20초마다 다시 멈춘다. 미사일은 2.8초 간격 |

탱크에는 원본처럼 체력이 없다. 시험장은 경안천 구역 한 곳(동서 1,118m, 남북 813m) 안에서만 움직이고 이웃 구역을 이어 받지 않는다. 건물 모양과 높이는 지도와 같은 함수로 만들고 외벽 그림은 원본 시안의 것을 쓴다.

## 원본과 비교

`?debug` 를 붙이면 `window.__lq`(scene, camera, renderer)가 열린다. 같은 난수 씨앗·가상 시계로 원본과 새 판을 같은 시점에 찍어 화소 차이를 잰다.
