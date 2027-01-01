# WebGL → WebGPU 추가·모듈화·폴백 심층진단 (2027-01-01)
[기록](../CANONICAL.md#문서-등급) · 2027-01-01 · [PRD LQ-05](../PRD.md#첫-시험-범위) · [렌더링 전략](../design/RENDERING-STRATEGY-CANON.md) · [이전 엔진 진단](ENGINE-DIAGNOSIS-20261227.md)

기준 판본: `develop` `6fcb7cdf0` / `main` `b24b014c0` (`three@0.187.0`, 10개 모듈 분리 및 Step 4h 메모리 최적화 반영 완료 시점).

---

## 0. 핵심 결론 (4줄 요약)

| 진단 질문 | 판정 | 핵심 근거 |
| --- | --- | --- |
| **1. 그래픽 렌더러 모듈화 가능 여부** | **구조적 모듈화는 가능, 드롭인 교체는 불가** | `THREE.WebGLRenderer` 생성 지점은 3곳뿐이나, 제품 코드에 `ShaderMaterial` 39곳(32파일) + `onBeforeCompile`/`patchMaterial` 65파일(103회) + 전역 `ShaderChunk` 변조 8파일 + WebGL2 내부 직접 후킹 7종이 결합돼 있음. 10모듈 경계 안(`map-core`/`base`)에 `renderer-port`·`material-factory`를 두는 것은 가능하나 셰이더 합성 아키텍처 전체를 TSL `NodeMaterial`로 재설계해야 함. |
| **2. WebGPU 메인 + 미지원 기기 WebGL 폴백 가능 여부** | **가능하나 양쪽 방식 모두 큰 대가 존재** | Three.js `0.187.0`의 `WebGPURenderer`는 내장 `WebGLBackend` 폴백을 지원하지만, 그 폴백 모드에서도 기존 GLSL `ShaderMaterial`/`onBeforeCompile`/`three-frame-cost`/`frame-values`/`gpu-arrays`/`WEBGL_multi_draw`가 전부 작동하지 않아 **폴백 기기(iOS 17~18, Galaxy Xclipse 등)가 오히려 느려지고 메모리가 늘어남**. 기존 `WebGLRenderer`를 별도 유지하면 **~100개 셰이더를 GLSL+TSL 영구 이중 관리**해야 함. |
| **3. 프레임 상승 여부** | **순이득 불확실·플랫폼별 편차 극심** | iPhone Air 실측 병목은 발열(`serious`) + 3단 직렬화(메인 20ms + `prepareForDisplay` 8.4ms + GPU 프로세스 11.9~17ms). WebGPU가 ANGLE/WebGL 층을 일부 줄일 여지는 있으나 r187의 `WEBGL_multi_draw` 미지원(2콜→최대 214콜), `RGB565` 미지원(+75.5MB), `shortPasses` 250k flush 소실(+8.73ms 회귀 사례), `gpu-arrays` 동기 리드백 불가로 **이득이 상쇄되거나 발열·메모리에서 역전될 위험이 큼**. Mac M4 Pro는 메인 스레드 CPU 병목(이득 +1~3ms 수준), Galaxy S25 FE는 Xclipse 940 블록리스트로 WebGPU 자체가 비활성. |
| **4. 3D 시각 요소 개악 여부** | **그대로 옮기면 개악 위험 `Critical`** | `film.js` 5패스(SSR·볼류메트릭·커스텀 톤매핑·FXAA), `water.js` 13,692개 0-길이 거품 슬롯(`0/0 NaN`), 18곳 역방향 `smoothstep(a>b)`, 창문 야경 해시 정밀도 차이(65,536셀 중 8,639셀 점등 변화), `gl_PointSize` 1px 고정(햇빛 반짝임·꽃잎·눈·물거품), 6겹 중첩 `onBeforeCompile` 컷어웨이/LOD, r128 PBR 호환 패치 등 **1:1 시각 동일성 확보에만 ~48시간+ 검증 필요**. |

**종합 권고:** 현재 시점에서 전면 WebGPU 이관 착수는 **비추천**(예상 공수 122시간+ 대비 iPhone 40fps 방어·시각 무개악 보장 불가). 착수 전 반드시 **0단계 실기기 `tauri://localhost` `isSecureContext`/`navigator.gpu` 확인(1시간)** → 통과 시 **1단계 단일 장면 스파이크 실측(2~3일)** 게이트를 거쳐 순이득이 숫자로 입증될 때만 진행해야 한다.

---

## 1. 과거 Codex·Claude 연구 문서 및 Git 브랜치 전수 조사

전체 저장소(`git branch -a`, `git tag -l`, `git worktree list`, `git log --all -S`, `records/`, `research/`, `design/`, `AUDIT-*.md`)를 전수 조사한 결과다.

### 1.1 Git 브랜치·프로토타입 유무
- **WebGPU / TSL / `WebGPURenderer` 구현 브랜치·태그·커밋: 0건.**
- `HEAD` 제품 코드에서 `WebGPU`, `WebGPURenderer`, `three/webgpu`, `three/tsl`, `NodeMaterial`, `navigator.gpu`를 검색하면 **단 1곳**만 나온다: `desktop/tauri/probe/common.js:99` (`gpu: Boolean(navigator.gpu)` 기능 탐지용).
- 과거 `records/ENGINE-DIAGNOSIS-20261227.md:511-515`에 대공포 연기 1건(`battle/flak.js:25`)을 로컬에서 TSL 코드생성 시험한 기록이 있으나, 브라우저 실행 전 중단되어 커밋·머지되지 않았다(`from` 속성이 WGSL 예약어와 충돌해 `smokeBirth`로 변경).

### 1.2 기존 연구·진단 문서 4편 요약
1. **[`records/ENGINE-DIAGNOSIS-20261227.md`](ENGINE-DIAGNOSIS-20261227.md)** (944줄)
   - **Astra(Codex) 2026-12-27 진단 (`803493cfc`, v1.0.71 기준)**: WebGPU 전면 이관 타당성 **20/100점**, 순차 24h 기준 예상 공수 **122.1시간(5.1일)** (최소 31.1h / 최대 260.8h; 구현 73.44h + 기기 검수 48.62h). 판정: **Three.js + WebGL2 유지**.
   - **Claude 2026-12-28 의견 (`8464a2d03`, PR `#982`)**: 웹은 Three.js + WebGL2 유지 동의(WebGPU·Unity Web 모두 비추천). 네이티브 앱에 한해 Unity 6000.7 LTS 60초 리플레이 검증 제안.
   - **2026-12-29 정정 (`64362f113`, PR `#1058`)**: iPhone Air 추가 Metal System Trace에서 발열 톱뷰(49ms/프레임) 기준 앱 GPU 시간은 약 18ms(37%)이고, **WebKit 메인 스레드가 `RemoteGraphicsContextGLProxyCocoa::prepareForDisplay`에서 프레임당 8.4ms 블로킹**되며 GPU 프로세스 WebGL 스레드가 11.9~17ms를 점유함을 확인.
2. **[`records/LQM-ANALYSIS-20261219.md`](LQM-ANALYSIS-20261219.md)** (`fe9b06a00`)
   - 외부 WebGPU 서울 뷰어(`lqm-viewer`, Three.js 미사용)와 Mac M4 Pro 실측 비교: LQM WebGPU(`1600×1000`, 1.6M px) = CPU 0.9ms / GPU 10.0ms vs LocationQuest WebGL2(`2240×1696`, 3.8M px = 2.37배 픽셀) = CPU 1.2ms / GPU 10.3ms. 결론(`line 181`): **WGSL+GLSL 이중 유지 부담 대비 이득이 적어 WebGPU 미채택**.
3. **[`records/GAME-MODE-PLAN-20261219.md`](GAME-MODE-PLAN-20261219.md)** (`9663a5efc`)
   - LQM 팩 + WebGPU 전환안 기각(건물 ID 소실로 파괴 불가, 이중 셰이더 관리, 전투 유닛·이펙트 전면 재작성).
4. **[`records/FRAME-HANDOVER-20261228.md`](FRAME-HANDOVER-20261228.md)** & **[`records/HISTORY-RENDERING-STRATEGY-20261230.md`](HISTORY-RENDERING-STRATEGY-20261230.md)**
   - iPhone Air 실기기 스트레스·Metal System Trace·회귀 토글(`shortPasses` 250k flush 끄면 **+8.73ms 악화**), Galaxy S25 FE(드로우콜 제출 40% + WebGL 드라이버 18%), Mac M4 Pro(메인 스레드 16.6~21.8ms vs GPU 8.5ms) 실측 데이터 보관.
   - `records/TEN-MODULE-ARCHITECTURE-20261231.md`: Step 3B(`bc473121a`, PR `#1123`)에서 `game-map/src/render/`(17파일)로 공용 렌더 헬퍼를 추출했으나 이는 Three.js/WebGL 헬퍼 층이며 그래픽 백엔드 추상화(포트)는 아님.

---

## 2. 현재 `HEAD` 코드베이스의 Three.js / WebGL2 결합 전수 감사

`game-map/src/`와 `game-mode/src/`의 **2,163개 파일**(제품 1,581 / 테스트 582) 및 `node_modules/three@0.187.0` 전수 스캔 결과다. 12월 27일(v1.0.71) 진단 이후 커스텀 셰이더 표면이 더 커졌다.

### 2.1 `three@0.187.0` 패키지의 실제 WebGPU API 확인
- `node_modules/three/package.json`은 `three/webgpu`(`three.webgpu.js`, 637 exports)와 `three/tsl`(`three.tsl.js`, 819 exports)을 이미 포함한다.
- `WebGPURenderer`(`src/renderers/webgpu/WebGPURenderer.js:56-70`)는 기본 `WebGPUBackend` + 자동 `WebGLBackend` 폴백(`forceWebGL: true` 지원)을 내장하며, `await renderer.init()` 후 동기 `render()` 호출이 표준이다(`renderAsync()`는 r181부터 deprecated, `waitForGPU()`는 삭제됨).
- **단, `WebGPURenderer`는 내장 `WebGLBackend` 폴백 모드에서도 아래 9가지를 지원하지 않는다:**
  1. `ShaderMaterial` / `RawShaderMaterial` (`NodeLibrary.fromMaterial()`이 `null` 반환)
  2. `onBeforeCompile` 및 `THREE.ShaderChunk` 변조 (`NodeBuilder`가 `WebGLProgram`/`ShaderLib`을 완전히 우회)
  3. `renderer.shadowMap.render` 몽키패치 및 `shadowMap.autoUpdate`/`needsUpdate`
  4. `renderer.capabilities`, `renderer.extensions`, `renderer.properties`, `renderer.state`, `renderer.renderBufferDirect`
  5. `renderer.info.programs` 배열(`.isReady()` 포함) 및 `info.update` 훅 (`info.render.drawCalls` 구조 상이)
  6. 동기 `readRenderTargetPixels` (`readRenderTargetPixelsAsync`만 존재)
  7. `CustomToneMapping` 기본 미등록 (`renderer.library.addToneMapping()` 별도 등록 필요)
  8. `scene.fog = { color }` 덕타이핑 (`battle/scene.js:51` → `NodeManager.js:895` 예외 발생)
  9. WebGPU 백엔드 전용 제약: `gl_PointSize` 1px 고정, `RGB565` 텍스처 포맷 부재, `GPUTexelCopyTextureInfo` 부분 depth-aspect 복사 금지, `GPUBuffer.mapAsync` 비동기 전용.

### 2.2 제품 코드 WebGL / 셰이더 결합 현황

| 항목 | 제품 코드 수량 (줄 / 파일) | 대표 위치 및 비고 |
| --- | --- | --- |
| `WebGLRenderer` | **3곳** (3파일) | `world-real/map.js:45`, `world-3d.js:29`, `game-mode/src/scene.js:10` |
| `WebGLRenderTarget` | **21곳** (13파일) | `film.js`(MSAA `samples:4`+`DepthTexture`), `cards/shoot.js`(MRT `count:3`), `static-cache.js`, `vegetation.js`, `ads/id-pass.js`, `battle/gun-camera.js`, `battle/shadow.js`, `sky.js` 등 |
| `ShaderMaterial` | **39 생성** (32파일) | 제품 32개 + 치트 프로파일러 7개 (`RawShaderMaterial` 0곳) |
| `onBeforeCompile` + `patchMaterial` | **103회** (**65파일**) | 직접 할당 54파일 + `lod.js` `patchMaterial()` 래퍼 11파일 |
| `customProgramCacheKey` | **86회** (48파일) | 프로그램 중복 제거 외에 런타임 머티리얼 메타데이터(`includes('|battle-cover')` 등)로도 사용 |
| 전역 `THREE.ShaderChunk` 변조 | **8파일** | `atmosphere.js`, `shadow-filter.js`, `cut-away.js`, `frame-values.js`, `surface-light.js`, `battle/three.js`, `game-mode/src/compat/three.js`, `cheat/gate/shadow-reads.js` |
| WebGL2 `getContext` 직접 호출 | **25곳** (19파일) | `webgl-resources.js`, `depth-target.js`, `frame-values.js`, `part-spans.js`, `sky.js`, `far-boxes.js`, `tile-world.js`, `battle/*` 등 |
| `renderer.renderBufferDirect` 몽키패치 | **11파일** | `frame-values.js`, `part-spans.js` + 치트 게이트 9파일 |
| `renderer.shadowMap.render` 몽키패치 | **7파일** | `battle/shadow.js`, `battle/unit-warm.js`, `world-real/shadow-steps.js`, `water-mirror.js`, 치트 3파일 (+ `shadow-append.js` 직접 호출) |
| `readRenderTargetPixels` (동기) | **1곳** | `world-real/vegetation.js:149` (나무 아틀라스 ASTC 패킹) |
| `KTX2Loader` / `EffectComposer` | **0곳** | 자체 ASTC 4×4·ETC·BC1 인코더(`CompressedTexture`) 및 자체 `film.js` HDR 파이프라인(`FullScreenQuad` 4파일) 사용 |

### 2.3 WebGPU에 1:1 대응이 없는 WebGL2·Three 내부 최적화 7종
1. **빌드타임 Three.js 소스 패치** (`game-map/vite.config.js:176`, `tools/three-frame-cost.mjs`, `three-colour-programs.mjs`, `three-depth-programs.mjs`): `WebGLRenderer`/`WebGLAttributes`/`WebGLBindingStates`/`WebGLPrograms` 텍스트 치환(2-슬롯 VAO 캐시, `gpuData`, 프로그램 합치기).
2. **전역 공유 UBO 링** (`world-real/frame-values.js:47-175`): `gl.shaderSource`로 모든 GLSL300 셰이더에 `#define FRAME_VALUES` 주입 + 24개 WebGL2 `UNIFORM_BUFFER` 링 바인딩.
3. **동기 GPU→CPU 버퍼 복원** (`game-map/src/gpu-arrays.js:1-140`): 업로드 직후 CPU TypedArray를 비워 모바일 RAM을 아끼고, 건물 붕괴 절단 시 `gl.getBufferSubData`/`copyBufferSubData`로 동기 복원. WebGPU `mapAsync()`는 비동기 전용이라 동일 프레임 절단 불가.
4. **Raw FBO 깊이 전용 & 부분 Blit** (`world-real/depth-target.js:9-45`, `shadow-steps.js:32`): `gl.blitFramebuffer(DEPTH_BUFFER_BIT)`로 `1024²` 사분면을 `2048²` 그림자 텍스처에 복사. WebGPU는 부분 depth-aspect 복사 금지(전체 mip 복사만 허용).
5. **`WEBGL_multi_draw` + `gl_DrawID`** (`world-real/part-spans.js:785`, `battle/unit-draw-paint.js:67`, `battle/unit-draw-wrecks.js:23`): Three.js r187 `WebGPUBackend.js:2147-2176`은 스팬마다 개별 드로우를 발행해 서울 타일 4곳 실측 기준 **2콜 → 최대 214콜**로 폭증(재패킹 시 프레임당 1.8MB 인덱스 복사).
6. **모바일 250k 삼각형 중간 flush & 동기 펜스** (`webgl-resources.js:16-30` `shortPasses`, `flyover.js:170` `gl.fenceSync`, `sky.js:104` `gl.depthRange(1,1)`).
7. **커스텀 Node.js GLSL 테스트 컴파일러** (`verification/glsl/compile.mjs`): `ShaderMaterial` GLSL 문자열을 직접 파싱해 단위 검증하므로 TSL 전환 시 별도 검증 체계가 필요.

---

## 3. 질문별 심층 진단

### 3.1 그래픽 렌더러 모듈화가 가능한가?
- **10개 모듈 경계 규칙 준수 가능 여부: 예.**
  - `verification/map-structure/layers.mjs`와 `app-isolation.test.mjs:310-311`은 10개 모듈(`platform-ports`, `enemy-rules`, `map-core`, `ads`, `explore-core`, `explore-ui`, `enemy-assets`, `player-kit`, `battle-core`, `battle-ui`) 고정 목록을 강제한다.
  - 11번째 모듈을 만들지 않고 **`map-core` 소속 `base` 레이어**(예: `game-map/src/render/backend-port.js`를 `layers.mjs` `files.base`에 등록)에 `RendererPort`와 `MaterialFactory`를 두면, `game-map/src/`(`draw`/`battle`/`screen`)와 `game-mode/src/`(`rules`, `base`만 임포트 가능) 양쪽 모두 경계 위반 0건으로 임포트할 수 있다.
- **실질적 난점 (왜 "단순 모듈화"로 안 끝나는가):**
  - 렌더러 객체 생성(3곳)을 감싸는 것은 쉽지만, 실제 결합의 95%는 **머티리얼·셰이더 합성 층**에 있다.
  - `world-real/lod.js`(`patchMaterial`), `stage-paint.js`, `material-mirror.js`, `occlusion.js`, `cover-split.js`, `draw-reach.js`, `piece-seat.js`, `season.js`, `thin-parts.js`, `detail-range/look.js`, `render/fade-paint.js` 11개 파일이 런타임에 기존 머티리얼의 `onBeforeCompile`을 **3~6겹 중첩 합성**하고 `customProgramCacheKey` 문자열을 메타데이터로 읽는다.
  - 따라서 진정한 백엔드 중립 모듈화를 하려면 **GLSL 문자열 치환 합성기를 TSL 조합형 노드 파이프라인(`colorNode`·`positionNode`·`alphaTestNode`·`outputNode`)으로 전면 재설계**해야 한다.

### 3.2 WebGPU 메인 + 미지원 기기 WebGL 폴백이 가능한가?
두 가지 아키텍처 중 하나를 골라야 하며, 각각 명확한 치명점이 있다.

| 구분 | 방식 A: `WebGPURenderer` 단일화 + 내장 `WebGLBackend` 폴백 | 방식 B: `RendererPort` 뒤에서 `WebGPURenderer`(TSL) + 기존 `WebGLRenderer`(GLSL) 병행 |
| --- | --- | --- |
| **셰이더 코드베이스** | TSL 단일 코드 (WGSL + GLSL 자동 생성) | **GLSL + TSL 이중 유지 (~100개 셰이더 2벌)** |
| **폴백 기기 성능·메모리** | **매우 불리**: 기존 WebGL2 핵심 최적화(`three-frame-cost`, `frame-values` UBO, `gpu-arrays`, `WEBGL_multi_draw`, `shortPasses`, `RGB565`) 전부 상실 + 번들 ~3배 증가(184KB → 550~650KB gzip) | **기존 WebGL2 성능·메모리 100% 보존** (`three/webgpu`·`three/tsl` 동적 임포트 시 초기 WebGL 번들 +0KB) |
| **iOS 앱(`tauri://`) 현실 위험** | `MinimumOSVersion: 17.0` 기준 **iOS 17~18 전체가 폴백 대상**. 또한 iOS 26+에서도 `WKURLSchemeHandler`(`tauri://localhost`)는 `isSecureContext`가 `false`면 `navigator.gpu === undefined`가 되어 **전 기기 폴백 가능성 존재** | iOS 17~18·Galaxy·비보안 스킴은 기존 최적 WebGL2 유지, 확인된 WebGPU 기기만 전환 가능 |
| **유지보수 비용** | 초기 대공사(~122h+), 이후 단일 셰이더 | 초기 대공사 + **이후 모든 그래픽 수정·버그픽스 비용 2배** |

> **iOS `WKWebView` / `tauri://localhost` 보안 컨텍스트 핵심 점검 항목:**
> W3C WebGPU 명세상 `navigator.gpu`는 `[SecureContext]` 전용이다. 현재 `tauri/patches/tauri-runtime-wry/`에는 `_registerURLSchemeAsSecure:` 등록이 없다. `ios/host/start.js:60`과 `desktop/tauri/probe/common.js:98-99`에 이미 `isSecureContext`와 `navigator.gpu` 프로브가 있으므로, **실기기 iPhone Air/iPad(`Seoul Breach Dev`)에서 두 값이 `true`인지 확인하는 것이 모든 WebGPU 논의의 최우선 선행 조건**이다.

### 3.3 프레임 상승이 실제로 나올 것인가?
저장소에 축적된 실기기 프로파일링(`FRAME-HANDOVER-20261228.md`, `HISTORY-RENDERING-STRATEGY-20261230.md`, `RENDERING-STRATEGY-CANON.md:37-62`) 기준으로 플랫폼별 기대 효과를 냉정하게 계산했다.

| 플랫폼 | 현재 실측 병목 | WebGPU 전환 시 이론 이득 | WebGPU 전환 시 역효과(손실) 요인 | 종합 프레임 전망 |
| --- | --- | --- | --- | --- |
| **iPhone Air (iOS 26+ `WKWebView`/Safari)** | 발열 `serious` 시 3단 직렬화(동시 실행률 6%): 메인 ~20ms + `prepareForDisplay` WebGL 동기 대기 **8.4ms** + GPU 프로세스 11.9~17ms + GPU 12~18ms. 2026-12-31 실측 최악 구간 36.7ms(27.2fps), Step 4h 이후 일반 전투 41~43fps / 극한 스트레스 28.2fps. | ANGLE/WebGL2 변환층 제거 및 `prepareForDisplay` 대기 축소 시 이론상 **-3~7ms** 여지 | ① `WEBGL_multi_draw` 미지원(스팬 드로우콜 폭증) ② `shortPasses` 250k flush 소실(WebGL에서 끄면 **+8.73ms 악화** 실측) ③ `RGB565` 부재(**+75.5MB**) + `gpu-arrays` 동기 복원 불가 → WebKit Jetsam·발열 압박 증가 ④ `three/webgpu`+`tsl` 파싱/메모리 증가(+450~650KB gzip) | **순이득 미검증(±0 ~ +15%, 악화 가능성 공존)**. 실기기 스파이크 없이 40fps 방어 보장 불가. |
| **iPhone / iPad (iOS 17~18)** | WebGPU 기본 비활성 | **0%** (WebGL2 폴백) | 방식 A 채택 시 기존 WebGL2 최적화 상실로 **프레임 하락·메모리 증가** | **변화 없음(방식 B) 또는 하락(방식 A)** |
| **Mac M4 Pro** | 메인 스레드 JS(16.6~21.8ms) 병목, GPU는 이미 8.5ms | **미미 (+1~3ms)** (LQM 비교 실측: CPU 1.2→0.9ms, GPU 10.3→10.0ms) | 셰이더 전환 공수 대비 체감 없음 | **체감 이득 거의 없음** |
| **Galaxy S25 FE (Chrome)** | WebGL 드로우콜 제출 40% + 드라이버 18%(합 58%, 15.7ms) — 이론상 최대 수혜 대상 | WebGPU 활성화 시 이론상 가장 큼 | **삼성 Xclipse 940이 Chromium WebGPU 블록리스트**(`webgpu_blocklist_impl.cc#164`)라 정작 WebGL2 폴백 | **현재 환경에서는 0% (폴백)** |
| **Windows/Desktop Chrome·Edge** | 이미 60fps 영역 | CPU 여유 소폭 증가 | Edge 호환 모드 깊이·블렌딩 차이 검증 필요 | **이미 60fps라 실익 작음** |

### 3.4 시각적 3D 요소 개악이 없을 것인가?
**그대로 이관하면 시각 개악 위험이 `Critical`이다.** `verification/regression/`의 픽셀 diff 기준을 맞추려면 아래 **7대 시각 위험 지점**을 전부 수동으로 1:1 검증·보정해야 한다.

| 위험 등급 | 대상 시스템 및 파일 | 구체적 시각 개악 원인 |
| --- | --- | --- |
| **Critical** | **전체 포스트프로세싱·톤매핑** (`world-real/film.js` 5패스, `atmosphere.js` `CustomToneMapping`) | 볼류메트릭 햇빛/안개 레이마칭(`sampler2DShadow`), 22-step SSR 수면 반사, 밉맵 블룸, 커스텀 FXAA, 4×4 Bayer 디더링, ACES 색보정이 전체 화면 톤을 결정. TSL 재구현 시 노출·안개·반사 왜곡 위험. |
| **Critical** | **한강·경안천 수면** (`world-real/water.js`, `water-shader.js`, `far-han.js`) | 685개 물 타일의 거품 슬롯 13,700개 중 **13,692개가 0-길이 퇴화 벡터** → WGSL에서 `0/0 NaN` 검은 픽셀 발생 위험. 또한 **10파일 18곳의 역방향 `smoothstep(a>b)`** 동작 차이. |
| **Critical** | **서울·광주 건물 외벽·야경 창문** (`facade-skin.js`, `facade-material.js`, `far-shaders.js`, `far-box-paint.js`) | `sampler2DArray` 12종 마감 + `textureGrad`/`dFdx`/`dFdy` + `fract(sin(...)*24634.63)` 해시 정밀도 차이로 WGSL에서 **65,536개 창문 셀 중 8,639개(13.2%)의 점등 패턴이 뒤바뀜** 실측 확인. |
| **Critical** | **6겹 중첩 컷어웨이·LOD 합성** (`lod.js`, `stage-paint.js`, `occlusion.js`, `cover-split.js`, `vegetation.js`, `render/fade-paint.js`) | 전투 중 전차를 가리는 건물 투명화 디더링, 3단계 건물 LOD 전환, 나무 바람·거리 전환이 `onBeforeCompile` 체인으로 엮여 있어 TSL 노드 조합 순서가 어긋나면 건물 깜빡임·컷어웨이 실패·TBDR early-Z 붕괴. |
| **High** | **포인트 스프라이트 3종** (`object-reflections.js`, `weather.js`, `foam-points.js`) | WebGPU `PointsNodeMaterial`은 **1px 고정**(`gl_PointSize > 1` 미지원). 인스턴스 쿼드로 재작성하지 않으면 건물 햇빛 반짝임, 벚꽃·낙엽·눈, 물거품이 전부 1픽셀 점으로 축소. |
| **High** | **전투 유닛·임포스터 카드·파괴** (`render/merge.js`, `battle/unit-draw-paint.js`, `unit-shades.js`, `cut-batch.js`, `cards/shoot.js` MRT 3타겟, `cards/paint.js`, `game-mode/src/compat/three.js`) | `gl_DrawID` 대체, `RGBAIntegerFormat` `ShortType` `texelFetch` 포즈 테이블, r128 필터링 후 sRGB 디코딩·diffuse 공식, MRT 3타겟 임포스터 재조명 미일치 시 전차·적 유닛·폭발·원거리 기체 명암 및 실루엣 개악. |
| **High** | **지형 젖음·그림자·오버뷰 캐시** (`terrain-shader.js`, `shadow-filter.js`, `static-cache.js`, `ads/face-paint.js`) | 3×3 4-tap B-spline PCF 그림자 필터, `gl_FragDepth` 정적 캐시 복원, 도로 물웅덩이·LED 전광판 `fwidth` 안티앨리어싱 차이로 그림자 자글거림·도로 반사 깨짐 위험. |

---

## 4. 번들 크기 및 메모리 영향 (`three@0.187.0` 실측)

- 현재 `public/game-map/assets/`의 Three.js 청크 합계: `three.core` (97.5 KB gzip) + `three.module` (86.4 KB gzip) = **183.9 KB gzip** (731.7 KB raw).
- `node_modules/three/package.json:24`에 `"sideEffects": ["./src/nodes/**/*"]`가 선언돼 있어 Vite/Rollup 트리 셰이킹이 크게 제한된다.
- **방식 A (`WebGPURenderer` 단일화)**: **~550~650 KB gzip** (+370~470 KB gzip, **약 3배 증가**) + `RGB565` 부재 시 플랜 텍스처 메모리 **75.50 MB → 150.99 MB (+75.50 MB)**, `gpu-arrays` 동기 리드백 불가 시 건물 지오메트리 CPU 사본 유지 메모리 추가 증가.
- **방식 B (동적 임포트 병행)**: WebGL 경로 초기 로드 증가 0 KB, WebGPU 기기 진입 시 비동기 청크 **+450~650 KB gzip** 추가(iOS 번들 용량 약 +2 MB 비압축).

---

## 5. 실행 권고안 (손실 최소화 단계별 게이트)

지금 당장 122시간+ 규모의 전면 WebGPU 이관에 착수하는 것은 **ROI가 매우 낮다**. 대신 아래 순서로 최소 비용 검증만 거친 뒤 판단하는 것이 합리적이다.

1. **0단계 — 실기기 WebGPU 가용성 확인 (1시간, 코드 변경 0)**
   - iPhone Air(`PaleMirror`)·iPad(`GrassPlate`)에 설치된 `Seoul Breach Dev`(`tauri://localhost`)에서 `isSecureContext`, `navigator.gpu`, `navigator.gpu.requestAdapter()` 반환값을 실측한다.
   - 만약 `tauri://localhost`에서 `isSecureContext === false` 또는 `navigator.gpu === undefined`라면, iOS 앱에서는 WebGPU 전환 자체가 전제 불성립이므로 즉시 종료한다.
2. **1단계 — 선행 저비용 정화 (WebGL2에서도 즉시 이득, 1~2일)**
   - 10파일 18곳의 역방향 `smoothstep(a>b)` 정규화, `water-shader.js`의 0-길이 거품 슬롯 가드, `battle/scene.js:51`의 덕타이핑 `scene.fog` 정리 등 WebGL2/WebGPU 공용 안전성 버그만 먼저 정리한다.
   - 필요 시 `map-core`/`base`에 `RendererCapabilities` 얇은 읽기 어댑터(`getMaxAnisotropy`, `info` 추상화)만 우선 도입한다.
3. **2단계 — 단일 장면 스파이크 검증 (0단계 통과 시에만, 2~3일)**
   - 을지로 3D 지도 + `film.js` 핵심 패스 + 건물 `facade-skin` 1종만 `WebGPURenderer`+TSL로 격리 스파이크를 만들어 iPhone Air 실기기 Metal System Trace로 실측한다.
   - **진행 통과 기준**: ① 실기기 발열 `serious` 상태에서 기존 WebGL2 대비 **프레임 시간 -8ms 이상 순단축**, ② `WebContent`+`GPU` 합산 피크 메모리 **+50 MiB 이내**, ③ `verification/regression/` 픽셀 diff 통과. 하나라도 미달하면 WebGL2 유지로 확정한다.
