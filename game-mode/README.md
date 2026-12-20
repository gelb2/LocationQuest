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
| `src/field/hook.js` | 광주 지도 전투(`game-map/src/battle`)와 만나는 자리 |
| `src/compat/three.js` | r128 과 같은 그림을 내기 위한 three 0.187 맞춤 |
| `src/frame.js` | 한 번의 갱신(`update`). 원본 화면과 광주 지도 전투가 함께 부른다 |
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

이름: CannonBlast, ShellWhoosh, ImpactExplosion_weak·_strong, CasingPing_small·_large, AGLShot, FlameBurst, AutocannonShot, GatlingShot, MissileLaunch, HatchSound_open·_close, VehicleCrush_small·_large, BuildingChip, BuildingCollapse_low·_tall, EnemyCannon, EnemyMG, ArmorRicochet_small·_large, JetFlyby, BombWhistle, Drive_slow·_fast·_pivot(반복), LoFiBGM(반복), Scream(시험실에서만 들린다). `files` 의 파일은 `sounds.json` 이 있는 폴더를 기준으로 한다. 파일 항목이 `{ogg, m4a}` 이면 브라우저가 Ogg Opus 를 재생할 수 있을 때 ogg, 아니면 m4a 를 쓴다. 미디어룸이 만든 소리는 `public/audio/` 에 넣는다.

### 배경음악

`LoFiBGM` 은 완성곡 파일 하나를 이음매 없이 무한 반복한다(`loop` 구간이 있으면 그 구간). `BGM` 버튼이 켜고 끄고, 파일이 없으면 원본 로파이 합성음을 튼다.

## 시험실

패널 맨 아래 `시험실 열기`, L 키, 주소 끝 `?lab` 으로 연다(`src/ui/lab.js`). 소리 이름마다 버튼이 있어 하나씩 들을 수 있고(파일이 있으면 파일, 없으면 원본 합성음이며 어느 쪽인지 표시), 주행음 3종과 BGM 켜기·끄기, 유닛 하나씩 전시(적 주력전차·장갑차·헬기·전투기, 돌려 보기)가 있다. 새 음원은 `public/audio/` 와 `sounds.json` 에 넣고, 새 유닛은 `lab.js` 의 `units` 목록에 한 줄을 더하면 시험실에 나온다.

## 광주 지도 전투

`/game-map/index.html?city=gwangju&view=3d&battle=1` 은 운영 중인 광주 3D 지도 화면에서 전투를 켠다. 장면, 960m 조각, 지형, 건물, 나무, 물, 다리, 도로, 해, 그림자, 하늘, 시간대는 지도(`game-map/src/world-real`) 것이고, 이 폴더의 탱크·무기·효과·적·소리·조작을 그대로 얹는다. `battle` 이 없는 지도는 전투 코드를 받지 않는다. 시작 자리는 경안천 송정교 남쪽 110m, 광주대로 위다. 광주 안이면 조각을 넘나들며 달린다.

| 주소 | 하는 일 |
| --- | --- |
| `battle=1` | 직접 조종한다. 키·터치·버튼은 원본과 같다(E 웨이브, B 복구, R 위치 리셋) |
| `battle=auto&seed=2` | 탱크와 적이 스스로 싸운다. 탱크와 적이 뽑는 난수는 씨앗에서 나온다 |
| `debug` | `window.__battle` 을 연다. `__battle.field.report()` 는 집계를 준다. `parts=1` 을 붙이면 합치지 않은 원본 부품으로 그려 화소를 대조한다 |

### 지도와 만나는 자리

지도 빌드(`game-map/vite.config.js`)가 이 폴더의 `compat/three.js` 와 `scene.js` 두 파일만 `game-map/src/battle` 의 것으로 바꿔 잇는다. 나머지 모듈은 원본 화면과 같은 코드다. 원본 모듈은 `src/field/hook.js` 의 `field.ready` 가 참일 때 지도에 높이·건물·적의 길을 묻는다.

| 파일(`game-map/src/battle/`) | 내용 |
| --- | --- |
| `index.js` | 준비와 한 걸음. 로딩 화면에서 유닛·파편·조각의 버퍼와 셰이더를 만들어 둔다 |
| `hooks.js` | 조각 지도와 만나는 자리: 조각이 서고 닫힘, 무너진 건물 번호, 차와 사람이 피할 자리 |
| `three.js` · `scene.js` | 지도의 색 관리 안에서 원본의 색 값을 지키는 재질, 전투 카메라와 무리 |
| `shadow.js` | 지도의 해 그림자 맵 사본 위에 움직이는 물체를 프레임마다 덧그린다 |
| `merge.js` · `units.js` | 탱크와 적의 부품 합치기, 적 꺼내 쓰기 |
| `batch.js` · `sprites.js` | 파편·탄·탄피·충격파와 연기를 인스턴스로 그리기 |
| `ground.js` | 높이, 물, 시야선, 둘레 건물 |
| `ruins.js` · `cut.js` | 건물 한 채를 합친 메쉬에서 지우고 층 묶음으로 잘라 무너뜨리기, 잔해 |
| `models.js` | 전용 모형이 선 건물을 부수는 자리 |
| `recoil.js` | 주포 세 문의 진동 |
| `decks.js` | 다리 칸 절단과 낙하 |
| `streets.js` | 나무·가로등·전신주·신호등·표지판·가드레일·차·사람, 접촉 그림자 |
| `roads.js` · `roads-worker.js` | 차도 길 잇기, 적의 등장과 이동 |
| `field.js` · `tally.js` | 원본이 묻는 함수 잇기, 카메라 거리, 집계와 자동 조종 |

### 탱크와 적을 그리는 방법

원본 탱크는 부품 메쉬 396개다. 함께 움직이는 덩어리(차체, 포탑, 주포, 포신마다, 부포마다)를 한 메쉬로 합치고, 부품마다 다른 색·거칠기·금속·발광 값은 표 텍스처에서 읽어 한 재질로 그린다. 바퀴는 버텍스 셰이더가 궤도가 구른 거리로 돌린다. 궤도 판은 원본처럼 InstancedMesh 하나다. 적도 종류마다 같은 방법으로 한 번 만들어 지오메트리를 나눠 쓴다. 형상·법선·UV·재질 값은 원본과 같다.

### 파괴

- **건물.** 전투를 켜면 조각의 합친 메쉬가 건물마다 버텍스 구간을 남긴다(`world-real/geometry.js` 의 `ownership`). 체력의 8%가 깎인 건물은 그 구간을 지우고, 지도가 그 건물을 지을 때 쓴 함수와 재질로 만든 벽·지붕을 층 높이에서 잘라 세운다. 붕괴 네 방식과 체력 식은 원본 코드다. 무너진 자리에는 그 건물의 벽이 들쭉날쭉 남고 벽 조각과 슬래브가 쌓인다.
- **전용 모형.** 참조은병원·광주종합터미널·GA타워, 한옥과 성문, 온실은 지도가 건물 기록 대신 모형을 세운다. 모형의 삼각형에도 건물 번호를 적고(`world-real/street-buildings/own-models.js`, `old-town.js`), 무너질 때 그 모형을 층으로 잘라 쓴다(`models.js`). 광주의 건물 67,309채를 모두 부술 수 있는지 `game-map/src/battle-buildings.test.js` 가 센다.
- **고리와 비명.** 부서질 때 땅에 퍼지던 고리는 지도 전투에서 그리지 않는다. 건물이 무너질 때 붕괴음에 겹치던 비명 소리는 뺐다. 시안 화면의 고리는 그대로다.
- **기억.** 무너진 건물, 끊긴 다리, 쓰러진 나무와 전신주는 조각을 떠났다 돌아와도 그대로다. B 키가 모두 되돌린다.
- **다리.** 지도의 교각 자리에서 칸으로 나눈다. 칸이 끊기면 두 조각이 꺾여 떨어지고 위에 있던 탱크와 적도 떨어진다.
- **거리.** 나무·가로등·전신주·신호등은 지도의 그 모형이 쓰러진다. 차는 탱크 앞에서 서고, 깔리면 원본의 차량 압사 효과로 납작해진다. 사람은 탱크와 적 차량이 오면 물러난다.

### 원본에 없어서 정한 값

| 값 | 내용 |
| --- | --- |
| 탱크의 환경 맵 세기 | 1.6. 같은 구도에서 원본과 나란히 찍어 맞췄다. 해가 약해지면 함께 낮아진다 |
| 포구 화염의 점광 세기 | 원본의 0.22배. 지도는 톤을 입히기 전의 빛에 더한다 |
| 주포 진동 | 화면 떨림은 오른쪽 0.22, 가운데 0.25, 왼쪽 0.23(원본은 모두 0.18). 문마다 밀리는 방향·빠르기·길이가 다르다. 값은 `recoil.js` 에 있다 |
| 다리 칸 체력 | 원본의 높은 건물 식에 상판 높이를 넣었다: 280 + 높이 × 3.5 |
| 물 깊이 | 강 1.6m, 개울 0.5m. 면적 5,000㎡가 넘는 개울은 강처럼 막는다 |
| 적 등장 | 원본 적 사거리(122m) 밖 190m 안의 도로. 원본의 거리(44~88m)는 멈춰 쏘는 거리로 쓴다 |
| 적 길 | 중전차 9m, 장갑차 6m 이상 도로. 오른쪽 차로 2.2m·1.4m, 앞차 간격 9m, 선회 0.9·1.5rad/초 |
| 헬기 | 지붕보다 8m 위를 지키고 도는 중심이 초속 4m로 탱크를 따라간다 |
| 넘어지는 건물 | 40m부터 원본의 전도 방식을 쓴다 |
| 잔해 높이 | 16m 이하 건물 0.7m, 더 높은 건물 1.1m. 탱크가 밟고 지나간다 |
| 남기는 파편 | 260개 |
| 나무·가로등 | 탱크 발밑과 주포 착탄 7m 안에서 쓰러진다 |
| 자동 조종 | 230m 안의 적이 3기 이하면 다음 웨이브, 적이 보이면 12초까지 멈춰 쏘고 20초마다 다시 멈춘다. 미사일은 2.8초 간격 |

탱크에는 원본처럼 체력이 없다.

## 원본과 비교

`?debug` 를 붙이면 `window.__lq`(scene, camera, renderer)가 열린다. 같은 난수 씨앗·가상 시계로 원본과 새 판을 같은 시점에 찍어 화소 차이를 잰다.
