# 호스팅 비용 기술검토: Vercel·Neon 실측과 Cloudflare 이전

[기록](../CANONICAL.md#문서-등급) · 2026-12-07 · [LocationQuest PRD](../PRD.md) · 현행 규칙: [인프라·마이그레이션 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)

1. **완전 무료는 정적 웹과 3D 지도 자료까지다.** 빌드 산출물 9,503개, 가장 큰 파일 2.03MiB로 Cloudflare 무료 한도(20,000개, 파일당 25MiB) 안이다. 서버는 요청당 CPU가 평균 136ms라 Workers 무료(10ms)를 넘고, Neon은 개발 부하만으로 26.3시간 중 11.06시간 계산을 썼다. 서버 쪽 최저 비용은 Workers 유료 월 $5에 Neon Launch를 더한 값이다.
2. **절감 폭(실측값으로 다시 계산).** 월 참가자 3만 명 기준 지금 $218 → 정적·3D만 옮기면 $138(37%) → 웹 전체를 옮기면 $52(76%)이고, 30만 명 기준 $1,329 → $1,129(15%) → $351(74%)다([3. 시나리오별 월 비용](#실측-반영)). 3D 지도 때문에 참가자 한 명의 정적 요청이 월 약 300건이라, 정적·3D만 옮겨도 Vercel 정액 CDN 단계가 한 칸 내려간다. 가격 조사의 "B 절감 0%"를 이 값으로 바꿨다.
3. **옮길 때 막히는 곳.** sharp 사진 처리(3곳), 확인한 IP로 접속을 고정하는 외부 주소 받기(2곳, Workers의 `node:https`는 `lookup`을 받지 않는다), Node 프록시(OpenNext는 실험 단계 지원), `after()`·`unstable_cache`, Vercel Blob, 매시 작업, Vercel 환경 변수에 기댄 판단 3곳, 정적 파일 헤더(`next.config` 대신 `_headers`)다.

시연 단계에서는 Vercel·Neon을 그대로 쓴다. 이 기록은 상용 운영 때 호스팅을 고르기 위한 검토이고, 운영 사용량은 2026-12-07에 읽기만 해서 쟀다.

## Next.js는 Cloudflare에서 못 쓰나

쓸 수 있다. Next.js 16 앱은 Cloudflare Workers에서 돈다. 방법은 두 가지다.

- **vinext.** Cloudflare가 기본으로 권하는 방법이다. Vite 위에 Next.js API를 다시 구현했고, 지금은 베타다.
- **OpenNext 어댑터**(`@opennextjs/cloudflare`). 어댑터 문서는 Next.js 16의 모든 판을 지원한다고 적는다.

막히는 것은 Next.js 자체가 아니라 이 앱이 쓰는 기능 일부다.

| 막히는 곳 | 이 앱에서 쓰는 곳 | 상태 | 바꿀 방법 |
| --- | --- | --- | --- |
| ① Node.js 런타임 프록시 | [`src/proxy.ts`](../src/proxy.ts): 방문자 첫 화면 고르기, 화면 보안 정책 | OpenNext: 어댑터 1.20.3부터 실험 단계로 지원한다(어댑터 문서). Cloudflare의 OpenNext 안내(2026-10-12 갱신)에는 아직 미지원으로 적혀 있다. vinext: 호환표의 Node.js 프록시 시험을 통과하고, `vinext check`도 이 파일을 인식했다. | vinext를 쓰거나, OpenNext의 실험 지원을 시험 배포에서 확인한다 |
| ② sharp | 사진 미리보기 360px WebP, 사진 검사(1200px JPEG, 16×16 색 통계), 장소 현장 확인 미리보기 | 네이티브 이미지 라이브러리(libvips)라 Workers에서 돌지 않는다. 사진 접수 경로의 함수 크기는 sharp 때문에 29.7MiB다. | WebAssembly 이미지 라이브러리, Cloudflare Images, 올리기 전에 브라우저에서 줄이기 |
| ③ `after()`, `unstable_cache` | 사진 접수 뒤 검사 시작, 방문자 조회 캐시(30분, 태그 `visitors`) | vinext: `after()`는 배포 시험 8개 중 3개가 실패하고, `unstable_cache`는 시험이 없다. OpenNext: `after()`를 지원한다. 캐시와 태그 무효화를 쓰려면 R2 캐시, Durable Object 대기열, D1이나 Durable Object 태그 캐시를 설정해야 한다. | `waitUntil`, KV나 R2 캐시 |
| ④ 로그인 비밀번호 확인 | scrypt(N=32,768, r=8, p=2) | 한 번에 CPU 83ms, 메모리 32MiB를 쓴다. Workers 무료(요청당 CPU 10ms)에서는 실패한다. | Workers 유료(요청당 CPU 기본 30초) |
| ⑤ 외부 주소 받기 | [`photo-fetch.ts`](../src/features/quest-mcp/server/photo-fetch.ts), [`client-metadata.ts`](../src/features/quest-mcp/server/client-metadata.ts) | 확인한 공개 IP로 접속을 고정하려고 `node:https` 요청에 `lookup`을 넘긴다. Workers는 이 옵션을 받지 않는다(Cloudflare 문서). 그대로 옮기면 고정이 빠진다. | 이름을 풀어 IP를 확인한 뒤 `fetch`로 받도록 다시 짜고, 그사이 DNS 응답이 바뀌는 경우를 막을 방법을 정한다 |

**`vinext check` 실측.** 2026-12-07에 운영(main)과 같은 원본의 임시 사본에서 vinext 1.4.7로 돌렸고 코드와 설정은 바꾸지 않았다.

- 결과는 "100% compatible (18 supported, 0 partial, 0 issues)"였다.
- 가져오기는 6/6, `next.config` 옵션은 4/4(rewrites·headers·env·poweredByHeader) 지원으로 나왔다. 라이브러리 항목에는 zod 하나만 나왔고 1/1이었다.
- 페이지 49개, 레이아웃 4개, 라우트 핸들러 92개, `src/proxy.ts`(Next.js 16)를 인식했다.
- 이 검사는 파일 구조와 Next.js 가져오기 이름만 본다. pg·sharp·Vercel Blob·MCP SDK와 `node:https` 옵션은 검사 대상에 들어가지 않았다. 라우트를 실제로 실행하지도 않는다. 실제 동작은 Worker 시험 배포에서 확인할 항목이다(담당: server, 확인 시점: 옮기기로 정한 뒤).

## 1. 실측: 지금 운영 자원

2026-12-07 07시대(한국 시간)에 쟀다. 운영 DB는 읽기 전용 거래로만 조회했고 운영 설정은 바꾸지 않았다.

### 배포 산출물

운영(main)과 같은 원본을 임시 폴더에서 `npm run build`로 다시 빌드했다. Vercel도 배포할 때 같은 명령을 돌린다.

| 묶음 | 파일 수 | 크기 |
| --- | ---: | ---: |
| 앱 정적 파일(스크립트·스타일·아이콘·공유 그림) | 66 | 3.37MiB |
| 3D 지도 | 8,505 | 260.86MiB |
| · 지도 조각 | 7,786 | 137.08MiB |
| · 구역 자료 | 435 | 76.42MiB |
| · 주변 구역 고리 | 189 | 33.22MiB |
| · 원경 지면 | 4 | 2.07MiB |
| · 지도 앱 스크립트·질감·다리 모델 | 91 | 12.07MiB |
| 장소 그림 | 247 | 9.02MiB |
| 2D 지도 | 685 | 6.26MiB |
| **합계** | **9,503** | **279.51MiB** |

- 3D 지도 파일 가운데 4,199개(49.3MiB)는 같은 자료의 gzip 사본이다. 지도 앱은 `.gz`를 먼저 받고, 브라우저에 압축 풀기 기능(`DecompressionStream`)이 없을 때만 원본을 받는다.
- 가장 큰 파일은 다리 모델(2,130,812바이트, 2.03MiB)이다. 가장 큰 지도 자료는 양벌 구역 거리 층(1,801,506바이트, 1.72MiB)이다.
- 서버 함수: 요청마다 실행되는 경로(화면과 API)가 140개이고 프록시가 하나 있다.
  - Vercel 배포 정보에는 함수마다 22.55MB로 나온다.
  - 경로 하나에 묶이는 파일은 첫 화면 4.0MiB, MCP 3.6MiB, 웹 채팅 4.1MiB다.
  - 사진 접수는 29.7MiB다. sharp가 쓰는 libvips 17.5MiB와 WebAssembly판 8.4MiB가 들어 있다(맥에서 빌드한 값).
- Vercel CLI는 원본 6,286개를 올린다(배포 파일 목록 기준). 지도 산출물은 `.vercelignore`로 빼고 Vercel이 빌드할 때 만든다.

### 화면 한 번 열 때 내려받는 양

맥미니 Chrome 헤드리스로 운영 주소를 열었다. 화면은 390×844, 배율 3이고 캐시가 빈 상태에서 열고 20~30초 동안 받은 양이다.

| 화면 | 요청 | 전송 | 내역 |
| --- | ---: | ---: | --- |
| 3D 지도, 경안 구역 | 84 | 4.24MiB | 원경 1.85MiB(4개), 조각 1.26MiB(44개), 지도 앱 1.03MiB(27개), 구역 자료 0.10MiB(3개) |
| 3D 지도, 곤지암 구역 | 102 | 3.78MiB | 원경 1.85MiB, 조각 0.78MiB(61개), 지도 앱 1.03MiB(28개), 구역 자료 0.13MiB |
| 첫 화면 | 24 | 0.33MiB | 앱 스크립트 0.18MiB(11개), 2D 지도 그림 |
| 코스 화면 | 17 | 0.21MiB | 앱 스크립트 0.17MiB, 2D 지도 0.03MiB |

원경(1.85MiB)과 지도 앱(1.03MiB)은 이름에 내용 해시가 붙어 휴대폰이 1년 동안 캐시한다. 두 번째 구역부터는 조각과 구역 자료만 받는다(0.9~1.4MiB, 요청 47~64건).

### Vercel 사용량

Vercel 관측 지표로 2026-12-04(프로젝트 생성일)부터 2026-12-07 0시(UTC)까지 3일 동안의 값을 읽었다. 프로젝트가 생긴 뒤 전체 기간이다.

| 항목 | 값 |
| --- | --- |
| 요청 | 26,822건: 정적 23,143건, 함수 3,545건, 미리 만든 페이지 91건 |
| 내보낸 전송 | 643.4MiB: 3D 지도 514.9MiB(80%), 앱 스크립트 101.0MiB, 2D 지도 9.2MiB, 장소 그림 4.4MiB |
| 접속 기기별 전송 | 자동 화면 검사(헤드리스 Chrome) 452MiB(70%), 아이폰 116.6MiB, 맥 44.6MiB. 이 검토의 측정 4회도 들어 있다. |
| 캐시 | 적중 17,556건, 실패 8,662건 |
| 함수 실행 | 3,574회. CPU 합계 482.7초, 메모리 0.616GB-시간, 함수를 거친 전송 15.4MB |
| 프록시 실행 | 1,955회, CPU 중앙값 10ms, 평균 15.6ms |
| 요청당 함수 CPU | 중앙값 30ms, 상위 10% 518ms, 평균 136ms |
| 요청당 실행 시간 | 중앙값 31ms, 상위 10% 916ms, 평균 304ms |
| 메모리 | 배정 2,048MB, 최대 사용 중앙값 230MB |
| 함수 응답 크기 | 평균 4.3KB |
| 하루 최대 | 2026-12-06 요청 22,556건 |

경로별로 보면 첫 화면(로그인한 참가자)의 CPU가 가장 크다.

| 경로 | 실행 | CPU 중앙값 | 실행 시간 중앙값 |
| --- | ---: | ---: | ---: |
| 첫 화면 `/` | 548 | 540ms | 855ms |
| 코스 화면 | 596 | 30ms | 31ms |
| 내 정보 API(이름·다음 미션·장소) | 945 | 10ms | 8~22ms |
| MCP | 194 | 20ms | 28ms |
| 상태 확인 | 138 | 150ms | 295ms |
| 웹 채팅 | 97 | 60ms | 309ms |
| 매시 사진 작업 | 68 | 270ms | 1.3초 |

- **청구.** 2026-12-01~07 Vercel 사용량에서 LocationQuest 몫은 $3.56이었다. 빌드 CPU가 $3.47이고, 관측 지표 $0.04, 함수 CPU $0.03, 메모리 $0.01이었다. 실제 청구액은 $0이다(Pro 사용 크레딧 안). Pro 기본료는 같은 팀의 다른 프로젝트와 함께 내고, 이 기간 몫은 $4.56이었다.
- **배포.** 3일 동안 운영 배포가 225번 있었다(하루 75·56·94번). 빌드 시간은 중앙값 34초, 최대 53초였다.

### DB

| 항목 | 값 |
| --- | --- |
| 크기 | 17MB. 계정 11, 미션 35, 사진 접수 33, 저장된 사진 파일 1. 가장 큰 표는 장소 제보(664kB) |
| 요금제·지역 | Neon Launch, 싱가포르 |
| 계산 사용 | 11.06시간(Vercel 저장소 정보의 Compute 항목, 단위 hours, 2026-12-06 21:58 UTC 기준). DB를 만든 2026-12-05 19:38 UTC부터 26.3시간이 지난 시점이다. 이 기간에는 마이그레이션이 붙은 배포 225번, 검사, 매시 작업, 상태 확인이 있었다. |
| 깨우는 주기 | 조회 시점의 DB 계산 노드는 07:17:50에 시작했고, 매시 작업도 같은 시각에 돌았다. 매시 작업이 잠든 DB를 매시간 깨운다. |

### 사진 저장소와 예약 작업

- **사진 저장소.** Vercel Blob 비공개 저장소이고 싱가포르에 있다. 파일 2개, 238.78KB다.
- **예약 작업.** 매시 17분에 사진 작업을 부른다. 함수 실행은 하루 21·24·23번이었다. 지금 DB를 만든 뒤 작업 기록은 27건이고 모두 성공했다. 한 번에 평균 0.1초가 걸렸고 처리한 사진은 0건이다.

## 2. 가정과 실측

가격 조사의 가정 가운데 실측값과 다른 것을 바꿔서 다시 계산했다. 바꾸지 않은 가정(월 참가자 세 규모, 사진 한 명당 월 8장 × 0.5MB, 6개월 보관, DB 크기 전망, AI 채팅 사용, 서버 요청 한 명당 월 100건)은 [가정 원문](#가격-조사의-가정)에 있다.

| 항목 | 가격 조사 가정 | 실측 | 다시 계산에 쓴 값 |
| --- | --- | --- | --- |
| 한 명이 한 달에 보내는 정적 요청 | 150건 | 3D 처음 열기 84건, 다른 구역 47~64건, 앱 화면 17~24건 | **300건**: 3D를 처음 1번(84건) 열고 다른 구역을 3번(각 58건) 열며, 앱 화면에서 40건 |
| 한 명이 한 달에 받는 정적 전송 | 15MB | 3D 처음 열기 3.78~4.24MiB, 다른 구역 0.9~1.4MiB | **8MB** |
| 서버 요청당 CPU | 10ms | 평균 136ms(중앙값 30ms) | **136ms**. 비용은 CPU 합계에 비례하므로 평균을 쓴다 |
| 서버 요청당 실행 시간 | 0.3초 | 평균 0.304초 | 0.304초 |
| 서버 응답 크기 | 30KB | 평균 4.3KB | **4.3KB** |
| 함수 메모리 | 2GB | 2,048MB | 그대로 |
| 매시 작업 | 월 720회 | 하루 21~24회 | 그대로. CPU 270ms·실행 1.3초를 넣었다 |
| 3,000명 규모 Neon | 무료~Launch($0~9.08) | 개발 부하만으로 26.3시간 중 11.06시간 | **Launch $9.08**. 무료 하한을 뺐다 |
| 배포 파일 | 약 5,900개, 가장 큰 조각 1.43MB | 9,503개, 가장 큰 파일 2.03MiB | 한도 판정에 반영 |

- 정적 요청 수는 3D 지도를 한 달에 4번 연다는 가격 조사의 가정에 실측한 요청 수를 곱한 값이다. 실제 참가자의 열기 횟수는 재지 않았다.
- CPU 136ms는 Vercel의 Node.js에서 잰 값이다. Workers 요금 계산에도 같은 값을 썼다. Workers에서 직접 재지는 않았다.
- Neon 계산 11.06시간이 CU-시간인지, 계산 노드가 깨어 있던 시간인지는 표기가 없다. CU-시간이면 한 달 약 300 CU-시간(Launch 약 $33)이고, 0.25 CU로 깨어 있던 시간이면 약 77 CU-시간(무료 100의 77%)이다. 어느 쪽이든 참가자 3,000명의 부하를 더하면 무료 한도를 넘는다.

## 3. 시나리오별 월 비용

### 실측 반영

금액은 미국 달러, 세금 별도다. 괄호 안은 지금 그대로(A) 대비 절감률이다.

| 월 참가자 | A. 지금 그대로 | B. 정적·3D만 Cloudflare | C. 웹 전체 Cloudflare + Neon | D. 전부 Cloudflare(D1) |
| --- | ---: | ---: | ---: | ---: |
| 3,000명 | $49 | $29 (41%) | $15 (69%) | $6 (87%) |
| 30,000명 | $218 | $138 (37%) | $52 (76%) | $25 (89%) |
| 300,000명 | $1,329 | $1,129 (15%) | $351 (74%) | $253 (81%, DB 분할 필요) |

A(지금 그대로)를 항목별로 나누면 3,000~3만 명에서는 정액 CDN 단계가, 30만 명에서는 함수를 거치는 전송이 가장 크다.

| 항목 | 3,000명 | 3만 명 | 30만 명 |
| --- | ---: | ---: | ---: |
| Pro 기본료 | $20 | $20 | $20 |
| 정액 CDN 단계 | $20 (요청 120만) | $100 (요청 1,200만) | $300 (요청 1억 2,000만) |
| 함수(호출·CPU·메모리) | $2.82 | $28.02 | $280.09 |
| 함수를 거치는 전송(사진 올리기 + 응답) | $3.59 | $35.88 | $358.83 |
| Blob 사진 저장·작업·읽기 전송 | $2.58 | $25.75 | $257.52 |
| 크레딧 차감 | −$8.99 | −$20 | −$20 |
| **Vercel 합계** | **$40.00** | **$189.66** | **$1,196.44** |
| Neon | $9.08 | $27.92 | $132.98 |
| **합계** | **$49** | **$218** | **$1,329** |

- **B.** Vercel에 남는 요청은 앱 정적 40건과 서버 100건, 한 명당 140건이다. 3,000명은 42만 건으로 포함 단계 안이고($0), 3만 명은 420만 건($20 단계), 30만 명은 4,200만 건($100 단계)이다. 3D 자료는 Cloudflare 무료로 낸다. Vercel은 3,000명 $20, 3만 명 $109.66, 30만 명 $996.44이다.
- **C.** Workers 유료는 3,000명 $5.32, 3만 명 $13.52, 30만 명 $101.63이다. 서버 요청 CPU 136ms와 사진 한 장 처리 CPU 200ms(가격 조사 가정)를 넣었다. R2 사진과 Neon은 가격 조사 값과 같다.
- **D.** Workers는 C와 같고, D1은 $0, $0.75, $34.50이다.
- 정액 CDN 단계 요금과 Neon 요금은 Pro 사용 크레딧에서 빼지 않았다(가격 조사와 같은 처리).
- 가격 조사의 계산식은 원래 가정을 넣으면 가격 조사의 표(아래)와 같은 값을 낸다. 이 식에 위 실측값만 바꿔 넣었다.

### 원래 가정(가격 조사)

| 월 참가자 | A. 지금 그대로 | B. 정적·3D만 Cloudflare | C. 웹 전체 Cloudflare + Neon | D. 전부 Cloudflare(D1) |
| --- | ---: | ---: | ---: | ---: |
| 3,000명 | $20~29 | $20~29 (0%) | $6~15 (48~70%) | $6 (70~79%) |
| 30,000명 | $142 | $142 (0%) | $45 (68%) | $17 (88%) |
| 300,000명 | $1,369 | $1,169 (15%) | $276 (80%) | $177 (87%, DB 분할 필요) |

달라진 이유는 세 가지다.

- 정적 요청이 한 명당 150건에서 300건으로 늘어 A의 정액 CDN 단계가 3,000명에서 $0→$20, 3만 명에서 $20→$100으로 올랐다.
- CPU가 10ms에서 136ms로 늘어 A의 함수 요금과 C·D의 Workers 요금이 올랐다.
- 응답이 30KB에서 4.3KB로 줄어 A·B의 함수를 거치는 전송 요금이 내렸다.

### 가격 조사의 가정

| 항목 | 값 | 근거 |
| --- | --- | --- |
| 월 참가자 | 3,000 / 30,000 / 300,000명 | 비교용 세 규모 |
| 참가자 한 명이 한 달에 받는 정적 자료 | 15MB, 요청 150건(그중 3D 지도·장소 그림·2D 지도 13MB·120건, 앱 스크립트 2MB·30건) | 3D 구역 한 번 열기 2.0~2.9MB(구역 11곳), 조각 지도 최대 3.73MB 측정값을 약 3~4회 연다고 잡았다. 요청 수는 재지 않은 가정이다. |
| 서버 요청(화면 그리기·API) | 한 명당 월 100건, 응답 평균 30KB, 요청당 CPU 10ms, 요청당 실행 0.3초 | 정본 측정: 측정 경로 한 바퀴 요청 13건, 참가자 화면 CPU 6.4~8.5ms, HTML 70~100KB. 8곳 코스 하나를 미션당 5요청으로 잡았다. |
| 사진 | 한 명당 월 8장 × 0.5MB = 4MB | 촬영본은 긴 변 1280px JPEG, 최대 4MiB. 부하 시험 사진은 0.29MB였다. |
| 사진 보관 | 6개월 누적(3,000명 72GB, 3만 명 720GB, 30만 명 7.2TB) | 접수한 사진은 자동으로 지우지 않는다(개인정보 정본). 6개월은 비교용 가정이다. |
| DB 크기 | 미션 한 건 약 3.5KB, 6개월 누적(0.5GB / 5GB / 50GB) | 정본 측정(참가자 1,000명·미션 8,000건) |
| AI 채팅 | 참가자 10%가 월 3회, 회당 20초 | 가정. AI 모델 사용료는 모든 시나리오에서 같아 뺐다. |
| 매시 예약 작업 | 월 720회 | 지금 설정(매시 17분) |
| 지역 | 서버 함수 싱가포르, 한국 방문자는 서울 CDN | 지금 설정 |
| Neon 계산량 | 3,000명: 하루 10시간 0.25 CU(약 84 CU-시간) / 3만 명: 하루 16시간 평균 0.5 CU(약 245 CU-시간) / 30만 명: 24시간 평균 1.5 CU(1,080 CU-시간) | 가정 |

넣지 않은 것: 세금, 도메인 등록비, AI 모델 사용료, 개발 인원 추가 좌석(Vercel Pro는 배포하는 사람 1명 포함, 추가 1명당 월 $20), Vercel 빌드 시간. 빌드 시간은 Pro에서 CPU 1분당 $0.0035부터이고 배포 횟수에 비례한다. 개발 중인 지금은 3일에 $3.47이었다.

### 시나리오 메모(가격 조사)

- **A에서 비용을 키우는 항목.** 사진이 브라우저에서 서버 함수를 거쳐 Blob으로 가므로 사진 바이트가 함수를 거치는 전송으로 잡힌다. Blob 문서에 따르면 브라우저가 Blob으로 바로 올리면(Client Uploads) 올리기 전송 요금이 없다.
- **정액 CDN 적용 범위.** Vercel은 "미디어·파일 전달이 대역폭의 대부분을 차지하는 대규모 전달"을 정액 CDN 대상에서 뺀다고 적는다. 3D 자료가 전송량 대부분이므로 Vercel이 대상 밖으로 판정하면 사용량 요금(서울 GB당 $0.35, 요청 100만 건당 $2.60)으로 바뀐다. 원래 가정으로 계산하면 그 경우 A는 3,000명 $34~44, 3만 명 $372, 30만 명 $3,574이고, B는 3만 명 $226, 30만 명 $2,115다.
- **Hobby(무료)로 갈 수 없는 이유.** Vercel 약관 4조는 Hobby를 개인·비상업 용도로만 쓰게 한다. 또 Hobby는 하루 한 번보다 잦은 예약 작업이 있으면 배포를 거절하는데, 지금 매시 작업이 있다.
- **B의 바닥.** API가 Vercel에 남으므로 Pro 월 $20이 최저다.
- **C의 사진 처리.** Cloudflare Images로 미리보기를 만들면 월 5,000건까지 무료이고 그 뒤 1,000건당 $0.50이다. 3만 명(사진 24만 장)이면 월 약 $118이 더 든다.
- **C·D의 무료 한계.**
  - Workers 무료는 하루 요청 10만 건이고, Hyperdrive 무료는 하루 질의 10만 건이다. 참가자 한 명이 측정 경로(요청 13건)에서 DB 문장 49개를 보내므로, 하루 1,000명이 코스를 하나씩 걸으면 두 한도를 모두 넘는다.
  - R2 무료 저장 10GB는 사진 약 2만 장이다.
  - D1 무료는 DB당 500MB, 하루 쓰기 행 10만이다.
- **D1 크기.** DB 하나가 10GB까지다(유료, 늘릴 수 없음). 30만 명 규모는 한 달에 약 8.4GB씩 늘어 두 달 안에 한 DB를 넘는다. 그래서 프로그램이나 기간별로 DB를 나눠야 한다.

## 4. 옮길 때 바꿀 곳

### 정적 웹·3D 자료를 Cloudflare 정적 자료로 (같은 주소)

웹 전체를 Workers로 옮기면 정적 파일은 Workers 정적 자료(Pages와 같은 한도)로 나간다. 지도와 앱이 같은 주소에 남으므로 지도 자료 주소는 바꾸지 않는다.

- **한도.** 9,503개, 가장 큰 파일 2.03MiB다. 무료 20,000개, 파일당 25MiB 안이라 걸리는 파일이 없다. 조각을 하나 더할 때마다 원본과 gzip 사본, 파일 2개가 는다. gzip 사본이 있는 원본 4,199개를 빼면 파일 수가 그만큼 줄지만, 압축 풀기 기능이 없는 브라우저에서는 지도가 열리지 않는다.
- **헤더.** OpenNext 문서는 `next.config`의 `headers`가 정적 파일에 적용되지 않는다고 적는다. 지금 [`next.config.mjs`](../next.config.mjs)가 붙이는 헤더는 `public/_headers`로 옮긴다.
  - 지도 화면의 보안 정책(CSP)과 권한 정책.
  - 내용 해시가 붙은 파일의 1년 캐시.
  - 모든 경로의 HSTS·nosniff·프레임 정책.
- **캐시 규칙 모양.** 지금 캐시 규칙은 정규식으로 해시가 붙은 이름(`<층>-<12자리>.json`)만 1년 캐시한다. `_headers`는 정규식 대신 경로 와일드카드만 받고 규칙이 100개까지다. 같은 폴더의 고정 이름 파일(구역마다 `manifest.json` 58개, `far/ground.json`, 질감)이 1년 캐시에 묶이지 않게 규칙을 나눈다.
- **`/game-map` 주소.** `/game-map` → `/game-map/index.html` 재작성(`afterFiles`)이 정적 자료에서 같은 결과를 내는지 시험한다.
- **배포 방식.** 지금은 하루 56~94번 배포한다. Pages의 Git 연동 빌드는 무료가 월 500번이다. 로컬에서 빌드해 올리는 방식이 이 한도를 쓰는지는 확인할 항목이다(담당: server, 확인 시점: 시험 배포).

### 3D 자료만 R2의 다른 주소로 (B 구성)

- **자료 주소.** 지도 앱은 모든 자료 주소를 Vite의 기준 경로(`import.meta.env.BASE_URL`, 빌드 옵션 `--base /game-map/`) 하나로 만든다. 쓰는 곳은 [`explorer.js`](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js)의 조각 목록·구역 자료·고리·장소, [`world-3d.js`](../game-map/src/world-3d.js)의 다리 모델, [`surfaces.js`](../game-map/src/surfaces.js)의 질감, 원경 지면(같은 기준 경로를 받는다)이다. 같은 기준 경로가 지도 앱 스크립트 주소도 정한다. 그래서 자료만 R2로 보내려면 자료용 기준 주소를 따로 두도록 코드를 고쳐야 한다. 지도 화면 전체를 R2나 다른 Pages로 보내면 코드 수정은 줄어든다. 대신 아래 두 가지가 다른 주소로 바뀐다.
  - 지도가 부르는 `/api/me/places`([`live-places.js`](../game-map/src/mapped/live-places.js)).
  - 휴대폰 점검이 지도를 같은 주소의 프레임으로 여는 부분.
- **보안 정책.** 지도 화면의 `connect-src 'self'`·`img-src 'self' data:`([`next.config.mjs`](../next.config.mjs))에 R2 주소를 더한다. 장소 그림·2D 지도까지 옮기면 앱 화면의 `img-src`([`src/proxy.ts`](../src/proxy.ts))에도 더한다.
- **CORS.** 버킷이 웹 주소에서 오는 GET 요청을 허용해야 한다.
- **캐시 헤더.** R2에는 `next.config`가 없다. 올릴 때 객체마다 `Cache-Control`을 넣는다. 해시가 붙은 파일은 1년 캐시, `manifest.json`·`ground.json`은 짧게 둔다. R2 사용자 도메인의 기본 캐시는 정해진 확장자만 담으므로 `.json.gz`·`.bin`에는 캐시 규칙을 따로 건다.
- **빌드 분리.** `npm run build:map`이 `public/game-map`에 쓰는 산출물을 R2에 올리고, 앱 배포에서는 뺀다. 배포 스크립트에는 해시 붙은 조각을 먼저 올리고 앱을 나중에 올리는 순서를 넣는다.
- **gzip 사본.** `.gz`를 `application/gzip`으로 그대로 내보내도 되고, `Content-Encoding: gzip`을 붙여 브라우저가 미리 풀게 해도 된다. 지도 앱은 받은 바이트의 gzip 머리를 보고 둘 다 연다.

### 서버 기능을 Workers로

| 바꿀 곳 | 지금 | Workers에서 |
| --- | --- | --- |
| DB 연결 | `pg` 8.23.1, 7곳에서 가져온다. 프로세스마다 연결 풀을 하나 둔다 | Hyperdrive가 `pg` 8.16.3 이상을 지원한다. 요청마다 Hyperdrive 연결을 연다. Neon이 싱가포르에 있으므로 Worker 배치를 DB 가까이 둔다 |
| 사진 저장 | [`evidence-store.mjs`](../src/shared/server/evidence-store.mjs)가 Vercel Blob 비공개 저장소에 쓰고 읽고 지운다. 로컬 대안은 파일 시스템 `link()`를 쓴다 | R2 바인딩. 지금 있는 사진 2개를 옮기고 DB의 저장 위치를 고친다 |
| 사진 처리 | sharp 3곳 | 위 ②의 방법 |
| 응답 뒤 작업 | 사진 접수 경로의 `after()` | `waitUntil`(응답 뒤 30초) 또는 대기열 |
| 공유 조회 캐시 | [`visitor-query.ts`](../src/shared/server/visitor-query.ts)의 `unstable_cache`·`revalidateTag` | OpenNext: R2 캐시, Durable Object 대기열(시간 기준 무효화), D1·Durable Object 태그 캐시. vinext: 응답 캐시나 KV |
| 프록시 | Node.js 런타임 `src/proxy.ts`. Vercel 배포 ID로 방문자 화면 판을 정한다 | 위 ①. 배포 ID는 빌드 ID로 바꾼다 |
| 외부 주소 받기 | `node:https` + `lookup`으로 확인한 IP에 고정, `node:net`의 `BlockList`로 사설 주소를 막는다 | 위 ⑤. `node:dns`는 1.1.1.1 DNS over HTTPS로 동작하고 `lookupService`만 빠져 있다. 조회 한 번이 하위 요청 하나로 잡힌다 |
| 예약 작업 | `vercel.json`의 `17 * * * *`이 `CRON_SECRET`을 붙여 `/api/jobs/evidence`를 부른다 | Cron Trigger. Next.js Worker에 예약 처리기를 붙이거나, 작은 Worker 하나가 비밀값을 붙여 같은 경로를 부른다 |
| Vercel 환경 변수 | [`auth.ts`](../src/shared/server/auth.ts)는 `VERCEL`이 있으면 로컬 로그인을 끈다(1차 잠금은 localhost 주소 확인이다). [`provider.ts`](../src/shared/server/provider.ts)는 `VERCEL_ENV=production`이면 약관 초안을 숨긴다. 사진 작업 기록은 `VERCEL_GIT_COMMIT_SHA`를 배포 판으로 남긴다 | 세 곳 모두 Cloudflare에는 없는 변수다. 그대로 두면 앞의 두 잠금이 풀린다. 운영 여부를 나타내는 변수를 따로 정해 바꾼다 |
| CPU | 요청당 평균 136ms, 첫 화면 중앙값 540ms, 로그인 83ms | 무료 10ms로는 안 된다. 유료는 요청당 기본 30초 |
| 함수 크기 | 경로 하나에 3.6~4.1MiB, 사진 접수는 sharp 때문에 29.7MiB | Workers는 압축 전 64MiB까지다(Cloudflare 한도 문서, 2026-11-25 갱신. OpenNext 문서에는 아직 압축 후 3/10MiB로 적혀 있다). 모든 경로를 하나로 묶은 크기는 시험 빌드에서 잰다 |
| 요청 본문 | Vercel 4.5MB 때문에 사진을 4MiB, MCP 본문을 4.5MB로 막았다 | 도메인이 Free·Pro면 100MB까지다. 앱의 상한은 그대로 둬도 된다 |
| 그 밖의 Node 모듈 | `node:crypto`(30곳), `node:zlib`, `node:async_hooks`, `node:timers/promises`, `node:path`. 라이선스 화면의 `node:fs`는 빌드 때만 읽는다 | `nodejs_compat`에서 모두 지원으로 표시된다. `child_process`·`worker_threads`는 이름만 있고 동작하지 않는다(앱은 쓰지 않는다) |
| 로그인 메모리 | scrypt 한 번에 32MiB | Workers 메모리 128MB를 한 실행 단위의 동시 요청이 나눠 쓴다. 로그인 4건이 겹치면 한도에 닿는다 |

## 5. 가격·한도 (가격 조사)

조사일은 2026-12-07이다. 가격과 한도는 각 회사의 공식 가격표·문서·약관만 썼고, 금액은 미국 달러, 세금 별도다.

### Cloudflare Pages

| 항목 | 무료 | 유료(Pro/Business) |
| --- | --- | --- |
| 사이트당 파일 수 | 20,000개 | 100,000개 |
| 파일 하나 크기 | 25MiB | 25MiB |
| 월 빌드 | 500회, 동시 1개, 빌드당 20분 | 5,000 / 20,000회 |
| 프로젝트당 사용자 지정 도메인 | 100개 | 250 / 500개 |
| 대역폭 | 한도 문서에 항목이 없다. 정적 자료 요청은 무료·무제한이다(Functions 요금 문서) | 같음 |
| `_headers` 규칙 | 100개, 줄당 2,000자 | 같음 |

- 루트 도메인(`example.com`)을 쓰려면 도메인의 네임서버를 Cloudflare로 옮겨야 한다. 하위 도메인(`map.example.com`)은 지금 DNS에 CNAME 하나로 연결한다.
- **상업 이용.**
  - Cloudflare 셀프서비스 약관(2025-09-12 갱신)에서는 비상업 제한 문구를 찾지 못했다.
  - 서비스별 약관(2026-09-28 갱신)의 CDN 조항은 Enterprise가 아니면 동영상과 큰 파일을 보낼 때 Developer Platform(Pages·R2·Workers 등) 같은 유료 서비스를 쓰라고 적는다. 3D 자료를 Pages·R2에서 내보내는 방식은 이 조항에 맞는다.
  - 무료 사용량 안의 Pages·R2가 이 조항의 "유료 서비스"에 드는지는 약관에 없다.
  - Vercel 앞에 Cloudflare CDN만 세워 3D 파일을 캐시에서 내보내는 방식은 이 조항에 걸린다.
- **Next.js 서버 기능.** Cloudflare의 Pages용 Next.js 안내는 서버 렌더링·서버 컴포넌트·라우트 핸들러·미들웨어가 있는 앱을 Workers에 vinext로 올리라고 한다. Pages에는 정적 내보내기만 올린다. Pages Functions는 Workers 요금과 한도를 그대로 쓴다.

### Workers(Pages Functions 포함)

| 항목 | 무료 | 유료(월 $5) |
| --- | --- | --- |
| 요청 | 하루 100,000건(0시 UTC 초기화) | 월 1,000만 건 포함, 넘으면 100만 건당 $0.30 |
| 요청당 CPU | 10ms | 기본 30초, 최대 5분. 월 3,000만 ms 포함, 넘으면 100만 ms당 $0.02 |
| 실행 시간(벽시계) | HTTP 요청은 제한 없음(접속이 이어지는 동안). 예약 작업은 15분 | 같음 |
| 메모리 | 실행 단위(isolate)당 128MB, 동시 요청이 함께 쓴다 | 같음 |
| Worker 크기 | 압축 전 64MiB, 압축 후 제한 없음 | 같음 |
| 요청당 하위 요청 | 50개 | 10,000개 |
| 예약 작업(Cron Triggers) | 계정당 5개 | 계정당 1,000개 |
| 정적 자료 | 버전당 20,000개, 파일당 25MiB, 요청 무료 | 100,000개, 25MiB, 요청 무료 |
| 데이터 전송 | — | 내보내기·대역폭 추가 요금 없음 |
| 요청 본문 크기 | 도메인 요금제 따라 Free·Pro 100MB, Business 200MB | 같음 |
| 응답 뒤 작업(`waitUntil`) | 응답 뒤 최대 30초 | 같음 |

- 무료 한도를 넘는 날에는 그 요청이 실패한다(정적 자료 요청은 계속 무료). 유료는 계정당 월 $5이고 Workers·Pages Functions·KV·Hyperdrive·Durable Objects 사용량을 함께 포함한다.
- 지출 상한(Workers spending limit)을 정하면 그 금액에서 새 요청을 막는다. 이때 계정의 모든 Worker가 함께 멈춘다.
- 정적 자료에 Workers 캐시(Workers Caching)를 켜면 캐시에서 나간 정적 자료 요청도 요청 요금을 낸다. 3D 경로에는 켜지 않는다.
- Workers 사용자 지정 도메인은 그 도메인이 같은 계정의 Cloudflare 영역(zone)에 올라가 있어야 하고, 이미 CNAME 레코드가 있는 이름에는 만들 수 없다. 옮기기 전 시험은 `workers.dev` 주소로 한다.
- 정적 자료는 `Range` 요청에도 전체 파일(200)로 답한다. 지도 자료와 소리를 `fetch`로 받으므로 영향이 없다.

### R2

| 항목 | 무료(매월) | 유료(Standard) |
| --- | --- | --- |
| 저장 | 10GB-월 | GB-월 $0.015 |
| 쓰기류 작업(Class A: 올리기·목록) | 100만 건 | 100만 건당 $4.50 |
| 읽기류 작업(Class B: 내려받기·정보 조회) | 1,000만 건 | 100만 건당 $0.36 |
| 내보내는 전송 | 무료 | 무료 |
| 객체 하나 | 5TiB, 한 번에 올리기 5GiB | 같음 |

- 사용량은 다음 단위로 올려서 청구한다(작업 100만 1건은 200만 건으로 청구).
- `r2.dev` 주소는 속도 제한이 있는 개발용이다. 운영에서는 Cloudflare에 올린 도메인을 버킷에 연결해야 Cloudflare 캐시와 WAF를 쓴다.
- Pages가 R2보다 3D 자료에 맞다. Pages 정적 요청은 무료·무제한이지만, R2는 캐시 미스로 저장소에서 읽을 때마다 읽기 작업 요금이 붙는다. R2 문서의 예시는 하루 1,000만 번 읽으면 월 $104.40이다. R2는 Pages 한도를 넘는 파일과 참가자 사진에 쓴다.
- Infrequent Access 등급은 무료 사용량이 없고 읽을 때마다 GB당 $0.01이 붙어 3D 자료에 맞지 않는다.

### Vercel

| 항목 | Hobby | Pro |
| --- | --- | --- |
| 기본료 | $0, 개인·비상업 용도만(약관 4조, 2026-10-19 갱신) | 월 $20(배포 좌석 1개, 사용 크레딧 $20 포함), 좌석 추가 1명당 $20 |
| CDN | 요청 100만 건, 전송 100GB | 정액 CDN 포함 단계: 요청 100만 건·전송 1TB. 다음 단계 $20(1,000만 건·50TB), $100(5,000만 건), $300(1억 5,000만 건) |
| CDN 사용량 요금(정액 미적용 시) | — | 서울: 전송 GB당 $0.35, 요청 100만 건당 $2.60. 싱가포르: 전송 GB당 $0.16, 요청 $2.60 |
| 함수를 거치는 전송 | 10GB | 서울 GB당 $0.24, 싱가포르 $0.27 |
| 함수 | CPU 4시간, 메모리 360GB-시간, 호출 100만 건 | 싱가포르 CPU 시간당 $0.16, 메모리 GB-시간당 $0.0133, 호출 100만 건당 $0.60 |
| 함수 실행 시간 | 300초 | 기본 300초, 최대 800초 |
| 요청 본문 | 4.5MB(Node.js 20MiB는 공개 베타) | 같음 |
| Blob | 저장 1GB, 올리기 2,000건, 읽기 1만 건, 전송 10GB. 넘으면 30일 동안 Blob을 못 쓴다 | 싱가포르: 저장 GB-월 $0.025, 올리기 100만 건당 $5.00, 읽기 100만 건당 $0.40, 전송 GB당 $0.053 |
| 예약 작업 | 하루 한 번까지, ±59분 | 1분 간격까지 |
| CLI 배포 | 원본 100MB, 파일 15,000개 | 원본 1GB, 파일 15,000개 |

Vercel이 관리하는 Neon은 Neon 요금제(Free·Launch·Scale)를 그대로 고르고, 요금은 Vercel 청구서에 합쳐진다. 이 팀의 운영 DB는 Launch다(1. 실측).

### DB

| 항목 | Neon Free | Neon Launch | D1 Free | D1 유료(Workers $5 안) | Supabase Free | Supabase Pro |
| --- | --- | --- | --- | --- | --- | --- |
| 기본료 | $0 | 최소 요금 없음(사용량만) | $0 | Workers 월 $5에 포함 | $0 | 월 $25부터 |
| 저장 | 프로젝트당 1GB, 계정 20GB | GB-월 $0.35, 상한 없음 | DB당 500MB, 계정 5GB | 5GB 포함, GB-월 $0.75, DB당 10GB | DB 500MB, 파일 1GB | 디스크 8GB(GB당 $0.125), 파일 100GB |
| 계산 | 월 100 CU-시간, 2 CU까지 | CU-시간 $0.106, 16 CU까지 | 하루 읽기 행 500만, 쓰기 행 10만 | 월 읽기 행 250억·쓰기 행 5,000만 포함 | 공유 | 계산 크레딧 $10(Micro 1대) |
| 자동 정지 | 5분 쉬면 정지, 끌 수 없음 | 5분, 끌 수 있음 | — | — | 1주일 활동 없으면 프로젝트 일시정지 | 정지 없음 |
| 전송 | 5GB | 500GB 포함, GB당 $0.09 | — | 추가 요금 없음 | 5GB(+캐시 5GB) | 250GB, GB당 $0.09 |
| 한도 초과 시 | CU-시간·전송을 다 쓰면 다음 달까지 정지, 1GB 넘으면 쓰기 막힘 | 요금 증가 | 그날 질의 오류 | 요금 증가 | 일시정지 | 요금 증가 |
| 지금 코드와 맞음 | 같은 DB | 같은 DB | SQLite라 다시 써야 함 | 같음 | PostgreSQL, 연결 주소 교체 | 같음 |

- C까지는 DB를 바꾸지 않는다. Neon은 쓰지 않는 시간에는 계산 요금이 0이다. 다만 지금은 매시 작업이 DB를 매시간 깨운다(1. 실측).
- **D1로 바꿀 때 다시 짜야 하는 것.**
  - PostgreSQL 마이그레이션 전체를 SQLite로 다시 쓴다.
  - 실행 역할 분리(웹 계정·사진 검사 계정)와 역할에 저장한 제한 시간이 D1에는 없다.
  - Worker에서 `BEGIN`·`COMMIT`이 거절되므로 여러 문장을 `batch()`로 묶는다.
  - 질의 한 번 30초, 결과 50MB, 바인드 인자 100개까지다.

## 6. 확인하지 못한 것

- Neon 계산 11.06시간의 단위(CU-시간인지 깨어 있던 시간인지)와 계산 크기 · 담당: server · 확인 시점: 조정자가 Neon 콘솔 사용량 화면을 열 때.
- 실제 참가자 한 명이 보내는 정적·서버 요청 수와 3D 지도를 여는 횟수 · 담당: server · 확인 시점: 첫 상용 행사 뒤 Vercel 관측 지표에서.
- Worker 하나로 묶은 크기, sharp 대체, 프록시·MCP SDK·Anthropic SDK 동작 · 담당: server · 확인 시점: 옮기기로 정한 뒤 시험 빌드와 `workers.dev` 시험 배포.
- 첫 화면 CPU 중앙값 540ms의 원인. 다른 참가자 화면은 10~30ms다 · 담당: server · 확인 시점: 다음 성능 작업.
- 이 팀에서 정액 CDN이 켜져 있는지, 3D 자료가 정액 CDN 대상인지 · 담당: server · 확인 시점: Vercel 결제 화면을 열 때.
- Pro 사용 크레딧 $20을 Neon(마켓플레이스) 요금과 정액 CDN 단계 요금에 쓸 수 있는지: Vercel 문서에 없다.
- 무료 사용량 안의 Pages·R2가 Cloudflare CDN 조항의 "유료 서비스"에 드는지: 약관에 없다.

## 7. 출처

모두 2026-12-07에 읽었다. 괄호 안은 문서에 적힌 갱신일이다.

**실측**

- Vercel 관측 지표(`vercel metrics`), 사용량(`vercel usage`), 배포 목록·파일 목록·저장소 정보(Vercel API 읽기), Blob 저장소 목록.
- 운영 DB 읽기 전용 조회: 크기, 표 크기, 행 수, 작업 기록, 설정.
- 운영 주소를 연 헤드리스 Chrome 전송량 측정.
- 운영(main)과 같은 원본의 임시 사본 빌드와 `vinext check`(vinext 1.4.7).

**Cloudflare**

- Pages 한도 (2026-11-28): https://developers.cloudflare.com/pages/platform/limits/
- Pages Functions 요금 (2026-12-03): https://developers.cloudflare.com/pages/functions/pricing/
- Pages 사용자 지정 도메인 (2026-11-28): https://developers.cloudflare.com/pages/configuration/custom-domains/
- Pages용 Next.js 안내 (2026-08-25): https://developers.cloudflare.com/pages/framework-guides/nextjs/
- Workers 요금 (2026-12-03): https://developers.cloudflare.com/workers/platform/pricing/
- Workers 한도 (2026-11-25): https://developers.cloudflare.com/workers/platform/limits/
- Workers 정적 자료 요금·제약 (2026-11-12): https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Workers Next.js 안내(vinext) (2026-11-05): https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- Vercel → Workers Next.js 이전 안내 (2026-11-11): https://developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/nextjs/
- Cloudflare의 OpenNext 안내 (2026-10-12): https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- Workers Node.js 호환: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- Workers `node:http`·`node:https`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/
- Workers `node:dns`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
- Workers `node:crypto` (2026-10-17): https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/
- Workers에서 Neon 연결: https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/
- Cron Triggers (2026-11-18): https://developers.cloudflare.com/workers/configuration/cron-triggers/
- Workers 배치(placement) (2026-10-12): https://developers.cloudflare.com/workers/configuration/placement/
- Workers 사용자 지정 도메인 (2026-11-12): https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- R2 요금 (2026-10-30): https://developers.cloudflare.com/r2/pricing/
- R2 한도 (2026-12-01): https://developers.cloudflare.com/r2/platform/limits/
- R2 공개 버킷 (2026-12-06): https://developers.cloudflare.com/r2/buckets/public-buckets/
- D1 요금 (2026-10-30): https://developers.cloudflare.com/d1/platform/pricing/
- D1 한도 (2026-11-30): https://developers.cloudflare.com/d1/platform/limits/
- D1 트랜잭션(SQL 문장): https://developers.cloudflare.com/d1/sql-api/sql-statements/
- Hyperdrive 요금 (2026-06-18): https://developers.cloudflare.com/hyperdrive/platform/pricing/
- Hyperdrive 한도 (2026-11-27): https://developers.cloudflare.com/hyperdrive/platform/limits/
- Hyperdrive 동작 방식 (2026-07-05): https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/
- Hyperdrive PostgreSQL 드라이버: https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/
- Images 요금 (2026-10-19): https://developers.cloudflare.com/images/pricing/
- 셀프서비스 약관 (2025-09-12): https://www.cloudflare.com/terms/
- 서비스별 약관, 애플리케이션 서비스(CDN 조항) (2026-09-28): https://www.cloudflare.com/service-specific-terms-application-services/
- 서비스별 약관, Developer Platform (2026-09-28): https://www.cloudflare.com/service-specific-terms-developer-platform/
- vinext 호환표 (최신 실행 2026-12-06): https://vinext.dev/compatibility

**OpenNext**

- Cloudflare 어댑터(지원 판·기능·Node 미들웨어): https://opennext.js.org/cloudflare
- 캐시(정적 파일 헤더·ISR·태그 캐시): https://opennext.js.org/cloudflare/caching

**Vercel**

- 요금 개요 (2026-09-14): https://vercel.com/docs/pricing
- Pro 요금제 (2026-09-15): https://vercel.com/docs/plans/pro-plan
- 정액 CDN (2026-09-14): https://vercel.com/docs/pricing/flat-rate-cdn
- CDN 요금·사용량 (2026-09-14): https://vercel.com/docs/manage-cdn-usage
- 지역별 요금 (2026-09-14): https://vercel.com/docs/pricing/regional-pricing · 서울 https://vercel.com/docs/pricing/regional-pricing/icn1 · 싱가포르 https://vercel.com/docs/pricing/regional-pricing/sin1
- 함수 요금 (2026-06-16): https://vercel.com/docs/functions/usage-and-pricing
- 함수 한도 (2026-08-24): https://vercel.com/docs/functions/limitations
- 한도 (2026-09-16): https://vercel.com/docs/limits
- 공정 사용 지침 (2026-11-12): https://vercel.com/docs/limits/fair-use-guidelines
- Hobby 요금제 (2026-11-12): https://vercel.com/docs/plans/hobby
- Blob 요금 (2026-09-23): https://vercel.com/docs/vercel-blob/usage-and-pricing
- 예약 작업 요금 (2026-07-15): https://vercel.com/docs/cron-jobs/usage-and-pricing
- 이용약관 4조 Hobby (2026-10-19): https://vercel.com/legal/terms
- 마켓플레이스 Neon: https://vercel.com/marketplace/neon

**Neon·Supabase·Next.js**

- Neon 요금제 (2026-12-01): https://neon.com/docs/introduction/plans
- Neon 요금표 (2026-12-01): https://neon.com/pricing
- Vercel 관리형 Neon 통합: https://neon.com/docs/guides/vercel-managed-integration
- Neon 이용약관 (2026-10-14): https://neon.com/terms-of-service
- Supabase 요금: https://supabase.com/pricing
- Next.js 프록시(`proxy.ts`) 런타임: https://nextjs.org/docs/app/api-reference/file-conventions/proxy

**프로젝트 측정값(공식 가격 아님)**

- 구역별 3D 내려받는 양(가격 조사 가정), 참가자 동시 접속, DB 크기 전망, 사진 크기: [인프라·마이그레이션 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)과 검증 기록(2026-12-05~06 측정)
- scrypt CPU 시간: 2026-12-07 맥미니 M4 Pro, Node.js, 앱과 같은 인자로 5회 측정
