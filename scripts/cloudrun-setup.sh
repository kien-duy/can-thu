#!/usr/bin/env bash
# Phía Google Cloud của việc deploy lên Cloud Run (DEPLOY.md). Chạy trong Cloud Shell (có sẵn gcloud), một lần,
# trong một project đã gắn tài khoản thanh toán:
#
#   PROJECT=my-project bash scripts/cloudrun-setup.sh
#
# Chạy lại an toàn: cái gì đã có thì giữ. Script hỏi chuỗi kết nối database (không ghi ra đĩa) và cuối cùng in
# các biến cần đặt trên GitHub. Mọi thứ nó tạo đều mang tên can-thu-*, nên dùng chung project với site khác deploy
# cùng kiểu (caro-clone: cocain-*, settleup-clone: songphang-*) mà không đụng nhau.
set -euo pipefail

PROJECT="${PROJECT:?Đặt PROJECT là Project ID của Google Cloud}"
REPO="${REPO:-kien-duy/can-thu}"
REGION=asia-southeast1
NAME=can-thu
RUNTIME="${NAME}-run@${PROJECT}.iam.gserviceaccount.com"
DEPLOYER="${NAME}-deploy@${PROJECT}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT" >/dev/null
NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"

echo "== API"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com

echo "== Kho image (chỉ giữ image mới nhất: gói miễn phí lưu 0,5 GB)"
gcloud artifacts repositories describe "$NAME" --location "$REGION" >/dev/null 2>&1 ||
  gcloud artifacts repositories create "$NAME" --repository-format docker --location "$REGION"
policy="$(mktemp)"
cat >"$policy" <<'JSON'
[
  { "name": "keep-latest", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 1 } },
  { "name": "delete-older", "action": { "type": "Delete" }, "condition": { "tagState": "any", "olderThan": "1h" } }
]
JSON
gcloud artifacts repositories set-cleanup-policies "$NAME" --location "$REGION" --policy "$policy" --no-dry-run
rm -f "$policy"

echo "== Service account"
gcloud iam service-accounts describe "$RUNTIME" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "${NAME}-run" --display-name "Cần Thủ (chạy site)"
gcloud iam service-accounts describe "$DEPLOYER" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "${NAME}-deploy" --display-name "Cần Thủ (GitHub deploy)"

echo "== Secret"
# put <tên> <lời hỏi>: hỏi nếu secret chưa có bản nào, rồi cho tài khoản chạy site đọc được.
put() {
  local name="$1" prompt="$2" value
  if gcloud secrets versions access latest --secret "$name" >/dev/null 2>&1; then
    echo "  $name: giữ nguyên"
  else
    read -rsp "  $prompt: " value
    echo
    gcloud secrets describe "$name" >/dev/null 2>&1 || gcloud secrets create "$name" --replication-policy automatic >/dev/null
    printf '%s' "$value" | gcloud secrets versions add "$name" --data-file=- >/dev/null
    echo "  $name: đã lưu"
  fi
  gcloud secrets add-iam-policy-binding "$name" --member "serviceAccount:$RUNTIME" \
    --role roles/secretmanager.secretAccessor >/dev/null
}
put "${NAME}-database-url" "DATABASE_URL (Neon, chuỗi thẳng, không có -pooler)"

echo "== Quyền của GitHub"
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$DEPLOYER" --role roles/run.admin --condition None >/dev/null
gcloud artifacts repositories add-iam-policy-binding "$NAME" --location "$REGION" \
  --member "serviceAccount:$DEPLOYER" --role roles/artifactregistry.writer >/dev/null
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME" \
  --member "serviceAccount:$DEPLOYER" --role roles/iam.serviceAccountUser >/dev/null

echo "== Workload Identity Federation (chỉ workflow của $REPO)"
gcloud iam workload-identity-pools describe github --location global >/dev/null 2>&1 ||
  gcloud iam workload-identity-pools create github --location global --display-name "GitHub Actions"
# Pool có thể dùng chung với repo khác; provider này là của riêng repo này.
# Chạy lại với REPO khác (repo đổi chủ hay đổi tên) thì chỉ repo đó được vào.
if gcloud iam workload-identity-pools providers describe "$NAME" --location global --workload-identity-pool github >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers update-oidc "$NAME" --location global --workload-identity-pool github \
    --attribute-condition "assertion.repository == '$REPO'" >/dev/null
else
  gcloud iam workload-identity-pools providers create-oidc "$NAME" --location global --workload-identity-pool github \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition "assertion.repository == '$REPO'"
fi
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" >/dev/null

cat <<EOF

Xong. Trên GitHub: $REPO > Settings > Secrets and variables > Actions > tab Variables, thêm:

  GCP_PROJECT       $PROJECT
  GCP_WIF_PROVIDER  projects/$NUMBER/locations/global/workloadIdentityPools/github/providers/$NAME
  GCP_DEPLOYER      $DEPLOYER
  GCP_RUNTIME       $RUNTIME

Rồi chạy workflow CI trên main bằng tay (Actions > CI > Run workflow): lần chạy tay mới deploy.
EOF
