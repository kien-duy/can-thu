# Cần Thủ

Game câu đài 3D trên web cho người vừa làm việc vừa muốn câu. Bạn thả câu rồi quay lại làm việc; khi cá bắt đầu rỉa mồi, game báo cho bạn quay lại.

Trạng thái: **M3**. Có 5 nơi câu, chia theo cỡ cá: Hồ Đồng Xanh (hồ dịch vụ cá nhỏ dưới 3 kg), Bến sông làng (mở ở cấp 2, cá đủ cỡ), Hồ Đầm Sen (hồ dịch vụ cá 3–15 kg, cấp 2), Hồ núi Mây (cấp 4) và Hồ Vực Rồng (hồ dịch vụ cá 15 kg trở lên, cấp 4). Cần câu có độ H (1H tới 25H); cần không hợp cỡ cá thì dễ gãy, đứt thẻo (cần yếu) hay phao báo yếu, dễ tuột cá nhỏ (cần quá cứng), màn chọn hồ ghi cỡ cá và cần nên dùng (`src/sim/rodFit.ts`). Chỗ nào cũng bán vé tính theo giờ thật, hết vé là hết ca; vé sông rẻ nhất, vé hai hồ cá to đắt nhất. Sông, hồ núi và hai hồ cá to mua lại cá với giá thấp hơn. 27 loài cá có đặc tính đời thật, trong đó 12 loài hiếm, rất hiếm và huyền thoại (huyền thoại chỉ cắn khi đúng giờ, đúng chỗ, đúng mồi). Mồi rã dần trong nước; có thể xả mồi mở ổ để gom cá. Cảnh 3D low-poly riêng cho từng nơi: nước dùng shader, trời và trăng sao theo giờ thật, camera tự lại gần phao khi cá rỉa, có góc rộng toàn cảnh. 10 loài sinh vật ghé bờ nước theo địa điểm, giờ và thời tiết. Sổ tay gồm các loài, nhật ký câu, kho nhịp phao để tập giật, và sinh vật đã gặp. Có nhiệm vụ ngày, chế độ nhìn xuyên nước, cài đặt chất lượng đồ hoạ, cỡ khung phao và âm thanh. Người mới có hướng dẫn từng bước (chỉ đúng nút cần bấm, tới con cá đầu tiên); nút ⋯ → "Cách chơi" tóm tắt cả vòng một ca và mở lại hướng dẫn.

Mồi, độ sâu, kiểu cân, nhiệt độ nước, giờ trong ngày, dây và phao đều ảnh hưởng loài nào cắn, bao lâu cá tới và phao báo to hay nhỏ (`src/sim/setup.ts`).

Game chạy nhanh gấp đôi giờ thật (`GAME_SPEED = 2` trong `src/sim/speed.ts`, chốt 2026-12-02): cá tới rỉa, các đợt rỉa, mồi rã trên lưỡi, ổ mồi tan, sinh vật ghé và đồ ăn ở quán đều nhanh gấp đôi; vé "1 giờ" ở hồ dịch vụ dài 30 phút thật (vé ghi thẳng thời gian thật: 30 phút, 1 tiếng, 2 tiếng; giá vé không đổi). Giờ trong ngày (cá ăn theo giờ, nhiệt độ nước, ngày đêm), thời tiết, hàng xóm, nhiệm vụ ngày vẫn theo giờ thật; cửa sổ giật và trận kéo cá cũng vậy.

- `?fast=1`: thu nhỏ thời gian chờ hơn nữa (`timeScale` 0,08), và 1 "giờ" vé = 60 giây, để thử nhanh.
- `?seed=123`: lượt câu tái hiện được.
- `?store=local`: lưu trên trình duyệt, không gọi server.
- `#shop/looks`, `#shop/gear`, `#tray/bait`, `#handbook`, `#quests`, `#account`, `#leaderboard`...: mở thẳng bảng đó (`src/game/route.ts`). URL theo bảng đang mở, nút Back đóng bảng trên cùng; đăng nhập Google xong quay về đúng bảng. `#checkout/<mã đơn>` để dành cho trang trả về của cổng thanh toán, chưa làm gì.

## Chạy trên máy

Cần Node 22 (`.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173 (game + API trên cùng một cổng)
npm run check        # typecheck + lint + unit test + build + e2e: chạy trước mỗi lần push
```

Không cần cài Postgres hay Docker. `npm run dev` gắn API (`server/app.ts`) vào Vite dev server, và DB là **PGlite** (Postgres biên dịch sang WASM, chạy ngay trong Node), dữ liệu nằm ở `.data/pglite`. Xoá thư mục đó là về DB trống. `PGLITE_DIR=memory` giữ DB trong bộ nhớ.

- Mở game là có ngay tài khoản khách trên server (cookie phiên). Cách đăng nhập duy nhất là Google (không có email + mật khẩu): bảng Tài khoản cho liên kết khách với Google (giữ nguyên mọi thứ đã câu), đăng xuất, xoá tài khoản; máy khác bấm "Đã có tài khoản? Đăng nhập Google" ở màn chọn vé là thấy cùng sổ tay. Khách trên máy đó đã có tiến độ thì server chưa chuyển, chưa xoá gì: trang hỏi giữ bản nào (cấp, xu của cả hai), chỉ xoá khách khi chọn "Dùng bản Google". Chưa đặt `GOOGLE_CLIENT_ID` thì chỉ chơi được bằng khách. Test server dùng Google giả (`fakeGoogle` trong `server/testing.ts`), không gọi mạng.
- Mất mạng: ca câu và cá nằm trong hàng đợi trên máy, có mạng lại thì tự gửi. Tiến độ có bản sao trên máy: mở game lúc mất mạng thì chơi tiếp từ đó, có mạng lại thì gộp với bản trên server (máy khác cũng đã lưu thì giữ bản nhiều kinh nghiệm hơn, báo người chơi, đổi được sang bản kia; `src/game/sync.ts`).
- Bản production chạy thử trên máy: `npm run build && npm start` (http://localhost:8787).
- Trang đo báo động: `/spike.html`. Bấm "Đo đầy đủ", chuyển sang ứng dụng khác, đợi 10 phút, rồi quay lại bấm "Chép kết quả JSON".
- Đổi schema (`server/db/schema.ts`) thì chạy `npm run db:generate` để sinh migration mới trong `drizzle/`. Server tự chạy migration khi khởi động.

## Cài lên màn hình chính (PWA)

Bản production (`npm start` hoặc khi đã deploy, cần HTTPS; `localhost` cũng được) cài được như ứng dụng, mở được cả khi mất mạng (cá câu lúc mất mạng nằm trong hàng đợi, có mạng lại thì tự gửi).

- **Android (Chrome):** menu ⋮ → "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".
- **iPhone, iPad (Safari):** nút Chia sẻ → "Thêm vào MH chính".
- **Máy tính (Chrome, Edge):** biểu tượng cài đặt ở cuối thanh địa chỉ.

Có bản mới thì game hiện "Có bản mới. Tải lại". Service worker chỉ đăng ký ở bản build, `npm run dev` không có. Đổi icon: sửa `scripts/icons.ts` rồi `npm run icons`.

Trên điện thoại, chưa chọn gì trong Cài đặt thì game kéo cá kiểu rê ngón tay; máy yếu thì dùng mặt cắt 2D cho nhẹ.

## Ngôn ngữ (tiếng Việt, tiếng Anh)

Tiếng Việt là ngôn ngữ chính. Cài đặt → "Ngôn ngữ / Language" (hoặc nút đổi nhanh ở màn chọn chỗ câu); chưa chọn thì theo ngôn ngữ trình duyệt (`vi*` là tiếng Việt, còn lại tiếng Anh). `?lang=vi` hoặc `?lang=en` ép ngôn ngữ cho một lần mở (không ghi đè lựa chọn đã lưu). Tên game "Cần Thủ" giữ nguyên ở mọi ngôn ngữ.

**Thêm một chuỗi giao diện**

1. Thêm khoá vào `src/i18n/vi.ts` (nguồn gốc), ví dụ `'shop.bought': 'Đã mua {what}.'`. Tham số viết `{ten}`; số truyền vào được định dạng theo ngôn ngữ (1.234 / 1,234). Khoá số nhiều viết `{ other: '{n} con' }`.
2. Thêm cùng khoá vào `src/i18n/en.ts` (khoá số nhiều: `{ one: '{n} fish', other: '{n} fish' }`). Thiếu khoá thì `npm run typecheck` báo lỗi; khác tham số thì `src/i18n/i18n.test.ts` báo.
3. Dùng: trong component `const t = useT()` rồi `t('shop.bought', { what })`; ngoài React thì `import { t } from '../i18n'`. Số, xu, kg, giờ dùng `num`, `xu`, `kg`, `clock` trong `src/i18n/format.ts`, đừng tự `toLocaleString('vi-VN')`.
4. `src/i18n/leftovers.test.ts` quét `src/ui`, `src/game`, `src/alerts`: chữ có dấu nằm ngoài chú thích là test đỏ. Chữ Việt cố ý giữ (tên game, tên ngôn ngữ) ghi trong `ALLOW` của test đó.

**Chữ trong nội dung** (`content/*.json`): mỗi mục có khối `en` cạnh các trường tiếng Việt, cùng tên trường bỏ hậu tố Vi (`nameVi` → `en.name`, `textVi` → `en.text`, `moodVi` → `en.mood`; `note`, `summary`, `facts`... giữ tên). Schema zod trong `src/content/index.ts` bắt buộc khối này, nên thêm mục mới mà quên tiếng Anh là lỗi ngay lúc nạp. Đọc bằng `nm(item)` (tên) và `tc(item, 'note')` (trường khác) trong `src/i18n/content.ts`.

**Lỗi server**: server trả mã lỗi (`error.code`); client dịch mã qua khoá `apierr.<mã>` (`src/i18n/errors.ts`), không hiện câu server gửi kèm. Thêm mã lỗi mới ở server thì thêm khoá `apierr.<mã>` vào cả hai từ điển (test kiểm mọi mã trong `server/app.ts`, `game.ts`, `names.ts`).

**Thêm một ngôn ngữ**: tạo `src/i18n/<mã>.ts` kiểu `Dict` (chép en.ts rồi dịch), thêm mã vào `Lang`, `LANGS`, `DICTS`, `localeTag` trong `src/i18n/core.ts` và quy tắc chọn trong `detectLang`; thêm tên ngôn ngữ vào `LANG_NAME` (`src/ui/SettingsPanel.tsx`). Nội dung JSON hiện chỉ có khối `en`: ngôn ngữ thứ ba cần thêm khối cùng kiểu (ví dụ `fr`), mở rộng schema và `tc`/`nm`. Kiểm bằng mắt ở 375 px: chữ dịch thường dài hơn tiếng Việt; `tests/e2e/i18n.spec.ts` là mẫu kiểm không tràn.

## Server và DB

Giống caro-clone: một server Node (Hono) phục vụ cả API dưới `/api` lẫn bản build trong `dist/`. DB truy cập qua Drizzle.

| biến môi trường | nghĩa |
| --- | --- |
| `DATABASE_URL` | Postgres khi lên mạng (Neon). Bỏ trống: PGlite trong `.data/pglite` |
| `DATABASE_URL_UNPOOLED` | Neon: URL không qua pooler, dùng để chạy migration |
| `REQUIRE_DATABASE_URL` | đặt trên host xoá đĩa khi khởi động lại (gói miễn phí Render): thiếu `DATABASE_URL` thì không chạy |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | bật đăng nhập Google (nút "Liên kết Google", lối đăng nhập ở màn chọn vé); thiếu thì chỉ có khách. OAuth client loại "Web application", redirect URI `<site>/api/auth/google/callback` |
| `PUBLIC_URL` | địa chỉ công khai của site khi đứng sau proxy |
| `PORT`, `HOST` | mặc định 8787, 0.0.0.0 |
| `SWEEP_INTERVAL_MIN` | số phút giữa hai lượt dọn DB (phiên hết hạn; khách "trắng" quá 30 ngày không mở game: chưa gắn Google, không có cá, chưa gặp sinh vật nào, xu và xp đúng mức khởi đầu, chưa mua đồ nghề hay đồ trang trí; xoá theo lô 500, tối đa 20 lô mỗi lượt). Mặc định 360; `0` tắt. Lượt đầu chạy 5 giây sau khi server khởi động (`server/sweep.ts`, chỉ trong `npm start`, không trong `npm run dev`) |

Quy tắc chống gian lận thô nằm trong `server/game.ts`: cân nặng trong giới hạn của loài, loài có ở hồ đó, cá nằm trong giờ ca, tối đa 6 con mỗi phút, ca vé tối đa 8 tiếng. Server đọc chính `content/*.json` để kiểm tra. Con cá lên bờ nhanh hơn thời gian kéo tối thiểu, ca nặng quá mức hay chỗ ngồi lạ thì vẫn lưu nhưng bị gắn cờ `catches.suspect` và không lên bảng xếp hạng (`server/plausible.ts`, chi tiết ở mục "Gian lận" trong [`replica/architecture.md`](replica/architecture.md)).

Bảng xếp hạng: `GET /api/leaderboard?board=biggest|weight|species&period=all|week&location=…&species=…` (top 20 + hạng của mình, tuần theo giờ Việt Nam, giữ trong bộ nhớ 30 s; `server/leaderboard.ts`) và `PATCH /api/profile` (tên hiện, "Ẩn tôi khỏi bảng xếp hạng"; `server/names.ts`). Bảng không bao giờ hiện email. Bảng `users` có thêm `display_name` (khách tự có tên "Cần thủ 4821"), `name_key` (không trùng), `hide_from_boards`; bảng `catches` có thêm `seat_id`, `suspect` (migration `drizzle/0001_leaderboard.sql`).

## Cấu trúc

| thư mục | nội dung |
| --- | --- |
| `content/` | dữ liệu game: loài, địa điểm, mồi, đồ nghề, kiểu cân, sinh vật, nhiệm vụ (kiểm tra bằng zod) |
| `src/sim/` | lõi mô phỏng, TypeScript thuần, tất định: phao, cá cắn, kéo cá, đồng hồ, thời tiết |
| `src/data/` | `GameRepository`: bản gọi server, bản lưu trên máy, hàng đợi offline |
| `src/game/` | tiến độ người chơi (xu, xp, túi đồ, mồi) dạng hàm thuần; store Zustand |
| `src/ui/` | cảnh 3D (React Three Fiber), khung phao SVG, HUD, khay chuẩn bị, cửa hàng, ca câu, sổ tay, tài khoản |
| `src/alerts/` | báo động khi tab ẩn (timer trong worker) |
| `src/pwa/` | service worker, đăng ký, danh sách file lưu sẵn |
| `scripts/` | sinh icon PWA, plugin Vite điền danh sách lưu sẵn vào `sw.js`, `npm run economy` in bảng thu nhập theo giờ của ba hồ (`replica/economy.md`) |
| `src/spike/` | spike M0: worker + đo độ trễ báo động |
| `server/` | API (Hono), phiên đăng nhập, quy tắc ghi cá, schema Drizzle, kết nối PGlite/Postgres |
| `drizzle/` | migration SQL sinh từ `server/db/schema.ts` |
| `replica/` | tài liệu thiết kế: recon, kiến trúc, nhận diện, bảng tính năng. Ảnh trong `replica/screens/` chỉ để tham khảo, không đưa vào game |
| `tests/e2e/` | Playwright |

Kiến trúc: [`replica/architecture.md`](replica/architecture.md).

## Deploy

Google Cloud Run + Neon, như caro-clone: xem [`DEPLOY.md`](DEPLOY.md). `Dockerfile` đóng gói cả game; job `deploy` trong CI chỉ chạy khi bấm **Actions → CI → Run workflow** trên `main`. Health check `/health` (Cloud Run chặn đường dẫn tận cùng bằng `z`; `/healthz` vẫn còn cho host khác và Playwright). Host khác chạy được container hay Node cũng dùng được: build `npm ci && npm run build`, start `npm start`, đặt `DATABASE_URL` và `REQUIRE_DATABASE_URL=1`. Chưa deploy lần nào.

Sau này chuyển sang Cloudflare: app Hono chạy được trên Workers, DB nối Neon qua Hyperdrive. Phần cần sửa: `server/index.ts` (thay bằng entry của Worker, phục vụ `dist` bằng Workers Assets) và kiểm tra `node:crypto` (scrypt) với cờ `nodejs_compat`.

## Bản quyền

© 2026 chủ dự án. Mọi quyền được bảo lưu; repo này để public nhưng **chưa cấp giấy phép mã nguồn mở**. Tài nguyên bên thứ ba được ghi trong [`ASSETS.md`](ASSETS.md).

Đây là game độc lập, không liên quan tới game câu cá nào khác. Cơ chế câu đài thuộc về thể loại; tên, hình ảnh, chữ và mã nguồn đều được viết mới.
