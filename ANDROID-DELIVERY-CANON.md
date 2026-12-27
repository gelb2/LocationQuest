# Android 배포 후보와 App Links

[정본](CANONICAL.md#문서-등급) · [PRD LQ-06](PRD.md#첫-시험-범위)

[PRD의 LQ-06](PRD.md#첫-시험-범위)을 따른다. Android 후보는 Trusted Web Activity로 LocationQuest 웹을 연다. 미션과 사진·보상은 웹에 연결된 서버가 관리한다. [Chrome TWA 안내](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide/)

## 서명과 도메인 대조

1. Android Gradle 모듈에서 지정한 HTTPS 게임 주소와 패키지 이름으로 앱을 만든다. 시험 서명은 Android 개발 서명을 사용한다. 배포 서명은 배포 환경에서 관리한다.
2. 서명한 APK를 검사해 패키지 이름, 앱의 HTTPS 대상과 App Links 선언, 서명 지문을 맞춘다. 검사에 통과한 파일로 사이트의 `/.well-known/assetlinks.json`을 준비한다. 사이트에는 같은 출처에서 HTTPS 200과 JSON으로 제공한다. [Android App Links 검증](https://developer.android.com/training/app-links/verify-applinks)
3. Google Play의 앱 서명이 별도로 사용되면 Play에서 내려받은 설치 APK나 Play Console에 표시된 배포 인증서로 대조한다. 업로드용 키와 배포된 앱의 키가 다르면 업로드용 지문을 사이트에 등록하지 않는다.
4. 갤럭시에 배포판을 설치하고 운영 도메인이 `verified`로 나오는지 검사한다. 아이콘과 웹 링크에서 게임이 열리는지, 수락과 재진입, 시험 세션 종료를 확인한다. 공개 도메인을 넣지 않은 서명 시험은 디지털 연결 파일 생성까지 검증한다.

## 로컬 후보 빌드

이미 설치한 Gradle 8.13과 Android SDK 36을 사용한다. 앱 이름과 기본 패키지는 [앱 이름](AGENTS.md#앱-이름)을 따른다. 기본 주소는 공개 배포용으로 연결되지 않은 `locationquest-preview.example`이다. 실제 주소는 Gradle `locationQuestOrigin`, 패키지는 `locationQuestApplicationId`에 지정한다.

```sh
gradle -p android :app:assembleDebug
node scripts/prepare-android-app-links.mjs android/app/build/outputs/apk/debug/app-debug.apk \
  studio.sass.argos.seoulbreach https://locationquest-preview.example build/android-app-links/assetlinks.json
```

도구는 `ANDROID_HOME`의 최신 Android Build Tools 경로에서 APK 검사 도구를 찾는다. 필요하면 `LOCATIONQUEST_ANDROID_BUILD_TOOLS`로 버전 경로를 지정한다. 이 명령은 공개 지문이 들어 있는 파일을 생성한다. 계정·모델 키·개인 서명 키는 검사 결과에 포함하지 않는다.

## 검증 기록

Gradle 8.13, Android SDK 36, Android Browser Helper 2.8.0으로 시험 서명 APK를 빌드했다. 앱의 등록 대상과 APK 서명 지문으로 Digital Asset Links 파일을 생성했다. 다른 패키지나 HTTPS 도메인 입력은 파일 생성 전에 거절했다. Galaxy SM-S731N에서 시험 앱의 런처가 Chrome CustomTabActivity로 전환했다. 예약 도메인은 `none`으로 표시됐으며 공개 HTTPS 사이트의 App Links 검증은 별도다. 시험 앱은 검사 후 기기에서 제거했다.

시험 APK SHA-256은 `bc107d1d9c46a43a7d2a4c282ada77eb26c20429c097052b012e6539f9c397dd`다. 운영 도메인과 서명 시험에서는 그 배포 APK의 해시와 기기 검증 결과를 다시 기록한다.

별도 공개 HTTPS 정적 시험에서 갤럭시의 App Links가 `verified`로 표시됐고, 외부 링크 열기 요청이 시험 APK의 런처로 전달됐다. 처음 조회한 링크 처리 후보와 실제 열기 결과를 구분했다. 실제 열기 시험의 APK SHA-256은 `559df86fe42c5ff8488c88c6df37d0ba1bff5f7aaaaa253c5ab0938daef2fe41`이다. 시험 앱과 정적 시험 사이트를 제거했다. 출시에는 실제 운영 주소와 배포 서명으로 같은 검사를 적용한다.
