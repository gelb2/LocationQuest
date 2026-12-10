# 일반 웹 광고를 Three.js 광고판에 올리고 정산받는 조건

[기록](../CANONICAL.md#문서-등급) · 2026-12-10 · [LocationQuest PRD](../PRD.md) · [광고판 수익화 조사](BILLBOARD-ADS-RESEARCH-20261210.md)

1. **디스플레이 태그 복사 불가.** 브라우저는 광고 iframe을 텍스처 입력으로 받지 않는다. 복제 화면에는 원본 태그의 광고판 노출 집계와 정산이 이어지지 않는다.
2. **CSS3D는 표시 가능, 일반 태그의 3D 정산은 미확인.** iframe은 떠 있지만 건물과 깊이를 공유하지 않는다. Google의 광고 가림 금지와 애드핏의 고정 배치 원칙이 지도 광고판에 적용된다.
3. **네이티브 자산은 정산 후보.** 입찰자가 이미지·문구를 텍스처에 그리는 위치와 실제 노출을 세는 방법을 승인해야 한다. Google Ad Manager 웹 네이티브와 Prebid 기본 네이티브 렌더러는 HTML 표시 경로를 제공한다.
4. **VAST 동영상도 정산 후보.** 공급자가 WebGL 맞춤 플레이어와 집계 방식을 승인하고 미디어의 교차 출처 사용을 허용해야 한다. Google의 웹 독립형 동영상 광고는 GPT 경로를 요구한다.
5. **이 광고판의 정산은 확인 전이다.** 엔진별 계약과 검증 업체의 측정 범위를 확정하고 유효 노출이 지급 명세에 잡히는지 대조해야 한다.

외부 원문 열람일은 2026-12-10(KST)이다. 날짜가 붙은 정책 변경은 표시한 시행일부터 적용한다.

## 경로별 판정

| 경로 | 기술 | 정책 | 집계·검증 | 게시자 정산 |
| --- | --- | --- | --- | --- |
| 디스플레이 태그 복사 | 불가. 교차 출처 문서 접근과 iframe 픽셀 입력이 각각 막힌다. | Google은 성과를 부풀리거나 전환을 해치는 코드 변경과 광고 가림을 제한한다. 애드핏은 승인한 스크립트 배치를 심사한다. 애드포스트는 등록한 네이버 미디어에서 노출한다. | 원본 태그가 자기 슬롯에서 보낸 값만 광고 서버에 귀속된다. 복사본의 노출 신호는 없다. | **불가.** 원본 슬롯 수익을 복사한 광고판의 수익으로 옮길 수 없다. |
| CSS3D 오버레이 | 가능. 실제 iframe을 DOM에 두고 카메라 원근을 적용한다. 지도 깊이와 가림은 별도다. | Google은 콘텐츠가 광고를 가리는 배치를 금지한다. 애드핏은 고정 배치를 요구한다. 가림 없는 원근 적용의 명시적 허용은 확인하지 못했다. | 엔진은 DOM 슬롯을 측정한다. WebGL 속 지형에 가린 광고 면적은 그대로 들어가지 않는다. | **3D 배치 미확인.** 표준 웹 슬롯은 승인 및 유효 트래픽 조건으로 기존 정산 경로를 사용한다. |
| 네이티브 자산 | 가능. 허용된 이미지·문구를 메쉬의 텍스처로 올린다. | GAM 웹은 HTML 스타일 경로다. Prebid의 입찰 응답을 쓰는 별도 렌더링은 공급자·입찰자별 허용 범위가 필요하다. | 실제 렌더 시작과 시야 충족을 따로 알린다. 제3자 검증은 3D 위치와 가림을 검증하는 연동이 필요하다. | **조건부.** 계약이 광고판과 과금 신호를 인정하고 거래소·광고 서버가 유효 노출로 확정해야 한다. |
| VAST 동영상 | 가능. 승인된 미디어를 HTML 동영상으로 디코딩해 `VideoTexture`로 올린다. | Google 웹 독립형은 GPT를 요구한다. 다른 공급자는 맞춤 플레이어와 이 광고 위치를 계약에서 허용해야 한다. | 광고 표시·재생 이벤트와 시야 노출을 따로 보낸다. 필수 UI와 검증 신호를 유지한다. | **조건부.** 승인된 공급자가 해당 배치를 받아들이고 과금 이벤트를 지급 명세에 반영해야 한다. |

광고 요청, 소재 표시, 엔진이 센 노출 수, 시야 기준을 충족한 노출 수, 지급 대상은 서로 다른 값이다. 같은 사람이 여러 노출을 만들므로 노출 수를 사람 수로 읽으면 집계가 어긋난다. 계약이 정한 노출·시야 노출·클릭 중 어느 사건에 돈을 매기는지 확인한다. Google Ad Manager 도움말은 2026-12-10 기준 일반 웹 디스플레이의 다운로드 시작 집계를 표기하고 2027-02-17부터 렌더 시작으로 바꾼다고 안내한다. 네이티브·앱·동영상은 이미 렌더 시작 기준을 적용하거나 충족한다. 광고 서버 기록에는 무효 트래픽·정책 위반 등 공제가 적용된다. Google이 판매한 광고와 게시자가 직접 판매한 광고는 청구·지급 주체도 다르다. [Google 노출 집계](https://support.google.com/admanager/answer/16896667) · [Active View 측정](https://support.google.com/admanager/answer/4524488) · [Google Ad Manager 수익 공제](https://support.google.com/admanager/answer/6389769) · [Google Ad Manager 지급 규칙](https://support.google.com/admanager/answer/2671028)

## 디스플레이 태그 복사

태그는 외부 스크립트로 광고를 요청하고 공급자가 관리하는 iframe에 표시한다. 여기에는 두 제약이 있다. 첫째, 동일 출처 정책은 부모 페이지가 교차 출처 iframe의 문서에 접근하는 것을 막는다. 둘째, Canvas 2D의 `drawImage()`가 받는 `CanvasImageSource` 목록은 이미지·동영상·캔버스 같은 입력으로 구성된다. iframe 요소는 출처가 같아도 목록에 없다. CORS(서버가 다른 출처에 자원 접근을 허용하는 규칙)는 허용된 미디어 파일에 적용하며, iframe의 문서 접근 권한이나 화면 캡처 기능을 추가하지 않는다. [WHATWG 창과 교차 출처 접근](https://html.spec.whatwg.org/multipage/nav-history-apis.html#crossorigin-objects) · [WHATWG Canvas 2D 입력](https://html.spec.whatwg.org/multipage/canvas.html#canvasimagesource)

CORS 허용 없이 불러온 외부 이미지를 Canvas 2D에 그리면 캔버스의 `origin-clean` 플래그가 꺼진다. 이 상태를 오염(taint)이라고 하며 `getImageData()`, `toBlob()`, `toDataURL()` 호출은 `SecurityError`를 낸다. WebGL의 `texImage2D()`는 이런 출처의 이미지·동영상과 오염된 캔버스를 텍스처로 올리는 단계에서 거부한다. iframe의 픽셀을 넣지 못하는 원인과 이미지로 캔버스가 오염되는 원인은 별개다. [WHATWG 캔버스 보안](https://html.spec.whatwg.org/multipage/canvas.html#security-with-canvas-elements) · [Khronos WebGL 출처 제약](https://registry.khronos.org/webgl/specs/latest/1.0/#4.2)

html2canvas는 DOM(브라우저가 만든 문서 구조)과 CSS를 읽어 그림을 다시 만든다. iframe 처리 코드는 하위 문서의 `documentElement`를 읽을 수 있을 때 재구성한다. 교차 출처 iframe에서는 그 읽기가 막힌다. 옵션의 CORS나 이미지 프록시는 이미지 요청을 다루며 광고 iframe 복제와 원본 클릭·추적을 지원하지 않는다. [html2canvas 동작과 한계](https://html2canvas.hertzen.com/documentation.html) · [iframe 처리 코드](https://github.com/niklasvh/html2canvas/blob/master/src/dom/replaced-elements/iframe-element-container.ts) · [설정](https://html2canvas.hertzen.com/configuration)

| 엔진 | 공개 정책의 적용 범위 |
| --- | --- |
| AdSense | 광고 성과를 인위적으로 높이거나 광고주 전환을 해치는 코드 변경을 금지한다. 가림, 시선을 끌기 위한 확대·축소, 모바일 드래그 중 광고 클릭은 피해야 할 사례다. 적용 가능한 CSS 크기 변경은 문서에 적힌 반응형 방식이다. 광고를 다른 콘텐츠로 오인하게 하는 배치와 클릭 결과 변경도 금지한다. 광고 화면을 복제해 게재하는 허용 조항은 확인하지 못했다. [광고 배치 정책](https://support.google.com/adsense/answer/1346295) · [코드 변경](https://support.google.com/adsense/answer/1354736) · [프로그램 정책](https://support.google.com/adsense/answer/48182) |
| Google Ad Manager · GPT | GPT는 광고 요청과 웹 슬롯 표시를 담당한다. Google 광고를 콘텐츠가 전부 또는 일부 가리는 배치를 금지한다. Open Auction의 확장 버튼·애니메이션과 사용자 조작을 방해하는 배치에도 제한이 있다. GPT 슬롯을 캔버스용 광고 파일로 내보내는 공개 연동은 확인하지 못했다. [GPT 이벤트](https://developers.google.com/publisher-tag/samples/ad-event-listeners) · [Google 광고 가림 정책](https://support.google.com/publisherpolicies/answer/11191353) · [Ad Manager 파트너 지침 §3.1](https://support.google.com/publisherpolicies/answer/9059370) |
| 카카오 애드핏 | 2026-09-02 시행 운영정책은 매체의 광고 영역과 스크립트를 심사한다. 스크립트·SDK의 임의 수정·변조를 이용 제한 사유로 둔다. 콘텐츠를 덮는 광고와 오클릭 위치를 금지하고 광고 공간을 고정하도록 정한다. 카메라를 따라 움직이는 슬롯은 고정 배치 원칙과 충돌한다. [카카오 애드핏 운영정책 §4·§5.3·§5.4](https://adfit.kakao.com/web/html/use_kakao.html) |
| 네이버 애드포스트 | 공개 등록 절차는 네이버 블로그·밴드·인플루언서 홈을 안내한다. 검수 뒤 해당 미디어에 광고를 자동 노출한다. LocationQuest 같은 외부 웹의 태그 발급, 복제, 원근 배치를 허용하는 공개 절차는 확인하지 못했다. [미디어 등록 및 자동 노출](https://help.naver.com/service/30005/contents/17746?lang=ko&osType=COMMONOS) · [운영정책](https://adpost.naver.com/help/policy) |

## CSS3D 오버레이

Three.js의 `CSS3DRenderer`는 `CSS3DObject`에 넣은 실제 DOM 요소의 위치와 원근을 카메라에 맞춰 바꾼다. 광고 공급자가 허용한 슬롯에 원본 태그를 설치하면 iframe의 표시·클릭과 태그 실행은 브라우저가 맡는다. iframe과 WebGL 캔버스는 별도 레이어에서 그린다. 건물이 광고판 앞을 지나도 WebGL의 깊이 버퍼가 DOM 픽셀을 가리지 않는다. 레이어 순서로는 캔버스 전체 앞뒤를 정한다. 깊이와 맞추려면 지도 지오메트리로 가림을 검사해 슬롯을 끄거나 마스크를 별도로 갱신해야 한다. 이 경우 광고 가림 정책과 클릭 영역을 다시 확인해야 한다. 지도 드래그와 iframe 입력이 겹치며, 원근이 바뀔 때마다 DOM 변환과 합성 비용이 든다. Three.js 문서의 지원 범위는 브라우저와 디스플레이 확대율 각각 100%다. [Three.js CSS3DRenderer](https://threejs.org/docs/pages/CSS3DRenderer.html)

원근은 원본 iframe의 코드·소재 파일을 바꾸지 않고 광고의 화면 표시를 바꾼다. AdSense는 광고의 의도치 않은 주목을 유도하는 확대·축소와 가림을 구체적으로 열거한다. Google 공통 정책은 콘텐츠가 광고를 일부만 가려도 금지한다. 따라서 건물 가림을 재현하는 배치는 해당 조항에 걸린다. 가림 없이 기울기만 적용한 경우, 원근 변환 전부를 금지하거나 허용한다고 적은 공개 Google 조항은 확인하지 못했다. 승인 여부에는 축소로 읽기 어려워지는지, 광고 표기·클릭 영역을 유지하는지, 지도 조작 중 클릭이 생기는지가 포함된다. [AdSense 코드 변경과 표시 조작](https://support.google.com/adsense/answer/1354736) · [광고 가림 정책](https://support.google.com/publisherpolicies/answer/11191353)

- **IntersectionObserver 기본 관찰.** 변환이 반영된 축 정렬 경계 상자와 화면·클리핑 영역의 교차를 계산한다. 교차 출처 iframe 안의 관찰은 프레임 경계를 지나며 루트 경계 등 일부 정보를 공개하지 않는다. 직사각형 안의 빈 모서리, 광고판의 원근 투영 면적, 지도 건물이 가린 픽셀은 이 비율로 복원할 수 없다. [W3C 교차 관찰 알고리즘](https://www.w3.org/TR/intersection-observer/#compute-the-intersection)
- **가림 검사 옵션.** `trackVisibility` 규격은 유효 변환이 2D 이동 또는 같은 비율의 2D 확대 범위를 벗어나면 가시성을 거짓으로 판정한다. 3D 회전이나 원근이 남는 변환, 투명도·필터·가림에도 제한을 둔다. 화면에 그려진 광고도 이 조건에서 가시성 판정을 통과하지 못한다. 브라우저별 동작과 광고 엔진의 채택 여부는 각각 확인할 항목이다. [W3C 교차 관찰 편집자 초안 §3.2.5](https://w3c.github.io/IntersectionObserver/v2/#compute-visibility) · [Chromium 설명](https://web.dev/articles/intersectionobserver-v2)
- **Active View.** Google은 보통 IntersectionObserver로 소재를 감싼 요소를 측정한다고 밝힌다. 요소의 크기가 0이면 이미지·프레임·iframe이나 슬롯 크기의 요소를 찾아 측정한다. 소재의 크기를 DOM에서 얻지 못하는 렌더링은 지원 범위 밖이다. Google이 `trackVisibility`를 쓰는지 공개 문서에서 확인하지 못했다. 일반 디스플레이는 연속 1초 동안 광고 픽셀 50% 이상, 인스트림 동영상은 연속 2초 동안 50% 이상을 기준으로 삼는다. GPT의 `slotRenderEnded`는 광고 코드가 슬롯에 삽입된 신호이고 `impressionViewable`은 Active View의 시야 조건을 채운 신호다. 공개 문서에는 CSS3D 원근과 WebGL 건물 가림을 함께 측정하는 방법이 없다. 앱 자체의 시야 수치로 GPT 이벤트를 생성하거나 대체하지 않는다. [Active View 측정 대상](https://support.google.com/admanager/answer/9893936) · [Active View 시야 기준](https://support.google.com/admanager/answer/4524488) · [GPT 이벤트](https://developers.google.com/publisher-tag/samples/ad-event-listeners)

## 네이티브 자산

### Google Ad Manager 웹과 앱

Google Ad Manager(GAM)의 웹 네이티브는 공급자가 받은 이미지·제목·문구를 Native styles의 디자인 편집기 또는 HTML·CSS로 조합해 웹 슬롯에 표시한다. 직접 만든 HTML·CSS 스타일은 전통 거래와 게시자 관리 소재의 Programmatic Guaranteed에 제한된다. Google 문서의 Android·iOS 앱 코드 옵션은 앱에서 필드를 받아 SDK와 함께 직접 배치하는 경로다. 맞춤 필드는 소재의 입력값을, HTML 스타일은 웹 슬롯 안의 배치를 정한다. GAM 웹에서 이 광고판의 자산 전달·렌더 확인·정산을 지원한다는 근거는 확인하지 못했다. [GAM 네이티브 작동 구조](https://support.google.com/admanager/answer/9414028) · [네이티브 제작 방식과 거래 범위](https://support.google.com/admanager/answer/15002456)

### Prebid.js와 OpenRTB Native 1.2

Prebid.js는 광고 슬롯의 입찰을 연결한다. OpenRTB Native 1.2 응답에는 `assets`의 이미지 주소와 제목·문구, `link.url`의 이동 주소와 `link.clicktrackers`, `eventtrackers`의 사건별 추적 주소가 들어간다. 기존 `imptrackers`와 `jstracker`는 이전 형식이다. 요청은 지원하는 추적 이벤트와 방식(이미지 요청 또는 JavaScript)을 선언한다. 이벤트 유형에는 일반 노출, 50%·1초 시야 노출, 100%·1초 시야 노출, 동영상 50%·2초 시야 노출이 있다. 입찰 응답에 온 이벤트 정의와 합의한 규칙을 함께 따른다. 인게임 기준을 일반 노출 주소에 일괄 적용하면 공급자가 요구한 호출 시점과 어긋난다. [OpenRTB Native 1.2 §4.3·§5.1·§5.6·§7.6](https://iabtechlab.com/wp-content/uploads/2016/07/OpenRTB-Native-Ads-Specification-Final-1.2.pdf)

Prebid가 문서화한 네이티브 `rendererUrl` 경로는 소재 iframe에서 `window.renderAd()`를 호출하고 반환된 HTML을 DOM에 붙인다. 이 경로의 렌더러를 설정하는 것만으로 지도 메쉬에 입찰을 낙찰·표시·정산하는 연동이 생기지 않는다. Prebid는 계약형 거래의 렌더러에 낙찰 응답을 넘기는 방식도 문서화한다. 공급자와 합의한 별도 연동에서만 낙찰 자산을 지도에 전달한다. 공급 네트워크·입찰자마다 허용된 렌더러, 필수 이미지·문구·광고 표시·개인정보 링크, 소재 크기와 클릭 처리, 추적 스크립트·과금 시점을 확인한다. 예를 들어 Prebid AppNexus 어댑터는 네이티브를 지원하고 Microsoft Monetize Native Assembly는 맞춤 웹 레이아웃을 제공한다. 두 문서에서 LocationQuest의 WebGL 광고판 승인이나 청구 조건은 확인하지 못했다. [Prebid 네이티브 구현 §4.3](https://docs.prebid.org/prebid/native-implementation.html) · [Prebid 거래별 렌더러](https://docs.prebid.org/features/customDealRendering.html) · [Prebid AppNexus 입찰자](https://docs.prebid.org/dev-docs/bidders/appnexus.html) · [Microsoft Native Assembly](https://learn.microsoft.com/en-us/xandr/monetize/native-assembly-faq)

승인된 이미지·문구를 캔버스에 합성해 텍스처로 만들고 소재의 비율·광고 표기를 보존한다. 원격 파일은 CORS, 키·파일 형식·크기와 사용 권리를 확인한다. 링크는 사용자가 실제로 광고 면을 눌렀을 때만 연다. 필수 클릭별 주소와 매크로를 유지한다. 첫 유효 표시·시야 충족은 별도 추적 사건으로 보낸다. 허용하지 않은 추적 방식이나 필수 JavaScript·검증 신호를 지원하지 않는 입찰은 게재 대상에서 제외한다. `onBidWon`, `onBidBillable`, 지원 연동에서 쓰는 `triggerBilling()`은 입찰 연동 신호다. 입찰자가 과금 신호와 계약을 승인하고 공급자의 보고서에서 유효 노출·공제·순지급액을 확인하는 단계가 남는다. [Prebid 과금 콜백](https://docs.prebid.org/dev-docs/bidder-adaptor.html) · [Prebid 지연 과금 API](https://docs.prebid.org/dev-docs/publisher-api-reference/triggerBilling.html) · [Microsoft Monetize 지급 계약](https://learn.microsoft.com/en-us/xandr/monetize/getting-paid-by-xandr) · [Microsoft 판매자 명세](https://learn.microsoft.com/en-us/xandr/monetize/understanding-your-seller-statement)

### 제3자 검증과 수요

OM SDK(Open Measurement SDK)는 검증 코드에 광고 세션과 DOM 광고 슬롯 또는 동영상 요소를 연결한다. 웹 가이드의 요소 등록은 캔버스 전체의 화면 위치를 제공할 수 있다. 그 정보에는 광고 메쉬의 투영 위치, 다른 메쉬에 가린 면적과 각도가 없다. 보이지 않는 DOM 요소나 전체 캔버스를 광고 요소로 등록하면 검증 대상과 실제 노출 대상이 달라진다. 광고판의 시야 판정을 제3자가 인정하려면 파트너가 지원하는 3D 측정 연동, 결과 검증과 해당 매체의 지원 범위를 확인해야 한다. [OM SDK와 웹 지원](https://iabtechlab.com/standards/open-measurement-sdk/) · [OM SDK 요소 등록](https://docs.iabtechlab.com/omsdk-1.3/js/Context.html) · [웹 동영상 통합 안내](https://iabtechlab.com/wp-content/uploads/2024/08/Open-Measurement-SDK-for-Web-Video-Integrator-Onboarding.pdf)

IAS(Integral Ad Science)는 Anzu 연동에서 3D 인게임 이미지·영상의 시야 노출과 무효 트래픽을 측정한다고 공개했다. 이 범위에서 LocationQuest 웹과 자체 어댑터 지원은 확인하지 못했다. DoubleVerify 공개 제품 문서는 시야 검증을 안내하며, 자체 Three.js 광고판의 메쉬 단위 측정 범위는 확인하지 못했다. 구매자가 IAS·DoubleVerify·OM SDK 검증을 필수로 지정하면 해당 검증에 실패한 지면은 그 수요에서 제외된다. **추정.** 독립 검증 없이 승인하는 구매자만 참여하면 입찰 경쟁이 줄어 유효 노출 1,000회당 단가에 하락 압력이 생긴다. 변화량과 한국 지역 수요는 실제 입찰 보고서로 확인한다. [IAS의 Anzu 검증 범위](https://integralads.com/insider/ias-anzu-first-to-market-in-game-measurement/) · [DoubleVerify 시야 검증](https://doubleverify.com/products/advertisers/verify/viewability) · [구매자가 지정하는 제3자 검증](https://developers.google.com/display-video/api/structured-data-file/third-party-verification)

## VAST 동영상

VAST(Video Ad Serving Template) 4.3은 광고 서버가 플레이어에 보내는 XML 형식이다. 어댑터는 Wrapper를 따라 InLine 응답을 얻고 양쪽의 추적 주소를 유지한다. 지원하는 `MediaFile`의 코덱·크기·재생 형식을 확인하고, VAST XML을 읽는 CORS와 미디어 프레임을 WebGL에 올리는 CORS를 각각 확인한다. 재생 가능한 HTML 동영상 요소를 Three.js `VideoTexture`에 연결하면 메쉬의 면에 영상이 나온다. 자동 재생 권한, 인라인·무음 재생, 오류와 건너뛰기 동작은 브라우저 및 공급자 조건을 따른다. [IAB VAST 4.3 §2.5.2·§3.9·§3.19](https://iabtechlab.com/wp-content/uploads/2022/09/VAST_4.3.pdf) · [Khronos WebGL 출처 제약](https://registry.khronos.org/webgl/specs/latest/1.0/#4.2) · [Three.js VideoTexture](https://threejs.org/docs/pages/VideoTexture.html)

플레이어는 실제 광고 표시가 시작됐을 때 `Impression`을 기록하고, 실제 재생에 맞춰 `start`, 25%·50%·75%, `complete`와 지원하는 일시 정지·재개·음소거·건너뛰기 등을 기록한다. 사용자가 소재를 눌렀을 때만 `ClickTracking`과 `ClickThrough`를 처리한다. 오류, `ViewableImpression`의 시야 판정, `AdVerifications`의 검증 실행은 재생 진행률과 따로 처리한다. Wrapper와 InLine의 공급자별 주소를 사건별로 각각 호출한다. 허용된 경우 VAST 매크로를 치환한다. SDK가 보내는 신호를 앱이 한 번 더 호출하면 중복 집계가 된다. 필수 검증·건너뛰기·광고 표기를 구현할 수 없는 응답은 광고판에서 재생하지 않는다. [IAB VAST 4.3 §3.4·§3.10·§3.14·§3.17·§6](https://iabtechlab.com/wp-content/uploads/2022/09/VAST_4.3.pdf)

### Google IMA와 다른 공급자

- **Google IMA HTML5.** `AdDisplayContainer`는 DOM에 이미 붙어 있는 요소를 요구하고, SDK가 안에 만든 iframe을 유지해야 한다. 콘텐츠 동영상 전체와 맞는 위치·크기를 권장한다. SDK가 일부 환경에서 제공된 `HTMLVideoElement`를 재사용하는 맞춤 재생은 문서에 있다. 예를 들어 iPhone에서 자체 광고 플레이어를 쓰도록 이 동작을 끄는 옵션을 제공한다. 이 옵션은 렌더링 대상을 WebGL로 넘겨 SDK의 표시·클릭·건너뛰기 UI를 생략하는 기능을 제공하지 않는다. [IMA AdDisplayContainer](https://developers.google.com/interactive-media-ads/docs/sdks/html5/client-side/reference/class/google.ima.AdDisplayContainer) · [IMA iPhone 맞춤 재생](https://developers.google.com/interactive-media-ads/docs/sdks/html5/client-side/skippable-ads)
- **Google 광고 자리 유형.** 영상 콘텐츠 안(In-stream)이나 영상 콘텐츠에 딸린 자리(Accompanying Content)는 지원 플랫폼에서 IMA 또는 PAL(Programmatic Access Library)을 쓰도록 정한다. 영상 콘텐츠 없이 광고만 나오는 웹 독립형(Standalone)이나 전면형(Interstitial)은 Google의 웹 GPT를 요구한다. 공인 베타·CTV 예외가 있다. 게임 지도에 광고 영상만 재생하는 판을 영상 콘텐츠 안 광고로 신고할 근거는 없다. PAL도 지원 자리의 요청 경로이며 독립형 배치 허용으로 이어지지 않는다. Google은 광고·플레이어 조작 가림을 금지하고 광고 칸이 50% 이상 보이기 전 자동 재생을 금지한다. 시야 기준과 별도로 적용한다. [Google 동영상 인벤토리 제한](https://support.google.com/publisherpolicies/answer/15208072) · [PAL SDK](https://developers.google.com/ad-manager/pal/) · [GPT로 영상 플레이어 밖 광고 제공](https://support.google.com/admanager/answer/9606829)
- **다른 VAST 공급자.** Prebid 동영상은 공급자 렌더러 또는 지원 연동의 게시자 렌더러로 재생할 수 있다. Microsoft Monetize의 공개 아웃스트림 경로는 판매자 태그와 웹 플레이어를 쓴다. VAST 기능 지원표는 해석 가능한 기능을 명시한다. 이 자료로 3D 임베디드 배치의 과금을 확정할 수 없다. 공급자와 자리 유형, 맞춤 플레이어, 자동·무음·반복 재생, 클릭·건너뛰기·표기, Wrapper와 검증 처리, 유효 노출 및 정산 명세의 일치 기준을 합의한 경우에만 이 경로를 연다. [Prebid 아웃스트림](https://docs.prebid.org/dev-docs/show-outstream-video-ads.html) · [Microsoft 아웃스트림](https://learn.microsoft.com/en-us/xandr/monetize/outstream-video-quickstart-guide) · [Microsoft VAST 기능표](https://learn.microsoft.com/en-us/xandr/monetize/supported-vast-features)

## 어댑터 설계

퍼사드는 지도의 진입점이다. 지도는 광고판 ID와 표시·해제 사건을 넘긴다. 엔진별 어댑터는 입찰·응답 형식과 정책을 알고, 공통 소재로 변환한다. 공통 소재는 광고판·캠페인·소재·노출 기회 ID, 만료 시각, 이미지 또는 동영상 주소·크기·비율, 필수 표시·클릭 주소, 사건별 추적 방식·주소와 호출 주체를 가진다. 과금 기준, 검증 방식, 재생·표기 제한도 함께 전달한다. 일반 디스플레이 태그에는 소재 변환 어댑터를 연결하지 않는다.

| 책임 | 처리 |
| --- | --- |
| 요청 | 광고와 추적 동의를 용도별로 확인한다. 승인된 자리에서만 해당 공급자를 호출한다. 응답이 없거나 늦거나 동의를 거둔 경우 현재 지도의 기본 소재를 쓴다. |
| 소재 검증 | 낙찰 여부·만료·지원 형식·필수 UI·추적 방식을 확인한다. 이미지와 영상은 허용된 주소·형식·용량·CORS를 확인한 뒤 받는다. 기존 광고판을 떠난 뒤 온 응답은 버린다. |
| 표시와 클릭 | 준비한 소재를 기존 비율에 맞춰 별도 광고 면의 텍스처로 교체한다. 표시 실패·만료·지도 이탈 시 이전 소재와 디코더를 해제한다. 카메라 드래그와 광고 클릭을 구분하고 보이는 면에 닿은 실제 클릭만 보낸다. 광고 표기는 실제 점포 이름, 교통 안내, 미션 대상과 구분한다. |
| 시야 판정 | 프레임에서 앞면을 화면에 투영하고, 화면 경계·3D 깊이·HUD(지도 위 화면 정보) 가림을 뺀 면적을 잰다. 탭을 숨기거나 연속 조건이 깨지면 시간을 초기화한다. 충족하면 승인한 시야 사건을 한 번 낸다. |
| 추적 | 렌더 시작, 시야 충족, 동영상 재생, 클릭은 서로 다른 사건으로 저장·전송한다. 한 노출의 같은 사건에 등록된 추적 항목은 각각 한 번씩 호출한다. 재시도는 공급자가 중복을 제거할 수 있는 경우에만 계약 방식으로 처리한다. 기본 소재에는 외부 추적을 붙이지 않는다. |
| 정산 대조 | 지도 자체 집계, 검증 업체의 측정 가능 여부·시야·무효 트래픽, 공급자 보고서의 과금 건수와 공제·순지급액을 캠페인·기간별로 맞춘다. 계약에서 정한 차이와 분쟁 처리 범위를 적용한다. |

### 인게임 시야 판정

IAB·MRC 2022년 8월 지침 §3.2는 화면이 활성 상태일 때 전체 광고의 50% 이상이 보이는 조건부터 검사한다. 정지·디스플레이는 렌더 후 연속 1초 이상, 동영상은 해당 조건에서 중복 없이 연속 2초 이상 실제로 재생해야 한다. 추가로 가려지지 않고 보이는 부분이 화면의 1.5% 이상이어야 한다. 예를 들어 화면의 2%인 광고가 반만 보이면 전체 광고의 50%는 보였지만 화면 점유는 1%라 기준에 미달한다. X·Y·Z 각도를 따로 잴 때는 각 축의 절댓값이 55° 이하라는 권고를 적용한다. 0°는 정면이다. 복합 각도와 심한 원근 압축에는 실증한 별도 판정이 필요하다. 유효한 시야 노출은 유효한 렌더 노출에 연결한다. 같은 세션에서 같은 광고를 떠났다 다시 봐도 그 시야 노출을 다시 세지 않는다. [IAB·MRC 인게임 측정 지침 §3.2~§3.2.4](https://mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf#page=16)

설계안은 프러스텀(카메라에 들어오는 공간)과 앞면·투영 크기로 후보부터 줄인다. 남은 광고만 깊이 검사 또는 표본 레이캐스트(ray casting, 시선에 먼저 걸리는 물체를 검사하는 방식)로 보이는 픽셀 비율을 구한다. 화면 비율의 분모는 계약이 지정한 게임 표시 영역과 일치시킨다. 표본 판정을 쓰면 건물 모서리·나무·HUD·화면 가장자리·카메라 전환에서 정답 장면과 대조한다. 탭 숨김·초점 상실·프레임 공백은 연속 노출 시간에 합산하지 않는다. 동영상은 멈춤·버퍼링 시간을 재생 시간에서 뺀다. 지침의 권장 기준을 적용한 자체 판정은 공급자나 검증사의 결과를 대조하는 입력으로 쓴다. [IAB·MRC 최소 크기·각도·가림](https://mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf#page=17)

### 광고 요청에서 지급까지

```mermaid
flowchart LR
    board["지도 광고판"] --> consent["동의와 자리 확인"]
    consent --> facade["광고 요청 퍼사드"]
    consent --> fallback["기본 소재"]
    facade --> native["네이티브 어댑터"]
    facade --> vast["VAST 어댑터"]
    native --> assets["공통 광고 소재"]
    vast --> assets
    assets --> policy["소재·계약 검사"]
    policy --> surface["광고 면과 클릭"]
    policy --> fallback
    fallback --> surface
    surface --> visibility["3D 시야 판정"]
    surface --> events["사건별 추적"]
    visibility --> events
    events --> verify["제3자 검증"]
    events --> report["공급자 과금 보고"]
    verify --> report
    report --> payout["정산 대조"]
```

광고판은 노출의 근거를 만들고, 계약한 공급자가 과금 노출을 확정한다.

| id | 이름 | 종류 | 열 | 행 | 다루는 값 |
| --- | --- | --- | --- | --- | --- |
| board | 지도 광고판 | 입력 | 0 | 1 | 자리 ID, 면의 위치·크기·방향 |
| consent | 동의와 자리 확인 | 판정 | 1 | 1 | 지역, 동의, 허용 자리 |
| facade | 광고 요청 퍼사드 | 처리 | 2 | 1 | 요청 수명과 공급자 선택 |
| native | 네이티브 어댑터 | 처리 | 3 | 0 | 낙찰 자산, 클릭, 노출 사건 |
| vast | VAST 어댑터 | 처리 | 3 | 2 | 영상, 재생 사건, 검증 |
| assets | 공통 광고 소재 | 처리 | 4 | 1 | 에셋, 표기, 계약 신호 |
| policy | 소재·계약 검사 | 판정 | 5 | 1 | 크기·형식·권한·유효 기한 |
| fallback | 기본 소재 | 처리 | 5 | 3 | 자체 이미지, 외부 추적 없음 |
| surface | 광고 면과 클릭 | 처리 | 6 | 1 | 표시한 텍스처와 클릭 위치 |
| visibility | 3D 시야 판정 | 판정 | 7 | 0 | 화면·가림·각도·연속 시간 |
| events | 사건별 추적 | 처리 | 8 | 1 | 렌더·시야·재생·클릭 |
| verify | 제3자 검증 | 판정 | 9 | 0 | 시야·측정 가능 여부·무효 트래픽 |
| report | 공급자 과금 보고 | 결과 | 10 | 1 | 유효 건수·공제 |
| payout | 정산 대조 | 결과 | 11 | 1 | 지급 명세·순지급액 |

| from | to | 라벨 | 조건 |
| --- | --- | --- | --- |
| board | consent | 자리 열기 | 승인된 광고판 ID와 적용 지역 확인 |
| consent | facade | 공급자 요청 | 요청과 추적에 필요한 동의가 유효함 |
| consent | fallback | 기본 소재 선택 | 동의 거절·철회 또는 자리 미승인 |
| facade | native | 네이티브 입찰 | 계약한 배치 유형과 추적 방식 사용 |
| facade | vast | 동영상 요청 | 맞춤 플레이어 승인과 자리 유형 일치 |
| native | assets | 자산 전달 | 낙찰 ID, 필수 자산과 추적 보존 |
| vast | assets | 미디어 전달 | Wrapper 포함, 지원 형식만 선택 |
| assets | policy | 소재 확인 | 광고 표기·클릭·검증 조건 검사 |
| policy | surface | 텍스처 교체 | 다운로드·디코딩 성공, 현재 지도에서 표시 |
| policy | fallback | 기본 소재 복귀 | 무응답·시간 초과·오류·만료 |
| fallback | surface | 로컬 이미지 표시 | 외부 추적 없이 표시 |
| surface | visibility | 광고 면 관찰 | 전면 투영·클리핑·깊이·화면 상태 검사 |
| surface | events | 표시·재생·클릭 | 실제 사건이 일어나고 호출 권한이 있음 |
| visibility | events | 시야 노출 | 계약한 연속 시간 및 면적 기준을 충족 |
| events | verify | 검증 정보 | 해당 검증사가 지원하는 3D 연동 |
| events | report | 공급자 보고 기록 | 계약된 사건과 추적 규약을 적용 |
| verify | report | 검증 결과 대조 | 구매자의 측정·무효 트래픽 조건 적용 |
| report | payout | 과금 건수 확인 | 계약의 단가·배분·공제와 명세를 대조 |

### LocationQuest 파일과 렌더 비용

| 기존 파일 | 연결할 자리 |
| --- | --- |
| [`ga-tower-boards.js`](../game-map/src/world-real/street-buildings/ga-tower-boards.js) · [`ga-tower.js`](../game-map/src/world-real/street-buildings/ga-tower.js) | 2D 캔버스 간판 그림과 외벽 면을 조립하는 기존 사례다. 실제 점포 간판 배치는 유지한다. 구현 후보는 승인된 자리의 면과 교체용 머티리얼을 `game-map/src/world-real/billboard-surface.js`에 둔다. |
| [`world-real/map.js`](../game-map/src/world-real/map.js) · [`mapped/frame-loop.js`](../game-map/src/mapped/frame-loop.js) | 장면과 카메라가 갱신된 시점에 지도 렌더 콜백인 `world-real/map.js`에서 광고 면을 관찰하고 지도 및 구역 해제를 연결한다. `mapped/frame-loop.js`의 기존 프레임·탭 제어를 사용한다. 통신은 렌더 콜백 밖에서 처리한다. |
| [`webgl-resources.js`](../game-map/src/webgl-resources.js) | `sceneLifetime()`과 기존 자원 해제 규칙에 폐기 처리를 연결한다. 교체 때 텍스처를 해제하고 동영상 콜백·디코더·네트워크를 멈춘다. |
| [`render-measure.js`](../game-map/src/render-measure.js) · [`frame-budget.js`](../game-map/src/world-real/frame-budget.js) | 기존 120프레임 표본의 프레임 간격 95백분위수(p95), 평균 드로우콜 및 텍스처 개수를 전후 비교에 쓴다. 바이트 단위 GPU 메모리와 영상 디코딩 비용을 별도로 잰다. |

PRD LQ-05의 목표는 초당 60프레임, 프레임당 약 16.7ms다. **설계 추정.** 화면에 뜬 불투명 광고 면 세 장을 개별 메쉬로 그리고 그림자·반사 패스에서 제외하면 기본 렌더 패스에 프레임당 드로우콜(draw call, CPU가 GPU에 그리기를 요청하는 단위) 최대 세 번이 추가된다. 같은 머티리얼과 텍스처를 공유하는 면은 묶어서 그릴 수 있다. RGBA8 정적 소재 512×256 한 장은 GPU의 기본 레벨에서 0.5MiB, 전체 밉맵을 포함하면 약 0.67MiB다. RGBA8로 올린 1280×720 영상 한 프레임은 밉맵 없이 약 3.52MiB이며 디코더·브라우저 버퍼와 프레임 갱신 비용이 추가된다. [프레임과 그래픽 자원 정본](../design/RENDERING-STRATEGY-CANON.md#프레임-목표) · [Three.js VideoTexture 기본값](https://threejs.org/docs/pages/VideoTexture.html)

검증할 때 같은 기기·카메라 이동·영역·해상도에서 기본 소재, 정적 소재, 동영상 순으로 잰다. 프레임 간격 p95, 드로우콜, GPU·브라우저 메모리 최고값, 지도 첫 표시, 구역 이탈 뒤 회수량과 입력 응답을 비교한다. 화면에 걸친 광고판만 시야 판정을 하고 프레임마다 GPU 픽셀을 되읽는 설계는 피한다. 동영상은 화면에 들고 승인된 상태에서 재생하며, 동시 재생 한도를 둔다. 신규 배치의 60프레임 달성, CSS 합성 및 iOS·Android의 실제 비용은 구현 후보의 측정 항목이다. [지도 성능 정본](../design/RENDERING-STRATEGY-CANON.md)

### 처리방침과 동의

현재 참가자 처리방침 화면은 게임·로그인·위치 관련 처리를 담는다. 광고 어댑터가 붙으면 광고 요청, 소재 CDN, 노출·클릭·검증 호출에서 광고업체가 받는 IP 주소·쿠키·기기 식별자·동의 신호·접속 경로와 행태정보를 확인한다. 처리 목적·항목·보존 기간·거부 및 철회 방법, 실제 계약에 따른 제공·위탁·국외 이전을 처리방침과 필요한 동의 화면에 반영한다. 아동의 개인정보를 처리하기 위해 동의가 필요한 경우 만 14세 미만은 법정대리인 동의가 필요하다. Google은 유럽경제지역·영국·스위스에서 개인 맞춤 광고를 제공할 때 Google 인증 동의 관리 도구(CMP)와 IAB 동의 체계(TCF)를 요구한다. [현행 처리방침 화면 코드](../src/app/privacy/page.tsx) · [개인정보 정본](../PRIVACY-CANON.md) · [개인정보 보호법 제22조의2·제28조의8·제30조](https://www.law.go.kr/법령/개인정보보호법) · [Google 게시자 개인정보 공개 규칙](https://support.google.com/publisherpolicies/answer/10502938) · [Google CMP 요건](https://support.google.com/adsense/answer/13554116)

설계안은 광고 요청에 GPS·퀘스트·계정 ID·촬영 정보·카메라 이동 좌표를 넣지 않는다. 광고용 식별자를 게임 계정과 연결하지 않는다. 동의 거절·철회나 아동·연령 미확인 정책에 걸리면 기본 소재를 표시한다. 철회 순간 새 요청·추적 호출을 막고 취소 가능한 진행 중 요청을 중단한다. 이후 도착한 응답은 버린다. 외부 업체가 이미 받은 정보는 해당 업체의 보존·삭제 조건을 적용한다. 맞춤형 광고를 끈 상태에도 무효 트래픽 확인 등에 쓰는 신호는 공급자마다 다르므로 그 상태의 실제 네트워크 요청을 확인한다.

## 정산까지 남은 확인

| 확인 대상 | 확인할 근거 |
| --- | --- |
| 공급자·입찰자 | 게임 웹 도메인과 3D 자리 승인, 네이티브 자산의 재렌더링 권리 또는 WebGL 동영상 재생 허용, 공급자·입찰자별 필수 UI와 과금 사건. |
| 검증사 | IAS·DoubleVerify 등 구매자가 요구한 서비스의 캔버스 안 광고 측정 범위, 3D 시야·가림·무효 트래픽 검증 결과와 구매자의 인정 범위. |
| 광고 운영·회계 | 승인된 시험에서 요청·클릭·렌더·시야 로그와 공급자 보고서를 대조하고, 청구 주체·단가·배분·최소 지급액·공제·순지급액을 첫 정산 명세로 확인. |
| 지도 개발·개인정보 담당 | 배치 후보의 브라우저별 클릭·가림·재생, 실기기 프레임·메모리, 거절·철회 뒤 외부 요청과 아동 처리 흐름. |

PRD LQ-05, 지도 렌더링 및 개인정보 정본을 대조했다. 이 검토에는 새 광고 기능의 채택 결정이 없어 요구와 하위 정본의 변경 사항이 없다. 기준 코드는 `7f0bc92d`다. 경로 판정은 공개 규격·정책·SDK 원문과 저장소 코드를 근거로 한다. LocationQuest 배치 승인, 실기기 렌더 측정, 실제 지급 기록은 확인하지 못했다. [PRD LQ-05](../PRD.md#첫-시험-범위) · [지도 렌더링 정본](../design/RENDERING-STRATEGY-CANON.md) · [개인정보 정본](../PRIVACY-CANON.md)

## 용어

| 용어 | 뜻 |
| --- | --- |
| 인벤토리(inventory) | 광고를 판매할 수 있는 자리나 자리 유형. |
| 네이티브 광고(native ad) | 이미지·제목 같은 자산으로 전달돼 허용된 양식으로 조합하는 광고. |
| OpenRTB | 광고 입찰 요청과 응답을 주고받는 규격. Native 1.2는 자산·링크·추적 규격이다. |
| Active View | Google이 광고가 보이는 조건을 충족했는지 측정하는 기능. |
| 추적 주소(tracking URL) | 광고 서버에 노출·재생·클릭을 알리는 주소. |
| 아웃스트림(outstream) | 콘텐츠 동영상의 재생 흐름 밖에서 제공하는 동영상 광고. |
| 과금 노출(billable impression) | 계약의 기준을 충족해 대금 계산에 포함한 노출. |
| 무효 트래픽(IVT) | 광고 지표와 과금에서 제외하는 자동·오류·부정 활동. |
