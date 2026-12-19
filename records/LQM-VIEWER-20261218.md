# 레딧에서 받은 PR: LQM 뷰어

[기록](../CANONICAL.md#문서-등급) · 2026-12-18 · [PRD LQ-05](../PRD.md#첫-시험-범위) · [레딧 댓글 기술검토](REDDIT-REVIEW-20261216.md) · [English](../en/records/LQM-VIEWER-20261218.en.md)

레딧에 LocationQuest를 공개한 다음 날, fifteenmania(Magpie Labs)가 이 저장소의 서울 지도로 별도 뷰어를 만들어 공개했다. 이 저장소에 보낸 병합 요청이 아니라 GitLab의 독립 프로젝트다.

| 항목 | 내용 |
| --- | --- |
| 저장소 | [https://gitlab.com/magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (MIT, 커밋 61개, 2026-12-17 15:23 ~ 12-18 04:41) |
| 라이브 | [lqm.magpielabs.co.kr](https://lqm.magpielabs.co.kr/) |
| 입력 | 이 저장소가 만든 서울 지도 조각 156개와 게임 안의 명소 모형 |
| 출처 표시 | 그쪽 README에 [데이터 출처](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/README.md)로 LocationQuest를 밝혔다 |

<img src="lqm-viewer-20261218/live.jpg" alt="LQM 뷰어에서 본 남산과 N서울타워, 주변 시가지" width="860">

2026-12-18에 라이브 사이트를 열어 찍었다. 서울 156개 조각이 경계 없이 한 화면에 이어지고, 그 바깥 지형과 물길이 지평선까지 이어진다.

## 바꾼 것

그쪽 README와 커밋 기록에서 확인한 내용이다. 성능 수치는 [LQM 뷰어 최적화 분석](LQM-ANALYSIS-20261219.md)에 있다.

| 항목 | LocationQuest | LQM 뷰어 |
| --- | --- | --- |
| 그리기 | Three.js | Three.js를 빼고 WebGPU, 안 되면 WebGL2 |
| 지도 파일 | 조각마다 JSON을 받아 브라우저에서 메시를 만든다 | 빌드 때 메시를 구워 팩 파일 하나에 담고 HTTP Range로 필요한 부분만 받는다 |
| 조각 관리 | 구역 단위로 연다 | 화면과 그 바깥 테두리의 조각을 상주시키고 오래 안 쓴 것부터 내린다(최대 190개) |
| 먼 풍경 | 구역 밖은 비거나 합성 능선 | 공개 고도 자료와 OpenStreetMap 물길·토지피복으로 66 × 70km를 채운다 |
| 외벽 | 브라우저에서 그림 | 우리 외벽 무늬와 색 규칙을 옮겨 빌드 때 텍스처로 굽고, 창은 셰이더가 배치 |
| 다리 | 고가도로를 지면에 그림 | 다리가 이어진 도로에 내려앉게 했다는 커밋이 있다 |
| 명소 | 게임 안에서 생성 | [패치](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/tools/landmarks/game.patch)로 우리 게임에서 메시를 뽑아 옮겼다 |
| 빛 | 하루 시간대 | 시간 흐름 막대, 야간 창 불빛, 주변 차폐를 구워 넣음 |

## GitHub로 가져올 수 있는가

- GitHub의 포크 버튼은 GitHub 저장소에만 쓸 수 있다. GitLab 저장소는 새 GitHub 저장소를 만든 뒤 `git clone --mirror`로 받아 올리거나, GitHub의 가져오기(Import repository)로 옮긴다. 커밋 기록과 작성자는 그대로 남는다.
- MIT라 복제와 수정이 허용된다. LICENSE와 저작권 표기(© 2026 fifteenmania)를 그대로 둔다.
- 저장소에는 코드만 있다. 지도 팩(`seoul.<hash>.lqm`)과 먼 풍경 파일은 그쪽 R2 저장소에서 내려받으므로 저장소에 없다. 가져온 쪽은 우리 지도 조각으로 직접 구워야 한다.
- 그대로 배포하면 지도 파일을 그쪽 주소(lqm-maps.magpielabs.co.kr)에서 받는다. 그 트래픽은 그쪽 비용이므로 우리 R2로 바꿔야 한다.

## GitHub로 옮기는 계획

2026-12-18 사용자 결정: lqm-viewer를 커밋까지 모두 옮겨 독립된 GitHub 저장소로 만들고, README에 출처를 반드시 밝힌다.

1. **저장소.** GitHub에 `gelb2/lqm-viewer`를 공개 저장소로 새로 만든다. 포크 관계가 없는 독립 저장소다.
2. **기록 옮기기.** `git clone --mirror https://gitlab.com/magpielabs-group/lqm-viewer.git`로 받아 새 저장소에 `git push --mirror`한다. 커밋 61개와 작성자, 시각을 고치지 않는다. 옮긴 뒤 GitLab과 GitHub의 마지막 커밋 해시가 같은지 확인한다.
3. **README 맨 위.** 원래 README 위에 아래 문단을 한국어와 영어로 더하는 커밋 하나만 얹는다. LICENSE와 저작권 표기(© 2026 fifteenmania)는 그대로 둔다.

   > 출처: [magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (fifteenmania, Magpie Labs, MIT)
   >
   > 이 레포는 reddit의 누군가가 최적화를 한 버전이다. 오리지날 소스코드의 변경은 그쪽으로 가서 보는 것을 권장한다. 나는 추가 최적화를 위해 그대로 가져왔다.

   > Source: [magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (fifteenmania, Magpie Labs, MIT)
   >
   > This repository is a version optimized by someone on Reddit. For changes to the original source code, please see that repository. I brought it over as is for further optimization.

4. **지도 주소.** 원래 코드는 지도 파일을 그쪽 R2 주소에서 받는다. 우리 R2로 바꾸는 일은 3의 커밋에 넣지 않고, 다음 분석 단계에서 따로 커밋한다.
5. **연결.** LocationQuest README의 "레딧에서 받은 PR" 단락에 새 저장소 링크를 더한다.

### 옮긴 결과 (2026-12-19)

[gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer)를 공개 저장소로 만들고 `master`의 커밋 87개를 그대로 옮겼다. 옮긴 직후 마지막 커밋은 GitLab과 GitHub 모두 `4a44bf3f`였다. 그 위에 README 맨 위의 출처 문단 커밋 `d51198b5` 하나를 얹었다. 문단 첫 줄은 "원본은 깃랩에 있으며, 이 유저가 내 프로젝트를 최적화했다."이다. 지도 파일 주소는 원본 그대로라 배포하지 않았다.

## 분석 계획

결과는 [LQM 뷰어 최적화 분석](LQM-ANALYSIS-20261219.md)에 있다.

1. **코드 읽기.** 지도 팩 형식([make_lqm.py](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/make_lqm.py), [pack.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/pack.js)), 조각 상주 규칙([state.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/state.js)), 그리기([viewer.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/viewer.js), [backend.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/backend.js))를 읽고, 우리 지도 코드에서 무엇을 가져가 어떻게 바꿨는지 표로 정리한다.
2. **빌드 재현.** 이 맥의 `game-map/public/cities/seoul/tiles`(조각 158개 파일)로 `make_lqm.py`와 `make_basemap.py`를 돌려 같은 팩이 나오는지 본다. 먼 풍경 자료를 처음 받을 때만 네트워크가 필요하다.
3. **같은 화면 비교.** 남산, 광화문, 경안천이 아닌 서울 구역 세 곳에서 우리 운영 지도와 LQM 뷰어를 같은 구도로 찍어 나란히 놓는다.
4. **측정.** 첫 화면까지 받는 양과 시간, 휴대폰 크기 화면의 프레임, GPU 메모리를 같은 기기에서 잰다. 2026-12-18 데스크톱 첫 화면은 응답 헤더 기준 약 30MB였다.
5. **가져올 것 결정.** 구운 메시 팩과 Range 로딩, 먼 풍경, 다리가 도로에 내려앉는 처리를 우선 후보로 본다. 고가도로는 [기술검토](REDDIT-REVIEW-20261216.md)의 FableFlight 계산과 함께 비교한다.

1~4는 코드와 화면을 읽고 재는 일이라 LocationQuest 저장소를 고치지 않는다. 5에서 고르는 것만 브랜치로 옮긴다.
