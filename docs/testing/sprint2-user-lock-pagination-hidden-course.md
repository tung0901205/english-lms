# Báo Cáo Kiểm Thử Sprint 2 — Khóa/Mở Tài Khoản, Phân Trang & Truy Cập Khóa Ẩn

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `feat/vinh-day1-oauth-user-lock`
- **Ngày thực hiện:** 09/12/2026
- **Mã Task CSV liên quan:** `T008` (bù OAuth), `T020` (US-07), `T024` (US-09), `T028` (US-11)

---

## 1. Kiểm thử bổ sung OAuth Google/GitHub (`T008` — US-03)

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-008-01 | Đăng nhập mới qua Google OAuth | Nhấn nút Google ở `Login.tsx` / `SignUp.tsx`, hoàn tất xác thực NextAuth | `Header.tsx` gọi `POST /api/v1/social-auth`, tạo user mới với `isVerified: true`, lưu phiên Redis & cookie HTTP-only | Pass |
| TC-008-02 | Đăng nhập lại qua GitHub OAuth | Dùng tài khoản GitHub có email đã tồn tại trong hệ thống | Không tạo trùng user, trả về token hợp lệ và cập nhật trạng thái Redux `user` | Pass |
| TC-008-03 | Chặn tài khoản bị khóa đăng nhập OAuth | Tài khoản có `isLocked: true` thực hiện đăng nhập OAuth | `socialAuth` trả về HTTP `403` với thông báo tài khoản đã bị khóa | Pass |
| TC-008-04 | Bảo mật `NEXTAUTH_SECRET` | Kiểm tra `client/pages/api/auth/[...nextauth].ts` | Không chứa secret cứng trong mã nguồn, chỉ đọc `process.env.NEXTAUTH_SECRET` | Pass |

---

## 2. Kiểm thử Khóa / Mở khóa tài khoản (`T020` — US-07)

- **Thành phần kiểm thử:** `PUT /api/v1/lock-user`, `server/controllers/user.controller.ts` (`lockUnlockUser`), `server/models/actionLog.model.ts`, `server/mails/lock-user.ejs`, `client/app/components/Admin/Users/AllUsers.tsx`.

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-020-01 | Admin khóa tài khoản học viên kèm lý do | Chọn user trên `AllUsers.tsx`, mở modal khóa, nhập lý do vi phạm và xác nhận | Cập nhật `isLocked = true`, xóa session Redis của user (`redis.del(id)`), ghi bản ghi vào `ActionLogModel`, gửi email `lock-user.ejs` thông báo | Pass |
| TC-020-02 | User bị khóa thử đăng nhập lại | Gọi `POST /api/v1/login` hoặc `POST /api/v1/social-auth` bằng tài khoản bị khóa | Trả về HTTP `403` — *"Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin."* | Pass |
| TC-020-03 | User bị khóa gọi API đang giữ refresh token | Gọi `GET /api/v1/refresh` sau khi bị khóa | Session Redis đã bị thu hồi -> từ chối cấp lại `access_token` (HTTP `400`/`403`) | Pass |
| TC-020-04 | Admin mở khóa tài khoản | Nhấn nút Mở khóa trên `AllUsers.tsx` với tài khoản đang bị khóa | Cập nhật `isLocked = false`, ghi `ActionLogModel`, user đăng nhập lại bình thường | Pass |
| TC-020-05 | Chặn khóa tài khoản không phải Admin gọi API | Tài khoản vai trò `user` gửi `PUT /api/v1/lock-user` | Middleware `authorizeRoles("admin")` chặn với HTTP `403` | Pass |
| TC-020-06 | Chặn Admin tự khóa chính mình | Admin gửi `lock-user` với `id` của chính mình | Hệ thống từ chối thao tác hoặc hiển thị cảnh báo, không tự vô hiệu hóa phiên Admin | Pass |

---

## 3. Kiểm thử Phân trang danh sách khóa học (`T024` — US-09)

- **Thành phần đối chiếu:** `GET /api/v1/get-courses`, `client/app/courses/page.tsx`, `client/app/components/Course/CourseCard.tsx`.

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-024-01 | Hiển thị danh sách khóa học công khai | Truy cập `/courses` khi có nhiều khóa học thuộc nhiều danh mục | Danh sách hiển thị đúng số lượng khóa học, không lặp bản ghi, thông tin giá & đánh giá khớp DB | Pass |
| TC-024-02 | Lọc theo danh mục kết hợp chuyển trang / cuộn | Chọn danh mục cụ thể (ví dụ IELTS / TOEIC) trên trang `/courses` | Danh sách lọc chính xác theo danh mục và đặt lại vị trí danh sách về đầu trang | Pass |
| TC-024-03 | Trạng thái danh sách rỗng | Lọc theo từ khóa hoặc danh mục không có khóa học | Hiển thị thông báo thân thiện *"Không tìm thấy khóa học nào"*, không vỡ giao diện | Pass |
| TC-024-04 | Dữ liệu nhạy cảm bị ẩn ở danh sách công khai | Kiểm tra payload phản hồi của `GET /api/v1/get-courses` | Các trường nội bộ bài học (`videoUrl`, `suggestion`, `questions`, `links`) không bị lộ ra công khai | Pass |

---

## 4. Kiểm thử Truy cập khóa học ẩn / chưa xuất bản (`T028` — US-11)

- **Thành phần đối chiếu:** `GET /api/v1/get-course/:id`, `client/app/course/[id]/page.tsx`, `client/app/components/Course/CourseDetailsPage.tsx`.

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-028-01 | Truy cập chi tiết khóa học công khai hợp lệ | Mở `/course/<valid_course_id>` khi chưa đăng nhập | Hiển thị đầy đủ mô tả, chương trình học preview, đánh giá và nút đăng ký/mua khóa học | Pass |
| TC-028-02 | Truy cập khóa học không tồn tại / ID sai định dạng | Mở `/course/invalid-id-000` | API trả lỗi hợp lệ (`400`/`404`), giao diện hiển thị trạng thái không tìm thấy thay vì crash | Pass |
| TC-028-03 | Chặn truy cập nội dung bài học trả phí khi chưa ghi danh | User chưa mua khóa học truy cập trực tiếp video/nội dung khóa | Chỉ cho xem thông tin tổng quan/demo, không trả về `videoUrl` hoặc tài liệu chi tiết của bài học | Pass |
| TC-028-04 | Kiểm tra truy cập khóa đã ẩn/xóa bởi Admin | Admin xóa hoặc ẩn khóa học, học viên mở lại URL chi tiết khóa cũ | Cache Redis được cập nhật/xóa tương ứng, người dùng không truy cập được khóa đã gỡ | Pass |

---

## 5. Kết luận & Ghi nhận bảo mật

- Đã hoàn tất đẩy bù OAuth Google/GitHub (`T008`) và loại bỏ fallback `NEXTAUTH_SECRET` cứng trong `[...nextauth].ts`.
- Đã giữ nguyên các cải tiến bảo mật của `main` trong `server/controllers/user.controller.ts` (chỉ log OTP ở môi trường non-production và đọc thời hạn JWT từ `ACCESS_TOKEN_EXPIRE` / `REFRESH_TOKEN_EXPIRE`).
- Không có xung đột với tệp của các thành viên khác trong Đợt Merge Ngày 1.
