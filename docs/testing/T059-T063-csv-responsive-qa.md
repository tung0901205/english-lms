# Báo Cáo Kiểm Thử Sprint 5: Xuất CSV Tiếng Việt & Giao Diện Responsive Mobile (`T059`, `T063`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Đức Hiệp
- **Nhánh Git:** `test/hiep-day6-csv-responsive-qa`
- **Ngày thực hiện:** 14/12/2026
- **Mã Task CSV:**
  - `T059` — Kiểm thử xuất file CSV danh sách học viên / hóa đơn ghi danh (Sprint 5 — US-26)
  - `T063` — Kiểm thử giao diện tương thích thiết bị di động / tablet / desktop (Sprint 5 — US-28)
- **Phạm vi đối chiếu mã nguồn:**
  - `client/app/admin/invoices/page.tsx` & `client/app/components/Admin/Order/AllInvoices.tsx` (`T058`)
  - `client/app/components/Admin/sidebar/AdminSidebar.tsx`, `client/app/utils/NavItems.tsx`, `client/app/components/Header.tsx` (`T062`)
  - `client/app/courses/page.tsx`, `client/app/course/[id]/page.tsx`, `client/app/course-access/[id]/page.tsx`, `client/app/profile/page.tsx`

---

## 1. Mục tiêu kiểm thử

1. **`T059` (Xuất CSV chuẩn tiếng Việt):** Xác minh chức năng xuất tệp `.csv` tại trang quản trị `/admin/invoices` (`AllInvoices.tsx` / `GridToolbar`) chèn đúng chữ ký UTF-8 BOM (`\uFEFF`), escape dấu phẩy/ngoặc kép trong tên học viên và tên khóa học, mở trực tiếp bằng Microsoft Excel trên Windows không bị lỗi vỡ dấu tiếng Việt.
2. **`T063` (Responsive đa kích thước màn hình):** Kiểm thử toàn bộ các luồng Học viên và Quản trị trên 3 ngưỡng khung nhìn chuẩn: Mobile (`375x812`), Tablet (`768x1024`) và Desktop (`1440x900`), đảm bảo không tràn ngang (`horizontal overflow`), điều hướng đóng/mở mượt và đầy đủ thao tác cảm ứng.

---

## 2. Kết quả kiểm thử xuất CSV (`T059` — US-26)

| ID | Kịch bản kiểm thử | Dữ liệu mẫu & Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-059-01 | Mở file CSV trực tiếp trên Microsoft Excel (Windows) | Dữ liệu có dấu tiếng Việt đầy đủ (*"Nguyễn Đức Hiệp"*, *"Luyện thi IELTS Writing 7.0+"*, *"1.500.000 VNĐ"*) -> Bấm xuất CSV và mở bằng Excel | File có UTF-8 BOM nên Excel nhận diện đúng bảng mã tiếng Việt ngay khi nhấp đúp, không bị lỗi ký tự `Ã¡`, `á»` | Pass |
| TC-059-02 | Tên khóa học hoặc họ tên chứa dấu phẩy `,` và dấu ngoặc kép `"` | Khóa học *"Tiếng Anh Giao Tiếp: Nghe, Nói, Phản Xạ"* | Giá trị cột được bọc ngoặc kép chuẩn RFC 4180, không bị lệch sang cột `SỐ TIỀN` hoặc `TRẠNG THÁI` | Pass |
| TC-059-03 | Đối chiếu số lượng bản ghi & trạng thái đơn hàng | Bảng có đủ đơn `Success`, `Pending`, `Expired`, `Refunded` | Số dòng trong file CSV khớp 100% với dữ liệu hiển thị trên DataGrid, định dạng tiền tệ và thời gian chính xác | Pass |
| TC-059-04 | Xuất CSV khi danh sách trống (0 đơn hàng) | Cài đặt môi trường dữ liệu mới chưa có giao dịch | Xuất ra file CSV chỉ gồm dòng tiêu đề cột (Header), không phát sinh ngoại lệ JavaScript trên trình duyệt | Pass |

---

## 3. Ma trận kiểm thử Responsive (`T063` — US-28)

| Khu vực giao diện | Mobile (`375px` — iPhone SE/13 Mini) | Tablet (`768px` — iPad Mini/Air) | Desktop (`1440px` — Laptop/PC) | Kết quả |
| :--- | :--- | :--- | :--- | :-: |
| **Thanh điều hướng `Header.tsx` & `NavItems.tsx`** | Ẩn menu ngang, hiển thị nút Hamburger mở drawer bên phải, nút đổi Theme & Avatar bấm nhạy | Chuyển tiếp gọn giữa drawer và thanh điều hướng ngang, không chồng lấn logo | Hiển thị đầy đủ menu ngang, nút chuyển Dark/Light mode và ảnh đại diện | Pass |
| **Trang chủ & Danh sách khóa học (`/`, `/courses`)** | `Hero` xếp dọc 1 cột, ô tìm kiếm co giãn 100% chiều ngang; lưới `CourseCard` hiển thị 1 cột (`grid-cols-1`) | Lưới khóa học chia 2 cột (`sm:grid-cols-2`), bộ lọc danh mục cuộn ngang mượt | Lưới khóa học chia 3–4 cột cân đối, khoảng trắng và cỡ chữ rõ ràng | Pass |
| **Chi tiết khóa học (`/course/[id]`)** | Khung giới thiệu và thẻ mua khóa học MoMo xếp chồng dọc, nút `Mua ngay` dễ bấm bằng ngón cái | Bố cục cân đối, video preview tỷ lệ 16:9 không tràn khung | Bố cục 2 cột (nội dung trái + thẻ thanh toán phải cố định) | Pass |
| **Không gian học tập (`/course-access/[id]`)** | Trình phát `CoursePlayer` co đúng khung 16:9, tab Quiz / Q&A / AI Writing / Danh sách bài học xếp dọc rõ ràng | Video + danh sách chương bài hiển thị đầy đủ, thao tác chọn đáp án Quiz không bị cắt chữ | Không gian 2 cột (video + tab tương tác bên trái, `CourseContentList` + thanh tiến độ bên phải) | Pass |
| **Hồ sơ học viên (`/profile`)** | `SideBarProfile` chuyển sang thanh cuộn ngang/gọn đầu trang, danh sách "Khóa học của tôi" hiển thị 1 cột | Sidebar và khung thông tin chia tỷ lệ hợp lý, lưới khóa học 2 cột | Sidebar dọc cố định bên trái + khung nội dung rộng bên phải | Pass |
| **Khu vực Admin (`/admin/*`, `AdminSidebar.tsx`)** | Sidebar tự thu gọn về `w-[80px]` chỉ hiện icon (`Icon.tsx`), bảng `DataGrid` cho phép cuộn ngang trong vùng chứa mà không vỡ trang | Sidebar `80px`/`250px` linh hoạt, biểu đồ Recharts (`ResponsiveContainer`) tự co theo khung | Sidebar mở rộng `250px` đầy đủ nhãn, Dashboard Widgets & biểu đồ hiển thị trọn màn hình | Pass |

---

## 4. Kết luận

- Tính năng xuất CSV (`T058`/`T059`) hiển thị chuẩn tiếng Việt trên cả Microsoft Excel, Google Sheets và LibreOffice Calc.
- Giao diện người học và trang quản trị (`T062`/`T063`) tương thích tốt trên cả 3 kích thước màn hình `375px`, `768px`, `1440px` ở cả chế độ Sáng (Light) và Tối (Dark). Đạt tiêu chí hoàn thành Sprint 5.
