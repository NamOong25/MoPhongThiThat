# Nhật ký nâng cấp TOEIC Studio — chế độ thi máy

## Phạm vi

- Áp dụng cho ETS 2022 Test 1–10, tổng cộng 2.000 câu hỏi.
- Đối chiếu [bài hướng dẫn của Zenlish](https://zenlishtoeic.vn/tat-tan-tat-thi-toeic-tren-may-tinh/) và [hướng dẫn dự thi TOEIC trên máy cập nhật 2026 của IIG Việt Nam](https://iigvietnam.com/cms-media/aeaec5d0-huong-dan-du-thi-toeic-tren-may-update-2026.pdf), [cấu trúc và thang điểm chính thức của IIG](https://iigvietnam.com/vi/bai-thi/bai-thi-toeic).
- Giữ nguyên dữ liệu đề, hình, đáp án, audio MP3, thiết kế xanh đêm – đỏ sân khấu, đăng nhập, quản trị và lịch sử làm bài.

## 1. Những điểm đã thay đổi

| Chức năng | Trước nâng cấp | Sau nâng cấp |
|---|---|---|
| Chuyển câu Listening | Tự chọn số câu | Tự động theo thời gian phát MP3 |
| Quay lại Listening | Có thể quay lại | Khóa nhóm đã kết thúc |
| Xem trước nhóm sau | Có thể nhảy câu | Chỉ thấy nhóm hiện tại |
| Part 1, 2 | Tự điều hướng | Từng câu; Part 1 A–D, Part 2 A–C |
| Part 3, 4 | Tự điều hướng | Từng nhóm ba câu xuất hiện ngay khi lời giới thiệu nhóm bắt đầu; có hình/biểu đồ nếu đề cung cấp |
| Phát audio | Phát từ đường dẫn khi đã bắt đầu | Tải và xác minh SHA-256 bản MP3 trước khi bắt đầu; không tự nhảy theo thời gian máy |
| Âm lượng | Phát thử mẫu | Slider chỉnh từ 0–100% trước thi và khi nghe; giữ mức đã chọn |
| Điều khiển audio | Audio ẩn, có thể gặp gián đoạn | Không có nút tua/tạm dừng, xử lý phím media trong phạm vi trình duyệt hỗ trợ; khôi phục kỹ thuật từ vị trí đã nghe |
| Hết Listening | Kết thúc audio hoặc theo deadline | Chỉ khi audio thực sự kết thúc, tự sang Reading |
| Reading | Back/Next, bảng số và đánh dấu | Giữ các chức năng cũ, thêm Review riêng có số câu đã trả lời, bỏ trống, đánh dấu, bộ lọc và đồng hồ còn lại |
| Nộp bài | Có nút ngay cả khi Listening | Finish test chỉ ở Reading; yêu cầu xác nhận, báo các câu bỏ trống/đánh dấu |
| Hết Reading | Tự nộp | Giữ tự nộp sau 75 phút; kiểm thử lại deadline |
| Rời trang | Tự chốt | Tiếp tục tự chốt bài, không có nút làm tiếp; nếu audio ngừng tiến triển 90 giây cũng chốt do lỗi kỹ thuật |
| Kết quả | Câu đúng trên 200 | Thêm điểm Listening/Reading trên 495 và tổng điểm trên 990 **ước tính**, giữ số câu đúng và đáp án |
| PDF/MP3 thủ công | Hộp chọn tệp nếu thiếu | Không bắt người thi tải lên; chặn bắt đầu nếu thiếu dữ liệu đề có cấu trúc hoặc audio |

## 2. Đồng bộ Listening

Không dùng mốc thời gian chia đều. Đã giải mã từng MP3 đóng gói bằng Web Audio trong Chrome chạy headless, lấy mức RMS mỗi 20 ms, phát hiện khoảng nghỉ dài từ 3,5 giây. Cả 10 file có 105 khoảng nghỉ dài, gồm 100 khoảng trả lời và 5 khoảng chuyển trang. Các đoạn chuyển trang được tách dựa trên khoảng thoại ngắn và cấu trúc đồng nhất. Mốc bắt đầu đầu tiên của mỗi Part được xác định theo khoảng dừng giữa lời hướng dẫn chung và lời giới thiệu câu/nhóm đầu; các nhóm còn lại bắt đầu sau khoảng trả lời trước đó (hoặc sau chỉ dẫn chuyển trang).

Kết quả được ghi trong `src/listening-timing.js` theo định dạng `[câu đầu, start, end]` (giây), với SHA-256 và thời lượng của từng file gốc.

| Đề | Số nhóm Listening | Thời lượng MP3 đo được (giây) |
|---|---:|---:|
| Test 1 | 54 | 2769,215 |
| Test 2 | 54 | 2768,797 |
| Test 3 | 54 | 2768,588 |
| Test 4 | 54 | 2758,478 |
| Test 5 | 54 | 2768,797 |
| Test 6 | 54 | 2764,539 |
| Test 7 | 54 | 2772,323 |
| Test 8 | 54 | 2767,647 |
| Test 9 | 54 | 2755,840 |
| Test 10 | 54 | 2764,121 |

Mỗi đề có 6 nhóm Part 1, 25 nhóm Part 2, 13 nhóm Part 3, 10 nhóm Part 4. Tổng cộng 540 nhóm/1.000 câu Listening. Trong khoảng `[start, end)` chỉ câu hoặc ba câu của nhóm đó được chọn; đoạn hướng dẫn/chuyển trang không có câu để trả lời. Đồng hồ lấy vị trí phát audio, tránh mất câu vì mạng chậm lúc tải.

## 3. File thay đổi

- `src/listening-timing.js`: dữ liệu mốc riêng cho 10 audio.
- `src/paper-exam.js`: liên kết mốc với chính xác đề và kiểm tra tính hợp lệ; bỏ chế độ Listening thủ công.
- `src/exams.js`: kiểm tra start/end và thời lượng cho đề thi đầy đủ thêm sau này.
- `src/app.js`: điều phối tải audio, âm lượng, tự chuyển câu, khóa điều hướng, Review, nộp bài và xử lý gián đoạn.
- `src/session.js`: giới hạn hiển thị theo khoảng mốc, timer Reading và hàm điểm ước tính.
- `src/views.js`: giao diện phòng thi, Review, hướng dẫn Part và kết quả.
- `src/exam.css`, `src/records.css`: giao diện mới đồng bộ với chủ đề hiện tại.
- `scripts/test-exam.mjs`, `package.json`: lệnh kiểm thử tự động.
- `README.md`: hướng dẫn sử dụng và thêm đề.

## 4. Kiểm thử và giới hạn

- `npm test`: 11/11 kiểm thử đạt. Kiểm tra SHA-256 của cả 10 MP3, số lượng và thứ tự câu, 540 mốc, khóa điều hướng/nộp bài Listening, tự nộp Reading, Review và thang điểm ước tính.
- Chrome headless trên máy cục bộ: kiểm tra thực tế Test 1 và 10 bằng API giả lập (không ghi dữ liệu người dùng thật). Audio đã được tải đầy đủ và phát; các mốc được tua **chỉ trong công cụ kiểm thử** để kiểm tra nhanh Part 1–4, chuyển Reading, chọn/đánh dấu/lọc câu, nộp thủ công và tự nộp khi hết giờ.
- Kiểm thử tải lại trang giữa Listening bằng Test 2: bài được ghi nhận là gián đoạn, đáp án đã chọn vẫn được lưu, không có chế độ tiếp tục. Kiểm tra trực quan giao diện desktop 1440×900; ba câu Part 3–4 (không kèm hình) được bố trí cạnh nhau, Review có đồng hồ còn lại.
- `npm run build`: thành công, xuất bản cục bộ vào `dist/`. Chưa commit/push lên GitHub hoặc redeploy Vercel trong đợt này.
- Đã kiểm tra bằng cấu trúc âm thanh và bộ kiểm thử, **chưa nghe đối chiếu từng câu đủ 10 bài trong thời gian thực**. Mốc ước lượng từ khoảng nghỉ của bản đề giấy cần được chủ dự án kiểm tra thêm khi luyện thi. Không phải file timing cung cấp bởi IIG.
- MP3 nguyên gốc dài khoảng 46 phút, chênh nhẹ so với 45 phút danh nghĩa; không cắt hay tăng tốc để giữ đúng nội dung gốc. Khoảng đọc trước nhóm Part 3/4 tận dụng lời giới thiệu nhóm sẵn trong audio. Không có dữ liệu thời gian riêng của phần mềm IIG để tái tạo chính xác khoảng đọc trước từng nhóm.
- Điểm ước tính dùng quy đổi tuyến tính từ 0–100 câu đúng sang 5–495, làm tròn bội số 5. Điểm ETS thật được chuẩn hóa theo từng đề; **không sử dụng kết quả ước tính như điểm thi chính thức**.
- Website là trình luyện thi, không phải phần mềm khảo thí an toàn của IIG. Không thể ngăn người dùng đóng trình duyệt hoặc dùng công cụ phát triển để xem dữ liệu tĩnh; cơ chế giao diện không cho thoát tự do, rời trang thì chốt bài. Không thay đổi hệ thống phân quyền, database hay thông tin môi trường.

## 5. Chạy và triển khai

```powershell
npm test
npm run build
npm run dev
```

Sau khi kiểm tra bản cục bộ, commit các file thay đổi và push lên nhánh main để Vercel tự triển khai. Không cần đổi 4 biến môi trường hiện tại. Các MP3/PDF/hình ảnh không thay đổi, không cần tải lại tài nguyên.
