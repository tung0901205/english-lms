# T045 — Quiz & Homework Schema Design

## 1. Mục tiêu
Thiết kế cấu trúc dữ liệu cho đề trắc nghiệm (Quiz) và bài tập Writing (Homework) trong khóa học, phục vụ cho trang soạn khóa học của Admin và không gian học tập của Học viên.

## 2. Cập nhật Schema Course (`server/models/course.model.ts`)

### Interface mới bổ sung:
- `IQuiz`: `{ question, options[], correctAnswer, explanation }`
- `ICourseData`: bổ sung `homework?: string`, `quizzes?: IQuiz[]`

### Schema mới:
- `quizSchema`: lưu mảng câu hỏi trắc nghiệm cho mỗi bài học (`courseData[i].quizzes`)
- `courseDataSchema`: thêm trường `homework` (String) và `quizzes` ([quizSchema])

## 3. Cập nhật Admin Quiz Editor (`client/app/components/Admin/Course/CourseContent.tsx`)

### Tính năng:
- Nút "Trợ lý AI: Sinh trắc nghiệm" gọi `useGenerateQuizMutation` để sinh 5 câu hỏi tự động từ tiêu đề + mô tả bài học.
- Hiển thị danh sách câu hỏi đã sinh (câu hỏi, đáp án A/B/C/D, đáp án đúng, giải thích).
- Nút "Xóa bộ đề" để xóa toàn bộ quiz của một bài học.
- Ô nhập "Bài tập Writing / Đề bài (Tùy chọn)" lưu vào `homework` của bài học.

## 4. Luồng dữ liệu
1. Admin vào `/admin/create-course` → bước "Nội dung học" (active = 2).
2. Nhập tiêu đề/mô tả bài học → bấm "Trợ lý AI: Sinh trắc nghiệm".
3. Gọi API `POST /ai/generate-quiz` → nhận mảng câu hỏi → lưu vào `courseData[index].quizzes`.
4. Nhập đề bài Writing (nếu có) → lưu vào `courseData[index].homework`.
5. Bấm "Đăng tải khóa học" → gửi toàn bộ `courseData` lên `POST /create-course`.

## 6. File liên quan
- `server/models/course.model.ts` — schema quiz/homework
- `client/app/components/Admin/Course/CourseContent.tsx` — UI soạn quiz/homework
- `client/redux/features/courses/coursesApi.ts` — `useGenerateQuizMutation`
- `server/controllers/ai.controller.ts` — `generateQuiz`
- `server/routes/ai.route.ts` — `POST /ai/generate-quiz`
