#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: deploy.sh [--dry-run]
Set GCP_PROJECT and GCP_SERVICE_ACCOUNT for a real deployment.
Optional: GCP_ARTIFACT_REPO (default: locationquest), LQ_JOB (default: daily),
          CLOUD_RUN_JOB_NAME (default: seoul-districts-$LQ_JOB), IMAGE_TAG.
--dry-run prints the build, push and deploy commands without running them.
EOF
}

if [ "$#" -gt 1 ]; then
  usage >&2
  exit 2
fi
case "${1-}" in
  '') dry_run=false ;;
  --dry-run) dry_run=true ;;
  -h|--help) usage; exit 0 ;;
  *) usage >&2; exit 2 ;;
esac

if [ "$dry_run" = false ]; then
  : "${GCP_PROJECT:?Set GCP_PROJECT to the Google Cloud project ID}"
  : "${GCP_SERVICE_ACCOUNT:?Set GCP_SERVICE_ACCOUNT to the Cloud Run service account email}"
fi

root=$(cd -- "$(dirname -- "$0")/../.." && pwd -P)
region=asia-northeast3
project=${GCP_PROJECT:-your-project}
service_account=${GCP_SERVICE_ACCOUNT:-districts@${project}.iam.gserviceaccount.com}
repo=${GCP_ARTIFACT_REPO:-locationquest}
job=${LQ_JOB:-daily}
case "$job" in
  daily|recover|search|backup) ;;
  *) printf 'Invalid LQ_JOB: %s\n' "$job" >&2; exit 2 ;;
esac
job_name=${CLOUD_RUN_JOB_NAME:-seoul-districts-${job}}
tag=${IMAGE_TAG:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
image="${region}-docker.pkg.dev/${project}/${repo}/seoul-districts:${tag}"
kit=scripts/districts-cloudrun

# Stream only the paths the Dockerfile uses as the build context.
context=(tar -C "$root" -cf - src/features/manage-sources/districts "$kit/Dockerfile" "$kit/entrypoint.mjs")
build=(docker buildx build --platform linux/amd64 --load --file "$kit/Dockerfile" --tag "$image" -)
push=(docker push "$image")

secrets=GEMINI_API_KEY=GEMINI_API_KEY:latest,LQ_R2_ACCOUNT_ID=LQ_R2_ACCOUNT_ID:latest
secrets+=,R2_ACCESS_KEY_ID=R2_ACCESS_KEY_ID:latest,R2_SECRET_ACCESS_KEY=R2_SECRET_ACCESS_KEY:latest
deploy=(gcloud run jobs deploy "$job_name" --project "$project" --region "$region"
  --image "$image" --service-account "$service_account"
  --cpu 1 --memory 1Gi --task-timeout 45m --tasks 1 --max-retries 0
  --update-env-vars "LQ_JOB=$job" --update-secrets "$secrets" --quiet)

if [ "$dry_run" = true ]; then
  printf 'COPYFILE_DISABLE=1 '
  printf '%q ' "${context[@]}"
  printf '| '
  printf '%q ' "${build[@]}"
  printf '\n'
  printf '%q ' "${push[@]}"
  printf '\n'
  printf '%q ' "${deploy[@]}"
  printf '\n'
  exit 0
fi

COPYFILE_DISABLE=1 "${context[@]}" | "${build[@]}"
"${push[@]}"
"${deploy[@]}"
