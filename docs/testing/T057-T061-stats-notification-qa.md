# T057–T061 — Statistics & Notification QA Report

## 1. Mục tiêu
Kiểm thử luồng báo cáo quản trị (Analytics) và thông báo realtime (Socket.io) cho admin dashboard.

## 2. File kiểm thử liên quan
- `server/controllers/analytics.controller.ts` — `getUsersAnalytics`, `getCoursesAnalytics`, `getOrdersAnalytics`
- `server/routes/analytics.route.ts` — `GET /get-users-analytics`, `GET /get-courses-analytics`, `GET /get-orders-analytics`
- `server/utils/analytics.generator.ts` — `generateLast12MonthsData`
- `server/controllers/notification.controller.ts` — `getNotifications`, `updateNotification`
- `server/routes/notification.route.ts` — `GET /get-all-notifications`, `PUT /update-notification/:id`
- `server/socketServer.ts` — `initSocketServer`, sự kiện `newNotification`
- `client/redux/features/analytics/analyticsApi.ts` — `useGetCoursesAnalyticsQuery`, `useGetUsersAnalyticsQuery`, `useGetOrdersAnalyticsQuery`
- `client/redux/features/notifications/notificationsApi.ts` — `useGetNotificationsQuery`, `useUpdateNotificationStatusMutation`
- `client/app/components/Admin/DashboardHeader.tsx` — hiển thị thông báo realtime qua socket.io-client
- `client/app/components/Admin/Widgets/DashboardWidgets.tsx` — widget thống kê trên dashboard

## 3. Các case kiểm thử (T057, T061)

### T057 — Kiểm thử thống kê (Analytics)
- Admin vào `/admin/courses-analytics` → xem biểu đồ tăng trưởng khóa học 12 tháng qua (BarChart)
- Admin vào `/admin/orders-analytics` → xem biểu đồ lưu lượng đơn hàng 12 tháng qua (LineChart)
- Admin vào `/admin/users-analytics` → xem biểu đồ tăng trưởng người dùng 12 tháng qua (AreaChart)
- Kiểm tra API trả về dữ liệu `last12Months` với `month` và `count`
- Kiểm tra phân quyền: chỉ `admin` mới truy cập được các endpoint analytics

### T061 — Kiểm thử thông báo (Notification)
- Admin vào `/admin` hoặc `/admin/invoices` → xem danh sách thông báo chưa đọc
- Khi có thông báo mới (ví dụ: đơn hàng thành công, câu hỏi mới) → socket.io phát sự kiện `newNotification`
- Header/DashboardHeader hiển thị dấu chấm xanh pulses và danh sách thông báo
- Bấm "Đã đọc" trên thông báo → cập nhật status thành "read"
- Cron job xóa thông báo đã đọc cũ hơn 30 ngày

## 4. Kết quả kỳ� vọng
- Biểu đồ hiển thị đúng dữ liệu 12 tháng gần nhất từ MongoDB
- Thông báo mới xuất hiện ngay lập tức trên giao diện admin qua WebSocket
- Phân quyền admin được kiểm tra chặt chẽ trên tất cả endpoint analytics/notification

## 5. File tham khảo
- `server/app.ts` — mount `analyticsRouter`, `notificationRouter`
- `server/server.ts` — gọi `initSocketServer(server)`
- `client/app/layout.tsx` — khởi tạo kết nối `socket.io-client`
