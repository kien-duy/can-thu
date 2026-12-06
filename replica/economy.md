# Kinh tế: đo thu nhập theo giờ và mục tiêu

Đo ngày 2026-11-27 (TODO mục 3, "ca 2 tiếng chơi chăm kiếm khá nhiều xu").

## Cách đo

Một script tạm (không nằm trong repo) chạy đúng `reduce` của `src/sim/game.ts` và các hàm của `src/game/player.ts`, 100 ca mỗi cấu hình, mỗi ca một seed, một ngày thời tiết (`weatherFor`) và một giờ bắt đầu trong giờ hành chính (8–16 h). Người chơi đã dò đáy (`soundBottom`), trộn đúng bài mồi cho loài chính ở điểm câu, xả 2–3 nắm mồi mở ổ đầu ca rồi xả thêm khi ổ nhạt. Kéo cá giống `fightUntilLandable` trong `tests/e2e/helpers.ts`: cứ 120 ms nhìn một lần, ghì khi độ căng dưới 0,7, dòng cần ngược hướng cá chạy. Hết ca thì bán cả rọng. Tiền mồi tính theo số lần móc đã dùng (chậu dư mang sang ca sau). Ba kiểu người chơi:

- **chăm**: ngồi nhìn phao suốt, giật đúng cửa sổ 92 % số lần, quăng lại ngay;
- **nửa idle**: đang làm việc. Quăng xong nhìn phao thêm 30 s; sau đó chỉ quay lại khi có báo rỉa, chậm 20–60 s, giật đúng 85 %. Mồi rã mà không có cá thì 0–5 phút sau mới để ý;
- **nửa idle nhanh**: như trên nhưng quay lại sau 5–25 s.

Cột "lỗ" = tỉ lệ số ca bị lỗ. Lãi = tiền bán − vé − mồi. Số liệu là trung bình **mỗi giờ thật**, đo trước khi game chạy nhanh gấp đôi (2026-12-02, `src/sim/speed.ts`); nay một giờ ở đây là một giờ game, bằng 30 phút thật. Số đo sau x2, khi cả ba hồ đều bán vé, ở mục cuối "Vé ở cả ba hồ"; mô hình đo nay nằm trong repo (`src/game/economy.ts`, `npm run economy`).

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
4. Sông (cấp 2, miễn phí; từ 2026-12-02 có vé, xem mục cuối): khoảng 0,6–0,7 lần hồ dịch vụ. Đổi lại không mất vé, không giới hạn giờ, có loài riêng.
5. Hồ núi Mây (cấp 4, miễn phí; từ 2026-12-02 có vé): ngang hoặc hơn hồ dịch vụ một chút (khoảng 1,1 lần), không gấp đôi.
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

## Vé ở cả ba hồ, sau x2 (2026-12-02)

Chủ dự án chốt 2026-12-02: Bến sông làng và Hồ núi Mây cũng bán vé theo giờ như Hồ Đồng Xanh (1/2/4 giờ game = 30 phút/1 tiếng/2 tiếng thật), hết vé là hết ca; giá theo thu nhập từng chỗ (sông rẻ hơn hồ dịch vụ, hồ núi đắt hơn) để lãi mỗi giờ thật gần nhau; đặt lại giá vé hồ dịch vụ sau x2 cùng lượt.

### Cách đo

Script tạm cũ không còn, nên viết lại mô hình theo đúng mô tả ở đầu trang, lần này để trong repo: `src/game/economy.ts` (unit test `economy.test.ts`), in bảng bằng `npm run economy` (`--free`: coi như không mất vé, `--slow`: tốc độ cũ, `--n`: số ca). Chạy `reduce` của `src/sim/game.ts` với `timeScale` của game (0,5), theo giờ thật; kéo cá như `fightUntilLandable`; hết vé là hết ca (con đang kéo dở được kéo nốt, lượt đang chờ thì mất); bán cả rọng theo `saleFactor`. 100 ca mỗi cấu hình, mỗi ca một seed, một ngày thời tiết, giờ bắt đầu 8–16 h, chỗ ngồi mặc định. Ba cấu hình như các bảng trên: hồ dịch vụ đồ cấp 1, mồi rô phi, xả đáy; sông cám thơm, xả đáy; hồ núi ngô chua, câu lửng, lưỡi số 8, xả cột (cần tre, dây 1.0). Khác số đo cũ ở hai chỗ:

- có cột **sửa/h**: tiền sửa cần mòn trong ca (`src/sim/wear.ts`, có từ 2026-12-01). Người chơi sửa ngay khi game báo cần sắp gãy, cuối ca sửa nốt. Lãi = bán − vé − mồi − sửa;
- xả đúng kiểu cho từng hồ (hai kiểu xả có từ 2026-12-01).

Kiểm mô hình với số đo cũ (`--slow`, tốc độ cũ, vé 2 giờ, lãi chưa trừ sửa để so được): hồ dịch vụ chăm 38 cá/h (cũ 39,7), bán 471 xu/h (490), nửa idle 22,5 cá/h (21,5), nửa idle nhanh 32 (33,2); sông chăm 34,4 (36,2), nửa idle 16,2 (16,1); hồ núi chăm 28 (25,4), bán 538 (474), nửa idle 15,8 (12,1). Khớp trong 5 % ở hồ dịch vụ và sông; ở hồ núi mô hình mới được hơn 10–30 %, chủ yếu nhờ xả cột (số cũ đo trước khi có hai kiểu xả).

Theo mô hình này, sau x2 một vé "1 giờ" (30 phút thật) ở hồ dịch vụ được ~31 con với người chơi chăm (ghi chú trong TODO đo bằng `chumShift.ts` ra ~26: script đó tính trận kéo 15 s + 20 s mỗi kg, chậm hơn trận kéo thật trong sim).

### Trước khi đặt giá (sau x2; hồ dịch vụ 30/50/90 xu, sông và núi không mất vé)

Lãi mỗi giờ thật, ca 2 giờ game (1 tiếng thật):

| Hồ | chăm | nửa idle nhanh | nửa idle |
|---|---:|---:|---:|
| Hồ Đồng Xanh (vé 50 xu) | 636 | 544 | 443 |
| Bến sông làng (không vé) | 462 (0,73×) | 345 (0,63×) | 190 (0,43×) |
| Hồ núi Mây (không vé) | 776 (1,22×) | 569 (1,05×) | 311 (0,70×) |

Không tính vé thì ba hồ được (chăm / nhanh / nửa idle): hồ dịch vụ 686 / 594 / 493, sông 462 / 345 / 190, hồ núi 776 / 569 / 311. Hồ núi hơn hồ dịch vụ ~90 xu/giờ với người chơi chăm nhưng kém hẳn với người nửa idle (lỡ 55 % lượt cắn, cá tới chậm); sông kém ở mọi kiểu người chơi, nhất là nửa idle (cá nhỏ, 7 kg/giờ, lỡ 52 %).

### Giá chọn

| Hồ | 1 giờ (30 phút thật) | 2 giờ (1 tiếng thật) | 4 giờ (2 tiếng thật) | trước |
|---|---:|---:|---:|---|
| Bến sông làng | 15 | 25 | 45 | không vé |
| Hồ Đồng Xanh | 25 | 40 | 75 | 30 / 50 / 90 |
| Hồ núi Mây | 40 | 70 | 120 | không vé |

Cách chọn:

- **Hồ dịch vụ**: giữ tỉ lệ vé / tiền bán của người chơi chăm như trước x2. Trước x2 một vé 1 giờ bán được ~470 xu, nay ~385 xu (vé ngắn đi một nửa, cá không tới nhanh gấp đôi vì trận kéo theo giờ thật), tức ×0,82: 30 → 25, 50 → 40, 90 → 75. Lãi mỗi giờ thật tăng ~10 xu.
- **Sông**: cùng tỉ lệ vé / tiền bán như hồ dịch vụ (~5 % khi chăm), nên rẻ hơn theo đúng phần sông kiếm ít hơn: 0,6 lần giá hồ dịch vụ. Sông chăm còn 0,68 lần hồ dịch vụ, nằm trong mục tiêu 4 (0,6–0,7).
- **Hồ núi**: vé lấy lại phần lớn chỗ hơn hồ dịch vụ của người chơi chăm, để còn ~1,1 lần (mục tiêu 5), không đẩy xa hơn nữa vì người nửa idle ở hồ núi đã kém hồ dịch vụ: 1,6–1,75 lần giá hồ dịch vụ.
- Cả ba cùng một khung: vé 4 giờ mỗi giờ bằng 0,75 lần vé 1 giờ (trước đây hồ dịch vụ cũng vậy), giá chia hết cho 5.

### Sau khi đặt giá

Lãi mỗi giờ thật, ca 2 giờ game (trong ngoặc: so với hồ dịch vụ cùng kiểu người chơi; số trước khi đặt giá ở bảng trên):

| Hồ | chăm | nửa idle nhanh | nửa idle |
|---|---:|---:|---:|
| Hồ Đồng Xanh (vé 40 xu) | 646 (trước 636) | 554 (544) | 453 (443) |
| Bến sông làng (vé 25 xu) | 437 (0,68×) | 320 (0,58×) | 165 (0,36×) |
| Hồ núi Mây (vé 70 xu) | 706 (1,09×) | 499 (0,90×) | 241 (0,53×) |

Bảng đầy đủ (`npm run economy`):

| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | **lãi/h** | lãi/ca | lỡ | lỗ |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | chăm | 31,4 | 62,7 | 35,3 | 767 | 50 | 52 | 38 | **626** | 313 | 11 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle nhanh | 27,3 | 54,6 | 32 | 692 | 50 | 51 | 34 | **557** | 278 | 21 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle | 23,5 | 46,9 | 26,1 | 564 | 50 | 50 | 29 | **435** | 217 | 28 % | 4 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | chăm | 62,5 | 62,5 | 35,6 | 772 | 40 | 49 | 38 | **646** | 646 | 10 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle nhanh | 54,2 | 54,2 | 31,3 | 675 | 40 | 48 | 33 | **554** | 554 | 20 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle | 46,1 | 46,1 | 26,3 | 567 | 40 | 46 | 28 | **453** | 453 | 28 % | 4 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | chăm | 126 | 63 | 36 | 780 | 38 | 47 | 38 | **658** | 1.316 | 9 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle nhanh | 108,4 | 54,2 | 31,2 | 672 | 38 | 46 | 33 | **556** | 1.112 | 19 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle | 92,4 | 46,2 | 26,6 | 576 | 38 | 44 | 28 | **466** | 932 | 27 % | 3 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | chăm | 29,3 | 58,6 | 16,5 | 517 | 30 | 36 | 27 | **424** | 212 | 11 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | nửa idle nhanh | 21,6 | 43,1 | 12,6 | 389 | 30 | 35 | 21 | **304** | 152 | 30 % | 2 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | nửa idle | 13,6 | 27,2 | 8 | 249 | 30 | 32 | 14 | **173** | 87 | 50 % | 6 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | chăm | 58,8 | 58,8 | 16,5 | 522 | 25 | 34 | 27 | **437** | 437 | 10 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | nửa idle nhanh | 43 | 43 | 12,8 | 397 | 25 | 32 | 20 | **320** | 320 | 29 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | nửa idle | 25,6 | 25,6 | 7,4 | 231 | 25 | 29 | 12 | **165** | 165 | 52 % | 3 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | chăm | 117,9 | 58,9 | 16,9 | 528 | 23 | 32 | 27 | **446** | 893 | 9 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | nửa idle nhanh | 85,9 | 43 | 12,8 | 397 | 23 | 31 | 20 | **324** | 648 | 28 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | nửa idle | 50,7 | 25,4 | 7,4 | 230 | 23 | 28 | 12 | **168** | 335 | 52 % | 1 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | chăm | 23,1 | 46,1 | 110 | 862 | 80 | 39 | 73 | **670** | 335 | 11 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle nhanh | 17,6 | 35,1 | 85 | 653 | 80 | 38 | 56 | **479** | 239 | 29 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle | 10,1 | 20,1 | 50,1 | 396 | 80 | 35 | 33 | **247** | 124 | 55 % | 4 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | chăm | 46,4 | 46,4 | 113,7 | 888 | 70 | 38 | 74 | **706** | 706 | 10 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle nhanh | 34,9 | 34,9 | 85,2 | 661 | 70 | 37 | 55 | **499** | 499 | 29 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle | 19,6 | 19,6 | 48,3 | 377 | 70 | 34 | 31 | **241** | 241 | 55 % | 1 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | chăm | 93,5 | 46,7 | 114,3 | 890 | 60 | 37 | 75 | **718** | 1.436 | 9 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle nhanh | 69,8 | 34,9 | 84,2 | 657 | 60 | 36 | 55 | **506** | 1.011 | 28 % | 0 % |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle | 39,1 | 19,5 | 48,1 | 373 | 60 | 34 | 31 | **248** | 497 | 55 % | 0 % |

Nhận xét:

- Vé chỉ là 4–9 % tiền bán của người chơi chăm, 7–20 % của người nửa idle (cao nhất ở hồ núi). Ca lỗ: gần như chỉ người nửa idle, vé 1 giờ: 4–6 % số ca ở cả ba hồ; vé dài hơn thì ≤ 4 %.
- Vé dài rẻ hơn mỗi giờ nhưng khác biệt nhỏ (hồ dịch vụ chăm 626 → 646 → 658 xu/giờ), vì vé chỉ là phần nhỏ của chi phí.
- Chênh giữa hai kiểu người chơi ở sông và hồ núi không do vé: người nửa idle lỡ 52–55 % lượt cắn ở đó (hồ dịch vụ 28 %). Vé chỉ dời cả cột lên xuống. Xem mục 🙋 trong TODO.
- Tiền sửa cần ở hồ núi (~75 xu/giờ khi chăm, cá 2–3 kg trên cần tre) lớn hơn tiền vé; người có cần carbon thì ít hơn.
- Người mới: 500 xu khởi đầu mua được 20 vé 1 giờ ở hồ dịch vụ; một vé 1 giờ lãi ~310 xu khi chăm, ~215 xu khi nửa idle. Hết xu (dưới 25 xu) thì chủ hồ dịch vụ cho ghi sổ một ca 30 phút (có từ trước); ở sông và hồ núi không ghi sổ, màn chọn chỉ về hồ dịch vụ.

## Bán hay thả từng con (2026-12-02)

Bảng hết ca cho chọn bán hay thả từng con (`src/game/keepnet.ts`). Mặc định vẫn bán hết, nên các bảng thu nhập ở trên không đổi. Giá bán không đổi.

- Kinh nghiệm khi thả: trước `max(1, round(gam / 300))`; nay `max(1, round(gam / 250))`, × 2 nếu loài hiếm ở hồ đó (trọng số dưới 6 % tổng trọng số loài của hồ), × 2 nếu cá khủng (từ nửa cân lớn nhất của loài). Loài Sách Đỏ (`mustRelease`) luôn phải thả, tính là hiếm.
- Tỉ giá cho "Tự chọn" (`XP_TO_XU`): số xu bán được cho mỗi điểm kinh nghiệm câu cá ở chính hồ đó. Hồ Đồng Xanh 2, Bến sông làng 2,5, Hồ núi Mây 0,8. Bằng nhau thì bán.

`npm run economy -- --release` (100 ca, vé 2 giờ, mỗi giờ thật; "kn câu" chưa tính +50 mỗi loài mới):

| Cấu hình | Kiểu | bán hết xu/h | kn câu/h | xu/kn | thả hết kn/h (cũ → mới) | Tự chọn: xu/h | kn thả/h | thả | lên cấp 4 (giờ): bán hết → Tự chọn |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | chăm | 772 | 358 | 2,2 | 124 → 202 | 705 | 40 | 3 % | 1,5 → 1,4 |
| | nửa idle nhanh | 675 | 316 | 2,1 | 109 → 183 | 610 | 41 | 3 % | 1,7 → 1,5 |
| | nửa idle | 567 | 265 | 2,1 | 91 → 150 | 519 | 30 | 2 % | 2 → 1,8 |
| Bến sông làng, cấp 2, cám thơm, xả đáy | chăm | 522 | 209 | 2,5 | 82 → 113 | 485 | 36 | 47 % | 2,6 → 2,2 |
| | nửa idle nhanh | 397 | 159 | 2,5 | 62 → 87 | 369 | 27 | 46 % | 3,4 → 2,9 |
| | nửa idle | 231 | 93 | 2,5 | 37 → 50 | 215 | 15 | 47 % | 5,8 → 5 |
| Hồ núi Mây, cấp 4, ngô chua, lửng, lưỡi 8, xả cột | chăm | 888 | 1.138 | 0,8 | 380 → 588 | 775 | 165 | 7 % | 0,5 → 0,4 |
| | nửa idle nhanh | 661 | 852 | 0,8 | 284 → 441 | 570 | 133 | 7 % | 0,6 → 0,5 |
| | nửa idle | 377 | 483 | 0,8 | 161 → 250 | 325 | 76 | 7 % | 1,1 → 1 |

Ở sông "Tự chọn" thả gần nửa số cá nhưng chỉ mất ~7 % tiền bán: gần hết là mương con dưới 100 g (bán được 1 xu, thả được 1 xp ≈ 2,5 xu). Một tỉ giá chung 2 xu cho cả ba hồ thì ở hồ núi "Tự chọn" thả 70 % số cá và mất 520 xu/giờ (xem mục 🙋 trong TODO.md).

## Cá hiếm, rất hiếm, huyền thoại (2026-12-02)

Chủ dự án chốt 2026-12-02: thêm 12 loài cá nước ngọt Việt Nam thật, chia ba bậc hiếm, cộng hạng cỡ "trắm đen khủng".
Cá hiếm để thêm hồi hộp, không được thành nguồn thu chính. Code: `src/sim/rarity.ts`, test và số đo: `src/sim/rarity.test.ts`.

### Tỉ lệ

Tỉ lệ = phần số lượt cá cắn ở hồ, trung bình đều 24 giờ, chỗ ngồi mặc định, đồ trung tính (trọng số hồ × giờ ăn,
`tierShares`). Trọng số trong `content/locations.json` chọn để mỗi loài đúng mức:

| Bậc | mỗi loài | trọng số ở hồ (tổng loài thường mỗi hồ 11–15) |
|---|---:|---|
| hiếm | ~1 % (đo 0,98–1,03 %) | 0,13–0,16 |
| rất hiếm | ~0,1 % (đo 0,097–0,103 %) | 0,011–0,016 |
| huyền thoại | ≤ 0,01 % (đo 0,000–0,005 %) | 0,00007–0,0008 |

Ở hồ dịch vụ ~60 cá cắn mỗi giờ thật khi chăm, nên mỗi loài hiếm chừng 1 con mỗi 1,5–2 giờ (nhưng cá trê, cá chình,
lăng chấm ăn đêm, cá hồi chỉ ăn khi nước mát: ban ngày ít hơn nhiều).

Huyền thoại: trọng số rất nhỏ, đủ mọi điều kiện (`hunt` trong species.json: giờ, chỗ ngồi, mồi nằm đáy, mồi hợp, thời
tiết) thì nhân `boost` (100; rô phi bạch tạng 60). Trắm đen khủng: cỡ thường của trắm đen chặn dưới 20 kg (trước: tới
25 kg), con 20–35 kg chỉ ra khi rút trúng 0,04 % lượt trắm đen cắn, đủ điều kiện thì 1,2 %. Đo bằng sim (đúng cách
gợi ý trong Sổ tay; trong ngoặc là thiếu một điều kiện):

| Huyền thoại | đủ điều kiện | thiếu một điều kiện |
|---|---:|---|
| Rô phi bạch tạng (bãi lau, 5–7 h, nắng, mồi rô phi) | 0,36 % | 0,004–0,007 % |
| Cá anh vũ (cửa lạch, 5–7 h, âm u/mưa/sương, cám thơm) | 0,34 % | 0,001–0,004 % |
| Cá chiên (vực xoáy, 21–3 h, giun/ốc) | 0,36 % | 0,001–0,004 % |
| Cá tầm (chỗ suối đổ vào, 4–6 h, ốc) | 0,35 % | 0,001–0,003 % |
| Trắm đen khủng (mỏm đá, 18–20 h, ốc) | 0,37 % | 0,008–0,009 %; cả ngày mồi ngô chua 0,002 % |

0,35 % là chừng một con mỗi 5 giờ ngồi đúng chỗ đúng giờ; ngoài giờ đó gần như không bao giờ.

### Giá

Giá mỗi kg chọn sao cho thu nhập mỗi giờ lệch dưới ~5 % (giá đời thật cao hơn nhiều so với rô phi; trong game kéo
lại cho cân): cá lóc 35, cá trê 35, chép koi 70, rô phi bạch tạng 150, cá chình hoa 70, cá bỗng 50, lăng chấm 100,
cá hồi vân 80, chép kính 45, cá tầm 60 xu/kg. Cá anh vũ và cá chiên (Sách Đỏ, `mustRelease`) không bán được:
`salePrice` trả 0, `sell` bỏ qua, hết ca chọn bán thì hai loài này vẫn được thả (kinh nghiệm thả cá + 150 xp mỗi con).

### Trước và sau

`npx tsx scripts/economy.ts --n 300` (300 ca mỗi cấu hình cho đỡ nhiễu; trước = HEAD 614ce05). Lãi mỗi giờ thật, ca 2 giờ game:

| Hồ | chăm | nửa idle nhanh | nửa idle |
|---|---:|---:|---:|
| Hồ Đồng Xanh | 652 → 663 (+1,7 %) | 549 → 557 (+1,5 %) | 451 → 458 (+1,6 %) |
| Bến sông làng | 446 → 461 (+3,4 %) | 307 → 311 (+1,3 %) | 163 → 166 (+1,8 %) |
| Hồ núi Mây | 698 → 695 (−0,4 %) | 490 → 483 (−1,4 %) | 237 → 226 (−4,6 %) |

Cả bảng (vé 1, 2, 4 giờ): hồ dịch vụ +1,5…+3,0 %, sông 0…+4,2 %, hồ núi −0,3…−6,6 % (nửa idle vé 1 giờ, chỉ ~10 cá
mỗi ca nên nhiễu lớn). Phần thêm ở sông chủ yếu từ cá chình hoa và cá bỗng; phần bớt ở hồ núi là do chặn cỡ thường
của trắm đen dưới 20 kg (con 20–25 kg trước đây ra ~4 % lượt trắm đen cắn, nay thành huyền thoại). Đo riêng bằng
cách tắt hết loài mới: hồ dịch vụ +1,7 %, sông +3,4 %, hồ núi 0 % là phần của cá mới.

## Cần theo độ H, hồ chia theo cỡ cá (2026-12-03)

Cần có độ H (`ratingH`, content/gear.json), `src/sim/rodFit.ts` đưa cân nặng thật của con cá vào trận kéo: cá nặng hơn
sức cần (`rodMaxG`: 750 g mỗi H tới 4H, rồi thêm 2 kg mỗi H; 3H 2,25 kg, 6H 7 kg, 10H 15 kg, 25H 45 kg) thì sức chịu
của cần giảm (× (sức ÷ cân)^0,5, sàn 0,4) và mỗi nhịp cá vùng chạy có 12 % × (cân ÷ sức − 1) cơ hội gãy cần / đứt
thẻo (trần 35 %); cá nhẹ hơn 1/10 sức cần thì phao báo nhỏ đi tới 35 % và nhịp vùng đầu có tới 15 % cơ hội tuột cá.
Hồ Đồng Xanh chỉ còn cá dưới 3 kg (bỏ trắm cỏ, mè hoa); sông có thêm đuôi cá to (chép tới 12 kg, lăng tới 15 kg, trắm
cỏ, trắm đen hiếm); thêm Hồ Đầm Sen (cá 3–15 kg) và Hồ Vực Rồng (cá 15–40 kg). Hồ có `weightG` riêng cho loài trong
locations.json (sim/bite.ts `weightRange`); hồ núi Mây ghi lại đúng cân tối đa cũ nên y như trước.

Cấu hình đo (`ECON_SETUPS`): hồ núi Mây nay đo bằng cần cứng 5m4 (10H) và dây 2.5 thay cho cần tre, dây 1.0 (người cấp 4
không câu cá 2–12 kg bằng cần 3H nữa); Hồ Đầm Sen cấp 3 cần 10H, dây 2.5, lưỡi 8, ngô chua, lửng, xả cột; Hồ Vực Rồng
cấp 4 cần 15H (to nhất mua được ở cấp 4), dây 2.5, lưỡi 8, mồi mè chua, lửng, xả cột.

`npm run economy` (100 ca), lãi mỗi giờ thật, vé 2 giờ, trước (HEAD 83ed79d) → sau:

| Hồ | vé 2 giờ | chăm | nửa idle nhanh | nửa idle | cá/giờ (chăm) | kg/giờ |
|---|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh | 40 | 664 → 609 | 554 → 527 | 469 → 444 | 62 → 64 | 36 → 33 |
| Bến sông làng | 25 | 465 → 409 | 319 → 281 | 172 → 143 | 59 → 54 | 17 → 16 |
| Hồ Đầm Sen (mới) | 170 | 679 | 547 | 370 | 46 | 272 |
| Hồ núi Mây | 70 | 709 → 679 | 489 → 471 | 232 → 231 | 46 → 44 | 114 → 108 |
| Hồ Vực Rồng (mới) | 210 | 761 | 462 | 189 | 40 | 786 |

- Hồ Đồng Xanh −8 %: mất trắm cỏ, mè hoa (cá đắt nhất hồ), chép chặn 3 kg. Sông −12 %: chép, lăng, trắm to trên cần
  tre 3H hay gãy, đứt (lỡ 9 → 17 %); người chơi cấp 2 mua cần carbon 6H thì đỡ. Hồ núi Mây −4 % vì đổi cấu hình đo.
- Hai hồ mới: cá nặng gấp 8 và 24 lần Hồ Đồng Xanh mỗi giờ nên `saleFactor` thấp (0,15 và 0,08: chủ hồ mua lại cá to
  giá rẻ) và vé đắt (170 và 210 xu vé 2 giờ). Người chăm: Đầm Sen 1,11 lần Hồ Đồng Xanh, Vực Rồng 1,25 lần (cấp 4,
  ngang hồ núi Mây 1,12). Nửa idle ở Vực Rồng chỉ 0,25 lần người chăm (lỡ 60 %, 4 % số ca lỗ), như hồ núi Mây.
- Vé 4 giờ mỗi giờ bằng 0,75–0,76 lần vé 1 giờ, như ba hồ cũ.
- Kinh nghiệm: cá to nên `catchXp` (1 điểm mỗi 100 g) rất nhiều: Đầm Sen ~2.700, Vực Rồng ~7.900 mỗi giờ thật (Hồ
  Đồng Xanh 330). Tỉ giá "Tự chọn" (`XP_TO_XU`): Đầm Sen 0,36, Vực Rồng 0,15 xu mỗi điểm.
- Giá vé tính trên giá cá gốc (`salePrice`), chưa có biến động giá theo ngày.

## "Tự động trộn": bài mẫu 80 % so với tự trộn (2026-12-03)

Chủ dự án chốt: bài mẫu (`templateMix`, `src/game/recipes.ts`) hợp vị tối đa 80 %, người tự trộn tay đúng bài lên gần
100 %. Mô hình kinh tế có thêm cách trộn mồi (`EconConfig.mix`, `econBowl` trong `src/game/economy.ts`): `recipe` = bài
cố định như các bảng trên; `auto` = "Tự động trộn", bài mẫu cho loài chính của hồ lúc đầu ca (trọng số × giờ ăn, chỗ
ngồi mặc định) với nước hôm đó; `best` = bài tự trộn sát nhất cho cùng loài (≤ 9 muỗng, không trần, 86–100 %). Cùng đồ
nghề, xả mồi, seed. Tiền mồi tính theo số muỗng của bài.

`npm run economy -- --mix` (100 ca, vé 2 giờ), lãi mỗi giờ thật (xu):

| Cấu hình | Kiểu | bài cố định | Tự động trộn | tự trộn sát nhất | chênh xu/h | chênh % | cá/h tự động → tự trộn |
|---|---|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | chăm | 612 | 616 | 654 | 38 | 6 % | 63,4 → 70,4 |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | nửa idle nhanh | 521 | 526 | 608 | 82 | 16 % | 54,8 → 65,5 |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | nửa idle | 394 | 444 | 585 | 141 | 32 % | 47,2 → 63,6 |
| Bến sông làng, cấp 2, cám thơm, xả đáy | chăm | 413 | 374 | 371 | -3 | -1 % | 47,6 → 54,9 |
| Bến sông làng, cấp 2, cám thơm, xả đáy | nửa idle nhanh | 295 | 206 | 249 | 43 | 21 % | 28,5 → 39,1 |
| Bến sông làng, cấp 2, cám thơm, xả đáy | nửa idle | 141 | 86 | 123 | 37 | 43 % | 14,5 → 23,6 |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | chăm | 623 | 574 | 595 | 21 | 4 % | 48,7 → 51,6 |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | nửa idle nhanh | 479 | 463 | 514 | 51 | 11 % | 42 → 47,3 |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | nửa idle | 274 | 334 | 449 | 115 | 35 % | 33,9 → 42,7 |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | chăm | 676 | 587 | 640 | 54 | 9 % | 46,7 → 50,8 |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | nửa idle nhanh | 466 | 382 | 503 | 121 | 32 % | 34 → 42,2 |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | nửa idle | 238 | 271 | 395 | 124 | 46 % | 25,9 → 35,6 |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | chăm | 721 | 810 | 894 | 84 | 10 % | 38,4 → 41,9 |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | nửa idle nhanh | 379 | 557 | 706 | 149 | 27 % | 29,1 → 35 |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | nửa idle | 99 | 243 | 464 | 221 | 91 % | 18,6 → 27 |

- Chênh giữa 80 % và tự trộn sát nhất: người chăm −3…84 xu mỗi giờ (−1…+10 %), nửa idle nhanh 43–149 (11–32 %), nửa
  idle 37–221 (32–91 %). Người treo máy thiệt nhiều hơn: hợp vị cao làm cá tới nhanh hơn trong lúc vắng mặt.
- So với bài cố định: Tự động trộn hơn ở Hồ Đồng Xanh và Vực Rồng (bài mè chua cũ không nhắm loài chính), kém 9–30 % ở
  sông và hồ núi Mây (người chăm, nửa idle nhanh): loài chính theo trọng số (mương ở sông, mè trắng ở núi Mây) không
  phải loài đáng tiền nhất. Bến sông, người chăm: tự trộn cho mương không hơn bài mẫu (−1 %), vì thêm mương rẻ mà bớt
  cá khác.
- Mục 🙋 trong TODO 13.

## Tin chợ cá (2026-12-03)

Mỗi ngày 1–3 tin (`src/game/news.ts`, `content/news.json`) làm giá một loài hay một nhóm loài thường gặp lên tới +50 % hoặc xuống tới −30 % ở mọi hồ; "Vào mùa chép béo" còn làm chép cắn nhiều hơn 15 %. Giá theo ngày mở ca. Đo bằng `npm run economy -- --news --n 120`: cùng seed chạy hai lần, có tin và không tin, ngày ca là 60 ngày từ 1/11/2026 (vé 2 giờ, bán hết). Thu nhập cả hai tháng: hồ dịch vụ +0,8…+1,4 %, sông +0,9…+1,7 %, hồ núi +1,9…+2,6 %; theo từng tháng không tháng nào quá +3,1 %. Tính thẳng từ bảng loài cho từng tháng của 2027 (bỏ hệ số cắn): hồ dịch vụ −2,0…+1,1 %, sông −0,6…+2,9 %, hồ núi −0,2…+1,6 % (`newsIncomeByMonth`, unit test đòi dưới 5 % mọi tháng). "Tự chọn" ở hồ núi thêm ~5 % xu (giá lên thì bán những con trước đây thả) nhưng tổng xu + kinh nghiệm quy ra xu chỉ thêm ~2 %. Bảng đủ và danh sách hệ số: mục 13 trong TODO.md.

## Sông Amazon (2026-12-04)

Chỗ câu thứ sáu, mở ở cấp 7, vé miễn phí. Đo bằng `npm run economy -- --n 100` (hoặc `--only song_amazon`). Bộ đồ cấp 8: cần quái vật 50H, dây 6.0, lưỡi số 12, móc tôm sống, không xả mồi, ngồi Bến gỗ (`ben_go`). Các hồ khác đo lại ra y như trước (mô hình mới chỉ tính thêm ở hồ có `snapCostXu`).

Mô hình tính thêm cho hồ này (`src/game/economy.ts`):

- mồi sống: số lần móc × giá hộp / số lần móc mỗi hộp (tôm sống 45 xu / 12 lần);
- "thẻo, cần/h": 150 xu buộc lại thẻo, lưỡi mỗi lần mất thẻo (đứt thẻo, gãy cần, cá to cắt thẻo, cắt dây thoát cá sấu) và mua lại cần gãy (22.000 xu cần 50H);
- cần mòn gấp 3 (`wearMul`), cắt dây thoát cá sấu cần mòn thêm 60; người chơi bấm "Cắt dây" sau 1–3 s;
- đàn piranha rỉa sạch mồi: người nửa idle nghe tiếng quẫy nước lúc đàn tới thì quay lại móc mồi mới; ngày lũ theo `isFloodDay`.

| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | thẻo, cần/h | **lãi/h** | lãi/ca | lỡ | lỗ |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | chăm | 7,1 | 14,1 | 87,1 | 2.358 | 0 | 144 | 447 | 132 | **1.635** | 818 | 31 % | 18 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle nhanh | 3,5 | 7 | 44,9 | 1.159 | 0 | 115 | 246 | 66 | **733** | 366 | 59 % | 22 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle | 1 | 2 | 15,5 | 386 | 0 | 110 | 73 | 15 | **187** | 94 | 87 % | 56 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | chăm | 14,3 | 14,3 | 82,7 | 2.193 | 0 | 142 | 411 | 117 | **1.523** | 1.523 | 30 % | 6 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle nhanh | 7,1 | 7,1 | 41,1 | 1.075 | 0 | 113 | 227 | 81 | **653** | 653 | 57 % | 13 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle | 2 | 2 | 12,9 | 350 | 0 | 108 | 64 | 17 | **162** | 162 | 87 % | 45 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | chăm | 28,2 | 14,1 | 80,4 | 2.127 | 0 | 141 | 413 | 140 | **1.434** | 2.867 | 30 % | 1 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle nhanh | 13,9 | 7 | 39,5 | 1.057 | 0 | 112 | 211 | 75 | **659** | 1.318 | 57 % | 9 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle | 4,1 | 2 | 12,1 | 326 | 0 | 107 | 63 | 21 | **135** | 270 | 87 % | 37 % |

Chăm 2 giờ ra 1.523 xu/h (nhắm ~1.400; 1 giờ 1.635, 4 giờ 1.434), khoảng gấp đôi hồ trả nhiều nhất (Vực Rồng 766), cho cấp 7–8 mua đồ 14.000–22.000 xu. Tiền đi ra nặng: sửa cần ~411 xu/h, mồi ~142, thẻo và cần ~117. Nửa idle chỉ ~11 % so với chăm (cá vờn lâu, cửa sổ giật ngắn, không "Giờ!": bỏ lỡ 87 % lượt cắn); "nửa idle nhanh" ~43 %. Chưa tới mục tiêu nửa idle ~40 %: muốn đạt thì phải đổi mô hình nửa idle chung, ghi 🙋 ở mục 17 TODO.md.

Tìm thấy khi đo: tính tiền mua lại cần gãy cho cả Hồ Vực Rồng thì chăm 2 giờ ở đó còn khoảng −1.928 xu/h; bảng cũ chưa bao giờ tính khoản này. Mô hình tạm chỉ tính ở hồ có `snapCostXu`; ghi 🙋 ở mục 17 TODO.md.


## Cân bằng lại 6 hồ (2026-12-04)

Chủ dự án chốt: "hồ càng cao càng lãi". Người chơi phàn nàn Hồ Vực Rồng vé đắt nhất mà câu được ít cá nhất (38 con/h, nửa idle lỡ 66 % lượt cá cắn). Mục tiêu lãi ròng mỗi giờ thật của người chăm, vé 2 giờ (±10 %): Bến sông làng ~550 (rẻ, "gacha", thấp hơn Đồng Xanh một chút), Hồ Đồng Xanh ~600, Hồ núi Mây ~800, Hồ Đầm Sen ~950, Hồ Vực Rồng ~1.200, Sông Amazon ~1.600 (đổi từ ~1.400 cùng ngày, vì đồ nghề ở đó đắt). Nửa idle ít nhất ~40 % người chăm ở mọi hồ trừ Sông Amazon (cố ý không có tiếng báo lúc cá cắn thật; chỉ cần không lỗ trung bình). Đo bằng `npm run economy` (100 ca mỗi cấu hình) và `npm run economy -- --release`.

### Mô hình chi phí nhất quán

Trước đây bảng chỉ tính tiền mua lại cần gãy ở hồ có `snapCostXu` (Sông Amazon). Giờ tính ở mọi hồ (`src/game/economy.ts`, cột "thẻo, cần/h" và `rodBreaksPerHour`). Tính vào với cấu hình cũ (40 ca, vé 2 giờ, chăm / nửa idle nhanh / nửa idle):

| Hồ | cấu hình cũ | lãi/h cũ (không tính cần gãy) | lãi/h khi tính cần gãy | gãy cần/h | tiền cần/h |
|---|---|---:|---:|---:|---:|
| Hồ Đồng Xanh | cần tre 3H | 635 / 537 / 430 | 628 / 532 / 419 | 0,10 | 20 |
| Bến sông làng | cần tre 3H | 420 / 300 / 143 | 338 / 250 / 103 | 0,35 | 70 |
| Hồ Đầm Sen | cần cứng 10H | 623 / 479 / 274 | 619 / 488 / 284 | 0 | 0 |
| Hồ núi Mây | cần cứng 10H | 677 / 466 / 238 | 641 / 480 / 259 | 0,03 | 55 |
| Hồ Vực Rồng | cần lực 15H | 766 / 397 / 109 | −1.928 / −1.841 / −1.345 | 0,60 | 2.700 |

Nguyên nhân ở Vực Rồng: cá 15–45 kg vượt sức cần 15H (`rodMaxG(15)` = 25 kg), cần yếu nên gãy trước dây 2.5 (`brokenPart`). Đo các cần trong khoảng 12–25H của hồ: 12H gãy 1,9 lần/h (−5.291 xu/h), 15H 0,6, 18H và 25H không gãy (dây đứt trước, chỉ mất thẻo). Không tăng thu để bù, mà đổi cấu hình đo sang cần khỏe 7m2 18H (cấp 5, 6.200 xu). Bến sông làng: cần tre 3H gãy vì cá trên 2,25 kg, đổi sang cần carbon 4m5 6H (cấp 2, 800 xu): gãy 0,01 lần/h. Hai hồ kia giữ cấu hình. Việc 12–15H vẫn ghi "hợp" ở Vực Rồng mà gãy nhiều: mục 🙋 trong TODO.md.

### Số đã đổi

| Hồ | trước | sau |
|---|---|---|
| Hồ Đồng Xanh | (không đổi) | |
| Bến sông làng | `saleFactor` 0,85; `waitSec` 30–120 | 0,9; 20–90 |
| Hồ Đầm Sen | `saleFactor` 0,15 | 0,2 |
| Hồ núi Mây | `saleFactor` 0,4; `waitSec` 45–160 | 0,44; 35–130 |
| Hồ Vực Rồng | `saleFactor` 0,08; `waitSec` 55–180; vé 120 / 210 / 360 | 0,1; 35–120; vé 110 / 190 / 330 |
| Sông Amazon | `biteRateMul` 1,2 | 1,22 |
| Cấu hình đo | Bến: cần tre 3H; Vực Rồng: cần 15H | Bến: cần 6H; Vực Rồng: cần 18H |
| `XP_TO_XU` (đo lại) | Bến 2,5; Đầm Sen 0,36; núi Mây 0,8; Vực Rồng 0,15 | 2,8; 0,49; 0,86; 0,18 |
| `SHIFT_KG_PER_HOUR` (máy chủ) | 300 kg mỗi giờ game | 600 |

Không đổi giá cá theo loài, trọng số loài, cách cá cắn lại (`REBITE`). `waitSec` là đòn bẩy chính cho nửa idle: người nửa idle nhìn phao 30 s sau khi quăng; cá tới trong lúc đó thì không lỡ. Ở Vực Rồng cá tới sau 55–180 s nên gần như lượt nào cũng tới lúc người chơi đã đi (lỡ 65 %); 35–120 s thì lỡ 38 %. Cá ăn dày hơn mà người chăm chỉ thêm ~7 con/h (38,6 → 45,3) vì trận kéo cá 15–45 kg chiếm phần lớn thời gian.

Máy chủ: trần cân mỗi ca (`server/plausible.ts`) 300 kg + 300 kg mỗi giờ game thì ca chăm ở Vực Rồng vượt trần (ca may nhất trong 200 ca, vé 2 giờ: 1.045 kg, trần 900 kg; trước khi đổi cũng đã sát trần). Nâng lên 600 kg mỗi giờ game: ca may nhất còn 62–75 % trần ở vé 1/2/4 giờ. Trần xu của ca (`server/game.ts`) tính theo `saleFactor` của hồ nên tự theo số mới. Màn chọn hồ ghi "Vé từ …" theo dữ liệu (`Shift.tsx`), nên Vực Rồng tự ghi "Vé từ 110 xu".

### Trước và sau (vé 2 giờ, lãi/h; chăm / nửa idle nhanh / nửa idle; nửa idle so với chăm)

| Hồ (cấp mở) | mục tiêu | trước | sau | nửa idle / chăm: trước → sau |
|---|---:|---|---|---|
| Bến sông làng (2) | ~550 | 420 / 300 / 143 | 552 / 462 / 341 | 34 % → 62 % |
| Hồ Đồng Xanh (1) | ~600 | 635 / 537 / 430 | 611 / 521 / 414 | 68 % → 68 % |
| Hồ núi Mây (4) | ~800 | 677 / 466 / 238 | 808 / 651 / 415 | 35 % → 51 % |
| Hồ Đầm Sen (2) | ~950 | 623 / 479 / 274 | 931 / 733 / 452 | 44 % → 49 % |
| Hồ Vực Rồng (4) | ~1.200 | 766 / 397 / 109 | 1.226 / 1.023 / 772 | 14 % → 63 % |
| Sông Amazon (7) | ~1.600 | 1.523 / 653 / 162 | 1.623 / 706 / 165 | 11 % → 10 % |

"Trước" là bảng cũ (chưa tính cần gãy ngoài Sông Amazon). Thứ tự theo mục tiêu chủ dự án đưa; Hồ Đầm Sen mở ở cấp 2 mà lãi hơn Hồ núi Mây mở ở cấp 4 (mục 🙋). Unit test `src/game/economy.test.ts` "cân bằng 6 hồ" (30 ca) kiểm thứ tự, khoảng ±15 % mục tiêu và nửa idle ≥ 35 %.

### Kinh nghiệm mỗi giờ (kinh nghiệm câu cá, chưa tính thưởng loài mới; chăm / nửa idle nhanh / nửa idle)

| Hồ | trước | sau | chăm: gấp mấy lần hồ đứng trước (theo thứ tự lãi) |
|---|---|---|---:|
| Bến sông làng | 195 / 142 / 80 | 239 / 202 / 158 | |
| Hồ Đồng Xanh | 335 / 291 / 241 | 335 / 291 / 241 | 1,4 |
| Hồ núi Mây | 1.077 / 802 / 469 | 1.198 / 976 / 674 | 3,6 |
| Hồ Đầm Sen | 2.516 / 2.047 / 1.444 | 2.516 / 2.047 / 1.444 | 2,1 |
| Hồ Vực Rồng | 7.620 / 4.958 / 2.809 | 9.001 / 7.739 / 6.210 | 3,6 |
| Sông Amazon | 827 / 411 / 129 | 867 / 432 / 134 | 0,1 |

Kinh nghiệm theo cân (`catchXp` = cân / 100 g), nên hồ cá to cho rất nhiều: Vực Rồng gấp ~27 lần Đồng Xanh, Sông Amazon (cá to nhưng thưa) chỉ bằng một phần mười Vực Rồng. Chưa đổi (đổi là đổi nhịp lên cấp của cả game, và kéo theo `XP_TO_XU`, "Tự chọn"); đề xuất ở mục 🙋 TODO.md: hệ số kinh nghiệm theo hồ.

### Bảng trước (`npm run economy`, 100 ca, mô hình cũ)

| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | thẻo, cần/h | **lãi/h** | lãi/ca | lỡ | lỗ |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | chăm | 30,8 | 61,7 | 33 | 754 | 50 | 52 | 35 | 0 | **617** | 308 | 11 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle nhanh | 26,5 | 53,1 | 29,6 | 672 | 50 | 51 | 32 | 0 | **539** | 269 | 21 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle | 22,6 | 45,1 | 24,7 | 551 | 50 | 49 | 27 | 0 | **424** | 212 | 29 % | 4 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | chăm | 61,6 | 61,6 | 33,3 | 758 | 40 | 48 | 34 | 0 | **635** | 635 | 10 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle nhanh | 52,5 | 52,5 | 28,9 | 654 | 40 | 47 | 30 | 0 | **537** | 537 | 21 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle | 43,8 | 43,8 | 23,9 | 540 | 40 | 45 | 25 | 0 | **430** | 430 | 29 % | 5 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | chăm | 123,9 | 62 | 33,6 | 763 | 38 | 47 | 33 | 0 | **646** | 1.291 | 9 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle nhanh | 105,1 | 52,5 | 28,7 | 648 | 38 | 45 | 29 | 0 | **537** | 1.074 | 20 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle | 87,5 | 43,7 | 23,9 | 539 | 38 | 43 | 25 | 0 | **433** | 867 | 29 % | 6 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | chăm | 26,7 | 53,4 | 15,3 | 490 | 30 | 36 | 25 | 0 | **400** | 200 | 18 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | nửa idle nhanh | 19,2 | 38,3 | 11,6 | 368 | 30 | 34 | 19 | 0 | **285** | 143 | 36 % | 1 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 1 h (15 xu) | nửa idle | 11,7 | 23,4 | 6,6 | 220 | 30 | 32 | 12 | 0 | **146** | 73 | 56 % | 3 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | chăm | 53,4 | 53,4 | 15,9 | 502 | 25 | 33 | 23 | 0 | **420** | 420 | 17 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | nửa idle nhanh | 38,6 | 38,6 | 11,7 | 374 | 25 | 32 | 18 | 0 | **300** | 300 | 35 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 2 h (25 xu) | nửa idle | 22,4 | 22,4 | 6,5 | 208 | 25 | 29 | 11 | 0 | **143** | 143 | 57 % | 3 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | chăm | 107 | 53,5 | 16,1 | 507 | 23 | 32 | 17 | 0 | **435** | 870 | 16 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | nửa idle nhanh | 76,8 | 38,4 | 11,7 | 369 | 23 | 30 | 15 | 0 | **302** | 604 | 35 % | 0 % |
| Bến sông làng, cấp 2, cám thơm, xả đáy | 4 h (45 xu) | nửa idle | 43,9 | 21,9 | 6,4 | 204 | 23 | 28 | 9 | 0 | **145** | 289 | 57 % | 2 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | chăm | 21,9 | 43,8 | 247,9 | 909 | 190 | 38 | 95 | 0 | **587** | 293 | 11 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | nửa idle nhanh | 18 | 36 | 202,3 | 757 | 190 | 37 | 78 | 0 | **451** | 226 | 25 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | nửa idle | 12,8 | 25,5 | 145,5 | 542 | 190 | 36 | 56 | 0 | **260** | 130 | 44 % | 2 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | chăm | 44,1 | 44,1 | 251,6 | 925 | 170 | 37 | 95 | 0 | **623** | 623 | 10 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | nửa idle nhanh | 36,3 | 36,3 | 204,7 | 763 | 170 | 36 | 78 | 0 | **479** | 479 | 24 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | nửa idle | 25,4 | 25,4 | 144,4 | 534 | 170 | 35 | 55 | 0 | **274** | 274 | 44 % | 2 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | chăm | 88,5 | 44,3 | 252,5 | 929 | 145 | 36 | 95 | 0 | **653** | 1.306 | 9 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | nửa idle nhanh | 72,8 | 36,4 | 204,9 | 759 | 145 | 35 | 78 | 0 | **500** | 1.000 | 23 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | nửa idle | 49,5 | 24,8 | 140,4 | 516 | 145 | 34 | 53 | 0 | **283** | 567 | 45 % | 1 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | chăm | 21,9 | 43,9 | 106,2 | 829 | 80 | 38 | 61 | 0 | **650** | 325 | 12 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle nhanh | 16,5 | 33 | 79,5 | 613 | 80 | 37 | 46 | 0 | **449** | 225 | 32 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle | 9,6 | 19,3 | 48,7 | 379 | 80 | 35 | 28 | 0 | **236** | 118 | 56 % | 6 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | chăm | 43,9 | 43,9 | 107,6 | 843 | 70 | 37 | 60 | 0 | **677** | 677 | 11 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle nhanh | 33,1 | 33,1 | 80,2 | 617 | 70 | 36 | 46 | 0 | **466** | 466 | 30 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle | 18,8 | 18,8 | 46,9 | 369 | 70 | 34 | 27 | 0 | **238** | 238 | 56 % | 2 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | chăm | 88,4 | 44,2 | 108,9 | 846 | 60 | 36 | 60 | 0 | **689** | 1.379 | 10 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle nhanh | 66,1 | 33 | 79,5 | 614 | 60 | 35 | 45 | 0 | **474** | 947 | 30 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle | 37,5 | 18,7 | 46,4 | 361 | 60 | 33 | 26 | 0 | **242** | 483 | 56 % | 1 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (120 xu) | chăm | 19,2 | 38,4 | 755,5 | 1.112 | 240 | 46 | 119 | 0 | **706** | 353 | 14 % | 0 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (120 xu) | nửa idle nhanh | 12,6 | 25,1 | 496 | 726 | 240 | 47 | 85 | 0 | **354** | 177 | 46 % | 2 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (120 xu) | nửa idle | 7,4 | 14,7 | 288,7 | 426 | 240 | 45 | 50 | 0 | **91** | 46 | 66 % | 25 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (210 xu) | chăm | 38,6 | 38,6 | 762 | 1.120 | 210 | 45 | 99 | 0 | **766** | 766 | 12 % | 0 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (210 xu) | nửa idle nhanh | 25,1 | 25,1 | 495,8 | 727 | 210 | 46 | 74 | 0 | **397** | 397 | 46 % | 1 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (210 xu) | nửa idle | 14,3 | 14,3 | 280,9 | 406 | 210 | 43 | 44 | 0 | **109** | 109 | 66 % | 19 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (360 xu) | chăm | 77,5 | 38,8 | 766,2 | 1.136 | 180 | 44 | 78 | 0 | **833** | 1.667 | 11 % | 0 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (360 xu) | nửa idle nhanh | 50,1 | 25 | 495,2 | 726 | 180 | 45 | 68 | 0 | **433** | 866 | 45 % | 1 % |
| Hồ Vực Rồng, cấp 4, cần 15H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (360 xu) | nửa idle | 28 | 14 | 277,1 | 403 | 180 | 42 | 43 | 0 | **137** | 275 | 66 % | 6 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | chăm | 7,1 | 14,1 | 87,1 | 2.358 | 0 | 144 | 447 | 132 | **1.635** | 818 | 31 % | 18 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle nhanh | 3,5 | 7 | 44,9 | 1.159 | 0 | 115 | 246 | 66 | **733** | 366 | 59 % | 22 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle | 1 | 2 | 15,5 | 386 | 0 | 110 | 73 | 15 | **187** | 94 | 87 % | 56 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | chăm | 14,3 | 14,3 | 82,7 | 2.193 | 0 | 142 | 411 | 117 | **1.523** | 1.523 | 30 % | 6 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle nhanh | 7,1 | 7,1 | 41,1 | 1.075 | 0 | 113 | 227 | 81 | **653** | 653 | 57 % | 13 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle | 2 | 2 | 12,9 | 350 | 0 | 108 | 64 | 17 | **162** | 162 | 87 % | 45 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | chăm | 28,2 | 14,1 | 80,4 | 2.127 | 0 | 141 | 413 | 140 | **1.434** | 2.867 | 30 % | 1 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle nhanh | 13,9 | 7 | 39,5 | 1.057 | 0 | 112 | 211 | 75 | **659** | 1.318 | 57 % | 9 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle | 4,1 | 2 | 12,1 | 326 | 0 | 107 | 63 | 21 | **135** | 270 | 87 % | 37 % |

### Bảng sau (`npm run economy`, 100 ca)

| Cấu hình | Vé | Kiểu | cá/ca | cá/h | kg/h | bán/h | vé/h | mồi/h | sửa/h | thẻo, cần/h | **lãi/h** | lãi/ca | lỡ | lỗ |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | chăm | 30,8 | 61,7 | 33 | 754 | 50 | 52 | 35 | 36 | **581** | 290 | 11 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle nhanh | 26,5 | 53,1 | 29,6 | 672 | 50 | 51 | 32 | 16 | **523** | 261 | 21 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 1 h (25 xu) | nửa idle | 22,6 | 45,1 | 24,7 | 551 | 50 | 49 | 27 | 16 | **408** | 204 | 29 % | 5 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | chăm | 61,6 | 61,6 | 33,3 | 758 | 40 | 48 | 34 | 24 | **611** | 611 | 10 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle nhanh | 52,5 | 52,5 | 28,9 | 654 | 40 | 47 | 30 | 16 | **521** | 521 | 21 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 2 h (40 xu) | nửa idle | 43,8 | 43,8 | 23,9 | 540 | 40 | 45 | 25 | 16 | **414** | 414 | 29 % | 5 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | chăm | 123,9 | 62 | 33,6 | 763 | 38 | 47 | 33 | 25 | **621** | 1.241 | 9 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle nhanh | 105,1 | 52,5 | 28,7 | 648 | 38 | 45 | 29 | 13 | **524** | 1.048 | 20 % | 0 % |
| Hồ Đồng Xanh, đồ cấp 1, mồi rô phi, xả đáy | 4 h (75 xu) | nửa idle | 87,5 | 43,7 | 23,9 | 539 | 38 | 43 | 25 | 12 | **421** | 843 | 29 % | 6 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 1 h (15 xu) | chăm | 29,9 | 59,8 | 19 | 644 | 30 | 40 | 40 | 16 | **518** | 259 | 21 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 1 h (15 xu) | nửa idle nhanh | 25 | 50 | 17,1 | 578 | 30 | 39 | 34 | 16 | **459** | 230 | 32 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 1 h (15 xu) | nửa idle | 20,5 | 41,1 | 13 | 437 | 30 | 37 | 28 | 16 | **326** | 163 | 40 % | 2 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 2 h (25 xu) | chăm | 59,8 | 59,8 | 19,8 | 662 | 25 | 37 | 40 | 8 | **552** | 552 | 20 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 2 h (25 xu) | nửa idle nhanh | 49,6 | 49,6 | 16,8 | 564 | 25 | 36 | 33 | 8 | **462** | 462 | 31 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 2 h (25 xu) | nửa idle | 40 | 40 | 13,1 | 435 | 25 | 34 | 27 | 8 | **341** | 341 | 40 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 4 h (45 xu) | chăm | 120 | 60 | 20,3 | 676 | 23 | 36 | 39 | 16 | **563** | 1.126 | 19 % | 1 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 4 h (45 xu) | nửa idle nhanh | 99,5 | 49,7 | 16,7 | 558 | 23 | 35 | 33 | 12 | **456** | 912 | 30 % | 0 % |
| Bến sông làng, cấp 2, cần 6H, cám thơm, xả đáy | 4 h (45 xu) | nửa idle | 79,9 | 40 | 13,1 | 430 | 23 | 33 | 26 | 12 | **336** | 672 | 40 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | chăm | 21,9 | 43,8 | 247,9 | 1.213 | 190 | 38 | 95 | 0 | **890** | 445 | 11 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | nửa idle nhanh | 18 | 36 | 202,3 | 1.009 | 190 | 37 | 78 | 0 | **703** | 352 | 25 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (95 xu) | nửa idle | 12,8 | 25,5 | 145,5 | 722 | 190 | 36 | 56 | 0 | **440** | 220 | 44 % | 1 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | chăm | 44,1 | 44,1 | 251,6 | 1.233 | 170 | 37 | 95 | 0 | **931** | 931 | 10 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | nửa idle nhanh | 36,3 | 36,3 | 204,7 | 1.018 | 170 | 36 | 78 | 0 | **733** | 733 | 24 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (170 xu) | nửa idle | 25,4 | 25,4 | 144,4 | 712 | 170 | 35 | 55 | 0 | **452** | 452 | 44 % | 1 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | chăm | 88,5 | 44,3 | 252,5 | 1.239 | 145 | 36 | 95 | 0 | **963** | 1.926 | 9 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | nửa idle nhanh | 72,8 | 36,4 | 204,9 | 1.011 | 145 | 35 | 78 | 0 | **753** | 1.506 | 23 % | 0 % |
| Hồ Đầm Sen, cấp 3, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (290 xu) | nửa idle | 49,5 | 24,8 | 140,4 | 688 | 145 | 34 | 53 | 0 | **455** | 911 | 45 % | 1 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | chăm | 24,3 | 48,5 | 116,7 | 1.005 | 80 | 40 | 67 | 0 | **818** | 409 | 12 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle nhanh | 19,6 | 39,2 | 96,6 | 819 | 80 | 39 | 55 | 0 | **644** | 322 | 26 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 1 h (40 xu) | nửa idle | 13,7 | 27,3 | 69 | 611 | 80 | 37 | 39 | 0 | **454** | 227 | 44 % | 0 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | chăm | 48,6 | 48,6 | 119,7 | 1.028 | 70 | 39 | 66 | 44 | **808** | 808 | 10 % | 2 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle nhanh | 39,3 | 39,3 | 97,5 | 835 | 70 | 38 | 54 | 22 | **651** | 651 | 25 % | 1 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 2 h (70 xu) | nửa idle | 26,8 | 26,8 | 67,4 | 580 | 70 | 36 | 37 | 22 | **415** | 415 | 44 % | 1 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | chăm | 97,7 | 48,8 | 120,1 | 1.028 | 60 | 38 | 67 | 33 | **830** | 1.659 | 10 % | 3 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle nhanh | 79,1 | 39,6 | 97,6 | 841 | 60 | 37 | 55 | 11 | **678** | 1.356 | 24 % | 1 % |
| Hồ núi Mây, cấp 4, cần 10H, dây 2.5, ngô chua, lửng, lưỡi 8, xả cột | 4 h (120 xu) | nửa idle | 54 | 27 | 67,1 | 573 | 60 | 36 | 37 | 11 | **429** | 857 | 44 % | 1 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (110 xu) | chăm | 22,7 | 45,4 | 898,5 | 1.648 | 220 | 50 | 195 | 0 | **1.183** | 592 | 12 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (110 xu) | nửa idle nhanh | 19,4 | 38,7 | 768,5 | 1.408 | 220 | 51 | 166 | 0 | **971** | 485 | 27 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 1 h (110 xu) | nửa idle | 15,8 | 31,7 | 623,1 | 1.146 | 220 | 50 | 136 | 0 | **740** | 370 | 38 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (190 xu) | chăm | 45,3 | 45,3 | 900,1 | 1.659 | 190 | 48 | 195 | 0 | **1.226** | 1.226 | 11 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (190 xu) | nửa idle nhanh | 39 | 39 | 773,9 | 1.429 | 190 | 49 | 166 | 0 | **1.023** | 1.023 | 25 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 2 h (190 xu) | nửa idle | 31,5 | 31,5 | 621 | 1.145 | 190 | 48 | 135 | 0 | **772** | 772 | 38 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (330 xu) | chăm | 90,8 | 45,4 | 902,7 | 1.669 | 165 | 47 | 194 | 0 | **1.262** | 2.524 | 10 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (330 xu) | nửa idle nhanh | 77,1 | 38,6 | 765,4 | 1.412 | 165 | 48 | 164 | 0 | **1.035** | 2.070 | 26 % | 0 % |
| Hồ Vực Rồng, cấp 5, cần 18H, dây 2.5, mồi mè chua, lửng, lưỡi 8, xả cột | 4 h (330 xu) | nửa idle | 62,3 | 31,2 | 616,3 | 1.132 | 165 | 47 | 133 | 0 | **787** | 1.573 | 38 % | 0 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | chăm | 7,2 | 14,4 | 90,9 | 2.416 | 0 | 145 | 446 | 126 | **1.699** | 849 | 32 % | 18 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle nhanh | 3,6 | 7,3 | 45,9 | 1.175 | 0 | 116 | 257 | 75 | **728** | 364 | 58 % | 22 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 1 h (0 xu) | nửa idle | 1 | 2,1 | 15,6 | 386 | 0 | 112 | 75 | 15 | **185** | 92 | 87 % | 55 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | chăm | 14,6 | 14,6 | 86,7 | 2.303 | 0 | 142 | 418 | 120 | **1.623** | 1.623 | 30 % | 5 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle nhanh | 7,4 | 7,4 | 43,2 | 1.140 | 0 | 115 | 237 | 83 | **706** | 706 | 57 % | 13 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 2 h (0 xu) | nửa idle | 2,2 | 2,2 | 13,4 | 357 | 0 | 109 | 66 | 17 | **165** | 165 | 87 % | 44 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | chăm | 28,9 | 14,5 | 84,2 | 2.213 | 0 | 141 | 426 | 142 | **1.503** | 3.006 | 30 % | 1 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle nhanh | 14,6 | 7,3 | 41,9 | 1.122 | 0 | 114 | 221 | 77 | **711** | 1.422 | 57 % | 10 % |
| Sông Amazon, cấp 8, cần 50H, dây 6.0, lưỡi 12, tôm sống, không xả | 4 h (0 xu) | nửa idle | 4,2 | 2,1 | 12,6 | 344 | 0 | 108 | 66 | 23 | **147** | 294 | 87 % | 38 % |

## Sông Amazon: cá khủng mới và mồi cá sống (2026-12-05)

`npm run economy -- --only song_amazon` (tôm sống) và `--live ca_moi` (cá mồi sống), 100 ca mỗi cấu hình. Cấp 8, cần 50H, dây 6.0, lưỡi 12, không xả. Chủ dự án duyệt 2026-12-05.

Loài mới (cỡ / xu mỗi kg / trọng số): surubim 2–25 kg / 18 / 1; dourada (hiếm) 5–40 kg / 22 / 0,13; rô sông Nile (rất hiếm) 5–120 kg / 10 / 0,013; jaú (huyền thoại) 15–100 kg / 7 / 0,0005. Cá mồi sống: 90 xu / 5 con, cá rất hiếm và huyền thoại ×3, cân dời 20 % về cân tối đa, cá sấu đớp mồi 12 % lần quăng.

| Vé, kiểu | Trước (tôm sống) | Sau, tôm sống | Sau, cá mồi sống |
|---|---:|---:|---:|
| 1 h, chăm | 1.699 | 1.821 | 2.236 |
| 2 h, chăm | 1.623 | 1.818 | 2.211 |
| 2 h, nửa idle nhanh | 706 | 805 | 989 |
| 2 h, nửa idle | 165 | 118 | -31 |
| 4 h, chăm | 1.503 | 1.799 | 2.119 |

Cá mồi (2 h, chăm): 162 kg/h so với 108 kg/h khi móc tôm sống; tiền mồi 723 xu/h so với 142. Nửa idle móc cá mồi thì lỗ vì mỗi lần quăng tốn 18 xu mà ít khi giật kịp.


## Sông Amazon: cá trong rọng làm mồi, cá khủng đáng móc mồi cá (2026-12-06)

Chủ dự án yêu cầu: cá câu được (tới 2 kg) tự hiện ở Mồi móc, và cá khủng phải đủ lời để bù số cá con đem làm mồi. Đo bằng `econAverage` với `netBait: true` (móc con nhẹ nhất trong rọng, rọng hết cá nhỏ thì móc tôm sống; con làm mồi không bán, tiền bán của nó trừ khỏi lãi). Cấp 8, cần 50H, dây 6.0, lưỡi 12, vé 2 giờ.

Trước khi đổi: mỗi lần móc cá mồi chỉ thêm ~25 xu tiền bán so với móc tôm, trong khi con cá nhỏ đem làm mồi bán được ~23 xu, nên dùng cá của mình làm mồi chỉ hoà vốn (1.848 so với 1.818 xu/h). Người chăm có ~2,8 con tới 2 kg mỗi giờ.

Đổi: cá rất hiếm và huyền thoại cắn ×8 khi móc cá sống (×3 trước); giá cá khủng ×1,5: rô sông Nile 10 → 15, hải tượng 8 → 12, piraíba 7 → 11, jaú 7 → 11 xu/kg; xô cá mồi 90 → 205 xu / 5 con để mua ở Cửa hàng vẫn quanh mức đã duyệt (2.211). Xô 205 xu qua ngưỡng hỏi lại 100 xu nên mua có hộp xác nhận.

| 2 h | tôm sống | cá mồi mua | cá trong rọng (hết thì tôm) |
|---|---:|---:|---:|
| chăm, trước | 1.818 | 2.211 | 1.848 |
| chăm, sau | 1.856 | 2.326 (2.226 với 300 ca) | 1.911 |
| nửa idle nhanh, sau | 819 | 748 | 813 |
| nửa idle, sau | 123 | -538 | 116 |

Sau khi đổi, mỗi lần móc cá mồi thêm ~49 xu tiền bán (gấp đôi giá con cá nhỏ đem làm mồi). Tổng lãi giờ của cách dùng cá trong rọng chỉ nhích ~55 xu/h vì Sông Amazon ít cá nhỏ (2,8 con/h). Người nửa idle móc cá mồi mua lỗ nặng hơn (xô đắt hơn), như trước vẫn không nên.

### Nới cá làm mồi lên 5 kg (2026-12-06)

Chủ dự án nới `fromCatch.maxG` từ 2 lên 5 kg, giữ nguyên các số khác. Đo 300 ca, vé 2 giờ, móc con nhẹ nhất trong rọng mỗi lần quăng:

| 2 h | tôm sống | cá trong rọng (hết thì tôm) | cá trong rọng (hết thì cá mồi mua) |
|---|---:|---:|---:|
| chăm | 1.776 | 1.664 (7,3 con/h, 469 xu bỏ bán) | 2.040 |
| nửa idle nhanh | 858 | 708 | 548 |
| nửa idle | 211 | 156 | -647 |

Cá 2–5 kg (hoàng đế, chìm trắng, ngân long, surubim nhỏ) bán được 50–130 xu một con, hơn phần cá khủng một lần móc cá mồi kéo về (~49 xu), nên móc hết cá trong rọng thì lỗ hơn móc tôm. Chủ dự án chọn giữ: người chơi tự chọn loài ở Mồi móc; piranha (6 xu/kg, tới 1,5 kg) làm mồi vẫn lời, cá 2–5 kg là đánh đổi tiền lấy cơ hội cá khủng. Muốn móc cá 5 kg cũng lời thì phải cá khủng ×10 và giá gấp đôi nữa (xô cá mồi lên ~600 xu); chưa làm.
