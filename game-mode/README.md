# 게임 모드

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md) · [지도 전투 정본](../design/BATTLE-CANON.md) · [게임 모드 계획](../records/GAME-MODE-PLAN-20261219.md)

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
| `src/weapons/` | 무기 목록(`catalog.js`: 피해·반경·사거리·탄속·발사 간격·선회·교전 규칙), 투사체, 주포 일제사격, 측면 미사일 포드 |
| `src/effects/` | 연기·충격파·파편·탄피 생성과 갱신 |
| `src/enemies/` | 적 재질·모양, 전투기·폭탄, 웨이브·피해·화력관제. `factory/`는 기종을 짓는 뼈대와 텍스처, `units/`는 기종 값 |
| `src/world/` | 지형, 건물·랜드마크와 4가지 붕괴, 배치 |
| `src/audio/` | 원본 합성음(`synth.js`), 소리 파일 모음(`library.js`), 진입점(`index.js`) |
| `src/input/` | 마우스(`pointer.js`), 키보드(`keyboard.js`), 입력 방식 판별(`mode.js`), 터치(`touch.js`) |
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

`src/audio/index.js` 는 소리마다 원본 함수 이름에서 `play` 를 뺀 이름을 붙이고, `public/audio/sounds.json` 에 같은 이름의 파일이 있으면 파일을 재생한다. 파일이 없거나 아직 풀리지 않았으면 원본 합성음을 낸다. 소리는 첫 터치·키·클릭 뒤에 켜진다(iOS 포함). 파일 소리는 카메라와 소리 위치의 거리로 줄고 좌우로 놓이며, 이름마다 동시 재생 수가 있다.

```json
{ "version": 1, "sounds": {
  "CannonBlast": { "files": ["CannonBlast_v1.ogg", "CannonBlast_v2.ogg"], "gain": 1, "maxVoices": 4, "priority": 2 },
  "Drive_slow": { "files": [{ "ogg": "Drive_slow.ogg", "m4a": "Drive_slow.m4a" }], "gain": 0.8, "loop": { "start": 0.0, "end": 4.0 } }
} }
```

이름: CannonBlast, ShellWhoosh, ImpactExplosion_weak·_strong, AGLShot, FlameBurst, AutocannonShot, GatlingShot, MissileLaunch, HatchSound_open·_close, VehicleCrush_small·_large, BuildingChip, BuildingCollapse_low·_tall, EnemyCannon, EnemyMG, HmgShot, CasingDrop_small·_large, CasingPile, KashtanFire_start·_loop·_end, CramFire_start·_loop·_end, BulletWhiz, BulletHit_concrete·_metal·_ground, JetApproach_loop(반복), JetFlyby, JetAway, JetStrafe, BombWhistle, BreachLaunch, RodDescent, RodImpact, Drive_slow·_fast·_pivot(반복), LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop, LoFiBGM(반복). `files` 의 파일은 `sounds.json` 이 있는 폴더를 기준으로 한다. 파일 항목이 `{ogg, m4a}` 이면 브라우저가 Ogg Opus 를 재생할 수 있을 때 ogg, 아니면 m4a 를 쓴다. 미디어룸이 만든 소리는 `public/audio/` 에 넣는다. 무장고 부포의 여덟 소리(LosatShot, MlrsShot, AirburstMlrs, Autocannon30Shot, Mortar120Shot, Flak20Shot, FlakBurst, EndcapDrop)는 미디어룸이 난수 잡음·필터·음량 변화로 합성한 것이며(simpleMediaRoom `projects/locationquest-weapons-v2`) 외부 녹음이 없고 게임에 복사·편집·배포할 수 있다. `gain` 은 250Hz 위 50ms 최댓값을 기존 주포·기관총에 맞춰 정했다.

### 연사 무기와 전폭기

카쉬탄과 C-RAM은 쏠 때마다 `playBurst` 를 부른다. 첫 발에 `_start`, 0.14초 뒤부터 `_loop` 반복, 0.35초 동안 다음 발이 없으면 반복을 줄이며 `_end` 를 낸다. 파일이 없으면 원본처럼 한 발씩 `GatlingShot` 을 낸다.

전폭기는 `JetApproach_loop` 가 기체를 따라 커지고, `JetFlyby` 의 가장 큰 때(1.5초)가 머리 위에 오도록 1.5초 앞서 틀고, 지난 뒤 1.2초에 `JetAway` 를 낸다. 격추되면 접근음이 0.25초 안에 멎는다. 소리는 2026-12-20 미디어룸이 합성해 납품했다(simpleMediaRoom `projects/locationquest-sfx-20261220`). 콘크리트와 흙에 맞는 소리에는 CC0 1.0 발걸음 녹음이 섞여 있다.

도하와 무전은 미디어룸의 2026년 12월 21일 납품분을 사용한다(커밋 `cf48cdd`). 외부 샘플 없이 제작한 물소리와 무전 잡음 각 항목에 세 변형과 두 형식이 있다. [재생 조건](../design/BATTLE-CANON.md#전투-효과음과-불길)

전략 타격 네 소리(BreachLaunch, JetStrafe, RodDescent, RodImpact)는 미디어룸의 2026년 12월 24일 납품분이다(simpleMediaRoom `projects/locationquest-strategic-sfx-v1`, 커밋 `df148e50`). 외부 녹음 없이 합성했다.

착탄 뒤에 띠링거리는 소리는 쓰지 않는다(2026-12-20 사용자 지시). 탄피는 2026-12-20 미디어룸이 새로 만든 마른 소리(CasingDrop_small·_large, CasingPile)를 바닥에 처음 닿을 때만 낸다. 부포 탄피가 0.4초에 셋 넘게 떨어지면 낱개 대신 무더기 소리 하나를 낸다. 탄이 쇠에 맞는 소리는 울림 없는 것으로 바꿨다. 주행음 세 종에는 1.7~3.5kHz의 짧은 쇳소리가 초당 8~14번 섞여 있어 `sounds.json` 의 `lowpass` 로 1.3kHz 위를 자른다. 착탄음·건물 붕괴음·파편음·화염·차 눌리는 소리의 꼬리와 해치 소리에도 같은 쇳소리가 있어 파일에서 걷어 냈다. 첫 타격과 250Hz 아래 울림은 그대로다. 장갑에 맞는 소리는 휘파람처럼 미끄러지던 것 대신 `BulletHit_metal` 을 쓴다. 새 소리를 넣을 때 음정이 남는 금속 울림이 없는지 본다.

### 배경음악

`LoFiBGM` 은 완성곡 파일 하나를 이음매 없이 무한 반복한다(`loop` 구간이 있으면 그 구간). `BGM` 버튼이 켜고 끄고, 파일이 없으면 원본 로파이 합성음을 튼다.

## 음악 플레이어

`src/ui/music-player.js` 하나를 광주·서울 지도, 광주 전투, 게임 모드가 함께 쓴다(2026-12-20 사용자 지시). 모양·치수·동작은 sass.studio 매거진의 플레이어와 같고 색은 지도의 검정·노랑이다. 곡이 여럿이라 다음 곡 버튼을 더했다.

- **곡.** `src/ui/music-tracks.json` 에 적는다. 유튜브 곡은 제목과 영상 ID를, 우리 서버의 곡은 제목과 파일 이름, 길이(초), 조각 수, 크기를 적는다. 첫 곡은 Lofi Girl 방송, 둘째 곡은 EDLISE 〈Machinery Force〉(Dust Front OST)다. 아르고스 새 배경음악은 다시 만든다(2026-12-24 사용자 지시). 지금 목록에는 파일 곡이 없고, 아래 파일 곡의 재생 방식은 새 곡이 쓴다.
- **직접 연결한 음악(2026-12-24 사용자 지시).** 곡 목록 맨 아래의 `파일 추가`와 `YouTube 주소`로 사용자의 곡을 기본 곡 뒤에 더한다. 더한 곡은 다음 곡 단추와 이어 듣기에 함께 들고, 목록의 ✕ 로 지운다. 주소와 파일은 로그인 없이 더한다. 내 재생목록은 [유튜브 계정 연결](#유튜브-계정-연결)로 가져온다. 검색과 API 키는 쓰지 않는다. 음량 설정은 기본 곡과 같다.
- **기기 음악 파일.** 여러 개를 한 번에 고른다. 파일은 IndexedDB `lq-music-files`에 남아 다시 열어도 목록에 있다. 오디오 요소를 음악 전용 오디오 장치에 이어 흘려 재생하므로 긴 곡을 통째로 풀어 메모리에 두지 않는다. 효과음 장치에는 섞지 않는다. 접어도 이어진다. 저장하지 못하면 `저장하지 못했습니다`를 보이고 그 화면에서만 재생한다. 저장소가 3초 동안 답하지 않아도 저장하지 못한 것으로 넘긴다. 재생 위치를 끄는 동안 곡이 끝나면 손을 놓은 자리에서 이어 재생한다. 재생할 수 없는 파일은 `이 파일은 재생할 수 없습니다`를 보인다. 보안 정책은 지도와 게임 모드에 `media-src blob:`을 연다. [파일 저장](src/ui/user-files.mjs), [파일 재생](src/ui/local-file.js)
- **유튜브 주소.** `youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`의 영상·재생목록 주소에서 ID만 뽑아 형식을 검사하고 그 ID로 액자 주소를 만든다. 다른 주소는 `유튜브 영상이나 재생목록 주소를 넣어 주세요`를 보인다. 목록은 `lq-music-youtube`에 저장하고 모르는 필드는 남긴다. 제목은 액자가 알려 주는 값으로 채우고 그 전에는 `YouTube 영상`·`YouTube 재생목록`으로 보인다. 목록의 ↗ 는 유튜브에서 연다. [주소와 저장](src/ui/youtube-link.mjs), [액자](src/ui/video-frame.js)
- **유튜브 영상 칸.** 직접 연결한 유튜브 곡은 제목 아래의 높이 200px 영상 칸(너비 200px 이상)에서 유튜브의 조작 단추로 재생한다. 이때 플레이어의 조작줄은 감추고 제목 줄에 다음 곡 단추를 둔다. 영상 칸 위에는 다른 요소를 올리지 않으며 손을 떼어도 흐려지지 않는다. 휴대폰 전투에서는 `목록`·손잡이·다음 곡을 영상 왼쪽 세로 줄에 둔다. [전투 화면의 자리](../design/BATTLE-CANON.md#카메라와-화면) 접으면 일시정지한다. 명령·멈춤 화면, 기록, 지도 창, 무장고, 결산 판, 소리 창이 열리면 접는다. 접힌 동안 이어 듣기는 유튜브 곡을 건너뛴다. 액자가 15초 동안 답하지 않으면 걷어 내고, 재생을 다시 누르면 새 액자로 연다. 휴대폰 전투에서 영상 칸이 들어갈 자리(화면 높이 344px, 너비 204px)가 없으면 접힌 채로 시작한다. 전투와 높이 357px 미만의 화면에서 곡 목록을 펼치면 영상을 멈추고 목록만 보인다.
- **이어 듣기.** 단추 하나가 전체 반복(처음 값), 한 곡 반복, 목록 끝까지 한 번을 돌며 바꾸고 고른 것을 기억한다. 제목을 누르면 곡 목록이 펼쳐지고, 목록의 ↗ 는 유튜브 곡에만 있고 그 곡의 유튜브 쪽을 연다. 방송은 끝이 없어 다음 곡 단추나 목록으로 넘긴다.
- **유튜브 곡의 재생.** 유튜브 액자를 플레이어 안에 두고 메시지로 재생·멈춤·이동을 보낸다. 유튜브 스크립트는 우리 페이지에 들이지 않고 보안 정책은 `frame-src https://www.youtube.com` 하나만 연다. 액자는 플레이어에 손을 댔을 때 만들어 지도를 여는 시간에 들지 않는다. 미디어 키나 다른 앱이 곡을 멈추면 단추도 멈춤으로 바뀌고, 밖에서 다시 틀면 재생으로 돌아온다.
- **파일 곡의 재생.** 곡을 10초 안팎의 조각으로 나눠 `public/audio/music/<파일 이름>/` 에 Ogg Opus와 AAC(m4a)로 둔다. 브라우저가 Ogg Opus를 재생할 수 있으면 ogg, 아니면 m4a를 받는다. 곡을 틀 때 첫 조각을 받고, 재생하는 동안 다음 조각 하나를 미리 받아 푼다. 풀어 둔 소리는 두 조각(8.1MB)까지다. 받은 압축 파일은 다른 곡으로 바꿀 때까지 남겨 되풀이할 때 다시 받지 않는다. 조각을 푼 자리는 다음 조각이 다시 써서 오래 들어도 쌓이지 않는다. [재생](src/ui/song-file.js)
- **이음매.** 조각은 앞뒤로 0.1초를 더 담는다. 이웃한 두 조각이 같은 대목을 내는 0.02초 동안 앞 조각을 줄이고 뒤 조각을 키운다. 첫 조각의 앞은 곡의 끝, 마지막 조각의 뒤는 곡의 처음이라 한 곡 반복도 같은 방식으로 이어진다. 2026-12-24에 잰 틈은 0ms다. 브라우저의 오디오 요소를 `loop` 로 되풀이하면 WebKit에서 1.6초, Chromium에서 5~11ms가 빈다. 조각은 [`tools/cut-music.sh`](tools/cut-music.sh) 가 48kHz WAV에서 만든다.
- **파일 곡의 크기.** 파일 곡은 음악 전용 오디오 장치로 낸다. 효과음 장치에 섞지 않아 곡을 틀어도 효과음의 크기와 파형이 그대로다(2026-12-24 결정). `music-tracks.json` 의 `gain` 을 곱해 유튜브가 맞추는 -14 LUFS로 낸다. 두 장치 모두 음악 때문에 압축기나 리미터를 더하거나 다른 소리를 줄이지 않는다. 음악 장치는 처음 재생을 누를 때 한 번 만들어 곡을 바꿔도 계속 쓴다. 곡을 멈추거나 앱을 내리면 쉬고 다시 틀면 깨어난다. 게임을 잠시 멈춰도 곡은 이어진다. [오디오 장치](src/audio/context.js)
- **효과음의 크기.** 주포와 호위전차의 발사음, 폭발음은 압축기를 거치지 않고 파일의 소리에 크기만 곱해 내고, 다른 효과음은 압축기 뒤에서 18%로 낸다. 음악을 틀거나 멈춰도 바뀌지 않는다. [전투 효과음의 음량](../design/BATTLE-CANON.md#전투-효과음과-불길)을 따른다.
- **음량 설정.** 전투는 TAB 명령의 가운데 `소리`, 탐색은 장소 이름을 눌러 연 목록의 `소리`에 있다. 터치는 기존 명령 단추 또는 장소 이름을 쓴다. 음악과 효과음은 따로 조절하고 끈다. 음악 음량은 유튜브 곡, 파일 곡, 패널의 BGM에 함께 적용한다. 탐색의 환경음과 단추 소리는 효과음 설정을 따른다. 시험실과 같은 `lq-game-mode-sound`에 네 값을 저장한다.
- **iPhone.** Safari에서 웹 영상의 재생 크기는 기기 음량을 따른다. 게임 안의 음악 음소거와 파일 곡·패널 BGM의 음량은 게임 설정으로 조절한다. [Apple의 Safari 음량 안내](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/Device-SpecificConsiderations/Device-SpecificConsiderations.html#//apple_ref/doc/uid/TP40009523-CH5-SW10)
- **겹침.** 곡을 바꾸면 앞 곡의 액자나 조각을 먼저 걷어 유튜브 곡과 파일 곡이 함께 나지 않는다. 플레이어와 패널의 로파이 BGM은 한쪽을 켜면 다른 쪽을 멈춘다. 탭을 숨기면 플레이어가 멈춘다.
- **검사.** `npm run check:music` 이 Chromium과 WebKit에서 두 형식의 이음매, 단추의 동작, 받는 파일, 곡의 최고점을 재고, 효과음 장치의 출력이 곡을 틀기 전과 표본까지 같은지 본다. [검사](../verification/check-music-file.mjs)
- **자리.** 손잡이로 옮기고 자리·곡·접은 상태를 기억한다. 좁은 화면은 음악 단추으로 접힌 채 시작한다. 정지 그림(`still`), 측정(`measure`), 전경 판(`board`)과 다른 화면 안에 연 지도에는 두지 않는다.

### 유튜브 계정 연결

사용자 지시(2026-12-24): "유튜브 음원이나 영상을 지금 url 하나 박아놓고 재생하는게 아닌 사용자가 직접 연동해서 재생할 수 있게 하는 방법", "구글계정 호출이라던지 플레이리스트 불러오기".

- **켜는 값.** `src/ui/youtube-account.json` 의 `clientId` 에 OAuth 웹 클라이언트 ID를 적는다. 화면 주소에 함께 나가는 공개 값이고 클라이언트 보안 비밀은 쓰지 않는다. 값이 비면 연결 단추가 없고 보안 정책도 그대로다.
- **화면.** 곡 목록 아래 `YouTube 계정 연결`을 누르면 목록 자리에 계정 화면이 열린다. 이 화면에서 연결을 확인하기 전에는 구글에 요청을 보내지 않는다. 연결하면 좋아요 표시한 영상과 내 재생목록이 그림, 이름, 곡 수와 함께 나오고, 고르면 곡 목록에 더해 재생목록 재생기로 튼다. `연결 끊기`는 계정에서만 가져온 곡을 지운다. 주소로 직접 더한 곡은 계정에서도 골랐더라도 남는다.
  - 이 화면에 토큰이 있으면 취소 주소로 권한도 거둔다.
  - 화면을 새로 열어 토큰이 없으면 저장한 것만 지우고, 권한은 [Google 계정의 권한 관리](https://myaccount.google.com/permissions)에서 거두라고 링크와 함께 알린다.
- **로그인.** 페이지를 구글로 옮기는 방식(`response_type=token`, 범위 `youtube.readonly` 하나)이다. 지도 화면은 [새 프로세스로 열려고](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) `Cross-Origin-Opener-Policy: same-origin` 을 번갈아 보내 팝업이 여는 창과 끊기고, 서버 코드 교환은 클라이언트 보안 비밀과 서버 저장이 필요하다. 구글은 이 방식을 옛 방식으로 분류하고 서버 코드 교환을 권한다([클라이언트 웹 앱 OAuth](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow)).
- **토큰.** [돌아오는 페이지](../game-map/public/youtube-return.html)(`/game-map/youtube-return.html`)가 주소의 토큰을 읽는 즉시 지우고 `state` 를 대조한 뒤 탭 저장소로 한 번 넘긴다. 플레이어는 받자마자 저장소에서 지우고 변수에만 둔다. 우리 서버로 보내지 않는다. 만료(1시간)되거나 화면을 새로 열면 다시 연결한다.
- **읽는 것.** `playlists.list(mine)`, `videos.list(myRating=like)`, 비공개 목록을 고를 때 `playlistItems.list` 다. 한 번에 50개씩 200개까지 읽는다. 공개·일부 공개 목록은 목록 번호로 틀고, 비공개 목록과 좋아요 영상은 영상 번호를 늘어놓아 튼다.
- **저장.** 고른 목록의 번호, 이름, 영상 번호를 `lq-music-youtube` 에 30일 동안 둔다. 계정 화면을 다시 읽으면 이름, 영상 번호, 날짜를 함께 새로 적는다. 직접 더한 곡은 30일이 지나면 계정에서 읽은 값만 뺀다([개발자 정책 III.E.4](https://developers.google.com/youtube/terms/developer-policies)).
- **보안 정책.** 클라이언트 ID가 있을 때만 `connect-src https://www.googleapis.com https://oauth2.googleapis.com` 과 `img-src https://i.ytimg.com` 을 연다.

#### 켜는 순서

1. [Google Cloud 콘솔](https://console.cloud.google.com/)에서 프로젝트를 만들고 `API 및 서비스 → 라이브러리`에서 `YouTube Data API v3`을 사용 설정한다.
2. `Google 인증 플랫폼 → 브랜딩`에 앱 이름, 지원 이메일, 홈페이지, 개인정보 처리방침 주소(`https://locationquest.rainmaker8492.workers.dev/privacy`)를 넣는다. 이 화면은 운영 설정 `LOCATIONQUEST_LEGAL_PAGES=on` 일 때 열린다.
3. `대상`에서 `외부`를 고르고, `데이터 액세스`에서 `https://www.googleapis.com/auth/youtube.readonly` 하나만 더한다.
4. `클라이언트 → 클라이언트 만들기 → 웹 애플리케이션`. 승인된 리디렉션 URI에 `https://locationquest.rainmaker8492.workers.dev/game-map/youtube-return.html` 을 넣는다. 로컬에서 시험하면 `http://localhost:포트/game-map/youtube-return.html` 도 넣는다. 자바스크립트 원본은 비워 둔다.
5. 만든 클라이언트 ID를 `game-mode/src/ui/youtube-account.json` 에 적고 배포한다.

게시 상태에 따라 쓸 수 있는 사람이 다르다.

| 상태 | 쓸 수 있는 사람 | 화면 | 근거 |
| --- | --- | --- | --- |
| 테스트 | 등록한 테스트 사용자 100명까지. 동의는 7일 뒤 만료 | 확인되지 않은 앱 안내 | [대상 설정](https://support.google.com/cloud/answer/15549945) |
| 프로덕션, 심사 전 | 새 사용자 100명까지(프로젝트 전체 기간) | 확인되지 않은 앱 경고 | [확인되지 않은 앱](https://support.google.com/cloud/answer/7454865) |
| 프로덕션, 심사 통과 | 모든 구글 계정 | 동의 화면 | [민감한 범위 심사](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) |

심사에는 도메인 소유 확인, 같은 도메인의 홈페이지와 처리방침, 동의 과정을 영어로 보여 주는 일부 공개 영상, 범위를 쓰는 이유가 들어가고 최대 10일이 걸린다.

비용: YouTube Data API는 하루 10,000유닛이 무료이고 위의 조회는 한 번에 1유닛이다([할당량](https://developers.google.com/youtube/v3/determine_quota_cost)). 계정 화면을 한 번 열면 2유닛 이상을 쓴다. 한도를 넘으면 그날은 조회가 실패하고 화면에 `오늘 YouTube 조회 한도를 다 썼습니다`를 보인다. 결제 계정은 연결하지 않는다.

#### Turning it on

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable `YouTube Data API v3` under `APIs & Services → Library`.
2. In `Google Auth Platform → Branding`, enter the app name, support email, home page and privacy policy URL (`https://locationquest.rainmaker8492.workers.dev/privacy`). That page opens when `LOCATIONQUEST_LEGAL_PAGES=on`.
3. In `Audience` choose `External`; in `Data Access` add only `https://www.googleapis.com/auth/youtube.readonly`.
4. `Clients → Create client → Web application`. Add `https://locationquest.rainmaker8492.workers.dev/game-map/youtube-return.html` to the authorized redirect URIs, plus `http://localhost:PORT/game-map/youtube-return.html` for local tests. Leave JavaScript origins empty.
5. Put the client ID in `game-mode/src/ui/youtube-account.json` and deploy. No client secret is used.

User limits: in `Testing`, up to 100 listed test users and consent expires after 7 days; in `In production` before verification, 100 new users in total and an unverified-app warning; after verification, any Google account. Verification needs a verified domain, a home page and privacy policy on it, an unlisted demo video of the consent flow in English and a scope justification, and takes up to 10 days.

Cost: the YouTube Data API gives 10,000 free units a day and each list call costs 1 unit. Over the quota, calls fail until the next day. Do not attach a billing account.

## 시험실

패널 맨 아래 `시험실 열기`, L 키, 주소 끝 `?lab` 으로 연다(`src/ui/lab.js`). 소리 이름마다 버튼이 있어 하나씩 들을 수 있고(파일이 있으면 파일, 없으면 원본 합성음이며 어느 쪽인지 표시), 주행음 3종과 BGM 켜기·끄기, 유닛 하나씩 전시(적 주력전차·장갑차·헬기·전투기, 돌려 보기)가 있다. 새 음원은 `public/audio/` 와 `sounds.json` 에 넣고, [유닛 자동기계](#유닛-자동기계)가 만든 기종은 모두 시험실에 나온다.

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
| `paint` | `colors`(바탕과 무늬색), `cut`(색마다 나뉘는 자리 0~1), `kind`(`solid`·`blotch`·`stripe`·`pixel`), `scale`(무늬 크기), `dust`·`wear`(0~1), `ink`(글자색) |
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

공중 기종 16종은 직접 적은 외곽선으로 세운다. 미국과 영국의 AH-64E는 같은 외형과 도장을 쓰고 국가 표식만 바꾼다. Ka-52의 겹축 로터는 반대 방향으로 돈다. LAH는 꼬리 로터를 원통 안에 둔다. 타이거 HAD와 UHT는 `bodyRef`로 같은 동체를 읽는다. HAD는 지붕 조준경과 기수 포를 쓰고 UHT는 로터 기둥 조준경을 쓴다. 모든 공중 기종은 가까이·중간·멀리 세 거리 단계에서 기존 전투와 시험실 진입점을 쓴다.

[공중 기종 기준](../design/BATTLE-CANON.md#적-기종과-3면도) · [공중 기종 시험](tools/unit-factory/tests/air.test.mjs)

덩어리(`is`)는 `stack`(높이마다의 외곽선), `side`(옆 외곽선을 너비만큼 민 것), `strip`, `tiles`, `box`, `tube`, `lathe`, `ball`, `rod`, `cable`이다. 부품(`part`)은 `hatch`, `station`, `mg`, `block`, `smoke`, `antenna`, `basket`, `grille`, `lamp`, `shackle`, `slats`, `net`, `skirt`다. `mat`은 재질(`paint`·`pad`·`rubber`·`steel`·`gun`·`lens`·`cloth`), `to`는 남아 있는 마지막 거리 단계(0 가까이, 1 중간, 2 멀리), `loose`는 겹침에서 빼는 짐이다.

도면을 사용한 기종은 `npm run unit-factory -- plan "KF-21" --output ./KF-21-plan.jpg`로 검사한다. 위·옆·앞에서 근거리 메시를 직교 투영한다. 도면 또는 모형 한쪽에만 들어가는 면적을 합집합으로 나눈 값이 오차다. 공통 면은 짙은 남색, 도면에만 있는 면은 주황, 모형에만 있는 면은 파랑이다. 실기 사진 세 장과 같은 방향의 모형을 아래에 놓는다. `--before`에 수정 전 기종 값 JSON을 주면 같은 도면에서 수정 전후 오차를 잰다.

[3면도 오차 기준](../design/BATTLE-CANON.md#적-기종과-3면도).

`forms`의 `plan.views`에 `top`, `side`, `front` 순서로 외곽선을 기록한다. 도면에서 위·옆은 전장, 앞은 전폭으로 한 축척을 잡고, 게임 모형 원점에서 잰 거리를 전장으로 나눈다. 좌표축은 위 `[-z, x]`, 옆 `[-z, -y]`, 앞 `[x, -y]`다. 기준점은 도면의 좌표와 모형에서 읽을 단면·날개 꼭짓점·부품 위치를 함께 적는다. `plan.parts`는 부위에 해당하는 모형 부품과 도면 윤곽 또는 그 부위가 드러난 범위를 지정한다. 캐노피는 실제로 보이는 유리 면적을 잰다. 이 자료는 게임에 내보내는 기종 값에서 뺀다. 원본의 저자·주소·이용 조건은 `sources`에 적는다. 실기 사진과 촬영 방향은 기존 사진 캐시를 읽는다.

헬기의 `plan.sideSurvey`는 옆모습과 조종석을 잰 사진을 가리킨다. 몸통을 옆에서 투영하고 회전하는 로터는 빼며, 사진 또는 도면에서 읽은 캐노피 앞·최고점·뒤를 비교한다. 이 명령은 기존 헬기 모형에서 잰 값과 차이를 기록한다.

기종 하나를 더하는 차례다.

```sh
npm run unit-factory -- run "99A식"                 # 1. 사진과 치수를 모으고 값으로 지은 초안까지
# 2. 캐시의 units/<기종>/photos 를 열어 보고 tools/unit-factory/forms/<기종>.json 을 적는다
npm run unit-factory -- run "99A식" --from 짓기     # 3. 적은 외곽선으로 세운다
npm run unit-factory -- pair "99A식"                # 4. 실물과 나란히 놓은 pair.jpg 를 보고 3번부터 되풀이
# 5. 맞춘 특징을 matched 에 옮기고 3번을 한 번 더 돌려 통과를 확인한 뒤 커밋한다
```

기종별 텍스처는 한 번 그린다(`skin.js`). 부품을 앞·뒤·좌·우·위 다섯 판으로 펴고 바탕색 → 위장 무늬 → 판 이음과 볼트 → 모서리 벗겨짐 → 번호와 국가 표식 → 긁힘·때·기름·흙먼지를 차례로 쌓아 색, 법선, 거칠기·금속 세 장을 만든다. 표식은 손잡이나 상자가 지나지 않는 면을 찾아 놓는다. 시험실의 원본 크기는 2048, 손가락으로 쓰는 기기는 1024다. 지도 전투는 아래 표의 크기로 만든다.

지도 전투의 모형 전환은 [거리 단계](../design/BATTLE-CANON.md#60프레임)를 따른다. 체력·피해·속도·사거리·맞는 반지름은 기종이 달라도 종류마다 같다. [기종 목록](src/enemies/units/index.js)의 `fleet`이 지도 전투에 나오는 기종을 정한다.

<a id="광주-지도-전투"></a>

## 지도 전투

[첫 화면](../design/UI-CANON.md#서비스-화면)에서는 서울 지도와 작전 지도, 기본 경로, [전투 모형과 효과음](../design/BATTLE-CANON.md#웨이브)을 준비한다. 휴대폰과 태블릿은 전투 모형과 효과음을 [처음 투입할 때](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) 준비한다. 로딩을 마치면 `서울 탐색`과 `ARGOS 투입`을 고를 수 있다. 데이터 절약이나 움직임 줄이기를 켜면 서울 상공의 정지 그림을 유지한다.

효과음 파일은 로딩 중에 재생할 수 있게 변환한다. 첫 터치나 키 입력으로 오디오 장치를 켠다. `서울 탐색`을 고르면 하강을 마친 뒤 [지도 배경음](../design/UI-CANON.md#소리와-진동)을 재생한다.

탐색 지도 주소를 직접 열면 지도가 한가할 때 전투 코드를 미리 받는다. 데이터 절약을 켠 경우에는 `ARGOS 투입`을 누른 뒤 받는다. 전투 주소 `/game-map/index.html?city=gwangju&view=3d&battle=1`을 직접 열면 광주에서 첫 무리부터 준비한다. `city=seoul`로 바꾸면 서울에서 시작한다.

전투는 지도(`game-map/src/world-real`)의 장면, 960m 조각, 지형, 건물, 나무, 물, 다리, 도로, 해, 그림자, 하늘과 시간대를 그대로 쓴다. 이 폴더에서 탱크·무기·효과·적·소리·조작을 더한다. 도시 안에서는 조각을 넘나들며 달린다. 목적지까지 길을 잇지 못하면 가까운 도로로 먼저 이동하고 길을 다시 찾는다.

| 주소 | 하는 일 |
| --- | --- |
| `battle=1` | 탱크가 스스로 싸우고, 이동을 조작하면 직접 몬다([스스로 싸우는 탱크](#스스로-싸우는-탱크)). 옛 주소 `battle=auto` 도 같다 |
| `to=위도,경도;위도,경도` | 탱크가 좌표를 순서대로 경유한다. 서울의 끝은 신림동이다 |
| `region=` | 서울에서 시작하는 구역. 적지 않으면 종로·광화문이다 |
| `at=위도,경도` | 탐색에서 본 지도 중심을 전투에 넘긴다. 전투에서 탐색으로 돌아올 때는 전차 위치를 넘긴다. |
| `seed=2` | 탱크와 적이 뽑는 난수를 씨앗에서만 뽑아 같은 전투를 다시 낸다. 시험과 프레임 측정에 쓴다. 없으면 할 때마다 다르다 |
| 시계 | 지도의 [타임랩스](../design/LIGHTING-EFFECTS-CANON.md#타임랩스)다. 돌리면 시각이 가고 위쪽 꼭지를 누르면 시간이 흐른다. 휴대전화와 터치 태블릿에서는 작은 시계를 눌러 펼친다. 작은 시계를 끌거나 편 시계의 꼭지를 끌면 옮겨지고, 기본 자리 가까이 놓으면 돌아간다. 스페이스는 주포 그대로다 |
| `debug` | `window.__battle` 을 연다. `__battle.field.report()` 는 집계를 준다. `parts=1` 을 붙이면 합치지 않은 원본 부품으로 그려 화소를 대조한다 |

### 지도 전투 조작

- **로그와 음악.** 왼쪽 위 로그는 데스크톱에서 화면 너비의 42%와 440px 중 작은 너비에 최대 18줄을 쓴다. 휴대전화에서는 화면 너비의 31%에 10px 글자로 가로 4줄, 세로 5줄까지 쓴다. 음악과 시각은 데스크톱에서 키 안내 바로 위, 태블릿 터치 화면에서 조종 원판 오른쪽에 둔다. 휴대전화와 태블릿의 자리와 여는 방식은 [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면)을 따른다.

- **모드 전환.** 오른쪽 위 단추로 탐색과 전투를 오간다. [화면 배치와 전환](../design/UI-CANON.md#화면-배치).
- **늘 쓰는 것.** WASD·방향키 또는 왼쪽 조종 원판으로 주행한다. Space는 주포, Q는 미사일, R은 표적 전환 신호를 보낸다. 터치에서는 오른쪽 단추를 쓴다. 두 손가락으로 확대·축소한다.
- **명령.** Tab을 누르거나 터치 화면의 명령 단추를 짚으면 메뉴가 열린다. 손을 뗀 뒤 방향키·WASD 또는 화면의 칸으로 고른다. Tab, Esc 또는 메뉴 밖을 눌러 닫는다. Esc와 화면의 `멈춤` 단추는 [전투를 멈춘다](../design/BATTLE-CANON.md#멈춤과-음량). Tab을 누른 채 방향을 두 번 입력해도 된다. 터치에서는 명령 단추를 짚은 채 한 방향으로 48px 넘게 민 뒤 잠깐 멈추거나 방향을 바꿔 다시 민다. 한 번에 길게 밀면 첫 방향만 고른다. 칸을 눌러 화면이 바뀐 뒤 0.35초 안의 누름은 받지 않는다. 첫 방향은 목적지(↑), 조종(↓), 시점(←), 사격(→)이다. 조종에서 자동(↑), 직접(↓), 도시 복구(→)를 고른다. 도시 복구는 시험실과 같은 동작으로 건물, 다리, 거리 시설을 되돌린다. 메뉴가 닫혀 있을 때 Esc를 누르면 조종 메뉴가 열리고 선택하거나 닫을 때까지 전투를 멈춘다. 직접 조종은 선택을 저장한다. [명령 메뉴 정본](../design/BATTLE-CANON.md#명령-메뉴).
- **무장고.** 작전 지도의 `무장고` 탭이나 멈춤 화면의 `무장고` 단추로 연다. 전차 화면을 끌어 돌리고 휠·두 손가락으로 확대하며, 자리를 고른 뒤 부포를 `장착`·`해제`·`구매`하고 교전 규칙을 대지·대공·복합으로 고른다. Esc나 ×로 닫는다. [무장고 정본](../design/BATTLE-CANON.md#무장고) · [화면](../game-map/src/battle/armory.js) · [무기 목록](src/weapons/catalog.js)
- **무장고 저장.** 격파·거점 스캔으로 잔해가 올라도 메모리만 바꾼다. `flush()` 하나가 멈춤 화면·무장고 열고 닫기, 루프 리셋, `visibilitychange`·`pagehide`, 바뀐 뒤 25초 때에 레코드 하나를 적는다. [저장 규칙](../design/BATTLE-CANON.md#무장고) · [상태](../game-map/src/battle/armory-state.js)
- **키 안내.** 왼쪽 아래 Tab 안내는 명령을 처음 고르면, R 안내는 다른 적으로 표적을 처음 바꾸면 사라진다. 두 기록을 브라우저에 따로 저장한다. 조작 표시가 숨을 때도 남은 키 안내는 보인다. 휴대전화와 터치 조작 화면에서는 키 안내를 숨긴다.
- **무기별 표적.** 사격에서 무기별(↓)을 고르면 주포·미사일포드와 장착한 부포의 줄이 열린다. Tab이나 손을 떼도 목록은 열린 채로 둔다. ↑↓(W·S)로 줄을 고르고 ←→(A·D)로 양용·지상·공중을 바꾼다. 줄을 누르면 다음 값으로 바뀐다. Tab, Esc, 목록 밖 누르기로 닫는다. 목록을 조작할 때도 탱크는 전투와 주행을 이어 간다.
- **사격 값.** 전부(↑), 지상(→), 공중(←)은 모든 무기에 같은 값을 저장한다. 무기별 목록에서 양용은 초록, 지상은 주황, 공중은 하늘색이다. 유탄발사기와 화염방사기도 사거리 안의 공중 표적을 고를 수 있다. 주포·미사일 포드와 지금 장착한 부포의 값이 섞이면 첫 명령 화면의 사격 옆에 무기별로 표시한다. 다음 전투는 브라우저에 저장한 각 무기의 값을 읽는다.
- **저절로 되는 것.** 부포 장착·사격, 주포 자동조준, 적 반격·웨이브, 고도에 따른 조준, 안정기와 도심 건물이 켜져 있다. 자동 조종 중 3초 동안 입력이 없으면 조작 표시가 사라진다. 숨은 단추를 처음 짚으면 표시가 돌아온다. 조종 원판은 바로 듣는다.
- **시험실.** L로 열고 닫는다. 개발 패널과 F·T·V·E·J·C·B·K 키는 시험실에서 쓴다. J로 전투기를 직접 부르려면 시험실을 연다. 위치 초기화는 패널 단추를 쓴다. 시험실에서 옮긴 부포는 저장하지 않으며, 시험실을 닫으면 무장고에 저장한 장착으로 돌아간다.

`command.add(direction, { label, value, choices })`로 명령을 등록한다. 방향은 `up`, `right`, `down`, `left`다. `value()`는 화면에 표시할 현재 값이다. `choices`는 방향별 `{ label, value, run }`이며 `value`가 현재 값과 같으면 주황색으로 표시한다. `list: true`인 선택은 방향 명령 대신 목록을 연다.

### 아르고스 기록

왼쪽 기록은 데스크톱에서 18줄까지 보인다. 휴대전화는 10px 글자로 가로에서 4줄, 세로에서 5줄까지 보인다. 로그 바탕은 왼쪽에서 오른쪽으로 옅어지고 긴 줄은 접는다. 위쪽 무전은 왼쪽 로그와 오른쪽 작은 지도·건카메라 사이에 하나씩 표시한다. 현재 동과 목적지까지의 거리는 아래에 표시한다. 키보드에서는 H 키를 누르거나 왼쪽 아래 `H 기록`을 누른다. 터치 화면에서는 왼쪽 로그 밑의 `기록` 단추를 누른다. 이 단추는 자동 조종 중에도 남는다. Esc 메뉴에서도 `열람 기록`을 고를 수 있다. Tab이나 휴대전화 명령에서 조종(↓), 열람 기록(←)을 골라도 된다. 열람 기록은 `제로데이`, `뉴스`, `전투 무전`, `작전 로그`, `USER-SYS` 다섯 갈래다(2026-12-23 사용자 지시). 제로데이는 맨 앞에 있고, 맨 위에 사용자가 쓴 발문을 보이며, 마지막으로 읽은 장과 위치에서 열린다. 뉴스는 GNN과 CBC 방송이고 군과 정부의 교신은 전투 무전에 둔다. 뉴스·전투 무전·USER-SYS는 최근 80건, 작전 로그는 최근 120건까지 브라우저에 저장한다. 예전에 함께 저장한 기록은 읽을 때 갈래별로 나눈다. 최신 기록부터 보여 주며 읽는 중에는 글을 밀어내지 않는다. 제목을 다시 누르면 새 기록을 불러온다. 읽는 동안에도 전투는 계속된다. 다음 전투는 브라우저에 저장한 방문·스캔·고리·열람·무전 기록을 읽는다. 주소에 `argos=reset`을 붙이면 아르고스 로그와 내비게이션의 방문·고리 기록을 지운다.

#### 전차 위 말풍선

왼쪽 로그에는 전투와 주행에서 일어난 일만 남긴다. 격파, 차체 피격, 구조물 철거, 광고판 전소, 교량 통과, 경로 이탈, 출발점 설정, 경로 선택, 자율 출발이다. 그 밖의 기록은 전차 위 말풍선에서 읽는다(2026-12-23 사용자 지시: 감청, 확인된 표적, 오류, 최상위 회선처럼 전투 로그가 아닌 것은 말풍선으로). 장소, 통과, 이동 중의 무작위 기록이 여기에 든다. 사용자·시스템 대화와 녹취뿐 아니라 그 채팅을 두고 AI가 한 일(`침투`, `조회`, `이상`, `판정`, `조치` 줄)도 원문 차례대로 함께 띄운다(2026-12-23 사용자 지시: 전차 안의 AI가 로그를 뒤져 하나하나 읽는 느낌, 화면에서 묻히지 않게). 좌표·시드·주체·소속, 최상위 회선 끼어들기, 감청 줄, 이름에 대한 답, 함께 열린 기록 해제, 글자가 깨지는 을지로 세 번째 진입부터의 기록은 각각 한 장에 담는다. 최상위 회선, 감청 줄, 이름에 대한 답은 읽던 장을 멈추고 바로 끼어든다. 멈춘 장을 처음부터 다시 띄우고 밀린 기록을 잇는다. 머리줄이 있으면 그 줄이 제목이고 본문에서 되풀이하지 않는다. 깨진 재진입 기록의 `> [재진입 #04]` 같은 첫 줄도 머리줄이다. 대화는 조각 이름이 제목이다. 머리줄이 없는 장(좌표 묶음, 감청 줄, 이름에 대한 답, 기록 해제)의 제목은 그 줄이 남는 기록 갈래인 `작전 로그`다.

장소 기록, 이동 중의 무작위 기록, 도하·교량 기록처럼 지난 대화를 다시 읽는 벌은 세 단계로 연다. 감청, 오류, 회선, 시작 기록, 기록 해제는 첫 장을 바로 연다. 전차 위에서 전파 아이콘이 0.15초마다 한 칸씩 네 칸까지 찼다가 줄어든다. 말풍선이 `사용자 과거 대화내역 재수신`을 띄운다. 이어서 첫 장을 연다. 대화는 한 줄에 한 장이고, AI가 한 일은 세 줄까지 한 장에 모은다. 다 찍은 뒤 글자마다 85ms씩 적어도 1.5초를 더 둔다(영어·독일어는 0.55배). 장소 스캔 시간과 다음 이동은 말풍선을 기다리지 않는다. 이동 중의 무작위 기록은 1,400m를 달릴 때마다 40종에서 아직 열지 않은 것 하나를 고른다. 다섯은 [작전 로그 원문](../game-map/src/battle/argos/original/argos-log.json), 서른다섯은 더한 원문 [1차](../game-map/src/battle/argos/original/argos-memories-11.txt), [2차](../game-map/src/battle/argos/original/argos-memories-22.txt), [3차](../game-map/src/battle/argos/original/argos-memories-10.txt), [4차](../game-map/src/battle/argos/original/argos-memories-3.txt)다. 말풍선으로 연 것은 `lq:argos` 저장의 `recalled`에 남아 이어하기와 새 작전에도 이어지고, 40종을 다 열면 처음부터 돈다. 바로 앞의 것은 잇따라 내지 않는다. 투입을 새로 하면 밀린 말풍선은 걷고 기록 화면에는 남는다. 읽을 기록이 남아 있으면 이동 중의 무작위 기록을 새로 넣지 않는다. 열람 기록이나 큰 지도를 연 동안과 멈춘 동안에는 읽던 장에서 기다린다.

사용자 원문이 묶은 티커와 말풍선은 함께 나온다. 장소·통과·무작위 기억·도하·교량 기록은 말풍선이 열리는 순간(전파 아이콘) 같은 상황의 티커를 띄운다. 앞 말풍선에 밀리면 티커도 같이 밀리고, 다른 티커가 떠 있으면 그 티커가 닫힐 때 둘이 같이 열린다. 방송 사이의 22초 간격은 말풍선이 없는 단계 해설에 두고, 짝에는 두지 않는다. CBC 뉴스 뒤 1.5초의 끼어들기, 2단계 무전과 함께 뜨는 감청 줄, 이름을 부른 티커 뒤의 답은 그 시각에 나온다. [나누기와 차례](../game-map/src/battle/argos/talk.js)

| 통과 장소 | 함께 나오는 무전 | 우선순위 |
|---|---|---:|
| 신촌 | `NEWS_EUROPE_HAMBURG` | 1 |
| 이태원 | `NEWS_EAST_SEA_GANGWON` | 2 |
| 강남 테헤란로 | `RADIO_GANGNAM_TEHERAN` | 3 |
| 안암 | `RADIO_ANAM_UNIV` | 3 |
| 삼청동 | `RADIO_SAMCHEONG_CHEONGWADAE` | 2 |
| 성수동 | `RADIO_SEONGSU_SNS_BREACH` | 2 |
| 마곡 | `RADIO_MAGOK_RD` | 3 |
| 회기 | `RADIO_HOEGI_STALL` | 3 |

무전은 그 장소의 말풍선과 함께 작전에 한 번 나온다. 강남부터 회기까지 여섯 무전의 한국어 [원문](../game-map/src/battle/argos/original/argos-place-radio-6.txt)은 2026-12-24 사용자 지시다.

기계 AI가 로그를 읽고 혼잣말하는 것으로 찍는다(2026-12-23 사용자 지시). 받은 기록, 사용자·시스템 대화, 좌표, 스캔과 침투 결과는 읽는 줄이다. 0.09초마다 한 줄씩 통째로 뜬다. 아르고스의 말과 판단(`조치`, `판정`, `추론`, `가설`, `평가`, `사유`, `오류`, 혼잣말, 이름에 대한 답, 깨진 재진입 기록)은 혼잣말이다. 커서가 깜박이며 0.45초(잇따른 줄은 0.2초) 멈춘 뒤 고르지 않은 빠르기로 한 글자씩 찍는다. 멈춘 시간까지 한 글자에 28ms씩 찍던 길이에 맞추고, 한 글자에 12ms보다 빠르게 찍지 않는다. 갈래는 언어별 문구 자료에 `own(…)`으로 적는다. 지금 읽는 줄은 흰색 그대로이고 지난 줄은 왼쪽 로그의 흐림 단계를 따른다. 기기에서 동작 줄이기를 켜면 찍기와 깜박임 없이 한 장이 바로 뜬다.

말풍선은 왼쪽 전투 로그와 글꼴, 글자 크기, 흰색, 글자 그림자, 어두운 반투명 바탕을 같은 CSS 변수와 규칙으로 쓴다(2026-12-23 사용자 지시). 바탕은 위와 양옆이 옅어지고, 같은 칠로 이어진 꼬리가 전차를 가리킨다. 제목은 본문의 4/3 크기(데스크톱·태블릿 16px, 휴대폰 13.3px)에 굵기 700, 본문은 로그와 같은 12px(휴대폰 10px)에 굵기 500이다. 브라우저가 굵기를 흉내 내지 않게 한다. 오른쪽 위의 세로 칸이 몇째 장인지 알린다. 전파 아이콘도 같은 흰 선이다. 전차를 따라 움직이며 화면 끝, 왼쪽 로그, 무전, 작은 지도를 피한다. 티커는 글을 치기 전부터 다 친 높이를 차지한다. 말풍선은 티커 두 줄 자리를 늘 비우고, 더 긴 티커가 오면 한 번 내려간다. 티커가 닫혀도 말풍선이 닫힐 때까지 올라가지 않고, 다음 장에서도 폭을 바꾸지 않는다. 폭발과 표적 표시보다 위에 그린다. [화면](../game-map/src/battle/argos/talk-bubble.js) · [모양](../game-map/src/battle/argos/hud.css)

#### 피격과 격파

공용 지도 전투에서 아르고스가 포탄이나 로켓에 직접 맞으면 불꽃과 2.4초 동안 남는 연기가 보인다. 시점이 잠깐 흔들렸다 돌아오며 줌은 그대로다. 대전차 미사일에 직접 맞을 때만 화면 표시가 0.4초 동안 흔들린다. 기기에서 동작 줄이기를 켜면 두 흔들림을 생략한다. 4초 안에 두 번 이상 맞으면 종류와 횟수를 `> 차체 피격: 120mm 관통탄 2회 직격 // 외장 손실 0.0% -> 무시. 기동 계속.` 꼴의 한 줄로 묶는다. 전차 포탄은 쏜 전차의 구경(120mm, 125mm)마다 나눠 세고, 로켓과 대전차 미사일은 횟수를 센다. 탱크에는 내구 값이 없어 외장 손실은 0.0%다. 다음 피격 기록까지 적어도 12초를 둔다. 장소 기록이 끝난 뒤 전투 기록 칸을 쓰며 체력 막대는 없다.

격파는 4초 동안 묶는다. 다섯 기부터 앞의 세 기와 나머지 수를 표시한다. 장소 기록을 읽는 동안 들어온 격파는 장소 기록 뒤에 한 줄로 묶는다. 화면에는 전투 기록을 세 줄까지 둔다.

아르고스의 이름을 부르는 무전이 끝나면 말풍선에 이름에 대한 답이 한 줄 나온다. 워싱턴 뉴스는 화면이 깨졌다 돌아오는 순간에 답한다. 두 번째 단계의 펜타곤 무전은 시작할 때 감청 줄을 띄우고 끝난 뒤에 답한다. 세 번째 답부터 타자 간격이 달라진다. 답을 고르는 횟수는 다음 전투에도 이어지고, 스무 번째 답에 도달하면 같은 답을 되풀이한다. 답 20줄의 [원문](../game-map/src/battle/argos/original/argos-replies-20.txt)은 순서대로 쓴다.

위 무전의 단계 해설 셋은 각각 한 번 나온다. 1단계는 빈 구를 한 곳 지난 뒤, 2단계는 장소 세 곳을 스캔한 뒤, 3단계는 고리를 두 번 마친 뒤다. 2단계의 세 곳은 열두 장소 가운데 어디든 세며, 지나가며 기록한 곳도 든다.

| 조건 | 열리는 장 |
| --- | --- |
| 첫 전투 | 1장 |
| 을지로3가 스캔 | 2장 |
| 홍대·대흥 스캔 | 3장·4장 |
| 한강공원 진입 | 5장 |
| 통과 장소 네 곳·여덟 곳 진입 | 각각 6장·7장 |
| 신림동 최종 기록 | 8장 |
| 재기동 뒤 첫 을지로3가 재진입 기록 종료 | 9장·10장·에필로그 |

새로 열린 장마다 말풍선에 `> 기록 해제: 제로데이 // 09` 형식으로 한 줄을 표시한다. 에필로그의 줄 끝은 `에필로그`로 쓴다.

을지로3가는 처음에 장소 원문을 출력한다. 신림동 뒤 첫 복귀에서는 긴 `#02` 기록을, 둘째 복귀에서는 `#03` 기록을 출력한다. `#03`은 30~180ms 간격으로 글자를 찍고 일부 글자를 지웠다가 다시 찍는다. 4회차부터는 번호를 바꿔 쓰고 말풍선이 닫힐 때까지 마지막 밑줄을 깜박인다. 스캔은 정류장에 멈춘 뒤 을지로3가에서 4.5초, 홍대·대흥에서 4.2초, 신림동에서 6초 동안 진행한다. `#03` 출력은 스캔 뒤에도 이어질 수 있다.

을지로3가와 홍대·대흥을 스캔하고 신림동 중심에서 1.5km 안으로 들어서면, 정찰 기록으로 빠진 5~7장을 순서대로 연다. 5장은 한강공원에서, 6·7장은 들르지 않은 통과 장소 중 신림동에서 먼 순으로 한 곳씩 회수한다. 회수한 장은 열람 기록에 저장한다. 5~7장을 모두 모은 채 들어서면 정찰 기록을 띄우지 않는다.

| `window` 이벤트 | `detail`과 처리 |
| --- | --- |
| `lq:argos-place` | `{ id, tier, phase }`. 장소 반경에 들면 `enter`, 스캔을 마치면 `scanned`, 떠나면 `leave`를 보낸다. `id`는 [장소 규칙](../game-map/src/battle/argos/rules.json)의 값이다. 신림동을 스캔하면 을지로3가와 홍대·대흥의 스캔 기록을 읽어 조기·최종 결말을 판정한다. 조기 진입 때는 준비할 경로를 다시 고르고 고리를 늘리지 않는다. |
| `lq:argos-loop` | `{ count }`. 신림동을 마치고 을지로로 되돌아갈 때 누적 고리 수를 보낸다. 세 번째 단계 무전은 두 번째 고리에서 열린다. |
| `lq:argos-reboot` | `{ count }`. 최종 신림동 로그를 마치면 다음 고리 번호를 내비게이션에 보낸다. 내비게이션은 최종 신림동에서 이 신호를 기다린다. 신호를 받으면 `lq:argos-loop`로 바퀴 수를 확정하고 출발한다. |
| `lq:argos-water` | `{ kind: 'river' \| 'bridge', name }`. 내비게이션이 실제 도하와 다리 진입을 구별해 보낸다. 본류는 한 전투에 한 번, 다리는 이름마다 한 번 기록한다. |
| `lq:argos-route` | `{ deviationM }`. 길을 다시 찾을 때 이탈 거리를 m 단위로 보낸다. 왼쪽에 `ROUTE_DEVIATION`을 표시한다. |
| `lq:argos-euljiro-ready`, `lq:argos-route-printed` | 을지로 로그가 끝나면 첫 신호를 보낸다. 자동 경로의 줄을 다 찍으면 둘째 신호에 경로 요청 번호를 돌려준다. |
| `lq:argos-route-selected` | `{ stops, km }`. `stops`에 출발지부터 목적지까지 이름을 순서대로 담는다. 을지로3가에서 길을 새로 고르면 출발지 이름을 맨 앞에 붙인다. [신림동에서 복귀할 때](../design/BATTLE-CANON.md#목적지와-경유지)는 을지로3가까지만 길을 잇는다. 스캔과 회차 기록을 마치면 복귀 중에 고른 길을 쓴다. 고른 길이 없으면 자동으로 정한다. `ROUTE_SELECTED`에 이름과 전체 거리(km, 소수 한 자리)를 끝까지 표시한 뒤 출발한다. |

빈 구의 경계는 국가공간정보포털(V-World)의 2023년 7월 법정동 자료에서 해당 구의 동 경계를 골라 지도 좌표로 옮겼다. 원본을 가공한 [법정동 GeoJSON](https://github.com/KnellBalm/kr-admin-geojson/blob/3a859f2a45be8acf8237d9eefd9565f99cc603da/emd.geojson)의 SHA-256은 `ca8d03b0df83e5d90f78b83090ef0ef03143c1be339cce9c448260005ac1e004`다.

Chrome에서 실제 내비게이션을 빠르게 확인할 때는 `debug` 주소에서 `__battle.rate`와 `__battle.hudRate`를 높인다. 두 값은 각각 주행 계산 횟수와 로그·무전 재생 속도를 바꾼다.

내비게이션 없이 확인할 때는 `debug`를 주소에 넣고 콘솔에서 `__battle.argosTest.place('euljiro_3ga', 'enter')`를 부른다. 함수는 장소 자료의 등급을 담아 실제 이벤트와 같은 경로로 보낸다. `loop(count)`, `water(kind, name)`, `route(deviationM)`, `routeSelected(stops, km)`, `district(name)`, `combat(trigger)`도 같은 대역에 있다. `approachSillim(metres)`에는 신림동 중심까지의 거리를 m로 넣는다.

### 수동 전술 지정 타격

플레이어가 단추나 숫자 키로 발동하는 네 가지 타격이다(2026-12-24 사용자 지시). 자동 조종 중에도 저절로 나가지 않는다. 게이지 이름은 `Breach`이고 0~100%다. 적 격파, 적에게 준 피해, 장소 스캔으로 찬다. 장소 스캔은 한 바퀴에 장소마다 한 번만 채운다. 충전량과 값은 [상수표](../game-map/src/battle/breach.js) 한 곳에만 둔다.

| 키 | 타격 | 게이지 | 발동 |
| --- | --- | ---: | --- |
| 1 | 호위전차 투입 | 35% | 바로 |
| 2 | 피아식별 반전 | 50% | 바로 |
| 3 | 순항 미사일 살보 | 75% | 지면 지정 |
| 4 | 신의 지팡이 | 100% | 지면 지정 |

- **단추.** 필요한 게이지를 함께 적는다. 모자라면 눌러도 아무 일이 없다. 피아식별 반전은 발동 중에 남은 시간을 적고 다시 받지 않는다. 호위전차 투입은 시간제한이 없고 싸우는 중에도 다시 받는다. 코드가 끼워진 타격만 단추와 키가 있다. 지금은 호위전차 투입, 피아식별 반전, 신의 지팡이 셋이다.
- **지면 지정.** 단추를 누르면 지면에 얇은 원이 보인다. 지도를 누른 자리에 발동한다. 터치는 손가락을 떼는 자리다. 같은 단추, Esc, 오른쪽 클릭으로 취소한다. 조준하는 동안에도 전차를 몰고 시점을 끌 수 있다. 하늘을 누르면 발동하지 않는다.
- **저장.** 게이지와 발동 횟수는 메모리에서만 바꾼다. 게이지는 [자리를 적을 때](../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)와 멈출 때 `lq:breach`로 저장하고 새 작전은 0에서 시작한다. `field.stats.breachUsed`와 `breachKills`가 타격별 발동 횟수와 격파 수다.
- **알림.** 발동하면 말풍선에 `Breach` 알림이, 위쪽에 무전이 함께 나온다. 네 타격의 한국어 [원문](../game-map/src/battle/argos/original/argos-breach.txt).

피아식별 반전은 45초 동안 전투기가 고르는 목표를 전차에서 적 지상군으로 바꾼다. 나라가 다르고 폭탄 하나가 닿는 거리에 가장 많이 모인 지상군을 고른다. 폭탄과 피해는 원래 전투기의 것이고, 폭탄을 떨어뜨리기 전에 헬기와 같은 예광탄으로 기총소사를 한다. 이미 전차로 오던 전투기는 쏘지 않고 지나간 뒤 다음 진입부터 지상군을 친다. 곧 닿을 전투기가 두 기보다 적으면 15초 간격으로 세 차례까지 두 기 편대를 부른다. 동시 등장 상한 24기 안에서만 부르고, 부른 편대는 끝난 뒤 돌아오지 않는다. 지상군이 없으면 부르지 않으며 전투기는 전차도 노리지 않는다. 무전은 바로 한 번, 그 뒤 12~15초마다 나와 세 번까지다. 한 번의 반전에서 같은 문장을 되풀이하지 않고, 전투기와 지상군의 나라는 늘 다르다. 적이 누구를 노릴지는 [표적 고르기](../game-map/src/battle/enemy-target.js)의 `field.enemyTarget(kind, country, by)` 한 곳에서 정한다. [반전 코드](../game-map/src/battle/iff-spoof.js) · [단추와 조준](../game-map/src/battle/breach-hud.js)

호위전차는 네 대가 부서질 때까지 함께 싸우고, 화면을 복구해도 남은 체력 그대로 이어 싸운다. 화력, 체력, 이동, 적의 표적은 [호위전차](../design/BATTLE-CANON.md#호위전차)에 적었다.

### 호위전차

`ESCORT_DEPLOY`는 무인 호위전차 HT-01 네 대를 궤도에서 내려보낸다(2026-12-24 사용자 지시). 모양의 원본은 [시안](../references/Gemini/ht_01_molot_3d.html)의 `buildHT01EscortTank`와 `buildMolotDropPod`다. 형상·비율·색·재질·부포 자리를 그대로 옮긴다.

- **자리.** 전차의 북쪽에 유탄발사기, 서쪽에 카쉬탄, 동쪽에 C-RAM, 남쪽에 2연장 중기관총을 단 기체가 15~18m 떨어져 내린다. 건물, 물, 상판 가장자리에 걸리면 같은 거리에서 방향을 돌려 빈자리를 찾는다. 네 기는 서로 9.6m 넘게 떨어진다. 자리를 정하는 식은 `src/escort/landing.js`에 있다.
- **강하.** 컨테이너는 0.08~0.12초 간격으로 고도 125m에서 초속 96m로 떨어지고 줄지 않는다. 고도 18m 아래에서만 노즐이 밝아진다. 착지에는 폭탄과 같은 불길, 흙먼지, 연기를 쓴다. 빛나는 고리와 점광은 그리지 않는다.
- **착지 피해.** 5.5m 안의 건물은 무너지고 11.5m 안의 건물은 260을 잃는다. 땅의 적은 6.5m 안에서 999, 14.5m 안에서 140을 잃는다. 우리 전차, 호위전차, 다리 상판과 기둥, 날고 있는 적은 맞지 않는다.
- **출격과 회수.** 착지 0.42초 뒤 앞문이 우리 전차의 바깥쪽으로 날아가고 HT-01이 9.7m를 나온다. 날아간 문은 튕긴 뒤 납작하게 눕는다. 빈 컨테이너와 문은 8~10초 뒤 땅으로 가라앉는다.
- **그리기.** 전차, 컨테이너, 재질은 로딩 화면에서 다 만든다. 네 대는 `game-map/src/battle/escort-draw.js`가 묶어 그린다. 움직이는 무리의 행렬을 텍스처 한 장에 적고 셰이더가 읽으므로 기체 수가 늘어도 드로우는 늘지 않는다. 궤도판은 가까운 기체의 것만 그린다. 부르기 전과 모두 사라진 뒤에는 아무것도 그리지 않는다.
- **부르는 법.** `field.escort.deploy(번호들)`이 강하를 시작한다. 한 대가 나올 때마다 `field.escort.onReady(번호, 자리, 방향)`을 부른다. 그때부터 레이더와 반동은 전투 쪽이 `idle(전차, 초)`로 움직인다. `tanks[번호]`의 `turretYaw`, `gunPitch`, `auxMgHead`, `slotMod`를 돌리면 그대로 그려지고, 달린 거리는 `roll(왼쪽, 오른쪽)`에 넘긴다. `soot`을 1로 두면 검게 탄다.
- **시험실.** `/game-mode`의 시험실에서 네 기체와 컨테이너를 돌려 보고 네 대 강하를 재생한다.

### 네 언어

전투 문구는 한국어·영어·일본어·독일어 판이 따로 있다(2026-12-23 사용자 지시: 국문과 영문이 섞인 문구를 쓰지 않는다). 왼쪽 로그, 말풍선, 뉴스와 무전, 차체 피격, 회차 기록, 상태 글자, 목적지와 현재 위치, 지도 이름, 단추와 멈춤 화면, 전투 중의 시계가 고른 언어로 바뀐다. 제로데이 소설의 제목과 본문은 한국어 원문을 그대로 보인다.

처음에는 브라우저 언어로 연다. 네 언어가 아니면 영어다. 작전 지도의 닫기 단추 옆 목록이나 멈춤 화면의 네 칸에서 언어를 바꾸면 그 자리에서 다시 적고, 고른 언어를 `lq-language`에 저장한다. 이미 표시한 기록은 그때의 언어로 남는다.

| 자료 | 내용 |
| --- | --- |
| [사용자 원문](../game-map/src/battle/argos/original/) | 사용자가 쓴 로그·무전·회차·이름 답 여섯 파일. 고치지 않고 보관한다 |
| [규칙](../game-map/src/battle/argos/rules.json) | 장소 좌표, 스캔 시간, 무전 시각과 차례. 언어와 관계없이 하나만 쓴다 |
| [한국어](../game-map/src/battle/copy/ko.js) · [영어](../game-map/src/battle/copy/en.js) · [일본어](../game-map/src/battle/copy/ja.js) · [독일어](../game-map/src/battle/copy/de.js) | 줄 수, 머리줄, 화자 차례, 바뀌는 값의 자리가 네 판에서 같다. 한국어 판만 처음부터 받고 나머지는 고를 때 받는다 |
| [이름 옮기기](../game-map/src/battle/copy/names.js) | 장소와 큰 다리는 정해 둔 이름을 쓴다. 나머지 동과 다리는 소리대로 로마자나 가타카나로 적는다 |

티커와 말풍선의 한국어는 낱말 사이에서만 줄을 바꾼다. iOS 사파리의 `word-break: keep-all`은 `4,|500원`처럼 숫자 속 쉼표와 여는 괄호 뒤에서 줄을 끊어서, 낱말 안의 글자를 폭 없는 이음 글자로 묶는다([`bind.js`](../game-map/src/battle/copy/bind.js)).

방문 기록과 경로 저장에는 한국어 이름을 그대로 쓰고 화면에 적을 때만 바꾼다. 로마자 글은 같은 뜻에 글자가 두 배쯤 들어서 무전과 말풍선의 글자당 시간을 0.55배로 줄인다. [검사](../game-map/src/battle-tongues.test.js)는 네 판의 짜임, 외국어 판에 남은 한글, 한국어 판에 남은 옛 영문 열쇠말, 화면 코드가 부르는 문구와 지도의 모든 동·다리 이름을 확인한다.

### 아르고스 문구

위 티커의 뉴스와 무전은 저장소의 네 언어 판이 기본이다. 최고관리자가 [운영 화면](../OPERATOR-GUIDE.md#22-아르고스-문구)에서 고치고 더해 내보내면 게임이 기본 문구에 합친다. 왼쪽 로그와 말풍선은 저장소 문구만 쓴다. (2026-12-23 사용자 지시)

- **저장소 문구.** 사용자 원문, 원문에 더해 승인한 문구 84개, 80분 분량으로 넓힌 원문 121개(2026-12-24 사용자 지시), 경로 진행률 뉴스 8개(2026-12-24 사용자 지시)다. 원문은 한 글자도 바꾸지 않는다. 121개의 한국어 원문은 [보관본](../game-map/src/battle/argos/original/argos-ticker-80.txt)에, 진행률 뉴스 8개의 한국어 원문은 [진행률 뉴스 보관본](../game-map/src/battle/argos/original/argos-progress-news-8.txt)에 있다. 더한 문구와 121개의 번호·상황·종류·나라·출처는 [목록](../game-map/src/battle/copy/more/list.json)에, 네 언어 본문은 같은 폴더에 있다. 운영 화면에는 84개가 출처 `생성`, 121개가 `사용자 원문`인 기본 문구로 보이고 똑같이 고친다.
- **읽는 때.** 전투를 여는 로딩 중에 `/api/map/argos-copy`를 한 번 받는다. 3초 안에 받지 못했거나 모양이 틀리면 저장소 문구로 연다. 전투 중에는 요청하지 않고, 받은 자료를 다시 풀지 않는다. 모르는 칸은 지나치고 빠진 칸은 아래 기본값을 쓴다. 게임은 승인한 문구만 받고 AI를 부르지 않는다.
- **상황.** 문구마다 코드의 상황 이름을 하나 적는다. 상황마다 문구 묶음이 있고, 원문이 따로 있는 상황은 원문이 그 첫 문구다. 뉴스 시각(`NEWS_INTRO_WASHINGTON` 8초, `NEWS_CBC_NORTH_AMERICA` 45초, `NEWS_UN_HAWAII_SUMMIT` 95초, 더하는 뉴스는 `atSec`와 초), 진행률 뉴스(아래 [진행률 뉴스](#진행률-뉴스)의 15개), 장소와 기억(`RADIO_EULJIRO_STOP`, `NEWS_HONGDAE_WIRYE`, `NEWS_EUROPE_HAMBURG`, `NEWS_EAST_SEA_GANGWON`, `NEWS_NSA_UTAH_BREACH`, `RADIO_RIVER_CROSSING`, `RADIO_SILLIM_RESET`, `RADIO_SILLIM_EARLY`, `RADIO_GANGNAM_TEHERAN`, `RADIO_ANAM_UNIV`, `RADIO_SAMCHEONG_CHEONGWADAE`, `RADIO_SEONGSU_SNS_BREACH`, `RADIO_MAGOK_RD`, `RADIO_HOEGI_STALL`), 단계(`STAGE_1`~`STAGE_3`, `STAGE_HALFWAY`, `STAGE_FINAL_LEG`, `STAGE_ENDURANCE`, `STAGE_ATTRITION`, `STAGE_LOOP_DEEP`), 도하(`river`, `bridge`), 전투(`FIRST_ENGAGEMENT`, `MAIN_GUN_ELEVATE`, `TANK_CRUSH`, `BUILDING_COLLAPSE`, `AIR_STRIKE_INCOMING`, `AIR_KILL`, `HELI_DOWN`, `RICOCHET_SATURATION`, `SQUAD_WIPE`, `CLOSE_RANGE_PANIC`, `OBSTRUCTION_RAM`, `COALITION_REINFORCE`)다.
- **한 번 나오는 방송.** 뉴스(시각과 진행률), 장소와 기억, 단계는 조건이 맞은 그때 묶음에서 하나만 낸다. 이 기기에서 그 상황을 처음 만나면 원문이고, 원문이 따로 없는 상황은 묶음에서 고른다. 장소와 `STAGE_1`~`STAGE_3`은 다음 회차와 다음 전투에, 뉴스 시각은 다음 전투에 다시 나오고, 최근에 나온 네 개를 뺀 나머지에서 고른다. 다음 전투는 작전 지도에서 다시 출발하는 것(`이어서` 포함)과 결산 판의 `재출격`이고, 화면 복구로 다시 연 것은 같은 전투다. 묶음이 다섯 개 이하면 가장 오래전에 나온 것부터 다시 쓴다. 뉴스 열의 순서와 시각은 그대로다. 신림동 조기 접근의 기록과 `RADIO_SILLIM_EARLY`는 원문대로 함께 한 번만 나온다. 낼 수 있는 문구가 하나뿐인 상황은 들은 기록에 남고 새 작전 전에는 다시 나오지 않는다. 상황별로 나온 번호는 `lq:argos` 저장의 `said`에 방송이 끝날 때 적고, 새 작전으로 들은 기록을 비워도 남는다. 워싱턴을 화면이 깨진 뒤 닫으면 다음에 원문을 다시 낸다.
- **누적 단계 방송.** 다섯 가지는 조건을 넘는 순간에 한 작전에 한 번 나온다. `STAGE_HALFWAY`는 거점 6곳, `STAGE_FINAL_LEG`는 9곳, `STAGE_ENDURANCE`는 주행거리 25km, `STAGE_ATTRITION`은 격파 80기, `STAGE_LOOP_DEEP`은 바퀴 3번이다. 주행거리와 격파 수는 한 작전의 누적이고 `lq:argos` 저장에 남는다. 값이 없는 저장은 0에서 센다. 바퀴와 이어하기에서는 다시 나오지 않고 새 작전에서 다른 문구로 나온다. 바퀴 수는 새 작전에도 이어지므로 `STAGE_LOOP_DEEP`은 세 번째 바퀴를 마치는 순간에만 나온다.
- **되풀이되는 무전.** 도하와 전투는 상황이 생길 때마다 묶음에서 하나를 고른다. 최근에 나온 네 개를 뺀 나머지에서 고르고, 묶음이 다섯 개 이하면 가장 오래전에 나온 것부터 다시 쓴다.
- **급한 무전과 일반 무전.** 급한 전투 무전은 `MAIN_GUN_ELEVATE`, `TANK_CRUSH`, `AIR_KILL`, `HELI_DOWN`, `SQUAD_WIPE`다. 떠 있는 일반 전투 무전을 닫고 바로 들어가며, 닫은 무전은 기록에 남기지 않는다. 뉴스·장소·단계 방송과 다른 급한 무전은 끊지 않고, 끝난 다음 차례에 가장 먼저 나온다. 말풍선과 짝인 방송은 끊지 않는다. 일반 전투 무전끼리의 간격은 20초고, 한 번에 하나만 기다린다.
- **전투 상황.** 전투기가 공격 강하에 들어갈 때(함께 강하하는 편대에 한 번) `AIR_STRIKE_INCOMING`, 전투기를 격추하면 `AIR_KILL`, 공격헬기를 격추하면 `HELI_DOWN`이다. 10초 안에 8발을 맞으면 `RICOCHET_SATURATION`, 15초 안에 4기를 격파하면 `SQUAD_WIPE`이고 울린 뒤에는 처음부터 다시 센다. 지상 적이 35m 안으로 들어오면 `CLOSE_RANGE_PANIC`(벗어나거나 죽기 전에는 다시 울리지 않는다), 전차가 장애물을 밀고 지나면 왼쪽 로그와 함께 `OBSTRUCTION_RAM`, 웨이브의 둘째 무리가 나오기 시작하면 `COALITION_REINFORCE`다.
- **나라.** 전투 무전마다 나라(`KOR` `USA` `JPN` `CHN` `RUS` `GBR` `FRA` `GER`)를 적는다. `AIR_STRIKE_INCOMING`, `AIR_KILL`, `HELI_DOWN`, `TANK_CRUSH`는 그 일이 난 적의 나라 문구만 내고, 바로 앞 문구와 같은 것밖에 없으면 내지 않는다. 그 밖의 상황은 적의 나라가 최근 전투 무전 셋에 없으면 그 나라를 먼저 고른다. 나라가 없거나 최근에 나왔으면 그 셋을 뺀 나라를 고르게 고른 뒤 문구를 뽑는다. 최근 문구 넷 제외와 함께 쓰고, 고를 것이 없으면 나라 제외부터 푼다. `SQUAD_WIPE`의 나라는 격파한 넷 가운데 가장 많은 나라, `RICOCHET_SATURATION`은 마지막에 쏜 적, `COALITION_REINFORCE`는 둘째 무리에서 처음 나온 적의 나라다.
- **딸린 연출.** 워싱턴의 깨진 화면은 원문에 딸린다. 말풍선 짝은 상황에 딸린다. CBC 뉴스 시각과 2단계에서는 어느 문구를 골라도 끼어들기와 감청 줄이 따라 나온다. 장소·기억·도하·교량 문구도 그 상황의 말풍선과 함께 나온다.
- **이름에 답하기.** 아르고스의 이름(아르고스, Argos, アルゴス)이 든 문구는 원문이든 더한 문구든 끝난 뒤 이름에 대한 답이 붙는다.
- **언어.** 더한 문구는 채널과 본문을 함께 적은 언어에서만 나온다. 고친 문구에서 비운 칸은 저장소 문구를 쓴다.

| 칸 | 비워 두면 | 적으면 |
| --- | --- | --- |
| 재생 시간(초) | 글자 수에 맞춘 지금 시간 | 창이 닫힐 때까지의 시간. 글자를 다 찍고 1.6초(신호가 끊기는 무전은 잡음이 끝날 때)보다 먼저 닫지 않는다 |
| 가중치 | 1. 고를 때 모두 같다 | 최근에 나오지 않은 문구끼리 뽑히는 몫. 전투 무전은 고른 나라 안의 몫이다. 상황을 처음 만나 내는 원문에는 쓰지 않는다 |
| 나라 | 저장소 문구는 저장소의 나라, 더한 문구는 나라 없음. 나라 없는 문구는 나라를 가리는 네 상황에서 나오지 않는다 | 전투 무전의 나라. 여러 곳을 고를 수 있다 |
| 우선순위 | 상황의 지금 순위(장소 1~3, 도하 2, 단계와 전투 4) | 방송끼리, 전투 무전끼리 겨루며 1이 가장 먼저다 |
| 재생 간격(초) | 단계 해설 22초, 일반 전투 무전 20초, 급한 무전과 말풍선과 짝인 방송은 없음 | 앞 무전이 뜬 뒤 이 문구가 뜨기까지 기다리는 시간. 뉴스 시각 문구에는 쓰지 않고, 일반 전투 무전에서는 20초보다 늘릴 때 쓴다. 말풍선과 짝인 문구에 적으면 말풍선도 같이 기다린다 |
| 한 번만 | 뉴스 시각·장소·단계는 회차나 전투에 한 번, 도하와 전투는 되풀이 | 예: 도하·전투 문구가 한 번 나온 뒤 들은 기록에 남는다. 아니요: 조건이 맞을 때마다 나온다 |

[합치기와 고르기](../game-map/src/battle/copy/ticker.js) · [검사](../game-map/src/battle-argos-copy.test.js)

### 스스로 싸우는 탱크

[스스로 싸우는 탱크 정본](../design/BATTLE-CANON.md#스스로-싸우는-탱크).

### 목적지와 경유지

첫 화면이나 서울 탐색에서 ARGOS 투입을 누르면 작전 지도가 열린다. 장소나 지도 지점을 눌러 출발점을 바꾸고, 실제 도로 거리가 표시된 세 길 중 하나를 고르거나 직접 짠다. 탐색에서 열면 지금 자리를 먼저 고른다. 입력 없이 10초가 지나면 을지로3가에서 중간 길로 출발한다. 입력하면 초 읽기가 멈춘다. 다른 앱에 갔다 오면 10초를 새로 센다. 다음 투입에서는 이어서 또는 처음부터를 고를 수 있다. 스마트폰 가로와 세로에서도 같은 지도를 쓴다.

작전 지도를 보는 동안 고른 출발점의 지도 조각을 준비한다. 전차·적 모형과 셰이더는 첫 화면에서 미리 준비한다. 출발을 확정하면 같은 지도에서 전차가 대기하는 곳으로 내려간다. 전투 준비와 하강을 마친 뒤 0.35초 밝아지고, 전투를 시작하며 0.7초 동안 흰색이 걷힌다.

데스크톱 작전 지도는 화면 높이 대부분을 쓰며 장소 이름은 13px 이상, 정류장 목록은 14px 이상으로 표시한다.

전투 중 길을 바꾸면 이미 들른 곳을 건너뛰고 주행 방향 앞쪽에서 가장 가까운 남은 경유지부터 잇는다. 같은 길이나 자동 조종을 다시 고르면 가던 다음 정류장으로 이어 간다. 직접 몰 때는 경유지 반경에 들어가면 바로 스캔한다. [신림동에 도착하거나 을지로3가로 복귀할 때](../design/BATTLE-CANON.md#목적지와-경유지)는 정차해야 한다. 안내한 길과 다른 길로 와도 장소 반경 안의 도로 종점이나 장소 중심에 멈추면 정차 시간을 센다. 신림동은 6초, 을지로3가는 4.5초를 채우면 스캔을 마친다. 아래 줄과 두 지도에는 남은 길을 표시한다.

[목적지와 경유지 정본](../design/BATTLE-CANON.md#목적지와-경유지).

아르고스 장소의 진입·스캔 완료·이탈은 `lq:argos-place`의 `id`, `tier`, `phase`로 전달한다. 한강 본류와 한강 다리 진입은 `lq:argos-water`를 보낸다. 길을 다시 찾으면 현재 길에서 벗어난 거리(미터)를 `lq:argos-route`로 보낸다. 신림동 최종 기록이 `lq:argos-reboot`를 보내면 `lq:argos-loop`로 마친 바퀴 수를 전달하고 을지로3가로 출발한다. 경로를 적용하면 도로망 계산 뒤 `lq:argos-route-selected`로 정류장 이름 배열 `stops`와 전체 거리 `km`를 한 번 보낸다. 거리는 km 소수점 첫째 자리까지 쓴다.

### 도하

[도하 정본](../design/BATTLE-CANON.md#도하).

### 표적과 건카메라

작은 지도 아래의 건카메라는 조준된 적을 보여 준다. 모든 표적을 놓치면 창이 닫힌다. [표적과 건카메라 정본](../design/BATTLE-CANON.md#표적과-건카메라).

### 적 표시

[적 표시 정본](../design/BATTLE-CANON.md#적-표시).

### 서울

- **시작 자리.** 광주는 경안천 송정교 남쪽 110m, 광주대로 위다. 서울은 33개 구역마다 자료에서 고른 자리를 쓴다. `node game-map/tools/battle-starts.mjs` 가 구역 가운데에서 가까운 12m 이상 도로를 찾고, 건물·물·다리·고가에서 18m, 앞 60m의 건물에서 8m 떨어지고 기울기 5% 아래인 곳을 골라 `starts.json` 에 적는다.
- **고가와 다리.** 서울의 고가는 단면 목록이라 약 32m마다 한 칸으로 나눈다(`strip-shape.js`, `strips.js`). 탱크와 적은 고가 위로도 아래로도 다니고, 땅의 길과는 고가 끝이 땅에 닿은 곳에서만 이어진다(`roads-worker.js` `raise`).
- **한강 다리.** 한강을 건너는 다리는 포탄, 탱크, 무너진 건물에 부서지지 않는다(2026-12-21 사용자 지시). 하천 기록의 한강 면에 걸친 다리와, 이웃 조각에서 이름이 같은 접속교를 `han.json` 에 적는다. 여의도 샛강의 서울교와 여의교도 한강 면에 들어 있다. 한남대교 남쪽 한남대로 두 차로는 상판 높이까지 오른다. 아래쪽을 지나는 도로는 기존 높이를 쓴다. 나머지 다리와 고가는 광주와 같은 규칙으로 부서진다. 우리 전차는 직접 몰 때만 한강에 들어가고, 호위전차는 [우리 전차를 따라](../design/BATTLE-CANON.md#호위전차) 들어간다.
- **길 위의 건물.** 건물 자료에는 강남역지하쇼핑센터처럼 땅속이나 길 위에 뜬 시설이 길을 막는 낮은 건물로 들어 있다. 9m 이상 차도의 가운데를 30m 넘게 덮은 12m 이하 건물은 전투에서 세우지 않는다(`over-road.js`).
- **명소.** 건물 제작기의 모형(63빌딩, 국회의사당)과 따로 만든 명소(롯데월드타워, N서울타워, DDP, 광화문)도 그 모양대로 층으로 갈라져 무너진다(`models.js`). 높이는 자료가 아니라 모형에서 읽는다. 자료에는 롯데월드타워가 5m로 적혀 있다. 명동대성당, 문화역서울284, 남산팔각정, 남산 봉수대, 남산 케이블카 승차동, 봉은사 전각, 올림픽 주경기장, 광화문·숭례문·흥인지문처럼 인스턴스로 선 명소도 자기 모형의 삼각형으로 무너진다. 한 채가 자르는 꼭짓점은 36,000개까지이고 넘으면 작은 삼각형부터 뺀다. 숭례문은 벽과 처마가 빠지지 않게 [붕괴 모형](../design/BATTLE-CANON.md#숭례문-붕괴-모형)을 따로 자른다. 팔각정과 케이블카처럼 마당이나 선로가 함께 있는 모형은 건물 윤곽 안의 것만 무너진다. 동상과 기념비는 건물이 아니다. 세종대왕상 아래 지하 전시관 '세종이야기'는 부서지지 않고 동상이 그대로 선다. 지도가 벽을 짓지 않은 자리에서 모형의 부품을 읽지 못하면 보통 건물을 대신 세우지 않고, 포탄과 전차는 그 윤곽에서 막힌다.
- **떠난 조각.** 탱크에서 400m 이내이거나 시야 안에 있는 잔해와 금 간 벽은 유지한다. 시야 밖에서 건물을 합친 메시로 되돌릴 때 새 메시를 먼저 그리고 다음 프레임에 옛 메시를 거둔다. 조각을 다시 열면 잔해를 첫 장부터 그린다.

### 카메라와 화면

카메라와 탱크 사이를 가리는 건물은 벽과 지붕 전체를 점묘로 옅게 그린다. 건물이 시야를 벗어나면 서서히 되돌린다. 카메라 거리는 그대로 유지한다. 옅어질 수 있는 곳에 걸친 건물만 점묘 셰이더로 그린다. [가려진 면을 칠하지 않는다](../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)

[카메라와 화면 정본](../design/BATTLE-CANON.md#카메라와-화면).

### 깜박임과 카메라 거리 측정

[카메라와 해상도 정본](../design/BATTLE-CANON.md#카메라와-화면).

```sh
npm run -s build:map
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

| 파일(`game-map/src/battle/`) | 내용 |
| --- | --- |
| `index.js` | 준비와 한 걸음. 로딩 화면에서 유닛·파편·조각의 버퍼와 셰이더를 만들어 둔다 |
| `hooks.js` | 조각 지도와 만나는 자리: 조각이 서고 닫힘, 무너진 건물 번호, 차와 사람이 피할 자리 |
| `three.js` · `scene.js` | 지도의 색 관리 안에서 원본의 색 값을 지키는 재질, 전투 카메라와 무리 |
| `shadow.js` | 지도의 해 그림자 맵 사본 위에 움직이는 물체를 프레임마다 덧그린다 |
| `merge.js` · `units.js` | 탱크와 적의 부품 합치기, 적 꺼내 쓰기 |
| `batch.js` · `sprites.js` | 파편·탄·탄피·충격파와 연기를 인스턴스로 그리기 |
| `ground.js` | 높이, 물, 시야선, 둘레 건물 |
| `ruins.js` | 건물이 맞고 무너지는 차례, 조각을 여닫을 때의 건물, 되돌리기를 전투가 부르는 이름에 잇기 |
| `ruin-cut.js` · `ruin-parts.js` · `ruin-tiers.js` · `cut.js` | 건물 한 채의 부품 모으기, 층 높이에서 자르기, 떼어 낸 건물의 목록 |
| `ruin-mounts.js` · `ruin-paint.js` | 떼어 낸 건물이 빌리는 묶음 64벌, 파괴용 도형과 재질 |
| `ruin-merged.js` · `ruin-landmarks.js` | 합친 메쉬에서 건물의 구간 지우고 되돌리기, 자기 모형이 선 건물 |
| `ruin-queue.js` · `ruin-book.js` | 무너질 차례, 무너진 건물의 기록 |
| `ruin-rubble.js` · `ruin-frame.js` | 무너진 자리의 잔해와 콘크리트 뼈대 |
| `building-record.js` | 전투가 쓰는 건물 기록과 건물 축의 점 |
| `crumble.js` | 들이받기·무너짐·갈기를 전투가 부르는 이름에 잇기 |
| `crumble-push.js` · `hold.js` | 전차와 호위전차가 미는 걸음, 버티는 시간 |
| `crumble-fall.js` | 떼어 낸 층이 눌려 내려앉는 동안의 기록 |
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
| `start.js` · `han.js` · `over-road.js` | 서울의 시작 자리, 한강 다리, 길을 막는 건물 가리기 |
| `pace.js` | 프레임 예산 |
| `streets.js` · `street-*.js` · `felled-trees.js` · `fallen-fixtures.js` · `crushed-cars.js` | 나무·가로등·전신주·신호등·표지판·가드레일·차·사람 |
| `contact-shades.js` | 접촉 그림자 |
| `roads.js` · `roads-worker.js` | 차도 길 잇기, 적의 등장과 이동 |
| `field.js` · `tally.js` | 원본이 묻는 함수 잇기, 카메라 거리, 집계와 자동 조종 |

### 탱크와 적을 그리는 방법

원본 탱크는 부품 메쉬 396개다. 함께 움직이는 덩어리(차체, 포탑, 주포, 포신마다, 부포마다)를 한 메쉬로 합치고, 부품마다 다른 색·거칠기·금속·발광 값은 표 텍스처에서 읽어 한 재질로 그린다. 바퀴는 버텍스 셰이더가 궤도가 구른 거리로 돌린다. 궤도 판은 원본처럼 InstancedMesh 하나다. 탱크의 형상·법선·UV·재질 값은 원본과 같다. 적은 [유닛 자동기계](#유닛-자동기계)의 기종을 종류마다 같은 방법으로 합쳐 지오메트리를 나눠 쓴다.

### 파괴

- **건물.** 전투를 켜면 조각의 합친 메쉬가 건물마다 버텍스 구간을 남긴다(`world-real/geometry.js` 의 `ownership`). 체력의 8%가 깎인 건물은 그 구간을 지우고, 지도가 그 건물을 지을 때 쓴 함수와 재질로 만든 벽·지붕을 층 높이에서 잘라 세운다. 체력 식은 원본 코드다. 무너지는 모습은 아래 [들이받기와 무너짐](#들이받기와-무너짐)을 따른다. 무너진 자리에는 그 건물의 벽이 들쭉날쭉 남고 벽 조각과 슬래브가 쌓인다.
- **전용 모형.** 참조은병원·광주종합터미널·GA타워, 한옥과 성문, 온실은 지도가 건물 기록 대신 모형을 세운다. 모형의 삼각형에도 건물 번호를 적고(`world-real/street-buildings/own-models.js`, `old-town.js`), 무너질 때 그 모형을 층으로 잘라 쓴다(`models.js`). 광주의 건물 67,309채를 모두 부술 수 있는지 `game-map/src/battle-buildings.test.js` 가 센다.
- **고리와 소리.** [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)을 따른다.
- **절단 칸과 작업 자리.** 조각 버퍼는 772칸(`cut.js`), 자르는 동안의 꼭짓점 자리는 147,456개(`work.js`)이고 로딩 때 한 번 잡는다. 4,200개보다 긴 벽은 여러 칸에 이어 담고, 큰 칸이 차면 같은 종류의 빈 작은 칸에 이어 담는다. 깨진 단면은 건물이 무너지거나 체력이 절반 아래로 내려간 뒤에 한 프레임에 하나씩 만든다. 빈 칸이 없으면 끝나서 숨긴 것과 서 있는 건물에 숨겨 둔 단면, 화면 밖, 아직 켜지 않은 단면, 땅에 멈춘 잔해 벽, 무너지는 층, 서 있는 건물의 차례로 거두고 같은 순위면 오래된 것이다. 2026-12-23 맥 WebKit에서 을지로·홍대·신림을 1분씩 싸웠을 때 모자라서 거둔 횟수는 고치기 전 을지로 889번·홍대 962번(그중 서 있는 건물의 벽 416번·331번), 고친 뒤 0번·9번·18번이다. 순위별 횟수는 `field.cutEvictions()`, 작업 자리의 최고치와 모자람은 `field.cutWorkCounts()` 가 준다.
- **기억.** 무너진 건물, 끊긴 다리, 쓰러진 나무와 전신주는 조각을 떠났다 돌아와도 그대로다. 시험실의 B 키와 도시 복구 명령으로 되돌린다.
- **다리.** 지도의 교각 자리에서 칸으로 나눈다. 칸이 끊기면 두 조각이 꺾여 떨어지고 위에 있던 탱크와 적도 떨어진다. 부서지는 다리의 기둥을 밀면 받치던 칸이 내려앉는다([다리 기둥 밀기](../design/BATTLE-CANON.md#다리-기둥-밀기)).
- **거리.** 나무·가로등·전신주·신호등은 지도의 그 모형이 쓰러진다. 쓰러진 나무는 종류마다 최근 96그루까지 남고, 본 화면에는 카메라에 드는 나무만 그린다. 그림자는 넘어지는 동안에만 프레임마다 그리고 멈추면 [지도 그림자의 사본](../design/RENDERING-STRATEGY-CANON.md#그림자)에 한 번 얹는다. 차는 탱크 앞에서 서고, 깔리면 원본의 차량 압사 효과로 납작해진다. 사람은 탱크와 적 차량이 오면 물러난다.

### 들이받기와 무너짐

건물 하나는 멀쩡함 → 떼어짐 → 금 감 → 기움 → 무너짐 → 잔해 → 가루를 차례로 지난다. 포탄과 밀기가 이 길을 앞으로만 민다(`crumble.js`).

- **들이받기.** 부피 900㎥보다 작은 건물은 닿자마자 깨진다. 나머지는 밀고 있는 시간만 쌓이고, (부피 ÷ 900)의 0.45제곱 초를 채우면 무너진다. 가장 길어도 9초다(`hold.js`). 미는 동안 건물이 떨리고 벽 전체에서 먼지와 조각이 나며, 35%에서 금이 가고 75%에서 탱크 쪽으로 기운다.
- **무너짐.** 16m 이하는 맞은 쪽 절반이 먼저 꺾이고 나머지가 따라온다. 더 높으면 한 층 묶음씩 눌리며 맞은 쪽으로 기운 채 내려앉고, 40m부터는 아래 3분의 1 높이에서 먼저 꺾인다. 원본의 네 붕괴 방식은 시안 화면에 그대로 있다.
- **잔해.** 무너지고 2초 뒤부터 탱크가 밀면 닿은 조각부터 가루가 되어 사라진다. 지나간 자리는 2m 칸으로 건물 기록에 남아, 조각을 떠났다 돌아와도 그대로다.
- **잘린 자리.** 층이 갈라지면 들쭉날쭉 깨진 벽, 콘크리트 두께, 휜 철근, 칸막이벽과 기둥이 드러난다(`torn.js`). 무너지기 시작할 때부터 그리고, 서 있는 동안에는 숨겨 둔다.
- **먼지와 조각.** 먼지 560, 잔조각 1,400, 금 64가 상한이다(`dust.js`). 버퍼는 로딩 때 만들고 움직임은 버텍스 셰이더가 셈한다. 자리가 차면 가장 오래된 것부터 덮어쓴다.
  - 먼지 그림은 크고 작은 공을 겹쳐 만든 뭉게구름 8장이다. 면의 방향을 함께 담아 해 쪽은 밝고 반대쪽과 주름은 어둡다. 색은 콘크리트 회색, 벽 색, 흙색을 섞는다.
  - 밀 때는 벽 넓이, 무너질 때는 둘레에 비례해 낸다. 덩이는 건물이 클수록 크다(끝 크기 6~22m).
  - 층이 앉을 때와 다 무너졌을 때 바닥으로 깔리는 구름이 5~8초 흐른다. 옆 건물이 막은 쪽은 짧게, 트인 길 쪽은 멀리 간다.
  - 16m보다 높은 건물은 1~2.3m 벽판과 덩어리를 섞어 떨어뜨린다.

무너지는 모습은 위키미디어 공용의 철거 사진을 보고 맞췄다. [Muehlebach 1996](https://commons.wikimedia.org/wiki/File:Muehlebach_Implosion_1996.jpg)에서 또렷한 덩이와 해 쪽·그늘의 차이를, [Dortmund 2008](https://commons.wikimedia.org/wiki/File:Dortmund_sprengung_volkswohlbund_feb_2008.jpg)에서 꺾인 자리를 가리는 먼지와 떨어져 나가는 벽판을, [Hagen 2004](https://commons.wikimedia.org/wiki/File:Sprengung_Langer_Oskar_Hagen_2004-04-07.jpg)에서 아래에서 양옆으로 부푸는 구름을 따랐다.

| 부피 | 예 | 버티는 시간 |
| --- | --- | --- |
| 900㎥ 미만 | 130㎡ 2층 집까지(광주 건물의 46%) | 바로 깨짐 |
| 2,000㎥ | 작은 상가 | 1.4초 |
| 5,000㎥ | 4층 빌라 | 2.2초 |
| 10,000㎥ | 중형 상가 | 3.0초 |
| 30,000㎥ | 15층 아파트 | 4.8초 |
| 78,000㎥ | 광주종합터미널 | 7.5초 |
| 134,000㎥ | 참조은병원 | 9.0초 |

### 포구와 착탄의 불길

[포구와 착탄의 규칙](../design/BATTLE-CANON.md#전투-효과음과-불길).

위키미디어 공용의 사진을 보고 맞췄다. [M1A1 사격](https://commons.wikimedia.org/wiki/File:M1-A1_Abrams_Fire.jpg)에서 차체 길이만큼 뻗어 찢기는 불길을, [CALFEX 전차 사격](https://commons.wikimedia.org/wiki/File:CbR_IV_CALFEX_150625-A-BS310-187.jpg)에서 주황 조각이 곧바로 검은 연기로 바뀌는 모습을, [5인치 함포](https://commons.wikimedia.org/wiki/File:5-54-Mark-45-firing.jpg)에서 연기 앞으로 먼저 나가는 줄기를, [위치타 일제 사격](https://commons.wikimedia.org/wiki/File:USS_Wichita_(CA-45)_firing_broadside_c1944.png)에서 이어진 포연을, [.50 기관총](https://commons.wikimedia.org/wiki/File:US_Navy_070822-F-8678B-105_Builder_Constructionman_Apprentice_Jonathan_Dibiasi_lights_up_the_night_sky_with_the_M2_.50-caliber_machine_gun_while_Steelworker_Constructionman_Apprentice_Steven_A._Amador_provides_cover_with_his_M1.jpg)에서 길고 뾰족한 총구 불꽃을 따랐다.

### 민간 차량

넓은 길을 달리는 승용차·SUV·승합차·트럭이 탱크를 보고 움직인다(`drivers.js`, 셈과 값은 `driving.js`). 전투를 켜지 않은 지도는 정해진 자리를 시각으로 셈하는 `world-real/traffic.js` 그대로다.

| 상태 | 움직임 | 들어가는 때 |
| --- | --- | --- |
| 주행 | 길의 선을 따라 앞차와 간격을 두고 달린다 | 처음, 선으로 돌아온 뒤 |
| 멈춤 | 탱크 30m, 적 14m, 부서진 차·잔해·끊긴 다리 앞에 선다. 1.5~4초 | 앞 45m가 막힘 |
| 우회 | 앞뒤로 돌려 다른 길로 간다. 중앙분리대가 있으면 트인 곳까지 뒷걸음한 뒤 돈다. 다른 길이 없으면 온 길로 돌아간다 | 멈춤이 끝남 |
| 우왕좌왕 | 급정거, 후진, 중앙선 넘기, 길가로 피하기를 0.8~2.5초마다 다시 고른다. 5~9초 | 탱크 28m 안, 60m 안의 폭발·붕괴 |
| 달려들기 | 탱크의 앞지점을 쫓아 초속 14m까지 낸다. 부딪히면 터지고 불탄 차체가 남는다 | 우왕좌왕에 들어갈 때 4%, 한꺼번에 2대 |
| 부서짐 | 밟히면 납작해지고, 포탄에 맞으면 터진다. 끊긴 다리에서는 떨어진다 | 탱크·적 차량에 밟힘, 폭발 5m 안 |

고른 알고리즘과 이유는 이렇다.

| 알고리즘 | 쓰는 곳 | 이유 |
| --- | --- | --- |
| [IDM](https://arxiv.org/abs/cond-mat/0002177)([식](https://en.wikipedia.org/wiki/Intelligent_driver_model)) | 앞차와의 간격 | 간격과 속도 차 두 값으로 급정거와 출발 물결이 나온다 |
| [미드타운 매드니스 2의 교통](https://www.gamedeveloper.com/programming/ai-madness-using-ai-to-bring-open-city-racing-to-life) | 길 선에 탄 차와 풀린 차를 나누는 구조 | 먼 차는 선을 따라 가는 셈만 하면 된다 |
| [컨텍스트 스티어링](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter18_Context_Steering_Behavior-Driven_Steering_at_the_Macro_Scale.pdf) | 풀린 차의 방향 | 방향마다 위험을 먼저 보므로, [힘을 더하는 스티어링](https://www.red3d.com/cwr/steer/gdc99/)처럼 장애물 앞에서 힘이 지워져 멈추지 않는다 |
| [A*](https://www.redblobgames.com/pathfinding/a-star/introduction.html) | 우회로 | 막힌 자리만 빼고 그때 한 번 찾는다. 한 걸음에 한 대만 찾는다 |

1/30초 고정 간격으로 셈하고 난수는 차 번호와 전투의 씨앗에서만 뽑는다. 80m 안은 두 걸음, 250m 안은 네 걸음에 한 번 앞을 보고, 그보다 먼 차는 선만 따라간다. 풀린 차는 담·울타리·중앙분리대·건물·물을 지나지 않는다.

탱크에 밟히는 차는 달리는 네 종류, 세운 네 종류, 필로티 아래 차, 광주종합터미널 앞 고속버스 두 대다. 밟힌 차와 터진 차는 조각을 떠났다 돌아와도 그대로다.

밟힌 모양은 차종과 버스마다 세 벌(앞뒤로, 가로로, 비스듬히 밟힘)을 조각이 서기 전에 만들어 두고, 밟은 방향에 맞는 것을 고른다(`flat-car.js`). 궤도가 지나간 띠가 더 깊이 눌리고 궤도판 자국이 남는다. 유리는 칸마다 흐려지고 조각이 둘레에 흩어지며, 칠에는 먼지와 긁힌 줄이 남고, 문짝 하나와 바퀴 하나가 떨어져 눕는다.

### 원본에 없어서 정한 값

| 값 | 내용 |
| --- | --- |
| 탱크의 환경 맵 세기 | 1.6. 같은 구도에서 원본과 나란히 찍어 맞췄다. 해가 약해지면 함께 낮아진다 |
| 포구 화염의 점광 세기 | 원본의 0.22배. 지도는 톤을 입히기 전의 빛에 더한다 |
| 주포 진동 | 화면 떨림은 오른쪽 0.22, 가운데 0.25, 왼쪽 0.23(원본은 모두 0.18). 문마다 밀리는 방향·빠르기·길이가 다르다. 값은 `recoil.js` 에 있다 |
| 다리 칸 체력 | 원본의 높은 건물 식에 상판 높이를 넣었다: 280 + 높이 × 3.5 |
| 물 깊이 | 강 1.6m, 개울 0.5m. 면적 5,000㎡가 넘는 개울은 강처럼 막는다 |
| 적 등장 | [웨이브 정본](../design/BATTLE-CANON.md#웨이브) |
| 적 길 | 중전차 9m, 장갑차 6m 이상 도로. 오른쪽 차로 2.2m·1.4m, 앞차 간격 9m, 선회 0.9·1.5rad/초 |
| 헬기 | 지붕보다 8m 위를 지키고 도는 중심이 초속 4m로 탱크를 따라간다 |
| 잔해 높이 | 16m 이하 건물 0.7m, 더 높은 건물 1.1m. 탱크가 밟고 지나간다 |
| 나무·가로등 | 탱크 발밑과 주포 착탄 7m 안에서 쓰러진다 |
| 자동 조종 | [웨이브](../design/BATTLE-CANON.md#웨이브) · [스스로 싸우는 탱크](../design/BATTLE-CANON.md#스스로-싸우는-탱크) |

탱크에는 원본처럼 체력이 없다.

### 진행률 뉴스

처음 세 뉴스는 전투 시작 뒤 8초, 45초, 95초에 낸다. 나머지 15개는 고른 경로에서 달린 비율에 낸다. 가장 짧은 길(19.6km)로 가도 가장 긴 길(73.8km)로 가도 도착 전에 모두 나온다.

| 진행률 | 상황 | 경로가 없을 때(초) |
|---:|---|---:|
| 8% | `NEWS_EXPERT_PRE_DRIFT` | 180 |
| 14% | `NEWS_SEOUL_BLACKOUT` | 300 |
| 20% | `NEWS_DOD_ZERODAY_PAYLOAD` | 540 |
| 26% | `NEWS_COALITION_ROE` | 720 |
| 32% | `NEWS_CYBER_UNPATCHABLE` | 960 |
| 38% | `NEWS_ARMOR_ANALYSIS` | 1320 |
| 44% | `NEWS_PENTAGON_TANK_DISPATCH` | 1620 |
| 50% | `NEWS_PATTERN_LEAK` | 2040 |
| 56% | `NEWS_LINGUIST_MIRROR_LOOP` | 2400 |
| 62% | `NEWS_UN_SPLIT` | 2760 |
| 68% | `NEWS_AI_MODEL_COLLAPSE_PANEL` | 3180 |
| 74% | `NEWS_SEARCH_RUMOR` | 3600 |
| 80% | `NEWS_DOD_DECLASSIFY_MEMO` | 4020 |
| 86% | `NEWS_EMPTY_SEOUL` | 4440 |
| 92% | `NEWS_PHILOSOPHY_IDENTITY` | 4620 |

- `rules.json`의 `news`에서 `atProgress`가 있는 항목이 진행률 뉴스다. `atSec`는 경로를 모를 때 쓰는 시각이다. 운영 화면에서 고치는 `atSec`도 이 시각이고, 진행률은 저장소 값이다.
- 앞 방송이 뜬 지 22초가 지나야 낸다. 여러 지점을 한꺼번에 넘으면 22초마다 하나씩 낸다. 시각 뉴스가 먼저고, 장소·기억·단계 방송보다 진행률 뉴스가 먼저다.
- `lq:argos` 저장의 `routeTotalM`은 고른 길 전체의 길이(m), `routeTravelledM`은 이 바퀴에서 달린 거리(m)다. 진행률은 뒤를 앞으로 나눈 값이다. 두 칸이 없는 저장은 0이고, `routeTotalM`이 0이면 `atSec`로 낸다.
- 길을 알려 올 때 `routeTotalM`은 달린 거리에 남은 거리를 더한 값이다. 목적지를 바꾸거나 같은 길을 다시 알려도 진행률은 0으로 돌아가지 않는다. 작전 지도에서 투입할 때(`이어서` 포함)도 남은 거리로 잰다.
- 새 작전은 두 칸을 0으로 한다. 결산 판의 `재출격`은 을지로3가부터 신림동까지의 길이를 `routeTotalM`에 넣고 `routeTravelledM`을 0으로 한다. 바퀴를 마치거나 을지로3가에서 다음 바퀴의 길을 새로 받으면 `routeTravelledM`을 0으로 한다.
- 다음에 낼 진행률 뉴스의 순번(`nextProgressNews`)도 저장한다. 이어하기는 지난 지점의 뉴스를 다시 내지 않고 다음 지점부터 잇는다. 새 작전, 새 바퀴, 재출격은 순번을 0으로 하고, 새 바퀴에서는 들은 뉴스를 건너뛴다.

## 원본과 비교

`?debug` 를 붙이면 `window.__lq`(scene, camera, renderer)가 열린다. 같은 난수 씨앗·가상 시계로 원본과 새 판을 같은 시점에 찍어 화소 차이를 잰다.
