# 서울 자치구 소식 Cloud Run Job

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · [자치구 소식 운영 규칙](../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)

서울 리전(`asia-northeast3`)에서 기존 수집기를 Node 22로 실행한다. 전체 수집은 목록 원천 42곳과 공공 피드 12개를 읽는다. 미국 IP에서 막힌 `gangdong-gu`와 `seongdong-fac`도 전체 수집에 포함된다. 두 곳의 응답은 배포 후 아래 시험 실행으로 확인한다. [원천 설정](../../src/features/manage-sources/districts/sources.json) · [Cloud Run 발신 IP](https://docs.cloud.google.com/run/docs/configuring/static-outbound-ip)

## 배포

1. Google Cloud에서 결제를 연결하고 Cloud Run, Artifact Registry, Secret Manager API를 사용 설정한다. 서울 리전에 Docker 저장소 `locationquest`를 준비한다. 다른 저장소 이름은 `GCP_ARTIFACT_REPO`로 지정한다.
2. `GEMINI_API_KEY`, `LQ_R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`를 프로젝트의 Secret Manager에 같은 이름으로 등록한다. Job 서비스 계정에 각 시크릿의 `roles/secretmanager.secretAccessor`를 준다. R2 키에는 비공개 상태 버킷과 공개 화면 버킷의 읽기·쓰기 권한이 필요하다. [Cloud Run Job 시크릿](https://docs.cloud.google.com/run/docs/configuring/jobs/secrets)
3. Docker Buildx와 `gcloud`를 준비한다. Artifact Registry에 이미지를 올리고 Cloud Run Job을 만들거나 갱신할 권한, 지정 서비스 계정을 사용할 권한으로 로그인한다. `gcloud auth configure-docker asia-northeast3-docker.pkg.dev`로 Docker 인증을 설정한다.

```sh
export GCP_PROJECT=your-project
export GCP_SERVICE_ACCOUNT="districts@${GCP_PROJECT}.iam.gserviceaccount.com"

./scripts/districts-cloudrun/deploy.sh --dry-run
./scripts/districts-cloudrun/deploy.sh
```

`--dry-run`은 명령만 출력한다. 실제 배포는 이미지를 빌드·푸시하고 `seoul-districts-daily` Job을 만들거나 갱신한다. Job은 1 vCPU, 1 GiB, 태스크 1개, 태스크당 45분, 플랫폼 자동 재시도 0회로 설정된다. 예약과 실행은 별도로 시작한다. `LQ_JOB=recover|search|backup`으로 배포하면 해당 작업을 기본값으로 둔 별도 Job이 생긴다. 이름은 `CLOUD_RUN_JOB_NAME`으로 지정할 수 있다.

실패 알림을 받으려면 웹훅 URL을 `LQ_OPS_ALERT_WEBHOOK_URL` 시크릿으로 등록한다. Job 서비스 계정에 접근 권한을 주고 `gcloud run jobs update`에 `--update-secrets=LQ_OPS_ALERT_WEBHOOK_URL=LQ_OPS_ALERT_WEBHOOK_URL:latest`를 붙인다. 인증이 필요한 웹훅에는 `LQ_OPS_ALERT_WEBHOOK_TOKEN`도 같은 방식으로 연결한다.

## 실행

```sh
# 강동구·성동구 수집과 화면 생성을 확인한다. 번역 호출은 0건으로 설정한다.
gcloud run jobs execute seoul-districts-daily --project "$GCP_PROJECT" --region asia-northeast3 --wait \
  --update-env-vars='^@^LQ_DRY_RUN=true@LQ_ONLY=gangdong,seongdong@LQ_MOST=0'

# 기본 일일 작업을 전체 범위로 실행한다.
gcloud run jobs execute seoul-districts-daily --project "$GCP_PROJECT" --region asia-northeast3 --wait
```

| 환경 변수 | 동작 |
| --- | --- |
| `LQ_JOB` | `daily`는 수집·게시, `recover`는 미완료 수집·게시 복구, `search`는 주간 검색 점검, `backup`은 주간 백업. 기본값은 `daily`다. |
| `LQ_DRY_RUN` | 기본값은 `false`다. `true`는 R2에서 상태를 내려받고 임시 폴더에서 작업한다. 상태 커밋·업로드·잠금은 건너뛴다. 번역 호출과 실패 알림은 설정에 따라 실행한다. |
| `LQ_ONLY` | `daily` 수집에 쓸 구 ID를 쉼표로 구분한다. 비우면 전체 원천을 읽는다. |
| `LQ_MOST` | `daily` 게시와 `recover`가 번역할 새 글의 상한이다. 기본값은 200건이다. |

일일 작업은 일부 수집에 실패해도 성공분을 저장하고 게시한 뒤 실패로 끝난다. 기존 GitHub Actions와 같은 R2 잠금을 쓰므로 운영 실행 시각을 겹치지 않게 잡는다. 잠금 획득 후 오류가 나면 해제를 시도한다. 강제 종료로 해제하지 못한 잠금은 획득 시점부터 50분 뒤에 만료된다. [일일 워크플로](../../.github/workflows/seoul-districts-daily.yml) · [복구 워크플로](../../.github/workflows/seoul-districts-recover.yml) · [주간 워크플로](../../.github/workflows/seoul-districts-maintenance.yml)

## 비용과 할당량

- 월 68회 실행이 각각 45분 걸리면 183,600 vCPU초와 183,600 GiB초를 쓴다. Cloud Run은 시작한 태스크당 최소 1분을 과금한다. 월 무료 할인은 결제 계정에 합산되며 미국 중부 단가 기준 240,000 vCPU초와 450,000 GiB초에 해당한다. 실제 요금은 서울 단가, 남은 할인, 인터넷 송신량에 따라 달라진다. [Cloud Run 요금](https://cloud.google.com/run/pricing)
- 프로젝트·리전당 Job 기본 할당량은 1,000개다. 서울 리전의 CPU·메모리 할당량은 프로젝트 콘솔에서 확인한다. 임시 SQLite와 피드 파일도 Job의 1 GiB 메모리를 사용한다. [Cloud Run 할당량](https://docs.cloud.google.com/run/quotas) · [컨테이너 파일 시스템](https://docs.cloud.google.com/run/docs/container-contract#filesystem)
- Artifact Registry는 결제 계정당 월 0.5 GiB까지, Secret Manager는 활성 버전 6개와 월 읽기 10,000회까지 무료다. Gemini와 R2 사용량은 각 서비스에서 별도로 계산한다. [Artifact Registry 요금](https://cloud.google.com/artifact-registry/pricing) · [Secret Manager 요금](https://cloud.google.com/secret-manager/pricing)
