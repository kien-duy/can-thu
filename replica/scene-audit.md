# Soát dựng cảnh 3D

Cây mọc giữa hồ, ô dù cắm trên mặt nước, đá nằm trong ghế: lỗi kiểu này khó thấy trong code và dễ lọt qua khi chỉ xem một
góc máy. Có ba lớp soát, chạy theo thứ tự.

## 1. Bài kiểm tra tự động (chạy trước mỗi lần đẩy code)

```bash
npx vitest run src/ui/scene3d
```

- Hình hồ thật của từng địa điểm ở `src/ui/scene3d/terrain.ts`: mép nước là đường cong trơn qua các điểm điều khiển
  (hệ hồ: x sang đông, z về nam, mét), mỗi chỗ ngồi khoét một bậc câu thấp vào bờ (có doi đất gốc cây, doi đất cống),
  lối đi quanh hồ dịch ra sau các bậc câu, quán nước sau lối đi. Cảnh 3D xoay cả hồ cho chỗ đang ngồi rơi vào hệ nhìn
  (người câu ở (0, 1,5), nhìn về z âm); sơ đồ hồ (`src/ui/scene3d/lakeMap.ts`) chiếu đúng hình này. Khối đất trong
  `Scene3D.tsx`, bảng bờ của mặt nước, sơ đồ hồ và bài kiểm tra đọc cùng một mô tả, nên không lệch nhau.
- `src/ui/scene3d/audit.ts` gom mọi vật trong cảnh (model cây cỏ đá, ô dù, cầu tre, cống, cọc, người chơi, ghế, thùng đá, xô mồi,
  quán nước ở bờ xa: cột, quầy, xô đá, bàn, ghế, chỗ khách ngồi và lối từ lối đi vào ghế (`src/ui/scene3d/stall.ts`), hàng xóm ở mọi chỗ ngồi khác, lối đi quanh hồ và các chặng rẽ vào chỗ (`src/ui/scene3d/walkways.ts`), đường đi của trâu, nai, khỉ, vịt, ếch), đổi hết về hệ nhìn của chỗ đang ngồi và mỗi vật có chỗ được đặt:
  `land` (trên đất cả bàn chân), `water` (sen, cọc, trâu lội), `edge` (lau, đá bờ, nai uống nước, cống: sát mép nước,
  bên nào cũng được), `any` (phông xa, không xét đất/nước kiểu thường).
- Phông xa quanh hồ (`src/ui/scene3d/backdrop.ts`: rặng cây, nhà ống, tháp nước, cột điện, ruộng, làng, mái đình, đồi
  núi, thác, mây vắt núi, rào và xe máy sau lưng) vào bài kiểm tra với cờ `distant`: cả vòng chân phải nằm ngoài khu
  chơi (khung bao các mảnh đất, x ±80, z -48..9), không trên mặt hồ, không trên sông chảy tiếp của bến sông (luật
  `distant`). `backdrop.test.ts` kiểm thêm: tất định, máy yếu ít khối hơn và không mây, sau lưng người câu lùi quá
  z = 14 (camera xoay xa nhất tới z ≈ 13,6), mặt đất nối dài và vòm trời trùm hết phông.
- `src/ui/scene3d/scene-audit.test.ts` chạy cả 3 địa điểm × mọi chỗ ngồi của địa điểm đó × 3 mức đồ hoạ, xét: đúng chỗ, đúng độ cao
  (không lơ lửng, không lún quá mức cho phép), không đứng vắt qua bậc đất, không lấn hành lang dây và phao (cả vật lẫn
  đất), vật cứng không đâm vào nhau, hàng xóm đi lối sau lưng không xuyên qua gốc cây, đá, bụi.
- Trâu, nai, khỉ ghé qua neo vào mép bờ thật bên kia trước mặt chỗ ngồi (`visitorAnchor` trong terrain.ts);
  `visitors.test.ts` chiếu từng con qua camera thật ở mọi chỗ ngồi.
- Lỗi báo đủ tên vật, địa điểm, chỗ ngồi, mức đồ hoạ và toạ độ, ví dụ
  `fee_pond [open, inlet, shade, deep, reeds] [medium] — umbrella #2 at (-3.25, -27.50): needs land under its whole footprint (radius 0.12), but (-3.25, -27.50) is water`
  (lỗi thật của bố cục cũ: chân ô dù cắm trên mặt nước, cách mép bờ xa 0,5 m).
- Thêm một loại model: khai báo chỗ được đặt (`MODEL_CLASS` trong `audit.ts`) và bán kính chân (`FOOT` trong `layout.ts`).
  Thêm một đồ dựng bằng khối: đặt toạ độ của nó thành hằng trong `layout.ts` và thêm một dòng vào `sceneItems`.

## 2. Lớp gỡ lỗi `?debug=scene`

Mở game với `?debug=scene` (vd. `http://localhost:5173/?debug=scene`), vào ca ở cảnh 3D:

- viền vàng: mép từng mảnh đất;
- vòng xanh: chân một vật đặt đúng chỗ; vòng đỏ: vật sai luật (danh sách lỗi in ra console);
- dải cam mờ: hành lang dây và phao.

Đổi chỗ ngồi, đổi mức đồ hoạ trong Cài đặt thì lớp này vẽ lại theo cảnh mới. Không có cờ thì file của lớp này không được
tải, không thêm hình nào vào cảnh.

## 3. Xem ảnh chụp (khi đổi bố cục, model, camera)

Chụp cả 3 địa điểm, ban ngày và ban đêm, ở góc ngồi câu, góc rộng và Thêm → "Xem người câu", trên máy bàn và 375×812,
thêm một ảnh với `?debug=scene` cho mỗi địa điểm. Soát:

- [ ] Cây, bụi, ô dù, người đứng trên đất, không trên mặt nước; sen, cọc, trâu ở dưới nước.
- [ ] Không vật nào lơ lửng (bóng tách khỏi chân) hay lún mất chân; gốc cây không chìm dưới mép bờ.
- [ ] Không vật nào đâm xuyên vật khác: thân cây chập nhau, đá trong ghế, hàng xóm đi xuyên gốc cây, cần hàng xóm cắm
      vào bờ thay vì chìa ra nước.
- [ ] Tỉ lệ: cây, ô dù, bụi lau so với ghế nhựa và người ngồi câu trông hợp lý; hàng xóm bờ xa phóng to cố ý, nhưng không
      to hơn ô dù.
- [ ] Đồ dựng bằng khối nối liền với bờ: cầu tre gác lên bờ, cống chui ra từ bờ.
- [ ] Quán nước: mái bạt trên bốn cột chạm đất, không cây nào đâm qua mái; hàng xóm ra quán ngồi đúng ghế, quay vào bàn,
      không cầm cần; ly trên bàn, bánh mì và ngô trên quầy không lơ lửng; quán không lọt vào hành lang dây và phao.
- [ ] Cá vớt lên: treo dưới ngọn cần, đầu lên, thấy sườn cá; dáng và màu đúng loài (rô phi thân cao, chép thân dài, mương nhỏ);
      lúc kéo không thấy cá (chỉ vệt bọt), kết quả mới lộ loài.
- [ ] Giao diện không che người: thông báo, khung phao, thanh hành động không đè lên người câu, hàng xóm, phao.
- [ ] Ban đêm: phao, dây, người câu, đèn ô dù vẫn thấy; mặt nước không đen kịt.
- [ ] Mép cảnh: ở góc rộng và lúc xoay camera không thấy rìa khối đất, rìa mặt nước.
- [ ] Phông xa: xoay camera trái, phải, nhìn ngược về bờ, lùi xa và ngẩng cao nhất: không thấy khoảng trống, mép mặt đất
      hay vòm trời; lớp càng xa càng nhạt, càng ngả màu chân trời; không gì của phông xa che phao, dây hay người câu.
- [ ] Trời theo giờ và thời tiết: ngày, chiều tà (18h), đêm (21h), mưa, sương mù: chân trời, sương và phông xa cùng tông.
