# Cloudflare 계정 뒤 서울 착수와 무료 운영 진단

[기록](../CANONICAL.md#문서-등급) · 2026-12-10 · [LocationQuest PRD](../PRD.md) · [서울 계획](SEOUL-PLAN-20261207.md) · [서울 재검토](SEOUL-REVIEW-20261210.md)

사용자 질문 원문: "너 내가 클라우드 플레어 계정 만들면 바로 서울시 제작 착수 가능한지 다시 진단 해라 비용 문제 포함해서" · "아무도 안 쓰는데 클라우드플레어 비용만 나가는거 안 원하니까 버셀처럼 일단 한시적으로 무료로 할 수 있는게 맞나도 진단해". 사진 기록·사진 검증과 현장 확인은 범위에서 뺀다([할 일 G](PAUSE-TODO-PLAN-20261207.md#g-사진-기록사진-검증-걷어-내기)).

1. **착수는 계정 전에도 된다.** 도시 고정값 풀기, NDJSON 읽기, 고밀 조각 메모리 대책, 서울 공개 원천 받기는 Cloudflare와 상관없다. 계정은 첫 구역 지도를 R2에 올리는 단계에서 필요하다. 사용자 손은 Cloudflare 계정과 V-World 로그인 내려받기 두 가지다.
2. **지도 자료는 무료로 둔다.** R2 무료는 저장 10GB-월, Class A 100만·Class B 1,000만 회/월, 내려받기 전송료 0이다. 서울+광주 지도는 최대 추정 약 1.2GB라 무료 안이다. R2 구독을 켜려면 무료 한도 안이라도 결제 수단을 등록해야 하고, 한도를 넘으면 그 수단으로 자동 청구된다(교차 확인으로 고친 사실). [R2 요금](https://developers.cloudflare.com/r2/pricing/) · [R2 시작](https://developers.cloudflare.com/r2/get-started/#before-you-begin) · [결제 정책](https://developers.cloudflare.com/billing/understand/billing-policy/#approved-payment-methods)
3. **앱 서버는 Workers 무료로 못 돈다.** 무료는 요청당 CPU 10ms이고, 넘으면 과금 대신 오류 1102로 요청이 실패한다. 이 앱은 로그인 비밀번호 확인이 CPU 83ms, 서버 요청 평균이 136ms다. 하루 요청 10만 건을 넘으면 오류 1027이다. 앱을 Workers에 두려면 유료 월 $5가 필요하다. [Workers 한도](https://developers.cloudflare.com/workers/platform/limits/) · [호스팅 비용 기술검토](HOSTING-COST-REVIEW-20261207.md)
4. **DB는 Neon 무료로 내려도 된다.** 운영 DB는 17.4MB(앱 표 5.5MiB)로 무료 저장 한도 안이다. 지금은 Launch 요금제다. [광주 데이터 실측](GWANGJU-DATA-TRAFFIC-20261207.md)
5. **완전 무료는 Vercel Hobby + R2 + Neon 무료뿐이고, Hobby는 비상업 개인 용도로만 쓸 수 있다.** 광고 수익을 붙이는 순간 Workers 유료 $5 또는 Vercel Pro $20이 필요하다. Hobby는 하루 한 번보다 잦은 예약 작업이 있으면 배포를 거절해 지금 매시 작업을 일 1회로 바꿔야 한다. 지금은 운영 정지 중에도 Vercel Pro 기본료 월 $20이 나간다(같은 팀 다른 프로젝트와 공유). [Vercel 공정 사용 지침](https://vercel.com/docs/limits/fair-use-guidelines) · [Hobby 요금제](https://vercel.com/docs/plans/hobby)

## 구성별 월 비용 (아무도 안 쓸 때)

| 구성 | 앱 | 지도 | DB | 월 | 조건 |
| --- | --- | --- | --- | ---: | --- |
| 완전 무료 | Vercel Hobby | R2 무료 | Neon 무료 | $0 | 비상업 개인 용도, 예약 작업 일 1회 |
| 최저 상업 | Workers 유료 | R2 무료 | Neon 무료 | $5 | Workers 이관 코드 수정 필요(사진 기능을 걷어 내면 sharp·Blob·사진 받기가 빠진다) |
| 지금 | Vercel Pro | Vercel | Neon Launch | $20부터 | 서울을 더하면 배포 크기가 Pro 1GB에 걸린다 |

## 도메인

R2 공개 주소 `r2.dev`는 개발용이고 요청이 많으면 429로 막힌다. 공개 운영에는 Cloudflare에 연결한 도메인이 필요하다. 시험 단계는 `r2.dev`와 `workers.dev`로 한다. [R2 공개 버킷](https://developers.cloudflare.com/r2/buckets/public-buckets/)

## 교차 확인한 모순 (Codex·Gemini, 2026-12-10)

조건: Vercel 밖으로 지도를 옮긴다 · Vercel과 Neon의 요금제·설정은 그대로 · 돈이 지금보다 더 나가지 않는다 · 운영을 정지하면 아무도 콘텐츠를 못 본다. 두 모델에 같은 질문을 따로 묻고, 엇갈린 사실은 공식 문서로 다시 판정했다.

| 안 | 모순 | 근거 |
| --- | --- | --- |
| R2 | 공개 운영 주소가 없다. `r2.dev`는 개발용이고 요청이 많으면 429로 막힌다. 운영용 주소는 Cloudflare에 올린 도메인이 필요해 도메인 비용이 든다 | [R2 공개 버킷](https://developers.cloudflare.com/r2/buckets/public-buckets/) |
| R2 | 결제 수단 등록이 필수이고 초과분은 자동 청구된다. R2에는 지출 차단이 없다. 월 30만 명이면 읽기 요금 월 약 $28.8 | [R2 요금](https://developers.cloudflare.com/r2/pricing/) · [지출 제한](https://developers.cloudflare.com/billing/understand/usage-based-billing/#set-spending-limits) |
| R2·Workers 공통 | Vercel을 정지해도 Cloudflare 쪽 지도 주소는 열려 있다. 정지할 때 따로 닫아야 한다 | [Vercel 프로젝트 정지](https://vercel.com/docs/projects/managing-projects#pausing-a-project) |
| R2·Workers 공통 | 지도 주소를 바꾸려면 앱 코드(로더·CSP)를 고쳐 다시 배포해야 하고, 정지 중인 Vercel 프로젝트는 새 배포가 막힌다 | [Vercel 지출 관리 · 정지](https://vercel.com/docs/spend-management#pausing-projects) |
| Workers 정적 자료 | `.gz` 사본을 둔 채 서울을 더하면 판본당 2만 개를 넘는다. 사본을 빼면 광주+서울 약 1.1만 개로 들어간다(광주 실측 `.gz` 제외 4,160개) | [Workers 한도](https://developers.cloudflare.com/workers/platform/limits/) |
| Workers 정적 자료 | `*.workers.dev`는 개인·취미용이고 운영에는 Route나 Custom Domain을 권한다. 모든 요청에 끌 수 없는 Browser Integrity Check가 걸린다 | [Routes and domains](https://developers.cloudflare.com/workers/configuration/routing/) · [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |
| Workers 정적 자료 | CDN 약관의 대용량 비-HTML 파일 조항이 Workers 무료 정적 자료에 적용되는지 약관에 없다 | [CDN 서비스별 약관](https://www.cloudflare.com/service-specific-terms-application-services/) |

결론: 두 안 모두 도메인 없이 공개 운영하는 것은 공식 문서상 개발용 범위다. 공개 운영에는 도메인 비용이 든다. 제작·시험 단계는 비용 없이 된다.

## 확인하지 못한 것

Cloudflare Registrar의 .kr 지원과 가격. 2026-12-10 공개 문서로 확인한 범위다.
