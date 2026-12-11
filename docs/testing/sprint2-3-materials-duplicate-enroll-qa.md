# Checklist kiểm thử – T030 (tài liệu bài học) & T034 (chặn ghi danh trùng)

- **Người phụ trách:** Nguyễn Xuân An
- **Nhánh:** `feat/an-day2-admin-customization-qa`
- **Phạm vi:** trang quản trị Hero / FAQ / Danh mục (`/admin/hero`, `/admin/faq`, `/admin/categories`), tài liệu (links) trong nội dung khóa học, API `POST /api/v1/payment/momo`
- **Cách ghi kết quả:** điền *Kết quả thực tế*, *Đạt?* khi chạy; lỗi ghi vào Issue Tracker.

## A. Trang tùy biến giao diện (phần code của nhánh này)

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Admin mở `/admin/hero`, sửa tiêu đề + ảnh banner, Lưu | Tài khoản admin | Thông báo lưu thành công; trang chủ hiện nội dung mới |  |  |
| 2 | Học viên truy cập `/admin/hero` | Tài khoản học viên | Bị chặn / chuyển hướng (adminProtected) |  |  |
| 3 | Thêm, sửa, xóa câu hỏi ở `/admin/faq`, Lưu | 3 câu hỏi | Mục FAQ cập nhật đúng thứ tự, không mất câu cũ |  |  |
| 4 | Lưu FAQ có câu hỏi để trống | Câu hỏi rỗng | Báo lỗi / không cho lưu |  |  |
| 5 | Thêm danh mục mới ở `/admin/categories` | "IELTS Writing" | Danh mục mới xuất hiện ở bộ lọc trang `/courses` |  |  |
| 6 | Thêm danh mục trùng tên | "IELTS Writing" lần 2 | Báo trùng hoặc không tạo bản sao |  |  |

## B. T030 – Tài liệu đính kèm bài học

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Admin thêm link tài liệu (links: title + url) vào một bài học | Link PDF hợp lệ | Lưu thành công, hiển thị trong nội dung bài học |  |  |
| 2 | Học viên đã mua mở bài học, bấm link tài liệu | Học viên đã ghi danh | Mở đúng tài liệu ở tab mới |  |  |
| 3 | Link tài liệu sai định dạng | "abc" | Báo lỗi hoặc không lưu |  |  |

## C. T034 – Chặn ghi danh / mua trùng khóa học

> Theo code `order.controller.ts`: nếu khóa học đã có trong `user.courses` thì trả lỗi 400 "Bạn đã mua khóa học này rồi".

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Học viên mua khóa học lần đầu qua MoMo (sandbox) | Khóa học có giá > 0 | Tạo đơn, thanh toán xong khóa học vào "Khóa học của tôi" |  |  |
| 2 | Học viên bấm mua lại khóa đã sở hữu | Cùng khóa học | API trả 400 "Bạn đã mua khóa học này rồi", không tạo đơn mới |  |  |
| 3 | Gọi thẳng `POST /api/v1/payment/momo` với khóa đã mua | Postman + cookie học viên | Trả 400, không sinh giao dịch MoMo |  |  |
| 4 | Trang chi tiết khóa đã mua | Học viên đã ghi danh | Nút "Mua" được thay bằng "Vào học" |  |  |

## Kết luận
- Tổng số ca: 13 · Đạt: … · Không đạt: … · Ngày chạy: …/12/2026 · Người chạy: …
