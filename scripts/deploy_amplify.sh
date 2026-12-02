#!/usr/bin/env bash
# Publica el sitio estático en AWS Amplify (despliegue manual, sin conexión a Git).
# Requiere: aws CLI con credenciales, AMPLIFY_APP_ID y opcionalmente AMPLIFY_BRANCH / AWS_DEFAULT_REGION.
set -euo pipefail
APP_ID="${AMPLIFY_APP_ID:?Define AMPLIFY_APP_ID}"
BRANCH="${AMPLIFY_BRANCH:-main}"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Solo los archivos del sitio web
mkdir -p "$WORK/site"
cp -r "$ROOT/index.html" "$ROOT/manifest.webmanifest" "$ROOT/assets" "$ROOT/data" "$WORK/site/"
(cd "$WORK/site" && zip -qr "$WORK/site.zip" .)

aws amplify get-branch --app-id "$APP_ID" --branch-name "$BRANCH" >/dev/null 2>&1 \
  || aws amplify create-branch --app-id "$APP_ID" --branch-name "$BRANCH" --stage PRODUCTION >/dev/null

read -r JOB_ID UPLOAD_URL < <(aws amplify create-deployment --app-id "$APP_ID" --branch-name "$BRANCH" \
  --query '[jobId,zipUploadUrl]' --output text)
curl -sSf -X PUT -H "Content-Type: application/zip" --upload-file "$WORK/site.zip" "$UPLOAD_URL"
aws amplify start-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" >/dev/null

for _ in $(seq 1 60); do
  STATUS=$(aws amplify get-job --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" --query 'job.summary.status' --output text)
  case "$STATUS" in
    SUCCEED) echo "Publicado: https://$BRANCH.$APP_ID.amplifyapp.com (job $JOB_ID)"; exit 0 ;;
    FAILED|CANCELLED) echo "Despliegue $STATUS (job $JOB_ID)" >&2; exit 1 ;;
  esac
  sleep 5
done
echo "Tiempo de espera agotado (job $JOB_ID, estado $STATUS)" >&2; exit 1
