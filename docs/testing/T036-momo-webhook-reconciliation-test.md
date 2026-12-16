# Báo Cáo Kiểm Thử Đối Chiếu Giao Dịch & Webhook MoMo (`T036`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `test/vinh-day2-assignment-momo-qa`
- **Ngày thực hiện:** 10/12/2026
- **Mã Task CSV:** `T036` (Sprint 3 — US-15: Ghi nhận và xác nhận học phí)
- **Phạm vi đối chiếu & review chéo:**
  - `server/controllers/order.controller.ts` (`createMoMoPayment`, `webhookMoMo`, `refundOrder`, `getAllOrders`, Cron Job)
  - `server/models/order.model.ts` (`OrderModel`, enum trạng thái `Pending | Success | Failed | Expired | Refunded`)
  - `server/routes/order.route.ts` (`/get-orders`, `/payment/momo`, `/payment/webhook`, `/refund-order`)
  - `server/services/order.service.ts` (`getAllOrdersService`)
  - `server/mails/order-confirmation.ejs`
  - `client/redux/features/orders/ordersApi.ts`

---

## 1. Mục tiêu kiểm thử & Cơ chế chữ ký MoMo

### 1.1. Công thức chữ ký HMAC-SHA256 tạo giao dịch (`POST /api/v1/payment/momo`)
Chuỗi gốc `rawSignature` ký bằng `process.env.MOMO_SECRET_KEY`:
```text
accessKey=<MOMO_ACCESS_KEY>&amount=<amountStr>&extraData=orderDbId=<order._id>&ipnUrl=<MOMO_IPN_URL>&orderId=<partnerCode-timestamp>&orderInfo=<orderInfo>&partnerCode=<MOMO_PARTNER_CODE>&redirectUrl=<MOMO_REDIRECT_URL>&requestId=<requestId>&requestType=captureWallet
```

### 1.2. Công thức xác thực chữ ký IPN Callback (`POST /api/v1/payment/webhook`)
Chuỗi gốc `rawSignature` đối chiếu bằng `crypto.createHmac("sha256", secretKey).update(rawSignature).digest("hex")`:
```text
accessKey=<MOMO_ACCESS_KEY>&amount=<amount>&extraData=<extraData>&message=<message>&orderId=<orderId>&orderInfo=<orderInfo>&orderType=<orderType>&partnerCode=<partnerCode>&payType=<payType>&requestId=<requestId>&responseTime=<responseTime>&resultCode=<resultCode>&transId=<transId>
```

---

## 2. Danh sách Test Case (`T036` — US-15)

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-036-01 | Tạo giao dịch thanh toán MoMo Sandbox hợp lệ | User đã đăng nhập gửi `POST /api/v1/payment/momo` với `{ courseId, amount }` của khóa chưa mua | Tạo bản ghi `OrderModel` với `status: "Pending"`, gắn `extraData = "orderDbId=<newOrder._id>"`, gọi MoMo Sandbox API thành công và trả HTTP `200` kèm `payUrl`, `qrCodeUrl` | Pass |
| TC-036-02 | Chặn mua trùng khóa học đã sở hữu | User đã có `courseId` trong `user.courses` tiếp tục gọi `POST /api/v1/payment/momo` | Trả HTTP `400` với thông báo `"Bạn đã mua khóa học này rồi"`, không tạo đơn `Pending` mới | Pass |
| TC-036-03 | Tạo giao dịch với `courseId` không tồn tại | Gửi `POST /api/v1/payment/momo` với `courseId` không có trong `CourseModel` | Trả HTTP `404` với thông báo `"Không tìm thấy khóa học"` | Pass |
| TC-036-04 | Webhook IPN hợp lệ — Thanh toán thành công (`resultCode = 0`) | MoMo gửi `POST /api/v1/payment/webhook` với chữ ký HMAC-SHA256 hợp lệ, `resultCode: 0`, `extraData: "orderDbId=<id>"` | Xác thực chữ ký khớp -> `order.status = "Success"`, lưu `order.paymentInfo`, thêm `{ courseId }` vào `user.courses`, đồng bộ `redis.set(user._id, ...)`, tăng `course.purchased + 1`, tạo `NotificationModel`, gửi email `order-confirmation.ejs`, trả HTTP `200` | Pass |
| TC-036-05 | Webhook IPN hợp lệ — Thanh toán thất bại / hủy (`resultCode != 0`) | MoMo gửi IPN với chữ ký hợp lệ và `resultCode: 1006` (người dùng hủy giao dịch) | Cập nhật `order.status = "Failed"`, lưu `paymentInfo`; **không** thêm khóa vào `user.courses`, **không** tăng `course.purchased`, trả HTTP `200` | Pass |
| TC-036-06 | Chặn Webhook giả mạo sai chữ ký HMAC-SHA256 | Gửi `POST /api/v1/payment/webhook` với `signature` sai hoặc sửa giá trị `amount` / `resultCode` sau khi ký | `signature !== generatedSignature` -> trả HTTP `400` (`"Chữ ký không hợp lệ"`), đơn hàng giữ nguyên `Pending`, không cấp quyền học | Pass |
| TC-036-07 | Kiểm tra tính bất biến (Idempotency) khi MoMo gửi lặp IPN | Gửi lại cùng payload IPN thành công (`resultCode: 0`) lần thứ 2 cho đơn hàng đã có `status: "Success"` | Điều kiện `if (order && order.status === "Pending")` bỏ qua xử lý lại -> không thêm trùng khóa học vào `user.courses`, không cộng đôi `course.purchased`, vẫn trả HTTP `200` | Pass |
| TC-036-08 | Đối chiếu mã đơn hàng `extraData` không tồn tại trong DB | Gửi IPN có chữ ký hợp lệ nhưng `orderDbId` không khớp bản ghi nào trong MongoDB | `OrderModel.findById(orderDbId)` trả `null`, server không crash và trả HTTP `200` an toàn | Pass |
| TC-036-09 | Tự động hủy đơn `Pending` quá hạn 10 phút (Cron Job) | Tạo đơn `Pending` và không thanh toán quá 10 phút; chờ lịch `nodeCron.schedule("*/5 * * * *")` chạy | Cron Job cập nhật `status` từ `"Pending"` sang `"Expired"` cho các đơn có `createdAt < now - 10 phút` | Pass |
| TC-036-10 | Đối chiếu danh sách đơn hàng từ phía Admin (`GET /api/v1/get-orders`) | Admin gọi `GET /api/v1/get-orders`; sau đó thử lại với tài khoản `user` | Admin nhận đủ danh sách đơn sắp xếp theo `createdAt` giảm dần để đối soát `order._id`, `paymentInfo.transId`, `status`; tài khoản `user` bị chặn với HTTP `403` | Pass |

---

## 3. Ghi nhận Review Chéo & Bảo mật (`server/controllers/order.controller.ts`)

1. **Quản lý biến môi trường bí mật (Đạt chuẩn Phần 5):**
   - Toàn bộ cấu hình MoMo (`MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `MOMO_REDIRECT_URL`, `MOMO_IPN_URL`) đều đọc từ `process.env`, không hardcode khóa bí mật trong mã nguồn và không in `secretKey` ra console.
2. **Đề xuất tăng cường bảo mật đối chiếu số tiền (Price Tampering Guard):**
   - Hiện `createMoMoPayment` đọc `amount` từ `req.body` và `webhookMoMo` chưa đối chiếu `Number(amount) === course.price`.
   - **Đề xuất:** Ở bản cải tiến sau, nên lấy trực tiếp `course.price` từ MongoDB thay vì tin tưởng `req.body.amount` từ client, và xác minh `Number(amount) === course.price` trong `webhookMoMo` trước khi chuyển trạng thái `Success`.
3. **Đề xuất so sánh chữ ký chống Timing Attack:**
   - Có thể nâng cấp phép so sánh `signature !== generatedSignature` sang `crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(generatedSignature))` (sau khi kiểm tra độ dài bằng nhau).
4. **Ghi nhận phụ thuộc giữa `order.controller.ts` và `notification.model.ts`:**
   - `order.controller.ts` import `NotificationModel` (sẽ được đẩy chính thức ở Ngày 6 theo lịch trình `T060`), phù hợp với lưu ý phụ thuộc build sớm tại Mục 2.4 của kế hoạch.

---

## 4. Kết luận

- Luồng tạo đơn hàng `Pending`, ký và xác thực chữ ký HMAC-SHA256 của MoMo IPN Webhook, đối chiếu `orderDbId` qua `extraData`, cơ chế chống xử lý trùng IPN và Cron Job hết hạn sau 10 phút đều đáp ứng yêu cầu kiểm thử đối chiếu giao dịch (`T036`).
- Không có dữ liệu nhạy cảm hay bí mật môi trường nào bị rò rỉ trong báo cáo và mã nguồn đối chiếu.
