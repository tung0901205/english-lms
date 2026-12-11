# Checklist kiểm thử – T038 (chặn truy cập khóa chưa mua) & T042 (OTP video VdoCipher)

- **Người phụ trách:** Nguyễn Xuân An
- **Nhánh:** `feat/an-day3-public-pages-access-qa`
- **Phạm vi:** trang `/course-access/[id]`, API `GET /api/v1/get-course-content/:id`, API `POST /api/v1/getVdoCipherOTP`; các trang công khai About / Policy / FAQ và Footer (code của nhánh này)

## A. T038 – Chặn học viên chưa mua vào trang học

> Theo code `course.controller.ts` (`getCourseByUser`): khóa học không có trong `user.courses` → 403 "Bạn chưa mua khóa học này".

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Chưa đăng nhập, mở `/course-access/<id>` | — | Chuyển về trang chủ / yêu cầu đăng nhập |  |  |
| 2 | Học viên chưa mua mở `/course-access/<id>` | Học viên mới | Bị chặn, không thấy danh sách bài học |  |  |
| 3 | Gọi `GET /api/v1/get-course-content/<id>` bằng học viên chưa mua | Postman + cookie | 403 "Bạn chưa mua khóa học này" |  |  |
| 4 | Học viên đã mua mở `/course-access/<id>` | Học viên đã ghi danh | Xem được nội dung và video bài học |  |  |
| 5 | Admin mở `/course-access/<id>` | Tài khoản admin | Xem được (theo quy định phân quyền của nhóm) |  |  |

## B. T042 – OTP video VdoCipher

> **Phát hiện khi đọc code:** route `courseRouter.post("/getVdoCipherOTP", generateVideoUrl)` **không có** `isAuthenticated` và không kiểm tra học viên đã mua khóa học. Bất kỳ ai biết `videoId` đều lấy được OTP phát video. Cần ghi lỗi (mức Cao) vào Issue Tracker và đề xuất: thêm `updateAccessToken, isAuthenticated` và kiểm tra `videoId` thuộc khóa học có trong `user.courses`.

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Học viên đã mua mở bài học có video | Video đã tải lên VdoCipher | Video phát được, request OTP trả `otp` + `playbackInfo` |  |  |
| 2 | Gọi `POST /api/v1/getVdoCipherOTP` **không đăng nhập** | `{{"videoId": "<id thật>"}}` | Mong đợi 401. (Theo code hiện tại sẽ trả OTP → ghi lỗi) |  |  |
| 3 | Gọi OTP với `videoId` rỗng | `{{}}` | 400 "Video ID là bắt buộc" |  |  |
| 4 | Gọi OTP với `videoId` không tồn tại | `{{"videoId": "abc"}}` | Báo lỗi 400, không làm sập server |  |  |
| 5 | OTP hết hạn sau 300 giây (ttl: 300) | Chờ > 5 phút rồi tải lại player | Player xin OTP mới, video vẫn phát được |  |  |
| 6 | Thiếu `VDOCIPHER_API_SECRET` trong `.env` | Xóa biến tạm thời | Báo lỗi rõ ràng, không lộ secret trong phản hồi |  |  |

## C. Trang công khai (code của nhánh này)

| # | Bước kiểm thử | Dữ liệu / điều kiện | Kết quả mong đợi | Kết quả thực tế | Đạt? |
|:-:|---|---|---|---|:-:|
| 1 | Mở `/about`, `/policy`, `/faq` | — | Trang hiện đúng nội dung, có Header và Footer |  |  |
| 2 | Bấm các liên kết ở Footer | `/courses`, `/about`, `/policy` | Chuyển đúng trang, không 404 |  |  |
| 3 | Trang chủ hiện mục FAQ ở cuối | — | Mục FAQ hiển thị dữ liệu từ `/get-layout/FAQ` |  |  |
| 4 | Xem trên điện thoại (≤ 400px) | DevTools mobile | Không vỡ bố cục, chữ không tràn |  |  |

## Kết luận
- Tổng số ca: 15 · Đạt: … · Không đạt: … · Ngày chạy: …/12/2026 · Người chạy: …
