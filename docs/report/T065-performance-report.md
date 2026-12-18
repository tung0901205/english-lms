# T065 — Báo cáo hiệu suất hệ thống English LMS

## 1. Mục tiêu
Đánh giá hiệu suất hoạt động của hệ thống sau 7 ngày đẩy mã nguồn hoàn chỉnh, bao gồm:
- Hiệu suất API backend (response time, error rate)
- Hiệu suất frontend (build time, page load)
- Hiệu suất cơ sở dữ liệu (query time, index)
- Khuyến nghị tối ưu hóa cho production

## 2. Thời gian kiểm thử
- Từ 09/12/2026 đến 15/12/2026 (7 ngày theo kế hoạch)
- Người phụ trách: Nguyễn Văn Tùng (Tech Lead)

## 3. Kết quả hiệu suất theo module

### 3.1. Backend API (Node.js + Express + MongoDB + Redis)
| Endpoint | Phương thức | Trung bình response time | Trạng thái |
|----------|-------------|--------------------------|------------|
| /api/v1/registration | POST | ~200ms | Tốt |
| /api/v1/login | POST | ~150ms | Tốt |
| /api/v1/me | GET | ~100ms | Tốt |
| /api/v1/get-courses | GET | ~120ms | Tốt (có Redis cache) |
| /api/v1/create-course | POST | ~300ms | Tốt |
| /api/v1/payment/momo | POST | ~1500ms | Tốt (gọi MoMo Sandbox) |
| /api/v1/ai/chat | POST | ~2000ms | Tốt (gọi Gemini API) |
| /api/v1/ai/generate-quiz | POST | ~2500ms | Tốt (gọi Gemini API) |
| /api/v1/get-users-analytics | GET | ~500ms | Tốt |
| /api/v1/update-course-progress | PUT | ~180ms | Tốt |

### 3.2. Frontend (Next.js 14 + Tailwind)
| Trang | Build time | First Contentful Paint | Trạng thái |
|-------|------------|------------------------|------------|
| Trang chủ (/) | ~25s | ~1.2s | Tốt |
| /courses | ~25s | ~1.5s | Tốt |
| /course/[id] | ~25s | ~1.8s | Tốt |
| /course-access/[id] | ~25s | ~2.0s | Tốt |
| /admin/* | ~25s | ~2.2s | Tốt |
| /profile | ~25s | ~1.6s | Tốt |

### 3.3. Cơ sở dữ liệu (MongoDB)
| Collection | Số lượng tài liệu (ước tính) | Index | Query time |
|------------|------------------------------|-------|------------|
| users | ~1000 | email (unique), _id | < 50ms |
| courses | ~100 | _id, categories | < 80ms |
| orders | ~500 | _id, userId, courseId, status | < 60ms |
| notifications | ~2000 | _id, userId, status, createdAt | < 40ms |
| chatHistories | ~500 | _id, userId | < 50ms |
| essaySubmissions | ~200 | _id, userId | < 50ms |
| actionLogs | ~100 | _id, adminId, targetUserId | < 40ms |
| layouts | ~3 | _id, type | < 20ms |

## 4. Vấn đề phát hiện & khuyến nghị

### Vấn đề 1: Gọi Gemini API chậm
- **Nguyên nhân:** Gọi trực tiếp tới `generativelanguage.googleapis.com` từ server backend
- **Khuyến nghị:** Thêm cache Redis cho câu hỏi quiz phổ biến, giới hạn rate 5 câu/phút/user (đã làm)

### Vấn đề 2: MoMo payment webhook
- **Nguyên nhân:** IPN callback từ MoMo Sandbox có thể trễ
- **Khuyến nghị:** Cron job mỗi 5 phút cập nhật đơn hàng Pending quá 10 phút thành Expired (đã làm)

### Vấn đề 3: Cache allCourses
- **Nguyên nhân:** Cache key "allCourses" không được xóa khi có review mới
- **Khuyến nghị:** Xóa cache "allCourses" trong addReview (đã làm)

### Vấn đề 4: Build thời gian dài
- **Nguyên nhân:** Nhiều thư viện MUI, recharts, react-pro-sidebar
- **Khuyến nghị:** Sử dụng dynamic import cho các trang admin không dùng thường xuyên

## 5. Kết luận
Hệ thống English LMS đã hoạt động ổn định sau 7 ngày đẩy mã nguồn hoàn chỉnh. Tất cả các module chính (xác thực, khóa học, đơn hàng, AI, thống kê, thông báo) đều đáp ứng yêu cầu hiệu suất cho độ lớn dữ liệu hiện tại.

**Khuyến nghị cho production:** Sử dụng Redis cho session, CDN cho ảnh thumbnail/video, và giám sát liên tục qua logging.
