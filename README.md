# Scrum Board – Nhóm 1 (đồng bộ Google Sheets)

Trang quản lý dự án Scrum chạy trên GitHub Pages. Mọi dữ liệu nằm trong **Google Sheets**; web đọc và ghi qua **Apps Script**, nên không ai phải nhập tay vào Excel nữa.

```
Web (GitHub Pages) ──fetch GET──▶ Apps Script doGet  ──▶ đọc Google Sheets
                   ──fetch POST─▶ Apps Script doPost ──▶ kiểm tra tên + PIN + quyền
                                                     ──▶ ghi sheet Tasks / Nghiệm thu / Lỗi …
                                                     ──▶ ghi 1 dòng vào sheet Log
Excel của giảng viên ◀── Data → From Web ── link "Publish to web" của Google Sheets
```

## Thư mục

| File | Dùng để |
|---|---|
| `index.html` | Trang web |
| `config.js` | Dán địa chỉ Apps Script (`API_URL`) và link Google Sheets (`SHEET_URL`) |
| `apps-script/Code.gs` | Toàn bộ API: doGet, doPost, phân quyền, Log, Burndown tự động, AI (Gemini) |
| `apps-script/Seed.gs` | Dữ liệu ban đầu lấy từ file Excel (30 User Story, 67 task, rủi ro, Burndown Sprint 1) |

## Cài đặt (nhóm trưởng làm một lần, khoảng 10 phút)

1. **Tạo Google Sheets**: vào sheets.new, đặt tên *Nhom1_QuanLyDuAn*.
2. **Mở Apps Script**: Extensions (Tiện ích mở rộng) → Apps Script.
   - Xóa nội dung `Code.gs` mặc định, dán toàn bộ `apps-script/Code.gs`.
   - Bấm **+** → Script → đặt tên `Seed`, dán toàn bộ `apps-script/Seed.gs`.
   - Bấm 💾 Lưu.
3. **Chạy `setup`**: chọn hàm `setup` ở thanh trên → **Run** → cấp quyền (Advanced → Go to … (unsafe) → Allow).
   - Script tạo các sheet dữ liệu cho web: Log, Tasks, Trạng thái Story, Nghiệm thu, Lỗi, Rủi ro, Burndown, Thành viên, Cài đặt.
   - Ở **Execution log** hiện dòng `PIN MỚI` kèm PIN 4 số của từng thành viên. **Chép lại và gửi riêng từng người.**
   - Chạy lại `setup` lần nữa không mất dữ liệu (chỉ tạo phần còn thiếu).
3b. **Nhập file Excel đã duyệt** (để Sheets có đúng mẫu cô đã duyệt): File → Nhập (Import) → Tải lên → chọn file Excel → **Chèn (các) trang tính mới** → Nhập dữ liệu. Sau đó chạy lại `setup`.
   - Script xếp các tab theo đúng thứ tự file Excel, sheet Log ngay sau, các sheet dữ liệu của web để cuối (tab màu xám).
   - Từ đó mỗi thao tác trên web tự ghi vào: **Sprint Backlog** (giờ đã làm, trạng thái To Do / In Progress / Done; đổi Sprint đang chạy thì bảng đổi theo), **Sprint Planning 1–5** (thêm/xóa/sửa task, ô gộp và dòng TỔNG tự giãn), **Product Backlog** (cột Trạng thái), **Burndown Chart** (cột Giờ còn lại thực tế), **Risk Log - Issue Tracker** (phần B).
   - Lỡ tay sửa các sheet đó: menu **Scrum Board → Đồng bộ lại các sheet theo mẫu Excel**.

4. **Deploy**: Deploy → New deployment → ⚙ chọn **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy → chép **Web app URL** (kết thúc bằng `/exec`).
5. **Sửa `config.js`** trên GitHub (bấm ✏️ trên file):
   ```js
   window.SCRUM_CONFIG = {
     API_URL: 'https://script.google.com/macros/s/XXXX/exec',
     SHEET_URL: 'https://docs.google.com/spreadsheets/d/YYYY/edit',
   };
   ```
6. **Bật GitHub Pages**: repo → Settings → Pages → Source: *Deploy from a branch* → Branch **gh-pages** / (root) → Save. Sau 1–2 phút trang có ở `https://<tên-github>.github.io/english-lms/`.

> Khi sửa `Code.gs` sau này: Deploy → **Manage deployments** → ✏️ → Version: *New version* → Deploy. Làm vậy thì URL giữ nguyên.

### Đổi PIN
Trong Google Sheets: menu **Scrum Board → Đặt / đổi PIN cho một thành viên**. PIN được lưu dạng mã băm trong Script Properties, không nằm trong sheet nên người xem sheet không thấy.

### Bật Trợ lý AI (không bắt buộc)
Lấy khóa miễn phí ở aistudio.google.com → Apps Script → ⚙ Project Settings → Script Properties → thêm `GEMINI_API_KEY`. Khóa nằm phía Google, không lộ ra web. Mỗi người tối đa 20 lần / 10 phút.

## Duyệt task (không ai tự bấm Hoàn thành)
1. Người làm kéo task sang **Chờ duyệt** (hoặc chọn *Gửi duyệt…*) và nộp minh chứng: **file trong repo GitHub + tên class/hàm/component**. Task Lập trình bắt buộc có code; task khác có thể là file hoặc link tài liệu.
2. Apps Script tải file từ `raw.githubusercontent.com` (repo/nhánh trong sheet **Cài đặt**: `githubRepo`, `githubBranch`) và kiểm tra class/hàm có thật. Không có → không cho gửi.
3. Một thành viên **khác** mở tab **Duyệt task**, xem code trên GitHub rồi **Duyệt** (hệ thống kiểm tra GitHub lần nữa) hoặc **Trả lại** kèm lý do. Người làm không tự duyệt được, kể cả nhóm trưởng.
4. Task cuối của User Story: người duyệt phải tích đủ tiêu chí chấp nhận + DoD. Người còn task chưa xong trong story không tự nghiệm thu được.
5. Sheet Tasks lưu cột **Minh chứng, Người duyệt, Duyệt lúc, Phản hồi duyệt**; mọi bước ghi vào Log.

Repo riêng tư: thêm Script Property `GITHUB_TOKEN` (token chỉ quyền đọc) để script đọc được code.

## Phân quyền

| Thao tác | Ai được làm |
|---|---|
| Xem mọi thứ | Bất kỳ ai có link (không cần đăng nhập) |
| Đổi trạng thái (Chưa làm / Đang làm), nhập giờ | Người được giao task **hoặc** nhóm trưởng |
| Gửi duyệt (kèm minh chứng GitHub) | Chỉ người được giao task |
| Duyệt → Hoàn thành / Trả lại | Thành viên **khác** người làm |
| Hoàn thành task cuối của một User Story | Như trên, **và** đã tích đủ tiêu chí chấp nhận + DoD, không còn lỗi mức Cao đang mở |
| Tích nghiệm thu | Nhóm trưởng, hoặc thành viên có task trong story đó |
| Ghi lỗi mới | Mọi thành viên đã đăng nhập |
| Đóng / mở lại lỗi | Nhóm trưởng, người phụ trách hoặc người báo lỗi |
| Xóa task, đổi người phụ trách, đổi lịch dự án, ghi/xóa Burndown | Chỉ nhóm trưởng |

Sai PIN 5 lần thì tài khoản bị khóa 15 phút. Mọi thao tác ghi tên người làm và thời gian vào sheet **Log**.

## Burndown tự động
Mỗi khi task thay đổi, Apps Script tự ghi số giờ còn lại của Sprint vào ngày hiện tại. Thêm một trigger chạy lúc 23h hằng ngày để ngày không ai cập nhật vẫn có điểm.

## Cho giảng viên xem bằng Excel

**Cách 1 – Excel tự cập nhật (khuyên dùng)**
1. Google Sheets → File → Share → **Publish to web** → chọn *Entire document*, định dạng **Microsoft Excel (.xlsx)** → Publish → chép link.
2. Trong Excel: Data → **From Web** → dán link → chọn các sheet cần xem → Load.
3. Data → Queries & Connections → chuột phải truy vấn → Properties → tích *Refresh every 5 minutes* và *Refresh data when opening the file*.

Bản publish của Google có thể chậm vài phút so với web.

**Cách 2** – Chia sẻ link Google Sheets quyền *Viewer* cho cô.
**Cách 3** – File → Download → Microsoft Excel (.xlsx) để nộp bản chụp tại một thời điểm.

## Kiểm thử
```
node test/gas.test.js     # 20 nhóm kiểm thử Apps Script (giả lập Google)
node test/report.test.js  # ghi đúng vào các sheet theo mẫu Excel đã duyệt
node test/e2e.js        # thao tác thật trên trình duyệt (cần playwright)
```
