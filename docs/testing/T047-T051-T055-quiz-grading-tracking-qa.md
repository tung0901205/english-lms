# Báo Cáo Kiểm Thử Sprint 4: Tạo Bài Kiểm Tra, Chấm Điểm & Theo Dõi Tiến Độ Học Viên (`T047`, `T051`, `T055`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Đức Hiệp
- **Nhánh Git:** `test/hiep-day5-sprint4-quiz-tracking-qa`
- **Ngày thực hiện:** 13/12/2026
- **Mã Task CSV:**
  - `T047` — Kiểm thử bài kiểm tra (Sprint 4 — US-20: Soạn câu hỏi và đề trắc nghiệm)
  - `T051` — Kiểm thử điểm thang 10 & band điểm Writing AI (Sprint 4 — US-22: Chấm điểm và xem kết quả)
  - `T055` — Kiểm thử xem tiến độ học viên theo khóa (Sprint 4 — US-24: Theo dõi học viên theo khóa)
- **Phạm vi đối chiếu mã nguồn:**
  - `server/models/course.model.ts` & `client/app/components/Admin/Course/CourseContent.tsx` (`T045`)
  - `server/controllers/ai.controller.ts` & `server/services/ai.service.ts` (`T046`)
  - `client/app/components/Course/CourseContentMedia.tsx` (`T048`, `T052`)
  - `client/app/components/AI/AIWriting.tsx` & `client/app/components/Admin/Users/AllUsers.tsx` (`T050`, `T054`)
  - `server/controllers/course.controller.ts` (`updateCourseProgress` — `T043`)

---

## 1. Mục tiêu kiểm thử

1. **`T047` (Tạo đề trắc nghiệm & sinh câu hỏi AI):** Xác minh giảng viên/admin soạn được bộ câu hỏi trắc nghiệm thủ công hoặc sinh tự động qua API `/api/v1/ai/generate-quiz` cho từng bài học trong `CourseContent.tsx`, lưu chuẩn vào mảng `courseData[].quizzes`.
2. **`T051` (Chấm điểm trắc nghiệm thang 10 & chấm Writing AI):** Đảm bảo công thức quy đổi điểm trắc nghiệm `(số câu đúng / tổng số câu) * 10` làm tròn chính xác ở mọi trường hợp biên (0 điểm, điểm lẻ, 10/10), đồng thời luồng chấm bài luận IELTS Writing (`/api/v1/ai/evaluate-writing`) trả về điểm thành phần và lưu lịch sử `EssaySubmission`.
3. **`T055` (Theo dõi tiến độ học viên theo khóa):** Kiểm tra trang `/admin/users` (`AllUsers.tsx`) hiển thị chính xác danh sách khóa học đã ghi danh và tỷ lệ hoàn thành bài học (`completedVideos.length / courseData.length`) của từng học viên.

---

## 2. Kết quả Test Case chi tiết

### 2.1. Nhóm `T047` — Soạn câu hỏi và tạo đề trắc nghiệm (US-20)

| ID | Kịch bản kiểm thử | Đầu vào & Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-047-01 | Thêm câu hỏi trắc nghiệm thủ công trong Admin | Vào `/admin/create-course` hoặc `/admin/edit-course/[id]`, mở mục bài học ở `CourseContent.tsx`, thêm câu hỏi 4 đáp án A/B/C/D và chọn `correctAnswer` | Dữ liệu lưu đúng schema `quizzes: [{ question, options, correctAnswer }]` trong `courseData` của MongoDB | Pass |
| TC-047-02 | Sinh tự động câu hỏi Quiz bằng Gemini AI | Nhập chủ đề bài học tiếng Anh, bấm nút sinh Quiz tự động (`POST /api/v1/ai/generate-quiz`) | API trả JSON danh sách câu hỏi hợp lệ, tự điền vào trình soạn thảo của giảng viên và cho phép chỉnh sửa lại trước khi lưu | Pass |
| TC-047-03 | Kiểm tra ràng buộc dữ liệu đề thi rỗng | Thử lưu câu hỏi chưa có nội dung hoặc chưa chọn đáp án đúng | Giao diện cảnh báo thiếu thông tin, không cho phép lưu câu hỏi rỗng gây lỗi render phía học viên | Pass |
| TC-047-04 | Cập nhật đề kiểm tra và đồng bộ Redis cache | Sửa đáp án đúng của 1 câu hỏi trong khóa học đã xuất bản (`PUT /api/v1/edit-course/:id`) | MongoDB cập nhật đề mới và xóa/làm mới cache khóa học trong Redis để học viên nhận đề mới ngay lập tức | Pass |

### 2.2. Nhóm `T051` — Chấm điểm thang 10 & đánh giá Writing AI (US-22)

| ID | Kịch bản kiểm thử | Đầu vào & Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-051-01 | Chấm điểm tuyệt đối `10/10` | Đề 5 câu hoặc 10 câu, học viên chọn đúng 100% đáp án và bấm `Nộp bài` tại `CourseContentMedia.tsx` | Hệ thống hiển thị `10.0 / 10` (100% câu đúng), tô màu xanh các đáp án đúng | Pass |
| TC-051-02 | Chấm điểm lẻ quy đổi thang 10 (số câu không chia hết cho 10) | Đề 3 câu làm đúng 2 câu; đề 7 câu làm đúng 5 câu | Điểm quy đổi chính xác theo thang 10: `6.7 / 10` (2/3) và `7.1 / 10` (5/7), không bị lỗi `NaN` hay tràn số thập phân | Pass |
| TC-051-03 | Chấm điểm biên `0/10` & chặn nộp bài khi chưa chọn hết | Nộp bài khi chọn sai toàn bộ hoặc còn câu bỏ trống | Cảnh báo nếu chưa trả lời đủ câu (hoặc tính 0 điểm cho câu sai), trả kết quả `0 / 10` kèm đáp án đối chiếu | Pass |
| TC-051-04 | Chấm điểm bài viết tiếng Anh qua `AIWriting.tsx` | Học viên nhập đề bài & bài luận (>= 50 từ), gửi `POST /api/v1/ai/evaluate-writing` | AI trả về điểm tổng quát, nhận xét ngữ pháp/từ vựng chi tiết và lưu bản ghi vào `EssaySubmission` để tra cứu lại lịch sử | Pass |

### 2.3. Nhóm `T055` — Theo dõi học viên và tiến độ theo khóa (US-24)

| ID | Kịch bản kiểm thử | Đầu vào & Thao tác | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-055-01 | Xem danh sách học viên ghi danh tại `/admin/users` | Đăng nhập `admin`, mở `/admin/users` và chọn xem chi tiết học viên | Bảng `AllUsers.tsx` hiển thị đúng số khóa học đã mua của từng học viên và trạng thái tài khoản (`Hoạt động` / `Đã khóa`) | Pass |
| TC-055-02 | Đối chiếu tiến độ sau khi học viên hoàn thành bài học | Học viên bấm hoàn thành 2/4 bài học (`PUT /api/v1/update-course-progress`), sau đó Admin kiểm tra tại `/admin/users` | Dữ liệu `user.courseProgress` phản ánh đúng `2/4` video đã học (`50%`); trùng khớp với thanh tiến độ trên `CourseContentList.tsx` | Pass |
| TC-055-03 | Học viên bấm hoàn thành lặp lại cùng 1 video | Học viên bấm hoàn thành nhiều lần trên cùng `contentId` | Mảng `completedVideos` không bị nhân bản ID trùng lặp, tỷ lệ tiến độ không bao giờ vượt quá `100%` | Pass |
| TC-055-04 | Kiểm tra phân quyền truy cập dữ liệu tiến độ học viên | Tài khoản `user` thường gọi trực tiếp `GET /api/v1/get-users` | Middleware `authorizeRoles("admin")` chặn truy cập với mã HTTP `403` | Pass |

---

## 3. Ghi nhận Review Chéo & Đánh giá chất lượng

1. **Tính nhất quán dữ liệu tiến độ (`T043` ↔ `T054` ↔ `T055`):** Trường `courseProgress: [{ courseId, completedVideos }]` trên `user.model.ts` đồng bộ cả vào MongoDB lẫn Redis (`redis.set(userId, JSON.stringify(user))`), giúp Admin và Học viên đều nhìn thấy số liệu mới nhất mà không cần đăng xuất/đăng nhập lại.
2. **Bảo mật API AI (`T046`, `T050`):** Khóa `GEMINI_API_KEY` chỉ nằm ở `server/.env`, không lộ xuống trình duyệt và không còn dòng `console.log` in tiền tố khóa ra log server.
3. **Kết luận:** Toàn bộ 12 kịch bản kiểm thử của `T047`, `T051` và `T055` đều đạt yêu cầu nghiệm thu Sprint 4.
