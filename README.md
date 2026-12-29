# TOEIC Studio · Phòng thi mô phỏng

Website mô phỏng TOEIC Listening & Reading trên máy tính với 10 đề ETS 2022.

## Chạy trên máy

Dùng Node.js 20.12 trở lên. Mở thư mục này trong VS Code, mở Terminal và chạy `npm run dev`. Mở địa chỉ in trong Terminal (mặc định là [http://localhost:5173](http://localhost:5173)). Nếu cổng mặc định đang được dùng, máy chủ sẽ tự thử cổng tiếp theo. Dự án không cần cài gói npm.

Chạy `npm run build` để tạo trang tĩnh trong `dist/`. Chạy `npm run preview` để xem bản build tại [http://localhost:4173](http://localhost:4173). Chạy `npm test` để kiểm tra 10 đề, 540 nhóm Listening, quy tắc làm bài và chấm kết quả.

Chi tiết đợt nâng cấp chế độ thi máy: [NANG_CAP_THI_MAY.md](NANG_CAP_THI_MAY.md).

## Giao diện

Trang đăng nhập tham khảo bố cục [login-02 của shadcn/ui](https://ui.shadcn.com/blocks/login). Danh mục đề và lịch sử tham khảo [Tabler](https://preview.tabler.io/cards.html). Các màn hình dùng HTML, CSS và JavaScript của dự án. Giao diện dùng [Tabler Icons](https://tabler.io/icons) (MIT) trong `src/icons.js` và [Plus Jakarta Sans](https://fontsource.org/fonts/plus-jakarta-sans) (OFL) trong `public/studio/`. Website tuân theo tùy chọn giảm chuyển động trên thiết bị.

Ảnh giao diện được lưu sẵn trong `public/studio/` để website tự phục vụ khi triển khai.

- Trang đăng nhập dùng poster `login-collage.webp` ghép từ năm ảnh do chủ dự án cung cấp.
- Đầu trang danh sách đề dùng ảnh `hvl-stage.webp` do chủ dự án cung cấp.
- Cả 10 đề ETS dùng chung [ảnh tai nghe và sách của Sound On](https://www.pexels.com/photo/books-between-headphones-3394659/).

## Tài khoản và phân quyền

- Chọn **Đăng nhập admin** và dùng tài khoản `admin`. Mật khẩu nằm dưới dạng băm trong cấu hình máy chủ. Trong mục **Quyền làm bài**, admin có thể nhập username để cấp quyền trước hoặc duyệt username đã đăng nhập. Nút **Xem lịch sử** hiển thị các lượt thi đã lưu của username đó.
- Người làm bài dùng username gồm 2–30 ký tự, bằng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang. Chữ hoa và chữ thường được quy về cùng một username. Bất kỳ ai biết username đã được duyệt đều có thể đăng nhập bằng tên đó.
- Khi chạy localhost, cấu hình đăng nhập nằm trong `.env.local` và dữ liệu tài khoản, lịch sử lưu trong `.local-accounts.json`. Bài đang làm và kết quả chưa đồng bộ lưu riêng theo username trong trình duyệt. Dữ liệu trước khi có tài khoản vẫn nằm trong khóa lưu trữ cũ của trình duyệt.
- Trên Vercel, khai báo `TOEIC_ADMIN_PASSWORD_HASH`, `TOEIC_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` trong biến môi trường. Dùng bản băm mật khẩu từ cấu hình localhost, tạo khóa phiên riêng cho Vercel bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` và lấy URL cùng token từ cơ sở dữ liệu Upstash Redis của bạn. API `/api/access` lưu quyền và lịch sử trên Redis để dữ liệu tồn tại qua các lần triển khai.

## Luồng làm bài

- Thử và chỉnh âm lượng trước khi vào thi. Audio của đề được tải đầy đủ và xác minh trước khi bắt đầu. Đề thi đầy đủ có 100 câu Listening và 100 câu Reading. Thời lượng Listening theo audio gốc, Reading đúng 75 phút.
- Listening tự hiển thị và khóa nhóm câu theo mốc audio; không được tua, nhảy hoặc quay lại nhóm đã qua. Khi audio kết thúc, hệ thống tự chuyển sang Reading. Trong Reading có thể quay lại câu trước, đánh dấu và mở Review để rà soát. Hết giờ Reading thì bài tự nộp.
- Nút **Finish test · Nộp bài** chỉ hiện ở Reading. Nếu tải lại hoặc đóng trang, hệ thống chốt bài theo các câu đã trả lời và lưu tạm trên trình duyệt khi cần đồng bộ. Không tiếp tục bài cũ.
- Sau khi nộp bài, người thi xem số câu đúng, điểm TOEIC ước tính (quy đổi tham khảo, không phải điểm chuẩn hóa ETS) và các đáp án đã chọn. Tab **Lịch sử** mở lại các bài đã nộp. Admin xem kết quả đã đồng bộ trong mục quản trị username.

## Thêm đề đầy đủ khi có dữ liệu

### ETS 2022 · Test 1 đến Test 10

Mỗi đề có 200 câu và chấm bằng hai bảng đáp án đã nhập. Đồng hồ Listening theo thời lượng file nghe gốc (khoảng 46 phút), không cắt hoặc tăng tốc audio để ép về đúng 45 phút. File `src/listening-timing.js` ghi 54 khoảng hiển thị [start, end) mỗi đề, được phân tích từ khoảng nghỉ của chính 10 MP3. Hệ thống tự chuyển nhóm đúng mốc, không hiển thị bảng nhảy câu Listening. Khi hết audio, hệ thống chuyển sang 75 phút Reading.

Trên localhost, Test 1 đọc nội dung từ `.local-exam-content/`. Các đề tiếp theo dùng thư mục `.local-exam-content-test-N/` theo số đề. Part 6 và Part 7 hiển thị các khung đoạn đọc cắt trực tiếp từ PDF, cùng với câu hỏi và lựa chọn có thể bấm. Ảnh Part 1 và hình minh họa Listening được cắt riêng. Chế độ thi máy chỉ cho bắt đầu nếu nội dung có cấu trúc đã tải được; không mở toàn bộ PDF trong khi thi.

Khi chạy `npm run dev`, máy chủ ưu tiên tệp gốc được cấu hình trong `.local-exam-files.json` và các thư mục nội dung cục bộ. Nếu đường dẫn không còn dùng được, máy chủ dùng bản trong `public/local-exam/`. Lệnh `npm run build` sao chép các tệp trong `public/` vào `dist/`. Lệnh `npm run preview` sử dụng trực tiếp bản build như khi triển khai lên Vercel. Nếu dữ liệu chưa tải được, người thi phải tải lại và thử lại, không phải chọn PDF/MP3 thủ công.

### Đề khác

Đầu vào cần có đề 7 Part, hình ảnh hoặc biểu đồ đi kèm, một file audio toàn phần Listening và đáp án 200 câu. Mốc câu hỏi được lấy từ file audio để phòng thi tự chuyển nhóm đúng lúc.

1. Đặt audio và ảnh trong `public/media/`, ví dụ `public/media/test-01/listening.mp3`.
2. Tạo `public/exams/test-01.json` có `id` duy nhất, `title`, `audio` (ví dụ `/media/test-01/listening.mp3`) và mảng `groups` theo thứ tự làm bài.
3. Mỗi nhóm có `part` và `questions`. Mỗi câu có `id` liên tục từ 1 đến 200, `options` theo thứ tự A–D (riêng Part 2 là A–C), `correct` là chỉ số bắt đầu từ 0 và `prompt` từ Part 3 trở đi. Với Part 1–2, giao diện chỉ hiện chữ cái để người thi nghe nội dung từ audio.
4. Khai báo `audioDuration` (giây) trong đề và `start`, `end` (giây) cho từng nhóm Listening. Không dùng một bộ mốc chung hoặc chia đều thời lượng; phải xác định từ bản thu thực tế, không chồng lấn. Part 1–2 dùng một câu mỗi nhóm. Part 3–4 dùng ba câu mỗi nhóm. Dùng `image` cho hình Part 1 hoặc biểu đồ có sẵn. Part 6–7 dùng `passages` gồm các mục có `title` (tùy chọn), `paragraphs` (mảng chuỗi) hoặc `image`.
5. Thêm `"test-01.json"` vào mảng trong `public/exams/catalog.json`. Hệ thống kiểm tra mốc audio, thứ tự câu và số câu theo Part khi tải đề. Số câu các Part lần lượt là 6, 25, 39, 30, 30, 16 và 54. Đổi `id` khi phát hành bản sửa nội dung để bài đang làm luôn gắn với đúng phiên bản đề.
