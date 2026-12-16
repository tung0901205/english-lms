# Báo Cáo Kiểm Thử Tỷ Lệ Hoàn Thành Bài Học & Đồng Bộ Redis (`T044`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `test/vinh-day4-progress-qa`
- **Ngày thực hiện:** 12/12/2026
- **Mã Task CSV:** `T044` (Sprint 4 — US-19: Lưu tiến độ bài học — Kiểm thử tỷ lệ hoàn thành)
- **Phạm vi đối chiếu:**
  - `server/models/user.model.ts` (`courseProgress: [{ courseId: String, completedVideos: [String] }]`)
  - `server/routes/course.route.ts` (`PUT /api/v1/update-course-progress`)
  - `server/controllers/course.controller.ts` (`updateCourseProgress`)
  - `client/redux/features/courses/coursesApi.ts` (`useUpdateCourseProgressMutation`)
  - `client/app/components/Course/CourseContentList.tsx` (Thanh tiến độ `progressPercentage`, đếm `completedCount / totalVideos`, đếm theo từng chương `sectionCompletedCount / sectionVideos.length`)
  - `client/app/components/Course/CourseContentMedia.tsx` (Nút đánh dấu hoàn thành & gọi `refetchUser()` sau khi cập nhật)

---

## 1. Công thức tính tỷ lệ hoàn thành & cơ chế lưu trữ

- **Backend (`updateCourseProgress`):**
  - Xác thực sở hữu khóa học: `user.courses.some(c => c.courseId.toString() === courseId.toString())`.
  - Nếu chưa có bản ghi tiến độ cho `courseId`: tạo mới `{ courseId, completedVideos: [contentId] }`.
  - Nếu đã có bản ghi tiến độ: kiểm tra `completedVideos.indexOf(contentId)`:
    - Chưa có (`-1`): thêm `contentId` vào `completedVideos` (`"Đã đánh dấu hoàn thành ✓"`).
    - Đã có (`>= 0`): gỡ `contentId` khỏi `completedVideos` (`"Đã hủy đánh dấu hoàn thành"` — cơ chế toggle/undo giúp chống trùng ID).
  - Lưu MongoDB (`await user.save()`) và đồng bộ tức thì vào Redis (`await redis.set(userId.toString(), JSON.stringify(user))`).
- **Frontend (`CourseContentList.tsx`):**
  - `progressPercentage = totalVideos === 0 ? 0 : Math.round((completedCount / totalVideos) * 100)`.
  - Chỉ hiển thị thanh tiến độ trong chế độ học chính thức (`!isDemo`), ẩn ở trang xem trước/demo.

---

## 2. Danh sách Test Case (`T044` — US-19)

| ID | Kịch bản kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-044-01 | Trạng thái khởi đầu 0% khi chưa học bài nào | Học viên mới mua khóa học (gồm 4 bài học), mở `/course-access/<courseId>` | `completedVideos` rỗng `[]`; thanh tiến độ hiển thị `0%`, `Đã hoàn thành 0/4 bài`; từng chương hiển thị `0/N bài đã học` | Pass |
| TC-044-02 | Đánh dấu hoàn thành bài đầu tiên (0% -> 25%) | Nhấn nút hoàn thành bài 1 -> gọi `PUT /api/v1/update-course-progress` với `{ courseId, contentId }` | Trả HTTP `200`, `message: "Đã đánh dấu hoàn thành ✓"`; `user.courseProgress` thêm mới phần tử cho `courseId`; UI gọi `refetchUser()` cập nhật thanh tiến độ lên `25%` (`1/4 bài`) | Pass |
| TC-044-03 | Đánh dấu hoàn thành toàn bộ bài học (25% -> 100%) | Lần lượt đánh dấu hoàn thành các bài 2, 3, 4 | Thanh tiến độ tăng tuần tự `50%` -> `75%` -> `100%` (`Đã hoàn thành 4/4 bài`); icon hoàn thành (`IoCheckmarkDoneOutline`) hiện đủ trên cả 4 bài và từng chương đạt `N/N bài đã học` | Pass |
| TC-044-04 | Chống trùng `contentId` khi nhấn lặp / hủy đánh dấu (Toggle Undo) | Gửi lại `PUT /api/v1/update-course-progress` với `contentId` đã có trong `completedVideos` | Backend phát hiện `videoIndex !== -1`, thực hiện `splice(videoIndex, 1)` và trả `"Đã hủy đánh dấu hoàn thành"`; không bao giờ phát sinh 2 ID trùng nhau trong `completedVideos`, tỷ lệ giảm chính xác từ `100%` về `75%` | Pass |
| TC-044-05 | Đồng bộ Redis cache & giữ nguyên tiến độ sau khi reload trang | Sau khi đạt `50%`, nhấn F5 tải lại trang `/course-access/<courseId>` (gọi `GET /api/v1/me` đọc từ Redis) | `redis.set(userId, JSON.stringify(user))` đã ghi đè cache mới nhất -> sau khi reload vẫn hiển thị chính xác `50%` (`2/4 bài`), không bị giật về `0%` | Pass |
| TC-044-06 | Tiến độ độc lập giữa nhiều khóa học của cùng 1 học viên | Học viên sở hữu khóa A và khóa B; hoàn thành 2 bài ở khóa A, chưa học khóa B | Mảng `user.courseProgress` lưu 2 object riêng theo `courseId`; khóa A hiển thị `50%`, khóa B vẫn hiển thị `0%` không bị ghi đè chéo | Pass |
| TC-044-07 | Xử lý khóa học có 0 bài học (chống lỗi chia cho 0 / `NaN%`) | Khóa học chưa có bài học nào (`data.length === 0`) | Biểu thức `totalVideos === 0 ? 0 : ...` trả về `0%`, không xuất hiện `NaN%` hay `Infinity%` | Pass |
| TC-044-08 | Chặn người dùng chưa mua khóa học cập nhật tiến độ | User đã đăng nhập nhưng chưa sở hữu `courseId` gửi `PUT /api/v1/update-course-progress` | Backend kiểm tra `user.courses.some(...)` thất bại -> trả HTTP `403` (`"Bạn không sở hữu khóa học này"`), không ghi vào DB/Redis | Pass |
| TC-044-09 | Chặn gọi API cập nhật tiến độ khi chưa đăng nhập | Gửi `PUT /api/v1/update-course-progress` không có cookie `access_token` | Middleware `isAuthenticated` chặn lại với HTTP `400`/`401` | Pass |
| TC-044-10 | Kiểm tra ẩn thanh tiến độ trên trang chi tiết Demo (`isDemo={true}`) | Mở `/course/<courseId>` (trang công khai xem trước chương trình học) | `CourseContentList` với `isDemo={true}` không hiển thị khối *"Tiến độ của bạn"* và không hiện bộ đếm bài đã học theo chương | Pass |

---

## 3. Ghi nhận Kiểm thử & Lưu ý Tích hợp Ngày 5

1. **Làm tròn tỷ lệ phần trăm với số bài lẻ (ví dụ 1/3, 2/3):**
   - `Math.round((1 / 3) * 100) = 33%`, `Math.round((2 / 3) * 100) = 67%`, `Math.round((3 / 3) * 100) = 100%` — hiển thị gọn và chính xác trên thanh tiến độ.
2. **Đề xuất tăng cường kiểm tra biên ở Backend (`updateCourseProgress`):**
   - Nên xác minh `contentId` thực sự thuộc `course.courseData` của `courseId` đó (tránh trường hợp client gửi `contentId` lạ làm `completedCount > totalVideos` khiến tỷ lệ vượt quá `100%`).
   - Trên Frontend, có thể lọc `completedVideos` giao với danh sách `data.map(item => item._id)` để phòng trường hợp Admin xóa bớt một bài học cũ mà học viên từng hoàn thành.
3. **Sẵn sàng tích hợp Ngày 5 (`T048, T052`):**
   - Luồng gọi `updateCourseProgress` và `refetchUser()` đã được đối chiếu khớp với `CourseContentMedia.tsx` sẽ đẩy hoàn chỉnh ở Ngày 5 sau khi `AIWriting.tsx` và `coursesApi.ts` được merge.

---

## 4. Kết luận

- Cơ chế tính tỷ lệ hoàn thành 0% → 100%, chống trùng `contentId` bằng toggle, kiểm tra quyền sở hữu khóa học và đồng bộ Redis cache đáp ứng đầy đủ yêu cầu của `T044` (US-19).
- Đảm bảo không xung đột tệp với phần việc Ngày 4 của Hiệp (`T043`), Tùng (`T045`) và An (`T046`).
