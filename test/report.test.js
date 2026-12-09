// Kiểm thử: dữ liệu web được ghi đúng vào các sheet theo mẫu file Excel đã duyệt.
const assert = require('assert');
const { makeEnv } = require('./gas-mock');

const env = makeEnv();
env.api.setup();
assert(env.logs.some(l => l.includes('CHƯA CÓ SHEET THEO MẪU EXCEL')), 'chưa nhập Excel thì phải nhắc nhập');
const PIN = {};
env.logs.find(l => l.includes('PIN MỚI')).split('\n').slice(1).forEach(l => { const m = l.match(/^(.+?) \(.+\): (\d{4})$/); PIN[m[1]] = m[2]; });
const TUNG = 'Nguyễn Văn Tùng', VINH = 'Nguyễn Thế Vinh';
const as = (u, body) => { const r = env.post(Object.assign({ user: u, pin: PIN[u] }, body)); assert(r.ok, JSON.stringify(r)); return r; };

// Nhập file Excel đã duyệt rồi chạy lại setup
env.ss.importApproved();
env.api.setup();
const S = n => env.sheets.find(s => s.getName() === n);
const col = (sh, c) => sh.data.map(r => r[c - 1]);
const rowOf = (sh, c, v) => sh.data.findIndex(r => r[c - 1] === v) + 1;
const noErr = () => env.sheets.forEach(sh => sh.data.forEach((r, i) => r.forEach((v, j) => assert(v !== '#ERROR!', sh.getName() + ' R' + (i + 1) + 'C' + (j + 1)))));
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('✓', name); };

t('các tab xếp đúng thứ tự file Excel, Log ngay sau, sheet dữ liệu web ở cuối', () => {
  const names = env.sheets.map(s => s.getName());
  assert.deepStrictEqual(names.slice(0, 13), ['Hướng dẫn đọc', 'User Story', 'Product Backlog', 'Sprint Planning 1', 'Sprint Planning 2', 'Sprint Planning 3',
    'Sprint Planning 4', 'Sprint Planning 5', 'Sprint Backlog', 'Burndown Chart', 'Risk Log - Issue Tracker', 'Sprint Retrospective', 'Log']);
  assert(names.includes('Trạng thái Story') && !names.includes('Tổng hợp'));
  assert.strictEqual(S('User Story').data[0][0].slice(0, 7), 'ĐỀ TÀI:', 'sheet User Story của Excel giữ nguyên');
  noErr();
});

t('Sprint Backlog: trạng thái và giờ đã làm lấy từ web, giữ nguyên bố cục', () => {
  const sb = S('Sprint Backlog');
  assert.strictEqual(rowOf(sb, 1, 'TỔNG SPRINT 1'), 24, 'dòng TỔNG giữ nguyên vị trí');
  assert.strictEqual(sb.cell(5, 4), 'Task ID');
  const r = rowOf(sb, 4, 'T007');
  assert.strictEqual(sb.cell(r, 11), 'Done');
  assert.strictEqual(sb.cell(r, 9), 5);
  assert.strictEqual(sb.cell(r, 10), '=MAX(0;H' + r + '-I' + r + ')');
  assert.strictEqual(rowOf(sb, 1, 'TÌNH TRẠNG TASK'), 26, 'bảng tổng hợp bên dưới không bị xê dịch');
});

t('Đổi trạng thái trên web → Sprint Backlog, Product Backlog, Burndown cập nhật ngay', () => {
  as(TUNG, { action: 'setSettings', settings: { activeSprint: 2 } });
  const sb = S('Sprint Backlog');
  assert(String(sb.cell(4, 1)).startsWith('Sprint hiện tại: Sprint 2.'));
  assert.strictEqual(sb.cell(6, 1), 'Sprint 2');
  assert.strictEqual(sb.cell(6, 2), 'US-07');
  const ids = col(sb, 4).filter(x => /^T\d+$/.test(x));
  assert.strictEqual(ids.length, 12, 'Sprint 2 có 12 task (T019–T030)');
  const tot = rowOf(sb, 1, 'TỔNG SPRINT 2');
  assert.strictEqual(tot, 18, 'bảng co lại 12 dòng');
  assert.strictEqual(rowOf(sb, 1, 'TÌNH TRẠNG TASK'), 20, 'phần bên dưới dời theo');
  as(VINH, { action: 'setHours', id: 'T028', done: 3 });
  const r = rowOf(sb, 4, 'T028');
  assert.strictEqual(sb.cell(r, 9), 3);
  assert.strictEqual(sb.cell(r, 11), 'In Progress');
  const pb = S('Product Backlog');
  assert.strictEqual(pb.cell(rowOf(pb, 4, 'US-01'), 13), 'Hoàn thành');
  assert.strictEqual(pb.cell(rowOf(pb, 4, 'US-09'), 13), 'Đang thực hiện');
  assert.strictEqual(pb.cell(rowOf(pb, 4, 'US-30'), 13), 'Chưa bắt đầu');
  noErr();
});

t('Sprint Backlog gộp ô Sprint và User Story đúng nhóm', () => {
  const sb = S('Sprint Backlog');
  const n = col(sb, 4).filter(x => /^T\d+$/.test(x)).length;
  assert(sb.merges.some(m => m[0] === 6 && m[1] === 1 && m[2] === n), 'cột Sprint gộp cả bảng');
  const r = rowOf(sb, 2, 'US-09');
  const cnt = col(sb, 4).filter((x, i) => i + 1 >= r && i + 1 < r + 4 && /^T\d+$/.test(x)).length;
  assert(sb.merges.some(m => m[0] === r && m[1] === 2 && m[2] > 1));
  assert(cnt > 1);
});

t('Thêm task trên web → chèn dòng trong Sprint Planning, ô gộp của story giãn ra, dòng TỔNG dời xuống', () => {
  const p1 = S('Sprint Planning 1');
  const totBefore = rowOf(p1, 1, 'TỔNG');
  as(TUNG, { action: 'saveTask', task: { name: 'Viết tài liệu API đăng ký', sprint: 1, us: 'US-01', type: 'Phân tích', assignee: VINH, est: 2, done: 0, status: 'todo', note: '' } });
  assert.strictEqual(rowOf(p1, 1, 'TỔNG'), totBefore + 1);
  const r = rowOf(p1, 6, 'T068');
  assert(r > 0 && r < rowOf(p1, 1, 'US-02'), 'task mới nằm trong nhóm US-01');
  assert.strictEqual(p1.cell(r, 9), VINH);
  assert(p1.merges.some(m => m[0] === 17 && m[1] === 1 && m[2] === 5), 'ô US-01 gộp 5 dòng');
  assert.strictEqual(p1.cell(17, 4), "='User Story'!F6");
  assert.strictEqual(rowOf(p1, 1, 'PHÂN BỔ GIỜ THEO THÀNH VIÊN'), 38, 'phần dưới dời theo');
  as(TUNG, { action: 'deleteTask', id: 'T068' });
  assert.strictEqual(rowOf(p1, 1, 'TỔNG'), totBefore);
  assert(p1.merges.some(m => m[0] === 17 && m[1] === 1 && m[2] === 4));
  noErr();
});

t('Ghi lỗi và đóng lỗi → Issue Tracker', () => {
  const rk = S('Risk Log - Issue Tracker');
  as(VINH, { action: 'addIssue', issue: { title: 'Phân trang lỗi trang cuối', us: 'US-09', sprint: 2, severity: 'Trung bình', owner: VINH, fix: 'Sửa offset' } });
  const r = rowOf(rk, 1, 'ISS-03');
  assert.strictEqual(r, rowOf(rk, 1, 'ISS-02') + 1);
  assert.strictEqual(rk.cell(r, 2), 'Phân trang lỗi trang cuối');
  assert.strictEqual(rk.cell(r, 5), 'Sprint 2');
  assert.strictEqual(rk.cell(r, 10), 'Đang xử lý');
  assert.strictEqual(rk.cell(r, 11), VINH);
  as(TUNG, { action: 'toggleIssue', code: 'ISS-02' });
  assert.strictEqual(rk.cell(rowOf(rk, 1, 'ISS-02'), 10), 'Đã đóng');
  assert(String(rk.cell(rowOf(rk, 1, 'ISS-02'), 3)).length > 5, 'cột Mô tả của file gốc giữ nguyên');
});

t('Burndown Chart: cột Thực tế lấy từ số liệu web, tổng giờ Sprint 1 lấy từ Sprint Planning 1', () => {
  const bd = S('Burndown Chart');
  assert.strictEqual(bd.cell(9, 5), 136);
  assert.strictEqual(bd.cell(7, 3).formula || bd.cell(7, 3), "='Sprint Planning 1'!J35");
  as(TUNG, { action: 'recordBurndown', sprint: 2, day: 3 });
  const h = rowOf(bd, 1, 'Sprint 2');
  assert.notStrictEqual(bd.cell(h + 2, 5), '');
  noErr();
});

t('Sheet Log có đủ thao tác, PIN không lộ ở sheet nào', () => {
  const log = S('Log').data.map(r => r[2]);
  ['Đổi lịch dự án', 'Cập nhật giờ', 'Thêm task', 'Xóa task', 'Ghi nhận lỗi', 'Đóng lỗi'].forEach(a => assert(log.some(x => String(x).includes(a.split(' ')[0])), a));
  const all = JSON.stringify(env.sheets.map(s => s.data));
  Object.values(PIN).forEach(p => assert(!all.includes('"' + p + '"')));
});

t('Chạy lại setup không làm hỏng các sheet đã có', () => {
  const before = JSON.stringify(S('Sprint Planning 1').data);
  env.api.setup();
  assert.strictEqual(JSON.stringify(S('Sprint Planning 1').data), before);
  noErr();
});

console.log(`\n${ok} nhóm kiểm thử sheet theo mẫu Excel đều đạt.`);

// ---- Nhập bù Sprint 2–5 ----
env.api.nhapBuTienDo();
{
  const d = env.get().data;
  assert.strictEqual(d.settings.projectStart, '2026-08-17');
  assert.strictEqual(d.settings.activeSprint, 5);
  [2, 3, 4, 5].forEach(n => {
    assert(d.tasks.filter(x => x.sprint === n).every(x => x.status === 'done' && x.done === x.est), 'Sprint ' + n + ' xong hết');
    const total = d.tasks.filter(x => x.sprint === n).reduce((a, x) => a + x.est, 0);
    assert.deepStrictEqual(d.burndown[n], { 1: total, 14: 0 }, 'Burndown Sprint ' + n);
  });
  assert.strictEqual(d.burndown[1][1], 136, 'Sprint 1 giữ nguyên');
  const nb = d.log.filter(l => l.by.startsWith('Nhập bù'));
  assert(nb.length >= 10 && nb.some(l => l.detail.includes('25/10/2026')));
  const sb = S('Sprint Backlog');
  assert(String(sb.cell(4, 1)).includes('Sprint 5'));
  assert(col(sb, 11).filter(x => x === 'Done').length === 12);
  const pb = S('Product Backlog');
  assert.strictEqual(pb.cell(rowOf(pb, 4, 'US-30'), 13), 'Hoàn thành');
  const bd = S('Burndown Chart'); const h = rowOf(bd, 1, 'Sprint 5');
  assert.strictEqual(bd.cell(h, 5), d.burndown[5][1]); assert.strictEqual(bd.cell(h + 13, 5), 0); assert.strictEqual(bd.cell(h + 6, 5), '');
  const story = env.sheets.find(x => x.getName() === 'Trạng thái Story').data.find(r => r[0] === 'US-30');
  assert.strictEqual(story[13], 'Hoàn thành');
  env.api.nhapBuTienDo();
  assert.deepStrictEqual(env.get().data.burndown[3], d.burndown[3], 'chạy lại không nhân đôi');
  noErr();
  console.log('✓ nhập bù Sprint 2–5: task, nghiệm thu, Burndown, sheet báo cáo, Log');
}
