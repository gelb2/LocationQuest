# 운영 CMS 정본에서 옮긴 날짜 기록

[기록](../CANONICAL.md#문서-등급) · 2026-12-07 · [PRD LQ-07](../PRD.md#첫-시험-범위) · [운영 CMS·계정·웹 보안 정본](../OPERATOR-SECURITY-CANON.md)

위생 2차(2026-12-07)에서 정본에는 지금 규칙만 남기고, 정본 본문에 있던 날짜별 경과를 이 기록으로 옮겼다. 지금 규칙은 [정본](../OPERATOR-SECURITY-CANON.md)을 따른다.

- 2026-12-07 위생 작업에서 쓰지 않던 인증 앱 양식 컴포넌트 `OperatorCodeForm`·`EnrollmentForm`을 지웠다(PR #450·#451). 인증 앱을 다시 켜면 그 전 커밋의 `src/features/operator-accounts/ui/`에서 되살린다.
- 2026-12-06부터 OpenID Connect 운영 로그인(`LOCATIONQUEST_OPERATOR_OIDC_ACR`)을 쓰지 않는다.
- 2026-12-06부터 Candidate처럼 아이디·비밀번호만으로 운영 로그인을 한다(인증 앱 단계 제거).
- 2026-12-06 운영 DB의 `op-e0ec472a`(장소 관리자·퀘스트 게시자)는 055가 옮긴 비밀번호 없는 계정이고, 코스 등록 명령이 이 계정을 등록 계정으로 골랐다.
- 운영 DB에 055를 적용한 날은 2026-12-06이다.
- 2026-12-06 graphics가 게임 지도의 `<style>` 요소를 `style.css`로 옮긴 뒤 지도 정책에서 `style-src 'unsafe-inline'`을 뺐다.
- 2026-12-06 위치·카메라를 허용한 Chrome으로 로컬 앱을 열어 참가자 화면마다 카메라와 위치 호출을 셌다(정본의 `참가자 화면의 카메라·위치` 표). 그때는 모든 참가자 화면의 문서 정책이 카메라와 위치를 허용했다.
- 2026-12-06 product가 미션·휴대폰 점검 화면으로 가는 링크와 이동을 문서를 새로 여는 이동으로 바꿔 배포한 뒤, server가 응답 헤더에서 두 경로만 `camera=(self)`로 두고 나머지 참가자 화면을 `camera=()`로 바꿨다.
- 2026-12-06부터 Vercel이 관리하는 Neon 통합이 DB 소유자 자격을 Vercel production 변수 `LQ_NEON_*`에 둔다(사용자 결정).
