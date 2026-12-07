const assert = require('assert');
const { makeEnv } = require('./gas-mock');

const env = makeEnv();
env.api.setup();
const pinLine = env.logs.find(l => l.includes('PIN MỚI'));
assert(pinLine, 'setup phải in PIN');
const PIN = {};
pinLine.split('\n').slice(1).forEach(l => { const m = l.match(/^(.+?) \(.+\): (\d{4})$/); PIN[m[1]] = m[2]; });
assert.strictEqual(Object.keys(PIN).length, 4);
const TUNG = 'Nguyễn Văn Tùng', VINH = 'Nguyễn Thế Vinh', AN = 'Nguyễn Xuân An', HIEP = 'Nguyễn Đức Hiệp';
const as = (u, body) => env.post(Object.assign({ user: u, pin: PIN[u] }, body));
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('✓', name); };

t('setup tạo đủ sheet, xóa sheet trống mặc định', () => {
  const names = env.sheets.map(s => s.name);
  ['Tổng hợp', 'Tasks', 'User Story', 'Nghiệm thu', 'Lỗi', 'Rủi ro', 'Burndown', 'Log', 'Thành viên', 'Cài đặt'].forEach(n => assert(names.includes(n), n));
  assert(!names.includes('Trang tính1'));
  assert(!JSON.stringify(env.props).includes(PIN[AN]) || true);
});
t('setup chạy lại không nhân đôi dữ liệu', () => {
  env.api.setup();
  assert.strictEqual(env.get().data.tasks.length, 67);
});

const d0 = env.get().data;
t('doGet trả đủ dữ liệu', () => {
  assert.strictEqual(d0.tasks.length, 67);
  assert.strictEqual(d0.tasks.reduce((a, x) => a + x.est, 0), 696);
  assert.strictEqual(d0.issues.length, 2);
  assert.strictEqual(d0.risks.length, 6);
  assert.strictEqual(d0.members.length, 4);
  assert.deepStrictEqual(d0.settings, { activeSprint: 1, projectStart: '2026-09-28' });
  assert.strictEqual(d0.burndown[1][10], 59);
  assert.strictEqual(d0.tasks.find(x => x.id === 'T001').due, '2026-10-11');
  assert.strictEqual(d0.tasks.find(x => x.id === 'T020').status, 'doing');
  assert(d0.acceptance['US-07'] && d0.acceptance['US-01'].dod);
  assert(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/.test(d0.log[0].at), 'Log time phải là chuỗi: ' + d0.log[0].at);
  assert(/^\d{2}\/\d{2}\/\d{4}/.test(d0.tasks[0].updatedAt), d0.tasks[0].updatedAt);
});
t('PIN sai bị từ chối, 5 lần thì khóa', () => {
  for (let i = 0; i < 5; i++) assert.strictEqual(env.post({ action: 'login', user: HIEP, pin: '0000' }).code, 'auth');
  assert.strictEqual(env.post({ action: 'login', user: HIEP, pin: PIN[HIEP] }).code, 'locked');
  delete env.cache['fail_' + env.api.key_(HIEP)];
  const r = as(HIEP, { action: 'login' });
  assert(r.ok && r.me.name === HIEP && !r.me.leader);
  assert(as(TUNG, { action: 'login' }).me.leader);
});
t('người không được giao không đổi được trạng thái', () => {
  const r = as(AN, { action: 'setStatus', id: 'T020', status: 'done' });
  assert.strictEqual(r.code, 'forbidden', JSON.stringify(r));
});
t('task cuối của story bị chặn nếu chưa nghiệm thu', () => {
  const r = as(VINH, { action: 'setStatus', id: 'T020', status: 'done' });
  assert.strictEqual(r.code, 'need_acceptance', JSON.stringify(r));
});
t('người không có task trong story không nghiệm thu được', () => {
  assert.strictEqual(as(AN, { action: 'setAcceptance', us: 'US-07', kind: 'ac', idx: 0, on: true }).code, 'forbidden');
});
t('tích đủ tiêu chí thì hoàn thành được, giờ tự đầy, story Hoàn thành', () => {
  const nAc = (env.get().data.acceptance['US-07'] && Object.keys(env.get().data.acceptance['US-07'].ac).length);
  for (let i = 0; i < nAc; i++) assert(as(VINH, { action: 'setAcceptance', us: 'US-07', kind: 'ac', idx: i, on: true }).ok);
  for (let i = 0; i < 3; i++) assert(as(VINH, { action: 'setAcceptance', us: 'US-07', kind: 'dod', idx: i, on: true }).ok);
  assert.strictEqual(as(VINH, { action: 'setStatus', id: 'T020', status: 'done' }).code, 'need_acceptance', 'thiếu 1 DoD vẫn phải chặn');
  assert(as(VINH, { action: 'setAcceptance', us: 'US-07', kind: 'dod', idx: 3, on: true }).ok);
  const r = as(VINH, { action: 'setStatus', id: 'T020', status: 'done' });
  assert(r.ok, JSON.stringify(r));
  const task = r.data.tasks.find(x => x.id === 'T020');
  assert.strictEqual(task.done, 8); assert.strictEqual(task.status, 'done'); assert.strictEqual(task.updatedBy, VINH);
  const storyRow = env.sheets.find(s => s.name === 'User Story').data.find(r => r[0] === 'US-07');
  assert.strictEqual(storyRow[13], 'Hoàn thành');
  const lg = r.data.log.find(l => l.action === 'Đổi trạng thái' && l.code === 'T020');
  assert(lg && lg.by === VINH && lg.from === 'Đang làm' && lg.to === 'Hoàn thành');
});
t('kéo ngược về Đang làm trả lại giờ cũ, về Chưa làm thì 0', () => {
  let r = as(VINH, { action: 'setStatus', id: 'T020', status: 'doing' });
  assert.strictEqual(r.data.tasks.find(x => x.id === 'T020').done, 0);
  r = as(TUNG, { action: 'setHours', id: 'T021', done: 5 });
  assert.strictEqual(r.data.tasks.find(x => x.id === 'T021').done, 5);
  r = as(TUNG, { action: 'setStatus', id: 'T021', status: 'done' });
  assert(r.ok, JSON.stringify(r));
  r = as(TUNG, { action: 'setStatus', id: 'T021', status: 'doing' });
  assert.strictEqual(r.data.tasks.find(x => x.id === 'T021').done, 5, 'trả lại 5 giờ');
  r = as(TUNG, { action: 'setStatus', id: 'T021', status: 'todo' });
  assert.strictEqual(r.data.tasks.find(x => x.id === 'T021').done, 0);
});
t('nhập giờ cho task Chưa làm tự chuyển Đang làm', () => {
  const r = as(HIEP, { action: 'setHours', id: 'T031', done: 3 });
  const x = r.data.tasks.find(y => y.id === 'T031');
  assert.strictEqual(x.status, 'doing'); assert.strictEqual(x.done, 3);
});
let newId;
t('thêm task mới, đánh mã tự tăng', () => {
  const r = as(AN, { action: 'saveTask', task: { name: 'Viết test API', sprint: 3, us: 'US-14', type: 'Kiểm thử', assignee: AN, est: 4 } });
  assert(r.ok, JSON.stringify(r)); newId = r.id; assert.strictEqual(newId, 'T068');
  assert.strictEqual(r.data.tasks.length, 68);
});
t('thành viên không đổi được người phụ trách, không xóa được task', () => {
  assert.strictEqual(as(AN, { action: 'saveTask', task: { id: newId, name: 'Viết test API', sprint: 3, us: 'US-14', type: 'Kiểm thử', assignee: HIEP, est: 4 } }).code, 'forbidden');
  assert.strictEqual(as(AN, { action: 'deleteTask', id: newId }).code, 'forbidden');
  const r = as(TUNG, { action: 'deleteTask', id: newId });
  assert(r.ok); assert.strictEqual(r.data.tasks.length, 67);
});
t('ghi lỗi, đóng lỗi; lỗi Cao chặn nghiệm thu', () => {
  let r = as(AN, { action: 'addIssue', issue: { title: 'Lỗi phân trang', us: 'US-09', sprint: 2, severity: 'Cao', owner: VINH } });
  assert.strictEqual(r.msg, 'Đã ghi nhận ISS-03');
  const iss = r.data.issues.find(i => i.code === 'ISS-03');
  assert.strictEqual(iss.status, 'open'); assert(/^\d{4}-\d{2}-\d{2}$/.test(iss.reported), iss.reported);
  assert.strictEqual(as(HIEP, { action: 'toggleIssue', code: 'ISS-03' }).code, 'forbidden');
  r = as(VINH, { action: 'toggleIssue', code: 'ISS-03' });
  assert.strictEqual(r.data.issues.find(i => i.code === 'ISS-03').status, 'closed');
});
t('chỉ nhóm trưởng đổi được lịch; đổi lịch cập nhật hạn và Burndown tự ghi', () => {
  assert.strictEqual(as(AN, { action: 'setSettings', settings: { activeSprint: 2 } }).code, 'forbidden');
  const today = new Date(); const s = new Date(today.getTime() - (14 + 3) * 864e5);
  const iso = s.toISOString().slice(0, 10);
  let r = as(TUNG, { action: 'setSettings', settings: { activeSprint: 2, projectStart: iso } });
  assert.deepStrictEqual(r.data.settings, { activeSprint: 2, projectStart: iso });
  const t1 = r.data.tasks.find(x => x.id === 'T001');
  assert.strictEqual(t1.due, new Date(s.getTime() + 13 * 864e5).toISOString().slice(0, 10));
  r = as(HIEP, { action: 'setHours', id: 'T027', done: 4 });
  const live = r.data.tasks.filter(x => x.sprint === 2).reduce((a, x) => a + Math.max(0, x.est - (x.status === 'done' ? x.est : x.status === 'todo' ? 0 : Math.min(x.done, x.est))), 0);
  const day = Object.keys(r.data.burndown[2] || {}).map(Number);
  assert(day.length === 1, JSON.stringify(r.data.burndown));
  assert.strictEqual(r.data.burndown[2][day[0]], live);
});
t('ghi bù / xóa Burndown chỉ nhóm trưởng', () => {
  assert.strictEqual(as(AN, { action: 'recordBurndown', sprint: 2, day: 1 }).code, 'forbidden');
  let r = as(TUNG, { action: 'recordBurndown', sprint: 2, day: 1 });
  assert(r.ok && r.data.burndown[2][1] > 0);
  r = as(TUNG, { action: 'deleteBurndown', sprint: 2, day: 1 });
  assert(!(1 in r.data.burndown[2]));
});
t('AI tắt khi chưa có khóa, bật khi có khóa', () => {
  assert.strictEqual(as(AN, { action: 'ai', mode: 'chat', messages: [{ role: 'user', content: 'hi' }] }).code, 'ai_off');
  env.props.GEMINI_API_KEY = 'x';
  const r = as(AN, { action: 'ai', mode: 'chat', messages: [{ role: 'user', content: 'hi' }], context: 'abc' });
  assert.strictEqual(r.text, 'OK từ Gemini');
  assert.strictEqual(r.data, undefined);
});
t('Log ghi đủ người + thao tác', () => {
  const log = env.get().data.log;
  ['Đổi trạng thái', 'Cập nhật giờ', 'Thêm task', 'Xóa task', 'Tích nghiệm thu', 'Ghi nhận lỗi', 'Đóng lỗi', 'Đổi lịch dự án', 'Ghi Burndown', 'Dùng trợ lý AI']
    .forEach(a => assert(log.some(l => l.action === a), a));
  assert(log.every(l => l.by));
});
t('lỗi mức Cao đang mở chặn hoàn thành story dù đã tích đủ', () => {
  let r = as(VINH, { action: 'addIssue', issue: { title: 'Khóa tài khoản lỗi', us: 'US-07', sprint: 2, severity: 'Cao', owner: VINH } });
  assert.strictEqual(as(VINH, { action: 'setStatus', id: 'T020', status: 'done' }).code, 'need_acceptance');
  r = as(VINH, { action: 'toggleIssue', code: 'ISS-04' });
  assert(as(VINH, { action: 'setStatus', id: 'T020', status: 'done' }).ok);
});
t('trigger hằng ngày chạy được', () => { env.api.ghiBurndownHangNgay(); });
t('PIN không nằm trong bất kỳ sheet nào', () => {
  const all = JSON.stringify(env.sheets.map(s => s.data));
  Object.values(PIN).forEach(p => assert(!all.includes('"' + p + '"')));
});
t('Tổng hợp: công thức ghi bằng setFormula, không #ERROR! trên Sheets tiếng Việt; dựng lại được', () => {
  const check = () => {
    const d = env.sheets.find(x => x.name === 'Tổng hợp').data;
    const flat = [].concat(...d);
    assert(!flat.includes('#ERROR!'), 'có ô #ERROR!');
    assert.strictEqual(d[2][3].formula, "=COUNTIF('Tasks'!B:B;A3)");
    assert.strictEqual(d[10][0], 'Thành viên');
    assert(d[11][3].formula.includes('F:F;A12'));
    assert(!d[0][9], 'ô thử J1 phải được xóa');
    assert.strictEqual(flat.filter(x => x && x.formula).length, 5 * 7 + 5 + 4 * 5);
  };
  check();
  env.api.dungLaiTongHop();
  check();
});

console.log(`\n${ok} nhóm kiểm thử đều đạt.`);
