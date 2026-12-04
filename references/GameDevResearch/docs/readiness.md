# 연구·시제품 준비 점검

2026-11-09. 웹 제작 경로의 준비 점검이다. 참고작 품질·네이티브 지원 완료를 뜻하지 않는다.

## 확인 결과

- GitHub `gelb2/ProjectGameDev-Research` 생성. API에서 PRIVATE 확인.
- Candidate ZIP CRC 통과. 추출 28개 파일 UTF-8 읽기·ZIP 바이트 일치, 기존 manifest 27개 해시 일치, JSON·Python 구문·CSV·HTML 읽기 통과. 원본 보존.
- 기존 연구와 합쳐 57개 파일을 복사했다. `research/import-manifest.json`과 `npm run verify:research`로 해시·읽기를 다시 검사했다.
- Blender 5.2.0 LTS에서 자체 어선 생성·GLB 출력 성공. 93,964 bytes, 25 meshes, 6 materials. 외부 모델·게임 자산 사용 없음.
- Three.js 0.187.0, Vite 8.3.6, TypeScript 7.0.2, Node 22.19.0에서 타입 검사·4개 동작 검사·프로덕션 빌드 통과. npm 설치 시 취약점 보고 0건.
- Chromium 156, 1280×720에서 GLB 로드·렌더·자동항해·정지·초기화·수동 모드 전환 확인. 수집한 page-error 0건. 실제 화면 확인. 키보드 계산은 단위 검사 통과, 실제 키 입력 시나리오는 미실행.
- Vite 연구 원문 절대 경로 `/@fs/…` 요청은 403. 일반 연구 경로는 SPA 시작 HTML만 반환. dist 내부 자료 이름·키 표식 없음. 시제품 폴더만 제공.
- 연구 스킬 형식 검사 통과. 시스템 Python에 PyYAML이 없어 `uv run --with pyyaml`의 격리 환경에서 검사.

## 시작 방법

원문 읽기·새 분석·TODO·Blender 제작·Three.js 장면 제작과 빌드가 가능하다. README의 `npm run setup`, `npm run check`, `npm run build`, `npm run dev`를 사용한다.

Blender 재생성: `/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python tools/build_boat.py`. 연구 저장소에서 실행하며 `.local/boat.blend`와 시제품 GLB를 만든다.

## 제한

현재는 작은 배·기초 수면·부두·바위를 둔 장면이다. 참고작의 수면 반사·거품·항적, 환경 밀도, 카메라, 조명·후처리, 인물·새 움직임은 후속 제작이다. 참고작 수준에 도달했다고 평가하지 않는다.

모바일 실기기·터치 조타·지속 성능·메모리·네이티브 C++ 실행판은 미검증 또는 미구현이다. JS 번들 약 644 KB(압축 약 161 KB)의 Vite 경고가 있어 성능 단계에서 검토한다.

Candidate 비교 실험은 미실행이다. 과거 분석 스크립트의 완전한 재실행에는 ZIP에 없는 원본 세션 JSONL이 필요하다. 스크립트가 보존 자료를 덮어쓸 수 있으므로 원본 폴더에서 직접 실행하지 않는다. 이 제한은 새 그래픽 시제품 제작을 막지 않는다.

private 설정은 열람 범위를 제한한다. 작업 오류를 자동 차단하지는 않는다. 별도 경로·Git·명시적 파일 지정·원문 해시·웹 루트 제한을 함께 사용한다. 로컬 훅을 설치했으며 서버 branch protection 설정을 주장하지 않는다.

## 기존 게임 보존

전후 HeavyMach·MachDefense·Unity 기본 checkout의 HEAD·브랜치·status·tracked diff 해시가 같았다. HeavyMach 배포 worktree도 같았다. 허브 기본 checkout의 HEAD·브랜치·tracked diff 해시는 같고 연구 폴더만 untracked로 추가됐다.

MachDefense의 별도 `save-transfer` worktree는 동시 작업 중 변경이 관측됐다. 연구에서 그 경로에 쓰거나 복구하지 않았다. 모든 동시 작업 폴더가 전후 같다고 주장하지 않는다. 게임 문서·원본·기존 변경을 이동하거나 삭제하지 않았다.

허브 등록은 별도 worktree에서 연구 연결과 안내만 추가한다. 기본 checkout의 미커밋 수정과 기존 게임 gitlink를 stage하지 않는다.

## 검사 근거

요약은 `docs/evidence/readiness-20261109.json`. 상세 로컬 근거는 `.local/runtime.json`, `.local/controls.json`, `.local/runtime-screen.png`, `.local/preservation.json`이다. 실제 캡처와 로그는 기본 Git 추적에서 제외했다.
