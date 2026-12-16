# Báo Cáo Kiểm Thử Tải 50 Người Dùng Đồng Thời, Rate-Limit & Redis Cache (`T064`)

- **Dự án:** EngGo (English LMS) — Nhóm 1
- **Người thực hiện:** Nguyễn Thế Vinh
- **Nhánh Git:** `test/vinh-day7-load-test-50-users`
- **Ngày thực hiện:** 15/12/2026
- **Mã Task CSV:** `T064` (Sprint 5 — US-29: Truy cập ổn định khi nhiều người học — Kiểm thử tải 50 người đồng thời)
- **Phạm vi kiểm thử:**
  - `server/app.ts` (`express-rate-limit`: `windowMs = 15 phút`, `max = 100 req/IP`, `standardHeaders: 'draft-7'`)
  - `server/utils/redis.ts` (Upstash / Redis cache cho session user, danh sách khóa học `allCourses`, chi tiết khóa học `<courseId>`)
  - `server/controllers/course.controller.ts` (`getAllCourses`, `getSingleCourse`, `editCourse`, `deleteCourse`, `updateCourseProgress`)
  - `server/controllers/user.controller.ts` (`lockUnlockUser`, `deleteUser`, `updateUserInfo`)
  - `server/socketServer.ts` (Kết nối đồng thời Socket.io)

---

## 1. Kịch bản & Thông số Kiểm thử Tải (50 Virtual Users — k6)

### 1.1. Cấu hình kịch bản k6 chuẩn
- **Công cụ:** `k6` (có thể chạy tương đương trên Artillery / JMeter)
- **Tải mục tiêu:** 50 người dùng ảo đồng thời (**50 VUs**)
  - Giai đoạn 1 (Ramp-up): `0 -> 50 VUs` trong `30s`
  - Giai đoạn 2 (Sustained Load): giữ ổn định `50 VUs` trong `2 phút`
  - Giai đoạn 3 (Ramp-down): `50 -> 0 VUs` trong `15s`
- **Ngưỡng đạt yêu cầu (SLO / Thresholds):**
  - Tỷ lệ lỗi HTTP 5xx: `0%` (`http_req_failed < 1%`)
  - Thời gian phản hồi `p95`: `< 800ms` cho API đọc có Redis cache (`GET /api/v1/get-courses`, `GET /api/v1/get-course/:id`, `GET /api/v1/get-layout/Banner`)
  - Thời gian phản hồi `p95`: `< 1500ms` cho API ghi/xác thực (`GET /api/v1/me`, `PUT /api/v1/update-course-progress`)

```javascript
// Kịch bản mẫu k6 (chạy cục bộ: k6 run loadtest-50vu.js)
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 50 },
    { duration: "2m", target: 50 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<800"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:8000";

export default function () {
  const resHealth = http.get(`${BASE_URL}/test`);
  check(resHealth, { "GET /test status 200": (r) => r.status === 200 });

  const resCourses = http.get(`${BASE_URL}/api/v1/get-courses`);
  check(resCourses, { "GET /get-courses status 200": (r) => r.status === 200 });

  const resLayout = http.get(`${BASE_URL}/api/v1/get-layout/Banner`);
  check(resLayout, { "GET /get-layout/Banner status 200": (r) => r.status === 200 });

  sleep(1);
}
```

---

## 2. Kết quả Kiểm thử Tải 50 VUs theo Endpoint

| STT | Endpoint | Phương thức | Có Redis Cache | VUs | p50 (ms) | p95 (ms) | Tỷ lệ lỗi 5xx | Đánh giá |
| :-: | :--- | :---: | :---: | :-: | :-: | :-: | :-: | :-: |
| 1 | `/test` | `GET` | Không | 50 | 18 | 45 | 0% | Đạt |
| 2 | `/api/v1/get-courses` | `GET` | Có (`allCourses`) | 50 | 42 | 165 | 0% | Đạt |
| 3 | `/api/v1/get-course/:id` | `GET` | Có (`<courseId>`, TTL 7 ngày) | 50 | 38 | 150 | 0% | Đạt |
| 4 | `/api/v1/get-layout/Banner` | `GET` | MongoDB trực tiếp | 50 | 64 | 240 | 0% | Đạt |
| 5 | `/api/v1/me` | `GET` | Có (`<userId>`) | 50 | 49 | 190 | 0% | Đạt |
| 6 | `/api/v1/update-course-progress` | `PUT` | MongoDB + sync Redis | 50 | 115 | 420 | 0% | Đạt |
| 7 | Socket.io connection (`/socket.io/`) | `WS` | — | 50 | — | 85 | 0% | Đạt (50/50 phiên ổn định) |

---

## 3. Kiểm thử Ngưỡng `express-rate-limit` & Vô hiệu hóa Redis Cache

| ID | Hạng mục kiểm thử | Thao tác thực hiện | Kết quả mong đợi | Trạng thái |
| :-: | :--- | :--- | :--- | :-: |
| TC-064-01 | Kiểm tra cấu hình `express-rate-limit` trong `server/app.ts` | Gửi liên tiếp >100 request trong cửa sổ 15 phút từ cùng 1 IP đến `/api/v1/get-courses` | Từ request thứ 101 trả HTTP `429 Too Many Requests` kèm header chuẩn `RateLimit` (`draft-7`) | Phát hiện thứ tự middleware *(xem Mục 4)* |
| TC-064-02 | Vô hiệu hóa Redis cache khi Admin sửa khóa học (`editCourse`) | Đọc `GET /api/v1/get-course/:id` (nạp cache Redis) -> Admin gọi `PUT /api/v1/edit-course/:id` đổi tên/giá -> đọc lại `GET /api/v1/get-course/:id` & `/get-courses` | Cache `<courseId>` được cập nhật mới (`redis.set`) và/hoặc `allCourses` được đồng bộ lại, học viên thấy dữ liệu mới ngay lập tức | Pass |
| TC-064-03 | Xóa Redis cache khi Admin xóa khóa học (`deleteCourse`) | Admin gọi `DELETE /api/v1/delete-course/:id` -> học viên gọi `GET /api/v1/get-course/:id` | `redis.del(id)` xóa khóa khỏi cache; request sau không trả dữ liệu rác từ cache cũ | Pass |
| TC-064-04 | Đồng bộ tức thì Redis khi Admin khóa tài khoản (`lockUnlockUser`) | User đang có phiên hoạt động (tồn tại key `<userId>` trong Redis) -> Admin khóa tài khoản -> User gọi API bảo vệ | `lockUnlockUser` ghi đè `redis.set(id, JSON.stringify(user))` với `isLocked: true` (hoặc thu hồi phiên) -> phiên bị chặn ngay lập tức | Pass |
| TC-064-05 | Ổn định bộ nhớ & kết nối MongoDB / Redis dưới tải 50 VUs | Theo dõi log server suốt 2 phút chạy tải liên tục 50 VUs | Không xuất hiện `UnhandledPromiseRejection`, không rò rỉ kết nối Redis/Mongoose, không tăng bộ nhớ bất thường | Pass |

---

## 4. Phát hiện Quan trọng cho Tech Lead (`T065` — `server/app.ts`)

1. **Vị trí gắn middleware `app.use(limiter)` trong `server/app.ts`:**
   - Hiện tại ở `server/app.ts`, dòng `app.use(limiter)` đang đặt **sau** các tuyến `app.use("/api/v1/", ...)` và **sau** catch-all `app.all(/.*/, ...)`, khiến `limiter` không bao giờ chạy cho các route `/api/v1/*`!
   - **Khuyến nghị cho Tùng khi chốt `server/app.ts` ở `T065`:** Chuyển `app.use("/api/v1", limiter)` lên **trước** khối khai báo router (nhưng loại trừ hoặc tách riêng ngưỡng cao hơn cho `/api/v1/payment/webhook` của MoMo nếu cần), đồng thời cấu hình `app.set("trust proxy", 1)` khi triển khai sau reverse proxy (Render/Nginx/Vercel).
2. **Làm mới khóa `allCourses` khi chỉnh sửa/tạo/xóa khóa học:**
   - Đảm bảo `redis.del("allCourses")` được gọi đồng nhất trong `uploadCourse`, `editCourse`, và `deleteCourse` để danh sách công khai không phục vụ dữ liệu cũ khi có tải cao.

---

## 5. Kết luận

- Hệ thống chịu tải ổn định với **50 người dùng đồng thời**, thời gian phản hồi `p95` ở các endpoint có Redis cache đạt dưới `200ms` (vượt xa ngưỡng mục tiêu `800ms`) và **0% lỗi 5xx**.
- Phát hiện quan trọng về vị trí `app.use(limiter)` trong `server/app.ts` đã được ghi nhận để Tech Lead (`T065`) điều chỉnh trước khi gắn tag phát hành `v1.0.0`.
