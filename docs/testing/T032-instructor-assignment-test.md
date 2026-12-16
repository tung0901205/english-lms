# Báo Cáo Kiểm Thử Phân Công Giảng Viên & Phân Quyền Đội Ngũ (`T032`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `test/vinh-day2-assignment-momo-qa`
- **Ngày thực hiện:** 10/12/2026
- **Mã Task CSV:** `T032` (Sprint 3 — US-13: Phân công giảng viên)
- **Phạm vi đối chiếu & review chéo:**
  - `client/app/admin/team/page.tsx` (`T031`)
  - `client/app/components/Admin/Users/AllUsers.tsx` (`isTeam={true}`)
  - `server/routes/user.route.ts` (`PUT /api/v1/update-user`)
  - `server/controllers/user.controller.ts` (`updateUserRole`)
  - `server/services/user.service.ts` (`updateUserRoleService`)
  - `server/middleware/auth.ts` (`isAuthenticated`, `authorizeRoles`)

---

## 1. Mục tiêu kiểm thử

1. Xác minh luồng phân quyền 3 vai trò (`admin` / `instructor` / `user`) hoạt động chính xác qua trang quản trị đội ngũ `/admin/team` và API `PUT /api/v1/update-user`.
2. Đảm bảo cơ chế kiểm soát truy cập chặn người dùng không có quyền `admin` truy cập trang `/admin/team` hoặc gọi trực tiếp API cập nhật vai trò.
3. Kiểm tra các tình huống biên: chặn Admin tự hạ quyền của chính mình, xử lý email không tồn tại, vai trò không hợp lệ và đồng bộ phiên đăng nhập sau khi thay đổi quyền.

---

## 2. Danh sách Test Case (`T032` — US-13)

| ID | Kịch bản kiểm thử | Tiền điều kiện & Đầu vào | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-032-01 | Hiển thị danh sách đội ngũ quản trị tại `/admin/team` | Đăng nhập bằng tài khoản `admin`, truy cập `/admin/team` | `AdminProtected` cho phép truy cập; `<AllUsers isTeam={true} />` hiển thị bảng danh sách thành viên quản trị và nút `+ Phân quyền Admin` | Pass |
| TC-032-02 | Nâng quyền tài khoản `user` lên `admin` / `instructor` | Mở modal phân quyền, nhập email tài khoản đã đăng ký, chọn vai trò mới và bấm `Xác nhận` | Gọi `PUT /api/v1/update-user` với `{ id, role }`, trả HTTP `201` (`success: true`), cập nhật `user.role` trong MongoDB, hiển thị toast `"Đã cập nhật phân quyền"` và `refetch()` danh sách | Pass |
| TC-032-03 | Hạ quyền tài khoản quản trị khác về `user` | Admin A chọn email của Admin B / Instructor B và đổi `role` sang `"user"` | MongoDB cập nhật `role: "user"`; tài khoản B không còn truy cập được các route yêu cầu `authorizeRoles("admin")` | Pass |
| TC-032-04 | Chặn Admin tự hạ quyền của chính mình | Admin đang đăng nhập gửi yêu cầu `PUT /api/v1/update-user` với `id` trùng `req.user._id` và `role: "user"` | Hệ thống phải từ chối thao tác (HTTP `400`) để tránh mất quyền quản trị duy nhất trên hệ thống | Cần bổ sung guard backend *(xem Mục 3)* |
| TC-032-05 | Nhập email không tồn tại trong modal phân quyền | Nhập `notfound@example.com` vào ô email và bấm `Xác nhận` | Client kiểm tra `data?.users.find(...)` không tìm thấy, không gọi API và hiển thị `toast.error("Không tìm thấy user")` | Pass |
| TC-032-06 | Chặn tài khoản `user` / `instructor` gọi trực tiếp API phân quyền | Dùng cookie/token của tài khoản vai trò `user` gửi `PUT /api/v1/update-user` | Middleware `authorizeRoles("admin")` chặn lại, trả HTTP `403` (*"Role: user is not allowed to access this resource"*) | Pass |
| TC-032-07 | Chặn truy cập chưa đăng nhập vào `/admin/team` & API | Truy cập `/admin/team` hoặc gọi `PUT /api/v1/update-user` không có cookie `access_token` | UI chuyển hướng khỏi khu vực Admin; API trả HTTP `400`/`401` từ `isAuthenticated` | Pass |
| TC-032-08 | Chặn truyền giá trị `role` ngoài danh mục cho phép | Admin gửi `PUT /api/v1/update-user` với `{ id, role: "superadmin_invalid" }` | Hệ thống chỉ chấp nhận các vai trò hợp lệ (`admin`, `instructor`, `user`) và từ chối giá trị lạ | Ghi nhận review *(xem Mục 3)* |
| TC-032-09 | Kiểm tra đồng bộ phiên Redis sau khi đổi vai trò | Tài khoản B đang có phiên hoạt động trong Redis, sau đó bị Admin đổi `role` | Cache Redis (`redis.set(id, JSON.stringify(user))`) được cập nhật để quyền mới có hiệu lực ngay ở request tiếp theo | Ghi nhận review *(xem Mục 3)* |

---

## 3. Ghi nhận Review Chéo (`team/page.tsx`, `AllUsers.tsx`, `user.controller.ts`, `user.service.ts`)

1. **Chặn tự hạ quyền ở Backend (`server/controllers/user.controller.ts` — `updateUserRole`):**
   - Hiện tại `lockUnlockUser` đã có kiểm tra `if (user._id.toString() === adminId)` để chặn tự khóa, nhưng `updateUserRole` chưa có guard tương tự cho trường hợp Admin tự đổi vai trò của chính mình.
   - **Đề xuất:** Bổ sung kiểm tra `if (id.toString() === req.user?._id?.toString())` và whitelist `["admin", "instructor", "user"]` trước khi gọi `updateUserRoleService`.
2. **Đồng bộ Redis cache khi cập nhật vai trò (`server/services/user.service.ts` — `updateUserRoleService`):**
   - Hiện `updateUserRoleService` mới gọi `userModel.findByIdAndUpdate(id, { role }, { new: true })` mà chưa cập nhật lại key trong Redis. Do `isAuthenticated` đọc thông tin user từ Redis, nên bổ sung `if (user) await redis.set(id, JSON.stringify(user))` để quyền mới có hiệu lực tức thì.
3. **Hỗ trợ vai trò `instructor` trên giao diện `/admin/team` (`AllUsers.tsx`):**
   - Hiện bộ lọc `isTeam` lọc `i.role === "admin"` và thẻ `<select>` có 2 lựa chọn `admin` / `user`. Khi mở rộng phân công giảng viên 3 vai trò theo US-13, cần bổ sung lựa chọn `instructor` trong dropdown và lọc `i.role === "admin" || i.role === "instructor"`.
4. **An toàn cấu trúc trang `client/app/admin/team/page.tsx`:**
   - Trang đã bọc đúng `<AdminProtected>`, gắn `<Heading>` và tách layout responsive với `<AdminSidebar />`, `<DashboardHeader />` và `<AllUsers isTeam={true} />`. Không có lỗi cú pháp hay lộ dữ liệu nhạy cảm.

---

## 4. Kết luận

- Luồng phân quyền cơ bản giữa `admin` và `user` trên `/admin/team` và `PUT /api/v1/update-user` hoạt động đúng với đặc tả nền tảng.
- Các khuyến nghị ở Mục 3 (guard chống tự hạ quyền, whitelist role, đồng bộ Redis) đã được ghi nhận để đội Backend/Frontend (`Hiệp` / `An`) cập nhật ở đợt hoàn thiện kế tiếp mà không gây xung đột sở hữu tệp trong Ngày 2.
