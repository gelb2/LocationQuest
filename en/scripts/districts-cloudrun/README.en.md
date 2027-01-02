# Seoul District News Cloud Run Job

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../scripts/districts-cloudrun/README.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [PRD](../../PRD.en.md) · [District news operating rules](../../SOURCE-PIPELINE-CANON.en.md#collecting-district-news)

Runs the existing collector on Node 22 in the Seoul region (`asia-northeast3`). A full collection reads 42 list sources and 12 public feeds. `gangdong-gu` and `seongdong-fac`, which are blocked from US IPs, are also included in the full collection. Check the responses of those two after deployment with the trial run below. [Source settings](../../../src/features/manage-sources/districts/sources.json) · [Cloud Run outbound IP](https://docs.cloud.google.com/run/docs/configuring/static-outbound-ip)

## Deployment

1. Connect billing in Google Cloud and enable the Cloud Run, Artifact Registry and Secret Manager APIs. Prepare a Docker repository `locationquest` in the Seoul region. Specify a different repository name with `GCP_ARTIFACT_REPO`.
2. Register `GEMINI_API_KEY`, `LQ_R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` under the same names in the project's Secret Manager. Give the Job service account `roles/secretmanager.secretAccessor` on each secret. The R2 key needs read and write permission on the private state bucket and the public screen bucket. [Cloud Run Job secrets](https://docs.cloud.google.com/run/docs/configuring/jobs/secrets)
3. Prepare Docker Buildx and `gcloud`. Log in with permission to push images to Artifact Registry, create or update Cloud Run Jobs, and use the designated service account. Set up Docker authentication with `gcloud auth configure-docker asia-northeast3-docker.pkg.dev`.

```sh
export GCP_PROJECT=your-project
export GCP_SERVICE_ACCOUNT="districts@${GCP_PROJECT}.iam.gserviceaccount.com"

./scripts/districts-cloudrun/deploy.sh --dry-run
./scripts/districts-cloudrun/deploy.sh
```

`--dry-run` only prints the commands. An actual deployment builds and pushes the image and creates or updates the `seoul-districts-daily` Job. The Job is set to 1 vCPU, 1 GiB, 1 task, 45 minutes per task and 0 automatic platform retries. Scheduling and execution are started separately. Deploying with `LQ_JOB=recover|search|backup` creates a separate Job with that task as its default. The name can be set with `CLOUD_RUN_JOB_NAME`.

To receive failure alerts, register the webhook URL as the `LQ_OPS_ALERT_WEBHOOK_URL` secret. Give the Job service account access and add `--update-secrets=LQ_OPS_ALERT_WEBHOOK_URL=LQ_OPS_ALERT_WEBHOOK_URL:latest` to `gcloud run jobs update`. For a webhook that needs authentication, connect `LQ_OPS_ALERT_WEBHOOK_TOKEN` the same way.

## Execution

```sh
# Checks collection and screen generation for Gangdong and Seongdong districts. Translation calls are set to 0.
gcloud run jobs execute seoul-districts-daily --project "$GCP_PROJECT" --region asia-northeast3 --wait \
  --update-env-vars='^@^LQ_DRY_RUN=true@LQ_ONLY=gangdong,seongdong@LQ_MOST=0'

# Runs the default daily task over the full scope.
gcloud run jobs execute seoul-districts-daily --project "$GCP_PROJECT" --region asia-northeast3 --wait
```

| Environment variable | Behavior |
| --- | --- |
| `LQ_JOB` | `daily` collects and publishes, `recover` recovers incomplete collection and publishing, `search` is the weekly search check, `backup` is the weekly backup. The default is `daily`. |
| `LQ_DRY_RUN` | The default is `false`. `true` downloads the state from R2 and works in a temporary folder. State commit, upload and lock are skipped. Translation calls and failure alerts run according to their settings. |
| `LQ_ONLY` | Comma-separated district IDs used for `daily` collection. If empty, all sources are read. |
| `LQ_MOST` | Upper limit of new posts translated by `daily` publishing and `recover`. The default is 200. |

Even if part of the collection fails, the daily task saves and publishes the successful part and then ends as failed. It uses the same R2 lock as the existing GitHub Actions, so schedule production run times so they do not overlap. If an error occurs after acquiring the lock, it tries to release it. A lock not released because of a forced stop expires 50 minutes after it was acquired. [Daily workflow](../../../.github/workflows/seoul-districts-daily.yml) · [Recovery workflow](../../../.github/workflows/seoul-districts-recover.yml) · [Weekly workflow](../../../.github/workflows/seoul-districts-maintenance.yml)

## Cost and Quotas

- If 68 runs a month each take 45 minutes, they use 183,600 vCPU-seconds and 183,600 GiB-seconds. Cloud Run bills at least 1 minute per started task. The monthly free discount is aggregated per billing account and corresponds to 240,000 vCPU-seconds and 450,000 GiB-seconds at US Central prices. The actual charge depends on Seoul prices, the remaining discount and internet egress. [Cloud Run pricing](https://cloud.google.com/run/pricing)
- The default quota is 1,000 Jobs per project and region. Check the Seoul region's CPU and memory quotas in the project console. Temporary SQLite and feed files also use the Job's 1 GiB of memory. [Cloud Run quotas](https://docs.cloud.google.com/run/quotas) · [Container file system](https://docs.cloud.google.com/run/docs/container-contract#filesystem)
- Artifact Registry is free up to 0.5 GiB per month per billing account, and Secret Manager up to 6 active versions and 10,000 reads per month. Gemini and R2 usage are calculated separately by each service. [Artifact Registry pricing](https://cloud.google.com/artifact-registry/pricing) · [Secret Manager pricing](https://cloud.google.com/secret-manager/pricing)
