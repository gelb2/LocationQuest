# LocationQuest 프레임 인계

[기록](../CANONICAL.md#문서-등급) · 2026-12-28 · [LocationQuest PRD](../PRD.md) · 정본: [프레임 절대 방어선](../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선) · [프레임 최적화의 차례](../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례) · [기여도 분해](../design/BATTLE-CANON.md#기여도-분해)

**아이폰 에어의 타우리 앱은 전투 120초 평균이 초당 26.2프레임이고, 가장 느린 시점인 "낮고 멀리"(185m)가 18.3프레임이다. 맥 앱은 평균 50.5, 가장 느린 시점 39.7이다. 방어선은 휴대폰·태블릿 40, 맥·윈도우 60이고 두 앱 모두 모자란다.** 아이폰은 추적 도구 없이 FPS 표시를 켜고 쟀다. 맥은 FPS 표시를 켜지 않고 쟀다. 표시가 꺼진 값은 [결과에 넣지 않는 것이 규칙](../design/BATTLE-CANON.md#극단시험)이므로 맥은 다시 재야 한다.

이어받으면 이 차례로 시작한다.

1. `perf/frame-loop-1228` 가지를 develop에 합친다. 2026-12-28의 develop(`8e9ed3d8a`)에서는 기여도 분해의 카메라가 34m에서 움직이지 않는다. [까닭](../TROUBLESHOOTING.md#시점을-바꿔-가며-잰-토글-값이-모두-34m에서-잰-값이다)
2. 아이폰에서 움직이는 전투로 [빈 표](#아직-재지-않은-값)를 채운다.
3. 채운 값으로 [순위를 바꾸는 기준](#순위를-바꾸는-기준)을 확인하고, [다음 차례](#다음-차례)의 맨 앞 하나만 고친 뒤 같은 방법으로 다시 잰다.

## 지금 값

[극단시험](../design/BATTLE-CANON.md#극단시험) 120초를 기기마다 한 번 잰 값이다. 적은 평균 18~19기, 가장 많을 때 24기였고 무너진 건물은 두 기기 모두 147채다. 웹 코드는 [`7e04514ad`](https://github.com/gelb2/LocationQuest/commit/7e04514ad)이다. 그림 크기는 아이폰 1440×663, 맥(M4 Pro, 창 1600×900) 1920×1080이다.

| 구간 | 아이폰 fps | 아이폰 한 장 평균 / p95 | 아이폰 드로우콜 · 트리스 | 맥 fps | 맥 한 장 평균 / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 전체 | 26.2 | 38.1 / 59ms | 2,130 · 320만 | 50.5 | 19.8 / 31ms |
| 낮고 멀리(185m) | **18.3** | 54.7 / 80ms | 2,415 · 375만 | **39.7** | 25.2 / 39ms |
| 한 바퀴 돌기(40m) | 21.0 | 47.7 / 56ms | 1,780 · 299만 | 52.8 | 18.9 / 29ms |
| 낮고 가까이(9m) | 21.2 | 47.2 / 72ms | 1,605 · 298만 | 45.9 | 21.8 / 34ms |
| 바로 위 가까이(14m) | 23.9 | 41.9 / 75ms | 1,359 · 257만 | 52.9 | 18.9 / 34ms |
| 탑뷰(185m) | 30.3 | 33.0 / 56ms | 2,533 · 372만 | 48.1 | 20.8 / 32ms |
| 멈춤 화면 | 38.9 | 25.7 / 39ms | 1,284 · 194만 | 안 잼 | 안 잼 |

40프레임은 한 장 25ms, 60프레임은 16.7ms다. "낮고 멀리"에서 아이폰은 한 장에 29.7ms, 맥은 8.5ms를 줄여야 한다. 전투가 선 멈춤 화면도 아이폰에서 40에 못 미친다. 아이폰의 "낮고 멀리"는 113장, 네 번 지나간 평균이다.

맥에서 가장 긴 두 장은 716ms와 284ms였다. 까닭은 찾지 못했다.

## 한 장의 시간이 가는 곳

### 확인한 것

아이폰 에어에서 극단시험을 돌리며 스레드와 GPU를 함께 기록했다(Metal System Trace, FPS 표시 켬, 10.6초 333장). 기록 도구를 붙인 한 번의 값이고 한 장은 약 31ms였다.

| 한 장에서 | 시간 |
| --- | ---: |
| 웹 메인 스레드가 도는 시간(전투 계산, 그릴 것 고르기, 드로우콜 보내기) | 약 20ms |
| 메인 스레드가 서서 WebGL 스레드를 기다리는 시간 | 8.4ms |
| 메인 스레드가 할 일이 없는 시간 | 2.9ms |
| GPU 프로세스의 WebGL 스레드가 도는 시간 | 약 17ms |
| GPU가 도는 시간 | 약 12ms |

- **기다림은 장마다 정확히 한 번이다.** 333장에 333번, 합이 2,808ms다. 멈춘 자리는 WebKit이 캔버스를 화면에 내보내는 함수(`RemoteGraphicsContextGLProxyCocoa::prepareForDisplay`)이고, GPU 프로세스의 답을 받을 때까지 메인 스레드가 선다. 게임 코드가 부르는 `getBufferSubData`나 `gl.flush()`가 아니다.
- **메인 스레드, WebGL 스레드, GPU가 함께 도는 때는 6%다.** 열이 `serious`인 8초 동안 메인 스레드만 돈 때가 32%, WebGL 스레드와 GPU만 돈 때가 23%, 메인과 WebGL 스레드만 돈 때가 22%다.
- **뜨거운 탑뷰는 GPU 하나로 막히지 않는다.** 한 장이 약 49ms인 16초(331장)에서 이 앱이 GPU를 쓴 시간은 약 18ms, 전체의 37%다. 버텍스 처리 12.2ms와 화소 처리 13.0ms가 겹쳐 돈다. 같은 날 먼저 쓴 [엔진 진단](ENGINE-DIAGNOSIS-20261227.md#아이폰에서-막는-곳)은 이 기록이 없을 때 GPU가 막는다고 짐작했다.
- **뜨거워지면 느려진다.** 극단시험에서 첫 30초는 32.6프레임, 마지막 30초는 20.5프레임이다. iOS의 열 단계는 20초에 `fair`, 40초에 `serious`가 됐다. GPU 기록에서는 `fair`일 때 중간 성능 단계가 72~100%였고, `serious`가 된 뒤 1초 안에 가장 낮은 단계가 75%를 넘었다. 뜨거운 탑뷰에서는 95%가 가장 낮은 단계였다.
- **맥은 메인 스레드가 GPU보다 길다.** 화면 주기가 시작한 때부터 스크립트가 끝난 때까지 평균 16.6ms, "낮고 멀리"에서 21.8ms다. 이 값에는 기다린 시간도 든다. GPU는 한 장에 8.5ms다. 메모리는 120초 동안 3,529MB에서 3,644MB가 됐다.

### 추정한 것

- **잔해가 드로우콜과 트리스의 절반 넘게를 쓴다.** 여러 회차를 합친 회귀에서 부서진 적 하나가 드로우콜 13.6(±1.3), 트리스 1.9만(±0.1만)이다. 극단시험에서는 10초마다의 평균으로 76~158기가 쌓였다. 100~150기면 드로우콜의 50~73%, 트리스의 51~77%다. 회차마다 시점과 달린 길이 달랐고, 극단시험만 따로 풀면 드로우콜은 8.9(±10.2)로 0에 걸친다. 몇 ms인지는 재지 않았다.
- **8.4ms 가운데 줄일 수 있는 몫은 모른다.** 메인 스레드가 선 동안 WebGL 스레드가 73%, GPU가 86%를 돌았다. 밀린 명령을 기다리는 몫은 순서를 바꿔 가릴 수 있고, GPU를 기다리는 몫은 남는다.
- **GPU가 낮은 단계에 머문 까닭은 가르지 못했다.** 열이 단계를 낮춘다는 근거는 `serious`로 바뀌는 순간을 한 번 본 것이다.

## 재는 법

**잰 값으로 치는 조건은 셋이다.** 치트 빌드이고, FPS 표시가 처음부터 끝까지 켜져 있고, 달리기·줌·돌기가 실제로 일어났다. 규칙의 원문은 [극단시험](../design/BATTLE-CANON.md#극단시험)과 [기여도 분해](../design/BATTLE-CANON.md#기여도-분해)에 있다. 명령은 저장소 첫 폴더에서 친다.

### 치트 빌드

```sh
npm run build:cheat                                   # .local-data/cheat-build/
node verification/cheat/build.mjs code                # 지도 자료는 두고 스크립트만 다시 굽는다
(cd desktop/tauri && npm run cheat)                   # 맥 치트 앱
```

맥 앱은 `.local-data/tauri/target/release/bundle/macos/ARGOS Seoul Breach Validation.app`에 생긴다. 맥 앱용 웹 빌드가 이미 있으면 같은 폴더에서 `npm run cheat -- --built`로 앱만 만든다.

### 아이폰

```sh
node ios/scripts/pack.mjs --builds=a=.local-data/cheat-build --files=목록.json --around=1
node ios/scripts/build.mjs --for=device
node ios/scripts/device.mjs install iphone
node ios/scripts/device.mjs run iphone --name=stress-a --build=a --scene=stress --seconds=120
node ios/scripts/device.mjs run iphone --name=parts-a --build=a --scene=parts --items=5.wrecks,5.foes,flush --commit=커밋
node verification/cheat/parts-sheet.mjs .local-data/ios/runs/iphone-parts-a.json
node ios/scripts/device.mjs remove iphone
```

`--files`에 넣을 목록은 맥 극단시험이 `.local-data/stress/chrome/files.json`에 남긴다. 스레드별 시간은 `ios/scripts/trace.mjs`로 기록한다. 갖출 것과 인자의 뜻은 [아이폰·아이패드 앱](../ios/README.md#차례)에 있다.

### 맥

```sh
node verification/cheat/stress.mjs --seconds=60       # 창 없는 Chrome, .local-data/stress/chrome/
node verification/cheat/parts.mjs --items=5.wrecks,5.foes --commit=커밋   # .local-data/parts/chrome/
```

맥 앱에서 극단시험과 기여도 분해를 돌리는 대본은 저장소에 없다. 새로 쓸 때는 `desktop/tauri/probe/`에 대본을 하나 두고 `node desktop/tauri/scripts/play.mjs app <대본> <결과 폴더> --cheat`로 연다. 대본 이름은 영문 소문자로만 짓고, 이 명령은 290초에서 끊는다. 치트 빌드가 전투를 열면 콘솔의 `__lqCheat.runStress()`와 `__lqCheat.runParts()`가 두 시험을 시작한다. 앱이 받는 환경 변수는 [validation.rs](../desktop/tauri/src/validation.rs)에 적혀 있다.

### 움직임이 일어났는지 보는 값

`perf/frame-loop-1228`의 기여도 분해는 15초짜리 바퀴를 되풀이한다. 바퀴마다 결과의 `done`에 아래 값을 적고, 하나라도 모자라면 그 바퀴를 버려 `thrown`에 까닭을 남긴다. 준비 바퀴는 `warm`에 있다.

| 칸 | 뜻 | 쓸 수 있는 바퀴 |
| --- | --- | --- |
| `metres` | 달린 거리 | 20m 이상 |
| `near` · `far` | 카메라가 가장 가까웠던 거리와 가장 멀었던 거리 | 12m 이하 · 170m 이상 |
| `turned` | 시선이 돈 각도 | 330도 이상 |
| `main` · `guns` · `skills` | 주포와 부포의 발사 수, 쓴 스킬 | 0보다 큼 · 0보다 큼 · 둘 이상 |
| `fell` · `menus` | 무너뜨린 건물, 여닫은 메뉴 | 둘 이상 · 넷 |
| `meter` | FPS 표시가 켜져 있었는지 | `true` |

- **`scene.dist`는 시킨 거리다.** 카메라가 실제로 간 거리는 `near`와 `far`로 본다.
- **드로우콜을 극단시험과 견준다.** 같은 "낮고 멀리"인데 드로우콜이 353회인 회차가 있었다. 극단시험은 2,415회였다. 카메라가 움직이지 않았고 쌓인 잔해도 10여 기뿐이어서 버렸다.
- **같은 열 단계끼리만 견준다.** 결과의 `heat`에 단계와 바뀐 시각이 있다.

### 결과가 쌓이는 자리

| 시험 | 자리 |
| --- | --- |
| 맥 Chrome 극단시험 | `.local-data/stress/chrome/result.json`, `result.md` |
| 맥 Chrome 기여도 분해 | `.local-data/parts/chrome/result.json`, `result.md` |
| 아이폰·아이패드 | `.local-data/ios/runs/` |
| Instruments 기록 | `.local-data/ios/traces/` |

`.local-data`는 커밋하지 않는다. 지울 폴더이므로 남길 값은 정본의 [휴대폰에서 해 본 속도 고침](../design/RENDERING-STRATEGY-CANON.md#휴대폰에서-해-본-속도-고침)에 기기, 날짜, 조건과 함께 옮긴다.

## 스위치 목록

| 파일 | 든 것 |
| --- | --- |
| [kinds.js](../game-map/src/cheat/parts/kinds.js) | 끄는 항목 13개와 잘게 나눈 항목 |
| [lod.js](../game-map/src/cheat/parts/lod.js) | LOD를 고르는 자리만 바꾸는 항목 |
| [lean.js](../game-map/src/cheat/parts/lean.js) | 같은 화면을 적은 일로 그리는 항목 |

한 줄이 스위치 하나다. `id`를 `--items`에 넣거나 콘솔에서 `__lqCheat.turn(['5.wrecks'])`로 끈다. `hide`는 그리지 않을 종류, `acts`는 멈추거나 바꿀 일, `cheap`은 한 가지 색으로만 칠할 종류, `apart`는 함께 켤 수 없는 것이다. 이름에 "재는 용도"나 "원인을 가리는 용도"가 붙은 것은 화면이 나빠지므로 고침으로 넣지 않는다. 결과의 "끄지 못함", "값 없음", "가릴 수 없음"은 서로 다른 말이고 뜻은 [정본의 표](../design/BATTLE-CANON.md#기여도-분해)에 있다.

## 아직 재지 않은 값

FPS 표시를 켜고 움직이는 전투로 잰 값만 넣는다. 칸에는 한 장에서 줄어든 ms와 95% 신뢰구간, 열 단계를 적는다. 2026-12-28 03시 40분까지 확정된 값이 없다.

| 끄거나 바꾸는 것 | 스위치 | 아이폰 ms | 맥 ms | 드로우콜 | 트리스 | 잰 커밋 · 시각 |
| --- | --- | --- | --- | --- | --- | --- |
| 부서진 적의 잔해 | `5.wrecks` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 잔해의 그림자 | `5.wreckShadow` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 멈춘 잔해의 그림자를 한 번만 그리기 | `wrecks.rest` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 살아 있는 적 | `5.foes` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 적과 잔해의 LOD를 카메라 거리로 | `units.eye` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 그리기를 먼저 보내고 전투 계산을 뒤에 | `draw.first` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 25만 트리스마다 끊어 보내기 멈춤 | `flush` | 안 잼 | 맥에는 없음 | 안 잼 | 안 잼 | |
| 폭발·불길·먼지 | `6` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 호위전차 | `7` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| HUD | `8` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 번짐의 밉맵을 셋만 그리기 | `glow.mips` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |
| 유닛이 멈춘 장의 그림자 건너뛰기 | `shadow.dirty` | 안 잼 | 안 잼 | 안 잼 | 안 잼 | |

`5.wreckShadow`와 `draw.first`는 `perf/frame-loop-1228`에만 있다. 이 밖에 "낮고 멀리"에서 GPU가 쓰는 시간, 메인 스레드 20ms를 전투 계산과 드로우콜 보내기로 가른 값, 아이패드의 값도 안 쟀다.

## 다음 차례

[정본](../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)에 따라 무엇을 어떤 순서로 고칠지는 안티그래비티(구글의 코딩 에이전트)가 표와 코드를 보고 정했다. 해상도, 텍스처, 물, 이펙트의 크기·개수·색·움직임은 모든 항목에서 그대로 둔다.

속도를 고치는 커밋은 [훅](../verification/frame-parts/rule.mjs)이 막는다. 잰 표를 `node verification/frame-parts/next.mjs <표.json>`에 넣어 1위를 정하고, 커밋 글에 `프레임 규칙: 항목 <이름>`을 적고, 그 항목의 파일만 고쳤을 때 지나간다. 잔해와 살아 있는 적은 `enemies` 항목이다. 훅은 `node verification/frame-parts/install.mjs`로 깐다.

0. **가장 작은 시험: 그리기를 먼저 보낸다.** 지금은 한 장에서 전투를 계산한 뒤 그린다([frames.js](../game-map/src/world-real/map/frames.js)). 앞 장의 그림을 먼저 보내고 `gl.flush()`를 부른 뒤 전투를 계산하면, 서서 기다리던 시간에 계산이 들어간다. `draw.first`로 잰다. 기다림이 8.4ms에서 3.5ms 아래로 줄고 한 장이 4ms 넘게 빨라지면 2번으로 올린다. 기다림이 2ms도 줄지 않으면 버린다.
1. **부서진 적의 잔해를 묶어 그린다.** 같은 모형의 잔해를 인스턴싱으로 그리고, 멈춘 잔해의 그림자는 한 번만 그리고, LOD는 카메라와의 거리로 고른다. LOD를 고르는 자리는 [units.js](../game-map/src/battle/units.js)의 `roll`이다. 전차와의 거리로 고른다는 [정본의 규칙](../design/BATTLE-CANON.md)부터 고쳐야 한다.
2. **그리기를 먼저 보내는 순서를 게임에 넣는다.** 0번이 합격했을 때만 한다. 조준 표시와 HUD가 그려진 장과 같은 장을 가리켜야 하고, 입력이 화면에 한 장 늦게 나온다.
3. **25만 트리스마다 끊어 보내는 수를 올리거나 없앤다.** 터치 기기에서만 도는 [shortPasses](../game-map/src/webgl-resources.js)다. 본 화면이 한 장에 7~9번 나뉜다. GPU 메모리를 아끼려고 넣은 것이라 아이폰의 메모리를 함께 잰다.
4. **살아 있는 적을 인스턴싱으로 그린다.** 뼈대의 행렬을 텍스처에 담아 읽는다. 호위전차가 이미 이렇게 그린다. [escort-draw.js](../game-map/src/battle/escort-draw.js)
5. **GPU와 열을 줄인다.** 멈춤 화면과 메뉴가 덮은 동안 3D를 다시 그리지 않기, 번짐의 밉맵 줄이기, 빈 그림자 층 건너뛰기, 땅 셰이더의 `discard` 나누기, 하늘을 마지막에 그리기를 하나씩 잰다.

### 순위를 바꾸는 기준

| 잰 값 | 바꾸는 순서 |
| --- | --- |
| 잔해를 껐을 때 드로우콜이 600회 미만, 트리스가 60만 미만, 또는 한 장이 4ms 미만으로 준다 | 잔해를 셋째 아래로 내리고 가장 크게 잰 항목을 맨 앞에 둔다 |
| `flush` 하나로 8ms 이상 줄고 메모리가 안전하다 | 끊어 보내기를 잔해보다 먼저 고친다 |
| `flush`가 2ms 미만이거나 메모리가 위험하다 | 끊어 보내기를 살아 있는 적보다 뒤로 미룬다 |
| GPU 자료를 되읽는 호출이 한 장에 5ms 이상 메인 스레드를 세운다 | 되읽기를 잔해보다 먼저 없앤다 |
| 잔해와 끊어 보내기를 고친 뒤 화소 처리가 16ms 이상이거나 GPU가 22ms를 넘고 CPU가 기다린다 | 번짐·`discard`·하늘을 살아 있는 적보다 먼저 한다 |
| 살아 있는 적까지 고친 뒤 메인·WebGL 스레드가 10ms 아래인데 GPU가 가장 낮은 단계에서 20~25ms다 | 셰이더의 계산 정밀도와 텍스처 읽기를 먼저 줄인다 |

## 해 보고 버린 것

고침마다의 앞뒤 수치와 되돌린 커밋은 [휴대폰에서 해 본 속도 고침](../design/RENDERING-STRATEGY-CANON.md#휴대폰에서-해-본-속도-고침)에 있다. 다시 하기 전에 그 표를 먼저 본다.

- **갤럭시에서는 묶어 그려도 한 장이 2ms 이상 줄지 않았다.** 유닛의 그림자([`293f76a10`](https://github.com/gelb2/LocationQuest/commit/293f76a10)), 유닛의 부품([되돌린 `b55e360ee`](https://github.com/gelb2/LocationQuest/commit/b55e360ee)), 185m에서 본 유닛과 파편([`9d3a7d377`](https://github.com/gelb2/LocationQuest/commit/9d3a7d377))을 묶은 세 고침을 되돌리거나 넣지 않았다. 드로우콜이 줄어도 한 장은 그대로일 때가 있다. 다음 차례의 1번도 아이폰에서 `5.wrecks`의 ms를 먼저 확인하고 시작한다.
- **번짐을 작은 그림에서 합친 고침은 넣었다가 되돌렸다**([`df8272431`](https://github.com/gelb2/LocationQuest/commit/df8272431), [`9aba076c0`](https://github.com/gelb2/LocationQuest/commit/9aba076c0)). 이 고침 하나의 ms는 재지 않았다.
- **버리는 재질을 뒤에 그리는 고침은 아이폰에서 느려져 되돌렸다**([`320fd900a`](https://github.com/gelb2/LocationQuest/commit/320fd900a)).

아래 넷은 코드와 WebKit 소스를 읽고 만들기 전에 버렸다.

| 안 | 버린 까닭 |
| --- | --- |
| 그리기를 작업 스레드로 옮기기(`OffscreenCanvas`) | 기다리는 자리가 작업 스레드로 옮겨 갈 뿐이고, WebGL 스레드 17ms는 그대로다. 전투와 지도의 구조를 모두 다시 써야 한다 |
| 전투 계산만 작업 스레드로 옮기기 | 순서를 바꾸는 0번과 얻는 시간의 위쪽 끝이 비슷한데 일이 훨씬 크다 |
| 그리기를 `MessageChannel`로 미루기 | 한 장이 화면 주기보다 길어 다음 장이 바로 시작한다. 순서가 지켜지지 않는다 |
| `desynchronized`, `preserveDrawingBuffer` | WebKit에서 이 기다림을 건너뛰는 길이 없다. 뒤의 것은 버퍼를 복사하는 비용이 는다 |

세워 둔 전투에서 잰 토글 값도 모두 버렸다. 번짐, 계산 정밀도, 땅의 `discard`, 등진 면의 그림자를 잰 회차이고 [카메라가 움직이지 않은 것](../TROUBLESHOOTING.md#시점을-바꿔-가며-잰-토글-값이-모두-34m에서-잰-값이다)이 까닭이다. 네 항목은 다시 잰다.
