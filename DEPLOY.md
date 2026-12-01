# Đưa Cần Thủ lên Google Cloud Run + Neon

Giống caro-clone và settleup-clone. Cloud Run chạy chính `Dockerfile` của repo ở **Singapore**
(`asia-southeast1`), cùng nơi với database **Neon**. Một tiến trình phục vụ cả API (`/api`) lẫn bản build của game.
Khi không có ai dùng, server tắt hẳn; người vào đầu tiên chờ vài giây để server khởi động.

Workflow `.github/workflows/ci.yml` chạy typecheck, lint, unit test, build và e2e ở mỗi lần push. **Push không
deploy.** Muốn deploy: **Actions → CI → Run workflow** trên nhánh `main`. Lần chạy tay đó chạy đủ kiểm thử, rồi job
`deploy` build image, đẩy lên Artifact Registry, deploy lên Cloud Run và gọi thử `/health`. Chưa đặt biến
`GCP_PROJECT` trên GitHub thì job `deploy` được bỏ qua.

## Chi phí

- **Cloud Run:** tính tiền theo thời gian server đang trả lời request. Game không giữ WebSocket: trang, model 3D và
  ảnh cá tải xong (service worker lưu sẵn) thì chỉ còn vài lời gọi API ngắn (ghi cá, bảng xếp hạng). Mức miễn phí
  mỗi tháng (180.000 vCPU-giây, 2 triệu request) dư cho vài chục người chơi. Bảng giá:
  https://cloud.google.com/run/pricing
- **Artifact Registry:** miễn phí 0,5 GB. Script chỉ giữ image mới nhất (khoảng 150 MB nén).
- **Secret Manager:** 1 secret, trong mức miễn phí.
- **GitHub Actions:** mỗi lần chạy tay tốn thêm khoảng 3–5 phút cho bước build và deploy, ngoài khoảng 17 phút kiểm
  thử như mọi lần push.

Phải gắn **tài khoản thanh toán** (thẻ) thì mới dùng được Cloud Run, kể cả khi không tốn đồng nào. Ở bước 2, đặt
**budget alert** để Google gửi email nếu có phát sinh tiền.

## Bước 1. Database Neon

Tạo project mới trên https://neon.tech, region **AWS Asia Pacific (Singapore)** (dùng chung tài khoản Neon của
caro-clone được, nhưng nên là database riêng). Ở trang project bấm **Connect**, tắt **Connection pooling**, chép
chuỗi kết nối: host **không** có `-pooler`. Server tự chạy migration (`drizzle/`) mỗi lần khởi động.

## Bước 2. Project Google Cloud

1. Vào https://console.cloud.google.com. Dùng lại project của caro-clone hay Sòng Phẳng cũng được: mọi thứ script tạo
   ra đều có tên `can-thu-…` nên không đụng nhau. Hoặc tạo project mới. Ghi lại **Project ID**.
2. **Billing**: gắn tài khoản thanh toán cho project.
3. **Billing → Budgets & alerts → Create budget**: chọn project này, đặt mức 1 USD và bật email báo.

## Bước 3. Chạy script dựng mọi thứ

1. Bấm **Activate Cloud Shell** (biểu tượng `>_` trên thanh trên cùng).
2. Đưa file `scripts/cloudrun-setup.sh` vào Cloud Shell: mở file trên GitHub, bấm **Raw**, chép hết. Trong Cloud
   Shell gõ `cat > cloudrun-setup.sh`, dán, Enter, rồi Ctrl+D.
3. Chạy (thay `my-project` bằng Project ID):

   ```bash
   PROJECT=my-project bash cloudrun-setup.sh
   ```

   Script bật các API, tạo kho image `can-thu`, hai service account (`can-thu-run` chạy site, `can-thu-deploy`
   cho GitHub), và cho riêng repo `kien-duy/can-thu` đăng nhập qua Workload Identity Federation. Nó hỏi
   **DATABASE_URL**: dán chuỗi ở bước 1 (chữ gõ vào không hiện ra, không ghi ra đĩa). Chạy lại an toàn.
4. Cuối cùng script in ra bốn biến cho GitHub.

## Bước 4. Biến trên GitHub

Repo → **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:

| Biến | Giá trị |
| --- | --- |
| `GCP_PROJECT` | Project ID |
| `GCP_WIF_PROVIDER` | như script in ra (`projects/…/providers/can-thu`) |
| `GCP_DEPLOYER` | `can-thu-deploy@<project>.iam.gserviceaccount.com` |
| `GCP_RUNTIME` | `can-thu-run@<project>.iam.gserviceaccount.com` |
| `PUBLIC_URL` | (tuỳ chọn) địa chỉ `https://can-thu-….run.app`; đặt rồi thì mỗi lần deploy ghi đè giá trị đã gắn ở bước 6 |

Các biến này không bí mật. Chuỗi kết nối database nằm trong Secret Manager; GitHub đăng nhập Google Cloud qua
Workload Identity Federation nên không lưu khoá nào.

## Bước 5. Deploy lần đầu và kiểm tra

1. **Actions → CI → Run workflow** trên `main`. Chờ `web`, `e2e` rồi `deploy` xong (khoảng 20–25 phút).
2. Địa chỉ web in ở cuối job `deploy` (bước "Kiểm tra /health"), hoặc xem ở Cloud Console → **Cloud Run → can-thu**.
3. Mở `https://<địa chỉ>/health`: phải thấy `{"ok":true}`. Đừng thử `/healthz`: Cloud Run giữ riêng mọi đường dẫn
   tận cùng bằng `z`.
4. Vào game, mua vé, câu một con: con cá phải còn sau khi tải lại trang (đã ghi vào Neon).

## Bước 6. Đăng nhập Google

Google là cách đăng nhập duy nhất (không có email + mật khẩu). Bỏ qua bước này thì game vẫn chạy nhưng chỉ có
tài khoản khách: không liên kết được, không mở cùng sổ tay ở máy khác.


Làm sau lần deploy đầu (cần địa chỉ site). Không phải chạy lại workflow: gắn thẳng vào service bằng `gcloud`, job
`deploy` dùng `--update-*` nên lần deploy sau vẫn giữ.

1. Google Cloud → **Google Auth Platform** (APIs & Services → OAuth consent screen): tên app, email hỗ trợ, Audience
   **External**, rồi **Publish app** (game chỉ xin `openid email`, không cần Google duyệt). Để ở Testing thì chỉ
   email trong danh sách Test users đăng nhập được.
2. **Credentials → Create credentials → OAuth client ID**, loại **Web application**, Authorized redirect URI:
   `https://<địa chỉ>/api/auth/google/callback`.
3. Lưu hai giá trị vào Secret Manager. Dùng `read -rs` để không dính dấu xuống dòng (server có cắt, nhưng nên sạch
   từ đầu) và chữ dán vào không hiện ra:

   ```bash
   read -rs v && printf '%s' "$v" | gcloud secrets create can-thu-google-client-id --project <project> --data-file=- ; unset v
   read -rs v && printf '%s' "$v" | gcloud secrets create can-thu-google-client-secret --project <project> --data-file=- ; unset v
   for s in can-thu-google-client-id can-thu-google-client-secret; do gcloud secrets add-iam-policy-binding $s --project <project> --member serviceAccount:can-thu-run@<project>.iam.gserviceaccount.com --role roles/secretmanager.secretAccessor; done
   ```

4. Gắn vào service (tạo revision mới, khoảng 30 giây):

   ```bash
   gcloud run services update can-thu --region asia-southeast1 --project <project> --update-secrets GOOGLE_CLIENT_ID=can-thu-google-client-id:latest,GOOGLE_CLIENT_SECRET=can-thu-google-client-secret:latest --update-env-vars PUBLIC_URL=https://<địa chỉ>
   ```

5. Đổi secret (thêm version mới) thì server chưa đọc ngay: chạy lại lệnh ở bước 4, hoặc
   `gcloud run services update can-thu --region asia-southeast1 --update-env-vars SECRETS_REV=<số mới>`.

## Cần biết

- **Một instance:** `--max-instances 1` để chặn chi phí. Game không giữ trạng thái quan trọng trong bộ nhớ (chỉ cache
  bảng xếp hạng 30 s), nên sau này cần thì tăng được.
- **Dọn khách bỏ hoang** (`server/sweep.ts`): chỉ xoá khách "trắng" quá 30 ngày không mở game (chưa gắn Google, không
  cá, không sinh vật, xu và xp như người mới, chưa mua đồ), theo lô 500 dòng, tối đa 20 lô mỗi lượt. Chạy 5 giây sau mỗi lần server khởi động, rồi mỗi 6 giờ nếu server còn
  thức. Server tắt khi không có ai, nên thực tế việc dọn chạy theo mỗi lần có người vào. Vậy là đủ; muốn đều đặn thì
  thêm Cloud Scheduler gọi một endpoint như settleup-clone (`songphang-jobs`).
- **Xem log:** Cloud Run → can-thu → **Logs**.
- **Đổi DATABASE_URL:** Secret Manager → `can-thu-database-url` → **New version**, rồi tạo revision mới (bước 6
  mục 5) hoặc chạy lại workflow (server chỉ đọc secret lúc khởi động).
- **Thử image trên máy:** `docker build -t can-thu .` rồi
  `docker run -p 8080:8080 -e REQUIRE_DATABASE_URL=1 -e DATABASE_URL=postgres://… can-thu`.
- **Repo đổi chủ hoặc đổi tên:** job `deploy` báo `The given credential is rejected by the attribute condition`:
  chạy lại script bước 3 với `REPO=<chủ mới>/can-thu`.

## Khi có lỗi

| thấy gì | vì sao, làm gì |
| --- | --- |
| Job `deploy` bị bỏ qua | Push thường (chỉ lần chạy tay mới deploy), chưa có biến `GCP_PROJECT`, hoặc không chạy trên `main`. |
| `deploy` báo lỗi quyền (`Permission denied`, `iam.serviceAccounts.getAccessToken`) | Biến `GCP_WIF_PROVIDER` / `GCP_DEPLOYER` chép sai, hoặc chạy lại bước 3. |
| Log báo thiếu `DATABASE_URL` (`REQUIRE_DATABASE_URL`) | Secret `can-thu-database-url` trống: thêm bản mới rồi chạy lại workflow. |
| Log báo lỗi kết nối Postgres | Chuỗi Neon sai, hoặc dùng chuỗi `-pooler`. |
| Có tiền phát sinh | **Billing → Reports** theo dịch vụ. Thường do đã đổi `--max-instances` / `--min-instances`. |
