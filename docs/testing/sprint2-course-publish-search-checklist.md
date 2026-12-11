# Checklist kiểm thử Sprint 2 – T022 (xuất bản/ẩn khóa học) & T026 (tìm kiếm, lọc khóa học)

- **Người phụ trách:** Nguyễn Xuân An
- **Nhánh:** `feat/an-day1-home-layout-search-qa`
- **Phạm vi:** trang chủ (`Hero`, `Courses`, `Reviews`), trang `/courses`, API `GET /api/v1/get-courses`, `GET /api/v1/get-layout/:type`
- **Môi trường:** client `npm run dev` (cổng 3000), server `npm run dev` (cổng 8000), tài khoản admin và tài khoản học viên thử nghiệm
- **Cách ghi kết quả:** điền cột *Kết quả thực tế* và *Đạt?* (Đạt / Không đạt) khi chạy thử; lỗi phát sinh ghi vào Issue Tracker (Scrum Board) và ghi mã ISS ở cột *Kết quả thực tế*.

## A. T022 – Xuất bản / ẩn khóa học

> Ghi chú khi đọc code: model `course.model.ts` và `course.controller.ts` hiện **chưa có trường/endpoint xuất bản – ẩn khóa học** (không thấy `isPublished`/`isHidden`); `GET /get-courses` trả mọi khóa học. Các ca A1–A4 dùng để xác nhận; nếu đúng là chưa có, ghi lỗi vào Issue Tracker để Tùng (chủ `course.*`) bổ sung.

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Admin tạo khóa học mới, đặt trạng thái "Ẩn" (nếu có) | Khóa học "Test ẩn" | Khóa học không xuất hiện ở trang chủ và `/courses` với học viên |  |  |
| 2 | Admin chuyển khóa học sang "Xuất bản" | Khóa học "Test ẩn" | Khóa học xuất hiện ở `/courses` sau khi tải lại trang |  |  |
| 3 | Học viên truy cập thẳng `/course/<id>` của khóa đang ẩn | Đăng nhập học viên | Không xem được chi tiết (thông báo hoặc 404) |  |  |
| 4 | Gọi `GET /api/v1/get-courses` khi có khóa ẩn | Postman | Danh sách trả về không chứa khóa đang ẩn |  |  |
| 5 | Trang chủ mục "Khóa học" (`Route/Courses.tsx`) hiển thị đúng danh sách | Có ≥ 3 khóa đã xuất bản | Hiện thẻ khóa học (CourseCard) đầy đủ tên, giá, đánh giá |  |  |

## B. T026 – Tìm kiếm & lọc khóa học

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Nhập từ khóa ở ô tìm kiếm trang chủ (Hero) rồi bấm tìm | "ielts" | Chuyển sang `/courses?title=ielts`, chỉ hiện khóa có tên chứa "ielts" |  |  |
| 2 | Tìm không phân biệt hoa thường | "IELTS" và "ielts" | Hai lần tìm cho cùng kết quả |  |  |
| 3 | Tìm từ khóa không có | "xyz123" | Hiện danh sách rỗng / thông báo không có khóa học, không lỗi trang |  |  |
| 4 | Lọc theo danh mục | Bấm một danh mục trong `/courses` | Chỉ hiện khóa có `categories` đúng danh mục |  |  |
| 5 | Bấm "All" sau khi lọc | — | Hiện lại toàn bộ khóa học |  |  |
| 6 | Kết hợp tìm kiếm + lọc danh mục | `?title=ielts` + chọn danh mục | Kết quả thỏa cả hai điều kiện |  |  |
| 7 | Từ khóa có dấu tiếng Việt | "tiếng anh giao tiếp" | Tìm đúng khóa có tên tiếng Việt tương ứng |  |  |
| 8 | Dữ liệu banner trang chủ lấy từ API layout | `GET /api/v1/get-layout/Banner` | Hero hiện tiêu đề/ảnh từ CSDL, không phải chữ cứng |  |  |

## Kết luận
- Tổng số ca: 13 · Đạt: … · Không đạt: … · Ngày chạy: …/12/2026 · Người chạy: …
