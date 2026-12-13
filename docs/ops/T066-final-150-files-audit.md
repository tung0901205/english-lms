# T066 – Kiểm kê 150 file trước phát hành

Người kiểm kê: Nguyễn An · Thời điểm chạy: 13/12/2026 (sau `git fetch origin`)

## Kết quả tại thời điểm kiểm kê

| Chỉ số | Số file |
|---|---|
| Tổng file trong danh sách phát hành | 150 |
| Đã có trên `origin/main` | 60 |
| Có trong ít nhất một nhánh tính năng (chưa merge) | 90 |
| Không tìm thấy ở đâu | 0 |

**Kết luận:** đủ 150/150 file đã nằm trong repo, nhưng `main` mới chứa 60 file (Sprint 1). 90 file còn lại vẫn ở các nhánh tính năng, **chưa merge**. Bản phát hành chỉ hoàn tất sau khi các Pull Request dưới đây được review chéo và merge.

## Nhánh chờ merge (thứ tự đề xuất)

1. `feat/tung-day1-course-crud-search`
2. `feat/vinh-day1-oauth-user-lock`
3. `feat/an-day1-home-layout-search-qa` → `feat/an-day3-public-pages-access-qa` (day3 dựng trên day1)
4. `feat/an-day2-admin-customization-qa`
5. `feat/an-day4-ai-backend-quiz-writing`
6. `feat/an-day5-ai-writing-student-tracking`
7. `feat/an-day6-csv-invoices-mobile-ui`
8. Các nhánh ngày 2–7 còn lại của Tùng, Vinh, Hiệp (khi được đẩy lên)

Nhiều file xuất hiện ở hơn một nhánh với nội dung giống nhau (ví dụ `AllUsers.tsx` ở nhánh Vinh day1 và An day5): Git sẽ merge sạch, không xung đột.

## Loại trừ khỏi bản phát hành

- `server/testXemGeminiModel.ts` – file thử nghiệm, không merge.
- Mọi file `.env` thật – chỉ giữ `.env.example`.

## Checklist sau khi merge xong

- [ ] Chạy lại kiểm kê: `origin/main` phải có 150/150 file.
- [ ] `npm run build` ở `client/` và `server/` không lỗi.
- [ ] Kiểm thử khói theo mục 4 của `T066-backup-recovery-strategy.md`.
- [ ] Gắn tag `v1.0.0`.
