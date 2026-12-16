# Báo Cáo Kiểm Thử Vòng Đời Trạng Thái Ghi Danh & Quy Trình Hoàn Tiền (`T040`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `test/vinh-day3-enrollment-status-qa`
- **Ngày thực hiện:** 11/12/2026
- **Mã Task CSV:** `T040` (Sprint 3 — US-17: Xem các khóa đang học — Kiểm thử trạng thái ghi danh)
- **Phạm vi đối chiếu:**
  - `server/models/order.model.ts` (`enum: ["Pending", "Success", "Failed", "Expired", "Refunded"]`)
  - `server/controllers/order.controller.ts` (`createMoMoPayment`, `webhookMoMo`, `refundOrder`, Cron Job hết hạn sau 10 phút)
  - `server/routes/order.route.ts` (`POST /api/v1/refund-order`, `POST /api/v1/payment/momo`, `POST /api/v1/payment/webhook`)
  - `client/app/components/Profile/Profile.tsx` (Tab **"Khóa học của tôi"** — `active === 3`)
  - `client/app/course-access/[id]/page.tsx` (Kiểm tra quyền sở hữu trước khi mở `<CourseContent />`)
  - `client/app/components/Admin/Order/AllInvoices.tsx` (Hiển thị nhãn 5 trạng thái & thao tác **Hoàn tiền**)

---

## 1. Ma trận vòng đời 5 trạng thái đơn ghi danh (`Order.status`)

| Trạng thái | Điều kiện kích hoạt | Hiển thị trong `/profile` ("Khóa học của tôi") | Quyền vào `/course-access/[id]` | Màu badge ở `AllInvoices.tsx` | Chuyển trạng thái hợp lệ tiếp theo |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **`Pending`** | Vừa tạo đơn qua `POST /api/v1/payment/momo`, chưa nhận IPN MoMo | Không hiển thị | Bị chặn (`router.replace("/")`) | Vàng (`bg-yellow-500/10`) | `Success`, `Failed`, `Expired` |
| **`Success`** | Nhận IPN MoMo hợp lệ với `resultCode === 0` | **Có hiển thị** (khớp `user.courses`) | **Được phép học** | Xanh lá (`bg-emerald-500/10`) | `Refunded` |
| **`Failed`** | Nhận IPN MoMo với `resultCode !== 0` (hủy / lỗi thanh toán) | Không hiển thị | Bị chặn (`router.replace("/")`) | Đỏ (`bg-red-500/10`) | Không (trạng thái kết thúc) |
| **`Expired`** | Cron Job `*/5 * * * *` quét đơn `Pending` quá 10 phút | Không hiển thị | Bị chặn (`router.replace("/")`) | Xám (`bg-neutral-500/10`) | Không (trạng thái kết thúc) |
| **`Refunded`** | Admin gọi `POST /api/v1/refund-order` cho đơn `Success` | **Bị gỡ bỏ** (xóa khỏi `user.courses`) | **Bị thu hồi ngay** (`router.replace("/")`) | Đỏ (`bg-red-500/10`) | Không (trạng thái kết thúc) |

---

## 2. Danh sách Test Case Kiểm Thử Trạng Thái Ghi Danh & Hoàn Tiền (`T040`)

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-040-01 | Đơn ở trạng thái `Pending` chưa được cấp quyền học | User tạo giao dịch MoMo nhưng chưa hoàn tất thanh toán; mở `/profile` tab "Khóa học của tôi" và thử truy cập `/course-access/<courseId>` | Đơn lưu `status: "Pending"`, `user.courses` chưa chứa `courseId`; tab "Khóa học của tôi" không hiện khóa này; `/course-access/<courseId>` chuyển hướng về `/` | Pass |
| TC-040-02 | Chuyển từ `Pending` -> `Success` và hiển thị trong `/profile` | MoMo gửi IPN hợp lệ với `resultCode: 0`; user tải lại `/profile` (tab `active === 3`) và bấm vào khóa học | `order.status = "Success"`, `user.courses` cập nhật và đồng bộ Redis; `Profile.tsx` hiển thị `CourseCard` của khóa; truy cập `/course-access/<courseId>` mở được `<CourseContent />` | Pass |
| TC-040-03 | Chuyển từ `Pending` -> `Failed` khi thanh toán thất bại | MoMo gửi IPN hợp lệ với `resultCode: 1006` | `order.status = "Failed"`, không thêm khóa vào `user.courses`; user vẫn có thể tạo lại giao dịch mới để mua khóa học này | Pass |
| TC-040-04 | Chuyển từ `Pending` -> `Expired` sau 10 phút không thanh toán | Tạo đơn `Pending` có `createdAt` cũ hơn 10 phút; Cron Job `*/5 * * * *` thực thi | `OrderModel.updateMany` chuyển `status` thành `"Expired"`; nếu IPN đến muộn sau khi đã `Expired`, điều kiện `order.status === "Pending"` chặn không kích hoạt lại đơn đã hết hạn | Pass |
| TC-040-05 | Admin thực hiện hoàn tiền cho đơn `Success` (`Success` -> `Refunded`) | Admin bấm nút `Hoàn tiền` trên `AllInvoices.tsx` -> gọi `POST /api/v1/refund-order` với `{ orderId }` | Trả HTTP `200` (`"Hoàn tiền thành công"`), `order.status = "Refunded"`, gỡ `courseId` khỏi `user.courses`, đồng bộ `redis.set(user._id, ...)`, giảm `course.purchased` (`Math.max(0, purchased - 1)`) và cập nhật cache Redis khóa học | Pass |
| TC-040-06 | Thu hồi quyền học ngay sau khi hoàn tiền | Sau TC-040-05, học viên tải lại `/profile` và truy cập lại `/course-access/<courseId>` | Khóa học biến mất khỏi tab "Khóa học của tôi"; `/course-access/<courseId>` phát hiện không còn trong `data.user.courses` và thực thi `router.replace("/")` | Pass |
| TC-040-07 | Chặn hoàn tiền đơn không ở trạng thái `Success` | Admin gửi `POST /api/v1/refund-order` cho đơn đang ở trạng thái `Pending`, `Failed`, `Expired` hoặc đã `Refunded` | Trả HTTP `400` với thông báo `"Chỉ có thể hoàn tiền đơn hàng đã Success"`; `course.purchased` không bị trừ âm | Pass |
| TC-040-08 | Chặn hoàn tiền với `orderId` không tồn tại | Admin gửi `POST /api/v1/refund-order` với `orderId` không hợp lệ / không có trong DB | Trả HTTP `404` với thông báo `"Không tìm thấy đơn hàng"` | Pass |
| TC-040-09 | Chặn học viên tự gọi API hoàn tiền | Tài khoản `user` gửi `POST /api/v1/refund-order` | Middleware `authorizeRoles("admin")` chặn lại và trả HTTP `403` | Pass |
| TC-040-10 | Học viên mua lại khóa học sau khi đã được `Refunded` | Sau khi đơn cũ chuyển `Refunded`, user gọi lại `POST /api/v1/payment/momo` cho cùng `courseId` | Do `courseId` đã bị gỡ khỏi `user.courses`, kiểm tra `courseExistInUser` trả `false` -> cho phép tạo đơn `Pending` mới hợp lệ | Pass |

---

## 3. Ghi nhận Kiểm thử & Đề xuất Cải tiến

1. **Đồng bộ cache Redis hai chiều khi hoàn tiền (`refundOrder`):**
   - `refundOrder` đã đồng bộ cả `redis.set(user._id.toString(), JSON.stringify(user))` lẫn `redis.set(course._id.toString(), JSON.stringify(course), "EX", 604800)`, đảm bảo học viên bị thu hồi quyền ngay lập tức và số lượng `purchased` hiển thị chính xác.
2. **Đề xuất bổ sung cho môi trường Production:**
   - Khi hoàn tiền, nên lưu thêm bản ghi `ActionLogModel` (ghi nhận `adminId`, `orderId`, lý do hoàn tiền) và gửi thông báo/email xác nhận hoàn tiền cho học viên.
   - Trên `AllInvoices.tsx`, nút `Hoàn tiền` hiện chỉ hiển thị khi `p.row.status === 'Success'` — khớp đúng ràng buộc backend. Nên tách màu badge `Refunded` (ví dụ màu tím/cam) để dễ phân biệt trực quan với `Failed` (đỏ).

---

## 4. Kết luận

- Cả **5 trạng thái** vòng đời đơn ghi danh (`Pending`, `Success`, `Failed`, `Expired`, `Refunded`) và luồng thu hồi quyền học sau khi hoàn tiền đều hoạt động nhất quán giữa MongoDB, Redis cache, API backend và giao diện học viên (`/profile`, `/course-access/[id]`).
- Đạt tiêu chí hoàn thành (DoD) của Sprint 3 (`T040`).
