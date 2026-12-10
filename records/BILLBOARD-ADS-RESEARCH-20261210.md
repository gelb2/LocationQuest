# LocationQuest 3D 웹 광고판 송출·정산 조사

[기록](../CANONICAL.md#문서-등급) · 2026-12-10 KST · [LocationQuest PRD](../PRD.md) · [할 일](PAUSE-TODO-PLAN-20261207.md)

1. **메타모아는 승인 뒤 공급사 광고판을 바로 붙일 수 있다.** 국내 개인 원화 월 지급 절차를 공개한다. 클릭 이력이 없는 공간의 과금은 광고 클릭·입장 또는 보인 시간에 한정된다. [SDK](https://metamoa.com/ads/docs) · [약관 제4조의4](https://metamoa.com/terms) · [정산 정보](https://metamoa.com/privacy)
2. **기존 메쉬에 메타모아 소재를 직접 그리는 연결은 가입 후 확인한다.** 공개 SDK는 수동 요청·보고를 제공한다. 업체는 지정 모델·면 규격을 안내하며, 기본 시야 판정은 건물 가림과 소재 각도를 재지 않는다. [배포 소스](https://metamoa.com/ads/sdk.js) · [표시 규격](https://metamoa.com/ads/docs)
3. **Borellion과 타겟픽은 가입 후 확인한다.** Borellion은 브라우저 3D 배너를 공급하지만 과금 노출과 한국 개인 Stripe 지급이 미확인이다. 타겟픽은 국내 수요와 네이티브 소재 API를 제공하며 3D 표시·측정은 계약이 필요하다. [Borellion 소스](https://github.com/borellion/sdk) · [Borellion 지급](https://docs.zesty.xyz/guides/developers/payments) · [타겟픽 소재 API](https://docs.targetpick.io/api/common)
4. **Adshares와 Anzu는 거래 서버나 공급사 승인 후 확인한다.** Adshares는 소재·보고·ADS 지급 규격을 공개한다. Anzu의 Glitch 코드는 세션과 이벤트를 다룬다. AdInMo 공개 패키지는 Unity용이다. [Adshares](https://docs.adshares.net/ads/adshares-for-metaverse.html) · [Glitch 소스](https://github.com/Glitch-Gaming-Platform/Glitch-Javascript-SDK) · [AdInMo 라이선스](https://github.com/AdInMo-Ltd/unity-plugin/blob/main/LICENSE)
5. **실제 수익은 업체가 인정한 노출과 지급 조건으로 대조한다.** 유효 노출은 고유 시청자 수와 구분한다. LocationQuest의 유료 공급·서버 집계·실입금은 확인 전이다. [IAB·MRC 측정 지침](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf) · [메타모아 집계 공식](https://metamoa.com/ads/docs)

## 광고 플랫폼에서 광고판 송출, 정산까지

2026-12-10 KST에 공식 문서·공개 코드·약관을 열람했다. **바로 붙일 수 있음**은 통상적인 지면 승인과 키 발급 뒤 공개 방식으로 업체 광고판을 송출할 수 있다는 판정이다. **가입 후 확인**은 3D 배치·과금 측정·운영자 지급 중 확인해야 할 조건이 남은 경우다. **불가**는 현재 공개 상품의 지원 환경이나 약관이 이 지도와 맞지 않는 경우다. [용어 사전](../GLOSSARY.md) · [웹 광고 연동 검토](BILLBOARD-ADS-ADAPTER-REVIEW-20261210.md)

### 후보 비교

| 플랫폼 | 연동·공개 코드 | 기존 메쉬에서 직접 표시·측정 | 판정과 근거 |
| --- | --- | --- | --- |
| 메타모아 | 업체 CDN(콘텐츠 전송망)의 `/ads/sdk.js`, 요청·이벤트 API, WebP·GLB 주소. JavaScript 원문 공개. npm 패키지·SDK 저장소·재배포 라이선스 미확인. | `serve`·`report`·`flush`로 직접 그리는 절차 공개. 기존 광고판의 면에 공급 이미지만 붙이는 경우는 게재 범위 승인 필요. 기본 SDK는 화면에 들어온 모델을 재고 서버가 유효 건을 판정한다. | **바로 붙일 수 있음.** 승인한 공간·자리에서 업체 모델을 표시하는 경로. 기존 메쉬의 이미지 전용 배치는 **가입 후 확인**. [개발 문서](https://metamoa.com/ads/docs) · [배포 코드](https://metamoa.com/ads/sdk.js) · [약관 제4조의4](https://metamoa.com/terms) |
| Zesty Market/Borellion | CDN·npm의 `@borellion/threejs-sdk` 4.1.2, HTML용 `@borellion/web-sdk` 4.1.1. GitHub `borellion/sdk`의 PolyForm Shield 1.0.0은 경쟁 제품에 사용을 제한한다. | SDK가 자체 배너 메쉬를 만든다. 소재 URL과 분석 요청은 소스에 있으나 기존 메쉬용 과금 절차는 미공개. `visits` 집계와 청구 기준의 관계를 확인해야 한다. | **가입 후 확인.** 독립 브라우저 배너 연결은 공개됐다. 한국 웹 트래픽 공급·지급 및 유효 노출 계약을 확인한다. [SDK·라이선스](https://github.com/borellion/sdk/tree/7e6fd3702b4896dff988a09b2a442a177ad917de) · [3D npm](https://www.npmjs.com/package/@borellion/threejs-sdk) · [HTML npm](https://www.npmjs.com/package/@borellion/web-sdk) · [지급](https://docs.zesty.xyz/guides/developers/payments) |
| Adshares | 광고 서버 API와 자체 호스팅 웹 스크립트. `adshares/adserver`는 GPL-3.0 이상. 독립 3D 렌더러용 npm 패키지는 미확인. | 내려받은 소재의 해시를 맞춘 뒤 직접 그리고 `view_url`·`click_url`로 보고하는 경로 공개. 광고주 서버가 유효 노출을 검증한다. | **가입 후 확인.** 3D 형식·소재 CORS(교차 출처 리소스 공유)·수요를 받는 서버와 ADS 토큰 지급 조건이 필요하다. [3D 규격](https://docs.adshares.net/ads/adshares-for-metaverse.html) · [서버 코드](https://github.com/adshares/adserver/tree/59b683c20ab330def00dda02367bc7c0d77b926e) · [운영 서버 목록](https://docs.adshares.net/adserver/list-of-active-adservers.html) |
| Anzu · Glitch | GitHub `Glitch-Gaming-Platform/Glitch-Javascript-SDK`와 npm `glitch-javascript-sdk` 5.2.0(ISC). Glitch의 게시자 API 코드다. Anzu 렌더링 SDK는 게시자 계약에서 제공한다. | `mesh`와 `web`을 등록하고 세션 이벤트를 전송한다. 독립 웹에서 받을 Anzu 소재·시야 측정 코드와 메쉬 직접 렌더링 규격은 미확인. | **가입 후 확인.** Anzu·Glitch가 지도 주소와 시험 지면을 승인하고 렌더러·검증 조건을 제공해야 한다. [Glitch 소스](https://github.com/Glitch-Gaming-Platform/Glitch-Javascript-SDK/tree/d4a2411cb542ca9343237f23be556bf499691001) · [npm](https://www.npmjs.com/package/glitch-javascript-sdk/v/5.2.0) · [Anzu 게시자 약관](https://www.anzu.io/hubfs/08212025%20Anzu%20-%20Publisher%20Terms%20and%20Conditions.pdf) |
| AdInMo | GitHub `AdInMo-Ltd/unity-plugin`. 패키지 `com.adinmo.sdk`는 Unity Package Manager용이며 상용 라이선스다. 범용 npm SDK 미확인. | Unity 메쉬에 텍스처를 교체하고 Unity SDK가 노출을 센다. 공개 브라우저 브리지에는 광고 소재·노출 API가 없다. | **불가.** 공개 패키지의 Unity WebGL 베타와 상용 라이선스는 Unity 애플리케이션에 적용된다. [소스·라이선스](https://github.com/AdInMo-Ltd/unity-plugin/tree/cf863aad3f7e3b11aa98512fdd598574c2355f8c) · [지원 환경](https://documentation.adinmo.com/adding-placements) |
| CJ메조미디어 타겟픽 | 웹 스크립트와 네이티브 광고(native ad, 조합할 소재를 내려주는 형식)·VAST 동영상 API. 공개 명세를 제공한다. 범용 3D SDK·소스 저장소·npm·라이선스 미확인. | `POST /ssp.mezzo/?pub=…&media=…&section=…&used_type=api` 요청의 지면 코드와 `assets`, 응답 `adm`의 네이티브 JSON 및 `eventtrackers`를 사용한다. 일반 배너는 HTML 웹뷰용이다. 네이티브 소재를 기존 메쉬에 붙이고 별도 `viewability` 추적을 할 권한·조건은 협의 대상이다. | **가입 후 확인.** 약관상 표준 표시 형식 변경에는 회사가 명시한 허용 범위가 필요하다. 3D 지면 코드와 과금 판정을 확인한다. [매체 연동 명세](https://docs.targetpick.io/api/common) · [매체 안내](https://targetpick.io/Service/about/about_aplus_publisher) · [서비스 약관](https://targetpick.io/Service/servicecenter/service_terms) |
| Gadsme | Unity·Unreal·C++ 자체 엔진 SDK. 약관에 업체 태그와 다른 측정 기술을 명시한다. 독립 웹 3D 패키지·npm·공개 소스·라이선스 미확인. | SDK가 장면 내 이미지·동영상 광고를 측정하고 업체가 무효 활동을 제외한다. 기존 웹 메쉬에 소재를 그리는 공개 계약·API 미확인. | **가입 후 확인.** 관리형 광고망에서 웹 3D 속성의 기술 사양 승인이 필요하다. [게시자 안내](https://www.gadsme.com/publishers) · [게시자 약관](https://www.gadsme.com/legal/publisher-general-terms-and-conditions) |
| iion | Fusiion의 장면 광고는 Unity용 자체 SDK와 Frameplay 제휴가 공개됐다. 웹 광고 제품은 별도 형식이다. 3D JS 소스·npm·라이선스 미확인. | 3D 지면은 제휴 SDK 측정과 계약의 판매 노출 기준을 쓴다. 공급 형태를 유지해야 하며 기존 웹 메쉬용 공개 API 미확인. | **가입 후 확인.** 웹 매체 계약에 3D 표시와 검증을 포함해야 한다. [Fusiion](https://www.iion.io/fusiion-monetization-platform) · [약관 4·5조](https://www.iion.io/inventory-partner-general-terms-conditions) |
| Frameplay | 현재 Unity v3·Unreal SDK. Unity v2 문서에 WebGL 지원 이력. 범용 JS·npm·공개 렌더 코드·라이선스 미확인. | SDK가 면적·가림·각도·보인 시간을 잰다. 현재 독립 웹 메쉬용 요청·보고 경로 미확인. | **불가.** 공개 v3 배포 목록에 브라우저가 없다. [Unity v3](https://docs.frameplay.gg/unity/) · [이전 v2](https://docs.frameplay.gg/unity/unityLegacy/) · [측정](https://docs.frameplay.gg/guide/revenue/) |
| Adverty | 공개 출시 이력이 있는 Unity SDK와 모바일 서비스. 일반 웹 3D용 SDK·npm·저장소·라이선스 미확인. | In-Play 장면에서 업체 SDK가 노출을 잰다. 기존 웹 메쉬용 소재·보고 경로 미확인. | **가입 후 확인.** 업체가 독립 웹 지면에 맞춤 SDK와 측정을 제공하는지 확인한다. [Unity SDK](https://news.cision.com/adverty-ab/r/adverty-s-unity-sdk-goes-from-beta-to-full-public-release-with-improved-performance-and-new-features%2Cc2898815) · [2026년 3분기 공시](https://storage.mfn.se/915d12d1-bc9c-44e4-a14c-6857d39c1ffd/adverty-q3-2026-sve.pdf) |
| Venatus | 웹 태그와 Frameplay 광고 수요 제휴. 범용 3D SDK·npm·소스·라이선스 미확인. | 일반 웹 태그는 HTML 지면을 사용한다. 장면 광고는 제휴 SDK가 맡는다. | **가입 후 확인.** Frameplay 제휴로 현행 브라우저 3D 지면을 지원하는지 확인한다. [형식](https://www.venatus.com/platform/tech/high-impact-formats) · [제휴 발표](https://www.venatus.com/blog/venatus-expands-in-game-advertising-offering-with-frameplay) |
| Prism AR | 공개 API 문서는 Swift(visionOS)·Kotlin(Android XR)용. npm·웹 게시자 SDK·공개 소스·라이선스 미확인. | 앱에서 3D 표면 광고를 배치하고 시선·접근을 측정한다. 웹 소재 스트리밍 소개는 웹 운영자용 송출·검증 절차를 제공하지 않는다. | **불가.** 공개 개발자 시작 조건은 헤드셋 앱이다. [개발자 시작](https://www.prismar.ai/docs/quick-start) · [API](https://www.prismar.ai/docs/reference/api) · [서비스 범위](https://www.prismar.ai/) |
| Immersed Advertising | Unity의 Windows PC용 SDK. 설치 안내와 SDK 이용허락 공개. 독립 웹 SDK·공개 소스·npm 미확인. | 2D 스프라이트 간판을 배치한다. 플러그인이 화면 비율·가림·시간을 재고 서버가 소재별 토큰과 중복을 확인한다. 3D 광고판과 WebGL은 미지원. | **불가.** 현행 SDK는 Windows의 Unity 2D 지면을 받는다. [지원 환경·보고 API](https://immersedads.com/docs/unity) · [서비스 약관](https://immersedads.com/terms) |
| Google AdSense · 카카오 AdFit · 네이버 애드포스트 | 승인한 웹 위치의 공식 태그나 iframe. 외부 3D 메쉬용 공개 소재·보고 API 미확인. | 제공 형식·태그에 따라 집계한다. 우리 메쉬에 그림만 옮길 수 있는 권한과 보고 단위가 없다. | **불가.** 광고 코드·게재 정책과 현행 광고 단위가 이 표시 방식을 지원하지 않는다. [AdSense](https://support.google.com/adsense/answer/1354736) · [AdFit](https://adfit.kakao.com/web/html/use.html) · [애드포스트](https://adpost.naver.com/help/policy) |

### 운영자 가입·지급·한국 수요

| 플랫폼 | 가입·운영자 비용 | 배분·통화·주기·최소액·수수료 | 한국 개인·세금 서류 | 최소 트래픽·한국 광고 수요 |
| --- | --- | --- | --- | --- |
| 메타모아 | 목록 승인 → 공간 소유 확인 → 재동의·정산 정보 입력 → 공간·자리 켜기. 운영자 도구 무료. 광고 구매 예산은 광고주 부담. | 운영자 90·80·70%, 2027-01-01 KST 이후 신규 60%. 무효 트래픽을 뺀 매체 공급가 기준. 원화 월 정산 후 검토. 지급 최소액·지급일·지급 수수료 미공개. | 국내 개인 계좌로 직접 지급. 이름·생년월일·연락처·주민등록번호를 원천징수용으로 받는다. 사업자는 사업자등록증·세금계산서 정보를 받는다. | 공통 가입 최소 트래픽은 미공개. 공간 클릭 이력이 없으면 행동당 과금(CPA, 광고 클릭·브랜드 공간 입장)과 노출 시간형만 받는다. CPM(유효 노출 1,000회당 광고비)과 공간 고정 계약은 클릭 이력이 필요하다. 고정 계약은 최근 14일의 유효 일일 공간 클릭 중앙값 100회부터. 국내 광고주 모집 확인. 실명 유료 캠페인과 한국 배정량 미확인. [광고 안내](https://metamoa.com/ads/docs) · [약관](https://metamoa.com/terms) · [정산 정보](https://metamoa.com/privacy) |
| Borellion | 개발자 계정 → 공간·광고 단위 발급 → 도메인에 `ads.txt` 게시 → Stripe 연결. 가입비·운영자 선불 비용 미공개. | Stripe 월 지급. 배분율·통화·지급 최소액·수수료 미공개. | 한국 개인의 Stripe 연결 유형·지급 자격·제출 서류 미확인. Stripe 국가 지원은 플랫폼이 쓰는 지급 방식에 따라 다르다. | 공통 트래픽 하한 미공개. 자체 캠페인·Prebid(여러 광고 수요의 입찰을 모으는 도구) 경로 확인. 한국 광고주·한국 브라우저 배정량 미확인. [가입](https://docs.zesty.xyz/guides/developers/getting-started) · [지급](https://docs.zesty.xyz/guides/developers/payments) · [Stripe 국가별 지급](https://support.stripe.com/questions/pay-out-to-connected-accounts-in-other-countries?locale=en-GB) |
| Adshares | 참여 서버 가입·이메일 확인·사이트/지면 등록 또는 지급 지갑을 쓰는 연동. 공식 FAQ는 참여 서버의 무료 수익화 경로를 안내한다. 직접 광고 서버를 운영할 때는 자체 호스팅이 필요하다. | ADS 토큰 시간 단위 정산, 잔액 출금 가능. 배분·사업자 수수료는 연결 서버별. 프로토콜의 광고 구매 측 커뮤니티 수수료는 1%. 현행 지갑 최소 출금액·환전 수수료 미확인. | 지갑 수취 방식은 공개됐다. 한국 개인의 서버 가입·원화 환전·신원 확인과 세금 증빙은 연결 서버와 거래소별로 미확인. | 공통 트래픽 하한 미확인. 참여 서버의 광고주와 공개 브랜드 사례가 있다. 국내 광고주와 국내 3D 지면 배정량 미확인. [FAQ](https://adshares.net/faq) · [출금](https://docs.adshares.net/adserver/how-to-use-advertising-ecosystem.html) · [수수료](https://docs.adshares.net/protocol/payments/payments_moneyflow.html) · [사례](https://adshares.net/metaverse) |
| Anzu · Glitch | 게시자 계정과 지면 승인. Anzu 판매 광고는 배분. 자체 홍보용 광고 송출에는 별도 사용료가 붙는다. Glitch 경유 비용·조건은 미확인. | Anzu 기본 약관은 보고 순수익의 60%, 순수익을 보고한 달 말부터 90일 이내, 500달러 미만 이월 가능, 이체료 게시자 부담. 계약 지급 통화와 Glitch를 거칠 때의 배분·지급 조건 미확인. | 한국 개인 신청·지급 및 세금 양식 미확인. Anzu 약관은 게시자 세금 부담과 법정 원천징수 가능성을 규정한다. | 공통 하한 미확인. 브랜드·대행사·거래소 수요. 한국 광고주나 국내 3D 웹 배정량 미확인. [Anzu 게시자 약관 8조](https://www.anzu.io/hubfs/08212025%20Anzu%20-%20Publisher%20Terms%20and%20Conditions.pdf#page=8) · [Anzu 수요](https://www.anzu.io/) |
| AdInMo | 무료 개발자 계정 → 프로젝트·자리 키 → 시험 → 운영 전환. Unity 상용 SDK. 무료 가입 외 게재·지급 비용 미공개. | 수익 대시보드 제공. 배분·통화·주기·최소액·수수료 공개 계약 미확인. | 한국 개인 수취·세금 서류 미확인. | 공통 하한 미공개. 공식 시작 문서는 스토어 주소가 없으면 광고 트래픽이 오지 않는다고 명시한다. 국내 광고주·공급량 미확인. [가입](https://documentation.adinmo.com/iapboost) · [프로젝트](https://documentation.adinmo.com/creating-your-first-game) · [운영 전환](https://documentation.adinmo.com/testing-and-deployment) |
| 타겟픽 | 개발자센터 가입 → 매체 심사 → 퍼블리셔·미디어·섹션 코드 발급. 계약 배분 방식이며 선불 가입비 공시는 미확인. | 월별 정산 신청 및 세금계산서. FAQ 기본 여신 60일, 단가 매체별. 배분율·지급 통화·최소액·별도 수수료 공통값 미확인. | 공개 절차는 세금계산서 발행을 요구한다. 미등록 한국 개인 지급과 대체 세무 증빙은 미확인. | 공통 하한 미확인. 국내 광고주 업종과 운영 사례를 공개한다. 3D 지도 공급은 계약 확인. [가입·정산](https://targetpick.io/Service/about/about_aplus_publisher) · [정산 FAQ](https://targetpick.io/Service/servicecenter/faq_list) · [국내 광고주 안내](https://targetpick.io/Service/about/about_aplus_advertiser) |
| Gadsme | 계정·광고 지면·기술 사양 승인. 관리형 광고망은 수익 배분. 별도 SSP(광고 지면 판매 플랫폼) 상품의 기술료는 주문서에 따른다. | 관리형 지급 최소 350미국달러, 청구서 접수나 자동 청구서 승인 후 60일 이내. 환전비 약관 상한은 받을 금액의 6.2%. 배분율·실제 지급 통화 계약 확인. | 한국 개인·세금 서류 미확인. 계약상 세무 상태와 청구서 확인. | 공통 하한 미확인. 브랜드·대행사·거래소 수요. 한국 광고주·배정량 미확인. [게시자 약관 7조·부록 3](https://www.gadsme.com/legal/publisher-general-terms-and-conditions) |
| iion | 지면 파트너 주문서와 매체 승인. 운영자 선불 비용은 개별 계약 확인. | 기본 미국달러. 배분·주기 주문서 기준, 500달러까지 보류 가능, 해외 이체·중계 비용 게시자 부담. | 한국 개인·세금 양식 미확인. 계약 당사자와 같은 이름의 지급 정보를 등록한다. | 공통 하한 미확인. 글로벌 브랜드와 제휴 수요. 한국 지면 배정량과 한국 광고주 미확인. [지면 파트너 약관 4조](https://www.iion.io/inventory-partner-general-terms-conditions) · [공급 안내](https://www.iion.io/fusiion-monetization-platform) |
| Frameplay · Adverty · Venatus | 매체·프로젝트 신청과 SDK 또는 파트너 승인. 현행 웹 3D 운영자 비용·지급 계약 미확인. | 각 공개 자료의 웹 3D 배분·통화·주기·최소액·수수료 미확인. | 한국 개인·세금 서류 미확인. | 3D 웹 최소 트래픽·한국 광고주와 배정량 미확인. [Frameplay](https://docs.frameplay.gg/guide/revenue/) · [Adverty](https://storage.mfn.se/915d12d1-bc9c-44e4-a14c-6857d39c1ffd/adverty-q3-2026-sve.pdf) · [Venatus](https://www.venatus.com/blog/venatus-expands-in-game-advertising-offering-with-frameplay) |
| Prism AR | 개발자 계정에서 앱 등록. 공간 측정 도구는 무료. SDK·운영 비용 공개값 미확인. | 배분·통화·주기·최소액·수수료 미확인. | 한국 개인 지급·세금 서류 미확인. | 글로벌 프로그래매틱 수요를 안내한다. 공개 트래픽 하한과 한국 광고주 미확인. [서비스](https://www.prismar.ai/) · [개발자 안내](https://www.prismar.ai/developers) |
| Immersed Advertising | 계정·지면 등록 및 Unity 플러그인 무료. 약관은 온라인 결제를 닫은 기간에 무료 시험 광고를 운영한다고 명시한다. | 약관은 유료 광고비의 40%, 승인 초기 20개 프로젝트는 첫 유료 노출부터 12개월 50%, 월말 뒤 30일 이내, 최소 25미국달러. 가격 페이지는 최소 50달러를 써 두었다. 게시자 몫에 별도 수수료를 공제하지 않는다고 안내한다. | 한국 개인 지급·세금 서류 미확인. | 공통 하한·한국 광고주 미확인. 무료 시험 노출의 지급은 0원이다. [서비스 약관](https://immersedads.com/terms) · [가격 안내](https://immersedads.com/pricing) |

### 순서도 · 메타모아 송출과 서버 검증

```mermaid
sequenceDiagram
  participant Map as 3D 웹 지도
  participant SDK as 광고 SDK
  participant Engine as 메타모아 광고 서버
  participant Check as 사람 확인 프레임
  Map->>SDK: 승인 공간의 공개 키로 SDK 로드
  SDK->>Check: HTTPS로 숨은 프레임 로드
  Map->>SDK: 등록한 광고 자리의 serve 호출
  SDK->>Engine: HTTPS GET으로 소재와 토큰 요청
  Engine-->>SDK: 소재 주소·서명 토큰 또는 미배정
  SDK-->>Map: 그릴 소재 전달
  Check-->>SDK: 같은 공간의 사람 확인 패스 전달
  Map->>SDK: 화면에 표시한 뒤 report 호출
  SDK->>Engine: HTTPS POST로 토큰과 측정값 제출
  Engine-->>Engine: 유효·보류·제외 판정과 운영자 몫 집계
```

사람 확인과 광고 요청은 따로 진행된다. 소재가 먼저 도착하면 지도에 표시되며, 사람 확인 패스가 없으면 서버가 노출을 보류한다. [노출·사람 확인 규격](https://metamoa.com/ads/docs) · [SDK 소스](https://metamoa.com/ads/sdk.js)

| 항목 | 2026-12-10에 확인한 규격과 영향 |
| --- | --- |
| 로드와 등록 | `<script src="https://metamoa.com/ads/sdk.js" data-space="…" data-key="…" async></script>`를 넣고 `window.metamoaAdsReady.push(fn)`에서 `window.metamoaAds` 버전 `1`의 객체를 받는다. 브라우저는 `mm_adpub_` 공개 키를 쓴다. `mm_live_` 공간 키는 서버에서만 쓴다. 기본 연결은 `attach({ THREE, GLTFLoader, scene, camera, renderer })` → `slot({ name, kind, position, rotation, size })`다. `slot`은 `POST /ads/v1/slots`로 새 자리를 꺼진 상태로 만들고, 기존 자리의 설정은 보존한다. 이름은 공간 안에서 고유한 1~40자. `position`은 자리 박스 바닥 가운데의 미터 좌표, `rotation`은 도, `size`는 가로·높이·깊이 미터다. 공개 키로 만든 미승인 자리는 공간당 5개, 운영자 자리는 30개까지다. [개발 문서](https://metamoa.com/ads/docs) · [배포 소스](https://metamoa.com/ads/sdk.js) |
| 요청과 응답 | `ads.serve(name)`은 `GET /ads/v1/serve?space=…&key=…&slot=…&vid=…`를 호출한다. 응답 최상위는 `space_id`, 새 브라우저에 주는 `vid`, `slot`, `ad`다. `ad=null`은 미배정이다. 광고에는 `campaign_id`, `brand`, `token`, `enter_url`, `kind`가 온다. `model`은 `model_url`의 모델, `building`은 모델과 `mode`별 면 이미지(`faces[].mesh`·`faces[].image_url`) 또는 반복 텍스처(`texture.meshes`·`texture.image_url`·`texture.repeat`)를 제공한다. `character`는 캐릭터·소품 모델과 이미지 또는 문자를 제공한다. 기본 SDK는 모델을 자리 박스와 `scale` 범위에 맞추고 30분마다 새로 요청한다. 수동 경로는 표시할 소재와 토큰을 함께 갱신한다. [응답 예](https://metamoa.com/ads/docs) · [API](https://metamoa.com/api#ads) · [SDK 소스](https://metamoa.com/ads/sdk.js) |
| 수동 표시·이벤트 | 운영자 화면이나 자리 API로 켜 놓은 이름에 `serve(name)`을 부른다. SDK의 `attach`·`slot` 없이 받은 모델과 지정 면을 직접 그릴 수 있다. `report(name, event)`에는 직접 받은 `ad.token`을 넣고 `flush()`로 전송한다. `imp` 필드는 `token, ms, area, inside, vis, focus, inputs, wd`, `time`은 `token, ms, vis, inputs, wd`, `click`은 `token, trusted, wd`다. SDK는 `POST /ads/v1/events`에 `{space, key, events}`를 최대 20건씩 묶어 보낸다. 응답의 `accepted`·`excluded`와 월 정산은 업체 서버에서 확인한다. `enter_url`은 서버의 브랜드 입장 경로다. [직접 렌더링·이벤트 규격](https://metamoa.com/ads/docs) · [보고 소스](https://metamoa.com/ads/sdk.js) |
| 비율·크기·형식 | 광고주 이미지 입력은 PNG·JPEG·WebP, 최대 2MB·각 변 4,096px, 지정 비율 오차 2%까지. 배포는 WebP다. `GET /api/ads/options`에서 `image.faces[]`의 앞면 이미지는 `billboard-low` 2048:784와 1,024×392px 이상, `billboard-stand` 2048:848과 1,024×424px 이상이다. 두 모델의 반복 텍스처(`texture`)는 1:1과 1,024×1,024px 이상이다. 소재는 선택한 모델과 표시 방식의 규격을 따른다. GLB는 glTF 2.0 단일 파일, 최대 6MB, 텍스처 내장·외부 URI 금지. 공개 송출 형식은 정적 이미지·모델·문자다. [업로드 규격](https://metamoa.com/ads/docs) · [상품·모델 데이터](https://metamoa.com/api/ads/options) |
| 기본 SDK의 시야 판정 | 200ms 주기로 모델 경계 상자의 여덟 꼭짓점을 카메라에 투영한다. 투영 사각형의 50% 이상이 화면 안에 있고 겹친 부분이 화면의 1.5% 이상이며, 탭이 보이는 상태에서 2초가 이어지면 토큰당 `imp` 1건을 보낸다. 가까운 절단면 뒤에 꼭짓점이 걸리면 면적을 0으로 처리한다. 다른 건물에 가린 면적, 실제 소재 면의 각도, 창 포커스는 클라이언트의 이 판정에 들어가지 않는다. 클라이언트는 `focus`를 보내며 서버는 창에 포커스가 있는 노출만 인정한다. `time`은 첫 노출 뒤 보인 시간을 5초 단위로 보내고 서버가 입력 활동·상한을 확인한다. [SDK의 시야 판정](https://metamoa.com/ads/sdk.js) · [서버 규칙](https://metamoa.com/ads/docs) |
| 서버 집계 | 승인 출처와 토큰의 서명·수명·접속 주소 묶음, 탭·포커스, 최소 시야, 반복·봇·자동 브라우저·운영자 본인·사람 확인, 캠페인 예산을 검증한다. 클릭·입장은 먼저 인정된 노출의 토큰이 필요하다. 클릭은 브라우저가 사용자의 실제 입력으로 표시한 이벤트만 센다. 공간 관리의 `GET /api/space/{space_id}/ads/stats`에서 규칙 적용 전후와 운영자 몫을 본다. [검증 규격](https://metamoa.com/ads/docs) · [집계 API](https://metamoa.com/api#ads) |
| 승인 출처·리퍼러 | 회사가 승인한 공간에서 요청한다. 자체 도메인은 같은 등록 도메인, `vercel.app`·`github.io`는 같은 호스트, 하위 경로 등록 공간은 리퍼러(요청을 시작한 문서 주소) 경로도 승인 경로 안이어야 한다. SDK의 `fetch`는 `no-referrer-when-downgrade`를 지정한다. 경로를 숨기는 정책이나 다른 미리보기 호스트는 승인 조건과 대조한다. 광고 API의 CORS 허용과 서버의 출처 심사는 함께 적용된다. [출처 규칙·오류 코드](https://metamoa.com/ads/docs) · [요청 코드](https://metamoa.com/ads/sdk.js) |
| Turnstile과 지도 화면 | SDK는 `/ads/human`을 화면 밖 1px iframe(별도 웹 문서)으로 열고 `mm-ads-pass` 메시지로 받은 패스를 `imp`에만 붙인다. 프레임은 포인터 입력과 탭 키 이동을 받지 않는다. 지도에 콘텐츠 보안 정책(CSP)이 있으면 `frame-src https://metamoa.com`을 허용해야 한다. 패스 누락 시 당장 광고는 보이고 노출만 보류된다. 월말 공간의 확인 불가 비율이 20% 이하면 문서상 보류를 풀고 초과하면 무효 처리한다. 공개 문서는 확인 불가 비율의 분모를 정의하지 않는다. 확인 실패는 제외다. 브랜드로 이동하는 `/ads/go`는 별도의 작은 확인 화면을 약 1~2초 보여 주며, 실패하면 이동은 진행하고 입장만 세지 않는다. [사람 확인·입장 규격](https://metamoa.com/ads/docs) · [iframe 소스](https://metamoa.com/ads/sdk.js) |
| 운영자 의무·배치 | 약관 제3조와 제4조의2에 따라 권한 있는 공간을 목록에 올리고 메일·사이트 확인·발급 키 중 하나로 소유를 확인한다. 제4조의4에 따라 다시 동의하고 공간별 광고를 켜며, 제공 스크립트와 등록한 자리를 자기 공간에 둔다. 자리별 위치·크기·종류·업종을 관리한다. 자동화·반복으로 노출·클릭·입장을 부풀리거나 스크립트·이벤트를 조작하면 집계 제외, 지급 보류·차감, 게재 중지 대상이다. 별도 배치 금지 거리나 광고 표시 문구·위치 의무는 공개 광고 조항과 SDK 안내에서 확인하지 못했다. 일반 공간의 불법·유해 콘텐츠와 권리 침해 제한은 적용된다. 기존 메쉬에서 소재·표시 문구를 쓰는 조건은 지면 승인에서 확인한다. [이용약관 제3~5조](https://metamoa.com/terms) · [광고 표시 계획](#locationquest-연결안) |
| 지급 | 운영자 등급의 배분율은 위 표 기준이다. 배분은 무효 트래픽을 걷어낸 매체 공급가에 적용한다. 제작비는 배분 대상에서 제외한다. 원화로 월 정산 후 검토하고 개인 계좌에 직접 지급하는 절차를 공개한다. 지급 최소액·확정 지급일·지급 수수료와 개인의 실제 원천징수 세율은 미공개다. [약관 제4조의4](https://metamoa.com/terms) · [운영자 안내](https://metamoa.com/ads/partners) · [정산 정보](https://metamoa.com/privacy) |

`faces[].image_url`을 읽을 수 있다는 사실과 기존 판에서 그 소재를 과금용으로 쓸 수 있는 권한은 별도로 확인한다. 문서는 회사가 준 모델의 지정 면에 표시하는 절차를 명시한다. 기본 SDK에는 자리 제거·연결 해제 함수가 없다. 타일이 열릴 때마다 `attach`·`slot`을 다시 호출하는 설계는 이벤트 리스너와 갱신 타이머가 늘어나므로, 지도 수명에서 자리를 어떻게 관리할지 도입 전에 결정한다. [SDK 공개 함수](https://metamoa.com/ads/sdk.js) · [직접 표시 규격](https://metamoa.com/ads/docs)

### 다른 후보의 공개 코드와 요청 규격

- **Borellion.** `new Borellion(adUnit, format, style, height, renderer, …)`이 배너 메쉬와 텍스처를 만든다. 소재 공급은 기본적으로 Prebid가 켜져 있다. 코드의 직접 공급 갈래는 `GET https://api.borellion.com/api/ad?ad_unit_id=…&url=…`로 현재 페이지 주소를 넘겨 `Ads[0].asset_url`·`cta_url` 및 `CampaignId`를 받는다. `sendOnLoadMetric()`의 GraphQL(데이터 요청 규격) 이벤트 `visits`는 첫 배정 콜백에서 텍스처 로드를 시작한 뒤 바로 호출한다. 이 호출의 조건에 화면 표시 완료는 없다. `onClick()`은 `clicks`를 보고한다. `refreshIfVisible()`은 30초마다 화면에 들어오는지 보고 소재를 다시 요청한다. 이 클라이언트 코드에서 연속 노출 시간·가림·서버의 과금 승인 규칙은 확인하지 못했다. 라이브러리 내부의 소재와 분석 함수를 기존 메쉬용 과금 API로 쓰려면 별도 승인이 필요하다. [3D 배너 소스](https://github.com/borellion/sdk/blob/7e6fd3702b4896dff988a09b2a442a177ad917de/threejs/src/index.js) · [요청·보고 소스](https://github.com/borellion/sdk/blob/7e6fd3702b4896dff988a09b2a442a177ad917de/utils/networking.js) · [시야 함수](https://github.com/borellion/sdk/blob/7e6fd3702b4896dff988a09b2a442a177ad917de/utils/helpers.js)
- **Adshares.** 공식 개요는 `POST /find`에 `zone_id, format, context`를 보내고 `serve_url, creative_sha1, view_url, click_url`을 받는 흐름을 설명한다. 확인한 AdServer 소스에서 실제 라우트는 `POST /supply/find`이고 본문은 `{context, placements}`를 사용한다. `findJson()`이 연결된 `GET·POST /supply/anon`은 `pay_to, view_id, width, height, medium, context.site.url`과 선택 `type, mime_type`을 받아 `banners[]`를 돌려준다. 지면 사양에 맞는 소재만 받고 해시를 검사한 뒤 그린다. `logNetworkView()`·`logNetworkClick()`은 각각 `/l/n/view/{banner_id}`·`/l/n/click/{banner_id}`를 처리하며 기록된 노출 식별자와 광고주 서버에 이어지는 URL을 쓴다. HTML 응답은 문서 형식이므로 운영 서버와 메쉬에 붙일 이미지·동영상 형식을 따로 맞춘다. [공식 개요](https://docs.adshares.net/ads/adshares-for-metaverse.html) · [실제 라우트](https://github.com/adshares/adserver/blob/59b683c20ab330def00dda02367bc7c0d77b926e/routes/supply.php) · [요청·응답 및 집계 소스](https://github.com/adshares/adserver/blob/59b683c20ab330def00dda02367bc7c0d77b926e/app/Http/Controllers/SupplyController.php)
- **Anzu · Glitch.** `GameAdvertising.createSession(title_id, data)`는 `POST /titles/{title_id}/advertising/sessions`, `storeEvent(title_id, session_id, data)`는 `POST /titles/{title_id}/advertising/sessions/{session_id}/events`다. 입력에는 `token, provider, placement, format, event_type`과 선택 `event_uuid, provider_event_id`가 있다. `impression, viewable, measurement, channel_registered, clicked, no_fill`은 Glitch가 받는 사건 이름이다. `inGamePlacements()`는 `surface_type: mesh`, `channel_name`, `aspect_ratio` 등을 읽는다. `GameAdProviderApp`은 `provider: anzu`, `platform: web`, `app_key`, `mode`를 제공한다. 세션 응답은 공개 메서드에서 호출자가 타입을 지정하며, 소재 다운로드·GPU 표시·Anzu의 유효 노출 판정은 이 소스의 공개 계약에 없다. 유효 노출 정산은 별도 Anzu 연결을 요구한다. [타입과 메서드](https://github.com/Glitch-Gaming-Platform/Glitch-Javascript-SDK/blob/d4a2411cb542ca9343237f23be556bf499691001/src/api/GameAdvertising.ts) · [라우트](https://github.com/Glitch-Gaming-Platform/Glitch-Javascript-SDK/blob/d4a2411cb542ca9343237f23be556bf499691001/src/routes/GameAdvertisingRoute.ts) · [Anzu 게시자 약관](https://www.anzu.io/hubfs/08212025%20Anzu%20-%20Publisher%20Terms%20and%20Conditions.pdf)
- **AdInMo.** `AdinmoTexture.Init()`은 Unity 이미지 요소를 찾고 `AdinmoReplace`의 초기화를 호출한다. 공개 콜백은 `SetOnReadyCallback()`·`SetOnFailCallback()`이며 `OnReady()`·`OnFail()`이 전달한다. `web.jslib`의 `GetUserAgentJS()`는 Unity 쪽에 브라우저 식별 문자열을 넘긴다. 광고 요청 본문과 노출 이벤트는 공개 브리지에 없고 핵심은 바이너리 `Plugins/AdinmoPlugin.dll`에 있다. 공식 배치 안내는 가림 검사와 유효 광고를 보는 시간 측정을 설명한다. 앱 키·자리 키를 쓰는 Unity 절차까지 확인했다. [텍스처 소스](https://github.com/AdInMo-Ltd/unity-plugin/blob/cf863aad3f7e3b11aa98512fdd598574c2355f8c/Scripts/AdinmoTexture.cs) · [웹 브리지](https://github.com/AdInMo-Ltd/unity-plugin/blob/cf863aad3f7e3b11aa98512fdd598574c2355f8c/Scripts/web.jslib) · [바이너리 목록·라이선스](https://github.com/AdInMo-Ltd/unity-plugin/tree/cf863aad3f7e3b11aa98512fdd598574c2355f8c) · [배치와 측정 안내](https://documentation.adinmo.com/ad-placements-and-debugging-tools)

### 회로도 · 송출과 정산

```mermaid
flowchart LR
  buyer[광고주·구매 플랫폼] -->|캠페인 제출| review[캠페인 심사]
  owner[공간과 운영자 승인] -->|지면 개설| slot[광고 자리 등록]
  consent[이용자 광고 처리 조건] -->|요청 허용| request[광고 요청]
  review -->|공급 대상 지정| request
  slot -->|활성 자리 선택| request
  request -->|HTTPS로 요청| serve[광고 엔진 응답]
  serve -->|채울 광고 없음| empty[빈 광고판]
  serve -->|승인 소재와 토큰| material[광고판 표시]
  material -->|표시 뒤 시야 확인| view[시야·시간 판정]
  view -->|통과| event[노출 이벤트]
  event -->|HTTPS로 이벤트 제출| verify[엔진 서버 검증]
  verify -->|제외| rejected[무효 건]
  verify -->|유효| report[일별 리포트]
  report -->|배분·공제 적용| close[계약 주기별 정산·확정]
  close -->|확정액 송금| payout[운영자 지급]
```

광고 엔진은 소재를 준 뒤 브라우저가 보낸 이벤트를 검증하고, 통과한 노출을 정산에 반영한다. [메타모아 이벤트·집계 규격](https://metamoa.com/ads/docs) · [공간운영자 배분 약관](https://metamoa.com/terms)

<details>
<summary>회로도 노드와 간선</summary>

| id | 이름 | 종류 | 열 | 행 | 다루는 값 |
| --- | --- | --- | --- | --- | --- |
| buyer | 광고주·구매 플랫폼 | 원천 | 0 | 0 | 광고 소재, 타깃, 예산 |
| review | 캠페인 심사 | 판정 | 1 | 0 | 소재·매체 심사, 집행 자격 |
| owner | 공간과 운영자 승인 | 판정 | 0 | 1 | 운영 도메인, 소유 확인, 지급 유형 |
| slot | 광고 자리 등록 | 처리 | 1 | 1 | 자리 이름, 크기, 위치와 방향 |
| consent | 이용자 광고 처리 조건 | 판정 | 1 | 2 | 해당 법적 근거, 선택 상태, 연령 정책 |
| request | 광고 요청 | 처리 | 2 | 1 | 허용된 자리·소재 유형, 지급 대상 공간 |
| serve | 광고 엔진 응답 | 처리 | 3 | 1 | 소재 주소와 광고별 노출 토큰 |
| empty | 빈 광고판 | 결과 | 4 | 0 | 광고 미배정·오류 때 기본 재질 |
| material | 광고판 표시 | 처리 | 4 | 1 | 읽을 수 있는 소재·광고 표시 |
| view | 시야·시간 판정 | 판정 | 5 | 1 | 탭, 화면 크기, 가림·각도 적용 범위, 연속 시간 |
| event | 노출 이벤트 | 처리 | 6 | 1 | 표시한 소재와 타임스탬프, 업체 토큰 |
| verify | 엔진 서버 검증 | 판정 | 7 | 1 | 중복, 봇, 승인 도메인, 캠페인 상태 |
| rejected | 무효 건 | 결과 | 8 | 0 | 제외 횟수와 사유 |
| report | 일별 리포트 | 결과 | 8 | 1 | 유효 노출, 과금액, 잠정 게시자 몫 |
| close | 계약 주기별 정산·확정 | 처리 | 9 | 1 | 조정 내역, 배분율, 지급 가능액 |
| payout | 운영자 지급 | 결과 | 10 | 1 | 정산 통화, 입금액, 수수료, 증빙 |

| from | to | 라벨 | 근거·조건 |
| --- | --- | --- | --- |
| buyer | review | 캠페인 제출 | 광고 엔진이 검수한 소재와 예산만 집행 |
| review | request | 공급 대상 | 캠페인의 매체·위치·기간이 맞는 요청 |
| owner | slot | 자리 개설 | 운영 도메인 승인, 광고 게재 동의 |
| slot | request | 자리 선택 | 보이는 구역의 활성 자리만 요청 |
| consent | request | 요청 허용 | 광고 처리 조건을 충족한 방문만 요청 |
| request | serve | 소재 배정 | 예산·타깃·형식에 맞는 광고 선택 |
| serve | empty | 미배정 | 빈 응답·형식 불일치·로드 실패 때 과금 이벤트 없음 |
| serve | material | 소재 전달 | 업체가 승인한 표시 방식과 비율 유지 |
| material | view | 표시 후 판정 | 실제 표시가 끝나고 탭이 보일 때 계시 |
| view | event | 조건 충족 | 시간·면적과 계약한 그 밖의 조건을 만족한 토큰만 전송 |
| event | verify | 서버 제출 | 재시도 때 같은 이벤트로 식별 |
| verify | rejected | 중복·무효 제외 | 업체 검증으로 보류 또는 제외 |
| verify | report | 유효 노출 기록 | 업체가 승인한 과금 단위만 반영 |
| report | close | 기간 확정 | 무효·환불 조정과 계약 배분 적용 |
| close | payout | 지급 | 지급 기준과 세금·수수료를 반영 |

</details>

### 연결 우선순위

1. **메타모아**에서 승인 주소와 기존 광고판 위치를 등록하고 업체 모델로 송출·리포트를 대조한다. 공간 클릭 이력에 따라 계약 가능한 과금 방식을 확인한다. 기존 판의 소재·측정 승인은 별도로 확인한다. [자리 규격과 SDK](https://metamoa.com/ads/docs) · [이용약관](https://metamoa.com/terms)
2. **Borellion과 타겟픽**의 적용 조건을 확인한다. Borellion은 `ads.txt`와 발급 단위로 3D 배너를 배치하고 헤드셋 없이 연 한국 방문의 유료 송출·지급을 확인한다. 타겟픽은 광고 자산의 3D 표시·표기와 보고 승인에 맞춰 시험한다. [Borellion 시작](https://docs.zesty.xyz/guides/developers/getting-started) · [배너](https://docs.zesty.xyz/guides/developers/integrate/threejs) · [지급](https://docs.zesty.xyz/guides/developers/payments) · [타겟픽 API](https://docs.targetpick.io/api/common)
3. **Adshares와 Anzu**는 각각 계약할 광고 서버와 독립 웹 지면을 받는 공급 경로를 확인한다. [Adshares 연동](https://docs.adshares.net/ads/adshares-for-metaverse.html) · [Glitch JavaScript SDK](https://glitch-gaming-platform.github.io/Glitch-Javascript-SDK/interfaces/api_GameAdvertising.GameAdProviderApp.html)

## 기존 조사 후보와 웹 지면 수용 여부

2026-12-10 KST 기준, 기존 후보의 공개 지원 환경과 당시 출처를 함께 남긴다. 현행 웹 광고판 판정은 [후보 비교](#후보-비교)에 있다.

| 업체 · 운영 상태 | 장면에 공급하는 소재 | 연동 방식·확인한 환경 | 독립 웹 지면 수용 | 광고 수요·공개 최소 조건 | 측정·게시자 정산 | 공식 출처 |
| --- | --- | --- | --- | --- | --- | --- |
| **메타모아** · 광고 관리·웹 개발 문서·약관 공개 | WebP 이미지, 텍스처, GLB(3D 모델 파일). 벽 간판, 바닥 모델, 공중 배너, 캐릭터 소품. 동영상 응답은 공개 규격에 없다. | 웹 SDK, 소재 URL, 광고 요청·이벤트 API. Three.js에 모델을 자동 배치한다. Babylon.js·PlayCanvas·Unity WebGL은 직접 렌더링하고 SDK로 보고한다. | **바로 붙일 수 있음.** 독립 사이트 주소를 등록하고 소유를 확인한 뒤 지면을 켠다. 기본 응답은 모델·면 이미지에 맞춘 규격이다. | 광고주가 캠페인을 넣고 플랫폼이 심사·배정한다. 직접 선택과 추천이 있으며 공개 DSP 연결은 확인하지 못했다. 공통 가입 최소 트래픽은 미공개다. 공간 클릭 이력 없이 선택할 수 있는 과금은 CPA·노출 시간형이다. | SDK 시야 판정과 서버의 무효 트래픽 제외. 원화 월 정산, 등급별 운영자 몫은 아래 표 참조. | [광고 안내](https://metamoa.com/ads/docs) · [API](https://metamoa.com/api#ads) · [약관](https://metamoa.com/terms) |
| **Zesty Market/Borellion** · 광고 모집·개발 문서·공개 코드 유지 | 공간 안 배너. 공개 웹 SDK의 광고판 형식을 확인했다. | 웹 SDK·공개 코드. A-Frame·Babylon.js·PlayCanvas·Three.js·WebXR과 Unity·visionOS 문서가 있다. | **가입 후 확인.** 독립 3D 웹 경험에 설치하는 경로가 있다. WebXR 헤드셋 없이 여는 한국 방문의 유료 공급 범위는 공개 문서에서 확인하지 못했다. | 광고주 캠페인과 광고 제휴 수요. 도메인에 `ads.txt`를 게시해야 한다. 최소 방문자 및 한국 광고 배정량은 공개 자료에서 확인하지 못했다. | 유료 노출 수익을 Stripe로 월별 지급한다. 과금 기준, 배분율, 지급 최소액·통화와 한국 개인 수취는 확인하지 못했다. | [개발 문서](https://docs.zesty.xyz/guides/developers/getting-started) · [공개 SDK](https://github.com/borellion/sdk) · [공개 지급 조건](https://docs.zesty.xyz/guides/developers/payments) · [광고 수요 공지](https://borellion.substack.com/p/announcing-zesty-sdk-v3) |
| **Adshares** · 프로토콜·광고 서버 공개 | 요청한 형식에 맞는 소재 URL과 노출 보고 경로. 가상 공간에서 광고 소재를 직접 배치한다. | 렌더러 무관 광고 서버 프로토콜과 공개 소스. Decentraland 지면 사례가 있다. | **가입 후 확인.** 규격을 구현하면 외부 지면 연동 가능. 외부 3D 지면 승인과 구매 수요를 맡을 서버를 확보해야 한다. | 참여 광고 서버에 광고를 낸 구매자가 경매에 참여한다. 게시자 최소 트래픽은 거래 서버별 확인. | 렌더 측이 시야를 재고 광고주 서버가 유효 건을 확인해 ADS 토큰으로 지불한다. 거래소 환전, 최소 출금액, 수수료는 연결 서버·지급 경로에 따른다. | [3D 공간 프로토콜](https://docs.adshares.net/ads/adshares-for-metaverse.html) · [광고 서버](https://docs.adshares.net/adserver/index.html) · [공식 활용 사례](https://adshares.net/metaverse) |
| **Anzu** · 게시자 상품과 약관 공개 | 장면에 들어가는 이미지·동영상. | Unity 등 엔진 SDK. Glitch의 JavaScript SDK에 Anzu의 `web`·`unity_webgl` 등 배포 항목이 있다. Anzu 정책 원문에도 브라우저와 API 연동이 명시돼 있다. | **가입 후 확인.** Glitch의 배포 항목은 Anzu가 독립 3D 웹 공간을 승인했다는 증거와 구분한다. 승인 범위와 제공 SDK·API를 계약에서 확인한다. | 프로그래매틱과 브랜드·대행사 수요. 공개 공통 트래픽 최소치는 확인하지 못했다. | 업체 집계와 게시자 약관을 적용한다. 별도 합의가 없으면 보고 순수익의 60%, 순수익을 보고한 달 말부터 90일 이내, 500달러 미만 이월 가능. | [Unity 게시자 안내](https://go.anzu.io/intrinsic-ads-for-unity-publishers) · [Glitch 웹 연동](https://glitch-gaming-platform.github.io/Glitch-Javascript-SDK/interfaces/api_GameAdvertising.GameAdProviderApp.html) · [Anzu 개인정보 정책](https://www.anzu.io/hubfs/Anzu%20-%20Privacy%20Policy%20-%20December%202025.pdf) · [게시자 약관 8조](https://www.anzu.io/hubfs/08212025%20Anzu%20-%20Publisher%20Terms%20and%20Conditions.pdf#page=8) |
| **AdInMo** · 게시자 SDK·판본 문서 공개 | 장면 내 이미지·동영상 광고판과 다른 장면 광고 형식. | Unity SDK. 배치 안내는 Unity WebGL을 베타로 명시하고, 릴리스 노트도 WebGL 지원을 기록한다. | **불가.** 공개 라이선스와 WebGL 지원 범위는 Unity 애플리케이션이다. | 광고주·수요 파트너 캠페인. 게시자 등록·승인과 테스트가 필요하다. 공통 최소 트래픽은 확인하지 못했다. | 업체 SDK로 집계한다. 공개 개발 문서에서 공통 배분율·지급 통화·주기·최소액을 확인하지 못했다. | [SDK](https://documentation.adinmo.com/sdk-integration) · [배치](https://documentation.adinmo.com/adding-placements) · [릴리스 노트](https://documentation.adinmo.com/release-notes) |
| **Gadsme** · 게시자 상품·약관 공개 | 3D 장면에 붙이는 이미지·동영상과 오디오. | Unity·Unreal·C++ 자체 엔진 SDK. 약관은 업체가 제공하는 태그와 다른 측정 기술도 허용한다. | **가입 후 확인.** 일반 브라우저용 렌더링 API와 독립 지면 승인 근거는 확인하지 못했다. | 관리형 네트워크, 광고주·대행사·구매 파트너, 프로그래매틱. 계약상 지면·기술 사양 승인. | 대시보드와 무효 트래픽 검증. 최소 350미국달러. 청구서 접수 또는 자동 청구서 승인 후 60일 이내. 배분율은 계약 확인. | [게시자 상품](https://www.gadsme.com/publishers) · [게시자 약관 7조·부록 3](https://www.gadsme.com/legal/publisher-general-terms-and-conditions) |
| **Frameplay** · 현행 개발 문서와 게시자 상품 공개 | 장면 안 이미지·동영상 광고판. | Unity·Unreal 개발 문서. Unity 구판 v2는 WebGL을 지원했으나 현행 v3 목록은 Windows·macOS·iOS·Android·PlayStation·Xbox다. | **불가.** 공개 v3 배포 목록에 브라우저가 없다. | 자체·연결 수요. Venatus와 iion이 Frameplay 지면에 수요를 공급한다고 발표했다. 개발자·프로젝트 승인 필요. | 면적·가림·각도·시야 시간 측정. 배분율·지급 일정·최소액·통화는 공개 게시자 안내에서 확인하지 못했다. | [Unity v3](https://docs.frameplay.gg/unity/) · [Unity v2](https://docs.frameplay.gg/unity/unityLegacy/) · [측정](https://docs.frameplay.gg/guide/revenue/) · [Venatus 제휴](https://www.venatus.com/blog/venatus-expands-in-game-advertising-offering-with-frameplay) · [iion 제휴](https://www.iion.io/blog/frameplay-and-iion-form-strategic-partnership-to-create-global-in-game-advertising-powerhouse) |
| **Adverty** · 2026년 3분기 공시와 In-Play 게시자 자료 공개 | 장면에 보이는 In-Play 이미지·동영상 광고. | Unity SDK 공개 이력과 모바일 앱 사업 자료를 확인했다. 현재 독립 웹 SDK·태그·소재 API는 확인하지 못했다. | **가입 후 확인.** 독립 웹의 자리 승인과 측정 방식을 업체 계약에서 확인해야 한다. | 모바일 앱 지면과 광고 구매 수요. 공개 공통 최소 트래픽은 확인하지 못했다. | 공개 기업 자료의 수익화 실적과 게시자 실제 배분·지급 조건은 구분한다. 지급액·주기·통화는 확인하지 못했다. | [Unity SDK 발표](https://news.cision.com/adverty-ab/r/adverty-s-unity-sdk-goes-from-beta-to-full-public-release-with-improved-performance-and-new-features%2Cc2898815) · [2026년 3분기 공시](https://storage.mfn.se/915d12d1-bc9c-44e4-a14c-6857d39c1ffd/adverty-q3-2026-sve.pdf) |
| **iion** · 광고 거래·지면 파트너 약관 공개 | Frameplay·Anzu 같은 파트너를 통해 장면 내 광고 구매. | iion의 광고 거래 연결과 장면 렌더링 파트너의 SDK를 조합한다. | **가입 후 확인.** 독립 웹 광고판의 공급·측정은 파트너의 계약 범위를 따른다. | iion 구매자와 파트너 공급망. 가입 계약서에 지면·지급 조건을 정한다. | 판매 노출 집계. 약관상 누적 500달러까지 보류 가능, 배분·지급 일정은 개별 계약서, 외국 송금·중계은행 수수료는 게시자 부담. | [Frameplay 제휴](https://www.iion.io/blog/frameplay-and-iion-form-strategic-partnership-to-create-global-in-game-advertising-powerhouse) · [지면 파트너 약관 4조](https://www.iion.io/inventory-partner-general-terms-conditions) |
| **Venatus** · 광고 상품과 Frameplay 제휴 공개 | 웹 디스플레이·동영상과 Frameplay 제휴 장면 광고. | 일반 웹 태그·광고 운영. 장면 안 송출은 제휴사 연동. | **가입 후 확인.** Venatus 단독 SDK로 외부 광고판을 붙이는 근거는 확인하지 못했다. | 브랜드·대행사·프로그래매틱. 3D 지면 가입 최소치는 확인하지 못했다. | 3D 연동의 측정·정산은 제휴 구조와 게시자 계약을 확인한다. | [광고 형식](https://www.venatus.com/platform/tech/high-impact-formats) · [Frameplay 제휴](https://www.venatus.com/blog/venatus-expands-in-game-advertising-offering-with-frameplay) |
| **Playwire** · 웹·앱 광고 운영 | 페이지 디스플레이·동영상과 보상형. | 웹·앱 광고 SDK, 태그. | **불가.** 공개한 상품은 웹 화면·앱 광고 공간에 붙인다. 3D 광고판 송출 규격은 확인하지 못했다. | AdX, 헤더 비딩(광고 요청 전 여러 구매자 입찰), 광고주 캠페인. 웹 월 50만 페이지 조회 또는 앱 일일 활성 이용자 1,000명이 공개 기준이다. | 매체 광고 정산을 운영한다. 기존 웹·앱 조건을 3D 메쉬에 적용할 근거는 없다. | [게시자 가입·수요 FAQ](https://www.playwire.com/faq) |
| **Admix/LandVault** · 기존 제품 이력과 인수 공개 | 기존 In-Play SDK의 장면 광고판·TV. | 과거 SDK 등록은 남아 있다. 2022년 LandVault와 합쳤고 2024년 Infinite Reality의 인수가 발표됐다. | **가입 후 확인.** 남아 있는 과거 설명으로 신규 외부 지면 계약을 판단할 수 없다. 현행 신청·웹 배포 경로를 확인하지 못했다. | 과거 연결 수요와 현재 신규 계약은 구분한다. 현행 최소 트래픽과 게시자 지급 조건은 확인하지 못했다. | 기존 상품의 측정·지급은 현행 조건 확인이 필요하다. | [기존 제품 등록](https://marketplace.microsoft.com/en-us/product/wamgroupltd1612962755264.admix) · [합병 공지](https://www.dip-capital.com/article/admix-merges-with-landvault-and-goes-all-in-on-web3) · [투자사 인수 공지](https://www.svv.ai/news/3xjmr8mglc0ilgm6bnheuosxlwrsmx) |
| **Bidstack** · 기존 영국 법인 청산, 사업·자산 매각 | 기존 SDK로 3D 면에 이미지·동영상 배치. | 과거 SDK와 Prebid 어댑터의 문서가 남아 있다. 관리인은 Virtual Sport Technology에 사업·자산을 매각했다고 밝혔다. | **가입 후 확인.** 어댑터 문서로 신규 매체 계약이나 현재 수요를 판단할 수 없다. | 과거 Azerion 거래와 별개로 현행 외부 웹 신청·수요·최소 조건은 확인하지 못했다. | 현행 지급 주체·배분·통화·지급 시점은 계약 확인이 필요하다. | [영국 등기](https://find-and-update.company-information.service.gov.uk/company/09835625) · [관리인 공지](https://www.alvarezandmarsal.com/insights/bidstack-limited) · [과거 계약 공시](https://www.lse.co.uk/rns/BIDS/two-year-commercial-deal-with-azerion-at2l5ez4qkt9ubi.html) · [Prebid 어댑터](https://docs.prebid.org/dev-docs/bidders/bidstack.html) |

### 자체 공간 안에서 광고를 공급하는 서비스

| 서비스 · 운영 상태 | 송출·측정 | 수요·가입·정산 | 독립 웹 지면 판정 | 공식 출처 |
| --- | --- | --- | --- | --- |
| **Roblox Immersive Ads** · 제작자 문서 공개 | 3D 이미지·자동재생 동영상은 기준을 넘긴 노출, 클릭 재생 영상은 시청 시간, 포털은 유효 도착을 센다. | Roblox 광고와 Google 제휴 수요. 공개 경험은 월 고유 방문자 2,000명 이상과 계정·본인 확인 등 자격을 충족해야 한다. 다음 달 25일에 Robux로 적립한다. DevEx 현금화 기준은 30,000 Earned Robux다. | **불가.** Roblox 경험에 놓는 광고 단위다. | [송출과 자격](https://create.roblox.com/docs/production/monetization/immersive-ads) · [Google 제휴](https://blog.google/products/ads-commerce/immersive-ads-roblox/) · [DevEx 약관](https://en.help.roblox.com/hc/en-us/articles/115005718246-Developer-Exchange-Terms-of-Use) |
| **ZEPETO** · 월드 광고 SDK 공개 | 월드 SDK에서 광고를 호출하고 이용자의 광고 조회를 집계한다. | 월드 운영자 자격을 적용한다. 수익은 분기별 ZEM으로 적립한다. Studio의 Payoneer 출금 기준은 5,000 ZEM이다. | **불가.** ZEPETO 월드용 호출이다. 외부 웹 광고판 API는 확인하지 못했다. | [월드 SDK](https://docs.zepeto.me/world-sdk-guide/earning-money-by-adding-ads-within-the-world?hl=ru-RU) · [출금 절차](https://docs.zepeto.me/studio-guide-kr/ZVmud7wFTVlg-OVEs7jxRZir5k?docId=ufps2wPirHtIjF9xKqk-L) |
| **Decentraland** · 제작 도구·플랫폼 운영 | 외부 Adshares의 지면 연결 사례가 있다. Decentraland 공개 플랫폼 API에는 자체 광고 송출·지급 항목이 없다. | 광고주 수요·정산은 연결한 광고 서버에 따른다. | **가입 후 확인.** 자체 상품 후보는 없고 Adshares 프로토콜로 별도 검토한다. | [공식 API](https://docs.decentraland.org/apis) · [Adshares 사례](https://adshares.net/metaverse) |
| **The Sandbox** · 제작·게시 문서 공개 | Premium LAND 문서는 경험 안 광고판·영상으로 상점이나 다른 경험에 방문을 유도하는 방식을 소개한다. | 외부 사이트에 광고주 수요를 배정하고 노출을 정산하는 상품·조건은 공개 자료에서 확인하지 못했다. | **불가.** 문서의 적용 범위는 The Sandbox 경험이다. | [Premium LAND](https://docs.sandbox.game/en/owners/land/premium-land) |
| **Spatial** · 제작 도구·수익화 문서 공개 | Unity 기반 Creator Toolkit의 수익화 문서는 아이템·경제와 코인 현금화를 안내한다. | 외부 광고판에 필요한 광고 수요와 유효 노출 지급 약관은 확인하지 못했다. | **불가.** 공개 정산 모델은 Spatial 안 제품을 대상으로 한다. | [제작 환경](https://toolkit.spatial.io/) · [수익화](https://toolkit.spatial.io/docs/economy/monetization) |
| **Fortnite** · 섬 제작 규정 공개 | UEFN 규정의 상업 콘텐츠와 참여 기반 지급은 Fortnite 섬에 적용한다. | 독립 웹 사이트에 소재를 배정하고 광고 노출을 정산하는 상품은 확인하지 못했다. | **불가.** Fortnite 제작·게시·지급 범위에 한정된다. | [섬 제작 규정](https://legal.epicgames.com/fortnite/developer-rules) · [참여 지급](https://dev.epicgames.com/documentation/en-us/fortnite/engagement-payout-in-fortnite-creative) |
| **Super League** · 2026년 공시 공개 | 브랜드 캠페인과 파트너 플랫폼 내부 광고 사업을 공시한다. | 독립 웹 운영자가 광고를 요청하고 유효 노출로 지급받는 공개 게시자 API·약관은 확인하지 못했다. | **가입 후 확인.** 외부 지면을 받는 별도 계약 확인이 필요하다. | [2026-03-31 제출 10-K](https://ir.superleague.com/sec-filings/all-sec-filings/content/0001437749-26-010734/0001437749-26-010734.pdf#page=9) |
| **Sansar** · 플랫폼 자료 공개 | 과거 사업 자료에 공간 내 광고가 언급된다. | 확인한 공식 제작자 자료에서 외부 지면용 광고 수요·측정·지급을 찾지 못했다. | **가입 후 확인.** 외부 게시자 상품과 지급의 현행 근거가 없다. | [Sansar 제작자 상점](https://docs.sansar.com/store) · [현행 서비스 약관](https://sansar.com/legal/terms-of-service) |
| **ifland** · 서비스 종료 | 서비스 종료 뒤 신규 광고판 송출 경로가 없다. | SK텔레콤 공지와 서비스 종료 안내를 확인했다. | **불가.** 종료한 플랫폼이다. | [SK텔레콤 공지](https://www.sktelecom.com/customer/notice_detail.do?currentPage=1&index=418&keyword=&type=) · [종료 일정 보도](https://www.yna.co.kr/view/AKR20241216109651017) |

## 광고 요청·소재·노출 표준

| 표준·도구 | 광고판 연동에서 담당하는 일 | 확인할 계약·구현 조건 | 출처 |
| --- | --- | --- | --- |
| **OpenRTB 2.6** | 광고 자리 요청과 경매 응답을 주고받는 IAB Tech Lab 규격. 요청의 `imp`에서 광고 형식을 구분하고, 응답은 판매자가 약속한 소재·마크업 또는 URL을 공급한다. | 독립 3D 웹 지면을 받는 SSP(광고 지면 판매 플랫폼)와 구매자가 같은 지면·소재 유형을 계약해야 한다. 거래 규격 자체가 광고 수요나 정산 계약을 만들지 않는다. | [OpenRTB 2.6 원문](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md) |
| **OpenRTB Native 1.2** | 광고가 이미지와 제목 등 자산 데이터로 온다. 승인된 응답에서는 이미지 주소와 표시·클릭 이벤트 추적 주소를 따로 받는다. | 이미지 크기·비율, 광고 표시, 클릭 목적지, 유효 시점에 호출할 추적 주소를 계약한다. `assets`가 있다는 사실과 3D 재표시가 허용된다는 사실은 별도로 확인한다. | [Native 1.2 원문 배포](https://iabtechlab.com/standards/openrtb-native/) · [Prebid Native 안내](https://docs.prebid.org/prebid/native-implementation.html) |
| **VAST 4** | 동영상 광고의 XML(구조화 문서)로 재생 파일, 래퍼(다른 VAST 응답 참조), 노출·재생·오류 추적 주소를 준다. | 승인된 재생 파일과 브라우저 포맷, CORS, 무음 자동재생 정책, 완료·오류 보고를 맞춘다. 다운로드나 응답 수신 시점에 노출을 먼저 보내지 않는다. VAST 재생 사건과 3D 시야 판정은 계약에 따라 결합한다. | [VAST 표준과 4.3 문서](https://iabtechlab.com/standards/vast/) · [Prebid 동영상](https://docs.prebid.org/prebid-video/video-overview.html) |
| **Prebid.js** | 여러 광고 구매 입찰을 받아 비교한다. Native 자산 또는 동영상 입찰을 승인된 커스텀 렌더러로 넘길 수 있다. | 지면을 받아 주는 거래사와 3D 표시·추적 방식을 계약한다. 기본 HTML 템플릿이나 동영상 플레이어를 그대로 광고판으로 읽지 않는다. | [Native 연동](https://docs.prebid.org/prebid/native-implementation.html) · [커스텀 렌더러](https://docs.prebid.org/dev-docs/renderer.html) |

### 브라우저와 광고 태그 정책

브라우저는 교차 출처 iframe의 DOM(문서 객체 구조) 읽기를 제한한다. `drawImage`가 읽는 입력에는 이미지·비디오·캔버스 등이 있으며 iframe은 없다. 자산 URL을 직접 받는 경로에서도 제공 서버의 CORS(교차 출처 리소스 공유)가 맞아야 WebGL 텍스처로 올릴 수 있다. CORS를 열어 둔 이미지와 교차 출처 iframe 전체는 서로 다른 입력이다. 메타모아의 사람 확인용 iframe은 검증 신호에 쓰이며 광고 소재는 SDK·API로 받는다. [동일 출처 정책](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy) · [`drawImage` 입력](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/drawImage) · [WebGL 텍스처의 교차 출처 규칙](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/Tutorial/Using_textures_in_WebGL) · [메타모아 이벤트 규격](https://metamoa.com/ads/docs)

| 서비스 | 공식 문서에서 확인한 적용 조건 | 광고판 판정 | 출처 |
| --- | --- | --- | --- |
| Google AdSense | 코드 변경 정책은 성과를 인위적으로 부풀리거나 전환에 해를 주는 변경, 광고 타기팅 조작과 광고를 가리는 구현을 제한한다. 정책상 허용되는 다른 배치도 별도 규정에 따른다. H5 광고 API의 공식 형식은 전면·보상형이다. | 일반 태그에서 소재를 떼어내 캔버스로 다시 그려 과금할 공개 권한·단위가 없다. | [광고 코드 변경](https://support.google.com/adsense/answer/1354736) · [허용되는 특수 구현](https://support.google.com/adsense/answer/1354742?hl=en) · [H5 광고 위치](https://developers.google.com/ad-placement/docs/placement-types) |
| 카카오 AdFit | 운영정책은 광고 매체와 단위를 등록·심사하고 제공 SDK·스크립트를 설치하도록 한다. 제한 항목에 “스크립트 및 SDK를 임의로 수정 / 변조하는 경우”를 명시한다. | 승인된 상품 태그를 소재 추출이나 캔버스 과금용으로 바꾸는 경로는 없다. | [AdFit 운영정책](https://adfit.kakao.com/web/html/use.html) |
| 네이버 애드포스트 | 약관과 운영정책의 등록 미디어와 제공 광고 위치에 적용한다. | 외부 3D 웹에 등록하는 광고판 상품과 소재 API를 확인하지 못했다. | [애드포스트 약관](https://adpost.naver.com/help/agreement) · [운영정책](https://adpost.naver.com/help/policy) |

### 보이는 노출과 고유 시청자

IAB·MRC의 2022-08-31 지침에서 정적 광고는 소재의 50% 이상이 연속 1초, 동영상은 같은 비율을 충족한 상태로 연속 2초 재생돼야 한다. 실제 보이는 부분이 화면의 1.5% 이상이어야 하며, 가림을 빼고 잰다. 각 축을 따로 잴 때 광고판 각도는 화면 기준 축마다 절댓값 55도 이내를 권고한다. 계약의 과금 규칙, 해당 상품의 MRC 인증 범위, LocationQuest 화면의 측정 결과는 각각 확인한다. [측정 지침 3.2절](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf#page=16) · [MRC 인증 서비스 목록](https://www.mediaratingcouncil.org/accreditation)

메타모아는 탭이 보일 때 모델이 화면 안에 들어온 비율과 면적, 연속 시간을 SDK로 보고하고 서버가 토큰·반복·사람 확인 조건을 검증한다. 공개 SDK는 모델 경계 상자를 투영한다. 다른 건물에 가린 면적과 소재 면의 각도는 재지 않는다. IAB·MRC와 같은 기준으로 구매할 계약이면 별도 확인이 필요하다. 운영 리포트에서 `광고 요청`, `표시`, `유효 노출`, `고유 시청자`를 각각 표시한다. 고유 시청자 수는 중복 제거 단위와 기간을 제공하는 업체 리포트가 있어야 적는다. 메타모아 문서의 유효 노출·클릭 합계를 고유 인원으로 환산할 근거는 없다. [SDK 집계·부정 검증·이벤트 규격](https://metamoa.com/ads/docs)

## 정산 조건과 국내 수취

| 공급자 | 배분 기준 | 지급 주기·최소액·통화 | 먼저 확인할 항목 | 공식 출처 |
| --- | --- | --- | --- | --- |
| 메타모아 | 2026-11-11 시행 등급. 운영자 선착순 1~10번째 90%, 11~100번째 80%, 이후 70%. 2027-01-01부터 신규 계약은 60%. 무효 트래픽을 제외한 공간별 매체 공급가에 적용한다. | 원화, 월 단위 정산 후 검토를 거쳐 지급. 최소 지급액, 지급일·지급 수수료는 공개 광고 약관에서 확인하지 못했다. | 공간 등록·운영자 확인과 게재 동의. 개인·사업자 유형과 연락처를 등록한다. 게재와 집행에 적용하는 공간 승인 및 지급 서류를 확인한다. | [약관 제4조의4·운영자 확인](https://metamoa.com/terms) · [광고 안내·등급](https://metamoa.com/ads/docs) |
| Zesty Market/Borellion | 광고 수입 내역을 대시보드에서 확인한다. | Stripe 월별 지급. 배분율·최소액·지급 통화는 공개 지급 문서에서 확인하지 못했다. | 한국 개인을 위한 연결 계정 자격과 지급 가능 통화·수수료, 한국 브라우저 트래픽의 수요를 확인한다. | [Borellion 지급 안내](https://docs.zesty.xyz/guides/developers/payments) · [Stripe 국가 안내](https://support.stripe.com/questions/pay-out-to-connected-accounts-in-other-countries?locale=en-GB) |
| Anzu | 2025-08-21 게시자 약관의 기본값은 보고 순수익의 60%. 순수익은 라이선스료·교환소·운영·환전·이체비 등을 뺀 기준이다. | 순수익을 보고한 달 말부터 90일 이내. 500달러 미만은 이월 가능. 은행 이체 수수료를 게시자가 부담한다. 최종 지급액은 청구 화면에서 확정한다. | 계약 당사자, 청구서·지급 통화, 독립 웹 승인, 한국 개인 지급. | [게시자 약관 8조](https://www.anzu.io/hubfs/08212025%20Anzu%20-%20Publisher%20Terms%20and%20Conditions.pdf#page=8) |
| Gadsme | 관리형 광고 순수익과 지급 책임은 약관·주문서의 기준을 따른다. | 최소 350미국달러. 청구서 접수 또는 자동 청구서 승인 후 60일 이내. 통화가 달라 환전할 경우 약관상 거래비 상한은 받을 금액의 6.2%다. | 한국 개인 지급 자격·수취 통화·계약 배분율. 무효·구매 파트너 미납으로 보류한 금액은 송출 합계와 대조한다. | [게시자 약관 7조·부록 3](https://www.gadsme.com/legal/publisher-general-terms-and-conditions) |
| Adshares | 광고주 서버가 유효 노출을 받아 지급을 검증한다. | ADS 토큰 정산. 지급 경로별 현금 출금 주기·최소액·환전 비용은 미확인. | 계약할 광고 서버, 지갑·거래소의 사용 가능 여부, 원화 환전 경로와 증빙. | [3D 공간 정산 규격](https://docs.adshares.net/ads/adshares-for-metaverse.html) |

메타모아의 2026-12-10 공개 CPM(과금 노출 1,000회당 광고비)은 8,000원이다. 광고주 매체비의 최소 집행액 10,000원은 지급 최소액과 별개다. 예를 들어 2027년 브론즈 배분 60%를 적용하면 유효 노출 1,000회당 운영자 배분액은 원천징수·별도 지급 수수료 전 4,800원이다(`8,000원 × 0.60`). 승인된 캠페인과 유효 노출이 잡혔을 때의 계산이다. [공개 요율·최소 집행·배분 등급](https://metamoa.com/ads/docs) · [월 정산 약관](https://metamoa.com/terms)

### 한국 개인이 해외 업체 수익을 받을 때

| 항목 | 계약·증빙에서 확인할 내용 | 근거 |
| --- | --- | --- |
| 해외 계약과 세금 서류 | 미국 원천징수 의무자가 요구하면 미국 비거주 개인은 W-8BEN(외국인 지위와 조약 적용을 증명하는 양식)을 지급자에게 제출한다. 지급자 소재지·소득 분류·소득 원천에 따라 세율과 다른 양식이 적용된다. 광고 수익 전체에 한미 조약의 특정 세율을 일괄 적용할 근거는 없다. 계약 상대, 소득 항목, 세율, 1042-S 등 원천징수 증빙 발급 여부를 확인한다. | [미국 IRS W-8BEN 안내](https://www.irs.gov/instructions/iw8ben) · [한미 조세조약](https://www.irs.gov/businesses/international-businesses/korea-tax-treaty-documents) · [IRS 원천징수 지침](https://www.irs.gov/publications/p515) |
| 한국 소득 분류와 등록 | 영리를 목적으로 자기 책임 아래 광고판을 계속·반복해서 운영하면 사업소득 해당 여부를 먼저 확인한다. 일회성이라고 자동으로 기타소득이 되지 않는다. 지급 원인이 소득세법 제21조의 열거 항목에 해당해야 한다. 과세 사업자에 해당하면 부가가치세법 제8조에 따라 사업 개시일부터 20일 이내에 등록을 신청한다. 사업소득이 있는 사업자의 소득세법 제168조 등록도 확인한다. 개인용 지급 계정 승인과 국내 사업자등록은 별개다. | [소득세법 제19조](https://www.law.go.kr/LSW/lsSideInfoP.do?docCls=jo&joBrNo=00&joNo=0019&lsiSeq=285523&urlMode=lsScJoRltInfoR) · [제21조](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1034037593) · [제168조](https://www.law.go.kr/법령/소득세법/제168조) · [부가가치세법 제8조](https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029627317) |
| 국내 신고와 외국납부세액 | 운영 주체가 한국 거주자라면 지급명세, 외국 원천징수 증빙, 실제 입금 통화·환율과 공제 내역을 보관한다. 국내 종합소득 신고와 외국납부세액공제, 해외 매출의 부가가치세 처리는 수익 계약과 실제 공급 조건에 따라 확인한다. | [소득세법 제3조·제57조·제70조](https://www.law.go.kr/법령/소득세법) · [부가가치세법 제24조](https://www.law.go.kr/법령/부가가치세법/제24조) |
| 송금과 환전 | 계약서 지급 통화와 실입금 통화를 비교한다. 업체의 지급·환전 수수료, 송금 은행·중계은행·수취 은행 수수료, 원천징수액을 각각 대조한다. 예를 들어 2026-12-10 열람 기준 KB국민은행의 일반 외화 표시 타발송금 수수료는 건당 10,000원이며, 미화 100달러 상당 미만 등은 면제 조건이 있다. 중계은행이 먼저 공제한 금액은 별도로 들어온다. | [KB국민은행 외화송금 안내](https://obank.kbstar.com/quics?articleId=545&bbsMode=view&boardId=682&page=C019777) · [iion 약관 4.4](https://www.iion.io/inventory-partner-general-terms-conditions) |

## LocationQuest 연결안

LocationQuest는 공공 GIS(지리정보시스템) 자료로 경기도 광주시를 재현한 3D 웹 공간이다. 현재 지형과 건물 자료는 장면 재현에 쓰인다. 광고 자리는 지도 장면에서 그 위치·방향·크기를 따로 등록한다. 실제 매장 외관 위에 소재를 붙이면 해당 매장의 판매·추천으로 오인하는지와 면 사용 권리를 확인한다. 광고 표시가 읽히게 하고 도로 표지·장소 이름·촬영 대상은 가리지 않는다. [PRD LQ-05](../PRD.md#첫-시험-범위) · [건물 제작과 출처](briefing-20261209/buildings-method.md) · [표시광고법 제3조](https://www.law.go.kr/법령/표시·광고의공정화에관한법률/제3조) · [상표법 제108조](https://www.law.go.kr/법령/상표법/제108조)

1. **SDK를 불러온다.** 메타모아는 승인된 공간 주소와 광고 공개 키를 받고, 일반 WebGL 경로는 브라우저 SDK로 요청한다. 운영자 공간 키는 서버에서 쓴다. 광고 옵션이 꺼졌거나 방문의 처리 근거를 충족하지 않으면 SDK와 광고 자산을 요청하지 않는다. 승인 주소와 실제 광고 요청의 출처·리퍼러(요청이 시작된 문서 주소)를 맞춘다. [SDK와 요청 출처 규칙](https://metamoa.com/ads/docs)
2. **기존 광고판 위치를 등록한다.** 먼저 대표 장면의 기존 광고판 위치와 방향·크기를 등록한다. 벽면 판은 `wall`, 바닥에 세운 판은 `floor`로 등록하고 검수 뒤 활성화한다. 업체 문서는 `floor`를 바닥 모델로 정의한다. 받는 모델이 판의 외곽과 맞는지는 시험 소재로 확인한다. 타일이 다시 열려도 자리 이름을 유지한다. 지도 조립 방식은 위치만 넘기고, 광고 표시와 노출 토큰의 수명은 지도 화면에 붙인다. [광고 자리 규격](https://metamoa.com/ads/docs) · [장면 로딩 코드](../game-map/src/world-real/map.js)
3. **광고를 요청한다.** 기본 SDK 경로는 `attach`와 `slot`으로 업체 모델을 생성한다. 수동 경로는 `serve`로 모델과 면 이미지·토큰을 받아 렌더러에 전달한다. `ad=null`, 오류, 승인되지 않은 형식이면 기본 광고판 표면을 표시하고 과금 이벤트를 만들지 않는다. 배정 확인과 네트워크 요청은 카메라가 움직이는 프레임마다 반복하지 않는다. [요청·응답 규격](https://metamoa.com/ads/docs)
4. **승인한 표시 방식으로 그린다.** 처음에는 업체 광고판 모델을 기존 위치에 표시한다. 기존 프레임을 그대로 쓰는 경로는 공급자가 승인한 `faces[].image_url`을 해당 광고판 메쉬의 텍스처로 올린다. 응답 예시는 업체 모델의 지정 메쉬에 텍스처를 입히는 방식이다. 기존 메쉬에 붙이는 경로는 재질 비율, 표시 문구, 이벤트 범위를 업체에서 확인한 뒤 적용한다. 새 엔진에서도 소재를 직접 그리는 절차와 광고 서버 보고 규격은 같다. [응답 예와 직접 렌더링](https://metamoa.com/ads/docs)
5. **보이는 노출을 보고한다.** 기본 SDK 경로는 업체 SDK가 시야와 시간을 확인해 보고한다. 수동 경로는 화면 표시 완료 후 합의한 시야·가림·각도를 재고, 해당 광고 토큰의 이벤트를 SDK로 제출해 서버 집계에 반영한다. 수동 경로에서는 탭이 숨거나 광고를 가리는 물체로 면적 기준을 잃었을 때 연속 노출 계시를 초기화한다. 기본 SDK가 벽 뒤에서 보낸 이벤트의 서버 집계 결과는 승인 시험에서 대조한다. 타일을 닫거나 소재가 바뀌면 이전 토큰을 새 소재에 이어 쓰지 않는다. [메타모아 이벤트 규격](https://metamoa.com/ads/docs) · [IAB·MRC 지침](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf)
6. **업체 리포트와 정산을 맞춘다.** 요청과 표시, 유효 노출, 제외 건수, 배분액을 일별로 확인한다. 월 정산서에서 계약 배분율·조정 금액을 맞추고 최종 입금액과 공제 항목을 대조한다. 메타모아 업체 리포트는 광고판별 집계와 배분 몫을 제공한다. [집계 API](https://metamoa.com/api#ads) · [정산 약관](https://metamoa.com/terms)

### 구현 후보 파일

| 현재 파일·경로 | 연결 작업 후보 |
| --- | --- |
| [game-map/src/world-3d.js](../game-map/src/world-3d.js) | 3D 카메라·렌더러가 준비된 뒤 광고를 초기화하고 화면 종료 시 요청·이벤트·텍스처를 정리한다. |
| [game-map/src/world-real/map.js](../game-map/src/world-real/map.js) · [scene.js](../game-map/src/world-real/scene.js) | 광고 자리의 위치와 장면 수명을 연결한다. 광고 미배정·오류면 지도 기본 재질로 복귀한다. |
| `game-map/src/ads/provider.js`(신규 후보) | SDK 로드, 자리 이름, 공급 응답, 화면 표시 이벤트, 보고와 종료를 묶는다. 지형·건물 로더는 광고 업체 요청에 의존하지 않는다. |
| [src/app/privacy/page.tsx](../src/app/privacy/page.tsx) · [src/app/account/data/page.tsx](../src/app/account/data/page.tsx) | 광고 서비스가 처리하는 정보와 필요한 동의·거절·철회 경로를 반영한다. |
| [game-map/vite.config.js](../game-map/vite.config.js) · [verification/check-map-frames.mjs](../verification/check-map-frames.mjs) | 필요한 운영 호스트 설정을 대조하고 같은 구도에서 광고를 켜고 끈 프레임·드로우콜을 비교한다. |

### 프레임과 드로우콜

목표는 휴대폰과 데스크톱에서 초당 60프레임이다. 프레임당 시간은 약 16.7ms(`1,000ms ÷ 60`)다. 2026-12-10 설계 추정으로, 한 번만 그리는 불투명 단면 광고판을 메쉬별로 표시하면 기본 렌더링에 판당 드로우콜(draw call, CPU가 GPU에 그리기를 요청하는 단위) 1회가 더 든다. 같은 재질과 소재를 공유한 판은 인스턴싱(instancing, 같은 메쉬를 묶어 그리는 방식)을 검토한다. 그림자·반사 패스와 업체 GLB의 추가 면은 별도로 센다. [프레임 목표](../design/RENDERING-STRATEGY-CANON.md#프레임-목표) · [거리별 렌더링](../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)

2026-12-10 설계 추정으로, 512×256 RGBA(픽셀당 4바이트) 정적 이미지 한 장은 압축하지 않은 GPU 데이터 0.5MiB이며 밉맵을 포함하면 약 0.67MiB다. 이미지 3장은 약 2MiB다. 동영상은 디코딩·텍스처 갱신 비용이 늘고, 가림을 검사할 때는 CPU·GPU 작업이 붙는다. 지도 첫 표시를 SDK 로드로 막지 않고, 화면 밖 자리의 요청·동영상 디코딩과 불필요한 측정을 중지한다. 공개 전 같은 경로·기기에서 광고 켜기·끄기의 첫 지도 표시 시간, 프레임 타임 p95, 드로우콜, 텍스처 메모리, 해상도 단계를 비교한다. [메모리와 끊김 기준](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) · [프레임 측정 코드](../game-map/src/render-measure.js) · [검증 스크립트](../verification/check-map-frames.mjs)

### 처리방침과 동의

현재 처리방침 코드는 로그인 쿠키·접속 기록을 알린다. 메타모아는 승인 출처를 확인할 때 리퍼러를 받으며, 브라우저 식별자를 `localStorage`에 두고 IP 묶음과 함께 중복을 판정한다. Cloudflare Turnstile의 사람 확인을 쓴다. 공급사 CDN, 광고 요청, 이벤트, 차단·철회까지 브라우저 네트워크 기록을 대조해 수집 항목, 이용 목적, 제공·위탁 주체와 국외 이전, 저장 기간·파기, 이용자 권리와 거절·철회 방법을 처리방침에 적는다. 위치 미션의 참가자 ID·GPS·사진·카메라 이동 경로는 광고 사업자에게 전달하는 초기 항목에서 뺀다. [현행 처리방침](../src/app/privacy/page.tsx) · [개인정보 정본](../PRIVACY-CANON.md#저장-항목) · [메타모아 측정과 요청 규격](https://metamoa.com/ads/docs) · [메타모아 처리방침](https://metamoa.com/privacy)

개인정보 보호법의 처리 근거와 제3자 제공, 위탁, 국외 이전 조건을 실제 광고 업체 처리 흐름에 맞춰 확인한다. 선택 동의가 필요한 용도는 광고 로드 전에 받으며, 거절·철회 상황에서도 핵심 미션을 이용하게 한다. 만 14세 미만의 개인정보 처리에 동의가 필요하면 법정대리인 동의와 확인이 필요하다. 초기 운영안은 연령 미확인과 아동의 광고 측정 요청을 보류한다. 유럽·미국 사용자를 받는 경우 유럽 ePrivacy·GDPR의 단말 접근과 국외 이전, 미국 COPPA의 적용과 부모 동의 조건을 출시 범위에 맞춰 확인한다. [개인정보 보호법 제15·17·22·22조의2·26·28조의8·30조](https://www.law.go.kr/법령/개인정보보호법) · [개인정보위 행태정보 안내](https://www.korea.kr/news/policyNewsView.do?newsId=156613321) · [ePrivacy](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02002L0058-20091219) · [GDPR](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679) · [미국 FTC COPPA](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)

## 월 수익 추정

공급률(요청 중 광고를 받은 비율)과 지급 대상 노출률을 실측하기 전에는 월 수익을 추정으로만 둔다. CPM 지면 승인 뒤에 적용하는 2026-12-10 계산은 월 참가자 3,000명·30,000명·300,000명, 참가자당 지도 열기 4회, 열 때 광고 기회 1회, 공급률 50%, 공급된 광고 중 유효 노출률 50%를 가정했다. 참가자 수와 지도 열기는 기존 호스팅 비교 가정이다. 메타모아 CPM 8,000원과 2027년 신규 브론즈 60%를 적용했다. [호스팅 가정](HOSTING-COST-REVIEW-20261207.md#가격-조사의-가정) · [공개 CPM과 배분](https://metamoa.com/ads/docs)

| 월 참가자 가정 | 월 유효 노출 추정 | 광고주 매체 공급가 추정 | 운영자 몫 추정 |
| --- | ---: | ---: | ---: |
| 3,000명 | 3,000회 | 24,000원 | 14,400원 |
| 30,000명 | 30,000회 | 240,000원 | 144,000원 |
| 300,000명 | 300,000회 | 2,400,000원 | 1,440,000원 |

운영자 몫은 광고주 매체 공급가에 배분율을 곱한 금액이다. 지급 수수료·원천징수·운영비는 실제 정산과 별도로 대조한다. 광고가 배정되지 않거나 유효 노출이 없다면 광고비는 0원이다. 기존 조사에서 인용한 2021-04-14 Bidstack 직접 거래 CPM 3~15달러는 당시 거래 사례다. 이번 계산은 메타모아의 공개 원화 가격을 사용했다. [과거 Bidstack 단가 보도](https://www.marketingbrew.com/stories/2021/04/14/brands-turned-ingame-advertising-pandemic-f04e) · [메타모아 과금](https://metamoa.com/ads/docs)

## 확인할 항목

| 항목 | 담당 | 확인 시점 |
| --- | --- | --- |
| 메타모아 기존 메쉬의 소재 배치 허용과 노출 보고 방식, 광고판 비율과 소재 규격 | 지도·광고 운영 담당 | 지면 등록 전 |
| 메타모아 한국 유료 광고 공급량, 지급일·최소액·수수료·개인 지급 서류 | 광고 운영 담당 | 업체 선택과 지면 등록 전 |
| Zesty 한국 개인 Stripe 연결, 한국 웹 지면 공급률, 과금 노출 기준·실입금 조건 | 광고 운영 담당 | 후보 비교 전 |
| Anzu 독립 공간 승인, Adshares 거래 서버와 원화 수취, 타겟픽 3D 매체 승인 및 각사 미공개 계약 조건 | 광고 운영 담당 | 후보 비교 전 |
| 실제 브라우저 요청·노출·무효 리포트, 기기 프레임, 처리방침·동의 적용 | 지도·개인정보 담당 | 연동 시험과 공개 전 |

광고 도입은 별도 제품 결정이다. 공급사 비교는 PRD의 지도 외관·조작·프레임 기준과 개인정보 정본의 현행 처리 범위 안에서 검토했다. [PRD 변경 순서](../PRD.md#문서-권한과-변경-순서) · [웹 구조](../WEB-ARCHITECTURE-CANON.md) · [시각 디자인 정본](../VISUAL-DESIGN-CANON.md) · [개인정보 정본](../PRIVACY-CANON.md)
