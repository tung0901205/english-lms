# T066 – Chiến lược sao lưu và khôi phục (EngGo LMS)

Người phụ trách: Nguyễn An · Sprint 5 · Nhánh `docs/an-day7-backup-strategy-final-audit`

## 1. Phạm vi cần bảo vệ

| Thành phần | Nơi lưu | Mức quan trọng |
|---|---|---|
| Mã nguồn client (Next.js) + server (Express/TS) | GitHub `tung0901205/english-lms` | Cao |
| Dữ liệu MongoDB (users, courses, orders, layouts, notifications, chatHistory, essaySubmission) | MongoDB Atlas | Rất cao |
| Cache phiên đăng nhập | Redis (Upstash) | Thấp – tạo lại được |
| Ảnh/khóa học, avatar | Cloudinary | Trung bình |
| Video bài học | VdoCipher | Trung bình (bên thứ ba giữ bản gốc) |
| Biến môi trường (`.env`) | Máy dev + nền tảng deploy | Rất cao – **không bao giờ commit** |

## 2. Mục tiêu khôi phục

- RPO (mất dữ liệu tối đa chấp nhận được): 24 giờ.
- RTO (thời gian dựng lại tối đa): 4 giờ.

## 3. Chính sách sao lưu

1. **Mã nguồn**: mọi thay đổi đi qua nhánh tính năng → Pull Request → review chéo → merge `main`. Gắn tag phát hành `v1.0.0` sau khi merge đủ. Mỗi thành viên giữ một bản clone cục bộ.
2. **MongoDB**: bật snapshot tự động của Atlas (nếu gói cho phép); ngoài ra chạy `mongodump` hằng ngày:
   ```bash
   mongodump --uri "$DB_URL" --gzip --archive=backup/englms-$(date +%F).gz
   ```
   Giữ 7 bản ngày + 4 bản tuần. Lưu ở thư mục không đồng bộ lên GitHub.
3. **Cloudinary**: dùng Admin API xuất danh sách `public_id` hằng tuần để có thể tải lại.
4. **Biến môi trường**: lưu trong trình quản lý mật khẩu của nhóm; repo chỉ chứa `.env.example` không có giá trị thật. Khóa Gemini/Stripe/Cloudinary bị lộ phải được thu hồi và cấp lại ngay.
5. **Redis**: không sao lưu – dữ liệu phiên tự tạo lại khi người dùng đăng nhập.

## 4. Quy trình khôi phục

1. Clone repo, `git checkout v1.0.0` (hoặc commit ổn định gần nhất).
2. Tạo `.env` từ trình quản lý mật khẩu theo mẫu `.env.example`.
3. Khôi phục DB: `mongorestore --uri "$DB_URL" --gzip --archive=backup/englms-YYYY-MM-DD.gz --drop`.
4. `npm ci` ở `client/` và `server/`, chạy `npm run build`, khởi động server.
5. Kiểm thử khói: đăng nhập, xem danh sách khóa học, mở 1 bài học, gọi `/api/v1/ai/...` (AI), xuất CSV hóa đơn ở trang admin.

## 5. Diễn tập

Mỗi Sprint diễn tập khôi phục DB vào một cluster thử nghiệm một lần, ghi lại thời gian thực tế so với RTO.

## 6. Rủi ro đã xử lý trong Sprint 5

- Xóa dòng log in tiền tố `GEMINI_API_KEY` trong `server/services/ai.service.ts`; khóa chỉ gửi qua header `x-goog-api-key`, không còn nằm trên URL.
- Tên model Gemini đưa vào biến `GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`) để đổi model không cần sửa code.
- File thử `server/testXemGeminiModel.ts` không đưa vào bản phát hành.
