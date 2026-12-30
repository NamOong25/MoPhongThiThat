# Cập nhật bộ đề ETS 2027

## Nội dung
- Trang danh sách có lựa chọn ETS 2022 / ETS 2027; mỗi bộ 10 test, giữ nguyên giao diện và dữ liệu ETS 2022.
- ETS 2027: 10 đề, 2.000 câu, đầy đủ 7 Part; 54 nhóm Listening mỗi đề.
- Nguồn: tài liệu từng test trong D:\Video OBS\ETS 2027 và 10 bản MP3 đã đối chiếu từ lần xử lý audio trước. MP3 được sao chép nguyên bản, không ghép lại hoặc mã hóa lại.
- Câu hỏi và hình ảnh lấy trực tiếp từ PDF scan gốc, cắt thành WebP để không làm sai nội dung OCR. Reading Part 6–7 giữ các đoạn văn và bảng/hình gốc; có nút phóng to.
- 40 file PDF lời giải gốc nằm ngoài thư mục public. API /api/solution chỉ phục vụ PDF khi người dùng đăng nhập, được cấp quyền và có bài thi tương ứng đã được lưu trên máy chủ. Không thêm biến môi trường mới.
- Vẫn dùng quy tắc thi hiện có: Listening chạy theo audio, Reading 75 phút, không có chức năng tiếp tục, lưu kết quả và xem chi tiết sau khi nộp. Điểm quy đổi giữ nguyên cách ước lượng hiện tại.

## Đối chiếu đáp án
- Đọc 20 ảnh đáp án; kiểm các ô OCR thiếu/mâu thuẫn trực tiếp trên ảnh, sau đó đối chiếu 2.000 câu với PDF chữa bài (Part 5–6 theo mã câu/đáp án, Listening và Part 7 theo chữ đậm).
- Sửa các đáp án OCR nhầm: Test 1 câu 75 B, 174 B, 200 D; Test 5 câu 39 B, 104 B; Test 6 câu 102 B.
- Hai mục ảnh đáp án có thể đọc thành D nhưng lời giải và transcript xác nhận B: Test 4 câu 47 (trade show), Test 9 câu 74 (moving to a new location). Dùng B theo transcript.

## Kiểm tra
- npm test: 23 bài kiểm tra cơ sở, 10 đề ETS 2027 và luồng API chấm điểm/mở PDF.
- npm run build: tạo dist thành công.
- Kiểm tra giao diện trên Chromium headless ở 1440 và 390 px bằng tài khoản/dữ liệu mô phỏng riêng; không chỉnh tài khoản thật trên Upstash.
- Các file thêm: public/ets-2027 (khoảng 535 MB), solution-files/ets-2027 (khoảng 57 MB). Tổng public khoảng 1,17 GB. Vercel production chưa được triển khai trong lượt này.

## Triển khai
Trong PowerShell tại thư mục dự án:
```powershell
git add api src scripts public/ets-2027 solution-files vercel.json package.json ETS-2027-UPDATE.md
git commit -m "Add all ETS 2027 exams and detailed PDF solutions"
git push origin main
```
Vercel nhận thay đổi từ GitHub nếu Git Integration đang bật. Kiểm tra Deployment Ready và thử một bài ETS 2027. Không dùng Vercel CLI gửi trực tiếp toàn bộ dự án lớn.
