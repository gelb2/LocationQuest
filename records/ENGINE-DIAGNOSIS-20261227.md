# LocationQuest 엔진 진단

[기록](../CANONICAL.md#문서-등급) · 2026-12-27 · [PRD](../PRD.md#서비스-방향) · [3D 지도 렌더링 전략 정본](../design/RENDERING-STRATEGY-CANON.md) · [그래픽 렌더링 정본](../design/GRAPHICS-RENDERING-CANON.md)

1. **WebGPU의 전 플랫폼 최저 45프레임 판정은 ‘아니오’입니다.** [일부 갤럭시는 지원에 제한](https://chromium.googlesource.com/chromium/src/gpu/%2B/HEAD/config/webgpu_blocklist_impl.cc#164)이 있고, 지원 기기에서도 같은 화질로 느린 5%의 경계와 최장 표시 간격이 모두 22.22ms 이내라는 실측이 없습니다.
2. **지금 WebGPU로 전면 전환할 당위성은 20%**입니다. 실측 0점, 줄일 수 있는 비용 5점, 지원 범위 10점, 화질 보존 5점, 일정 검증 0점을 더했습니다.
3. **유니티에 지도와 모형은 옮길 수 있지만**, 재질·빛·그림자·반사·후처리를 다시 만들어야 하므로 모든 장면이 원본과 같아진다고 장담할 수 없습니다.
4. **유니티 웹과 네이티브의 전 플랫폼 최저 45프레임 판정도 ‘아니오’입니다.** 웹에는 메모리와 스레드 제약이 있고, 네이티브는 발열 뒤 밀집 전투의 실측이 없습니다.
5. **최소·예상·최대 순으로 어림한 총기간**은 WebGPU 31.1·122.1·260.8시간, 유니티 웹 230.2·509.0·1,120.7시간, 유니티 네이티브 229.3·504.0·1,109.7시간, 유니티 두 판 모두 237.6·528.9·1,164.5시간입니다.
6. **Three.js·WebGL2를 유지하는 안을 권합니다.** 잔해가 쌓일 때 반복하는 건물 검색과 같은 화소에 검은 연기를 여러 번 그리는 비용부터 줄이고, 같은 화질로 60프레임을 목표로 최저 45프레임을 검증합니다.

[Claude 의견 (2026-12-28): 60프레임을 내는 유니티 설계와 가장 먼저 할 시험](#claude-의견-2026-12-28)

### 오늘 확인한 두 가지

- **40채씩 세 곳, 총 120채**를 v1.0.66과 v1.0.71에서 비교했다. 남은 벽 모양은 모두 같았다. **벽 재질은 116채, 바닥 파편의 재질은 98채**에서 달랐다. 이 차이만으로 속도 하락의 원인을 재질로 단정할 수 없다.
- **‘을지로’와 ‘청계천’은 둘 다 중구 삼일대로에서 출발했다.** 선택된 조각과 방향도 같다. 두 측정값의 차이로 하천 반사 비용을 계산할 수 없다.

### 전환부터 기기 검수까지 걸리는 시간

| 전환 범위 | 최소 | 예상 | 최대 |
| --- | ---: | ---: | ---: |
| WebGPU와 WebGL2 대체 경로 | 31.1시간 · 1.3일 | 122.1시간 · 5.1일 | 260.8시간 · 10.9일 |
| 유니티 웹만 | 230.2시간 · 9.6일 | 509.0시간 · 21.2일 | 1,120.7시간 · 46.7일 |
| 유니티 네이티브만 | 229.3시간 · 9.6일 | 504.0시간 · 21.0일 | 1,109.7시간 · 46.2일 |
| 유니티 웹과 네이티브 모두 | 237.6시간 · 9.9일 | 528.9시간 · 22.0일 | 1,164.5시간 · 48.5일 |

과거 커밋 간격과 이전할 분량으로 어림했다. **하루 24시간 순차 진행** 기준이다. 유니티 공통 작업은 한 번만 셌다. [에이전트 작업·자동 재생·사람의 실기기 확인](#누가-얼마-동안-맡는가)을 더하고 심사 대기는 뺐다. 45프레임 달성을 약속하는 기간은 아니다.

## LocationQuest 엔진 진단 근거

[플랫폼별 판정](#플랫폼마다-45프레임을-지킬-수-있는가) · [두 버전 비교](#12월-27일의-두-판-비교에서-실제로-달라진-것) · [유니티로 옮길 범위](#시각-요소별로-어디까지-유니티로-옮길-수-있는가) · [WebGPU로 옮길 범위](#webgpu로-바꿀-때-다시-써야-할-부분) · [잔해와 연기](#잔해가-쌓인-곳과-검은-연기를-분리해-확인한-결과) · [단계별 시간](#단계별-시간과-담당) · [에이전트와 사람](#누가-얼마-동안-맡는가) · [전환 총기간](#전환-총기간) · [확인 범위](#읽은-범위와-확인하지-못한-것) · [출처](#출처)

## 플랫폼마다 45프레임을 지킬 수 있는가

2026년 12월 27일 한국 시각 기준이다. 운영 v1.0.71의 `11f85dedf`와 개발판 `730a65670`에서 두 소스 폴더와 서울 자료의 Git 트리가 각각 같다. 과제의 운영판 기록과 두 커밋을 기준으로 삼았다. 다른 담당자의 미병합 작업은 제외했다.

**현재 판정은 모든 행에서 ‘아니오’다.** 같은 화질과 전투를 유지한 채 실제 표시 간격의 95백분위와 최댓값이 모두 22.22ms 이내였다는 기기별 기록이 없다. 장치가 아예 열리지 않는 경우도 있다.

**‘넘으면’은 표의 가장 큰 걸림돌을 해결한 뒤의 전망**이다. 걸림돌의 순위와 전망은 기존 측정과 코드에 근거한 추정이다. ‘가능’은 지정한 기종에서 남은 제약 중 45프레임을 원천적으로 막는 조건을 찾지 못했다는 뜻이다. ‘기기 나름’은 같은 플랫폼 안에서도 칩·메모리·화면 크기에 따라 갈린다는 뜻이다. ‘불가능’은 걸림돌을 넘고도 하한을 막는 고정된 제약이 남을 때만 쓴다. 그 조건이 확인된 행은 없다. 예를 들어 현재 WebGPU가 차단된 기기에서 WebGPU만으로 실행하는 것은 불가능하다. 차단이 풀린 뒤의 성능은 기기마다 다르다.

아래 표는 현행 해상도와 효과를 유지하고 모바일 네이티브는 [기본 30프레임 설정](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Application-targetFrameRate.html)을 60으로 바꾼 조건이다. 아이폰 에어와 아이패드 에어 M2의 사파리는 각 기종만 판정했다. 아이폰 앱과 아이패드 앱은 각 기기군 전체로 판정했다.

### WebGPU로 바꾼 웹과 현재 방식의 앱

| 플랫폼 | 현재 보장 | 가장 큰 걸림돌 한 가지 | 넘으면 | 판단 근거 |
| --- | --- | --- | --- | --- |
| 아이패드 에어 M2 사파리 | 아니오 | 잔해가 쌓인 뒤 반복하는 건물 검색 | **가능** | 사용자가 본 35프레임 구간은 한 장에 약 6.35ms를 줄여야 한다. 같은 전투 상태에서 건물 검색량을 줄인 시험이 있지만 M2에서 절약한 시간은 재지 않았다. |
| 아이폰 에어 사파리 | 아니오 | 기기가 뜨거워진 뒤의 처리 속도 저하 | **가능** | 기존 실기록에 10초 간격 표본으로 26~34프레임이 있다. 짧은 시험과 열이 오른 뒤의 순위가 바뀌었다. |
| 갤럭시 크롬 | 아니오 | 그래픽 칩별 WebGPU 차단 | **기기 나름** | [S25 FE의 Xclipse 940](https://github.com/gelb2/LocationQuest/blob/11f85dedf/records/BILLBOARD-ADS-INTEGRATION-20261212.md#L167)처럼 [크로미엄의 제한](https://chromium.googlesource.com/chromium/src/gpu/%2B/HEAD/config/webgpu_blocklist_impl.cc#164)을 확인할 칩이 있다. 장치가 열려도 모델별 성능 차이가 남는다. |
| 맥 사파리 | 아니오 | 조각 교체 때 한꺼번에 들어오는 자료 전송 | **기기 나름** | 기존 창 없는 WebKit의 전투 95백분위가 23ms였다. 사파리 26에서 조각이 바뀔 때 실제로 얼마나 걸리는지는 확인하지 못했다. |
| 맥 크롬 | 아니오 | 도형을 나눠 보낼 때 늘어나는 명령 수 | **기기 나름** | 같은 도형 범위에서 두 번과 최대 214번이 갈렸다. M4 Pro의 이전 GPU 중앙값 10.6ms로 다른 맥의 긴 장을 판단할 수 없다. |
| 윈도 크롬 | 아니오 | 내장 그래픽에서 큰 화면을 채우는 비용 | **기기 나름** | Direct3D 12를 써도 원래 해상도에서 외벽·반사·연기를 그려야 한다. 대상 윈도의 최저 그래픽 사양이 없다. |
| 윈도 엣지 | 아니오 | 호환 모드에서 필요한 그림 형식 지원 | **기기 나름** | [엣지 146의 호환 모드](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/146)에서 깊이와 색 합성이 원본과 같은지, 장치별로 가속되는지 확인해야 한다. |
| 맥 앱(WKWebView) | 아니오 | 앱 주소에서 WKWebView의 그래픽 장치 생성 | **기기 나름** | 앱 안에서 장치가 열려도 맥 종류와 출력 크기에 따라 남은 처리 시간이 다르다. |
| 윈도 앱(WebView2) | 아니오 | 설치된 WebView2의 그래픽 가속 | **기기 나름** | 실제 런타임과 그래픽 드라이버 조합별로 전투를 오래 돌린 기록이 없다. |
| 아이폰 앱 | 아니오 | WKWebView가 복귀할 때 메모리가 겹치는 현상 | **기기 나름** | 사파리에서 앞 지도가 남은 채 다음 지도를 열다 탭이 닫혔다. 앱의 복귀 동작과 발열은 기종별로 확인해야 한다. |
| 아이패드 앱 | 아니오 | 큰 화면에서 연기가 겹쳐 칠해지는 면적 | **기기 나름** | 같은 효과의 투영 면적이 거리에 따라 크게 달라졌다. 앱 대상에는 M2 외 기기도 들어간다. |

### 유니티 웹 빌드를 브라우저에서 실행할 때

| 플랫폼 | 현재 보장 | 가장 큰 걸림돌 한 가지 | 넘으면 | 판단 근거 |
| --- | --- | --- | --- | --- |
| 아이패드 에어 M2 사파리 | 아니오 | 한 C# 스레드에 몰리는 조각 조립 | **가능** | 조각이 바뀔 때 전투 계산과 도형 생성이 겹친다. 현재의 분할 처리를 유지하고 장마다 일할 양을 제한하는 조건이다. |
| 아이폰 에어 사파리 | 아니오 | 장면 교체 순간의 웹 메모리 최고치 | **가능** | [기존 사파리에서 1,975~1,983MB에 탭 종료](https://github.com/gelb2/LocationQuest/blob/11f85dedf/TROUBLESHOOTING.md#L55)가 있었다. 자료를 나눠 받고 앞 장면을 먼저 해제한 웹판에서 발열 뒤 속도도 따로 봐야 한다. |
| 갤럭시 크롬 | 아니오 | 장시간 실행할 때의 발열 | **기기 나름** | WebGL2로 실행해도 연기·반투명 재질의 연산은 남는다. 갤럭시 세대와 그래픽 칩에 따라 열이 오른 뒤의 속도가 다르다. |
| 맥 사파리 | 아니오 | 장 끝에 몰리는 메모리 수거 | **기기 나름** | [유니티 웹의 수거 시점](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-memory.html)이 정해져 있다. 큰 조각을 함께 버리는 순간의 간격을 확인해야 한다. |
| 맥 크롬 | 아니오 | 주 스레드의 전투 계산과 화면 제출 경합 | **기기 나름** | 맥 크롬의 과거 GPU 중앙값에는 웹판에서 C#이 전투를 진행한 시간이 없다. 맥의 세대에 따라 CPU 여유가 다르다. |
| 윈도 크롬 | 아니오 | 내장 그래픽의 메모리 대역폭 | **기기 나름** | 지도·그림자·반사·고명암 색을 같은 해상도로 처리하는 데 필요한 여유가 칩마다 다르다. 최저 사양이 정해지지 않았다. |
| 윈도 엣지 | 아니오 | 브라우저의 그래픽 가속 여부 | **기기 나름** | 웹 빌드 실행 조건을 갖춰도 실제 가속 경로가 달라진다. 엣지에서 드라이버별로 같은 장면을 비교한 기록이 없다. |

### 앱 안의 웹뷰에 유니티 웹 빌드를 넣을 때

| 플랫폼 | 현재 보장 | 가장 큰 걸림돌 한 가지 | 넘으면 | 판단 근거 |
| --- | --- | --- | --- | --- |
| 맥 앱(WKWebView) | 아니오 | WKWebView에서 연속된 힙 공간 확보 | **기기 나름** | 브라우저와 유니티가 동시에 잡는 공간이 남는다. 설치된 맥의 메모리와 웹뷰 버전이 다르다. |
| 윈도 앱(WebView2) | 아니오 | WebView2의 WebGL2 가속 경로 | **기기 나름** | 타우리 앱의 설치만으로 유니티 웹판의 실행이나 가속을 확인할 수 없다. 윈도 기종과 드라이버에 따라 다르다. |
| 아이폰 앱 | 아니오 | 화면 전환 중 웹 프로세스 종료 | **기기 나름** | 장면과 웹 자료가 동시에 남는 순간을 줄여도 아이폰별 메모리와 발열 차이가 남는다. |
| 아이패드 앱 | 아니오 | 조각을 바꿀 때 겹치는 도형 사본 | **기기 나름** | 합쳐 놓은 도형과 붕괴용 자료를 함께 보관한다. 사본을 줄인 뒤에도 화면 크기와 칩별 여유가 다르다. |

### 유니티 네이티브 앱

| 플랫폼 | 현재 보장 | 가장 큰 걸림돌 한 가지 | 넘으면 | 판단 근거 |
| --- | --- | --- | --- | --- |
| 맥 앱 | 아니오 | 높은 출력 해상도에서의 GPU 처리량 | **기기 나름** | Metal에 직접 제출해도 반사·그림자 비용은 남는다. 지원할 가장 느린 맥과 화면 크기를 정하지 않았다. |
| 윈도 앱 | 아니오 | 최저 사양 그래픽 칩의 처리량 | **기기 나름** | Direct3D나 Vulkan으로 바꿔도 장치별 대역폭 차이가 남는다. 가장 느린 지원 기기의 기준이 없다. |
| 아이폰 앱 | 아니오 | 발열 뒤의 지속 성능 | **기기 나름** | 웹 탭의 메모리 제약을 벗어나도 연기가 겹친 장면의 비용은 남는다. 아이폰 에어 한 기종의 결과를 전체에 적용할 수 없다. |
| 아이패드 앱 | 아니오 | 큰 화면에서 동시 붕괴를 그리는 시간 | **기기 나름** | 모형 분리와 그림자 갱신이 한 장에 겹친다. M2 기준의 결과도 다른 세대에 그대로 적용할 수 없다. |

같은 기기·빌드라면 같은 판정이다. 화면 준비 시간과 플레이 속도는 따로 잰다. 이번 질문은 셰이더를 엮은 장과 뒤 30장도 포함한다.

### 지원 조건과 열어 볼 곳

- 사파리 26의 WebGPU는 애플의 Metal 위에서 동작한다. [WebKit 발표](https://webkit.org/blog/17333/)는 새 사이트에 이를 권한다. 크롬의 첫 지원 범위는 [113의 맥·Direct3D 12 윈도](https://developer.chrome.com/blog/webgpu-release)와 [121의 Android 12 이상 Qualcomm·Arm](https://developer.chrome.com/blog/new-in-webgpu-121)이었다. 이후 [크롬 146](https://developer.chrome.com/release-notes/146)과 [엣지 146](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/146)의 호환 모드가 일부 구형 장치까지 넓혔다. [삼성 칩 허용을 되돌린 변경](https://chromium.googlesource.com/chromium/src/%2B/8f1daba98a6edf8bd87f3a8cedf956381cfb7223)은 2026-08-14이다. 소스의 제한과 S25 FE 양산 브라우저에서 직접 받은 장치 응답은 구분한다. 이 기기에서 WebGL이 Vulkan을 썼다는 로그로 WebGPU 지원을 판정할 수 없다.
- [타우리의 웹뷰](https://v2.tauri.app/reference/webview-versions/)는 맥에서 운영체제의 WKWebView, 윈도에서 [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/index)를 사용한다. 각 설치판에서 실제로 여는 주소의 보안 연결 여부, `navigator.gpu`, `requestAdapter()`의 빈 응답, `requestDevice()` 성공, 선택된 백엔드, 그림 크기 한도, 압축 무늬와 깊이·반투명 색 지원을 순서대로 본다. 잠금·복귀 뒤 [장치 상실](https://www.w3.org/TR/webgpu/#device-loss) 시 재생성과 저장 복구도 포함한다. [브라우저의 가속·드라이버 제한](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips)이 있어 객체가 보인다는 사실만으로 충분하지 않다.
- 설치된 유니티 **6000.3.20f1**의 [웹 브라우저 조건](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-browsercompatibility.html)은 데스크톱에서 WebGL2·HTML5·64비트 WebAssembly 지원 브라우저, 모바일에서 iOS 사파리 15 이상과 안드로이드 크롬 58 이상이다. [6.3 사양표](https://docs.unity3d.com/6000.3/Documentation/Manual/system-requirements.html)는 메모리 한도가 높은 iOS 사파리 18.2 이상을 권한다. [유니티 웹의 WebGPU](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/develop/graphics/web-gpu/limitations)는 실험 단계이며 동기식 그래픽 자료 읽기를 지원하지 않는다. [설치판 변경 기록](https://unity.com/releases/editor/whats-new/6000.3.20f1)에는 일부 모바일에서 32비트 실수 색 합성 기능이 없을 때 생기는 오류를 고친 내역이 있다.
- 유니티 네이티브 실행의 문서상 최소 조건은 iOS·iPadOS 15 이상, A8 이상과 Metal, 맥 Monterey 12 이상과 Metal, 윈도 10 21H1 이상과 DirectX 10·11·12 또는 Vulkan 지원 그래픽 장치다. 이 목록은 엔진 실행 조건이다. [모바일 화면 설정](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Application-targetFrameRate.html)의 기본 `-1`은 30장이다. 목표값이 실제 주사율을 고르게 나누지 못하면 더 낮은 약수로 잡히므로 45를 지정하면 60Hz에서는 30, 120Hz에서는 40이 된다. 60을 요청하고 실제 표시 주기를 본다.

### 유니티 웹에서 먼저 부딪칠 메모리와 한 장의 작업량

| 기준 | 기존 기기 기록·공식 문서 | 코드와 수치에서 읽을 수 있는 것 | 이전 때 지킬 조건 |
| --- | --- | --- | --- |
| 아이폰 에어에서 다시 열기 | [12월 23일 사파리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/TROUBLESHOOTING.md#L55)에서 앞 지도가 남은 채 다음 지도를 열면 3회 모두 1,975~1,983MB에서 탭이 닫혔다. 새 프로세스에서 연 비교는 최고 1,684MB였다. | 같은 날 운영 v1.0.44의 첫 열기·다시 열기는 1,769·1,841MB였다. 이 수치는 해당 기기의 특정 장면 기록이다. | 앞 화면·새 화면·그래픽 프로세스를 따로 보고 복귀 순간의 최고치를 확인한다. 아이패드나 모든 사파리의 종료 한계로 옮겨 쓰지 않는다. |
| 아이패드 에어 M2 | [정본의 설계 상한](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L453)은 전투 1.7GB, 모드 전환 2.2GB다. [아이폰 조건의 지도 목표](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L447)는 탭 750MB다. | 제품은 둘레를 나눠 읽고 이미 올린 배열을 놓는다. [수거 감시 설명](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L461)의 전투 15초와 [터치 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L298)의 4초도 다르다. | 각 목표·실행 조건·실측을 갈라 본다. 큰 조각이 교체될 때 이전 도형과 새 도형, 파괴용 사본과 임시 배열이 겹치는 길이를 잰다. |
| 유니티 웹의 메모리 | [유니티 6.3 메모리 문서](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-memory.html)에서 한 덩어리인 힙은 설정에 따라 4GB까지 자란다. 브라우저가 연속 공간을 내주지 못하면 실패한다. | 설치 때 한꺼번에 담은 `.data`는 풀린 뒤에도 브라우저의 가상 파일 시스템에 남는다. 관리 객체의 수거는 실행 중인 C# 코드가 없는 장 끝에 한다. | 4GB를 기기 여유로 잡지 않는다. 처음 여는 자료를 작게 하고 조각·모형을 따로 받아 쓰고 버리는 묶음으로 둔다. 큰 조각의 복원·도형 만들기·전송도 여러 장에 나눈다. |
| 유니티 웹의 작업 분산 | [6.3 기술 제약](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-technical-overview.html)에서 C#은 한 스레드에서 돈다. C/C++용 다중 스레드는 별도 설정과 출처 격리가 필요하다. | [현재 지도 응답](https://github.com/gelb2/LocationQuest/blob/11f85dedf/cloudflare/worker.mjs#L106)은 [앞 창과의 연결 정책](https://github.com/gelb2/LocationQuest/blob/11f85dedf/cloudflare/fresh-page.mjs#L4)을 `same-origin`과 `same-origin-allow-popups`로 바꿔 보낸다. 문서의 `same-origin` 고정과 포함 자원의 `require-corp` 조건을 그대로 갖추지 않았다. | 현재 작업 스레드를 자동으로 C#에 옮긴다고 계산하지 않는다. 자료 처리와 통신을 분리했다면 외부 자원 허용과 사파리의 새 프로세스·복구 동작을 함께 확인한다. |

유니티 네이티브에서는 웹 탭이 닫히는 조건을 피하고 작업 스레드에 도형 계산을 넘길 여지가 있다. 그래도 남겨 둔 도형·그래픽 메모리와 기기 발열은 사라지지 않는다. 특히 전투 중 개별 건물을 잘라 쓸 자료와 멀어진 조각을 해제하는 순서를 함께 설계해야 한다.

### 35장과 45장 사이

| 구분 | 잰 값 또는 사용자 제보 | 수치로 계산한 값 | 판단·추정 |
| --- | --- | --- | --- |
| 아이패드 하락 | 사용자 제보 최저 초당 35장, 잔해 밀집지와 20mm 플랙 효과 | 1,000 ÷ 35 ≈ 28.57ms, 45장은 22.22ms, 60장은 16.67ms | 35가 계속되는 구간에서 45를 내려면 한 장에 6.35ms, 시간 기준 22.22%를 덜 써야 한다. 60까지는 11.90ms다. 제보만으로 95백분위나 최장 장은 알 수 없다. |
| 맥 M4 Pro 크롬 | v1.0.67 전투 창 1,180×820, 배율 2, GPU 중앙값 10.6ms, 삼각형 약 62만 | 현재 코드에 그 크기와 터치 조건을 넣으면 그림은 1,440×1,000이다. 같은 창이 데스크톱 등급이면 1,554×1,080이다. | 기기 등급·실제 버퍼·포함한 그리기 구간을 다시 기록해야 한다. GPU 중앙값의 역수로 표시 장수를 알 수 없다. |
| 맥의 창 없는 WebKit | [이전 전투 50초씩 두 번](https://github.com/gelb2/LocationQuest/blob/11f85dedf/TROUBLESHOOTING.md#L594) 1,920×1,080 배율 2, 95백분위 양쪽 모두 23ms, 최장 34·45 → 30·31ms | 고친 뒤에도 22.22ms보다 95백분위가 약 0.78ms, 최장이 7.78~8.78ms 길다. | 긴 멈춤을 줄여도 두 기준을 모두 통과한 것은 아니다. |
| 고정 주사율 화면 | 이 기기들의 실제 주사율·표시 시각은 이번에 재지 않았다. | 60Hz에서 한 번 놓치면 33.33ms, 120Hz에서 세 주기면 25ms다. | 60Hz에서 매 장 22.22ms 이내로 보이려면 매번 16.67ms 주기를 지켜야 한다. 120Hz라면 최대 두 주기다. |

한 장을 만드는 중앙처리장치(CPU)와 그래픽처리장치(GPU)의 일은 겹친다. CPU 준비·명령 제출·동기 대기, GPU 각 그림, 화면 합성·표시 순서를 같은 장 번호로 맞춘다. 두 시간의 단순 합이나 한쪽의 최댓값만으로 표시 간격을 판정할 수 없다. [현재 초당 장수 표시](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/ui/frame-meter.js#L48)는 500ms 이상 모은 최근 두 구간에서 평균과 최장을 표시한다. 멈춤·탭 전환·그리지 않은 장 다음의 간격은 뺀다. [그림 수에는 별도 시점과 거울도 포함](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-frame-meter.test.js#L32)하므로 GPU 시간과 범위가 다르다. [그리는 순서](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/picture.js#L45)에서 전투용 GPU 계측은 물의 거울과 광고판 갱신 **뒤**에 시작하고 본 그림과 합성 **뒤**, 별도 시점과 광고판 노출 측정 **앞**에 끝난다. 합성 함수 안에서 그린 표식은 포함한다. 10.6ms를 낸 별도 대본이 같은 구간을 쟀는지는 미확인이다.

[검증판](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/cheat/gate/meter.js#L6)은 16,384장까지만 담는다. 초당 60장이면 4분 33초 분량이므로 장기 시험은 별도 기록이 필요하다. 그리기에 든 시간은 자바스크립트에서 함수를 부른 뒤 돌아올 때까지다. 메시지를 보낸 뒤 읽는 시간에는 대기도 섞인다. [95백분위와 최장 간격](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/cheat/judge.js#L44)을 남기지만 [기능 검사 통과](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/cheat/sweep.js#L220) 조건에 22.22ms 하한은 없다. [부하를 나누는 검사](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/cheat/breakdown.js#L15)에서는 [먼지·불꽃·검은 연기 등을 한꺼번에 숨기고](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/cheat/gate/hiding.js#L8) 평균을 비교한다. 이 값만으로 검은 연기 하나가 느린 장에 끼친 영향을 정할 수 없다.

### 지금 WebGPU 전면 전환을 택할 근거

20%는 **전면 교체를 지지하는 증거에 준 점수**다. 개인이 우선순위를 정한 평가이며 성공 확률이나 빨라지는 비율과 별개다. 전 기기 45장, 효과 유지, 당장 교체할 이유 순으로 배점을 정했다. 다섯 줄 안에서 각 조건을 충족하면 해당 점수를 전부 준다. 실기기 결과가 비어 있으면 해당 조건은 0점이다.

| 항목 | 배점 | 받은 점수 | 조건과 셈 |
| --- | ---: | ---: | --- |
| 같은 그림에서 실제 표시 간격 | 30 | 0 | 가장 느린 기기군의 95백분위 통과, 최장 장 통과, 뜨거울 때 두 조건 재현에 각 10점이다. 새 엔진의 동일 전투 자료가 없다. |
| 실제로 줄일 비용 | 20 | 5 | 과거 전투에서 명령 제출 비용 확인 5점이다. 지금 아이패드에서 그 비용이 가장 큼, 새 방식으로 필요한 시간 이상 절약, 현 방식의 같은 개선보다 유리함에 각 5점이 남는다. |
| 실행 범위 | 20 | 10 | 사파리 26 계열과 맥·윈도 최신 크롬·엣지의 지원 경로에 각각 5점이다. 대상 갤럭시 전부, 앱에 내장한 브라우저 전부의 경로는 각 0점이다. |
| 그림과 동작 보존 | 20 | 5 | Three.js의 셰이더 표현 방식인 TSL로 두 그래픽 방식에 공통으로 쓰는 길에 5점이다. 기존 재질 호환, 깊이·반사·가시성 처리의 호환, 같은 장면의 비교 통과는 각 0점이다. |
| 지금 감당할 비용 | 10 | 0 | 동일한 엔진 이전을 끝낸 실측 일정과 대체 경로까지 한 벌로 유지한 실적에 각 5점이다. 뒤의 일정은 다른 작업량에서 어림했다. |
| **합계** | **100** | **20** | **(0 + 5 + 10 + 5 + 0) ÷ 100 × 100 = 20%** |

크로미엄이 삼성 칩 제한을 풀고 모든 내장 화면에서 새 장치가 열려도 추가로 얻는 것은 10점이다. 전투를 같은 품질로 오래 돌린 결과가 더 큰 판단 근거다. 전면 전환은 앱을 포함한 모든 대상에서 하한을 넘고, 같은 그림을 유지한 기존 방식보다 긴 장이 실제로 줄 때 다시 판단한다.

### 기존 측정에서 남는 근거

| 조건과 출처 | 당시 잰 값 | 계산 | 이번 판단 |
| --- | --- | --- | --- |
| [갤럭시의 과거 전투](https://github.com/gelb2/LocationQuest/blob/11f85dedf/TROUBLESHOOTING.md#L458) | 27ms 중 440회 명령 제출 40%, 드라이버 18% | 두 몫이 겹치지 않고 다른 일은 고정이라 놓으면 27 × 0.58 = 15.66ms 중 4.78ms, 곧 30.5%를 덜 써야 22.22ms다. | WebGPU의 가장 강한 근거다. 현재 아이패드의 비중과 새 방식에서 절약할 비율이 비어 있다. |
| [갤럭시 S25 FE](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L236) | 그림자 그리기 요청 97.8→16회에서 22.9→24.0ms, 공용 값 올리기 1,802→731회에서 22.3→22.0ms. 가림 판정 개선은 정지 25.8→17.0ms지만 움직이면 초당 45.8·40.6→44.4·41.2장 | 그림자 요청은 처음의 16 ÷ 97.8 ≈ 16.4%지만 시간은 1.1ms 길어졌다. | 요청 횟수가 줄어도 실제로 칠하는 면·기기 온도·대기가 달라진다. 이미 되돌린 그림자 묶기와 부품 묶기를 다시 제안하지 않는다. |
| [아이폰 에어](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L329) | 전부 단색인 짧은 시험 32.6→18.7ms, 80초 시험 끝 50초는 단색 약 23장, 원래 25~29장. 땅의 불필요한 계산 생략 43.1→41.2ms | 후자는 중앙값끼리 1.9ms 차이, 같은 바퀴끼리 대조한 차이는 2.3ms | 단색 시험은 원인 분해에만 쓴다. 재료를 바꾼 직후 잠시 식어서 생긴 [큰 차이](https://github.com/gelb2/LocationQuest/blob/11f85dedf/TROUBLESHOOTING.md#L446)는 새 근거에서 제외했다. 화소 버림 명령 전체 삭제는 반복 시험에서 32.6→29.2ms였고 가림이 깨졌다. |
| [을지로의 한 장](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L270) | 12월 25일 맥 크롬 1,434×564, 정지 장면 111회 교차. CPU 5.60ms, GPU 7.43ms. 그리지 않을 때 차이는 건물 2.48, 지면 등 1.74, 전투 묶음 1.02, 유닛 0.88, 전체 그림자 0.07ms | 그림자 95% 구간은 −0.48~0.65ms, 그대로인 대조군은 −0.28~0.37ms | 먼저 측정할 순서를 고르는 자료다. 겹쳐 가린 면과 묶음이 달라져 각 차이를 더할 수 없다. 잔해 밀집지나 연기가 화면을 채우는 장면의 상한도 아니다. |
| [다른 서울 지도](https://github.com/gelb2/LocationQuest/blob/11f85dedf/records/LQM-ANALYSIS-20261219.md#L24) | 12월 19일 M4 Pro, 시점당 약 2.5초. WebGPU 첫 화면 CPU/GPU 0.9/10.0ms, 당시 이 지도 WebGL2 1.2/10.3ms. 전자는 반복 시 GPU 7.6ms | 1,600×1,000 대 2,240×1,696은 2.37배 차이다. 반복 차이 2.4ms가 지도 간 차이 0.3ms보다 크다. | 다른 지도는 183조각, 건물 223,450채 중 먼 입체 27,637채, 별도 그리기 코드에 전투가 없다. 같은 날 WebGL2도 복구했다. 44.9MB를 한 번에 올리던 이쪽의 옛 기록도 현재 3MB씩 나누는 경로와 구별한다. |

#### 정지 지도를 다시 그리는 조건

[정본의 재사용 설명](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L58)에는 지도를 위에서 보는 직교 카메라가 멈추면 색과 깊이를 보관하는 방식이 나온다. [실제 지도](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L222)에서 하늘이 보이면 [구형 도형](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/sky.js#L67)의 그리는 범위가 [Three.js 기본값 무한대](https://github.com/mrdoob/three.js/blob/r187/src/core/BufferGeometry.js#L188)다. [비교 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/static-cache.js#L81)는 이 값까지 더해서 나머지를 구한다. 결과가 수가 아닌 값(NaN)이어서 자신과도 같지 않다. 그래서 매번 장면이 바뀌었다고 판정한다.

별도 시험에서 실제 하늘과 비교 코드를 두고 0~10초에 1초 간격으로 호출했다. 기록에서 재사용 경로에 들어간 횟수는 기본 0/11, 똑같은 전체 색인 2,496개를 명시하면 9/11이었다. 이 중 2초와 7초에는 원본을 다시 그렸다. 다른 정지 도형 하나만 기본값이어도 0/11, 움직이는 묶음 안에만 있으면 9/11이다. 비교할 때만 유한한 값으로 구분하고 움직이는 물체·빛·글자 변경이 빠지지 않는지 살필 사안이다. [부분 그리기 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/part-spans.js#L518)도 무한대에 의존한다. 렌더러 호출만 센 시험이고 [원근 카메라](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/static-cache.js#L120)는 처음부터 제외되므로 전투장의 하락이나 절약 시간을 이 값으로 설명할 수 없다.

### 12월 27일의 두 판 비교에서 실제로 달라진 것

**40채를 무너뜨린 장면에서만 운영판의 GPU 시간이 두 번 모두 0.5ms 넘게 길었다.** 기존 대본이 v1.0.66과 v1.0.71이라고 기록한 로컬 두 판을 옛 판, 현 판, 현 판, 옛 판 순으로 잰 12월 27일 05시 기록이다. 운영 서버의 실행 파일과 이 두 폴더를 직접 맞추지는 않았다. 측정 방식은 맥 크롬의 프레임 제한과 수직 동기화를 끄고 멈춘 전투에서 화면 갱신 콜백을 GPU 질의로 감싼다. 기본 창은 1,180×820, 배율 2, 터치다.

| 대본상 조건 | 기존 측정의 방향별 GPU 중앙값을 평균한 값, v1.0.66 → 71 | 두 번의 짝별 차, 71 − 66 | 여섯 방향 중 하나씩 뺀 평균 차 | 판단 |
| --- | ---: | ---: | ---: | --- |
| 낮 14시 | 8.63 → 5.41ms | −5.73 · −0.72ms | −4.04~−0.75ms | 옛 판 0°의 두 중앙값이 36.08·4.43ms여서 차이가 커졌다. |
| 저녁 17시 20분 | 5.88 → 5.41ms | −0.47 · −0.47ms | −0.73~−0.15ms | 사전 기준 0.5ms 이내다. |
| 청계천으로 지정한 낮 | 6.70 → 6.02ms | +0.13 · −1.50ms | −0.98~−0.21ms | 회차별 부호가 다르다. 두 동네의 차이도 아니다. |
| 낮, 40채 파괴 뒤 | 5.58 → 7.14ms | **+0.71 · +2.42ms** | **+1.44~+1.85ms** | 0°·−120°·−60°에서 두 번 모두 0.5ms 넘게 늘었다. 120°·180°는 한 번씩 방향이 바뀌었다. |

첫 60개를 뺀 뒤 조건별 2판 × 2회 × 6방향, 총 96개의 중앙값이다. 느린 5%와 최장 장을 복원할 자료는 없다. 이 구간에 새로 연결한 셰이더는 0개였다. 40채 때 명령은 303→291회, 삼각형 환산은 66.0만→52.1만, 콜백 경과 시간은 3.65→3.92ms였다. 이 대본은 점이나 선을 그려도 개수를 3으로 나눈다. 삼각형만 정확히 세지는 않는다.

**‘을지로’와 ‘청계천’은 출발 지점이 같다.** 두 판 모두 [처음 여는 주소](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/explorer.js#L139)를 [가장 가까운 출발지](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/entry.js#L6) 1곳으로 바꿔 [배치한다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/field.js#L115). 두 태그의 실제 선택 함수에서 서울 33곳 중 중구 삼일대로, 조각 `-12_-1`, 같은 방향을 골랐다. 요청 좌표에서 각각 444.88m와 688.68m 떨어진 곳이다. 낮 사진과 청계천 이름으로 저장한 사진도 명동2가에서 을지로3가까지 0.7km를 가리킨다. 물이 그려진 면적과 반사 갱신 횟수 없이 이 차이를 하천 비용으로 쓸 수 없다.

40채 때는 참가 유닛 상태와 경과 시간이 다르다. 옛 판과 현 판의 작은 시점, 안내 문구와 연기도 일치하지 않는다. 40채와 0채를 뺀 값에 잔해 외의 차이가 섞인다. 버전 사이 두 소스 폴더에서 바뀐 경로만 823개다. 차이를 어느 변경 하나의 책임으로 정할 수 없다.

#### 같은 건물 120채에서 바뀐 것

남은 벽을 **건물별로 따로 그리기 시작한 시점이 v1.0.68이라는 초기 설명은 틀렸다.** 여섯 판 대조에서 v1.0.66의 `3e002e95a`도 `game-map/src/battle/ruin-rubble.js` 74~77행에서 벽을 따로 만들고 `cut.js` 328행의 개별 도형에 재질을 연결했다. v1.0.67도 같다. v1.0.68부터 [원래 집의 외벽 마감과 창·색을 남기고](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-rubble.js#L53), 1층이 트인 건물의 남은 벽을 없애고, [바닥에 떨어진 벽판](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-paint.js#L41)은 12가지 중 비슷한 재질을 고른다. [벽 자리 재분배](../game-map/src/battle/ruin-lay.js)도 생겼다. 이 세 파일과 절단 도형 파일은 v1.0.68~71에서 각각 같다. [벽의 대기 공간](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/cut.js#L288)은 이전과 같은 84칸이고 배열은 (64 × 900 + 20 × 4,200) × 12 = 1,699,200바이트 커졌다. 준비한 모든 절단 도형의 합은 65,841,600→67,540,800바이트다.

두 태그의 원래 함수를 따로 실행했다. 서울 지형·보정·건물은 v1.0.71로 고정했다. 각 길의 출발점에서 가까운 40채를 골라 붕괴가 끝난 잔해를 놓았다. 세 곳 모두 40채가 108m 안에 들었고 필로티는 없었다. [재질 구성](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/materials.js#L118)은 각 판의 12종과 창 번호들이 함께 쓰는 1종, 그림 무늬는 대역이다. 가까운 20채도 중간에 따로 집계했다. 아래는 40채씩의 결과다.

| 출발지 | 벽 도형과 바닥 파편 수, 두 판 공통 | 재질 변경 건물, 벽 · 바닥 벽판 | 벽 재질 수, 66 → 71 | 여섯 방향의 벽 도형 합, 두 판 공통 | 여섯 방향에서 보일 바닥 묶음 합, 66 → 71 | 벽 투영 면적의 평균, 화면 대비 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 중구 삼일대로 | 40 · 2,439 | 38 · 31 | 8 → 3 | 89 | 166 → 191 | 24.60% |
| 강남대로 | 40 · 2,590 | 40 · 35 | 8 → 1 | 89 | 159 → 200 | 21.69% |
| 홍대 양화로 | 40 · 2,034 | 38 · 32 | 9 → 3 | 84 | 184 → 188 | 22.67% |

120채 모두 벽의 위치·법선·무늬 좌표·가장자리 값과 바닥 파편 행렬이 같았다. 그림자 대상인 벽도 양쪽 각 120개였다. **달라진 것은 벽 116채, 바닥 벽판 98채의 재질 선택과 바닥 묶음이다.** 중구에서는 벽 꼭짓점 14,208개 중 13,776개가 새 마감 재질을 쓴다. 가로세로 비율 1.44, 세로 44도, 중심에서 34m, 높이 차 12m로 두고 6m 위를 보게 했다. 화면 경계를 잘라 중복을 허용해 더한 평균 24.60% 중 24.19%가 해당 재질이다. 깊이에 가린 면, 다른 건물과 움직이는 물체, 추가 시점, 그림자 갱신과 GPU 시간은 이 계산에서 알 수 없다.

이 사례의 중구에서는 한 재질을 한 번에 그릴 때 여섯 방향 합계 89개가 최소 9개까지 줄어들 여지가 있다. 그림자용과 본 그림용을 따로 선별하고, 가림 번호와 벽 소유자, 이미 밟아 없앤 부분도 유지해야 한다. **벽을 묶어도 새 마감을 칠할 면적은 같다.** 원래 마감 그대로 묶는 비교와 같은 도형에 두 재질을 각각 쓰는 원인 분리 시험을 나눈다. 기존 마감으로 되돌리는 안은 화질 기준에서 제외한다.

## 시각 요소별로 어디까지 유니티로 옮길 수 있는가

**같은 거리와 모형, 사건을 재구성할 재료는 있다.** 지도를 만드는 자바스크립트를 제작 도구로 계속 써서 원래 순서의 도형과 속성을 내보낸다. 이렇게 하면 서울을 다시 그리는 일을 줄인다. 유니티는 그 자료를 읽고, 가까이 갈 때 교체하고, 한 채씩 부수며 같은 빛으로 그리는 부분을 맡는다. 화질을 유지했다는 판정은 이 과정을 끝낸 뒤에만 가능하다.

| 요소 | 가져갈 자료와 계산 | 유니티에서 새로 만들 부분 | 원본과 달라지기 쉬운 지점 |
| --- | --- | --- | --- |
| [근경과 원경](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/far-ground.js#L97) | 지면 높이·수직면·5×5 조각 표시·건물 상자·창 비율·능선 | 실제 조각이 들어오는 순간까지 원경을 그리는 순서와 경계 가리기 | 고도와 조각 사이의 틈, [6km 밖 능선을 시선 위로 당기는 식](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/far-shaders.js#L216), 먼 상자와 파괴된 근경의 교체 |
| [보통 건물](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/facade-skin.js#L107) | 윤곽·안뜰·층·열 가지 지붕·외벽과 간판 설정 | 4m 단위 무늬, 재질 배열, 창 깊이 4·16cm와 그 뒤 방, 시선에 따른 커튼·블라인드, 젖음과 때 | 건물 번호와 면 순서, 밝은 벽의 결, 유리 안과 창틀의 어긋남, 원근 전환 때 켜진 창 |
| [명소와 한옥](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/models/mason.js#L37) | 삼각형·면 방향·정점 색·마감·나무 자리와 부품별 번호 | 먼 모형·가까운 모형·붕괴용 모형 선택, 교체에 맞춘 그림자와 충돌 갱신 | [숭례문의 붕괴용 도형](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/gate-ruin.js#L217)은 서 있는 도형과 별개다. [한옥의 170m 전환](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/hanok.js#L630)과 [시청의 휜 유리와 각진 유리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/jongno/buildings/city-hall.js#L92)도 대조한다. |
| [나무와 거리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/vegetation.js#L243) | 나무 종류·씨앗·자리, 보도·육교·주차 차량·전선 등 도형 | 늘 같은 자리의 반복 그리기, 바람·계절·적설·차량 이동, 쓰러질 때 정지 그림자로 넘기기 | 가는 선의 겉보기 굵기와 깜빡임, 눈과 그늘 경계, [경사진 필로티의 주차](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/pilotis.js#L55) |
| [빛과 그림자](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/lighting.js#L25) | 날짜·위치·시각, 하늘색과 조명 계수, 정지·이동 분류 | 하늘 반사, 점광 감쇠, 전용 깊이 그림과 가장자리 여과, 건물 가림과 빛이 통하는 부분 | 해가 움직이거나 건물이 무너질 때 그림자 교체 시점과 어둡기, 낮과 밤의 노출 |
| [강·하천](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/water-mirror.js#L32)과 [젖은 길](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L90) | 물 높이·다리·강의 깊이 그림·물결 수식 | 수면은 별도 카메라와 절단면, 길은 본 그림의 깊이에서 반사 위치를 찾기 | 하늘에서 지상으로 내려올 때와 물가, 반사가 화면 밖으로 나가는 위치, 잔물결·다리 밑 그림자 |
| [공기와 마지막 색](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L309) | 안개 밀도, 지면을 따라가는 높이, 햇빛·빛 번짐·노출 식 | 고명암 그림과 깊이를 읽는 순서, 가려진 모서리와 안개, 계단 현상 완화, 색 변환과 잔무늬 | 도로 반사에는 색의 넷째 값, 안개에는 거리가 필요하다. 기본 후처리만 켜면 이 정보를 그대로 쓰지 못한다. |
| [비행과 카메라](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/flyover.js#L39) | 닫힌 경로·시각별 자세, 시선·높이·시야각·하강 시간 | 가로세로 비율별 투영, 하강 중 조각 준비, 화면 전환과 입력 인계 | 90초 경로의 처음·끝과 2.2초 하강, 손으로 돌릴 때 가려지는 건물과 자세 변화 |
| [전투 유닛과 효과](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/merge.js#L66) | 모형, 부위별 변환, 타이어와 궤도 위치, 입자 자료와 곡선 | 자세·색을 한 묶음으로 보내기, 깊이용 도형과 접촉 그림자, 탄 궤적·불길·먼지·검은 연기 합성 | 밝은 가장자리와 반투명 겹침 순서, 연기가 벽과 만나는 깊이, [별도 시점](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/gun-camera.js#L15)의 빛·배율 |
| [파괴와 복구](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruins.js#L31) | 조각·건물 번호, 절단 전 속성, 금·기울기·낙하 자세·잔해 기록 | 합친 도형에서 해당 집만 감추기, 절단과 복구, 주행면·길·표시·효과 동시 변경 | 건물 한 채를 지우고 이웃이 온전한지, 경계를 왕복하고 다시 실행해도 같은 상태인지 |
| [간판 글자](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/models/letters.js#L33)와 [광고](../game-map/src/ads/boards.js) | 명소의 획 도형, 상호·그림·판의 자리, 비행 경로 | [캔버스에 그리는 글](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/signs.js#L10), 천의 움직임과 양면 글자, 깊이와 화면 가림에 따른 노출 판정 | 브라우저·운영체제 글꼴, 뒤집힌 문구, 판이 무너진 뒤 가려진 광고의 노출 집계 |
| [전투 화면 표시](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ink.js#L59)와 [말풍선](../game-map/src/battle/argos/talk-bubble.js) | 문구 번호, 선 좌표와 넣을 값, 읽는 시간 | 장면 위에 그린 선·별도 시점·웹 화면을 같은 순서와 시점에 배치하고 입력·저장·언어 전환 연결 | 독일어의 줄 수, 일본어 합치기, 글꼴 대체, 화면 회전과 안전 영역, 소리와의 시차 |

[종로](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/jongno/buildings.js#L70)는 한 모형에 여러 기록을 연결하기도 한다. [잠실 경기장](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/jamsil-landmarks.js#L13)은 경계 건너편 조각에서 중복 윤곽만 제거한다. 한 모형에 번호 하나씩만 붙이면 이런 관계를 잃는다. 지울 면 구간과 원래 번호의 목록, 어느 조각이 표시를 맡는지까지 가져간다.

기존 시험 32건을 실행해 잔해·붕괴·연기·장수 표시·숭례문에서 모두 통과했다. [숭례문 시험](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-gate-ruin.test.js#L150)은 서 있는 삼각형 142,826개를 열한 방향에서 정투영해 붕괴 모형과 비교한다. 큰 삼각형만 남긴 12,000개와 전용 모형 11,898개는 수가 비슷해도 아래층 처마·지붕에서 빠진 비율이 3.11%와 0.71%였다. 돌 앞면은 서 있는 모형의 투영 면적 합 1,971㎡에 대해 각각 508㎡와 1,990㎡였다. 전용 모형이 속성·번호에 쓰는 양은 1,302,072바이트다. 이식판은 **서 있을 때와 무너질 때를 각기 현행의 같은 상태와** 비교한다. 원래 두 모형 사이의 차이를 이식에 허용할 오차로 삼지 않는다.

**화소가 완전히 같은 결과를 일괄 약속할 수 없는 부분**은 장치별 계산 정밀도, 삼각형 가장자리와 깊이 비교, 무늬 여과와 투명 합성, 운영체제의 글자 출력과 실제 표시 시각이다. 사람이 보기에 동등한 결과는 시험할 수 있다. 원본의 그림과 녹화를 같은 기기에서 함께 보고 창 하나·선 하나라도 사라지는지 확인한다. 모양이 바뀌거나 장면이 빠졌다면 평균 색 차이가 작아도 통과시키지 않는다.

### 원자료를 세어 본 결과

[서울 색인](../game-map/public/cities/seoul/tiles/index.json), [건물 설정 93판](../game-map/public/cities/seoul/buildings/current.json), [먼 땅](../game-map/public/cities/seoul/far/ground.json)을 기준으로 폴더 안의 중복 파일을 빼고 집계했다.

| 대상 | 파일·코드에서 확인한 값 | 셈 | 이전할 때의 판단 |
| --- | --- | --- | --- |
| 서울 762조각 | 좌표계 EPSG:5186, 한 변 960m, 높이 간격 12m, 동·위·남이 각 축이다. | 7개 층 × 762 = 5,334개 선택 파일 | 좌표를 배정밀도로 읽고 조각 가운데를 기준으로 작은 좌표로 그린다. 축, 회전 방향, 삼각형 겉면, 구멍, 수면 높이와 경계 연결을 검사한다. |
| 건물 본체 | 건물 번호 707,914개, 원자료 번호 707,837개, 조각 안 번호 중복과 결측 0개 | 조각당 중앙 533채, 95백분위 2,787채, 최대 4,176채(`-11_3`) | 모든 조각에서 건물 하나씩의 번호를 남긴다. 한 원자료가 여럿으로 갈리는 경우가 있어 원자료 번호만으로 파괴 상태를 찾으면 이웃이 함께 변한다. 실제 파괴 대상은 표지·보호 예외와 별도 모형 대체 뒤 결정된다. |
| 중복처럼 보이는 자료 | 이웃 땅을 칠할 경계 건물 119,684행, 먼 경관 상자 705,997개 | 먼 상자 705,997 × 9 = 6,353,973바이트 | 두 수를 건물 본체에 더하지 않는다. 멀리 그리는 상자를 가까운 건물의 파괴 판정에 쓸 수 없다. |
| 설정과 모형 | 설정 729,031행. 본체 707,914행 모두 원자료 번호로 대응, 그중 원래대로 두는 표시 15,954행, 부품 모형 참조 4,949행 | 서로 다른 모형 파일 4,945개 1,389,691바이트 | 자료는 보존한다. 실제 그릴 때 랜드마크, 모형 실패, 이전에 무너진 상태를 적용하는 우선순위도 옮긴다. |
| 서울 자료 크기 | 좌표 압축을 쓸 때 일곱 층 163,502,367바이트, 설정 23,774,296바이트 | 합계 187,276,663바이트. 모든 층의 복원 길이 1,199,040,159와 설정 348,161,062를 더하면 1,547,201,221바이트다. | 무늬·소리·모형·엔진·파싱한 객체·그래픽 버퍼를 뺀 자료 길이다. 실제 첫 전송량이나 메모리 최고값과 다르다. 전 지역을 동시에 풀거나 건물마다 상시 객체를 두지 않는다. |

일곱 층을 762조각 모두 풀어 **5,334개**의 길이·해시와 내부 조각 번호·층 이름을 확인했다. 건물 층 중 520개는 [좌표 복원 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/coordinate-stream.js#L6)를 거쳤다. 설정 762개와 부품 모형 4,945개의 압축도 풀어 파일명에 쓴 해시 12자리와 대조했다. [조각을 여는 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/load-tiles.js#L107)는 경계 건물을 땅 그리기에 더한다. [설정 연결](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/building-settings.js#L365)은 원자료 번호를 쓴다.

설정 수신·좌표 복원·가림·배열 회수 시험 75건도 통과했다. 기준이 되는 서울 목록은 [20초 동안 자료가 오지 않으면](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/building-settings.js#L45) 다시 요청한다. [관리자가 고친 건물 목록과 조각](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/building-settings.js#L119)은 각 요청이 3초 안에 오지 않으면 기본 자료를 쓴다. 배포 뒤 추가한 부품 모형은 [새 경로에서 받기도 한다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/building-settings.js#L202). 유니티에서 미리 만든 도시를 쓰더라도 이 변경분과 그 건물에 딸린 보이는 면·충돌·그림자·붕괴 도형을 함께 교체해야 한다. 실제 관리자가 올린 내용은 조회하지 않았다.

### 같은 좌표를 옮겨도 무너지는 모양이 달라지는 경우

외곽선 반올림만 바꿔 [기존 건물 기록 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/building-record.js#L7)에 넣었다. 이 함수는 가장 긴 변으로 상자를 맞추고 높이와 상자 가운데의 좌표로 무너지는 모양을 고른다. [용산을 시작점](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/main.js#L28)으로 잡고 배포 설정을 적용하자 작은 윤곽 1,545건이 빠져 706,369채, 닫는 중복 점을 뺀 외곽 꼭짓점 5,151,056개가 남았다.

| 32비트로 한 번 보관한 좌표 | 최대 거리 오차 | 1cm 초과 꼭짓점 | 긴 축이 1도 넘게 바뀐 건물 | 무너짐 유형이 바뀐 건물 |
| --- | ---: | ---: | ---: | ---: |
| 동·북 방향 투영 좌표 원값 | 30.923mm | 3,529,787 | 6,064 | 28,661 |
| 용산 기준 | 1.083mm | 0 | 228 | 377 |
| 조각 중심 기준 | 0.0363mm | 0 | 130 | 15 |
| 원래 배정밀도 대조군 | 0 | 0 | 0 | 0 |

남산 별도 보정·교체 모형·온라인 수정·도로 위 시설을 적용하기 전의 **저장 형식 비교**다. 전투에서 실제로 부서진 수나 유니티를 실행한 결과와 구별한다. 조각 좌표도 먼저 반올림하면 길이가 비슷한 두 변의 순서나 반올림 경계에서 갈린다. 원래 정밀도와 꼭짓점 순서로 상자·방향·유형을 먼저 정하고, 그래픽 카드에 보낼 도형만 조각 중심 기준 32비트로 변환한다. 유니티에서 C#으로 옮길 때는 음수의 반올림, 같은 길이에서 고르는 첫 변, 난수 순서를 포함해 대조군의 건물별 결과를 다시 맞춘다.

### 경사진 담장에 필요한 값

[서울 담장](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L725)은 기둥은 세운 채 위아래 변을 기울인다. [첫째 축과 둘째 축이 기울어진 행렬](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/street-walls.js#L139)은 한 물체의 위치·회전·배율만으로 표현할 수 없다. [선로와 침목](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/street-rails.js#L550)에도 경사가 있다.

미리 고른 일곱 조각에서 [서울 전용 다리·철도·터널·포장 보정](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-records.js#L13)까지 적용해 담장 23,501구간을 만들었다. 20,678구간에서 두 축이 직각을 벗어났다. [Three.js에서 세 값으로 분해](https://github.com/mrdoob/three.js/blob/r187/src/math/Matrix4.js)하고 회전을 단위 길이로 바꿔 다시 합치자 **17,412구간에서 꼭짓점이 1cm를 넘게 움직였고 최대 3.27m**였다. 보정 전에도 23,484구간 중 17,396구간에서 1cm를 넘었다. 경사를 꺼서 따로 만든 대조군은 47,394구간 중 1mm 초과가 없었다. 세 줄 네 칸의 행렬을 그대로 쓴 쪽은 양쪽 모두 오차 0이었다.

건물 수 순으로 25·50·75·90·95·99·100백분위 조각을 골랐다. 경계에 닿는 줄은 빼고 다른 모형과 겹쳐 가리는 판정은 생략했다. 서울 전체의 비율이나 유니티 자동 변환의 오차로 일반화할 수 없다. 두 엔진 모두 행렬을 그대로 보내거나 꼭짓점에 미리 적용한다. 표면 방향과 무늬 좌표도 함께 맞춘다.

### 고가도로를 지상에도 그리지 않으려면

[미리 읽는 상판 자료](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/viaduct-files.js#L3)에는 도로 517개·철도 80개 파일이 있다. 도로의 상판 번호 1,171종을 32비트 실수로 읽으면 796종만 남는다. 전체에서만 생긴 차이인지 보려고 [조각과 번호를 합쳐 기억하는 방식](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/decks.js#L41)도 검사했다. 조각 안에서도 154곳에서 서로 다른 번호가 합쳐졌다.

[원래 도로 선별 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/viaducts.js#L82)에 서울 762조각의 교통 자료 161,795행을 넣고, 고가 쪽 수치 번호만 바꿨다. 문자열인 지상 길 번호는 그대로 뒀다.

| 번호 형식 | 조각 안의 고유 상판 수 합계 | 원래와 다른 조각 | 지상에 잘못 남은 행 | 잘못 빠진 행 |
| --- | ---: | ---: | ---: | ---: |
| 원래 수와 32비트 정수 각각 | 1,443 | 0 | 0 | 0 |
| 32비트 실수 | 1,129 | 357 | 1,762 | 84 |

예를 들어 `-9_11`에서 지상에 남기는 행은 173개 중 132개인데 실수로 바꾸면 173개다. 정수로 읽은 쪽은 전체 159,937행의 내용과 순서까지 같았다. 유니티가 자동으로 이렇게 바꾼다는 뜻은 아니다. 이전 자료에서 번호를 위치와 같은 실수 칸에 섞지 않고 원래 정수나 문자열로 보관한다. 이 시험은 [터널·차로 보정 전](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-records.js#L15) 값이다.

### 1.39MB의 원본 모형을 실제 도형으로 풀면

[굽기 도구](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/tools/bake-landmarks.mjs#L20)가 읽는 96개 파일과 도구 자체, 조각별 건물 설정·구조 자료를 운영판 Git 객체와 대조해 필요한 캐시 이름을 계산했다. 참조가 있는 558조각 모두에서 이름이 일치했고 나머지 204조각은 참조가 없었다. 새로 굽지 않고 해당 파일을 [제품 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/baked.js#L163)로 한 묶음씩 복원했다.

| 4,949개 모형의 자료 단계 | 서울 전체 합 | 모형 있는 조각의 중앙값 | 같은 조각 집단의 95백분위 | 최댓값 |
| --- | ---: | ---: | ---: | ---: |
| 전송용 압축 파일 | 46,509,366 | 64,078 | 230,494 | 702,789 |
| 압축만 푼 도형 묶음 | 755,413,884 | 868,706 | 4,620,431 | 18,937,330 |
| 정점 속성 + 색인 배열 | **2,205,601,604** | 2,494,104 | 13,890,064 | **55,786,288** |

단위는 바이트다. 각 줄은 **같은 자료의 다른 형식**이다. [12월 25일 기록](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/RENDERING-STRATEGY-CANON.md#L467)의 559조각 49.5MB와 다르다. 이번 값은 입력이 맞는 로컬 캐시 기준이고, 파일을 서버에서 다시 받아 대조하지 않았다. 배열이 가장 큰 `-22_9`는 삼각형 525,083개다. 3×3 범위에서 배열 합이 가장 큰 `-13_-1` 주변은 131,320,816바이트다. 한 프레임에 전부 보이거나 동시에 상주한다는 뜻은 아니다.

| 옮길 때 선택 | 확인한 결과 | 처리 방법 |
| --- | --- | --- |
| 축·면 순서와 정점 형식 | 9,898개 도형에 꼭짓점 53,362,167개, 삼각형 19,667,768개다. 위치에 무한대·숫자가 아닌 값은 없었고 모든 색인은 범위 안이었다. | 유니티의 [왼손 좌표계](https://docs.unity3d.com/6000.3/Documentation/Manual/QuaternionAndEulerRotationsInUnity.html)와 [앞면을 고르는 순서](https://docs.unity3d.com/6000.3/Documentation/Manual/mesh-index-data.html)에 맞춰 한 축·회전·법선과 면 순서를 함께 바꾼다. 실제 삼각형 겉면과 구멍, 거울에서의 뒷면도 본다. |
| 색인을 전부 16비트로 지정 | **24개 도형은 65,535보다 큰 번호**가 있다. 최댓값은 119,577이다. 현재 32비트 4,972개 중 4,948개는 16비트로 바꿔도 번호 16,560,969개와 순서가 같았다. | [유니티 기본 색인 폭](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Mesh-indexFormat.html)은 16비트다. 큰 24개는 32비트 또는 건물 번호를 유지하며 분할한다. 나머지의 절약 여지는 전 지역 33,121,938바이트, 위 3×3은 1,651,530바이트에 그친다. 합친 도형의 최대 번호는 다시 센다. |
| 정점 자료를 통상적인 위치·색·무늬 좌표만으로 변환 | [네 칸의 벽 마감 값](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/material-library.js#L73)을 두 칸만 보관하면 벽 정점 **12,238,154개 전부**에서 때와 처마까지 거리 중 0이 아닌 값이 사라진다. 방향에 음수 성분이 있는 부품 정점은 30,204,444개다. | 네 칸과 [부호 있는 방향·부호 없는 색](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/small-attributes.js#L24)을 보존한다. [속성 배치](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Rendering.VertexAttributeDescriptor.html)는 기기의 지원 형식도 확인한다. 네 바이트씩인 방향·색을 각각 실수 세 개로 풀어 보관하면 전 지역 배열에 657,984,208바이트가 더 든다. |
| 올린 뒤 원본을 바로 버리기 | [일부 명소는 그 도형을 그대로 잘라 쓴다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-buildings.js#L62). | [유니티에서 업로드 후 사본을 해제](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Mesh.UploadMeshData.html)하면 스크립트에서 도형을 다시 읽을 수 없다. 잘라 쓸 자료를 작게 따로 저장하고 접근 시점과 중복 보관 비용을 확인한다. |

### 하루와 계절을 옮길 때의 기준값

[제품 광원 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/lighting.js#L91)에 2026년 3월 20일·6월 21일·9월 23일·12월 21일의 한국 시각을 매분 넣었다. 지상과 위에서 본 구도를 나눠 11,520번 계산했다.

| 같은 입력 | 코드에서 나온 값 | 이전 후 확인할 부분 |
| --- | --- | --- |
| 3월 20일 오후 6시 19분 | 하늘의 해는 고도 3.92도, 그림자를 만드는 빛은 10도다. 위 네 날 중 이처럼 두 방향이 다른 시간은 하루 141·160·142·170분이다. | [해의 길](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/sun-path.js#L8)은 서울 기준이다. 고도 −4도 아래는 남동쪽 달로 바뀐다. 하늘·물·안개와 그림자에 같은 방향 하나를 넣으면 저녁 그림이 달라진다. |
| 보통 구도, 3월 20일 오후 1시 51분과 밤 9시 | 노출 1.05→1.25, 그림자 강도 0.62→0.50, 젖은 정도 0→0.40, 등불 0→1 | 햇빛뿐 아니라 창과 간판, 바닥의 빛, 젖은 길, 하늘 반사와 [저녁 보정](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/light.js#L34)을 같은 순서로 바꾼다. 이동, 비행, 근접 탐색은 추가 보정이 있다. |
| 봄·여름·가을·겨울 순으로 전환 | [날리는 꽃잎·낙엽·눈](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/weather.js#L10)의 점 176·0·86·1,600개다. 원근과 위에서 본 구도의 계산이 다르다. | 날짜와 독립된 [계절 설정](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/season.js#L3)의 기본은 여름이다. 원근 60m 상자와 화면 위 움직임, [가까운 잎과 먼 나뭇가지·그림자](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/vegetation.js#L243), [지붕](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/materials.js#L114)과 [차도·보도의 쌓인 눈](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/terrain-shader.js#L179)을 함께 본다. |
| 회색 `#808080` | 지도는 선형 0.21586, [전투의 원본 색](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/three.js#L17)은 0.50196이다. | 색을 수치로 읽는 단계부터 다르다. 밝기가 0.85를 넘으면 초과분의 37%를 덜어내는 [화면 보정](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/atmosphere.js#L4), 전투 점광 감쇠와 재질별 하늘 반사를 유지한다. |

설치한 Three.js 187에서 해당 모듈을 불러 교체 전후를 비교했다. 공통 셰이더 조각은 컴퓨터에서 8개, 터치 설정에서 10개가 달라졌다. 두 경우 모두 기본 재질 4종의 소스도 바뀌었다. 터치는 [거칠고 금속성이 낮은 표면](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/surface-light.js#L17)의 반사 계산이 다르다. **같은 기기·같은 등급의 현행 그림**을 기준으로 한다. 이 검사는 셰이더 문장과 입력까지 확인했다. 실제 화면 일치 여부와 속도는 별도다.

예외도 있다. [동대문 광장](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/dongdaemun-plaza.js#L23)의 일부 나무는 계절 옵션과 별도로 한국의 실제 월을 읽고, [사람 수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/dongdaemun-plaza.js#L315)는 처음 연 시각에 따라 낮 100%, 밤 30%로 정한다. 비교할 때는 계절 옵션과 지도 속 시각, 기기 날짜를 모두 고정한다.

### 밤에 켜진 창의 개수와 자리 비교

[가까운 창](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/facade-skin.js#L55)과 [먼 건물](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/far-shaders.js#L185)은 두 정수를 41.3과 289.1에 각각 곱해 합한 뒤 사인을 구한다. 여기에 24,634.63을 곱하고 소수 부분만 취해 커튼과 불빛을 정한다. [WebGPU 셰이더 언어의 정밀도 규정](https://www.w3.org/TR/WGSL/) 15.7.4절은 이 값의 장치 간 일치를 요구하지 않는다.

산술 시험에서 두 수에 −128~127을 넣은 65,536쌍 중 [보통 벽의 점등](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/factory/facade-skin.js#L85)이 달라지는 수를 셌다. 각 단계에서 32비트로 반올림하면 30,708칸이 켜졌다. 둘째 곱만 덧셈 뒤 반올림하면 30,555칸으로 **총수는 153 차이인데 켜짐·꺼짐이 바뀐 곳은 8,639칸**이다. 첫째 곱만 늦게 반올림하면 2,957칸, 모든 단계를 64비트로 두면 28,258칸이 달라졌다. 기준 결과를 262,144바이트의 표로 읽으면 이 범위의 불일치는 0이었다.

이는 같은 자바스크립트 사인 함수를 쓴 계산 비교다. 서울에서 실제로 보이던 창의 수, 장치별 셰이더의 연산 순서와 오차율은 재지 않았다. 이전할 때는 대표 기기에서 **어느 방이 켜졌는지**까지 기준으로 남긴다. 같은 숫자 표를 쓰려면 실제 입력 범위와 무늬 반복, 읽기 비용도 먼저 확인한다.

### 네 언어와 관리자가 바꾼 글

[언어 선택과 합치기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/shared/copy/index.js#L10), [말풍선·로그를 고칠 자리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/copy/slots.js#L24), [뉴스 수신](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/copy/ticker.js#L66)을 같은 자바스크립트로 실행했다. 운영 서버에 접속하지 않고 응답만 바꿨다.

| 언어 | 화면 문구·고유명 번역 수 | 편집 가능 자리 중 기본 이름을 별도로 적지 않은 수 | 시험 문구 반영 | 뉴스·무전 중 본문 있는 번호 |
| --- | ---: | ---: | ---: | ---: |
| 한국어 | 원문을 바로 씀 | 0 | 131/131 | 243/243 |
| 영어 | 387·321 | 39 | 131/131 | 243/243 |
| 일본어 | 387·408 | 0 | 131/131 | 243/243 |
| 독일어 | 387·321 | 37 | 131/131 | 243/243 |

세 번역판 모두 화면 문구의 치환 변수 차이는 0건이다. 빈 이름은 원자료 이름을 쓰는 자리다. [관리자 응답을 합치는 규칙](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/copy/talks.js#L90)은 지워진 항목의 번호와 새 문구 순서를 구분한다. 예를 들어 기존 말풍선의 일본어 번역만 비우면 기존 일본어가 남았다. 새 방송에 채널명만 주면 그 언어에는 나오지 않았다. 무전 목록 첫 줄을 지워도 뒤 번호가 앞당겨지지 않았다. 받기에 실패하면 원문을 쓰고, 다시 받는 함수를 호출하면 수정본이 돌아왔다. 브라우저에서 실제로 바뀌는 시점은 [첫 화면에서 한 번](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/copy/ticker.js#L84)이다. 대기는 3초이며 첫 요청이 중단된 경우의 재호출 경로가 있다.

WebGPU에서도 이 코드와 화면을 유지한다. 유니티 네이티브에서는 같은 자료 형식과 번호를 두고 읽기·검증·저장·표시를 다시 구현한다. 내장 웹 화면과 함께 쓰면 상대 경로 `/api/map/argos-copy`가 가리키는 서버, 요청 중단·복귀와 저장 위치를 확인한다. 한국어의 낱말 안 줄바꿈 방지, 일본어 문장 결합, 영어·독일어의 글자당 표시 시간 계수 0.55, 이름 음역, 새로 받은 글자의 글꼴까지 맞춘다. 이 시험은 문구를 확인했다. 글꼴, 창 크기별 배치와 소리·동작에 맞는 시점은 기기 화면에서 검사할 일이다.

특히 [세로 기기의 가로 표시](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/landscape.css#L10)는 화면과 안전 여백을 돌리고 대화창은 다시 따로 돌린다. [전투 화면](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/battle.css#L526)은 가로로 들고 남은 높이가 340픽셀보다 낮으면 작은 지도와 영상을 64픽셀로 배치한다. [속보의 줄 수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/argos/hud.css#L49)는 같은 글꼴과 폭의 숨은 칸에서 구한다. 기기의 화면 방향만 지정해서는 이 차이가 재현되지 않는다.

기존 시험 32건도 통과했다. [기록 순서](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-argos-order.test.js#L8), [243개 × 네 언어의 본문 분할과 유지 시간](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-argos-pages.test.js#L28), [편집 미리 보기와 게임의 대응](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-argos-talks.test.js#L352), [뜨거나 줄 서 있는 글의 언어 바꿈](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-argos-tongue.test.js#L34)을 비교했다. 한 줄에 들어가는 한국어·영어·일본어·독일어를 각각 27·48·23·46자로 둔 시험이다. 유니티에서도 같은 장과 글자 순서가 나와야 하고, [방송 종료 1ms 전과 종료 순간에 앱을 닫는 경우](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-argos.test.js#L367)의 저장 결과가 달라지는 경계도 지켜야 한다.

### 전투를 어디까지 옮겨야 하는가

[지도 진입점](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/mapped/explorer.js#L36)과 [빌드 규칙](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/vite.config.js#L94)을 적용했다. 전투가 원래 시안의 장면과 Three.js 연결부를 부를 때 지도 전투용 파일을 대신 넣는다. 정적·동적 참조와 작업 스레드 목록을 따라 두 소스 폴더의 자바스크립트만 센 결과다. 치트 폴더를 제외했지만 진단용 분기가 남으며 실제 한 번에 실행되는 양과는 차이가 있다.

| 시작 파일·범위 | 파일 | 줄 | 해석 |
| --- | ---: | ---: | --- |
| 3D 지도만 시작점으로 삼았을 때 | 430 | 53,700 | 지도에 필요한 도구와 움직임도 포함한다. |
| 지도 전투 진입점 | 537 | 64,133 | 정적 참조만 보면 48개, 전투 본체부터 보면 511개에 그친다. |
| 그중 지도 전투 폴더와 원래 시안에서 쓰는 부분 | 254 + 114 | 23,576 + 16,973 | 원래 시안 전체 142개를 다시 더하면 중복이다. 두 부류 중 69개와 62개에서 Three.js를 직접 또는 교체 모듈로 부른다. |
| 두 시작점을 합쳐 겹친 166개를 한 번만 센 값 | **801** | **95,136** | 지도에서 파일을 다루는 앞단까지 출발점을 넓히면 874개다. |

계산 코드와 파일별 결과, 집계에 일곱 작업 스레드의 시작 파일과 두 폴더 밖에서 불러오는 코스·게시·건물 계약 세 파일도 남겼다. 일곱은 동시에 돌리는 개수가 아니다. 전투 경로에서 파일 둘 이상이 서로를 정적으로 부르는 고리는 없지만 [나중에 채우는 상태](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/late.js#L1)와 [게임 시각으로 예약하는 일](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/field/hook.js#L5)이 연결돼 있다. 유니티에서 자바스크립트 도형 생성기는 제작 단계에 쓸 수 있다. 실행 중 상태·입력·길 찾기·충돌·예약·저장과 화면 표시 사이에서는 한 걸음마다 주고받는 값을 먼저 정하고 C#에서 같은 순서로 실행한다. 웹에서만 자바스크립트를 계속 쓰면 네이티브에도 같은 계산을 제공해야 한다. 개체마다 매번 언어를 넘나들기보다 한 번에 바뀐 목록을 보낸다.

#### 재현성의 함정

[계획](https://github.com/gelb2/LocationQuest/blob/11f85dedf/records/GAME-MODE-PLAN-20261219.md#L159)과 달리 [전투 시간](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/frame-clock.js#L3)은 직전 장과의 간격을 0~50ms로 제한한다. 100ms의 실제 공백이 생기면 50ms만 진행한다. 표시가 달라지면 같은 입력이라도 전투의 진행이 달라진다. 전투 경로에서 `Math.random()` 직접 호출은 소리와 화면을 포함해 44개 파일 557곳이다. [남은 조각을 재사용할 때](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/effects/debris.js#L48)도 예전 난수 순서를 지키기 위해 값을 소비한다.

[난수 교체](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/index.js#L181)와 [검증판의 반복문](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/index.js#L344)을 그대로 떼어 시험했다. 한 걸음에 시험용 소리 한 번과 게임 난수 한 번씩, 같은 초깃값으로 일반 난수만 두 가지로 바꿨다. 게임 쪽에서 값이 달라진 횟수는 96회 중 보통 속도 **0회**, 2배 **48회**, 4배 **72회**, 8배 **84회**였다. 소리는 분리됐다. 한 장 안에서 첫 걸음이 끝나면 난수를 복원하기 때문이다. 바뀌는 횟수는 시험 함수의 값이다. 실제 전투가 보통 속도에서도 다르다는 뜻은 아니다. [4배 기능 검사](https://github.com/gelb2/LocationQuest/blob/11f85dedf/verification/cheat/scenarios.mjs#L197)는 기능 확인에 두고, [속도 검사](https://github.com/gelb2/LocationQuest/blob/11f85dedf/verification/battle-hotpath/scenario.mjs#L73)처럼 배속 없이 시각·입력·난수 소비 순서·조각 도착을 기록한다. 이후 같은 상태를 그리는 검사와 실시간 진행 검사를 나눈다.

전투 순서 시험은 [저장된 580줄](../verification/battle-frame/golden.txt)과 일치했다. [실제 비교 지점](https://github.com/gelb2/LocationQuest/blob/11f85dedf/verification/battle-frame/record.mjs#L81)은 시안 4장면과 지도 3장면을 1/60초씩 총 3,480걸음 진행할 때 여섯 걸음마다 한 번이다. 지도 쪽은 도로와 바닥 등의 일부 계산을 대신하는 함수를 쓴다. 기준을 그대로 보존하되, 새 엔진의 첫 차이를 찾을 때는 변경 시각이 담긴 실시간 기록과 여섯 걸음 사이의 값도 잡아야 한다.

저장과 재사용 등 96건도 통과했다. 그중 [복구 시험](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-left-open.test.js#L90)은 무너진 건물 1,157채를 다시 열고 다섯 자리에서 각각 150m 안의 잔해가 빠지지 않는지 본다. [유닛 시험](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-unit-lifetime.test.js#L188)은 32종을 18차례 만들어 재질표 행이 뒤섞이지 않는지 본다. 두 시험 모두 장면에 남는 자료의 기준으로 쓸 수 있다. 보이는 그림과 소요시간은 따로 재야 한다.

화면 크기와 복구 등 99건이 확인한 대상에는 장치가 끊겨 [같은 탭을 다시 여는 조건](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/kept-battle.test.js#L20)도 있다. [15초마다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/on-page/keeper.js#L6) 전투 위치와 [가까운 파괴 목록](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruins.js#L99)을 남긴다. 건물을 감싼 사각형이 [가로·세로 각각 20m 이내](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ground-grid.js#L48)에 닿는지 본다. 앱을 내리거나 페이지를 떠날 때 전체 목록을 따로 남기고, [복구할 때](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/on-page/kept.js#L14) 같은 이름의 목록만 합친다. 탭이 갑자기 닫히면 먼 곳의 새 파괴가 빠질 수 있다. 홈 화면 앱을 새로 켜거나 이어 열다 두 번 끊기면 첫 화면으로 간다. 유니티 네이티브에는 탭이 없으므로 새 실행과 화면만 다시 만드는 경우를 구분할 기록이 필요하다.

### 전투에서 한 장이 만들어지는 순서

[화면 갱신](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/frames.js#L43) 한 번에 빛 갱신 여부를 정하고, 전투를 진행하며 화면에 쓸 자세와 글자를 맞춘다. [지도 갱신과 본 그림](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/picture.js#L45)이 이어진다. 그림자는 장면을 그리는 도중에 들어간다. 별도 시점과 광고판 노출 처리가 끝나도 브라우저 합성과 실제 표시가 남는다. 자료 수신과 다음 조각을 짓는 일은 여러 장에 걸친다.

| 작업 | 현재 시간을 쓰는 곳 | Three.js를 WebGPU로 바꾸면 | 유니티 웹과 네이티브에서 |
| --- | --- | --- | --- |
| [조각 읽기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L437) | 통신·저장소와 CPU. 이동 중 통상 3개까지 동시에 읽고, 전투 중 한 번에 새 요청 하나를 연다. [터치 전투](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-stream.js#L149)는 가까워질 때 440m, 떠날 때 560m를 쓴다. | 내려받기·풀기·설정 연결은 그대로다. | 같은 자료를 쓰면 동일하다. 제작 시점에 읽기 좋은 묶음으로 바꾸면 두 판 모두 파싱을 덜 한다. 설치판은 저장소에 미리 둘 범위를 정할 수 있다. |
| [땅·벽·길 짓기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L636) | 작업 스레드가 배열과 길 그림을 만든다. 주 스레드가 나머지 조립·배치·전송을 맡는다. [세부 작업](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-sight.js#L45)은 330m 안에서 전투 중 카메라 정지를 기다리지 않는다. | 준비 CPU는 남는다. 전송 구간을 겹치거나 이미 만든 자료를 재사용할 여지가 있다. | 웹의 C# 한 스레드로 그대로 모으면 길어질 수 있다. 네이티브는 독립인 조각부터 병렬화하고 화면 객체 조립 시간을 따로 잰다. |
| [조각 도착](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L921)과 [회수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-resources.js#L69) | CPU·GPU 양쪽. 보내는 몫은 300만 바이트다. 바로 들어온 전투는 [약 2ms, 비행 후 4ms](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L1466)를 더해 마감 시각을 세운다. 작업을 시작하기 전 검사라 한 덩이가 넘을 수 있다. | 복사·제출을 나눠도 전송량은 남는다. 여러 장을 동시에 준비하면 그만큼 보관량이 늘어난다. | 두 판 모두 오래된 조각과 새 조각을 겹쳐 잡는 시간을 줄여야 한다. 네이티브에서도 업로드와 파괴 시점은 따로 배분한다. |
| [전투 한 걸음](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/index.js#L334) | CPU가 예약·길·유닛·호위·다리·차량·파괴·광고·효과를 진행한다. 30걸음마다 회수도 겹친다. | 자바스크립트 실행과 충돌 판정은 그대로다. | 계산 순서를 보존해 옮긴다. 네이티브에서 독립한 위치 계산과 가시성은 나눌 수 있으나 연쇄 사건은 원래 순서로 반영한다. |
| [유닛 준비](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/unit-preparation.js#L9)와 [자세](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/merge.js#L66) | CPU 작업자 터치 1명·컴퓨터 3명, 앞서 준비할 모형 기준 12·3개다. 지원 기기에서만 무늬를 압축한다. 부품 자세는 작은 표에 올려 GPU가 정점마다 읽는다. [숨긴 자식](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/shown.js#L6)은 이미 건너뛴다. | 자세를 묶어 올리고 같은 명령을 재사용할 여지가 있다. 정점과 재질 계산은 남는다. | 웹에서는 모형을 미리 만들어 두는 이득부터 본다. 네이티브에서도 부품마다 화면 객체를 따로 갱신하면 기존 묶음의 이점을 잃는다. |
| [탄과 자취](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/weapons/projectile-pool.js#L5) | 13종 1,464자리를 미리 만들고 CPU에서 현재 목록을 순서대로 유지한다. GPU는 보이는 도형·빛·자취를 그린다. | 준비한 자리 수를 줄이는 효과는 없다. 바뀐 자세를 모아 보낼 수 있다. | 두 판 모두 순서에 의존하는 별도 시점·난수·예약을 먼저 맞춘다. 효과를 묶어 그려도 빛과 투명도 계산은 남는다. |
| [건물 한 채 분리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-merged.js#L8)와 [대기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-queue.js#L21) | CPU가 주인별 정점 범위를 저장한 뒤 좌표를 0으로 채운다. 색인 수는 그대로다. 32는 대기 자리 수다. 보통 한 채를 무너뜨리고 다음 한 채를 분리한다. 이미 분리됐거나 자리가 없을 때, 조각을 닫을 때 예외가 있다. | 도형을 동기로 되읽는 순간을 없애려면 절단용 자료를 미리 보관하거나 준비해야 한다. | 웹과 네이티브 모두 조각과 건물의 번호를 남기고, [간판·나무·복구 기록](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-book.js#L30)을 같은 시점에 바꾼다. |
| [멈춘 잔해와 움직이는 조각](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/batch.js#L137) | CPU가 같은 도형·재질끼리 묶는다. 움직임, 추가·회수에 따라 자세·경계 갱신과 GPU의 본 그림·그림자 비용이 달라진다. | 그대로 옮기면 같은 양을 다시 쓴다. 바뀐 범위를 좁히는 개선은 현행에서도 가능하다. | 두 판 모두 한 덩이를 너무 크게 합치면 화면 밖 조각까지 그린다. 공간별로 나눴을 때 늘어난 호출과 줄어든 삼각형을 함께 잰다. |
| [먼지](../game-map/src/battle/dust.js)·[검은 연기](../game-map/src/battle/flak.js) | CPU가 바뀐 칸을 채우고 GPU에서 수명과 위치를 계산한다. 깊이는 덮어쓰지 않으므로 앞뒤 입자를 같은 화소에 겹쳐 그린다. | 수명이 끝난 칸을 걸러도 살아 있는 화소의 혼합은 남는다. GPU로 선별하면 선별 비용이 추가된다. | 두 판 모두 겹친 면적과 투명 순서가 관건이다. 재질을 하나로 묶는 것만으로 겹침은 줄지 않는다. |
| [장면 갱신](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L1445) | CPU가 시야·지붕·거리 세부·가림·원경과 빛을 고른다. 8개 광원 등을 [공용 값](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/frame-values.js#L121)으로 모은다. | 상태와 명령 재사용으로 CPU를 줄일 후보지만 가시성 판정은 그대로다. | 웹은 자료 순회와 화면 전송을 분리한다. 네이티브는 가시성 계산을 나눌 수 있다. 둘 다 결과를 반영하는 같은 시점이 필요하다. |
| [강·하천 거울](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/water-mirror.js#L32) | CPU가 화면에 걸치는 물과 [전에 보였는지](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/river-sight.js#L37)를 본다. GPU는 물마다 따로 그리지 않고 640×640짜리 거울 하나를 쓴다. 전투에서 강은 40m 미만·140m 미만·그 밖에서 보통 1·3·6장 간격, 하천은 최소 2장 간격이다. 대상이 바뀌면 바로 그린다. | 비동기 가시성 검사와 별도 시점의 호출을 다시 짠다. 거울에 비친 삼각형·화소는 그대로다. | 두 판 모두 480m 밖 조각을 뺀 하천 그림, 물 선택과 교체를 재현한다. 하천에서는 그림자 갱신을 본 그림에 맡긴다. |
| [햇빛 그림자](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/lighting.js#L13)와 [전투 그림자](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/shadow.js#L30) | CPU가 해와 시선의 이동·물체 변경을 확인한다. GPU가 2,048² 깊이를 그린다. 해가 0.125도 넘게 움직일 때 2×2로 나눠 그리고, 전투에서는 정지된 깊이를 복사해 움직이는 것만 얹는다. | 복사와 깊이 여과 비용은 남는다. 사분면 교체를 새로 만들어야 한다. | 두 판 모두 정지·움직임 분류와 깊이 재사용을 명시한다. [건물 변경의 0.2초](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/index.js#L381)와 멈춘 잔해가 사라질 때의 1초는 서로 다른 재요청 조건이다. |
| [본 그림](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map.js#L39) | CPU가 보이는 구간·재질별 명령을 낸다. GPU는 정점, 깊이, 재질과 조명을 계산한다. [지원 시 반정밀도 색](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L310), 아니면 채널당 1바이트다. 컴퓨터는 화소당 4표본, 터치는 마지막 합성에서 가장자리를 다듬는다. | 반복 명령과 상태 변경을 줄일 여지는 있다. 같은 수의 화소와 삼각형, 복잡한 외벽의 계산은 남는다. | 네이티브에서 브라우저를 통하는 경로는 빠진다. 두 판 모두 부품 가림, 기기별 색·깊이와 가장자리의 비용이 남는다. |
| [안개·햇빛과 모서리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L45) | GPU가 깊이로 위치를 복원하고 주변 12곳과 시선 방향 20단계의 빛·밀도를 읽는다. 위에서 본 그림은 일부가 다르다. | 계산 대상이 빈 구간을 일찍 끝낼 수 있는지 검증한다. 값이 달라지면 쓰지 않는다. | 같은 그림에는 같은 거리·그림자·안개가 필요하다. 네이티브도 화면 크기와 반복 비용이 남는다. |
| [젖은 길과 마지막 합성](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L470) | GPU가 젖은 정도 0.05 초과인 원근 구도에서 길 반사를 그린다. 대상 화소는 최대 22단계 뒤 교차 위치를 5회 더 좁힌다. 빛 번짐을 4단계에서 각 4회 읽고 색과 밝기를 바꾼다. | 중간 그림을 덜 저장할 수 있는지는 읽는 순서와 장치별로 잰다. 앞 그림의 이웃을 읽어 단순 병합은 어렵다. | 웹·네이티브 모두 같은 화소 연산이 남는다. 화면 색의 넷째 값과 깊이를 보존한다. |
| [전투 상태와 표식](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ink.js#L59)·[별도 시점](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/gun-camera.js#L15) | CPU가 글자·선·좌표와 웹 화면을 갱신한다. GPU가 표식, 추가 장면, 화면 구석 영상과 글을 그린다. [추가 장면의 통계](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/gun-camera/renderer-state.js#L22)는 원래 값으로 돌린다. | 웹 화면의 배치·합성과 별도 시점 비용은 그대로다. | 웹의 글자를 계속 쓰면 같은 배치 비용이 든다. 네이티브에서는 글꼴·선·영상·입력과 크기별 배치를 다시 만든다. |
| 소리·저장 | CPU와 별도 음향 처리, 저장소가 맡는다. 오류·복귀 시 장면의 상태와 맞물린다. | 그래픽 방식을 바꿔서 줄일 일이 없다. | 웹은 브라우저의 재생 조건을 확인한다. 네이티브는 재생원·해제·중단과 다시 켤 때의 시각을 맞춘다. |
| [셰이더 엮기](../game-map/src/world-real/tile-warm.js) | CPU·그래픽 드라이버와 최초 그리기. [유닛](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/unit-warm.js#L16)은 8×8에 최대 12개씩 그려 첫 사용을 앞당긴다. | 재질·빛·그림자·화면 형식별 프로그램을 비동기로 미리 만든다. 최초 생성과 장치 복구 비용은 남는다. | 두 판 모두 제작 시 변형을 추리되 실제 기기의 첫 사용 지연도 잰다. 첫 등장·교체·복구 장을 따로 표시한다. |
| 메모리와 회수 | 주 스레드·작업자·그래픽 장치가 나눠 쓴다. [터치 전투](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L869)는 올린 일부 배열을 놓고 [나중에 되읽는다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/gpu-arrays.js#L40). | 자바스크립트의 할당·수거는 남는다. 비동기 전송 중간에 두 사본이 겹칠 수 있다. | 웹에서는 엔진 힙과 브라우저 양쪽, 네이티브에서는 관리·엔진·그래픽 메모리를 따로 보고 중복 집계도 가린다. |

전투 본 그림이 1,440×1,000이면 화소는 144만 개다. 반정밀도 네 채널은 **11,520,000바이트**, 4바이트로 놓은 깊이는 **5,760,000바이트**다. 전투의 안개와 길 반사는 이미 [가로·세로를 각각 4로 나눈다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/film.js#L355). 이 조건의 360×250 화소 전체가 안개 계산을 거치면 90,000 × 20 = 180만 단계다. 마지막 빛 번짐은 144만 × 16 = 2,304만 번의 무늬 읽기다. 명령문 기준 계산이다. 장치가 실제로 읽은 바이트와 소요시간은 별도 측정 대상이다.

[남은 시간](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/frames.js#L19)에 짓는 일은 60Hz에서 장 시작 후 4.7~7.7ms까지가 기준이다. 앞선 일이 오래 걸려도 전투에서는 보통 세 장 뒤 짧게 진행한다. 이때 조각 짓기와 첫 그리기, 수거가 겹칠 수 있다. [회수 지연 감시](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/collection-watch.js#L10)는 일부 브라우저에서 조각 4개·16개를 떠나거나 전투 중 일정 시간이 지나면 네 장마다 빈 배열을 잡아 즉시 놓는다. 터치의 시간 조건은 [4초](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L298)다. 요청 크기 256MiB를 매번 상주하는 메모리로 더하지 않는다. 시각·회수 전후 사용량·실제 멈춤을 한 장 번호로 맞춘다.

빛·거울·글자·조각 교체 등 91건을 현행에서 확인했다. [화면 간격을 정해 주는 시험](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/map-frames.test.js#L29)에서 60Hz, 작업 5ms이면 햇빛과 그림자 칸에 각각 두 장마다 차례가 온다. 장 간격과 작업을 24·12ms 또는 50·30ms로 놓으면 각각 열여섯 장마다 차례가 온다. 이때는 [일곱 장까지 둘 다 쉬고 그다음 장에서 번갈아 한다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/map/frames.js#L54). 이는 갱신 **기회**를 센 값이다. 이동이나 시각 변화에 따라 실제로 그리는 횟수는 달라진다. 바꾼 엔진에서 이 간격을 더 늘려 얻은 속도는 같은 화질의 성과에서 뺀다.

#### 화면과 별도로 남는 소리 비용

[현재 목록](../game-mode/public/audio/sounds.json)과 [제품 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/audio/library.js#L48)는 효과음 58종·변주 203개다. 코드 주석의 163개는 과거 수치다.

| 선택 | 압축 파일 바이트 합 | 48kHz 장치 기준으로 풀었을 때의 계산 | 기기에서 재야 하는 것 |
| --- | ---: | ---: | --- |
| 데스크톱 효과음 203개 | 5,198,346 | 109,066,152바이트 | 장치별 주파수와 해독할 때 함께 잡는 메모리 |
| 터치 첫 변주 58개 | 1,623,618 | 전부 48kHz면 31,521,432바이트 | 지정 주파수로 풀 수 없으면 장치 주파수 사용 |
| 터치에서 여덟 파일에 지정 주파수 적용 | 1,623,618 | **25,862,400바이트**, 여덟 파일만 8,317,256→2,658,224 | 유니티에서도 같은 채널 수와 주파수, 끊김과 반복 이음매 대조 |

Ogg Opus의 [마지막 위치에서 앞의 생략분을 뺀 값](https://www.rfc-editor.org/rfc/rfc7845.html#section-4.3)을 0부터 시작한 채널당 표본 수로 놓았다. 필요한 경우 주파수 비율을 곱하고 정수로 반올림한 뒤 채널 수와 [표본당 4바이트](https://www.w3.org/TR/webaudio-1.0/#AudioBuffer)를 곱했다. [정본의 7.9→2.5](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/BATTLE-CANON.md#L368)는 1,048,576바이트 단위로 맞는다. 다른 파일 형식, 음악·합성용 배열, 여과와 잔향 장치는 뺐다.

[동시 재생](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/src/audio/polyphony.js#L3)은 반복과 예약을 포함해 54개와 사라지는 소리 8자리다. 같은 이름은 50ms 안에 다시 시작하지 않는다. 화면과 함께 재생원 생성·교체 수, 늦게 끝난 소리, 발열 후 끊김을 기록한다. 유니티에서 음악을 통째로 풀면 [두 조각만 푸는 현재 방식](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-mode/README.md#L100)의 예산을 잃는다. 배경에서 돌아올 때 장치 시계·크기·반복·예약을 함께 대조한다.

기존 시험 49건이 통과했다. [화면과 전투를 열 번씩 오가기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-audio-lifetime.test.js#L240), [실제 예약 수와 재생원 상한](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-audio-polyphony.test.js#L96), [장치가 실행 중으로 보고하는데 시계는 선 경우](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle-audio-revive.test.js#L123)를 포함한다. 가상 재생 장치로 만든 조건이라 실제 지연과 음질은 알 수 없다.

### WebGPU로 바꿀 때 다시 써야 할 부분

이 저장소의 Three.js는 [187판](https://github.com/mrdoob/three.js/releases/tag/r187)이다. [공식 전환 안내](https://threejs.org/manual/pages/webgpurenderer)는 `WebGPURenderer`가 실험 단계이며 직접 쓴 셰이더 재질과 `onBeforeCompile`을 지원하지 않는다고 밝힌다. [새 렌더러](https://threejs.org/docs/pages/WebGPURenderer.html)가 WebGL2로 돌아가도 기존 `WebGLRenderer`의 내부 함수와 재질을 되살려 주지는 않는다. [TSL](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language)은 자바스크립트로 셰이더 연산을 표현해 두 방식의 코드를 만들 수 있게 해 준다.

파일별로 정리한 88개에서 두 검색어가 나온 76개는 **시험 16 + 제품 60**이다. 제품 60개 중 56개에 재질 생성 27곳과 컴파일 전 처리 대입 47곳이 있다. 나머지 4개는 재질 판별·간접 처리다. 별도로 검색어에 안 걸린 보조 코드 8개와 공용 셰이더 조각 변경 4개도 확인했다. 여러 재질이 같은 처리 함수를 공유하고, 한 함수로도 여러 종류의 그림을 만든다. 따라서 74를 바꿀 셰이더 수로 계산하면 안 된다. 두 폴더의 제품 자바스크립트에서 Three.js를 직접 가져오는 파일은 273개다. 이미 TSL이나 WebGPU로 전환한 제품 경로는 없었다.

| 이식할 동작 | 원래 코드가 의존하는 것 | 같은 그림을 위한 변경과 검사 |
| --- | --- | --- |
| 재질과 조명 | [한 장의 공용 값](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/frame-values.js#L121)이 셰이더 소스·그리기 함수를 가로챈다. [거리별 문양](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/lod.js#L32), 가림과 계절 변경이 같은 재질에 이어진다. | 정점·화소·광원 처리를 노드로 분리한다. 같은 재질이라도 본 그림·물·그림자마다 카메라와 값을 따로 묶는다. [기존 렌더러의 노드 연결 기능](https://threejs.org/docs/pages/WebGLNodesHandler.html)으로 일부를 먼저 비교할 수 있으나 [187판의 제약](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/tsl/WebGLNodesHandler.js#L31-L38)에는 안개·환경 갱신, 공유 도형과 후처리가 들어간다. |
| 보이는 구간만 그리기 | [현재 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/part-spans.js#L495)는 이어진 색인을 합치고 `WEBGL_multi_draw`가 있으면 여러 구간을 한 명령에 담는다. 없으면 구간마다 보낸다. | [187판의 WebGPU 구현](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPUBackend.js#L2147-L2176)은 묶은 도형도 남은 구간마다 명령을 기록한다. 같은 시점에서 보낸 구간·삼각형·실제 명령·제출 시간을 함께 잰다. GPU에서 색인을 모으거나 명령을 재사용하려면 다시 설계해야 한다. |
| 해 그림자 | [지금은](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/shadow-steps.js#L32) 1,024² 깊이를 2,048²의 한 귀퉁이에 [직접 복사한다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/depth-target.js#L36). [WebGPU 복사 조건](https://www.w3.org/TR/webgpu/#validating-gputexelcopytextureinfo)은 깊이 그림의 해당 단계 전체 크기를 요구한다. | 임시 2,048² 깊이 그림을 처음에 지우고 네 구역에 한 장씩 직접 그리면서 앞 구역을 남긴다. 네 번이 다 끝나야 카메라와 그림을 함께 바꾼다. 정지 잔해·움직이는 물체의 **전체** 깊이 복사는 형식·용도·표본 수를 맞춰 별도 검사한다. 네 경계와 움직일 때의 떨림을 확인한다. |
| 부서지는 건물 | [휴대기기의 도형](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/gpu-arrays.js#L41)은 그래픽 카드에 올린 뒤 내려놓고 필요할 때 동기로 읽는다. 배열 전체 접근과 [일부만 읽는 길](../game-map/src/world-real/part-spans.js)이 다르다. | [WebGPU 읽기](https://www.w3.org/TR/webgpu/#dom-gpubuffer-mapasync)는 준비를 기다린다. 같은 장에 호출자가 배열을 받아 쓰는 전제를 고친다. 자를 부분의 작은 원자료를 CPU에 남기거나 미리 읽되 건물별 메모리, 빗나간 예측, 파괴가 보이기까지의 지연도 잰다. |
| 날씨·거품·반짝임 | [점 크기와 점 안의 위치](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/object-reflections.js#L35)를 직접 쓰는 파일은 3개다. [가로등](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/lamp-glow.js#L18)은 표준 점 재질로 3.6과 2.4를 오간다. [새 렌더러의 점](https://threejs.org/docs/pages/PointsNodeMaterial.html)은 두 방식 모두 한 화소다. | 화면에 붙인 사각형을 여러 개 그려 크기·원형 가장자리·깊이와 가려지는 순간을 맞춘다. 가로등의 번짐은 바탕의 투명도를 건드리지 않고 끊어진 다리 위에서는 사라져야 한다. 검은 연기 자체는 이미 여덟모여서 이 점 제약과 상관없다. |
| 터치용 길 그림 | [평면도](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/plan-textures.js#L19)는 붉은색·초록색·파란색에 각각 5·6·5비트를 쓴다. [WebGPU 형식 목록](https://www.w3.org/TR/webgpu/#enumdef-gputextureformat)에 `RGB565`가 없다. [187판](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/utils/WebGPUTextureUtils.js#L350)은 지정한 형식 이름을 그대로 쓴다. | `rgba8unorm`으로 풀면 계산 예에서 75.50MB가 더 든다. 16비트 정수에 담으면 값을 풀고 이웃 화소와 다른 축소 단계를 섞는 연산을 따로 구현해야 한다. 어느 쪽도 색 경계·비스듬한 길·거리별 글자 검증을 생략할 수 없다. |
| 경계와 잡음 | `smoothstep`의 두 경계를 숫자로 거꾸로 쓴 곳만 10개 파일 18곳이다. [OpenGL ES 설명](https://github.com/KhronosGroup/OpenGL-Refpages/blob/main/es3.0/smoothstep.xml)은 이 경우 결과를 정하지 않는다. [WebGPU 셰이더 언어](https://www.w3.org/TR/WGSL/#smoothstep-builtin)는 두 값이 다르면 내림차순도 정의한다. | 내림차순의 의도를 식으로 적고 현재 장치 화면과 비교한다. 변수로 경계를 만든 식은 위 개수에서 제외했다. 좌표 상하 방향, 깊이 범위, 미분 방향과 무늬의 축소 단계도 별도로 확인한다. |
| 연결과 자원 해제 | [기존 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/webgl-resources.js#L7)는 첫 정점의 값 사용, 삼각형 25만 개 이상 제출 후 밀어내기, 연결이 끊기면 다시 열기를 쓴다. | 25만은 한 명령의 상한이 아니다. 새 방식에서 명령 분할과 보관량을 다시 잰다. 장치가 사라지면 그래픽 자료와 프로그램을 새로 만들고 조각·저장·파괴 목록을 복원한다. 이전 세대와 새 세대가 함께 있는 순간의 메모리도 본다. |

평면도 변환 시험은 가상 캔버스에 가능한 65,536색을 채웠다. [현재 축소 함수](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/plan-levels.js#L32)의 첫 단계에서 포장한 16비트 값은 모두 원래 번호와 같았다. 채널을 8비트로 반올림하면 정규화한 값의 최대 차이는 빨강·파랑 0.00190, 초록 0.00187이다. 눈에 띄는지는 화면으로 확인해야 한다.

| 명목 용량을 구한 조건 | 실행해 센 배열 바이트 | 계산한 바이트 | 실제로 확인할 것 |
| --- | ---: | ---: | --- |
| [기본 길 그림](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L110) 1,024², 11단계 | 2,796,202 | 4바이트로 5,592,404 | 조각 교체 때 함께 남는 수 |
| [가까운 길 그림](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-fine.js#L5) 2,048², 12단계 | 11,184,810 | 4바이트로 22,369,620 | 실제로 가까운 조각 수와 해제 시각 |
| 기본 11칸과 가까운 4칸이 찬 예 | 기기에서 재지 않음 | 75,497,462 → 150,994,924 | 길 그림만 센 계산이다. 추가 칸, 지면을 가르는 그림, 배열의 여유 공간, 전송과 드라이버 내부 형식은 제외했다. |

#### 게임 통계가 두 번으로 같은데도 보낼 구간이 다른 이유

서울 네 조각에서 부품·외벽만 두 재질로 묶고 원래 함수로 집마다 다시 떼어 냈다. 137채의 위치와 높이를 대조했고, 떼어 낸 모든 색인은 각자 집 안을 가리켰다. 합친 삼각형 수와 분리한 수가 네 조각 모두 같았다. 큰 조각에서는 **묶은 뒤 두 도형 모두 16비트 정점 번호 범위를 넘는 정점 수**였다. 거리별 그림·보이는 면 선택·한 채씩 부서지는 동작을 함께 옮겨야 한다.

각 조각을 네 방향, 가로 거리 65m와 350m, 높이 차 18m와 90m에서 봤다. 시야각 50도, 1,440×1,000에 터치 기준을 적용했다. 범위 밖 숨김, 별도 가림, 그림자와 다른 건물은 뺐다.

| 조각을 고른 기준 | 집 | 현재 게임 통계 | 여러 구간을 한꺼번에 보내는 WebGL 확장 사용 | 확장이 없을 때 개별 호출 | 같은 구간을 187판 WebGPU에 한 번씩 넘겨 기록한 명령 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 762개 중 도형 배열 중앙 `-21_7` | 6 | 2 | 2 | 2~8 | 2~8 |
| 95백분위 `-16_1` | 16 | 2 | 2 | 2~55 | 2~55 |
| 최대 `-22_9` | 49 | 2 | 2 | 52~214 | 52~214 |
| 모형 수 최대 `-11_-3` | 66 | 2 | 2 | 31~105 | 31~105 |

[현재 통계](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/part-spans.js#L503)는 구간이 몇 개든 한 묶음으로 센다. 명령을 받는 부분만 대역으로 두고, 현재 함수가 고른 구간과 같은 구간을 [설치한 판의 WebGPU 묶음 그리기 함수](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPUBackend.js#L2147-L2176)에 줬다. 세 방식의 색인 범위와 순서가 모두 같았다. 이는 **코드가 하는 호출 수**다. 장치의 실행 횟수나 걸린 시간은 재지 않았다. 214구간을 두 묶음으로 모으는 안도 순서를 재현했지만 그 한 장에 삼각형 150,577 × 3 × 4바이트 = 1,806,924바이트의 색인을 새로 이어야 했다. 고정된 구간을 재사용하거나 GPU 안에서 모으는 안도 이 비용과 견줘야 한다.

#### 강물과 하천에서 비어 있는 계산

서울의 자료와 보정 적용 결과에서 물이 있는 685개 조각 중 **677개에는 흰 물살을 만드는 선이 없고 나머지 8개도 한 줄씩**이다. [현재 코드는](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/water.js#L116) 스무 칸에서 비는 곳에 시작점과 끝점이 같은 선을 넣는다. 조각마다 한 벌씩 세면 13,700칸 중 13,692칸이 비었다. [비행 외의 물 화소](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/water-shader.js#L143)에서는 스무 번 반복하며 빈칸마다 0을 0으로 나눈 형태가 된다. 이 식을 그대로 옮기면 [WebGPU 셰이더의 실행 중 계산](https://www.w3.org/TR/WGSL/#floating-point-evaluation)에서도 일정한 값을 전제하기 어렵다.

유효한 선 수만큼 돌리되 물결·거품·반사와 조명은 그대로 둔다. 여덟 선은 추가 검사가 필요하다. [조각에는 이동량이 붙고](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/world-real/tile-world.js#L455) 물의 위치는 전체 장면 좌표로 비교하는데 선은 원래 값을 쓴다. 용산 기준이면 이 여덟 조각의 원점 이동은 최소 4,067m이고 선의 좌표 성분 절댓값은 최대 720m다. 선을 같은 좌표계로 맞출 때 물살의 표시 위치도 검증해야 한다. 빈칸만 건너뛰는 실험과 좌표 보정의 화면 비교를 나눈다. 이 개수로 물이 차지한 화면 비중이나 처리 시간을 추정하지 않았다.

### 잔해가 쌓인 곳과 검은 연기를 분리해 확인한 결과

시험 조건에 따라 제품 함수에 고정 입력을 넣었다. 아래 수는 **시간을 재지 않은 시험**이다. 메모리를 차지하는 양, 한 번에 고치라고 요청하는 양, 실제 전송량과 화면에 걸린 시간은 구분한다.

| 조건 | 코드 실행으로 확인 | 계산 또는 비교 | 해석 |
| --- | --- | --- | --- |
| 절단 준비 | [도형을 만들고](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/cut.js#L314) 공유 배열을 한 번씩 셌다. 빈 도형 1,164개, 정점 1,236,000개, 속성 6,968개 버퍼 67,540,800바이트. [작업 배열](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/work.js#L61) 17,694,720바이트, [붕괴 자세 표](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/fall-takes.js#L95) 1,631,232바이트 | 작업 배열은 147,456 × 30 × 4바이트다. [네 임시 배열](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/cut.js#L186)은 선언으로 2,039,296바이트다. | 화면에 없는 건물에도 쓸 자리를 미리 잡는다. 같은 구조면 어느 엔진이든 필요하다. GPU 실사용량이나 기기 메모리 최고값에 다시 더하지 않는다. |
| 멈춘 잔해 | 같은 도형과 재질로 128·4,096·19,200개를 배치했다. 변화가 없으면 갱신 요청은 모두 0이다. 하나를 빼면 8,128·262,080·1,228,736바이트다. 19,200개 조건에서는 75개 묶음 모두 경계와 그림자를 다시 처리하도록 요청했다. | [현재 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/batch.js#L137)는 바뀐 종류 안에서 남은 개수 × 16 × 4바이트를 보낸다. 순서 보존 시험에서 맨 앞·가운데·끝을 뺀 뒤 달라진 구간은 각각 1,228,736·614,336·0바이트다. | 최대 개수가 한 종류에 몰린 조건이다. 종류가 섞이면 비용이 달라진다. 끝은 표시 개수만 바꿔도 된다. 맨 앞은 뒤가 전부 당겨져 절약이 없다. 경계와 그림자의 갱신은 별도다. |
| 바닥 잔해 자리가 부족할 때 | 실제 조각당 건물 수로 3×3 합계가 가장 큰 `-9_-2` 주변 26,802채를 썼다. 빈자리 0·100·150개에서 [새 잔해 1채에 자리를 내는 코드](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-lay.js#L24)가 훑은 건물은 160,812·53,604·0건이다. | 5초 안에 무너진 128채와 예전에 무너진 128채, 나머지 온전한 상태를 가정했다. 이전 잔해를 한 채당 25개씩 거두면 6·2·0채가 필요하다. 같은 순서로 잔해가 있는 256채만 보면 1,536·512·0건이다. | 두 방식에서 거둔 건물과 순서는 같았다. 위치와 파손 상태는 가정이다. 실제로 여유가 늘 150개 이상이라면 이 원인은 사라진다. 벽을 위한 자리는 따로 확인한다. |
| 붕괴 직후 | 무너짐이 끝나고 7초 동안 연기를 내는 기록 8·32·128·256개에 대해 한 걸음에 64·1,024·16,384·65,536건 조회, 회수 후 0건 | [한 채마다 무너지는 수를 다시 센다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/crumble-fall.js#L37). 남은 기록이 모두 이 상태면 수의 제곱만큼 읽는다. | 모든 건물이 같은 시각에 끝난 가정이다. 오래된 동네가 계속 느린 이유로 이 7초짜리 현상만 들 수 없다. |
| 긴 이동 | [민간 차량의 8m 칸](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/driver-sight.js#L14)을 한 대가 4,096곳 거치면 다음에 차량이 0대여도 4,096개를 비운다. | 이력 1·128칸도 같은 비례다. | 한 번의 주행에서 지나온 칸 수가 쌓인다. 오랫동안 이동한 영향은 같은 자리에서 일찍 무너뜨린 경우와 가른다. |
| 20mm 플랙의 검은 연기 | [제품 효과](../game-map/src/battle/flak.js)만 6초간 360시점씩 세 초깃값으로 확인했다. 71에서 한 번의 효과로 수명 안에 든 칸은 최다 9개다. 같은 지점에 연속으로 만들면 중앙·95백분위·최대 187·214·229개, 흩어 놓으면 725·819·837개다. | 보이는 동안 한 번에 1,350칸, 여덟모 한 칸당 삼각형 6개라 8,100개를 그리도록 요청한다. 한 번에 최대 576바이트를 바꾸고 300회면 같은 곳 104,320바이트, 분산 172,800바이트다. | 이미 가까이 겹치면 덩이를 적게 만든다. 수명 밖 정점은 셰이더가 화면 밖으로 보낸다. 같은 화소를 여러 번 섞는 비용은 살아 있는 연기의 투영 면적과 겹침에 달렸다. 칸 수만 보고 원인을 정할 수 없다. |

행렬은 각 묶음에서 바뀐 첫 행과 마지막 행 사이만 이전 장에 덮고 실제로 표시하는 32비트 값과 순서를 모두 대조했다. 아홉 조건 모두 일치했다. 이 시험에는 추가로 비교하는 CPU 시간과 가시성·그림자·화면 검사가 빠졌다. 방문 횟수 시험은 원래 선택·갱신 함수를 메모리에서 호출하고 입력과 주변 효과를 대역으로 바꿨다. 거두는 후보를 줄이는 안도 조각을 열고 닫거나 순서가 같은 건물이 있을 때 원래 순서를 지켜야 한다.

#### 같은 연기라도 거리만 바뀌면 덮는 면적이 다르다

[현재 코드의 여덟모](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/flak.js#L21)를 가상 카메라 정면에 놓았다. 1,440×1,000, 세로 시야각 35도와 같은 초기값 71을 썼다. 처음 60장을 빼고 뒤 120장에서 수명이 남은 연기와 불티 수는 거리와 무관하게 중앙값 198개, 95백분위 217개, 최대 229개였다. 표는 정점 식으로 투영해 화면 밖과 정점 단계에서 없어지는 것을 뺀 **면적 계산**이다. 같은 곳을 두 겹 덮으면 두 번 센다.

| 카메라와 중심의 거리 | 화면에 걸친 수 중앙값 | 면적 합 ÷ 한 화면의 면적, 중앙값 | 95백분위 | 최대 | 1.8초 때 덮인 화소 수 | 그중 30겹 이상 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 18m | 173 | 35.96 | 39.31 | 40.64 | 1,440,000 | 960,612 |
| 36m | 194 | 10.33 | 11.28 | 11.65 | 787,677 | 229,323 |
| 72m | 195 | 2.53 | 2.78 | 2.86 | 182,054 | 56,760 |

거리별 총면적의 99.7% 이상이 연기였다. 세 시각에 화소 중심을 지나는 횟수를 별도로 세어 면적 계산과 대조했다. 차이는 아홉 장 모두 0.004% 이내였다. 36m, 1.8초에서는 787,677개에 총 15,232,912번, 덮인 자리당 평균 19.34겹, 최고 83겹이다. 이 시각에 수명 밖의 칸을 전부 치워도 이 면적은 그대로다. **건물에 가리거나 무늬가 옅어 버리는 화소와 실제 GPU 처리 시간은 별도**다. 사용자가 본 동네에서 이런 구도가 얼마나 잦은지도 재지 않았다.

#### 실제 서울 건물에 놓은 멈춘 잔해

서울 `-9_-2` 한 조각의 건물 2,534채에 현행 보정과 지면을 적용했다. 윤곽이 경계에서 2m 넘게 떨어진 2,437채 중 가운데와 가까운 순, 원본 목록에서 등간격으로 각각 골라 이미 무너진 상태를 가정했다. 바닥 잔해는 제품의 모양·배치·묶음 코드를 쓰고 겉면 재질은 서로 구분되는 대역으로 뒀다. 화면은 1,440×1,000, 세로 시야각 44도, 중심까지 34m, 높이 차 12m다. 표는 여덟 방향에서 그리도록 요청할 삼각형 수와 명령 수의 중앙값이다. 원래 묶음을 32개씩 더 나눈 경우와 낱개로 확인한 경우 모두 화면 범위에 걸치는 파편의 경계 구를 보존했다. 앞뒤로 붙은 구간은 하나로 셌다.

| 무너진 범위 | 바닥 파편 | 현재 삼각형 · 명령 | 32개씩 확인 | 낱개 확인 | 낱개 확인 뒤 보일 번호만 모았을 때 명령 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 가까운 32채 | 1,703 | 23,292 · 25 | 19,860 · 30 | 4,464 · 45 | 19.5 |
| 가까운 128채 | 6,764 | 94,074 · 50 | 83,088 · 66 | 20,570 · 171 | 47 |
| 가까운 256채 | 11,913 | 165,216 · 71 | 146,844 · 97.5 | 33,776 · 297 | 65.5 |
| 등간격 256채 | 8,998 | 124,856 · 64 | 113,802 · 82.5 | 21,390 · 209 | 55.5 |

가까운 256채는 바닥에 남은 삼각형 166,308개 중 거의 전부를 요청했다. **낱개로 거르면 삼각형은 줄지만 명령은 약 4.2배가 된다.** 기존 묶음마다 보일 번호만 원래 순서로 모으면 약 66회다. 그 경우 보일 2,433개의 행렬을 매번 보내려면 155,712바이트, 번호만 보내려면 9,732바이트와 정점 단계의 추가 조회가 필요하다. 현재는 가만히 있으면 행렬 전송 요청이 0이다. CPU의 선별·전송, 그림자와 거울에서 따로 보이는 범위, 땅과 건물의 가림, 화소와 실제 속도는 이 셈에 없다. 한 파편만 없앤 여섯 경우에 다시 쓰라고 한 양은 704~179,328바이트였다.

**멈춰 있어도 CPU가 같은 건물을 다시 살폈다.** 32채 때는 없었다. 128채와 256채일 때 [남은 벽을 넣는 자리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/cut.js#L288) 84개가 다 차서 [세 걸음에 한 번](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruins.js#L72) [먼 벽을 찾았다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-lay.js#L24). 전투 60걸음에 2,534 × 20 = 50,680건이다. 바뀐 행렬, 그림자 갱신과 대기 수 변화는 모두 0이었다. 양쪽 256채 조건에서 벽을 기다린 건물은 168채다. 1층이 트인 건물에는 [남은 벽을 세우지 않는다](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/ruin-rubble.js#L34). 이 셈은 한 조각 분량이다. 실제 함수는 열린 모든 조각을 돌고, 대기나 부족한 자리가 없으면 같은 비용을 내지 않는다.

별도 재생 시험에서는 두 곳의 배치를 각각 처음부터 다시 만들었다. 무너진 때를 0으로 두고 0.05초마다 320번, 16초에 걸쳐 정지·위치 변경·5초 대기 종료·이동·복귀·벽 한 칸 반환을 거쳤다. 시점별 상태를 대조한 결과다.

| 바꿔 본 검색 | 가까운 256채에서 방문 | 등간격 256채에서 방문 | 원본과 다른 시점 수 |
| --- | ---: | ---: | ---: |
| 원래 목록 | 808,346 | 808,346 | 기준 |
| 무너진 건물만 원래 순서로 확인 | 81,664 | 81,664 | 양쪽 0 |
| 여기에 위치·시간 경계·자리 변화가 없을 때만 직전 실패를 재사용 | 27,648 | 33,792 | 양쪽 0 |
| 위치가 같으면 직전 실패를 재사용 | 16,640 | 20,224 | 양쪽 221 |

**위치만 보는 안은 버린다.** 5초가 된 100회째 처음 달라졌다. 마지막에는 원래 벽 84개 중 83개만 남았다. 매 구간에서 바닥 행렬과 순서, 벽의 주인·위치 정점, 자리와 대기 수, 그림자 요청 누계를 비교했다. 다른 시점 수에는 누계만 다른 경우도 포함한다. 무너진 건물만 원래 순서로 찾는 안부터 시험할 근거가 있다. 거리 차 30m와 동거리 순서도 유지한다. 실패를 기억하려면 새 붕괴와 5초가 지나는 때, 빈자리·벽 크기·대기열 변화, 조각을 열거나 닫고 복구하는 시점에도 다시 검사해야 한다. 시험은 정해 둔 두 변화 시각을 알고 진행했다. 전체 게임에서 모든 변화의 처리가 맞는지, 목록 유지에 얼마가 드는지와 실제 시간 절약은 확인하지 않았다.

#### 검은 연기 한 가지를 새 셰이더로 바꾼 범위

[검은 연기](https://github.com/gelb2/LocationQuest/blob/11f85dedf/game-map/src/battle/flak.js#L25)의 위치·수명·잡음·색·겹치는 방식을 TSL로 따로 표현했다. 원본의 내림차순 경계 세 곳은 두 끝값 사이의 비율을 0~1로 제한한 다음 같은 삼차식으로 풀었다. 기존 속성 이름 `from`은 [WGSL 예약어](https://www.w3.org/TR/WGSL/#reserved-words)라서 첫 검사에서 걸렸고, 이 시험에서만 `smokeBirth`로 바꿨다.

소스 생성 검사 두 건은 설치된 Three.js로 WebGL2용 GLSL과 WebGPU용 WGSL을 만들었다. **통과한 것은 두 코드의 생성과 내용 검사까지다.** 그래픽 장치에서 컴파일에 성공하거나 같은 그림이 나오거나 빨라졌다는 결과는 없다. 비교 장면과 측정 대본은 만들었으나, 지금까지 확인한 내용으로 마무리하라는 지시를 받아 대기 중에 취소했다. 이 시험의 기기 시간은 점수와 일정 근거에 쓰지 않았다.

## 지금 택할 길과 이 판단을 바꿀 증거

**우선 현행 Three.js·WebGL2를 유지한다.** 35프레임이 이어지는 구간에서 먼저 찾아야 할 차이는 한 장에 6.35ms다. 아래 후보는 같은 모양과 동작을 유지하면서 그 차이가 어디서 생기는지 가려낼 순서다.

1. **잔해부터 고른다.** 같은 출발지·건물 번호·카메라·게임 시각을 고정한다. 벽을 기다리는 집이 생기면 무너진 집만 기존 순서대로 훑고, 5초 경계와 자리 반환은 지킨다. 두 재생에서 검색량은 808,346→81,664건이고 상태 차이는 없었다. 벽과 바닥 파편은 원래 마감·그림자·가림·밟힌 흔적을 유지하고 바뀐 행렬만 보낸다. 화면과 다른 방향으로 보는 거울·그림자에는 별도의 보임 판정이 필요하다.
2. **재질과 겹침을 따로 잰다.** 같은 벽 도형에서 두 판의 재질 비용을 분리하되 현재 마감이 보존된 안만 남긴다. 검은 연기는 수명 밖의 칸과 살아 있는 연기가 실제로 겹쳐 칠해지는 면적을 나눈다. 수명 밖의 칸을 빼도 살아 있는 연기의 겹침은 그대로다. 원래 순서와 투명도, 불빛과 안개를 유지하고 가려질 부분에서 무거운 연산을 피할 여지를 본다.
3. **통과 기준을 같게 둔다.** 실제 선택된 출발지·차량·파괴 목록·물의 화면 면적·바람·시각·해상도와 화면 배율을 맞춘다. 현행과 후보를 번갈아 정상 속도로 20분씩 세 쌍 비교한다. 준비 직후와 뜨거워진 뒤, 조각 교체·붕괴·효과·복귀를 가른다. 전투 중 셰이더를 처음 쓰는 장이나 느려진 장도 남긴다. 각 기기·경로·회차의 **실제 표시 간격 95백분위와 최댓값이 각각 1,000 ÷ 45ms 이내**이고 원본과 같은 그림·입력·소리·저장이 확인돼야 하한을 통과한다. 표시는 22.22ms로 줄여 적었지만 판정에는 반올림 전의 값을 쓴다. 목표는 여전히 초당 60장이다.

### 반대쪽에서 다시 본 결론

| 반대 근거 | 판정을 고친 곳과 남은 약점 |
| --- | --- |
| 예전 갤럭시는 명령 제출과 드라이버 몫이 컸다. 다른 비용이 같다면 이 몫을 약 30.5% 줄여 당시 27ms에서 22.22ms에 접근할 수 있다. | 명령 제출 비용이 확인된 몫에 5점을 줬다. 다만 현재 두 명령에 담는 범위를 새 방식에서 214번 기록한 경우가 있다. 아이패드의 지연 원인이 제출인지 화소·메모리·열인지 아직 가르지 못했다. 같은 장면에서 현행 최적화 뒤에도 남는 긴 간격을 WebGPU가 없애고 대체 경로도 하한을 지키면 전환 점수를 다시 매긴다. |
| 유니티 네이티브는 웹 프로세스를 벗어나고 CPU 작업을 나눌 수 있다. | 앱만 떼면 웹보다 유리한 대안이다. 그러나 별도 웹판의 C#·메모리 문제를 해결해 주지는 않는다. 최저 기기에서 같은 조각·그림자·반사와 실시간 붕괴를 맞춘 20분 기록이 있어야 앱 단독 이전의 이득을 확정할 수 있다. |
| v1.0.71의 40채 장면이 더 느렸으니 남은 벽을 새로 나눠 그린 탓일 것이다. | v1.0.66에도 벽은 개별 도형이었다. 세 곳의 벽 모양과 파편 배치가 같아 이 설명은 버렸다. 재질 선택·묶음과 전투 상태가 달라 각 원인의 시간은 아직 분리되지 않았다. |
| 현행 유지도 45를 못 지킨다. | 아이패드에서 35프레임까지 내려갔다는 제보가 있다. 현행을 먼저 고쳐 보자는 판단이다. 현재 아이패드의 긴 장을 직접 재지 못했으므로 검색량·전송량을 줄인 뒤에도 하한에 못 미칠 위험이 남는다. |

## WebGPU와 유니티에 걸리는 시간

**기준은 현행 기능을 같은 화질로 옮겨 각 실행판의 기기 검수를 한 차례 이상 마치는 데까지다.** 첫 화면에서 끝내지 않는다. 지도·전투·저장·언어·소리·화면 복귀와 그림 비교, 제한된 수의 수정과 재시험을 포함한다. 유니티 웹은 브라우저 일곱 조합, 네이티브는 앱 네 조합을 맡는다. 두 판을 만들면 지도와 전투를 한 번만 옮긴다. WebGPU는 웹과 앱에 적용하되 안 되는 기기에는 WebGL2로 같은 그림을 내는 경로를 둔다.

**기록**은 비슷한 일을 끝낸 커밋 사이의 실제 경과 시간에서 세 값을 뽑았다. **어림**은 이번 작업의 분량이나 반복 횟수를 가정해 계산했다. 추정이 하나라도 포함된 소계와 총계도 ‘어림’이다. 과거 커밋으로 확인한 범위는 코드 변경까지다. 사진 승인이나 실기기 검수에 걸린 시간은 커밋에서 따로 확인되지 않아 검수 표에 별도로 넣었다. 시간은 모두 순서대로 더했다. 에이전트와 사람이 한 번에 한 단계씩, 대기 없이 이어서 진행한다고 봤다. 작업자별 속도 차이는 반영하지 않았다. 실제 심사 대기·기기 조달·담당자 대기, 출시 뒤 유지보수와 45프레임이 나올 때까지의 무제한 재설계는 포함하지 않았다.

### Git 시각과 변경 내용

모두 한국 시각이다. 25개 구간의 시작·종료 커밋, 변경량과 시각과 재계산 코드에서 같은 갈래의 첫 부모를 따라갔다. 커밋 구간은 첫 작업 전 준비를 빠뜨리거나 다음 커밋 전 대기와 병행 작업을 포함한다. 사람의 노동 시간과 구별한다.

| 했던 일 | 관측한 구간 | 이번 계산에서 쓴 범위 |
| --- | --- | --- |
| 12월 25일 조각을 짓는 [475줄 함수 분리](https://github.com/gelb2/LocationQuest/blob/11f85dedf/records/MAP-MODULES-20261224.md#L70) | 첫 이동 09:01:03→아홉째 09:13:38은 **12분 35초**. 직전 병합 08:52:02→문서 09:15:15는 **23분 13초**. 사전 시험 06:13:02부터면 **3시간 2분 13초** | 12분 구간은 첫 파일이 이미 끝났고 3시간 구간은 제품 파일 104개가 바뀌었다. 가운데 구간과 미리 그리기·편집 분리 28분 46초, 구역 장면 조립 분리 46분 27초를 분리 작업 세 사례로 썼다. |
| 12월 20일 광주 3D 지도에 전투 연결 | 첫 주행 08:19:14→첫 화면 09:14:20은 **55분 6초**, 성능 후속 09:52:44까지 **1시간 33분 30초**. 직전 병합 07:05:58부터 각각 **2시간 8분 22초**, **2시간 46분 46초** | 지도와 전투가 둘 다 이미 있는 경우다. 후속까지 제품 자바스크립트 67개에 3,760줄 추가·2,209줄 삭제였다. |
| 12월 21일 서울에 같은 전투 연결 | 작업 중 커밋 00:19:59→첫 화면 00:46:04는 **26분 5초**, 개별 모형 파괴 01:00:37까지 **40분 38초**. 직전 병합부터는 각각 **1시간 21분 16초**, **1시간 35분 49초** | 이미 이식한 광주 전투를 썼다. 중간 커밋부터 센 값에 최초 연결 비용이 빠졌다. |
| 12월 19일 기존 시안을 Three.js 0.187로 옮김 | 17:23:50 커밋의 제목에는 이전이 나오지만 첫 부모와 비교한 제품 자바스크립트 변경은 0개다. 18:09:41에 28개·8,973줄이 들어왔고 19:57:50에 직접광 보정을 고쳤다. | 15:47:59 준비부터 각각 **2시간 21분 42초**, **4시간 9분 51초**다. 같은 언어와 엔진에서도 빛이 달라져 재작업했다. 이 시간을 C#이나 TSL의 줄당 처리 속도로 쓰면 새로 설계하는 일이 빠진다. |
| 12월 23~25일 그리기 한 가지씩 변경 | 정지 그림자, 도형 되읽기, 잎과 화면 경계, 공용 값, 전투 표시, 그림자 형식, 검은 연기 순으로 직전 부모와 **6:47 · 16:12 · 31:30 · 40:51 · 46:11 · 61:22 · 81:31** 차이다(분:초). | 이 일곱 건의 제품 변경은 각 3~8개 파일이다. 기존 자바스크립트에서 한 가지 결과를 분리해 같은 방식으로 기록하는 작은 작업의 비교치다. |

### 과거 작업에서 계산한 속도와 옮길 분량

| 기록에서 계산한 기준 | 최소 | 예상 | 최대 | 과거 간격에서 구한 방법 |
| --- | ---: | ---: | ---: | --- |
| 분리 한 건 | 1,393초 | 1,726초 | 2,787초 | 분리 세 건을 짧게 끝난 순서로 정렬했다. |
| 연결 한 건 | 4,876초 | 6,725.5초 | 10,006초 | 서울·광주 두 작업에서 서로 겹치는 네 구간을 썼다. |
| 작은 변경 한 건 | 407초 | 2,451초 | 4,891초 | 그리기 변경 일곱 건의 최소·중앙·최대다. |
| 한 파일 부분 수정 | 138.86초 | 378초 | 978.20초 | 각 구간의 경과 초 ÷ 바뀐 제품 파일 수다. |
| 원본 100줄에 해당하는 동작을 다시 구현 | 783.87초 | 1,700초 | 3,733.59초 | 각 구간의 경과 초 × 100 ÷ 제품 추가 줄 수다. |

작업 한 건에 적용한 시간은 관측한 최솟값·중앙값·최댓값이다. 수백 번 곱하는 **파일당·100줄당** 시간은 일곱 값을 각각 정렬해 양 끝 하나씩 뺀 다섯 값의 최소·중앙·최대다. 16줄 고치는 데 3,682초 걸린 한 건을 10만 줄에 반복 적용하면 작은 변경의 고정 비용이 과장된다. 빠른 쪽도 같은 수만큼 뺐다. 같은 일곱 건 중 파일당 중앙은 1,890초 ÷ 5개 = 378초, 100줄당 중앙은 2,771초 × 100 ÷ 163줄 = 1,700초다. **최소·예상·최대는 세 가지 계획의 값**이다. 통계적 신뢰 범위나 넘지 못할 기한으로 해석할 수 없다.

파일별 적용표는 자바스크립트 964개 106,806줄과 화면 양식 17개 1,940줄을 겹치지 않게 갈랐다.

- WebGPU는 재질 파일 72개의 12,807줄 전체를 다시 쓰는 대신 생성·대입 74곳과 나머지 판별·보조·공용 조각 파일 16개에 각각 작은 변경 한 건을 적용했다. **90은 작업량을 환산한 수**다. 실제 재질의 종류 수와는 다르다. 그 밖에 렌더러 호출·확장·자원 접근과 수면 거울·가로등·계측에 걸린 파일 43개는 일부만 고친다. 열기 실패·전투 준비·떠나기·자원 복구 파일 4개는 두 경로에서 각각 한 번씩 구현하는 분량으로 잡았다.
- 유니티는 진단용 파일 16개 1,044줄을 빼고, 모형 생성기 파일 30개와 언어별 문구 파일 11개의 합계 7,456줄은 제작에 그대로 쓴다. 남은 **파일 924개 100,246줄** 중 공통 파일 916개 99,750줄과 실행판마다 붙이는 파일 8개 496줄을 구분했다. 자료를 읽는 코드는 포함했지만 이미 만든 도형이나 문구의 양을 코드 줄 수에 더하지 않았다. 762조각을 손으로 다시 만들지도 않는다.
- 원본 100줄이 새 코드 100줄 분량의 작업으로 이어진다고 가정했다. 새 프로젝트·빌드와 자료 형식 설계도 해당 분량 안에 든다고 봤다. 이 저장소에는 같은 규모로 C#과 셰이더를 모두 옮긴 기록이 없다. 웹·네이티브 연결 시간은 기존 시작과 저장 경계만큼 새 코드가 필요하다는 가정에 특히 민감하다.

### 단계별 시간과 담당

| 근거 | 단계 | 담당 | 최소 | 예상 | 최대 | 비교한 작업과 계산식 |
| --- | --- | --- | ---: | ---: | ---: | --- |
| **기록** | 공통 · 기존 한 장의 입력과 그리기 분리 | 코덱스 | 0.39시간 | 0.48시간 | 0.77시간 | 475줄 조각 함수와 구역 코드 분리 3건 중 한 건에 걸린 시간. |
| **어림** | 공통 · 잔해·연기와 물·그림자 기준 장면 보존 | 클로드 | 0.23시간 | 1.36시간 | 2.72시간 | 기준 장면 2개 × 그리기 변경 7건에서 구한 건당 시간. 입력과 출력을 남긴다. |
| **어림** | **WebGPU 준비 소계** | 두 에이전트 | 0.61시간 | 1.84시간 | 3.49시간 | 조각 함수와 비슷한 분리 1건 + 장면 기록 2건. |
| **어림** | WebGPU · 재질과 공용 셰이더를 TSL로 변경 | 코덱스 | 10.18시간 | 61.28시간 | 122.28시간 | (재질 생성 27곳 + 처리 대입 47곳 + 보조 등 파일 16개) × 검은 연기·그림자 등 7건의 건당 시간. |
| **어림** | WebGPU · 그리기 명령, 첫 사용 준비와 자원 연결 | 코덱스 | 1.66시간 | 4.52시간 | 11.68시간 | 연결부 파일 43개 × 그리기 변경 7건의 파일당 시간. 현행 계산은 유지한다. |
| **기록** | WebGPU · 조각과 전투를 새 그림에 연결 | 클로드 | 1.35시간 | 1.87시간 | 2.78시간 | 서울·광주 연결 1건. 직전 병합부터 각 두 종료점까지 네 구간의 중앙은 6,725.5초다. |
| **어림** | WebGPU · 대체 경로와 장치 상실·복귀 | 코덱스 | 1.82시간 | 3.94시간 | 8.65시간 | 장치 복구 파일 4개 417줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간 × 두 경로. |
| **어림** | **WebGPU 기기 검수 전 소계** | 두 에이전트 | 15.62시간 | 73.44시간 | 148.88시간 | 공통 준비 + 재질 + 연결부 + 전투 연결 + 복구. |
| **어림** | 유니티 추가 · 전투 계산 분리, 조각·건물과 전투 상태 내보내기 | 클로드 | 0.61시간 | 1.84시간 | 3.49시간 | 조각 함수와 비슷한 분리 1건 + 자료 2종 × 그리기 변경 7건의 건당 시간. |
| **어림** | **유니티 준비 소계** | 두 에이전트 | 1.23시간 | 3.68시간 | 6.98시간 | 공통 준비 + 유니티 추가 준비. |
| **어림** | 유니티 공통 · 지도, 좌표, 모형, 조각 교체·저장 | 코덱스 | 85.15시간 | 184.66시간 | 405.56시간 | 지도 파일 396개 39,105줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간. |
| **어림** | 유니티 공통 · 재질·빛·그림자·반사·후처리 구현 | 코덱스 | 42.93시간 | 93.10시간 | 204.47시간 | 그리기·복구 파일 119개 19,715줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간. |
| **어림** | 유니티 공통 · 그림 비교 뒤 재질 보정 | 코덱스 | 3.47시간 | 9.45시간 | 24.46시간 | (재질 처리 74곳 + 파일 16개) × 그리기 변경 7건의 파일당 시간. 구현 뒤 하나씩 고친다고 봤다. |
| **어림** | 유니티 공통 · 전투·효과·입력·저장, 네 언어·관리자 문구·소리 | 클로드 | 89.12시간 | 193.28시간 | 424.49시간 | 전투·표시 파일 401개 40,930줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간. 화면 양식도 포함한다. |
| **어림** | **유니티 공통 소계** | 두 에이전트 | 221.90시간 | 484.17시간 | 1,065.95시간 | 유니티 준비 + 지도 + 그리기 + 보정 + 전투와 표시. |
| **어림** | 유니티 웹 · 빌드, 처음 여는 자료 분리, 브라우저 통신 | 코덱스 | 1.08시간 | 2.34시간 | 5.14시간 | 시작·수신·저장·복귀 파일 8개 496줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간 × 웹 1종. |
| **어림** | 유니티 네이티브 · 빌드·설치·복귀와 저장 이전 | 코덱스 | 3.24시간 | 7.03시간 | 15.43시간 | 시작·수신·저장·복귀 496줄 ÷ 100 × 그리기 변경 7건의 100줄당 시간 × 맥·윈도·iOS 3종. |

### 기기 검수와 수정 시간

[검증 기준의 20분 전투](https://github.com/gelb2/LocationQuest/blob/11f85dedf/design/BATTLE-CANON.md#L323)에 맞춰 각 조합에서 잔해 밀집지와 연기·물·그림자를 지나는 코스를 한 번에 20분으로 잡았다. 최소는 1회, 예상은 3회, 최대는 수정 뒤 한 묶음을 더 돌린 6회다. 자동 재생과 별개로 사람이 설치·복귀와 화면·소리를 나란히 대조하는 시간은 회당 20분, 후보 한 종류에서 고칠 분량은 전체 검수 동안 조합마다 파일 1·2·4개로 놓았다. 횟수와 사람의 검수 시간은 가정이다.

WebGPU는 현행·새 WebGPU·새 WebGL2의 세 판이다. 미지원 기기는 장치 생성 실패와 대체 동작을 확인하고 해당 시간에는 지원 기기의 새 경로를 검증한다고 봤다. 유니티는 현행과 후보 두 판을 대조한다. 각 언어 확인은 같은 실행 파일로 같은 회차에 한다. 갤럭시나 윈도를 한 기종씩 더 포함하면 이 표의 조합 수부터 늘어난다.

| 근거 | 단계 | 담당 | 최소 | 예상 | 최대 | 비교한 작업과 계산식 |
| --- | --- | --- | ---: | ---: | ---: | --- |
| **어림** | WebGPU · 자동 재생 | 기기 점유 | 11.00시간 | 33.00시간 | 66.00시간 | 11개 조합 × 3판 × 전투 기준 20분 × 1·3·6회. |
| **어림** | WebGPU · 기기별 오류 수정·기록 대조 | 클로드 | 0.85시간 | 4.62시간 | 23.91시간 | 11개 조합 × 후보 2종 × 수정 파일 1·2·4개 × 그리기 변경 7건의 파일당 시간. |
| **어림** | WebGPU · 설치·화면·소리·복귀 승인 | 사람 | 3.67시간 | 11.00시간 | 22.00시간 | 11개 조합 × 전투 1회 길이와 같은 검수 20분 × 1·3·6회. |
| **어림** | WebGPU · 기기 검수 소계 | 클로드·기기·사람 | 15.52시간 | 48.62시간 | 111.91시간 | 자동 재생 + 에이전트의 조합별 수정 + 사람의 실기기 확인. |
| **어림** | 유니티 웹 · 자동 재생 | 기기 점유 | 4.67시간 | 14.00시간 | 28.00시간 | 7개 조합 × 2판 × 전투 기준 20분 × 1·3·6회. |
| **어림** | 유니티 웹 · 기기별 오류 수정·기록 대조 | 클로드 | 0.27시간 | 1.47시간 | 7.61시간 | 7개 조합 × 후보 1종 × 수정 파일 1·2·4개 × 그리기 변경 7건의 파일당 시간. |
| **어림** | 유니티 웹 · 설치·화면·소리·복귀 승인 | 사람 | 2.33시간 | 7.00시간 | 14.00시간 | 7개 조합 × 전투 1회 길이와 같은 검수 20분 × 1·3·6회. |
| **어림** | 유니티 웹 · 기기 검수 소계 | 클로드·기기·사람 | 7.27시간 | 22.47시간 | 49.61시간 | 자동 재생 + 에이전트의 조합별 수정 + 사람의 실기기 확인. |
| **어림** | 유니티 네이티브 · 자동 재생 | 기기 점유 | 2.67시간 | 8.00시간 | 16.00시간 | 4개 조합 × 2판 × 전투 기준 20분 × 1·3·6회. |
| **어림** | 유니티 네이티브 · 기기별 오류 수정·기록 대조 | 클로드 | 0.15시간 | 0.84시간 | 4.35시간 | 4개 조합 × 후보 1종 × 수정 파일 1·2·4개 × 그리기 변경 7건의 파일당 시간. |
| **어림** | 유니티 네이티브 · 설치·화면·소리·복귀 승인 | 사람 | 1.33시간 | 4.00시간 | 8.00시간 | 4개 조합 × 전투 1회 길이와 같은 검수 20분 × 1·3·6회. |
| **어림** | 유니티 네이티브 · 기기 검수 소계 | 클로드·기기·사람 | 4.15시간 | 12.84시간 | 28.35시간 | 자동 재생 + 에이전트의 조합별 수정 + 사람의 실기기 확인. |

### 누가 얼마 동안 맡는가

각 칸은 **최소·예상·최대** 순이며 단위는 시간이다. 모두 **어림**이다. 코덱스가 끝낸 뒤 클로드가 이어서 작업하는 식으로 계산했다. 에이전트 시간에는 기기별 오류 수정도 한 번만 넣었다. 사람이 직접 설치하고 원본과 그림·소리·복귀를 대조하는 시간과 기기가 자동으로 재생하는 시간은 별도로 더했다. 합계는 반올림 전의 초로 구했다.

| 전환 범위 | 에이전트가 이어서 작업 | 기기만 자동 재생 | 사람이 실기기에서 확인 | 총시간 |
| --- | ---: | ---: | ---: | ---: |
| WebGPU와 WebGL2 대체 경로 | 16.47 · 78.06 · 172.79 | 11.00 · 33.00 · 66.00 | 3.67 · 11.00 · 22.00 | 31.13 · 122.06 · 260.79 |
| 유니티 웹만 | 223.25 · 487.99 · 1,078.71 | 4.67 · 14.00 · 28.00 | 2.33 · 7.00 · 14.00 | 230.25 · 508.99 · 1,120.71 |
| 유니티 네이티브만 | 225.29 · 492.04 · 1,085.73 | 2.67 · 8.00 · 16.00 | 1.33 · 4.00 · 8.00 | 229.29 · 504.04 · 1,109.73 |
| 유니티 웹과 네이티브 모두 | 226.64 · 495.85 · 1,098.48 | 7.33 · 22.00 · 44.00 | 3.67 · 11.00 · 22.00 | 237.64 · 528.85 · 1,164.48 |

#### 에이전트별 분담

과거 커밋에 공동 작성자로 기록된 에이전트는 클로드다. 아래 분담은 이번 작업을 위한 제안이다. 위 표의 에이전트 시간을 둘로 나눈 것으로 총기간에 다시 더하지 않는다.

| 전환 범위 | 코덱스 | 클로드 |
| --- | ---: | ---: |
| WebGPU와 WebGL2 대체 경로 | 14.04 · 70.21 · 143.38 | 2.43 · 7.85 · 29.41 |
| 유니티 웹만 | 133.01 · 290.03 · 640.40 | 90.23 · 197.95 · 438.31 |
| 유니티 네이티브만 | 135.17 · 294.72 · 650.69 | 90.12 · 197.32 · 435.04 |
| 유니티 웹과 네이티브 모두 | 136.25 · 297.06 · 655.83 | 90.39 · 198.79 · 442.65 |

### 전환 총기간

모든 칸이 **어림**이다. 각 칸에 총시간, 하루 24시간 진행할 때의 일수, 하루 8시간씩 진행할 때의 근무일 수를 차례로 적었다. 각 단계의 초를 합한 뒤에만 반올림했다. 근무일에는 휴일을 넣지 않았다.

| 전환 범위 | 최소 | 예상 | 최대 |
| --- | ---: | ---: | ---: |
| WebGPU와 WebGL2 대체 경로 | 31.1시간 · 1.3일 · 3.9근무일 | 122.1시간 · 5.1일 · 15.3근무일 | 260.8시간 · 10.9일 · 32.6근무일 |
| 유니티 웹만 | 230.2시간 · 9.6일 · 28.8근무일 | 509.0시간 · 21.2일 · 63.6근무일 | 1,120.7시간 · 46.7일 · 140.1근무일 |
| 유니티 네이티브만 | 229.3시간 · 9.6일 · 28.7근무일 | 504.0시간 · 21.0일 · 63.0근무일 | 1,109.7시간 · 46.2일 · 138.7근무일 |
| 유니티 웹과 네이티브 모두 | 237.6시간 · 9.9일 · 29.7근무일 | 528.9시간 · 22.0일 · 66.1근무일 | 1,164.5시간 · 48.5일 · 145.6근무일 |

#### 예상 총시간의 셈

- **WebGPU**는 준비와 구현 73.44시간 + 검수 48.62시간 ≈ **122.1시간**이다.
- **유니티 웹**은 공통 484.17시간 + 웹 연결 2.34시간 + 검수 22.47시간 ≈ **509.0시간**이다.
- **유니티 네이티브**는 공통 484.17시간 + 앱 연결 7.03시간 + 검수 12.84시간 ≈ **504.0시간**이다.
- **유니티 둘 다**는 공통 484.17시간 + 웹 24.81시간 + 네이티브 19.87시간 ≈ **528.9시간**이다. 웹과 네이티브 각각의 합계에서 공통분을 한 번 빼도 같다.

가장 불확실한 값은 같은 그림을 맞추는 횟수와 새 언어로 옮기는 속도다. 예컨대 WebGPU 재질 작업 90건을 한 번 더 해야 하면 90 × 2,451초 ≈ **61.3시간**이 더 든다. 유니티 공통 99,750줄을 옮기는 데 100줄당 1,700초의 두 배가 걸리면 **471.0시간**이 더 든다. 반대로 도형 생성기를 더 재사용하면 1만 줄을 덜 옮길 때마다 약 47.2시간이 줄어든다. 이 변동 예시는 표에 다시 더하지 않았다.

## 읽은 범위와 확인하지 못한 것

### 원문과 자료를 확인한 범위

운영판 `11f85dedf`와 개발판 `730a65670`을 기준으로 삼았다. 파일 목록과 Git 객체에는 경로·바이트·줄·함수·호출·참조를, 읽은 순서와 판단에는 468개 구간을 135묶음으로 나눠 파일별 줄 범위와 주의할 점을 남겼다. 목록을 만든 코드는 자바스크립트 구문을 분석하고 원문과 Git 객체를 대조한다. 줄 끝에 줄바꿈이 없어도 마지막 줄을 한 줄로 셌다.

| 두 소스 폴더의 분류 | 파일 | 줄 | 확인 방법 |
| --- | ---: | ---: | --- |
| `game-map/src` 제품 자바스크립트 | 822 | 87,836 | 원문 전체와 구문 구조, 모듈·그래픽 호출·수명 확인 |
| `game-mode/src` 제품 자바스크립트 | 142 | 18,970 | 원문 전체와 구문 구조, 지도에 연결할 때 바뀌는 참조 확인 |
| 시험과 시험용 코드 | 385 | 44,738 | 원문 전체와 구문 구조 확인. 실행한 시험은 아래 구분을 따름 |
| 화면 양식·문구·기타 원문 | 28 | 2,564 | 화면 양식 17, 일반 글 9, 포함 파일 1, 설명 1 |
| JSON 자료 | 676 | 45,797 | 전체를 읽어 구조를 풀고 값과 배열을 순회. 모든 숫자·문장을 하나씩 육안 대조하지는 않음 |
| **전부** | **2,053** | **199,905** | 두 폴더 안에서 파일 읽기와 구문 해석에 실패한 목록은 비어 있다. |

**읽지 못한 제품 코드 파일은 없다.** 개별 내용을 한 줄씩 읽은 범위는 JSON을 제외한 1,377개 154,108줄이다. 목록의 분류가 `json`인 676개가 자동 확인 범위다. 소스 폴더 밖의 운영 서버 상태, 관리자가 저장한 실제 값과 배포 파일 전체는 이 목록의 대상이 아니다. 운영판이라는 표기는 과제에 적힌 버전과 커밋을 가리킨다.

### 실행 결과와 해석의 한계

- 기존 시험은 모형·파괴 32, 표시 문구 32, 소리 49, 저장·수명 96, 전투 순서 1, 편집·자료 75, 화면·복구 99, 그리기 91, 사전 준비·그림자·소리 65, 조각·자원·물 162로 **선택한 702건이 통과**했다. 실패와 건너뛴 건은 0이다. 두 소스 폴더의 모든 시험을 실행하지는 않았다.
- 이번 진단 조건에 맞춘 별도 검사 **31건**도 통과했다. 원래 함수의 배열·명령·형태·순서, 서로 달라져야 하는 반례도 검사했다. 예컨대 위치만 보고 벽 검색을 건너뛰면 원본과 달라지는 점을 확인했다. 이 통과 수에 화면의 화질이나 프레임 통과는 들어 있지 않다.
- 실제 휴대폰과 태블릿을 쓰지 않았다. 새 브라우저 비교는 대기 중 취소했다. 다른 담당자가 재 둔 수치와 이 맥에서 코드로 확인한 호출 수·자료량을 분리했다. v1.0.71 같은 전투의 새 엔진별 실제 표시 간격, GPU 장별 시간, 발열 뒤 메모리 최고치, 전 기기별 장치 생성·복귀 성공률은 없다.
- 이 맥에 설치된 유니티 6000.3.20f1에는 맥·iOS·안드로이드용 모듈이 보였고 웹과 윈도용 모듈은 확인되지 않았다. 현재 저장소에 유니티 실행판으로 비교할 프로젝트가 없었다. 유니티를 열거나 빌드하지 않았다. 두 안 모두 새 장면을 기기에 올려 원본의 그림·움직임·음질과 대조하지 못했다.
- 최종 범위 지시에 따라 출발 지점별 첫 적재 용량을 새로 합산하는 조사에는 착수하지 않았다. 서울 전체의 자료 길이와 일부 조각의 배열 크기를 첫 전송량으로 쓰지 않았다. 제품·정본·브랜치·작업 사본·전역 설정은 고치지 않았고 커밋·푸시·배포도 하지 않았다.

### 검토 항목을 어떻게 적용했는가

| Three.js 검토 분야 | 확인한 결과 |
| --- | --- |
| 도형 | 건물 축, 담장, 모형 색인과 정점에서 정밀도·기울기·분리 범위를 대조했다. |
| 재질 | 세 지점의 벽과 파편에서 도형과 재질의 차이를 구분했다. |
| 무늬 | 길 그림의 전환 전후 크기와 색 오차, 줄이는 단계를 확인했다. |
| 조명 | 계절·해 위치와 창의 점등, 움직일 때의 그림자 교체를 대조했다. |
| 셰이더 | 88파일의 생성·대입·조각 변경과 두 언어 코드 생성을 확인했다. |
| 후처리 | [색과 깊이](../game-map/src/world-real/film.js), 물 거울·길 반사·안개·번짐의 순서와 계산 횟수를 셌다. |
| 움직임 | 전투 걸음과 난수, 벽 반환과 5초 경계를 검사했다. |
| 성능 | 명령 수, 연기 면적과 두 버전의 시간을 서로 다른 자료로 취급했다. |

## 출처

### 저장소 기록과 비교 자료

줄을 가리키는 링크는 읽은 판인 v1.0.71의 커밋 `11f85dedf`로 고정했다.

- 과제 원문, 담당자 작업판, 기존 3D 분석, 아이폰 에어 12월 24일 기록, 12월 27일 40채 장면을 포함한 두 판의 기록을 비교했다.
- [그리기 전략](../design/RENDERING-STRATEGY-CANON.md), [그래픽 기준](../design/GRAPHICS-RENDERING-CANON.md), [전투 기준](../design/BATTLE-CANON.md), [장애와 수정 이력](../TROUBLESHOOTING.md), [전투 코드 설명](../game-mode/README.md)에서 목표와 실제 측정 조건을 구분했다.
- [다른 서울 지도 분석](LQM-ANALYSIS-20261219.md)과 [12월 19일 전투 계획](GAME-MODE-PLAN-20261219.md)은 현행의 그림 크기·조각 수·시간 처리와 대조했다. [조각 함수 분리](MAP-MODULES-20261224.md), 커밋별 구간, 이전할 파일별 분량으로 일정을 계산했다.

### 공식 문서와 릴리스 날짜

한국 시각 **2026년 12월 27일**에 확인했다. 날짜가 공개된 글은 발표·수정일을, 계속 바뀌는 설명서는 확인일과 참조한 판을 썼다.

| 구분 | 날짜 | 직접 확인한 자료 |
| --- | --- | --- |
| 사파리 | 2025-09-15 | [WebKit의 사파리 26.0 발표](https://webkit.org/blog/17333/) |
| 크롬 | 2023-04-06, 2024-01-18, 2025-10-17 수정 | [크롬 113 지원 발표](https://developer.chrome.com/blog/webgpu-release), [안드로이드 지원 시작](https://developer.chrome.com/blog/new-in-webgpu-121), [그래픽 가속과 장치 제한](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips) |
| 크롬·엣지 호환 모드 | 2026-02-25 발표, 2026-03 출시 기록 | [크롬 146의 WebGPU 안내](https://developer.chrome.com/blog/new-in-webgpu-146), [크롬 146](https://developer.chrome.com/release-notes/146), [엣지 146](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/release-notes/146) |
| 갤럭시 | 2026-08-14 변경, 2026-12-27 확인 | [크로미엄 변경 이력](https://chromium.googlesource.com/chromium/src/%2B/8f1daba98a6edf8bd87f3a8cedf956381cfb7223), [확인 당시의 장치 제한](https://chromium.googlesource.com/chromium/src/gpu/%2B/HEAD/config/webgpu_blocklist_impl.cc#164) |
| 앱의 웹 화면 | 2026-12-27 확인 | [타우리 2의 기기별 웹뷰](https://v2.tauri.app/reference/webview-versions/), [마이크로소프트 WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/index) |
| Three.js | TSL 2026-06-24 수정, 187판 2026-10-30, 안내서 2026-12-27 확인 | [187판 변경 기록](https://github.com/mrdoob/three.js/releases/tag/r187), [새 렌더러 안내](https://threejs.org/manual/pages/webgpurenderer), [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html), [TSL](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language), [기존 렌더러의 노드 연결](https://threejs.org/docs/pages/WebGLNodesHandler.html) |
| 그래픽 규격 | WebGPU 2026-11-16 권고 후보 초안, 나머지는 2026-12-27 확인 | [WebGPU의 자원·복사·읽기·장치 상실](https://www.w3.org/TR/webgpu/), [WGSL](https://www.w3.org/TR/WGSL/), [OpenGL ES의 경계 계산](https://github.com/KhronosGroup/OpenGL-Refpages/blob/main/es3.0/smoothstep.xml) |
| 유니티 6.3 | 6000.3.20f1은 2026-07-16 출시, 문서 2026-12-27 확인 | [설치판 변경 기록](https://unity.com/releases/editor/whats-new/6000.3.20f1), [기기 조건](https://docs.unity3d.com/6000.3/Documentation/Manual/system-requirements.html), [웹 브라우저 조건](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-browsercompatibility.html), [모바일 표시 간격](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Application-targetFrameRate.html) |
| 유니티 6.3 웹 | 2026-12-27 확인 | [메모리](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-memory.html), [스레드·자료 처리](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-technical-overview.html), [실험 단계 WebGPU의 제한](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/develop/graphics/web-gpu/limitations) |

근거 파일은 저장소에 넣지 않았다.

## Claude 의견 (2026-12-28)

뜨거운 탑뷰의 앱 GPU 시간은 후속 Metal 기록에서 확인했다. 가장 느린 "낮고 멀리"의 앱 GPU 시간은 직접 측정을 기다린다. [2026-12-29 정정](#2026-12-29-정정)

**웹은 Three.js를 유지하고, 유니티는 아이폰에서 전투 한 장면을 그리는 시험 하나부터 한다.** 그 시험이 [합격 기준](#가장-먼저-할-시험)을 넘으면 앱만 유니티 네이티브로 단계마다 옮기고, 못 넘으면 유니티를 그만둔다. 시험을 시작하기 전에 지금 게임에서 뜨거운 아이폰의 GPU 시간을 재고, 20ms를 넘으면 셰이더를 먼저 고친다.

- 유니티 네이티브 60프레임은 맥(M4 Pro)과 갤럭시 S25 FE에서 된다고 본다. 아이폰, 아이패드, 윈도는 모른다. 모두 추정이다.
- 유니티 웹 60프레임은 아이폰 사파리와 갤럭시 크롬에서 안 된다고 본다. 나머지는 모른다.
- 유니티 네이티브는 메인 스레드의 계산 시간을 줄이고, GPU가 화면을 칠하는 시간은 남긴다. 맥은 메인 스레드가 막아서 이득이 크다. 아이폰은 GPU가 막는다고 짐작하며, 그러면 이득이 맥보다 작다.
- 옛 유니티 프로젝트는 모형을 새로 만들고, 완성한 하나가 없는데 수를 늘리고, 게임 화면 대신 검사 결과를 봐서 실패했다. 8월까지는 Claude가 그렇게 했다. 이번에는 지금 게임이 만든 도형을 그대로 내보내므로 모형을 만드는 단계가 없다.

### 아스트라와 다른 점

| 아스트라의 문장 | Claude의 의견 |
| --- | --- |
| "유니티 웹과 네이티브의 전 플랫폼 최저 45프레임 판정도 ‘아니오’입니다." | 이 "아니오"는 기기에서 잰 기록이 없다는 뜻이다. 못 한다는 증거를 찾은 판정은 아니다. 그래서 60프레임을 플랫폼마다 `된다고 본다`, `안 된다고 본다`, `모른다`로 다시 답했다. |
| "Three.js·WebGL2를 유지하는 안을 권합니다." | 웹은 같은 의견이다. 앱은 다르다. 맥 앱에서 메인 스레드가 한 장에 16.6ms, GPU가 약 9ms를 썼다. 맥에서는 네이티브가 줄이는 쪽이 더 큰 몫이므로 시험할 값어치가 있다. 아이폰은 GPU 시간을 먼저 재고 시험한다. |
| "유니티 네이티브 229.3·504.0·1,109.7시간" | 이 시간을 계획에 쓰지 않는다. 까닭은 [기간](#기간)에 있다. |
| 네이티브 표에 맥·윈도·아이폰·아이패드만 있다. | 갤럭시 앱을 더했다. 갤럭시는 CPU가 막는 기기라 네이티브의 이득이 가장 크다. |

### 60프레임을 지킬 수 있는가

60프레임은 한 장 16.7ms다. 기준은 가장 바쁜 전투가 이어져 기기가 뜨거워진 뒤에도 표시 간격의 p95(느린 5%의 경계)가 16.7ms 안에 드는 것이다. 유니티로 이 게임을 그려 잰 값은 없다. 아래 판정은 모두 지금 게임의 측정값에서 나온 추정이다.

#### 유니티 네이티브

| 플랫폼 | 판정 | 나온 숫자 |
| --- | --- | --- |
| 맥(M4 Pro) | 된다고 본다 | 2026-12-28, 지금의 맥 앱, 1920×1080, 최대 웨이브 120초 한 번. 평균 50.5프레임이고 한 장에 메인 스레드 16.6ms, GPU 약 9ms다. GPU는 16.7ms까지 7ms 넘게 남았고, 메인 스레드 몫은 네이티브에서 줄어드는 몫이다. 유니티의 렌더 스레드가 쓸 시간은 재지 않았다. M4 Pro보다 느린 맥은 재지 않았다. |
| 갤럭시 S25 FE | 된다고 본다 | 2026-12-27, 크롬, 전투 기록 3,903장. 한 장 33~37ms 가운데 자바스크립트로 그리는 일이 24.6ms다. 그림의 배율을 1배에서 2배로 올려도 초당 장수가 배율을 따라가지 않았고, 멈춘 전투를 한 장 17.0ms에 그린 기록도 있다([정본, 2026-12-26 기록](../design/RENDERING-STRATEGY-CANON.md#휴대폰에서-해-본-속도-고침)). 그 장면의 GPU 시간은 17.0ms를 넘지 않았다는 뜻이다. 움직이는 전투의 GPU 시간은 따로 재지 않았다. 뜨거울 때 GPU만 16.7ms를 넘으면 이 판정은 틀린다. |
| 아이폰 에어 | 모른다 | 2026-12-28, 지금의 아이폰 앱, 1440×663, 최대 웨이브. 첫 60초 시험은 평균 27.8프레임, 메뉴까지 누른 120초 시험은 평균 23.6프레임이고 가장 느린 "낮고 멀리" 시점이 20.3프레임(49.3ms)이다. 전투를 멈춘 화면도 36.0프레임(27.8ms)이다. 당시에는 [스레드별 시간](#아이폰에서-막는-곳)으로 GPU 병목을 짐작했다. 후속 측정은 뜨거운 탑뷰까지다. "낮고 멀리"의 앱 GPU 시간을 기다린다. [2026-12-29 정정](#2026-12-29-정정) |
| 아이패드 에어 M2 | 모른다 | 이 기기에서 GPU 시간을 잰 값이 없다. v1.0.67을 M4 Pro 크롬에서 아이패드 크기(1440×1000)로 돌렸을 때 GPU 중앙값이 10.6ms였다. GPU 코어 수(M4 Pro 16개 또는 20개, 아이패드 9개)로만 옮기면 19~24ms다. |
| 윈도 | 모른다 | 지원할 가장 느린 PC를 정하지 않았고 잰 값도 없다. 기준 PC 한 대를 정하고 거기서 GPU 시간을 재면 답이 나온다. |

아이폰도 같은 방법으로 어림했다. M4 Pro에서 휴대폰 크기의 전투를 그린 GPU 시간은 가까운 시점 3.13~4.51ms, 가장 높은 시점 4.54~6.48ms다([정본, 2026-12-27](../design/RENDERING-STRATEGY-CANON.md#먼지가-칠하는-넓이)). 아이폰 에어의 GPU는 5코어라 코어 수로 옮기면 가까운 시점 10~18ms, 높은 시점 15~26ms다. 칩의 세대, 클록, 발열을 넣지 않은 셈이다. 높은 시점은 16.7ms에 걸치거나 넘는다. **뜨거운 아이폰의 GPU 시간이 14ms 아래면 엔진 전환으로 60프레임이 된다고 본다. 14~20ms면 [GPU 몫을 줄이는 설계](#어떻게-만들면-60프레임이-되는가)까지 넣은 시험이 답을 정한다. 20ms를 넘으면 그림을 바꾸지 않고는 안 된다고 본다.** 세 경우 모두 메인 스레드와 렌더 스레드가 아래 한도 안에 든다는 조건이 붙는다. 14ms와 20ms는 Claude가 정한 경계다.

#### 유니티 웹

| 플랫폼 | 판정 | 까닭 |
| --- | --- | --- |
| 아이폰 에어 사파리 | 안 된다고 본다 | 지금 전투를 멈춘 화면이 27.8ms다. 유니티 웹도 같은 WebKit의 WebGL2로 그리므로 화소와 버텍스 비용이 남고, 드로우콜(draw call, CPU가 GPU에 메쉬 하나를 그리라고 시키는 한 번)을 브라우저에 넘기는 비용도 남는다. |
| 갤럭시 크롬 | 안 된다고 본다 | 막는 것이 드로우콜을 처리하는 CPU다. 유니티 웹은 이 일을 브라우저 안에서 계속한다. 지금의 구간 묶음까지 쓰지 못하면 [호출이 는다](#웹에서-드로우콜이-얼마나-느는가). |
| 아이패드 에어 M2 사파리 | 모른다 | 이 기기의 CPU와 GPU 시간을 나눠 잰 값이 없다. |
| 맥 크롬·사파리 | 모른다 | GPU 약 9ms는 들어간다. 메인 스레드 16.6ms 가운데 전투 셈은 줄고 WebGL 전달은 남는데, 두 몫을 가른 값이 아직 없다. |
| 윈도 크롬·엣지 | 모른다 | 기준 PC와 잰 값이 없다. |

공개된 유니티 웹의 아이폰 측정으로는 2023년 2월 글 하나를 찾았다. 아이폰 13, iOS 16.2에서 12프레임이었고 사파리의 "WebGL on Metal"을 끄면 60프레임이 됐다고 한다. 해상도가 없고 iOS도 오래돼 판정에 쓰지 않았다. [유니티 포럼](https://discussions.unity.com/t/unity-webgl-poor-rendering-performance-on-ios-16-x-safari/908889)

### 유니티로 옮기면 없어지는 것, 남는 것, 생기는 것

| 구분 | 지금 드는 몫 | 유니티 네이티브 | 유니티 웹 |
| --- | --- | --- | --- |
| 드로우콜을 만들고 넘기기 | 갤럭시 한 장에서 드로우콜 처리 13.5ms, 물체 훑기 2.9ms, 그림자 1.7ms, 구간 고르기 1.1ms(2026-12-27). 맥 앱은 메인 스레드 16.6ms 안에 들어 있고 따로 가른 값이 없다. 아이폰 에어는 메인 스레드에서 WebGL 명령을 넘기는 데 0.7~0.8ms, GPU 프로세스에서 그 명령을 처리하는 데 9.4~15.8ms다(2026-12-28) | 갤럭시와 맥은 메인 스레드에서 빠진다. 아이폰은 메인 스레드에서 빠지는 몫이 작고, GPU 프로세스의 일이 없어진다. 세 기기 모두 렌더 스레드(render thread, 그래픽 API 호출만 맡는 스레드)가 그래픽 API를 직접 부른다. 거기서 몇 ms가 되는지는 모른다 | 브라우저에 넘기는 일이 남는다 |
| 전투 셈과 행렬 | 갤럭시에서 전투 셈 4.3ms, 지도 갱신 1.8ms, 조각 짓기 1.4ms, 유닛 행렬 1.3ms. 아이폰 에어는 그릴 것을 고르는 일까지 합친 자바스크립트가 7.6~14.5ms | 기계어로 바뀌고 여러 코어로 나뉜다 | 6000.3은 C# 스레드 하나에 남는다. 6000.7은 Burst로 바꾼 셈만 여러 스레드로 나뉜다 |
| 자바스크립트 메모리와 사본 | 1600×900 전투를 시작할 때 맥 앱 4,890MB. 그 가운데 자바스크립트 1,175MB, GPU에 올리고도 들고 있는 도형 배열 722MB | 자바스크립트 몫이 없어진다. 자를 도형의 원본은 남긴다 | 브라우저와 유니티 힙이 함께 메모리를 쓴다 |
| 화소마다 하는 색 계산 | 아이폰 에어에서 모든 재질을 한 색으로 칠하면 32.6 → 18.7ms. 짧은 시험이고, 뜨거운 상태의 긴 시험에서는 빨라지지 않았다([정본](../design/RENDERING-STRATEGY-CANON.md#아이폰-에어)) | 같은 식이면 남는다 | 남는다 |
| 트리스(tris, 장면의 삼각형 수) | 아이폰 에어에서 100만마다 약 6.4ms, 전투 본 화면 약 77만에 약 5ms. 단순한 재질로 한 바퀴 잰 값에서 계산했다 | 같은 도형이면 남는다. 가려진 건물을 미리 빼면 준다 | 남는다 |
| 후처리 | M4 Pro 크롬의 2880×1326 그림에서 1.40ms로 항목 가운데 1위 | 합칠 수 있는 단계만 준다 | 남는다 |
| 새로 생기는 것 | 없음 | C# 전투 코드, HLSL 셰이더, 플랫폼마다 다른 빌드, 엔진의 기본 비용 | 네이티브와 같고, 엔진 파일을 내려받는 양과 연속된 힙이 더해진다 |

#### 아이폰에서 막는 곳

**당시 가설은 아이폰 에어에서 GPU가 병목이라 네이티브로 옮겨 얻는 이득이 맥보다 작다는 것이었다.** 2026-12-28에 당시 아이폰 앱으로 최대 웨이브 전투를 한 번 돌리며 Time Profiler(스레드마다 계산한 시간을 재는 애플 도구)로 쟀다. 단위는 한 장의 ms다.

| 시점과 상태 | 잰 장 수 | 표시 간격 | 메인 스레드가 계산한 시간 | 그 가운데 자바스크립트 | 그 가운데 WebGL 명령 넘기기 | GPU 프로세스의 WebGL 처리 스레드 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 탑뷰, 식은 상태 | 771 | 19.5 | 10.6 | 7.6 | 0.7 | 9.4 |
| 탑뷰, 뜨거운 상태 | 773 | 39.2 | 14.8 | 10.3 | 0.8 | 11.9 |
| 낮고 멀리 | 40 | 51.6 | 20.4 | 14.5 | 0.8 | 15.8 |

- **짐작의 근거:** 두 스레드는 동시에 돌고, 어느 쪽도 표시 간격을 채우지 못한다. 뜨거운 탑뷰에서는 두 시간을 더해도 26.7ms라 39.2ms에 12.5ms가 모자란다. 이 회차에서는 GPU 시간을 직접 재지 않았다.
- **네이티브가 줄이는 몫:** 메인 스레드의 자바스크립트와 GPU 프로세스의 WebGL 처리다. "낮고 멀리"는 메인 스레드만 20.4ms라 60프레임을 내려면 이 몫도 줄여야 한다. 40장만 잰 값이다. GPU가 막고 있으면 이 몫을 줄여도 표시 간격은 GPU 시간 아래로 내려가지 않는다.
- **그리기 호출 7.4~12.6ms:** 같은 날 다른 시험에서 자바스크립트가 그리기 함수를 부르고 돌아올 때까지 걸린 시간이다. 위 표에서 명령을 넘기는 계산은 0.8ms 이하다. 나머지는 대부분 앞선 명령이 처리되기를 기다린 시간이라고 짐작한다. 기다린 시간은 네이티브로 옮긴다고 그만큼 줄지 않으므로, 한 장에서 이 값을 빼서 네이티브의 속도를 셈할 수 없다.

##### 2026-12-29 정정

아이폰 에어 앱의 후속 Metal System Trace에서 뜨거운 탑뷰 16초(331장)를 기록했다. 한 장은 약 49ms였고, 이 앱이 GPU를 쓴 시간은 약 18ms(37%)였다. 버텍스 12.2ms와 화소 13.0ms는 겹쳐 돈다. 앞 표의 11.9ms는 별도 Time Profiler 회차에서 GPU 프로세스의 WebGL 스레드가 CPU에서 실행된 시간이다. 프레임 지연을 가리려면 웹 메인 스레드와 WebGL 스레드, GPU가 같은 장에서 겹친 때와 화면 제출 대기를 함께 봐야 한다. [프레임 인계 기록](FRAME-HANDOVER-20261228.md#확인한-것)

캔버스를 화면에 내보낼 때 웹 메인 스레드가 평균 8.4ms 멈춘 것은 별도 333장 기록이다. 최저 시점인 "낮고 멀리"에서 직접 잰 값은 위 표의 표시 간격과 스레드 실행 시간이다. 그 시점의 앱 GPU 실행과 화면 제출 대기는 같은 장에서 따로 재야 한다. 탑뷰의 18ms는 당시 의견의 14~20ms 구간에 들며, 아이폰 에어에서 유니티가 60프레임을 지킬지는 해당 시점의 기록과 유니티 시험 결과를 기다린다.

#### 웹의 스레드와 서버 헤더

- **6000.3 LTS:** C#은 스레드 하나에서만 돈다. [6000.3 기술 제약](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/intro/technical-overview)
- **6000.6과 6000.7 LTS:** 일반 C#은 그대로 스레드 하나다. Burst(C#의 일부 문법을 기계어로 바꾸는 유니티 컴파일러)로 바꾼 작업만 여러 스레드에서 돌고, 작업은 메인 스레드에서 맡겨야 한다. 6000.6은 유니티가 지원을 끝낸 판이다. [6000.7 Burst 스레드](https://docs.unity.com/en-us/engine/6000.7/manual/platform-specific/webgl/develop/web-multithreading/burst)
- **필요한 헤더:** `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: cross-origin`이다. [6000.7 스레드 설정](https://docs.unity.com/en-us/engine/6000.7/manual/platform-specific/webgl/develop/web-multithreading/intro)
- **우리 웹 서버:** 지금은 그대로 쓰지 못한다. 아이폰 사파리가 새 프로세스에서 열게 하려고 화면을 열 때마다 첫 헤더를 `same-origin`과 `same-origin-allow-popups`로 번갈아 보내고, 둘째 헤더는 보내지 않는다. [지금 응답](../cloudflare/fresh-page.mjs) 스레드를 켜려면 첫 헤더를 고정해야 하므로, 앞 화면의 메모리가 남아 탭이 닫히던 고장을 다른 방법으로 막아야 한다.
- **타우리 앱:** 설정으로 두 헤더를 보내는 기능이 있다. [타우리 문서](https://v2.tauri.app/security/http-headers/) 아이폰 앱의 주소(`tauri://localhost`)에서 스레드가 실제로 열리는지는 모른다. 앱에서 `self.crossOriginIsolated`를 읽으면 알 수 있다.
- **메모리:** 웹의 가비지 수거는 세 판 모두 장 끝에만 돈다. 힙의 상한은 6000.3이 4GB, 6000.7이 16GB이고, 브라우저가 연속된 메모리를 내주지 못하면 앱이 죽는다. [6000.7 메모리](https://docs.unity.com/en-us/engine/6000.7/manual/platform-specific/webgl/develop/memory)

#### 웹에서 드로우콜이 얼마나 느는가

지금 지도는 `WEBGL_multi_draw`로 여러 구간을 호출 하나에 담는다. 유니티 웹이 이 확장을 쓰는지는 유니티 문서에서 찾지 못했다. 쓰지 않는다고 놓고 셌다.

- **SRP Batcher:** 같은 셰이더를 쓰는 드로우콜의 준비 시간을 줄인다. 드로우콜의 수는 줄이지 않는다. [SRP Batcher](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/reduce-draw-calls-urp/srpbatcher/srpbatcher)
- **인스턴싱:** 같은 메쉬를 되풀이할 때만 합친다. 가로등과 나무는 지금도 인스턴싱으로 그린다. 지도 구간은 모양이 모두 달라 합쳐지지 않는다.
- **셈:** 휴대폰 전투의 지도 반경 440m, 세로 시야각 50도, 1440×663이면 화면에 드는 땅은 약 15만㎡이고 64m 구간으로 37~50칸이다. 구간으로 나누는 메쉬는 14종류, 걸치는 지형 타일은 4개로 놓았다. 지금은 14 × 4 = 56번이고, 구간마다 부르면 14 × 37~50 = 518~700번이다. **462~644번이 는다.** "낮고 멀리" 시점의 2,813번은 3,275~3,457번이 된다. 화면에 안 보이는 쪽과 1~2화소짜리 트리스를 빼는 지금의 고르기를 그대로 하면 구간이 더 잘게 나뉘어 이보다 는다.

### 어떻게 만들면 60프레임이 되는가

**유니티 6000.7 LTS, URP(Universal Render Pipeline, 모바일까지 쓰는 유니티의 렌더 파이프라인), Forward+로 정한다.** 6000.7.0f1은 2026-12-09에 나온 정식판이고 LTS다. 12월 18일에 고친 지원 기간 표에서 최신은 12월 17일의 6000.7.1f1이고 지원은 2028-12-09까지다. [유니티 발표](https://unity.com/blog/unity-6.7-lts-is-now-available) · [6000.7.0f1 기록](https://unity.com/releases/editor/whats-new/6000.7.0f1) · [지원 기간](https://endoflife.date/unity) 6000.3 LTS는 2027년 12월에 지원이 끝난다. Forward+는 아래 GPU Resident Drawer의 조건이다. 이 맥에는 6000.3.20f1만 있으므로 시험을 시작할 때 6000.7을 설치해야 한다.

#### 한 장 16.7ms를 나누는 계획

아이폰 에어, 1440×663 기준의 목표값이다. 잰 값은 없다. 메인 스레드, 렌더 스레드, GPU는 함께 돌므로 셋이 각각 한도 안에 들면 된다.

| 도는 곳 | 한도 | 나눈 몫 |
| --- | ---: | --- |
| 메인 스레드 | 8.0ms | 전투 셈 모으기 3.0, 그릴 것 고르기 1.5, 유니티 기본 1.5, 지형 타일 교체 1.0, HUD 1.0 |
| 렌더 스레드 | 8.0ms | 그래픽 API 호출 |
| GPU | 14.0ms | 본 화면 9.0, 후처리 2.0, 먼지·불길·연기 1.5, 그림자 1.0, HUD 0.5 |

#### 무엇이 어느 비용을 줄이는가

| 방법 | 줄이는 비용 | 우리 게임에서 쓰는 곳 | 조건과 남는 문제 |
| --- | --- | --- | --- |
| 렌더 스레드 | 메인 스레드의 그래픽 API 호출 | 전체 | iOS와 안드로이드에 설정이 있다. [iOS 설정](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/getting-started/class-player-settings-ios) |
| BatchRendererGroup(그릴 목록을 직접 만들어 넘기는 유니티 API) | 물체 훑기, 드로우콜 준비 | 건물, 땅, 길처럼 모양이 모두 다른 지도 구간. 인덱스 버퍼의 시작 위치와 개수를 정해 부르는 명령이 있어 지금의 구간 고르기를 옮길 수 있다 | 이 명령은 버텍스를 셰이더가 직접 읽어야 한다. [명령 구조](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rendering/batchdrawcommandprocedural) |
| GPU Resident Drawer(같은 메쉬를 GPU에서 묶어 그리는 URP 기능) | 되풀이되는 물건의 드로우콜 | 가로등, 신호등, 나무, 주차 차량, 같은 종류의 적 | 컴퓨트 셰이더가 필요하고 OpenGL ES는 뺀다. GPU 일은 조금 는다. [조건](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/reduce-draw-calls-urp/reduce-rendering-work-on-cpu/gpu-resident-drawer) |
| GPU 가림 판정 | 다른 건물 뒤에 숨은 트리스 | "낮고 멀리", "낮고 가까이" 시점 | 탑뷰에서는 가려지는 것이 적다. 효과가 작으면 오히려 느려진다. [설명](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/gpu-culling) |
| SRP Batcher | 재질이 다른 드로우콜의 준비 | 전차와 적의 부품 | 재질값을 정해진 버퍼 하나에 둬야 한다 |
| Job System과 Burst | 전투 셈, 행렬, 구간 고르기, 잔해 낙하 | 적의 움직임, 탄, 파편, 지형 타일 짓기 | 난수를 부르는 순서가 바뀌면 전투 결과가 달라진다 |
| 타일 메모리에서 패스 합치기 | 같은 화소만 읽는 후처리가 메모리를 오가는 비용 | 안개, 색 보정 | Metal과 Vulkan에서 된다. 번짐과 젖은 길 반사는 옆 화소를 읽으므로 합치지 못한다. [설명](https://docs.unity.com/en-us/engine/6000.3/manual/render-pipelines/universal-render-pipeline/customizing-urp/render-graph/frame-data/framebuffer-fetch) |
| 텍스처 배열 | 재질 전환 | 창, 간판, 벽 마감 | 지금 게임도 창 그림에 쓴다. 새로 얻는 몫은 적다 |
| 그림자 캐시 | 섀도우맵 다시 그리기 | 건물과 땅 | 지금 게임도 쓴다. 같은 규칙으로 옮긴다 |
| 파괴용 도형 미리 만들기 | 큰 건물이 무너지는 순간의 멈춤 | 지형 타일을 열 때 작업 스레드에서 층마다 잘라 둔다 | 평균 프레임보다 튀는 한 장을 줄인다. 메모리는 는다 |
| 절반 정밀도 | 화소마다 하는 색 계산 | 색과 거칠기 | 색의 끝자리가 달라져 화면 대조가 필요하다. Three.js에서도 할 수 있다 |

아이폰의 GPU 몫을 줄이는 방법 가운데 유니티에서만 되는 것은 GPU 가림 판정과 타일 메모리 합치기다. 절반 정밀도, 땅 색 계산 줄이기, 번짐을 작은 그림에서 합치기는 지금 게임에서도 할 수 있다. 이 방법들이 뜨거운 아이폰에서 줄이는 ms는 모두 재지 않았다. 색 계산을 없앤 시험이 짧게 잴 때와 길게 잴 때 다르게 나왔으므로, 앞의 셋은 뜨거운 상태에서 하나씩 잰 뒤에 넣는다. 화면이 [화면 합격](#가장-먼저-할-시험)을 넘지 못하는 방법은 쓰지 않는다.

#### 그대로 옮길 것과 새로 짤 것

- **그대로 옮긴다:** 지금 생성기가 낸 버텍스, 인덱스, 행렬, 건물 번호. 텍스처 원본. 색, 빛, 안개, 물결 식의 결과. 전투의 수치와 난수 순서.
- **새로 짠다:** 그리는 순서, 묶는 단위, 패스 구성, 재질값을 담는 버퍼, 가림 판정, 지형 타일을 여는 순서.

#### 공개된 사례

기기, 해상도, 프레임이 함께 적힌 것은 하나를 찾았다. 유니티로 만든 원신이 아이폰 16 프로 맥스, 1728×797에서 32분 동안 평균 약 59프레임이었다는 개인 측정이다. 화소가 우리의 1.44배다. 원문은 열리지 않아 검색 요약으로 읽었다. 요약에는 같은 게임이 30분 평균 49프레임이었다는 다른 측정도 있다. [개인 측정](https://x.com/DameTechChannel/status/1844254696841617599) 도시가 부서지는 게임은 아니므로, 이 급의 화소 수를 유니티가 아이폰에서 60프레임 가까이 그린 예로만 쓴다.

유니티의 공식 샘플은 갤럭시 A51에서 60프레임이라고 적었지만 해상도가 없다. [BatchRendererGroup 샘플](https://unity.com/en/blog/engine-platform/batchrenderergroup-sample-high-frame-rate-on-budget-devices) Megacity Metro와 Fantasy Kingdom에서는 기기별 측정값을 찾지 못했다. 도시, 파괴, 많은 유닛을 모두 갖춘 모바일 사례도 찾지 못했다.

### 옛 유니티 프로젝트는 왜 실패했는가

7월 21일부터 10월 14일까지의 기록에서 서로 다른 고장 60건을 찾아 일곱 종류로 나눴다. 문서와 커밋 글에 적힌 것만 셌고, 되풀이해 적힌 고장은 한 번으로 셌다. 8월까지의 커밋 166개 가운데 162개에 Claude가 공동 작성자로 적혀 있다. 9월부터는 Codex가 맡았다.

| 고장 | 건수 | 원인 | 이번에 막는 장치 | 막지 못하고 남는 것 |
| --- | ---: | --- | --- | --- |
| 재질·조명·그림자가 원본과 다름 | 11 | 제작 도구와 게임의 셰이더가 달랐다. 제작 도구에서 맞춘 색이 게임에서 틀어졌다 | 지금 게임이 GPU에 넘기는 마지막 셰이더를 꺼내 기계로 HLSL로 바꾼다. 같은 구도의 화면을 화소로 대조한다 | 그림자 필터, 반사, 후처리는 손으로 다시 짠다. 기기마다 계산 끝자리가 다르다 |
| 크기와 비율이 틀어짐 | 11 | 모형을 새로 만들며 치수를 다시 정했고, 부모의 배율이 겹쳐 적용됐다 | 완성된 버텍스를 세계 좌표의 미터로 내보낸다. 배율을 넣는 칸을 두지 않는다 | 움직이는 유닛은 부품마다 행렬이 있어 부품 단위로 대조해야 한다 |
| 검사가 틀리거나 고장을 못 잡음 | 10 | 검사가 숫자만 보고 게임 화면을 보지 않았다. 기준 그림이 저절로 바뀌기도 했다 | 화면의 합격은 같은 아이폰에서 찍은 두 게임의 화면을 견줘 정한다. 기준 그림은 지금 게임에서만 찍는다 | 움직이는 장면의 어색함은 사람이 녹화를 나란히 봐야 한다 |
| 면이 뒤집히거나 사라짐, UV 오류 | 9 | 블렌더에서 면을 깎고 합치고 삼각형으로 바꾸는 단계마다 면이 상했다 | 블렌더와 FBX를 거치지 않는다. 버텍스와 인덱스의 개수와 해시를 양쪽에서 대조한다 | 유니티가 메쉬를 최적화하거나 압축하면 순서가 바뀐다. 두 설정을 끈다 |
| 축·방향·피벗이 틀어짐 | 7 | 프로그램마다 축이 달라 물체마다 따로 고쳤다 | 축 변환을 내보내기 함수 한 곳에만 둔다. 좌우가 다른 시험 모형 하나로 먼저 확인한다 | 기울어진 담장은 위치·회전·배율로 못 적는다. 행렬을 그대로 넘긴다 |
| 만들었지만 게임에 안 붙거나 안 보임 | 7 | 완성한 전차가 없는데 적과 보스를 먼저 대량으로 만들었다. 설계만 적고 구현이라고 커밋한 것이 3건이다 | 첫 단계가 게임 카메라의 한 장면이다. 이 장면이 합격하기 전에는 다음 물건을 옮기지 않는다 | 규칙을 어기고 넓히는 것은 장치로 다 막지 못한다. 감독이 합격 그림을 직접 본다 |
| 여러 세션의 충돌과 되돌림 | 5 | 두 세션이 같은 파일을 함께 고쳤고, 옛 결과가 새 결과를 덮는 길이 있었다 | 한 번에 한 세션만 유니티 프로젝트를 고친다. 유니티 파일은 내보내기 결과로 다시 만들고 손으로 고치지 않는다 | 유니티가 파일을 저절로 다시 저장해 변경이 섞이는 일은 남는다 |

**Claude의 잘못은 셋이다.** 전차 하나가 게임 화면에서 합격하기 전에 적과 보스를 대량으로 만들었다. 같은 전차를 여섯 번 다시 만들면서 제작 도구의 그림을 보고 나아졌다고 판단했다. 설계 문서만 있는 일을 구현했다고 적었다.

**모형보다 검사와 문서를 바꾼 커밋이 많았다.** 8월까지의 커밋 166개 가운데 외형 자산을 바꾼 것은 32개, 검사와 작업 도구를 바꾼 것은 78개, 문서를 바꾼 것은 150개다. 한 커밋이 여러 곳을 바꾸면 각각 셌다. 어디에 몇 시간을 썼는지는 기록이 없어 모른다. 재질이 통째로 빠져 자홍색으로 나온 고장은 모든 검사를 통과했고, 스크린샷을 보고서야 찾았다.

### 모형을 다시 만들지 않는 방법

**지금 게임을 도형 생성기로 쓴다.** 브라우저 없이 지금 코드를 돌려 완성된 배열을 파일로 쓰고, 유니티는 그 파일을 읽어 메쉬를 만든다. 사람도 AI도 유니티나 블렌더에서 모형을 고치지 않는다. 모양을 바꿀 일이 생기면 지금 코드를 고치고 다시 내보낸다.

셰이더도 같은 길을 먼저 쓴다. 지금 코드에는 브라우저에 넘기는 마지막 셰이더 글을 가로채는 자리가 이미 있다. [공용 값 묶음](../game-map/src/world-real/frame-values.js) 거기서 글을 받아 변환기로 HLSL을 만든다. 유니티에 GLSL을 그대로 넣는 기능은 OpenGL에서만 되므로 아이폰의 Metal에는 쓰지 못한다. [유니티 GLSL](https://docs.unity.com/en-us/engine/6000.3/manual/materials-and-shaders/shaders/writing-custom/shader-writing/sl/sl-glslshader-programs) 변환은 아직 해 보지 않았다.

내보내기가 막히는 곳은 여섯이다.

| 막히는 곳 | 까닭 | 푸는 방법 |
| --- | --- | --- |
| [건물 절단](../game-map/src/battle/cut.js) | 무너질 때 합친 메쉬에서 한 채를 잘라 새 도형을 만든다. 어디가 언제 무너질지는 플레이하기 전에 정해지지 않는다 | 자르는 식을 C#으로 옮기고, 같은 건물에서 나온 배열을 지금 결과와 대조한다 |
| [재질 고치기](../game-map/src/render/merge.js) | 제품 파일 38개가 Three.js의 셰이더를 실행 중에 고친다. 원본 파일만 봐서는 마지막 셰이더를 알 수 없다 | 고친 뒤의 글을 위의 방법으로 받는다 |
| [구간 그리기](../game-map/src/world-real/part-spans.js) | WebGL 함수를 가로채 구간을 고른다. 유니티에는 같은 자리가 없다 | 고르는 식은 Burst로 옮기고 BatchRendererGroup에 넘긴다 |
| [후처리](../game-map/src/world-real/film.js) | 땅이 색의 넷째 값에 젖은 정도를 적고 후처리가 읽는다. URP의 기본 후처리는 이 값을 모른다 | 기본 후처리를 끄고 지금 식으로 패스를 만든다 |
| 간판과 글자 | 브라우저의 캔버스와 글꼴로 그린다 | 고정된 글은 그림으로 내보낸다. 관리자가 바꾸는 글과 네 언어는 유니티에서 다시 짠다 |
| 전투 코드 | 자바스크립트이고 `Math.random`을 부르는 제품 파일이 51개다 | C#으로 옮긴다. 난수를 고정한 같은 전투의 기록으로 결과를 대조한다. 가장 큰 일이고 첫 시험에는 넣지 않는다 |

아스트라가 센 좌표 정밀도, 상판 번호, 마감 값은 [위의 표](#원자료를-세어-본-결과)대로 지킨다.

### 가장 먼저 할 시험

**아이폰 에어에서 전투 60초의 기록을 유니티 네이티브로 되풀이해 그린다.** 전투 코드는 옮기지 않는다. 지금 게임에 기록기를 붙여 매 장의 행렬, 보이는 물체, 파괴 상태, 카메라, 시각을 저장하고 유니티가 그 순서대로 그린다. 그 60초에 잘려 나온 건물 조각의 도형도 파일로 저장한다. 지도 구간을 고르는 일은 유니티가 한다. 소리, HUD, 지형 타일 교체는 뺀다. 유니티 웹은 이 시험에 넣지 않는다.

**앞 단계: 지금 게임에서 뜨거운 아이폰의 GPU 시간을 Metal 기록으로 잰다.** 20ms를 넘으면 유니티 시험을 미루고 지금 게임의 셰이더를 먼저 고친다. 셰이더의 식은 유니티로 옮겨도 따라가므로 이 고침은 어느 엔진을 쓰든 남는다. 20ms 이하가 되면 아래 시험을 한다는 당시 계획이다. 탑뷰는 후속 기록에서 확인했고, "낮고 멀리"는 직접 측정을 기다린다. [2026-12-29 정정](#2026-12-29-정정)

| 항목 | 정한 값 |
| --- | --- |
| 장면 | 을지로의 최대 웨이브 전투, 건물이 부서지는 60초. 시점은 지금 가장 느린 "낮고 멀리"와, GPU 가림 판정이 덜 듣는 "탑뷰" 둘이다. 둘 다 합격해야 한다 |
| 화면 | 1440×663, 60Hz. 해상도와 효과를 낮추지 않는다 |
| 재는 때 | 기록을 25분 되풀이하고 마지막 5분을 잰다. 시점마다 두 번 한다. 지금 게임의 탑뷰가 식은 상태 19.5ms, 뜨거운 상태 39.2ms로 두 배 차이라서 짧게 재면 합격으로 잘못 나온다. 이 두 값은 추적기를 붙여 한 번 쟀고, 부서진 건물 수가 같았는지는 확인하기 전이다 |
| 속도 합격 | 표시 간격 p95 16.7ms 이하, 20ms를 넘은 장 1% 이하, GPU p95 13.5ms 이하, 메인 스레드 p95 3.0ms 이하, 렌더 스레드 p95 8.0ms 이하. 이 시험에서 빠진 전투 셈, HUD, 지형 타일 교체의 몫을 한도에서 뺀 값이다 |
| 화면 합격 | 같은 순간 30장을 같은 아이폰에서 지금 게임과 유니티로 찍는다. 시점 다섯, 낮·저녁·밤, 부수기 전과 뒤다. 색 차이가 255 가운데 8을 넘는 화소가 0.5% 이하이고, 32×32 칸마다 평균 차이가 4 이하다. 지금 게임을 두 번 찍었을 때의 차이를 먼저 재고, 그 값이 더 크면 그 값을 기준으로 쓴다. 감독이 30쌍을 직접 봐서 빠진 물체가 하나라도 있으면 불합격이다 |
| 그만두는 기준 | 불합격한 항목을 고치고 다시 재는 일을 세 번까지 한다. 세 번째에도 속도나 화면 가운데 하나가 불합격이면 유니티를 그만둔다. 속도를 맞추려고 해상도, 텍스처, 이펙트를 낮춘 판은 불합격이다 |

숫자는 Claude가 정했다. 화면의 0.5%와 4는 첫 대조에서 지금 게임끼리의 차이를 재면 맞는지 알 수 있다.

합격한 뒤의 차례는 이렇다. 단계마다 앞 단계의 화면과 속도 기준을 다시 넘어야 다음으로 간다.

1. 윈도의 기준 PC를 정하고, 같은 시험을 맥, 윈도, 갤럭시, 아이패드에서 한다. 못 넘은 플랫폼은 Three.js 앱을 유지한다.
2. 지형 타일을 열고 닫으며 5분을 달린다. 타일을 바꾸는 순간의 긴 장을 잰다.
3. 건물 절단을 옮기고, 같은 건물 열 채에서 도형을 지금 결과와 대조한다.
4. 전투 코드를 옮기고, 난수를 고정한 전투 기록으로 결과를 대조한다.
5. 나머지 재질, 날씨, HUD, 네 언어, 저장, 소리를 옮긴다.

### 지금 방식에서 줄이는 길과 견주기

| 항목 | 유니티 네이티브 | 유니티 웹 | 지금 방식에서 고치기 |
| --- | --- | --- | --- |
| 전투 셈 | IL2CPP(C#을 C++로 바꿔 기계어로 만드는 유니티 기능)와 Burst로 바뀌고 여러 코어로 나뉜다 | Burst로 바꾼 셈만 나뉘고 서버 헤더가 필요하다 | 작업 스레드나 WebAssembly로 옮긴다. 화면을 그리는 스레드와 자료를 주고받는 비용이 생긴다 |
| 드로우콜 준비 | 렌더 스레드와 BatchRendererGroup으로 간다 | WebAssembly로 빨라지지만 브라우저 안에 남는다 | 화면 밖 캔버스(OffscreenCanvas, 작업 스레드에서 그리는 캔버스)로 통째로 옮긴다. 한 장의 그리는 일은 줄지 않고 전투 셈과 동시에 돈다 |
| WebGL 전달 | 없어진다 | 남는다 | 남는다 |
| GPU | 화소 비용은 남는다. 가림 판정과 패스 합치기를 더 쓸 수 있다 | 남는다 | 남는다. 땅 색, 번짐, 정밀도를 줄이는 고침은 여기서도 된다 |
| 메모리 | 자바스크립트 몫이 없어진다 | 브라우저와 유니티 힙을 함께 쓴다 | 작업 스레드와 나눠 쓰는 자료의 사본이 는다 |
| 드는 일 | 전투 코드, 셰이더, 화면 글을 모두 옮긴다 | 네이티브의 일에 웹용 도형 묶기와 서버 헤더가 더해져 가장 크다 | 가장 작다. 전투와 그리기 코드 414개 파일 가운데 Three.js를 부르는 142개를 화면 코드와 갈라야 한다 |
| 위험 | 그림이 달라진다. 두 벌의 게임을 함께 고쳐야 한다 | 가장 큰일을 하고도 갤럭시를 막는 WebGL 전달과 아이폰을 막는다고 짐작하는 GPU가 그대로다 | GPU가 막는 기기에서는 스레드를 나눠도 60프레임에 못 미친다. 아이폰이 그렇다고 짐작한다 |
| 아이폰에서 되는 조건 | iOS 15 이상 | 사파리 15 이상 | 작업 스레드의 WebGL은 iOS 17 이상이다. [지원 표](https://caniuse.com/mdn-api_offscreencanvas_getcontext_webgl_context) |

맥 앱처럼 메인 스레드가 막는 기기에서는 지금 방식의 고침도 듣는다. 메인 스레드 16.6ms를 전투 셈과 그리는 일로 갈라 두 스레드에서 돌리면 긴 쪽만 남는다. 긴 쪽이 몇 ms인지는 지금 뜨는 함수별 기록이 나와야 안다. 웹은 이 길로 고친다. 유니티 시험은 앱의 답을 정하는 데 쓴다.

### 기간

**전체 기간은 모른다.** 아스트라의 셈은 옮길 양을 잘 셌지만 속도의 근거가 맞지 않는다.

- 100줄에 1,700초라는 속도는 이 저장소의 자바스크립트 그리기 코드를 고친 7건에서 나왔다. C#이나 HLSL로 옮긴 기록이 아니다.
- 화면을 맞추느라 되풀이한 횟수가 들어 있지 않다. 옛 유니티 프로젝트에서는 전차 하나를 여섯 번 다시 만들고도 합격하지 못했다.
- 45프레임을 맞추는 시간을 뺐다고 적혀 있다. 60프레임도 들어 있지 않다. 갤럭시 앱의 검수도 없다.

첫 시험에서 재질 하나를 옮기는 데 걸린 시간과 화면을 다시 맞춘 횟수를 적는다. 그 값에 남은 재질의 수를 곱하면 재질을 옮기는 기간이 나온다. 그림자, 반사, 후처리, 건물 절단, 화면 글은 하나씩이라 곱할 수 없고, 시험에서 만든 것의 실제 시간을 적는다. 전투 코드의 기간은 4단계에서 파일 열 개를 옮겨 본 뒤에 셈한다. 60프레임을 맞추는 시간과 기기마다의 검수는 따로 적는다.

### 아직 모르는 것

| 모르는 것 | 무엇을 재면 아는가 |
| --- | --- |
| 뜨거운 아이폰의 "낮고 멀리" 앱 GPU 시간과 화면 제출 대기 | 같은 시점의 Metal 기록에서 두 시간을 가른다. 뜨거운 탑뷰의 앱 GPU 시간은 [후속 측정](#2026-12-29-정정)에서 확인했다 |
| 윈도의 CPU와 GPU 시간 | 기준 PC를 정하고 지금 앱으로 같은 극단 시험을 돌린다 |
| 유니티 렌더 스레드가 드로우콜 2,813번에 쓰는 시간 | 첫 시험의 렌더 스레드 시간 |
| 아이패드 에어 M2의 GPU 시간 | 지금 앱을 아이패드에서 같은 극단 시험으로 돌린다 |
| 갤럭시의 GPU 시간 | 합격 뒤 1단계의 갤럭시 시험 |
| 유니티 웹이 multi draw를 쓰는지 | 빈 유니티 웹 빌드에서 브라우저에 넘어가는 호출을 센다. 유니티 웹을 다시 검토할 때만 한다 |
| 셰이더를 기계로 바꾼 결과가 같은 그림을 내는지 | 첫 시험의 화면 대조 |

바깥 자료는 모두 2026-12-28에 확인했다. GPU 코어 수는 애플의 사양이다. [아이폰 에어](https://www.apple.com/iphone-air/specs/) · [맥미니 2024](https://support.apple.com/en-us/121555) · [아이패드 에어 M2](https://support.apple.com/en-us/119894)
