# LocationQuest 3D 광고판 송출과 노출 시험

[기록](../CANONICAL.md#문서-등급) · 2026-12-10 · [LocationQuest PRD](../PRD.md) · [광고판 수익화 조사](BILLBOARD-ADS-RESEARCH-20261210.md)

1. 교차 출처 허용 헤더를 받은 이미지와 OpenRTB Native 1.2의 이미지·제목을 WebGL 광고판에 표시했다.
2. Google 공개 VAST의 640×360 동영상은 끝까지 재생하고 시작·1/4·완료를 로컬 기록기에 1건씩 남겼다. IAB 공개 샘플의 동영상은 CORS에 막혔다.
3. 교차 출처 iframe은 문서 읽기, 캔버스 복사, WebGL 업로드에서 각각 오류가 났다. CSS3D로 겹친 iframe은 앞쪽 건물 위에 그대로 보였다.
4. 정면 광고판은 시야 조건을 채운 뒤 1건을 보냈다. Chrome이 문서를 숨기자 누적 시간이 0ms로 돌아갔고, 같은 문서를 복원한 뒤 다시 시간을 쟀다.
5. 390×844 단독 장면에서 광고판 0·3·10개의 프레임 간격 p95는 16.7·16.8·16.7ms였다. 업체 승인, 유효 노출과 정산 대조는 계정 연결 뒤에 확인한다.

## 소재 송출과 추적

시험은 2026-12-10 13:50 KST, Apple M4 Pro의 설치된 Google Chrome 159.0.8154.58을 헤드리스로 실행했다. 두 루프백 출처에서 동일 이미지를 다른 응답 헤더로 제공했다. Three.js r187과 WebGL 2.0을 썼다. PRD LQ-05와 지도 정본을 검토했다. 광고판 송출은 배포에서 제외하는 독립 시험이므로 제품 요구와 렌더링 규칙은 유지한다. [실행 방법](../research/billboard-ad-poc/README.md) · [전체 측정값과 오류](../research/billboard-ad-poc/evidence/results.json)

| 입력 | 결과 | 근거 |
| --- | --- | --- |
| CORS 허용 이미지 | 서로 다른 포트에서 512×256 이미지를 받았다. 4:1 메쉬 텍스처 업로드 1회, WebGL 오류 0건. 표본 픽셀 두 곳이 기본 소재 색에서 원본 색으로 바뀌었다. | [이미지 광고판](../research/billboard-ad-poc/evidence/image-open.png) |
| CORS 헤더 없는 이미지 | 교차 출처 모드에서는 이미지 디코딩에 실패했다. 일반 이미지 요소로 읽은 뒤 WebGL에 직접 넣는 시도도 실패했다. 표본 픽셀 두 곳이 기본 소재와 일치했다. | [기본 소재](../research/billboard-ad-poc/evidence/image-fallback.png) |
| OpenRTB Native 1.2 | 규격 6.1의 자산 ID·제목·본문을 쓰고 이미지 주소와 추적 주소를 로컬 값으로 바꿨다. 2:1 광고판에 이미지와 제목을 그렸다. 이미지 방식의 일반 노출과 시야 노출을 아래 시점에 받았다. JavaScript 방식 추적은 호출 0건이었다. | [네이티브 광고판](../research/billboard-ad-poc/evidence/native.png) · [규격 6.1](https://www.iab.com/wp-content/uploads/2018/03/OpenRTB-Native-Ads-Specification-Final-1.2.pdf#page=28) |

CORS는 다른 출처의 자원을 브라우저가 읽도록 서버가 허용하는 규칙이다. 허용 헤더가 없는 이미지에서 Chrome은 아래 오류를 냈다.

```text
EncodingError: The source image cannot be decoded.
SecurityError: Failed to execute 'texImage2D' on 'WebGL2RenderingContext': The image element contains cross-origin data, and may not be loaded.
```

네이티브 요청의 시간은 페이지를 연 뒤 브라우저에서 잰 값이다. `imptrackers`는 구형 일반 노출 주소 배열이다. `eventtrackers`는 이벤트 종류와 전달 방법을 지정한다. 시험은 이미지 방식인 `method=1`을 읽어 주소를 로컬 기록기로 보냈다. [Native 1.2 규격 5.1, 5.8, 7.6, 7.7](https://www.iab.com/wp-content/uploads/2018/03/OpenRTB-Native-Ads-Specification-Final-1.2.pdf)

| 사건 | 페이지 경과 | 로컬 기록 |
| --- | ---: | ---: |
| 텍스처를 올린 첫 렌더 호출 종료 | 142.40ms | — |
| `imptrackers` 일반 노출 | 142.50ms | 1건 |
| `eventtrackers` 일반 노출 (`event=1`) | 142.60ms | 1건 |
| `eventtrackers` 시야 노출 (`event=2`) | 1145.60ms | 1건 |

### 공개 VAST

Google IMA의 Single Inline Linear 태그는 VAST 3.0과 640×360 MP4를 반환했다. 샘플 태그는 시험 서버가 실행 중에 받고, 동영상 주소는 Chrome이 직접 열었다. 브라우저가 받은 미디어 범위 응답은 HTTP 206이었다. `VideoTexture`의 WebGL 프레임 업로드 300회에서 오류는 0건이었다. 추적기는 원본 주소의 호스트를 기록하고 로컬 요청으로 받았다. [Google IMA 시험 태그](https://developers.google.com/interactive-media-ads/docs/sdks/html5/client-side/tags#single-inline-linear) · [측정 원본](../research/billboard-ad-poc/evidence/results.json)

| 사건 | 동영상 재생 위치 | 로컬 수신 |
| --- | ---: | ---: |
| 첫 프레임과 시작 (`start`) | 0.015초 | 시작 1건, 일반 노출 1건 |
| 첫 1/4 (`firstQuartile`, 기준 2.502초) | 2.516초 | 1건 |
| 완료 (`complete`) | 10.008초 | 1건 |

IAB VAST 4.2 이벤트 시험 태그는 HTTP 200으로 받았다. Chrome은 연결된 S3 영상에 CORS 허용 헤더가 없다고 기록했다. 첫 프레임을 읽지 못해 기본 소재를 표시했고 재생 추적은 0건이었다. [IAB 공개 샘플](https://github.com/InteractiveAdvertisingBureau/VAST_Samples/blob/master/VAST%204.2%20Samples/Event_Tracking-test.xml)

```text
Access to video at 'https://iab-publicfiles.s3.amazonaws.com/vast/VAST-4.0-Short-Intro-low-resolution.mp4' from origin 'http://127.0.0.1:57617' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
Error: MediaError 4:
Failed to load resource: net::ERR_FAILED
```

## 교차 출처 iframe과 건물 가림

동일 카메라에서 건물은 z=1, iframe은 z=0.05, WebGL 광고판은 z=0에 놓았다. 레이캐스트는 WebGL 광고판이 전부 가려졌다고 판정했다. CSS3DRenderer는 HTML의 3D 위치를 맞췄지만 건물의 깊이 정보를 사용하지 않았다. CSS3D를 켠 캡처 중앙은 분홍색 RGBA 209·57·126·255였다. CSS3D를 숨긴 뒤에는 같은 픽셀이 건물의 회청색 RGBA 150·169·182·255였다. [CSS3D를 켠 화면](../research/billboard-ad-poc/evidence/iframe-css3d.png) · [WebGL 건물만 보이는 화면](../research/billboard-ad-poc/evidence/iframe-webgl.png)

```text
SecurityError: Failed to read a named property 'document' from 'Window': Blocked a frame with origin "http://127.0.0.1:57617" from accessing a cross-origin frame.
TypeError: Failed to execute 'drawImage' on 'CanvasRenderingContext2D': The provided value is not of type '(CSSImageValue or HTMLCanvasElement or HTMLImageElement or HTMLVideoElement or ImageBitmap or OffscreenCanvas or SVGImageElement or VideoFrame)'.
TypeError: Failed to execute 'texImage2D' on 'WebGL2RenderingContext': Overload resolution failed.
```

## 시야 노출

IAB·MRC 기준은 보이는 광고 면적이 광고의 50% 이상이고 화면의 1.5% 이상일 때 정지 광고 1초, 동영상 재생 2초를 연속으로 센다. 각 축 기준 55° 이내는 지침 권고값이다. 시험은 광고판을 16×8 격자로 나누고 각 칸의 중심에서 건물에 먼저 닿는지 확인했다. 살아남은 칸의 투영 면적을 합했다. 각도는 메쉬 정면과 카메라 사이 한 각으로 근사했다. 격자와 각도는 실제 지도에서 깊이 기준과 대조할 항목이다. [IAB·MRC 인게임 광고 측정 3.2절](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf#page=16) · [판정 코드](../research/billboard-ad-poc/viewability.mjs)

| 장면 | 보인 광고 면적 | 화면 점유율 | 각도 |
| --- | ---: | ---: | ---: |
| 정면 | 100% | 10.54% | 0° |
| 건물 완전 가림 | 0% | 0% | 0° |
| 건물 일부 가림 | 50.00% | 5.27% | 0° |
| 화면 오른쪽에 걸침 | 43.75% | 4.61% | 10.85° |
| 크기 35% | 100% | 1.29% | 0° |
| 비스듬한 광고판 | 100% | 4.55% | 65° |

65°에서 1.15초 넘게 기다렸을 때 시야 노출은 0건이었다. 정면에서 316.6ms를 센 뒤 같은 탭에서 다른 페이지로 이동하자 브라우저가 실제 숨김 이벤트를 보냈고 기록은 0ms로 돌아갔다. 숨김 중 1.25초 대기에서는 0건이었다. 뒤로 가기 캐시에서 같은 광고판을 복원하자 1016.7ms 후 1건을 보냈다. 1.1초를 더 기다려도 총 1건이었다. Google VAST는 재생 시간 2012.29ms를 연속으로 채워 로컬 시야 노출 1건을 남겼다. [브라우저 기록](../research/billboard-ad-poc/evidence/results.json)

## 단독 장면 성능

Apple M4 Pro의 ANGLE Metal 렌더러, 390×844 CSS px와 픽셀 배율 1, 움직이는 카메라와 불투명 건물 1개를 사용했다. 각 조건에서 준비 45프레임 뒤 180프레임을 측정했다. 프레임 간격 p95는 표본의 95%가 그 값 이하인 구간이다. 드로우콜은 CPU가 GPU에 그리기를 요청한 횟수다. CPU 렌더 호출 시간은 GPU 완료를 기다리는 시간과 별개다. 성능 구간은 정적 텍스처만 사용하고 시야 계산과 동영상 디코딩을 제외했다. [측정 코드](../research/billboard-ad-poc/measure.mjs) · [측정 원본](../research/billboard-ad-poc/evidence/results.json)

| 광고판 | 프레임 간격 p95 | CPU 렌더 p95 | 드로우콜 | 전체 텍스처 수 | 광고판 텍스처 메모리 추정 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0개 | 16.7ms | 0.1ms | 1회 | 1장 | 0MiB |
| 3개 | 16.8ms | 0.1ms | 4회 | 4장 | 1.5MiB |
| 10개 | 16.7ms | 0.1ms | 11회 | 11장 | 5MiB |

메모리는 광고판마다 밉맵 없이 512×256 RGBA8 텍스처 1장에 4바이트/픽셀을 곱했다. Three.js에서 전체 텍스처 수를 읽고 광고판 외 기본 텍스처 1장을 추정치에서 뺐다. 지도 에셋, 드라이버 할당량과 동영상 버퍼는 운영 지도에서 별도로 잰다.

## LocationQuest 지도에 넣을 파일

| 파일 | 적용할 변경 |
| --- | --- |
| [지도의 3D 장면](../game-map/src/world-real/map.js) | 공급 소재를 받는 모듈을 장면 수명과 연결한다. `world.scene`에 광고판을 추가하고 `world.film.render`를 그린 뒤 시야를 잰다. 영상과 텍스처는 기존 장면 종료 처리를 따라 해제한다. |
| [건물 외벽](../game-map/src/world-real/buildings.js) · [지도의 화면 합성](../game-map/src/world-real/film.js) | 건물별 광고판 좌표와 회전을 넣는다. 타일 합치기와 그림자·반사·깊이 패스에서 광고판과 가림 물체가 맞물리는지 확인한다. |
| [지도 응답 정책](../next.config.mjs) | 승인한 출처를 실제 요청에 필요한 `connect-src`, `img-src`, `media-src`에 한정해 연다. 업체 SDK와 사람 확인 창을 쓰는 구성에만 공급자 출처의 `script-src`, `frame-src`를 검토한다. |

## 시험 종료

Chrome 연결 전 중단 시험에서 종료가 30초 넘게 걸렸다. 브라우저 PID를 얻은 때부터 중단 신호로 종료를 시작하도록 고쳤다. 정상 실행과 시작 직후 SIGTERM 재시험 모두 서버·Chrome의 기록한 PID가 남지 않았다. [종료 기록](../research/billboard-ad-poc/evidence/shutdown.json)

## 업체 계정 연결 뒤 확인

메타모아 공개 문서의 `GET /ads/v1/serve`와 `POST /ads/v1/events` 형식을 어댑터의 전송 인터페이스에 적었다. 요청은 공간·게시 키·자리·선택 브라우저 ID를 받으며, 응답은 광고가 없을 때 `ad: null`을 돌려준다. 이벤트 형식은 `imp`, `time`, `click`과 집계 결과 `accepted`, `excluded`를 담는다. 실제 송수신은 업체 승인 뒤 붙인다. 공개 SDK의 모델·건물·캐릭터는 공급자 장면 배치 흐름을 따르므로 평면 텍스처를 상품으로 쓸 수 있는지 따로 승인받아야 한다. [메타모아 API](https://metamoa.com/ads/llms.txt) · [연결 인터페이스](../research/billboard-ad-poc/adapters.mjs)

- 메타모아 계정과 등록 도메인에서 자리 활성화, 승인 캠페인 송출, 소재 CORS, 발급 토큰, 사람 확인 창을 시험한다.
- 같은 광고의 재표시·탭 전환·가림에서 SDK 집계, 무효 트래픽 제외, 운영 리포트의 노출과 지급 명세를 대조한다.
- 다른 공급자는 맞춤 WebGL 재생과 네이티브 자산 배치를 승인한 뒤 추적 신호와 정산 단위를 확인한다. 실제 LocationQuest 지도와 휴대전화에서는 가림 오차와 프레임 비용을 다시 잰다.
