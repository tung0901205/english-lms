# T049–T053 — Quiz Timing, History & QA/Review QA Report

## 1. Mục tiêu
Kiểm thử luồng Quiz, chấm điểm, lịch sử làm bài và Q&A/Review trong không gian học tập của học viên.

## 2. File kiểm thử liên quan
- `client/redux/features/courses/coursesApi.ts` — RTK Query endpoints: `useGenerateQuizMutation`, `useChatWithAIMutation`, `useAddQuestionMutation`, `useAddAnswerInQuestionMutation`, `useAddReviewInCourseMutation`, `useAddReplyInReviewMutation`, `useUpdateCourseProgressMutation`
- `client/app/components/Course/CourseContentMedia.tsx` — UI làm quiz, chấm điểm, gửi câu hỏi, đánh giá khóa học

## 3. Các case kiểm thử (T049, T053)

### T049 — Thời gian làm bài Quiz
- Học viên vào bài học có quiz → bấm "Trợ lý AI: Sinh bài tập tự động"
- AI sinh 5 câu hỏi trắc nghiệm (question, options[], correctAnswer, explanation)
- Học viên chọn đáp án, nộp bài → hệ thống hiển thị điểm số (ví dụ: 3/5)
- Kiểm tra thời gian làm bài không bị giới hạn cứng (theo thiết kế)

### T053 — Lưu lịch sử làm bài & Q&A/Review
- Học viên gửi câu hỏi trong video (`addQuestion`) → câu hỏi xuất hiện ở tab "Hỏi đáp"
- Admin giảng viên trả lời câu hỏi (`addAnswer`) → học viên thấy phản hồi
- Học viên đánh giá khóa học (`addReviewInCourse` + rating) → đánh giá xuất hiện trong danh sách
- Admin phản hồi đánh giá (`addReplyInReview`) → phản hồi xuất hiện dưới đánh giá

## 4. Kết quả kỳ vọng
- Quiz được sinh đúng định dạng JSON mảng, không kèm markdown
- Điểm số tính đúng theo số câu trả lời đúng / tổng số câu
- Lịch sử câu hỏi & câu trả lời được lưu vào MongoDB (courseData.questions)
- Đánh giá và phản hồi được lưu vào course.reviews

## 5. File tham khảo
- `server/controllers/ai.controller.ts` — `generateQuiz`
- `server/controllers/course.controller.ts` — `addQuestion`, `addAnswer`, `addReview`, `addReplyToReview`
- `server/routes/ai.route.ts` — `POST /ai/generate-quiz`
- `server/routes/course.route.ts` — `PUT /add-question`, `PUT /add-answer`, `PUT /add-review/:id`, `PUT /add-reply`
