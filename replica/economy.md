# Kinh tế: đo thu nhập theo giờ và mục tiêu

Đo ngày 2026-11-27 (TODO mục 3, "ca 2 tiếng chơi chăm kiếm khá nhiều xu").

## Cách đo

Một script tạm (không nằm trong repo) chạy đúng `reduce` của `src/sim/game.ts` và các hàm của `src/game/player.ts`, 100 ca mỗi cấu hình, mỗi ca một seed, một ngày thời tiết (`weatherFor`) và một giờ bắt đầu trong giờ hành chính (8–16 h). Người chơi đã dò đáy (`soundBottom`), trộn đúng bài mồi cho loài chính ở điểm câu, xả 2–3 nắm mồi mở ổ đầu ca rồi xả thêm khi ổ nhạt. Kéo cá giống `fightUntilLandable` trong `tests/e2e/helpers.ts`: cứ 120 ms nhìn một lần, ghì khi độ căng dưới 0,7, dòng cần ngược hướng cá chạy. Hết ca thì bán cả rọng. Tiền mồi tính theo số lần móc đã dùng (chậu dư mang sang ca sau). Ba kiểu người chơi:

- **chăm**: ngồi nhìn phao suốt, giật đúng cửa sổ 92 % số lần, quăng lại ngay;
- **nửa idle**: đang làm việc. Quăng xong nhìn phao thêm 30 s; sau đó chỉ quay lại khi có báo rỉa, chậm 20–60 s, giật đúng 85 %. Mồi rã mà không có cá thì 0–5 phút sau mới để ý;
- **nửa idle nhanh**: như trên nhưng quay lại sau 5–25 s.

Cột "lỗ" = tỉ lệ số ca bị lỗ. Lãi = tiền bán − vé − mồi. Số liệu là trung bình **mỗi giờ thật**, đo trước khi game chạy nhanh gấp đôi (2026-12-02, `src/sim/speed.ts`); nay một giờ ở đây là một giờ game, bằng 30 phút thật.

## Trước khi chỉnh

| Cấu hình | Kiểu | cá/h | bán/h | vé/h | mồi/h | **lãi/h** | xp/h | lỗ |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, vé 1 h | chăm | 39,5 | 969 | 59 | 63 | **847** | 228 | 0 % |
| | nửa idle | 7,0 | 171 | 59 | 53 | **59** | 39 | 22 % |
| | nửa idle nhanh | 27,7 | 688 | 59 | 55 | **574** | 161 | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, vé 2 h | chăm | 39,5 | 958 | 50 | 61 | **847** | 225 | 0 % |
| | nửa idle | 6,9 | 176 | 50 | 50 | **76** | 40 | 14 % |
| Hồ Đồng Xanh, đồ cấp 1, vé 4 h | chăm | 39,4 | 955 | 45 | 59 | **850** | 225 | 0 % |
| | nửa idle | 7,2 | 182 | 45 | 50 | **87** | 41 | 4 % |
| Bến sông làng, cấp 2, mồi cám thơm | chăm | 34,5 | 481 | 0 | 40 | **441** | 121 | 0 % |
| | nửa idle | 1,4 | 41 | 0 | 31 | **10** | 9 | 51 % |
| | nửa idle nhanh | 17,2 | 307 | 0 | 34 | **273** | 71 | 0 % |
| Hồ núi Mây, cấp 4, mồi ngô chua, câu lửng, lưỡi 8 | chăm | 24,9 | 1669 | 0 | 41 | **1628** | 614 | 0 % |
| | nửa idle | 2,3 | 174 | 0 | 34 | **140** | 58 | 2 % |
| | nửa idle nhanh | 17,7 | 1230 | 0 | 34 | **1195** | 438 | 0 % |
| Hồ núi Mây, cấp 4, mồi mè trắng | chăm | 25,2 | 1376 | 0 | 45 | **1331** | 602 | 0 % |

Nhận xét: người chơi chăm lãi khoảng 850 xu/giờ ở hồ dịch vụ, mua cần carbon sau nửa tiếng và đủ cả bộ đồ nghề (4780 xu) sau chừng 5 giờ. Hồ núi Mây (miễn phí) lãi gấp đôi hồ dịch vụ vì cá ở đó nặng (60 kg/giờ so với 22 kg/giờ), nên lên cấp 4 rồi thì hồ dịch vụ thành vô nghĩa. Sông bằng khoảng nửa hồ dịch vụ.

## Mục tiêu

1. Hồ Đồng Xanh, cấp 1, vé 1 giờ: chăm lãi rõ (vài trăm xu). Nửa idle: ban đầu đặt "lãi nhỏ, vài chục xu, thỉnh thoảng lỗ"; từ 2026-11-27 đổi thành "khoảng một phần ba tới một nửa người chơi chăm" (chênh 2–3 lần), vì người chơi nửa idle là đối tượng chính của game.
2. Món nâng cấp đáng kể đầu tiên (lưỡi số 5 + cần carbon, 950 xu, có sẵn 500 xu khởi đầu): người chơi chăm mua được sau 1 ca 2 giờ; nửa idle nhanh trong 1–2 ca.
3. Cả bộ đồ nghề: khoảng 10 giờ chơi chăm, không phải 5.
4. Sông (cấp 2, miễn phí): khoảng 0,6–0,7 lần hồ dịch vụ. Đổi lại không mất vé, không giới hạn giờ, có loài riêng.
5. Hồ núi Mây (cấp 4, miễn phí): ngang hoặc hơn hồ dịch vụ một chút (khoảng 1,1 lần), không gấp đôi.
6. Cấp 2 và cấp 4: không chỉnh lần này (công thức xp nằm trong code, `catchXp`/`levelOf`). Theo số đo: cấp 2 (60 xp) đến ngay sau 1–2 con cá loài mới (+50 xp mỗi loài mới). Cấp 4 (540 xp) đến sau khoảng 1–1,5 giờ chơi chăm, tính cả thưởng loài mới ở Hồ Đồng Xanh; nửa idle (39 xp/giờ) cần khoảng 5 giờ, tức 2–3 ngày.

Giới hạn (cập nhật 2026-11-27, sau khi đổi nhịp cá cắn): trước đây nửa idle chậm 20–60 s thì bỏ lỡ gần 80 % lượt cắn câu ở hồ dịch vụ và 95 % ở sông, vì cá rỉa chỉ 10–30 s (mương 10–16 s) rồi bỏ đi; tỉ lệ giữa người chơi chăm và nửa idle (khoảng 5 lần ở hồ, 30 lần ở sông, tính theo cá) do nhịp cá cắn quyết định, giá cả không đổi được. Nay cá không giật kịp thì rỉa lại nhiều đợt (xem "Sau khi đổi nhịp cá cắn" bên dưới): nửa idle lỡ khoảng 36 % ở hồ và 46 % ở sông, chăm câu nhiều gấp khoảng 1,9 lần ở hồ và 2,2 lần ở sông, lãi gấp 2–2,4 lần. Phần chênh còn lại là thời gian quay lại và cú giật đúng nhịp, vẫn là kỹ năng. Vì thế mục tiêu 1 (nửa idle chỉ lãi vài chục xu) không còn đúng: với nhịp mới nửa idle lãi khoảng một nửa người chơi chăm. Giá không chỉnh lại (xem lý do ở dưới). Thưởng nhiệm vụ ngày (khoảng 150 xu/ngày, không phụ thuộc số cá) giữ nguyên.

## Đã chỉnh

| Giá trị | Cũ → mới | Lý do |
|---|---|---|
| `priceXuPerKg` mọi loài (`species.json`) | chia đôi, làm tròn lên: rô phi 35→18, điêu hồng 50→25, chép 60→30, diếc 120→60, trắm cỏ 55→28, mè hoa 30→15, trôi 30→15, chim trắng 45→23, mương 40→20, rô đồng 140→70, chày 70→35, ngạnh 160→80, lăng 180→90, trắm đen 90→45, mè trắng 25→13 | thu nhập theo giờ giảm một nửa; giữ nguyên tỉ lệ giá giữa các loài |
| Vé Hồ Đồng Xanh (`locations.json`) | 1 h 60→30, 2 h 100→50, 4 h 180→90 | giữ tỉ lệ vé/tiền bán như cũ, để nửa idle vẫn lãi nhỏ |
| `packXu` mọi nguyên liệu mồi (`bait.json`) | chia đôi, làm tròn lên: bột nền 20→10, bột tôm 40→20, sữa ngô 35→18, cám rang 15→8, ngô ủ chua 30→15, tinh chua 30→15, bột rã 25→13, bột keo 25→13, giun 45→23, ốc xay 60→30 | như vé: mồi chiếm khoảng 30 % tiền bán của người nửa idle; không chia đôi thì họ lỗ |
| `saleFactor` Bến sông làng | 0,7→0,85 | sau khi chia đôi giá, sông còn 0,52 lần hồ; nay 0,63–0,7 lần |
| `saleFactor` Hồ núi Mây | 0,7→0,4 | cá núi nặng gấp ba cá hồ dịch vụ; lái cá phải chở xuống núi nên trả rẻ. Nay ~1,1 lần hồ dịch vụ thay vì 1,9 |

Không đổi: giá đồ nghề, thưởng nhiệm vụ, 500 xu khởi đầu, nhịp cá cắn, luật kéo cá. Cả ba thứ đầu tính tương đối nay đáng giá gấp đôi số giờ chơi.

## Sau khi chỉnh

| Cấu hình | Kiểu | bán/h | vé/h | mồi/h | **lãi/h** (trước) | lỗ |
|---|---|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, vé 1 h | chăm | 490 | 30 | 31 | **429** (847) | 0 % |
| | nửa idle | 86 | 30 | 26 | **30** (59) | 22 % |
| | nửa idle nhanh | 347 | 30 | 28 | **290** (574) | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, vé 2 h | chăm | 484 | 25 | 31 | **428** (847) | 0 % |
| | nửa idle | 89 | 25 | 25 | **39** (76) | 14 % |
| Hồ Đồng Xanh, đồ cấp 1, vé 4 h | chăm | 483 | 22 | 30 | **431** (850) | 0 % |
| | nửa idle | 92 | 22 | 25 | **44** (87) | 4 % |
| Bến sông làng, cấp 2, mồi cám thơm | chăm | 291 | 0 | 20 | **271** (441) | 0 % |
| | nửa idle | 25 | 0 | 16 | **9** (10) | 45 % |
| | nửa idle nhanh | 186 | 0 | 17 | **169** (273) | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8 | chăm | 485 | 0 | 20 | **465** (1628) | 0 % |
| | nửa idle | 51 | 0 | 17 | **34** (140) | 8 % |
| | nửa idle nhanh | 358 | 0 | 17 | **340** (1195) | 0 % |
| Hồ núi Mây, cấp 4, mồi mè trắng | chăm | 401 | 0 | 23 | **378** (1331) | 0 % |

Số cá/giờ và xp/giờ không đổi (giá không ảnh hưởng tới sim).

Số giờ chơi để mua (tính từ 500 xu khởi đầu, vé 2 giờ, chưa tính nhiệm vụ):

| Mốc | chăm | nửa idle nhanh | nửa idle |
|---|---:|---:|---:|
| Lưỡi số 5 + dây 1.5 (400 xu) | có sẵn | có sẵn | có sẵn |
| Lưỡi số 5 + cần carbon (950 xu) | 1,1 h (trước 0,5) | 1,5 h (trước 0,8) | 12 h, khoảng 2 ngày nếu có nhiệm vụ (trước 6 h) |
| Cả bộ đồ nghề (4780 xu) | 10 h (trước 5) | 15 h (trước 7) | rất lâu: khoảng 2–3 tuần chơi 2 giờ/ngày, chủ yếu nhờ nhiệm vụ |

## Còn chưa chắc

- Mô hình người chơi nửa idle là giả định (thời gian phản ứng, 30 s nhìn phao sau khi quăng, cách xả mồi). Lãi của họ nhạy với các giả định này hơn nhiều so với giá: trước khi đổi nhịp cá cắn, phản ứng trong 5–25 s thay vì 20–60 s là lãi gấp gần 10 lần; nay chỉ còn khoảng 1,7 lần.
- ~~Ở sông, người chơi nửa idle gần như không câu được gì~~: đã sửa bằng nhịp cá rỉa nhiều đợt (2026-11-27), nay lỡ khoảng 46 % lượt cắn.
- Cấp lên nhanh với người chơi chăm (cấp 4 sau khoảng 1–1,5 giờ). Muốn chậm lại thì phải sửa `catchXp`/`levelOf` (code), chưa làm.
- Bộ đồ trong số đo không lệch (dây không khoẻ hơn cần), nên không có ca gãy cần. Không tính việc đổi bài mồi giữa ca, câu ban đêm (lăng, ngạnh), hay người chơi kéo cá vụng hơn `fightUntilLandable`.

## Sau khi đổi nhịp cá cắn (2026-11-27)

Thay đổi trong sim (`src/sim/bite.ts`, hằng `REBITE`): cá không bị giật kịp thì không bỏ đi ngay. Cá nhả mồi, lượn 6–16 s rồi rỉa đợt mới, pha rỉa dài như đợt đầu, cửa sổ giật cùng cỡ. Tối đa 4 đợt kể cả đợt đầu; mỗi lần quay lại có 25 % cá hoảng bỏ đi hẳn; đợt nào mà cửa sổ giật rơi sau lúc mồi rã thì không có. Giật sớm (lúc cá đang rỉa) vẫn hỏng, giật lúc cá vừa nhả mồi giữa hai đợt là muộn, cá bỏ đi. Mỗi đợt rỉa báo động (tiêu đề tab, tiếng "tách", thông báo hệ thống) lại một lần. Con cá, cân nặng và các mốc của đợt đầu giữ nguyên với cùng seed, nên người chơi chăm không đổi gì.

Đo lại bằng script mới (cùng cách đo ở trên, 100 ca mỗi cấu hình; script cũ không còn nên đo lại cả cột "trước" để so cho công bằng). Ca ở sông và núi dài 2 giờ, đồ khởi đầu trừ khi ghi khác. "lỡ cắn" = tỉ lệ lượt có cá tới mà không móc được (giật sai, tới muộn, cá bỏ đi).

| Cấu hình | Kiểu | lỡ cắn (trước) | cá/h (trước) | bán/h | mồi/h | **lãi/h** (trước) | lỗ (trước) |
|---|---|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, vé 1 h | chăm | 7 % (7 %) | 39,7 (39,7) | 490 | 29 | **431** (431) | 0 % (0 %) |
| | nửa idle | 36 % (81 %) | 21,5 (7,4) | 262 | 25 | **207** (37) | 0 % (21 %) |
| | nửa idle nhanh | 19 % (31 %) | 33,2 (30,0) | 404 | 29 | **345** (312) | 0 % (0 %) |
| Hồ Đồng Xanh, đồ cấp 1, vé 2 h | chăm | 8 % (8 %) | 39,5 (39,5) | 480 | 28 | **426** (426) | 0 % (0 %) |
| | nửa idle | 36 % (81 %) | 21,6 (7,3) | 263 | 24 | **214** (42) | 0 % (11 %) |
| Bến sông làng, cám thơm | chăm | 8 % (8 %) | 36,2 (36,2) | 317 | 19 | **298** (298) | 0 % (0 %) |
| | nửa idle | 46 % (94 %) | 16,1 (2,0) | 139 | 16 | **123** (14) | 0 % (38 %) |
| | nửa idle nhanh | 24 % (50 %) | 27,5 (19,8) | 248 | 18 | **230** (198) | 0 % (0 %) |
| Hồ núi Mây, ngô chua, lửng, lưỡi 8 | chăm | 8 % (8 %) | 25,4 (25,4) | 474 | 19 | **455** (455) | 0 % (0 %) |
| | nửa idle | 49 % (89 %) | 12,1 (2,8) | 229 | 17 | **212** (39) | 0 % (7 %) |
| | nửa idle nhanh | 19 % (28 %) | 22,0 (20,1) | 409 | 19 | **390** (363) | 0 % (0 %) |

Cột "trước" khớp bảng "Sau khi chỉnh" ở trên trong vài phần trăm (nửa idle ở hồ 37 so với 30 xu/giờ, do mô hình người chơi viết lại).

Nhận xét:

- Chênh giữa chăm và nửa idle: ở hồ 1,9 lần theo cá, 2,1 lần theo lãi (trước 5,4 và 12 lần); ở sông 2,2 và 2,4 lần (trước 18 và 21 lần). Nằm trong khoảng 2–3 lần đặt ra.
- Người chơi chăm và nửa idle nhanh gần như không đổi: họ thường giật ngay đợt đầu.
- Hồ núi Mây lỡ nhiều hơn (49 %), có lẽ vì chờ cá lâu (45–160 s): cá thường tới khi mồi đã gần rã, nên còn ít đợt rỉa lại. Chưa đo tách riêng. Vẫn dưới 60 %.
- Không chỉnh giá: người chơi chăm giữ đúng mục tiêu 2–5 (lãi ~430 xu/giờ ở hồ, cả bộ đồ nghề sau ~10 giờ, sông ~0,7 lần hồ, núi ~1,05 lần). Hạ giá để kéo nửa idle về "vài chục xu" sẽ làm hỏng các mục tiêu này mà vẫn giữ nguyên tỉ lệ chênh, nên mục tiêu 1 được viết lại thay vì chỉnh giá.
- Nửa idle nay mua được lưỡi số 5 + cần carbon (cần thêm 450 xu) sau khoảng 2 giờ, cả bộ đồ nghề sau khoảng 20 giờ (trước: 12 giờ và vài tuần). Nửa idle cũng lên cấp nhanh hơn trước khoảng 3 lần (theo số cá); chưa đo xp riêng.

## Đồ trang trí (2026-11-27)

Chỉ đổi hình thức, không đụng sim, giá bán hay đồ nghề. Là chỗ tiêu xu cho người đã đủ đồ, nên giá đặt thấp hơn hẳn món nâng cấp đầu tiên (cần carbon 800 xu): một món đắt nhất bằng khoảng 35 phút người chơi chăm (~430 xu/giờ) hoặc hơn 1 giờ nửa idle (~210 xu/giờ). Mua cả 14 món bán được tốn 1 880 xu, khoảng 4,5 giờ chơi chăm.

| Ô | Món | Giá (xu) |
|---|---|---:|
| Màu phao | Phao kẹo bông | 100 |
| | Phao sọc lá mạ | 120 |
| | Phao tím chiều | 150 |
| | Phao huỳnh quang | 200 |
| Áo, nón | Sơ mi công sở | 80 |
| | Áo cam, nón xanh | 150 |
| | Áo rằn ri | 200 |
| Màu dây | Dây đỏ | 60 |
| | Dây trắng | 60 |
| | Dây xanh ngọc | 80 |
| Đệm ghế | Đệm xanh dương | 80 |
| | Đệm ca rô | 100 |
| Ô che | Ô che nắng xanh | 250 |
| | Ô cam | 250 |

Không bán, tặng theo thành tích: Nón lá vàng (Đầy rọng, bạc: 50 con), Phao tre mộc (Cần tre vẫn chiến, bạc: con 2 kg bằng cần tre), Dây vàng kim (Tiền bán cá, bạc: 10 000 xu), Áo kẻ sọc (Nhìn xuyên mặt nước, bạc: 20 con trong mặt cắt 2D), Ô sọc mưa (Đội mưa ngồi câu, bạc: 10 con lúc mưa), Phao đom đóm (Câu đêm, vàng: 50 con), Đệm hoa sen (Việc nào ra việc nấy, vàng: 150 nhiệm vụ).

Thành tích không thưởng xu, nên thu nhập theo giờ ở các bảng trên không đổi.

## Chỗ ngồi quanh hồ (2026-11-27)

Mỗi hồ có 4–5 chỗ ngồi (`seats` trong `content/locations.json`). Chỗ đầu tiên là chỗ mặc định, không lệch gì: số đo ở các bảng trên vẫn đúng ở chỗ đó (bản lưu cũ cũng vào chỗ này). Các chỗ khác lệch nhẹ qua đúng code sim (`src/sim/seat.ts`): đáy sâu nông (`bottomDepthCm`, dò đáy ra số khác), thời gian chờ cá (`waitMul`), trọng số loài (`tilt`, chỉ trong số loài sẵn có của hồ nên server vẫn nhận cá), bóng mát (`shadeC`: nước mát hơn 2 °C lúc 10–15 h trời nắng hoặc nhiều mây).

| Hồ | Chỗ | đáy | chờ | lệch loài |
|---|---|---:|---:|---|
| Hồ Đồng Xanh | Bờ đập giữa (mặc định) | 1,8 m | ×1 | |
| | Cửa cống nước vào | 1,6 m | ×0,97 | trôi, chim trắng ×1,4; chép ×1,1; rô phi, điêu hồng ×0,85 |
| | Gốc sì bóng mát | 1,75 m | ×1,04 | diếc ×1,6; điêu hồng ×1,2; rô phi ×0,9; bóng mát |
| | Góc sâu cuối hồ | 2,3 m | ×1,15 | trắm cỏ, mè hoa ×2; chép ×1,4; rô phi ×0,85 |
| | Bãi lau nước nông | 1,25 m | ×0,9 | rô phi ×1,25; điêu hồng ×1,2; chép ×0,6; trắm cỏ, mè hoa ×0,4 |
| Bến sông làng | Cầu tre bến làng (mặc định) | 2,4 m | ×1 | |
| | Cửa lạch đổ ra sông | 2,1 m | ×0,92 | mương ×1,3; chày ×1,4; ngạnh ×0,8; lăng ×0,7 |
| | Bụi tre rủ bóng | 2,3 m | ×1,04 | diếc, rô đồng ×1,4; mương ×0,9; bóng mát |
| | Vực nước xoáy | 3,2 m | ×1,15 | chép ×1,3; lăng ×1,2; ngạnh ×1,15; mương ×0,75 |
| Hồ núi Mây | Mỏm đá nhô (mặc định) | 4,2 m | ×1 | |
| | Chỗ suối đổ vào | 3,6 m | ×0,9 | diếc ×1,4; chép ×1,25; mè trắng ×0,85; trắm đen ×0,7 |
| | Dưới rặng thông | 4,0 m | ×1,04 | trắm cỏ ×1,3; chép ×1,2; mè trắng ×0,9; bóng mát |
| | Vịnh lau cạn | 3,0 m | ×0,92 | diếc ×1,5; chép ×1,2; mè trắng ×0,75; trắm đen ×0,5 |

Đo bằng script cũ (cùng cách đo ở đầu trang, 100 ca mỗi cấu hình, mỗi chỗ cùng 100 seed), thêm vòng lặp qua các chỗ ngồi; người chơi dò đáy lại ở chỗ mình ngồi, nhiệt độ nước tính cả bóng mát. Bảng đầy đủ:

| Cấu hình | Chỗ | Kiểu | lỡ cắn | cá/h | kg/h | bán/h | mồi/h | **lãi/h** | lỗ |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, vé 1 h | Bờ đập giữa | chăm | 7 % | 39,7 | 22,5 | 490 | 29 | **431** | 0 % |
|  |  | nửa idle | 36 % | 21,5 | 12,0 | 262 | 25 | **207** | 0 % |
|  |  | nửa idle nhanh | 19 % | 33,2 | 18,6 | 404 | 29 | **345** | 0 % |
|  | Cửa cống nước vào | chăm | 7 % | 39,3 | 22,9 | 497 | 29 | **438** | 0 % |
|  |  | nửa idle | 36 % | 21,5 | 12,3 | 267 | 25 | **212** | 0 % |
|  |  | nửa idle nhanh | 20 % | 32,7 | 18,9 | 410 | 28 | **351** | 0 % |
|  | Gốc sì bóng mát | chăm | 7 % | 37,5 | 20,8 | 480 | 28 | **422** | 0 % |
|  |  | nửa idle | 37 % | 20,2 | 11,3 | 259 | 24 | **205** | 0 % |
|  |  | nửa idle nhanh | 20 % | 31,0 | 17,0 | 392 | 28 | **335** | 0 % |
|  | Góc sâu cuối hồ | chăm | 8 % | 34,9 | 22,6 | 493 | 27 | **436** | 0 % |
|  |  | nửa idle | 38 % | 18,7 | 12,1 | 264 | 23 | **211** | 0 % |
|  |  | nửa idle nhanh | 20 % | 28,8 | 18,5 | 402 | 26 | **346** | 0 % |
|  | Bãi lau nước nông | chăm | 8 % | 43,9 | 22,3 | 484 | 32 | **422** | 0 % |
|  |  | nửa idle | 34 % | 24,7 | 12,5 | 275 | 27 | **218** | 0 % |
|  |  | nửa idle nhanh | 18 % | 37,1 | 18,8 | 409 | 31 | **348** | 0 % |
| Bến sông làng, cấp 2, cám thơm | Cầu tre bến làng | chăm | 8 % | 36,2 | 10,1 | 317 | 19 | **298** | 0 % |
|  |  | nửa idle | 46 % | 16,1 | 4,5 | 139 | 16 | **123** | 0 % |
|  |  | nửa idle nhanh | 24 % | 27,5 | 8,1 | 248 | 18 | **230** | 0 % |
|  | Cửa lạch đổ ra sông | chăm | 8 % | 39,9 | 10,0 | 296 | 21 | **276** | 0 % |
|  |  | nửa idle | 41 % | 19,1 | 5,0 | 149 | 17 | **133** | 0 % |
|  |  | nửa idle nhanh | 24 % | 30,2 | 8,1 | 240 | 19 | **221** | 0 % |
|  | Bụi tre rủ bóng | chăm | 8 % | 34,9 | 9,9 | 321 | 19 | **302** | 0 % |
|  |  | nửa idle | 48 % | 15,3 | 4,4 | 141 | 16 | **125** | 0 % |
|  |  | nửa idle nhanh | 24 % | 26,8 | 8,0 | 256 | 18 | **239** | 0 % |
|  | Vực nước xoáy | chăm | 8 % | 31,4 | 10,4 | 329 | 18 | **312** | 0 % |
|  |  | nửa idle | 54 % | 12,4 | 4,3 | 134 | 15 | **118** | 0 % |
|  |  | nửa idle nhanh | 26 % | 23,7 | 8,3 | 260 | 17 | **243** | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8 | Mỏm đá nhô | chăm | 8 % | 25,4 | 61,0 | 474 | 19 | **455** | 0 % |
|  |  | nửa idle | 49 % | 12,1 | 29,1 | 229 | 17 | **212** | 0 % |
|  |  | nửa idle nhanh | 19 % | 22,0 | 52,5 | 409 | 19 | **390** | 0 % |
|  | Chỗ suối đổ vào | chăm | 8 % | 25,5 | 61,4 | 483 | 19 | **464** | 0 % |
|  |  | nửa idle | 47 % | 12,6 | 30,2 | 241 | 17 | **224** | 0 % |
|  |  | nửa idle nhanh | 19 % | 22,1 | 52,9 | 419 | 19 | **400** | 0 % |
|  | Dưới rặng thông | chăm | 8 % | 24,8 | 60,6 | 496 | 19 | **478** | 0 % |
|  |  | nửa idle | 49 % | 11,9 | 28,9 | 239 | 17 | **222** | 0 % |
|  |  | nửa idle nhanh | 19 % | 21,5 | 51,8 | 423 | 18 | **405** | 0 % |
|  | Vịnh lau cạn | chăm | 8 % | 24,7 | 60,0 | 474 | 19 | **455** | 0 % |
|  |  | nửa idle | 49 % | 11,8 | 28,1 | 223 | 17 | **206** | 0 % |
|  |  | nửa idle nhanh | 19 % | 21,3 | 51,2 | 407 | 18 | **389** | 0 % |

Lãi/giờ so với chỗ mặc định (chăm / nửa idle / nửa idle nhanh):

- Hồ Đồng Xanh: cống +2 / +2 / +2 %, gốc sì −2 / −1 / −3 %, góc sâu +1 / +2 / 0 %, bãi lau −2 / +5 / +1 %.
- Bến sông: cửa lạch −7 / +8 / −4 %, bụi tre +1 / +2 / +4 %, vực xoáy +5 / −4 / +6 %.
- Hồ núi Mây: suối đổ +2 / +6 / +3 %, rặng thông +5 / +5 / +4 %, vịnh lau 0 / −3 / 0 %.

Mọi chỗ nằm trong ±8 % chỗ mặc định. Không chỗ nào nhất ở cả ba kiểu người chơi: ở hồ dịch vụ cống nhỉnh nhất với người chơi chăm và nửa idle nhanh, bãi lau nhỉnh nhất với nửa idle; ở sông vực xoáy hợp người chăm, cửa lạch hợp người nửa idle; ở núi rặng thông nhỉnh nhất khi chăm, suối đổ khi nửa idle. Chênh lệch nhỏ cỡ sai số đo (100 ca), nên chọn chỗ là chọn kiểu câu (cá nhiều mà nhỏ, hay ít mà to, cá to cần lưỡi to) chứ không phải chọn chỗ "đúng". Đợt chỉnh trước khi chốt: cống ban đầu chờ ×0,9 và trôi, chim trắng ×1,6 thì hơn mặc định 6–11 % ở cả ba kiểu, nên hạ xuống; vực xoáy ban đầu lăng ×1,6, ngạnh ×1,4 thì hơn 13 % với người chăm, nên hạ. Unit test `src/sim/seat.test.ts` kiểm thêm một thước đo nhanh tất định (tốc độ ≈ 1/chờ, giá trị một con ≈ trung bình giá × cân thường gặp): không chỗ nào vừa nhanh nhất vừa đắt nhất, thu nhập ước tính trong ±12 %.

Hàng xóm (NPC) chỉ để ngắm và nói chuyện: không bán cá, không ảnh hưởng sim hay thu nhập.

## Quán nước (2026-11-27)

Đồ ăn uống chỉ để vui (`content/stall.json`): mua xong thì có cốc để cạnh ghế (nửa giờ) và một câu cảm thán, không có tác dụng gì tới câu (unit test chạy cùng lượt câu có và không có món, kết quả y hệt).

| Món | Giá (xu) |
|---|---:|
| Trà đá | 5 |
| Nước mía | 10 |
| Ngô luộc | 10 |
| Cà phê sữa đá | 15 |
| Bánh mì pa tê | 20 |

Món đắt nhất bằng khoảng 3 phút người chơi chăm (~430 xu/giờ) hoặc 6 phút nửa idle. Uống một cốc mỗi ca 2 giờ tốn chưa tới 2 % lãi, nên không tính vào các bảng thu nhập.

## Độ bền cần (2026-12-01)

Cần mòn sau mỗi trận kéo (`src/sim/wear.ts`), sửa tốn xu, mòn hết thì gãy và phải mua lại. Mới thêm "Cành tre + dây thẻo" miễn phí, luôn có trong túi; cần tre 3m6 nay giá 200 xu nhưng người mới vẫn được tặng, nên 500 xu khởi đầu và mục tiêu 2 ở trên không đổi.

| Cần | Giá (xu) | Sức | Độ bền (điểm) | Sửa (xu/điểm) |
|---|---:|---:|---:|---:|
| Cành tre + dây thẻo | 0 | 0,7 | 8 | không sửa, gãy thì bẻ cành khác |
| Cần tre 3m6 | 200 (tặng người mới) | 1,0 | 150 | 0,53 |
| Cần carbon 4m5 | 800 | 1,3 | 400 | 0,8 |
| Cần cứng 5m4 | 2200 | 1,7 | 1000 | 0,88 |

Một trận kéo cá ~0,6 kg bằng cần tre, kéo đúng bài, mòn ~1 điểm; cá to so với cần, dây căng nặng, quá tải, suýt gãy thì mòn thêm. Đo tất định (`src/game/durability.test.ts`, người chơi chăm ở Hồ Đồng Xanh, kéo như `fightUntilLandable`): một ca 2 giờ còn ~37 % cần tre; không sửa thì gãy sau ~143 trận (~3,5 giờ chăm); sửa cuối mỗi ca tốn ~4,5 % tiền bán cá (~22 xu/giờ), nên lãi theo giờ ở các bảng trên giảm chừng 5 %. Cành tre gãy sau 2–8 trận, vẫn vớt được gần hết cá. Chưa đo bằng script 100 ca, chưa đo ở sông và núi.

## Hai kiểu xả mồi (2026-12-01)

Thay một kiểu xả bằng hai (`src/sim/chum.ts`): ổ đáy (+0,30 mỗi lần, nửa đời 15 phút, 3 lần móc) hợp mồi nằm đáy; cột lửng (+0,50, nửa đời 5 phút, 2 lần móc) hợp mồi treo lửng, và có cột thì cá tầng giữa đôi khi đớp ngay lúc mồi vừa rơi tới. Xả sai tầng làm cá tới chậm hơn cả không xả. Đo bằng `src/sim/chumShift.ts` (mô hình gọn hơn script ở trên: người chơi chăm, móc trúng đợt đầu, kéo cá 15 s + 20 s/kg; nên số cá/giờ thấp hơn bảng trên một chút), 60 ca 2 giờ mỗi cấu hình:

| Cấu hình | không xả | trước (một kiểu) | xả đúng kiểu | xả sai kiểu | đúng/sai |
|---|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, mồi nằm đáy | 30,6 | 35,8 | 36,8 (đáy) | 27,3 (cột) | 1,35 |
| Hồ Đồng Xanh, lửng 10 cm | 25,6 | 30,6 | 31,5 (cột) | 23,2 (đáy) | 1,36 |
| Bến sông làng, nằm đáy, cám thơm | 27,6 | 33,7 | 33,9 (đáy) | 23,4 (cột) | 1,45 |
| Hồ núi Mây, lửng 10 cm, mè trắng | 13,9 | 20,0 | 22,0 (cột) | 10,9 (đáy) | 2,02 |

Người chơi xả đúng kiểu câu được ngang trước (Hồ núi Mây hơn 10 %), tốn ít lần móc cho xả hơn (~18–20 so với ~22 mỗi giờ), nên lãi/giờ ở các bảng trên gần như không đổi.
