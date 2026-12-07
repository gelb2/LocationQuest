# 서울시 지도: 전달·호스팅·서버·인프라 진단 (server)

[기록](../CANONICAL.md#문서-등급) · 2026-12-07 · [LocationQuest PRD](../PRD.md) · [서울시 확장 진단과 계획](SEOUL-PLAN-20261207.md)

2026-12-07 · 담당 server · 근거 저장소 `ProjectGameDev-Hub/LocationQuest` develop `b06c1c60` · 조사·계산만 했고 코드·설정·운영은 바꾸지 않았다(운영 정지 유지).

**결론 3줄**

1. **가능하다.** 서버·DB는 서울을 더해도 장소 1만 곳에 약 138MB라 그대로 버티고, 서울 빌드는 맥미니에서 1~2시간이면 돈다. 막히는 곳은 지도 자료를 앱 배포에 싣는 지금 구조다.
2. **핵심 조건은 지도 자료를 앱 배포에서 떼는 것이다.** 서울을 더하면 올리는 양이 514MB / 917MB / 1,207MB(최소 / 예상 / 최대)로 릴리스 스크립트 상한 300MB를 바로 넘고, 최대값은 Vercel Pro의 1GB도 넘는다. Cloudflare R2에 해시 이름으로 따로 올리면 앱 배포는 약 50MB로 줄고 월 비용은 참가자 3만 명 $138, 30만 명 $1,129다.
3. **가장 큰 위험은 서울 조각의 밀도를 아직 재지 않았다는 것이다.** 건물 수로 잡은 예상치에서 조각 하나가 광주의 3.3배(672KB)다. 작업자 메모리가 조각 크기에 비례하면 상한 3,000MB를 넘고(1,196MB × 3.3 ≈ 3.9GB), 먼 땅 건물 상자는 5.5MB로 커져 3D 첫 열기가 계산상 8.7MiB(광주 중앙값 3.85MiB의 2.3배)다. 원천을 받은 뒤 가장 빽빽한 조각 20개를 먼저 만들어 이 값을 잰다.

## 1. 배포 한도

### 지금 값 (2026-12-07 측정)

| 항목 | 값 | 근거 |
| --- | --- | --- |
| Vercel이 받는 원본(CLI 업로드) | **267.0MB, 파일 6,304개**. 그중 `game-map/public/tiles` 114.9MB·3,894개, `data` 65.4MB, `rings` 28.7MB, 수집 추출본 20.2MB | 릴리스 스크립트와 같은 방식으로 기준 폴더에서 셌다(`.agents/team/release.sh:17-19`의 목록) |
| Vercel 빌드 결과의 지도 자료 | 9,454개, 원본 228.99MiB, `.gz` 사본 포함 278.32MiB | [광주 지도 자료 실측](../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/GWANGJU-DATA-TRAFFIC-20261207.md) 1부 |
| 지도 빌드 위치 | 배포마다 Vercel 빌드에서 `check:map` → `build:map`(모든 층을 gzip 9로 다시 압축) → `next build` | `package.json:26`, `game-map/vite.config.js:13-18`, `.vercelignore`(빌드 결과 `public/game-map` 제외) |
| Git 저장소 | 압축본 201.77MiB, 조각 폴더를 바꾼 커밋 6개 | `git count-objects -vH` |

| 한도 | 값 | 출처 |
| --- | --- | --- |
| Vercel CLI 원본 크기 | Hobby 100MB, **Pro 1GB**. 넘으면 배포 실패 | [Vercel 한도](https://vercel.com/docs/limits) (2026-09-16) |
| Vercel CLI 원본 파일 수 | **15,000개**. 넘으면 배포를 만들지 않는다. `--archive=tgz`로 넘길 수 있다 | 같은 문서 |
| Vercel 빌드 결과 파일 수 | 상한 없음. 빌드 시간 45분을 넘으면 실패 | 같은 문서 |
| Vercel 빌드 디스크·캐시 | 디스크 64GB, 빌드 캐시 5GB | 같은 문서 |
| 릴리스 스크립트 상한 | **300MB**(`LQ_DEPLOY_LIMIT_MB`), 15,000개. 넘으면 main 병합 전에 멈춘다 | `.agents/team/release.sh:17`, [인프라 정본 지도 조각 전달](../../../../../Git/ProjectGameDev-Hub/LocationQuest/INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달) |
| 정본이 정한 넘칠 때 순서 | ① 조각을 `.json.gz`만 둔다 ② 그래도 넘으면 Vercel Blob 공개 저장소 | 같은 정본 |
| Cloudflare 정적 자료(Pages·Workers) | 무료 20,000개, 유료 100,000개, 파일당 25MiB | [호스팅 비용 검토](../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md) 5절 |
| 조각 층 하나 | 3,000,000바이트 넘으면 지도가 목록을 거절 | `game-map/src/mapped/tile-index.js:25` |
| GitHub 저장소 | 1GB 아래 권장, 5GB 아래 강력 권장, 파일 100MiB 차단 | [GitHub 큰 파일](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) |

### 서울 크기 추정

서울 조각은 하나도 만들어 보지 않았다. 아래는 광주 실측을 서울 면적·건물 수에 맞춰 늘린 계산이다.

- **조각 수 약 780개.** 광주는 경계 430.12㎢에 경계에 닿는 960m 조각 556개(㎢당 1.293개)다. 서울 605.2㎢ × 1.293 = 782. 서울 면적은 [서울시 지목별 토지현황](https://news.seoul.go.kr/citybuild/archives/29271)(2013-12-31, 605,204,154.5㎡).
- **조각 하나 크기.** 광주 평균 205.9KB(원본 109.20MiB ÷ 556). 층별로 고도 63.8KB(조각 수에 비례), 건물 434B × 건물 수(광주 조각 건물 67,307채, 27.85MiB), 나머지 5개 층(거리 시설·길·가장자리·나무·물) 89.6KB.
- **서울 건물 수 61만 동**(서울기술연구원 2020, [뉴시스 2020-08-01](https://mobile.newsis.com/view/NISX20200801_0001115299)). 조각당 건물이 광주의 6.5배다. GIS건물통합정보 서울 파일의 행 수로 바꿔 다시 계산할 항목이다.

| 시나리오 | 계산 | 조각 원본 합계 | 조각당 | gzip(광주 비율 0.252) |
| --- | --- | ---: | ---: | ---: |
| 최소 | 광주와 같은 밀도: 780 × 205.9KB | 160.6MB | 205.9KB | 40.4MB |
| 예상 | 고도 780 × 63.8KB + 건물 61만 × 434B + 나머지 층 3배(780 × 89.6KB × 3) | 524.2MB | 672.0KB | 131.9MB |
| 최대 | 나머지 층도 건물 밀도만큼 6.5배 | 768.9MB | 985.7KB | 193.5MB |

"나머지 층 3배"는 근거 없는 가정이다. 5절 3단계 표본 빌드의 실측으로 바꾼다.

### 앱 배포에 실으면 걸리는지

구역 자료는 서울 구역 29곳을 광주 평균 구역당 2.25MB(최소)부터 층 상한 1.9MB에 닿는 5MB(최대)로 잡았고, 장소 그림·코스 그림은 광주와 같은 19MB로 잡았다.

| 항목 | 최소 | 예상 | 최대 | 판정 |
| --- | ---: | ---: | ---: | --- |
| 올리는 원본 (지금 267.0MB + 조각 + 구역 65/100/145MB + 먼 땅 + 그림 19MB) | 514MB | 917MB | 1,207MB | 릴리스 상한 300MB는 셋 다 넘는다. Vercel Pro 1GB는 예상이 83MB 남기고, 최대는 넘어 배포가 실패한다 |
| 올리는 파일 수 (6,304 + 조각 780×7 + 구역 435 + 그림 650) | 12,849개 | 같음 | 같음 | 15,000개 아래다. 세 번째 도시를 더하면 넘는다 |
| Vercel 빌드 결과 파일 수(`.gz` 사본 포함) | 약 21,850개 | 같음 | 같음 | Vercel은 상한이 없다. Cloudflare 정적 자료 무료 20,000개는 넘는다 |
| Git 저장소 증가(조각을 다시 만들 때마다, 압축본) | 약 40MB | 약 130MB | 약 190MB | 예상치로 다섯 번 다시 만들면 1GB 권장선을 넘는다 |

정본의 1순위 대책(`.json.gz`만 두기)은 서울에 쓰기 전에 고칠 곳이 있다. 지도는 `.gz`를 받을 때 크기 상한을 원본 바이트로 잡는다(`load-tiles.js:29`가 원본 크기를 넘기고 `load-scene.js:39`가 그 값으로 자른다). gzip 사본이 원본보다 큰 618개 층은 상한에 걸려 원본을 다시 찾는데, 원본을 지웠으면 404로 지도가 열리지 않는다.

### 지도 자료를 따로 내는 구조 (R2 + Cloudflare 캐시)

**주소.** 지도 전용 주소 하나(`https://map.<운영 도메인>`)에 도시별로 둔다. 모든 자료 파일 이름에 내용 해시를 붙여 한 번 올린 파일은 바꾸지 않는다.

| 파일 | 주소 | `Cache-Control`(객체 메타데이터) |
| --- | --- | --- |
| 조각 층 | `/<도시>/tiles/<동>_<남>/<층>-<SHA-256 12자리>.json` | `public, max-age=31536000, immutable` |
| 조각 목록·동네 이름 | `/<도시>/tiles/index-<12자리>.json`, `areas-<12자리>.json` | 같음 |
| 구역 자료·둘레 | `/<도시>/data/<도시>-<구역>/<층>-<12자리>.json`, `manifest-<12자리>.json` | 같음 |
| 먼 땅 | `/<도시>/far/<heights·ground·boxes>-<12자리>.bin·webp`, `ground-<12자리>.json` | 같음 |
| 판본 목록 | `/<도시>/releases/<판본 ID>.json`: 위 목록 파일들의 이름과 해시 | 같음 |

- **판본.** 앱 배포가 도시별 판본 ID를 들고 있다(빌드 때 넣는 값 하나). 지도는 판본 목록 → 조각 목록 → 층 순서로 받는다. 이름이 고정된 파일이 없어 캐시 무효화가 필요 없다. 지금 3D를 열 때마다 다시 묻는 13건(지도 HTML, 조각 목록, 동네 이름, 구역 매니페스트, 표면 질감 8장, 먼 땅 목록) 가운데 지도 HTML을 뺀 자료 쪽 요청이 없어진다. 표면 질감은 이름에 해시를 붙일 때 함께 없어진다(`surfaces.js:104-105`는 고정 이름).
- **올리는 순서.** 새 해시 파일 → 판본 목록 → 앱 배포. 앱 배포를 되돌리면 이전 판본을 그대로 연다. 올리기 스크립트는 올린 객체를 다시 받아 해시를 대조하고 `content-type`·`content-encoding`·`cache-control`을 확인한다.
- **지우기.** 최근 판본 3개가 가리키는 객체만 남기고 나머지를 지우는 정리 스크립트를 둔다. R2 수명 규칙은 이름 앞부분과 날짜로만 지우므로 판본 참조를 보지 못한다. 열어 둔 지도가 지운 파일을 만나면 지금처럼 목록을 다시 받는다.
- **캐시.** 사용자 도메인을 붙여야 Cloudflare 캐시를 쓴다(`r2.dev`는 속도 제한이 있는 개발용이고 캐시가 없다). JSON은 기본으로 캐시하지 않으므로 지도 주소 전체에 캐시 규칙을 건다. 문서가 권하는 Smart Tiered Cache를 켜면 R2를 읽는 곳이 상위 캐시 하나로 모인다. [R2 공개 버킷](https://developers.cloudflare.com/r2/buckets/public-buckets/)(2026-12-06) · [R2 캐시](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/)(2026-05-07)
- **도메인 조건.** R2 사용자 도메인은 버킷과 같은 계정의 Cloudflare 영역이어야 한다. CNAME만 넘기는 부분 설정은 Business 이상이라, 무료로 쓰려면 도메인의 네임서버를 Cloudflare로 옮긴다. 지금 운영 주소는 `locationquest-self.vercel.app`이라 쓸 수 있는 도메인이 없다. [부분 설정](https://developers.cloudflare.com/dns/zone-setups/partial-setup/)(2026-10-15)
- **앱 쪽 변경.** 지도 앱은 스크립트와 자료 주소를 `import.meta.env.BASE_URL` 하나로 만든다(`explorer.js:47·101·119·129·162·287`, `load-tiles.js:11·17·29`, `far-ground.js:15`, `surfaces.js:105`, `world-3d.js:82`). 자료용 기준 주소를 따로 둔다. 지도 화면 보안 정책 `connect-src 'self'`(`next.config.mjs:18`)에 지도 주소를 더하고, 버킷 CORS에 앱 주소의 GET을 허용한다. 지도 앱 스크립트·화면과 `/api/me/places`는 앱 주소에 남긴다.
- **앱 배포 크기.** 지도 자료(`game-map/public` 220.4MB)와 수집 추출본(20.2MB)이 빠지면 267.0MB → 약 26MB다. 장소 그림·코스 그림은 앱에 남긴 값이다. 배포마다 Vercel이 지도 전체를 다시 압축하던 일도 없어진다.

### gzip 사본이 원본보다 큰 618개를 없애는 방법

원인: 빌드가 모든 층 옆에 무조건 `.gz`를 만들고(`vite.config.js:17`), 지도는 `.gz`를 먼저 받아 원본 크기를 넘으면 원본을 다시 받는다(`load-scene.js:37-44`). 556조각 훑기에서 원본을 다시 받은 요청이 706건(전체 5,352건의 13%)이었다.

1. **층마다 파일 하나만 둔다.** `.gz` 사본을 만들지 않는다.
2. **압축은 전송 단계에서 한다.**
   - R2: gzip 9가 원본보다 작은 층만 gzip 바이트로 올리고 `Content-Encoding: gzip`을 붙인다. 원본이 더 작은 층은 그대로 올린다. Cloudflare는 원본이 보낸 `gzip`을 받는 브라우저에 그대로 넘긴다([Cloudflare 압축](https://developers.cloudflare.com/speed/optimization/content/compression/), 2026-11-25). 다른 방법은 원본 JSON만 올리고 Cloudflare가 가장자리에서 압축하게 하는 것이다(무료 요금제 기본 Zstandard, 48바이트 미만은 압축 안 함). 둘 중 받는 바이트가 적은 쪽을 1단계 측정으로 고른다.
   - Vercel에 남길 때: `.gz`를 빼고 원본만 둔다. Vercel이 JSON을 요청마다 gzip·br로 압축하고, 미리 만든 gzip 9와의 차이는 2% 안쪽이었다(인프라 정본 2026-12-05 측정).
3. **지도는 `.json` 한 번만 요청한다.** 브라우저가 압축을 풀어 주므로 지금의 크기·해시 검사(`load-tiles.js:29-30`)는 그대로 원본 바이트를 본다. `DecompressionStream`이 없는 iOS 16.4 미만에서도 열린다.

효과(계산): 556조각 훑기 요청 5,352 → 약 4,646건, 빌드 결과 파일 수는 `.gz` 4,199개만큼 준다. 두 번 받던 618개 층은 한 번 받는다.

## 2. 트래픽·비용

### 한 사람이 한 달에 받는 양

광주 계산(호스팅 비용 검토)은 3D를 한 달에 4번 연다는 가정에 실측을 넣어 **한 사람 월 8MB, 정적 요청 300건, 서버 요청 100건**이다. 서울은 같은 열기 횟수에 서울 조각 크기를 넣었다.

- 3D 첫 열기 = 모든 구역 공통(먼 땅 + 표면 질감 0.70MiB + 지도 앱 0.39MiB + 조각 목록) + 구역 몫(조각 6개 + 구역 자료).
  - 광주 실측: 공통 3.10MiB(먼 땅 1.85) + 구역 몫 0.76MiB = 중앙값 3.85MiB.
  - 서울 먼 땅: 높이 0.35 + 그림 0.99 + 건물 상자 61만 × 9바이트 = 5.49MB(압축 0.85 가정 시 4.45MiB) → 5.8MiB. 서울 조각 목록 780 × 677B = 528KB(전송 약 0.22MiB).
  - 서울 구역 몫: 조각당 전송 235KB(예상 평균 168KB × 1.4, 광주 구역 조각이 광주 평균의 2.1배였던 것을 서울은 덜 치우치게 잡음) × 6 + 구역 자료 0.2MiB = 1.6MiB.
- 다른 구역 3번 = 구역 몫 × 3. 앱 화면 0.5MB.

| 한 사람 월 | 계산 | 값 |
| --- | --- | ---: |
| 최소 | 서울 조각이 광주 밀도이고 먼 땅을 광주 크기로 줄인 경우 = 광주 계산 | 8MB |
| 예상 | 7.1 + 1.6 + 1.6 × 3 + 0.48 = 14.0MiB | 15MB |
| 최대 | 최대 밀도(구역 몫 2.35MiB), 먼 땅 그대로: 7.1 + 2.35 × 4 + 0.48 = 17.0MiB | 18MB |
| 요청 | 조각 수가 같으므로(둘레 820m, 960m 조각) 광주와 같다 | 정적 300건(지도 260 + 앱 40), 서버 100건 |

### 월 전송량과 요청

| 월 참가자 | 정적 요청 (300 × N) | 서버 요청 (100 × N) | 전송 최소 / 예상 / 최대 (N × 8·15·18MB) | R2 읽기 상한 (지도 260 × N, 캐시가 하나도 안 맞을 때) |
| ---: | ---: | ---: | ---: | ---: |
| 3,000 | 90만 | 30만 | 24 / 45 / 54GB | 78만 |
| 30,000 | 900만 | 300만 | 240 / 450 / 540GB | 780만 |
| 300,000 | 9,000만 | 3,000만 | 2.4 / 4.5 / 5.4TB | 7,800만 |

### 월 비용

미국 달러, 세금 별도. 사진·함수·DB 비용은 도시와 관계없이 참가자 수를 따르므로 [호스팅 비용 검토](../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md) 3절의 값을 그대로 넣었다(함수 3,000명 $2.82·3만 $28.02·30만 $280.09, 함수 거치는 전송 $3.59·$35.88·$358.83, 사진 저장 $2.58·$25.75·$257.52, Neon $9.08·$27.92·$132.98, Pro 기본료 $20과 사용 크레딧 $20).

| 월 참가자 | ① Vercel 유지, 정액 CDN 적용 | ② Vercel 유지, 정액 CDN 대상 밖 판정 최소 / 예상(제안가) / 최대 | ③ R2 분리 예상(제안가) / 최대 |
| ---: | ---: | ---: | ---: |
| 3,000 | $49 | $30 / $37 / $40 | $29 / $29 |
| 30,000 | $218 | $233 / $306 / $338 | $138 / $138 |
| 300,000 | $1,329 | $2,181 / $2,916 / $3,231 | $1,129 / $1,154 |

- **① 계산.** 정액 CDN 단계는 요청 수로 정해진다. 한 사람 400건 × N = 120만 / 1,200만 / 1억 2,000만 건 → $20 / $100 / $300 단계. 전송은 최대 5.4TB로 단계마다 포함된 1TB·50TB 안이다. 그래서 서울 자료가 커져도 광주 계산과 같은 금액이다. [정액 CDN](https://vercel.com/docs/pricing/flat-rate-cdn)(2026-09-14)
- **② 계산.** Vercel은 "미디어·파일 전달이 대역폭의 대부분인 대규모 전달"을 정액 CDN 대상에서 뺀다. 지도 자료가 전송의 대부분이라 이 판정을 받으면 사용량 요금이다. CDN = 전송 GB × $0.35(서울) + 요청 100만 건 × $2.60 → 3,000명 $11.52 / $18.87 / $22.02, 3만 명 $115.20 / $188.70 / $220.20, 30만 명 $1,152 / $1,887 / $2,202. 합계 = $20 + (CDN + 함수 + 함수 거치는 전송 + 사진 − 크레딧 $20) + Neon.
- **③ 계산.** Vercel에 남는 요청은 앱 정적 40 + 서버 100 = 140건 × N = 42만(포함 단계 $0) / 420만($20 단계) / 4,200만($100 단계). 지도 자료는 R2 무료 범위다: 저장 10GB-월(광주 + 서울 판본 3개를 gzip으로 두면 1GB 아래), 쓰기 100만 건(서울 전체 판본 하나 약 6,000개), 내보내기 무료. 읽기는 Smart Tiered Cache로 대부분 캐시가 받는다(예상 $0). 최대는 캐시가 하나도 안 맞는 경우로 7,800만 − 무료 1,000만 = 6,800만 × $0.36/100만 = $24.48(30만 명만 해당). [R2 요금](https://developers.cloudflare.com/r2/pricing/)
- **③ 불포함.** 도메인 등록비(가격 조사 안 함), Cloudflare 유료 요금제(무료 영역으로 계산), 개발 인건비.
- **절감(예상).** ① 대비 $20 / $80 / $200. ② 대비 $8 / $168 / $1,787.
- **Cloudflare 정적 자료(Pages)** 는 요청 무료·무제한이라 R2 읽기 요금도 없다. `.gz` 사본을 없애면 광주 + 서울 약 11,000개로 무료 20,000개 안이지만 세 번째 도시에서 넘는다. R2는 파일 수 상한이 없다.

## 3. 여러 도시 구조

### 정할 구조

- **도시마다 격자 원점을 따로 둔다.** 지금 격자는 하나(`game-map/geodata/tiles.json`의 west 210,240·north 551,040)이고 조각 ID는 `<동쪽 번호>_<남쪽 번호>`다. 서울은 이 원점의 서쪽·북쪽이라 같은 격자에서는 번호가 음수(동쪽 약 −33~6, 남쪽 약 −16~16)가 되고, 지도는 `^\d+_\d+$`만 받는다(`tile-index.js:24`). 서울 원점을 서울 북서쪽에 따로 두고 주소에 도시를 붙이면 광주 조각 이름과 주소는 그대로다. 좌표계(EPSG:5186 중부원점)는 서울도 같다.
- **지역 코드에 도시를 넣는다.** DB의 `area_code`는 광주 구역 이름(`gyeongan` 등)이고 도시 열이 없다. 도시 표(`cities`: 코드, 이름, 시군구 코드, 경계 상자, 격자, 지도 판본)와 지역 표(`areas`: 지역 코드, 도시, 이름, 경계 상자)를 새 마이그레이션으로 만들고 기존 지역을 `gwangju`로 채운다. 이전 코드와 함께 도는 순방향 변경이다.
- **새 도시 구역 ID는 도시를 앞에 붙인다**(`seoul-jongno`). 구역 둘레 주소 변환이 `/data/([a-z-]+)/`만 받는다(`load-scene.js:79`).
- **장소 이름을 열쇠로 쓰는 표를 장소 ID로 바꾼다.** 같은 이름(예: 현충탑)이 도시마다 있다.

### 바꿀 곳 (파일:줄)

| 묶음 | 파일:줄 | 지금 광주에 묶인 것 | 담당 |
| --- | --- | --- | --- |
| 격자·좌표 범위 | `game-map/geodata/tiles.json`(grid), `game-map/tools/geography/tiles.py:2·12-13` | 격자 원점 하나 | graphics |
| | `game-map/src/mapped/tile-index.js:24` | 조각 ID 양수만 | graphics |
| | `game-map/tools/geography/build_far_ground.py:29·49-53` | 먼 땅 한 변 38.4km. 서울 범위(동서 약 37km, 남북 약 34km)에 둘레 4km를 두려면 45km 이상 | graphics |
| | `src/features/manage-sources/datasets.ts:84`, `build_walk_grid.py:18`, `db/places/get_standard.py:13` | 광주 경위도 상자 | cms·product |
| 시 경계 | `game-map/tools/geography/build_tiles.py:423·426·439` | OSM 관계 2409170 | graphics |
| | `game-map/tools/geography/collect_region.py:31`, `tile_areas.py:19-25`, `db/places/find_places.py:73` | 시군구 코드 41610 | graphics·product |
| | `src/features/manage-places/dong-outlines.ts:3`, `dong.ts:14`, `build_dong_outlines.py:1` | 광주 행정동 16개 | cms |
| 구역 목록 | `game-map/geodata/regions.json`, `game-map/src/mapped/regions.js:1·10-13`(못 찾으면 첫 구역) | 광주 구역 29곳 | graphics |
| | `src/entities/quest/map-regions.ts:3` | 구역 경계 상자 | product |
| | `src/entities/quest/course-notes.ts:4·37·50` | 코스 표(제목 열쇠), 지역 9곳, 시 지도 그림 범위 | product |
| | `src/app/account/page.tsx:44·48` | 동네 도장 분모 = 광주 지역 9곳 | product |
| 조각 목록 경로 | `game-map/src/mapped/load-tiles.js:11·17·29` | `tiles/index.json`, `tiles/areas.json`, `tiles/<ID>/` | graphics |
| | `game-map/src/world-real/far-ground.js:15` | `far/ground.json` | graphics |
| | `game-map/src/mapped/explorer.js:47·101·119·129·162` | 기준 주소 하나 | graphics |
| | `game-map/vite.config.js:13-18` | 모든 층에 `.gz` 사본 | graphics |
| | `next.config.mjs:18·59·62`, `src/proxy.ts:19-20` | 지도 경로·보안 정책이 `/game-map`과 같은 출처 | server |
| | `package.json:26·35`, `.vercelignore`, `.agents/team/release.sh:17` | 배포마다 지도 빌드, 300MB 상한 | server |
| 장소·코스 표 | `db/migrations/001_places_and_quests.sql:37`(장소 판본), `016_quest_cms.sql:9·106`(코스 초안, 미션 수량), `036_source_pipeline.sql:12`(원천 판본) | `area_code` 자유 글자, 도시 없음 | server |
| | `src/features/manage-quests/server/candidates.ts:82·91`, `editions.ts:84·91` | 코스와 같은 지역의 장소만 | server |
| | `src/entities/quest/place-maps.ts`, `place-stills.ts`, `course-boards.ts`, `place-stories.ts`(`db/places/build_notes.py`가 생성) | 장소 이름이 열쇠 | product |
| | `game-map/src/mapped/shots.json` | 촬영 지점 232곳 | graphics |
| 원천 파이프라인 | `src/features/manage-sources/datasets.ts:6` | 올리는 파일 1MB 상한 | cms |
| | `datasets.ts:42·64-68·86-91·188-217·282-302`, `cut_bus_stops.py:16`, `collect_shops.py:21` | 광주 데이터셋 목록, 광주 행 거르기, 주소 기본값 | cms·graphics |
| | `src/features/manage-sources/ui/SourceForms.tsx:10·20`, `src/app/admin/(dash)/sources/page.tsx:32` | 광주 안내 문구 | cms |
| 운영 화면 | `src/features/manage-places/ui/PointPicker.tsx:38·42`, `PlaceSummary.tsx:9`, `PlaceForm.tsx:12·89` | 시 지도 그림, 기본 지역 `gyeongan`, 기본 주소 | cms |
| MCP·채팅 | `src/features/quest-mcp/server/chat-engines.ts:23` | 안내 지시문 "경기도 광주시의 실제 장소" | server |
| | `src/features/quest-mcp/server/course-tools.ts:18·54·126` | 코스 찾기 `region`이 광주 지역 9곳 목록, 코스 제목으로 지역을 찾음 | server |
| 화면 문구 | `src/shared/ui/site.ts:4·7`, `course.tsx:57`, `course-facts.ts:39`, `grade.tsx:3`, `finish-card.tsx:61`, `src/app/licenses/page.tsx:10`, `course-picker.tsx:49` | "경기도 광주시", "광주 길잡이" 등급, 출처 | product |
| | `game-map/src/mapped/explorer.js:16-17·105`, `world-real/stop-prints.js:74` | 지도 출처, "광주시 밖", 정류장 표지 글자 | graphics |
| 그 밖 | `game-map/src/mapped/day-time.js:5-7` | 해 높이 계산 위경도 37.41·127.26 | graphics |
| | `src/features/phone-check/map-frames.ts:12` | 휴대폰 점검 표본 장소 | server |
| | `game-map/tools/geography/build_tiles.py:212-267`, `layers.py:152`, `src/mapped/contract.js:80` | 광주대로 특수 처리(경안천만) | graphics |

### DB 증가량

| 서울 장소 | 계산 (13.8KB × 장소 수) | Neon Launch 저장 요금 (GB-월 $0.35) |
| ---: | ---: | ---: |
| 1,000곳 | 13.8MB | $0.005 |
| 3,000곳 | 41.4MB | $0.014 |
| 10,000곳 | 138MB | $0.048 |

- 13.8KB는 광주 콘텐츠 표 3,128KiB ÷ 232곳(빈 페이지 최소치 포함)이다.
- 원천 후보 표(`place_candidates`)는 지우지 않고 원래 행을 행마다 8,000바이트까지 저장한다. 올리는 파일이 1MB까지라 판본 하나가 늘리는 양도 묶여 있다. 늘어나는 바이트는 재지 않았다.
- DB를 키우는 것은 지우지 않는 미션 행이다(한 사람 월 29.7KB). 도시 수와 관계없다.

## 4. 빌드 인프라

### 맥미니에서 돌릴 때

맥미니 M4 Pro, 메모리 24GB, 코어 12개, 디스크 여유 154GiB, 조사 시점 스왑 사용 3.6GB(2026-12-07 측정). 광주 전체 빌드는 556조각, 작업자 2개, 1,333초(고도 조사 366초, 건물 나누기 8초), 작업자 최고 1,196MB였다([조각 빌드의 메모리](../../../../../Git/ProjectGameDev-Hub/LocationQuest/evidence/verification.md#조각-빌드의-메모리--2026-12-06)).

| 서울 | 계산 (780 × 조각당 1.72초 × 밀도 배수 + 고도 조사 513초) | 시간 | 작업자 최고 메모리(조각 크기에 비례한다고 볼 때) |
| --- | --- | ---: | ---: |
| 최소 | 배수 1.0 | 약 31분 | 1.2GB |
| 예상 | 배수 3.26 | 약 82분 | 3.9GB, 상한 3,000MB 넘음 |
| 최대 | 배수 4.79 | 약 116분 | 5.7GB, 상한 넘음 |

- 메모리가 조각 크기에 비례하는지는 재지 않았다. 넘으면 빌드가 멈춘다. 작업자 1개에 상한을 4GB로 올리면 합계 8GB 원칙 안에서 돌고 시간은 두 배(예상 약 2시간 40분)다.
- 건물·상가 JSON을 한 번에 읽는 단계가 광주에서 최대 1,152MB였다. 서울 건물이 광주 넓은 범위 추출본(245,412채)의 약 2.5배라 같은 방식이면 약 2.9GB이고 상가 행 수만큼 더 는다. 서울 전에 NDJSON으로 나눠 읽게 바꾼다.
- 조각마다 OpenStreetMap API(`map?bbox=`)로 받는 지금 방식은 한 번에 노드 50,000개를 넘으면 400으로 거절된다. 서울 도심 조각에서 걸리는지 확인하고, 걸리면 지역 추출본에서 자른다. [OSM API 0.6](https://wiki.openstreetmap.org/wiki/API_v0.6)
- 서울은 동경 127도 서쪽에 걸쳐 Copernicus 고도 N37 E126 타일이 더 필요하다(광주는 N37 E127 하나).

### 클라우드 빌드 머신

| 방법 | 비용 | 시간 | 막는 것 |
| --- | --- | --- | --- |
| 맥미니(권장) | 추가 비용 없음 | 예상 82분, 작업자 1개면 약 2시간 40분 | 다른 세션과 메모리를 나눠 쓴다. 밤이나 배포 잠금이 없을 때 돌린다 |
| AWS EC2 Mac `mac-m4pro.metal`(M4 Pro, 48GB) | 시간당 $1.97(us-east-1, 보조 출처 [Vantage](https://instances.vantage.sh/aws/ec2/mac-m4pro.metal)·[RunsOn](https://go.runs-on.com/instances/ec2/mac-m4pro), AWS 공식 표는 확인 못 함) × 최소 24시간 = 한 번에 최소 $47.28 | 메모리 여유로 작업자 4개 이상: 예상 약 40분(계산) | 24시간 최소 청구([AWS](https://aws.amazon.com/ec2/instance-types/mac/)). ADR-001이 빌드를 맥미니에서 하도록 정해 사용자 지시와 ADR 변경이 필요하다 |
| Linux 클라우드 VM | 조사 안 함 | — | ADR-001이 Linux 호스트를 금지한다. 빌드의 메모리 감시가 macOS 명령(`sysctl vm.swapusage`, `memory_pressure`, `footprint`, `build_tiles.py:582-598`)이라 다시 짜야 한다 |

### 산출물 보관과 백업

- **지금.** 조각 원본이 Git에 들어 있다(`game-map/public` 220MB). 원천은 맥미니 한 벌(`game-map/.terrain-cache` 5.47GiB)이고, 상가 원본은 보관하지 않아 그 판을 다시 받을 수 없다.
- **서울부터.** 지도 산출물은 R2 버킷을 보관소로 쓰고 Git에는 판본 목록(이름·해시·크기)만 남긴다. 판본 3개를 남겨 되돌리기를 그 안에서 한다.
- **원천 두 번째 사본.** R2 비공개 버킷(GB-월 $0.015, 무료 10GB를 지도 버킷과 함께 씀)이나 외장 디스크에 둔다. 광주 5.47GiB + 서울(원천 크기 근거 없음, 받을 때 잰다). 해시는 지금처럼 제작 기록(`game-map/geodata/builds.json`, `tiles.json`)에 남긴다.
- 원천과 빌드 폴더는 보관 도구가 지우는 `log-*`·`runs` 밖에 둔다(2026-12-06 OSM 추출본 237개가 지워진 사고).

## 5. 계획

운영 정지 동안에는 시험 버킷과 로컬에서만 한다. 운영 전환은 운영을 다시 열 때 한다.

| 단계 | 할 일 | 통과 조건 | 담당 |
| --- | --- | --- | --- |
| 0 | 아래 사용자 결정 | 결정 기록 | 사용자·조정자 |
| 1. 지도 전달 구조(광주로 먼저) | 층마다 파일 하나, 판본 목록, 자료 기준 주소 분리, 올리기·정리 스크립트, 캐시 규칙, 보안 정책·CORS. PRD LQ-05·06과 인프라 정본의 "지도 자료는 앱과 같은 Vercel 정적 배포" 문장을 먼저 고친다 | 556조각 훑기 요청 5,352 → 4,700 이하, 전송 30.4MiB 이하, 같은 층 두 번째 요청이 캐시 적중, 응답에 `immutable`, 지도 오류 0건, 앱 배포 50MB 이하 | server·graphics |
| 2. 여러 도시 구조 | 도시·지역 표 마이그레이션, 도시별 격자·조각 목록·먼 땅·동네 이름 경로, 구역 ID 앞에 도시, 장소 이름 열쇠를 장소 ID로, MCP 코스 찾기에 도시, 채팅 지시문 | 광주 화면·API 응답이 바꾸기 전과 같다(응답 비교). 조각 2개짜리 시험 도시가 열리고 광주 조각을 받지 않는다. MCP 코스 목록에 도시가 나온다 | server·product·graphics·cms |
| 3. 서울 표본 빌드(원천을 받은 뒤) | NDJSON 나눠 읽기, OSM 지역 추출본, Copernicus N37 E126. 가장 빽빽한 조각 20개와 보통 조각 20개 | 작업자 최고 3,000MB 이하, 층 최대 3,000,000바이트 이하, 조각당 크기로 2절 표를 다시 계산 | graphics |
| 4. 서울 전체 빌드 | 맥미니, 작업자 1~2개, 배포 잠금 동안 대기 | 실패 조각 0, 스왑 증가 0, 전체 크기가 3단계 추정 ±25% 안 | graphics |
| 5. 서울 판본 측정 | 시험 판본을 R2에 올리고 3D 첫 열기·훑기·코스 하나를 같은 측정 도구로 잰다. 아이폰·갤럭시 실기기 전송·프레임 | 먼 땅 첫 받기 2MiB 이하(광주 1.85MiB), 3D 첫 열기 6MiB 이하, 맥 p95 16.7ms 유지 | graphics·server |
| 6. 운영 뒤 비용 | 첫 달 Vercel 사용량과 R2 요청 수 | 2절 최대값 안 | server |

### 사용자 결정이 필요한 것

| 결정 | 선택지와 영향 |
| --- | --- |
| 지도 자료를 어디에 둘지 | **Vercel 유지:** 추가 계정 없음. 정액 CDN이 적용되면 금액 변화 없음($49·$218·$1,329). 앱 배포가 514~1,207MB라 Pro 1GB에 걸리거나 넘고, 대상 밖 판정이면 3만 명 $306·30만 명 $2,916. **R2 분리(권장):** $29·$138·$1,129. Cloudflare 계정, 도메인, 1단계 코드 변경이 필요하다. PRD LQ-06은 첫 운영을 Vercel·Neon으로 정해 PRD 변경이 함께 필요하다 |
| 도메인 | R2 사용자 도메인은 Cloudflare 무료 영역(네임서버 이전)이 필요하다. 지금은 `vercel.app` 주소뿐이다. 도메인 구입과 이름 |
| 클라우드 빌드 허용 | 허용하면 ADR-001을 바꾸고 한 번에 최소 $47.28(EC2 Mac). 맥미니에서 예상 82분, 작업자 1개로도 약 2시간 40분이라 허용하지 않아도 서울 빌드는 돈다 |
| 서울 범위 | 25개 구 전체(조각 약 780개)인지 일부 구인지. 조각 수·빌드 시간·배포 크기가 범위에 비례한다 |

## 서울에서 새로 필요한 것

1. 지도 자료 공개 저장소(Cloudflare R2 버킷)와 지도 전용 주소, 그 주소를 둘 운영 도메인(Cloudflare 네임서버)
2. 지도 자료 기준 주소를 스크립트 주소와 나누는 코드, 판본 목록, 올리기·정리 스크립트
3. 층마다 파일 하나(`.gz` 사본 없애기)와 그에 맞춘 지도 받기 코드
4. 도시 표·지역 표 DB 변경과 도시별 격자·조각 목록·먼 땅·동네 이름
5. 먼 땅 범위 45km 이상과 건물 상자 줄이기(61만 동이면 5.5MB)
6. 빌드의 건물·상가 NDJSON 나눠 읽기, OSM 지역 추출본, Copernicus N37 E126
7. 원천 자료 두 번째 사본(R2 비공개 버킷이나 외장 디스크)
8. CMS 원천 파일 1MB 상한에 맞춘 서울 파일 나누기(구별) 또는 상한 조정
9. MCP 코스 찾기의 도시 항목과 채팅 지시문, 화면 문구의 도시 이름

## 확인하지 못한 것

- 서울 조각의 실제 크기·밀도와 빌드 메모리 · graphics · 3단계 표본 빌드에서
- GIS건물통합정보 서울 파일의 건물 수와 원천 파일 크기(61만 동은 2020년 건축물 통계) · graphics · 원천을 받을 때
- 서울 상가정보 행 수 · graphics · 원천을 받을 때
- R2에 `Content-Encoding: gzip`으로 올린 객체가 사용자 도메인에서 한 번만 압축된 채 오는지(2022년 이중 압축 사례 보고, 2024-08-21 수정 기록) · server · 1단계 시험 버킷에서 `curl`로
- 이 팀에서 정액 CDN이 켜져 있는지와 지도 자료가 대상인지 · server · Vercel 결제 화면을 열 때
- 원천 후보 표가 1MB 파일 하나로 늘어나는 바이트 · server · 로컬 DB에 한 번 올려서
- 서울 OSM 조각이 노드 50,000개를 넘는지 · graphics · 3단계 표본에서
- 도메인 등록비 · 조정자 · 도메인을 정할 때

## 출처

모두 2026-12-07에 읽었다. 괄호 안은 문서 갱신일이다.

- 저장소: [광주 지도 자료·DB·트래픽 실측](../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/GWANGJU-DATA-TRAFFIC-20261207.md), [호스팅 비용 검토](../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md), [인프라 정본](../../../../../Git/ProjectGameDev-Hub/LocationQuest/INFRASTRUCTURE-MIGRATION-CANON.md), [지형 데이터 정본](../../../../../Git/ProjectGameDev-Hub/LocationQuest/design/TERRAIN-DATA-CANON.md), [ADR-001](../../../../../Git/ProjectGameDev-Hub/LocationQuest/ADR-001-MACOS-NATIVE.md), [검증 기록](../../../../../Git/ProjectGameDev-Hub/LocationQuest/evidence/verification.md)
- Vercel: [한도](https://vercel.com/docs/limits) (2026-09-16), [정액 CDN](https://vercel.com/docs/pricing/flat-rate-cdn) (2026-09-14)
- Cloudflare: [R2 공개 버킷](https://developers.cloudflare.com/r2/buckets/public-buckets/) (2026-12-06), [R2 캐시](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/) (2026-05-07), [압축](https://developers.cloudflare.com/speed/optimization/content/compression/) (2026-11-25), [부분 설정](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) (2026-10-15), [R2 변경 기록](https://developers.cloudflare.com/r2/platform/release-notes/), [R2 요금](https://developers.cloudflare.com/r2/pricing/)
- AWS: [EC2 Mac](https://aws.amazon.com/ec2/instance-types/mac/), [전용 호스트 요금](https://aws.amazon.com/ec2/dedicated-hosts/pricing)(Mac 24시간 최소), 시간당 값은 [Vantage](https://instances.vantage.sh/aws/ec2/mac-m4pro.metal)·[RunsOn](https://go.runs-on.com/instances/ec2/mac-m4pro)
- OpenStreetMap: [API 0.6](https://wiki.openstreetmap.org/wiki/API_v0.6)
- GitHub: [큰 파일](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- 통계: [서울시 지목별 토지현황](https://news.seoul.go.kr/citybuild/archives/29271), [뉴시스 2020-08-01 서울 건축물 61만 동](https://mobile.newsis.com/view/NISX20200801_0001115299), [국토교통부 2025년 건축물 현황(KDI 게시)](https://eiec.kdi.re.kr/policy/materialView.do?num=287574)
