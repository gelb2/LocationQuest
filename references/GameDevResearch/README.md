# GameDev Research

외부 웹게임 연구와 독립 시제품을 관리하는 private 저장소다. 기존 게임의 코드·자산·문서를 가져오거나 변경하지 않는다.

- `research/candidate-ai-20261027/`: Candidate 원문·근거. 게시 금지. 모델 비교 실험 미실행.
- `research/external-webgames-20261108/`: 외부 항해 데모·제작 경로 비교. 과거 관측 문서는 날짜를 유지했다.
- `research/import-manifest.json`: 복사한 원본 파일의 SHA-256. 원본 경로가 없어도 이 저장소 안에서 무결성 검사가 가능하다.
- `prototypes/harbor-scene/`: Blender에서 생성한 자체 어선을 불러오는 Three.js 준비용 장면. 게임 자산·외부 모델 사용 없음.
- `docs/readiness.md`: 준비 결과와 제한.
- `docs/boat-reproduction-plan.md`: 우선 제작할 어선 한 척의 텍스처·코드·동작·비교·localhost 실행 계획.
- `docs/autonomous-graphics-plan.md`: 참고작 수준의 제작 계획과 C++ native/web 적용 범위.
- `research/analysis/open-crab-graphics-20261109.md`: 메시·셰이더·텍스처·리깅·메모리 조사와 실행 수치.
- `.agents/skills/build-graphics-prototype/`: 연구 전용 제작·시각 검수 스킬.

Node 22.19.0, npm, Python 3가 필요하다. 커밋 검사에는 gitleaks를 사용한다.

```sh
git config core.hooksPath .githooks
npm run setup
npm run check
npm run build
npm run dev
```

개발 주소는 `http://127.0.0.1:43872`다. 포트 사용 중이면 실패하며 다른 프로세스를 종료하지 않는다. Vite는 시제품 폴더만 제공한다. 연구 원문을 웹 루트나 빌드에 포함하지 않는다.

시제품에서 자동항해·정지/재개·초기화와 키보드 조타를 시험할 수 있다. 완성 게임·모바일 품질·성능 검증 결과가 아니다. Candidate 실험은 이 장면 검사와 무관하며 실행하지 않았다.

작업은 develop에서 `feat/*`로 분기해 진행한다. main에는 develop만 병합한다. GitHub private 여부와 로컬 hook은 별개이며 서버의 강제 보호를 보장하지 않는다.

- [Sakura Crossing 소스 분석](research/analysis/sakura-crossing-20261114.md) — 공통 부품·미술 설정·화면 검사와 어선 적용 순서.
