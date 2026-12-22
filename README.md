# TOEIC Studio · Phòng thi mô phỏng

Website mô phỏng TOEIC Listening & Reading trên máy tính với 10 đề ETS 2022.

## Chạy trên máy

Dùng Node.js 20.12 trở lên. Mở thư mục này trong VS Code, mở Terminal và chạy `npm run dev`. Mở địa chỉ in trong Terminal (mặc định là [http://localhost:5173](http://localhost:5173)). Nếu cổng mặc định đang được dùng, máy chủ sẽ tự thử cổng tiếp theo. Dự án không cần cài gói npm.

Chạy `npm run build` để tạo trang tĩnh trong `dist/`. Chạy `npm run preview` để xem bản build tại [http://localhost:4173](http://localhost:4173).

## Giao diện

Trang đăng nhập tham khảo bố cục [login-02 của shadcn/ui](https://ui.shadcn.com/blocks/login). Danh mục đề và lịch sử tham khảo [Tabler](https://preview.tabler.io/cards.html). Các màn hình dùng HTML, CSS và JavaScript của dự án. Giao diện dùng [Tabler Icons](https://tabler.io/icons) (MIT) trong `src/icons.js` và [Plus Jakarta Sans](https://fontsource.org/fonts/plus-jakarta-sans) (OFL) trong `public/studio/`. Website tuân theo tùy chọn giảm chuyển động trên thiết bị.

Ảnh giao diện từ Pexels được lưu sẵn trong `public/studio/` để website tự phục vụ khi triển khai.

- Trang đăng nhập dùng [ảnh sinh viên trong thư viện của Yan Krukau](https://www.pexels.com/photo/a-student-using-her-laptop-in-the-library-8199252/).
- Đầu trang danh sách đề dùng [ảnh Tower Bridge của Seray D. Mesebuken](https://www.pexels.com/photo/iconic-tower-bridge-in-london-skyline-33843218/).
- Cả 10 đề ETS dùng chung [ảnh tai nghe và sách của Sound On](https://www.pexels.com/photo/books-between-headphones-3394659/).

## Tài khoản và phân quyền

- Chọn **Đăng nhập admin** và dùng tài khoản `admin`. Mật khẩu nằm dưới dạng băm trong cấu hình máy chủ. Trong mục **Quyền làm bài**, admin có thể nhập username để cấp quyền trước hoặc duyệt username đã đăng nhập. Nút **Xem lịch sử** hiển thị các lượt thi đã lưu của username đó.
- Người làm bài dùng username gồm 2–30 ký tự, bằng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang. Chữ hoa và chữ thường được quy về cùng một username. Bất kỳ ai biết username đã được duyệt đều có thể đăng nhập bằng tên đó.
- Khi chạy localhost, cấu hình đăng nhập nằm trong `.env.local` và dữ liệu tài khoản, lịch sử lưu trong `.local-accounts.json`. Bài đang làm và kết quả chưa đồng bộ lưu riêng theo username trong trình duyệt. Dữ liệu trước khi có tài khoản vẫn nằm trong khóa lưu trữ cũ của trình duyệt.
- Trên Vercel, khai báo `TOEIC_ADMIN_PASSWORD_HASH`, `TOEIC_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` trong biến môi trường. Dùng bản băm mật khẩu từ cấu hình localhost, tạo khóa phiên riêng cho Vercel bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` và lấy URL cùng token từ cơ sở dữ liệu Upstash Redis của bạn. API `/api/access` lưu quyền và lịch sử trên Redis để dữ liệu tồn tại qua các lần triển khai.

## Luồng làm bài

- Thử âm lượng trước khi vào thi. Đề thi đầy đủ có 100 câu Listening và 100 câu Reading. Thời lượng Listening theo audio gốc, thời lượng Reading là 75 phút.
- Listening tự hiển thị từng nhóm câu theo mốc audio. Khi audio kết thúc hoặc hết giờ Listening, hệ thống chuyển sang Reading. Trong Reading, người làm bài có thể quay lại câu trước, đánh dấu và lọc câu bỏ trống trong bảng câu hỏi. Hết giờ Reading thì bài tự nộp.
- Bấm **Nộp bài** trong phòng thi để xem kết quả và về danh sách đề. Nếu tải lại hoặc đóng trang, hệ thống chốt bài theo các câu đã trả lời và lưu tạm trên trình duyệt khi cần đồng bộ.
- Sau khi nộp bài, người thi xem số câu đúng của từng kỹ năng và các đáp án đã chọn. Tab **Lịch sử** trên thanh điều hướng mở lại các bài đã nộp. Admin xem kết quả đã đồng bộ trong mục quản trị username.

## Thêm đề đầy đủ khi có dữ liệu

### ETS 2022 · Test 1 đến Test 10

Mỗi đề có 200 câu và chấm bằng hai bảng đáp án đã nhập. Đồng hồ Listening đặt theo file nghe gốc (46:10 cho Test 1, 45:59 cho Test 4, 46:05 cho Test 6, 46:12 cho Test 7, 46:08 cho Test 8, 45:56 cho Test 9, 46:04 cho Test 10 và 46:09 cho các đề còn lại). Audio phát liền mạch một lượt, người thi chọn nhóm câu đang nghe trên bảng số. Khi hết audio, hệ thống chuyển sang 75 phút Reading. Phần đọc có thể đánh dấu câu và rà soát trước khi nộp.

Trên localhost, Test 1 đọc nội dung từ `.local-exam-content/`. Các đề tiếp theo dùng thư mục `.local-exam-content-test-N/` theo số đề. Part 6 và Part 7 hiển thị các khung đoạn đọc cắt trực tiếp từ PDF, cùng với câu hỏi và lựa chọn có thể bấm. Ảnh Part 1 và hình minh họa Listening được cắt riêng. Bản thi dùng PDF trong trình duyệt khi dữ liệu văn bản cục bộ không có, với trang mở theo nhóm câu đang chọn.

Khi chạy `npm run dev`, máy chủ ưu tiên tệp gốc được cấu hình trong `.local-exam-files.json` và các thư mục nội dung cục bộ. Nếu đường dẫn không còn dùng được, máy chủ dùng bản trong `public/local-exam/`. Lệnh `npm run build` sao chép các tệp trong `public/` vào `dist/`. Lệnh `npm run preview` sử dụng trực tiếp bản build như khi triển khai lên Vercel. Khi thiếu PDF hoặc MP3, trình duyệt cho phép chọn đúng tệp gốc và kiểm tra trước khi dùng.

### Đề khác

Đầu vào cần có đề 7 Part, hình ảnh hoặc biểu đồ đi kèm, một file audio toàn phần Listening và đáp án 200 câu. Mốc câu hỏi được lấy từ file audio để phòng thi tự chuyển nhóm đúng lúc.

1. Đặt audio và ảnh trong `public/media/`, ví dụ `public/media/test-01/listening.mp3`.
2. Tạo `public/exams/test-01.json` có `id` duy nhất, `title`, `audio` (ví dụ `/media/test-01/listening.mp3`) và mảng `groups` theo thứ tự làm bài.
3. Mỗi nhóm có `part` và `questions`. Mỗi câu có `id` liên tục từ 1 đến 200, `options` theo thứ tự A–D (riêng Part 2 là A–C), `correct` là chỉ số bắt đầu từ 0 và `prompt` từ Part 3 trở đi. Với Part 1–2, giao diện chỉ hiện chữ cái để người thi nghe nội dung từ audio.
4. Mỗi nhóm Listening có `start` tính bằng giây từ đầu file. Part 1–2 dùng một câu mỗi nhóm. Part 3–4 dùng ba câu mỗi nhóm. Dùng `image` cho hình Part 1 hoặc biểu đồ có sẵn. Part 6–7 dùng `passages` gồm các mục có `title` (tùy chọn), `paragraphs` (mảng chuỗi) hoặc `image`.
5. Thêm `"test-01.json"` vào mảng trong `public/exams/catalog.json`. Hệ thống kiểm tra mốc audio, thứ tự câu và số câu theo Part khi tải đề. Số câu các Part lần lượt là 6, 25, 39, 30, 30, 16 và 54. Đổi `id` khi phát hành bản sửa nội dung để bài đang làm luôn gắn với đúng phiên bản đề.
