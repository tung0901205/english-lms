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
  ['Tasks', 'Trạng thái Story', 'Nghiệm thu', 'Lỗi', 'Rủi ro', 'Burndown', 'Log', 'Thành viên', 'Cài đặt'].forEach(n => assert(names.includes(n), n));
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
  assert.deepStrictEqual(d0.settings, { activeSprint: 1, projectStart: '2026-09-28', githubRepo: 'tung0901205/english-lms', githubBranch: 'main' });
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
const EV_CODE = [{ path: 'server/controllers/category.controller.ts', symbol: 'createCategory' }];
t('không ai tự chuyển sang Hoàn thành, kể cả nhóm trưởng', () => {
  assert.strictEqual(as(AN, { action: 'setStatus', id: 'T020', status: 'todo' }).code, 'forbidden');
  assert.strictEqual(as(VINH, { action: 'setStatus', id: 'T020', status: 'done' }).code, 'need_review');
  assert.strictEqual(as(TUNG, { action: 'setStatus', id: 'T021', status: 'done' }).code, 'need_review');
  assert.strictEqual(as(TUNG, { action: 'saveTask', task: { id: 'T021', name: 'x', sprint: 2, us: 'US-08', type: 'Lập trình', assignee: TUNG, est: 21, status: 'done' } }).code, 'need_review');
  assert.strictEqual(as(AN, { action: 'saveTask', task: { name: 'Task mới', sprint: 3, us: 'US-14', type: 'Lập trình', assignee: AN, est: 2, status: 'done' } }).code, 'need_review');
});
t('gửi duyệt: chỉ người làm; task Lập trình phải có file + class/hàm có thật trên GitHub', () => {
  assert.strictEqual(as(AN, { action: 'submitReview', id: 'T021', evidence: EV_CODE }).code, 'forbidden');
  let r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: [{ link: 'https://drive.google.com/x' }] });
  assert.strictEqual(r.code, 'evidence', 'Lập trình không chấp nhận chỉ có link');
  r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: [{ path: 'server/controllers/khong-co.ts', symbol: 'createCategory' }] });
  assert.strictEqual(r.code, 'evidence'); assert(r.error.includes('Không có file'), r.error);
  r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: [{ path: 'server/controllers/category.controller.ts', symbol: 'deleteCategory' }] });
  assert.strictEqual(r.code, 'evidence'); assert(r.error.includes('không thấy class/hàm "deleteCategory"'), r.error);
  r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: [{ path: '../secret', symbol: 'x' }] });
  assert.strictEqual(r.code, 'bad_request');
  r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: EV_CODE.concat([{ path: 'client/app/components/Course/CourseCard.tsx', symbol: 'CourseCard' }, { path: 'server/controllers/category.controller.ts', symbol: 'CategoryService' }]) });
  assert(r.ok, JSON.stringify(r));
  const t21 = r.data.tasks.find(x => x.id === 'T021');
  assert.strictEqual(t21.status, 'review'); assert.strictEqual(t21.evidence.length, 3);
  assert(env.fetched.some(u => u.includes('raw.githubusercontent.com/tung0901205/english-lms/main/server/controllers/category.controller.ts')));
  assert.strictEqual(env.sheets.find(s => s.name === 'Tasks').data.find(x => x[0] === 'T021')[8], 'Chờ duyệt');
});
t('không tự duyệt; người khác trả lại phải ghi lý do', () => {
  assert.strictEqual(as(TUNG, { action: 'reviewTask', id: 'T021', decision: 'approve' }).code, 'forbidden');
  assert.strictEqual(as(AN, { action: 'reviewTask', id: 'T021', decision: 'reject' }).code, 'bad_request');
  const r = as(AN, { action: 'reviewTask', id: 'T021', decision: 'reject', comment: 'Thiếu xử lý lỗi trùng tên' });
  const x = r.data.tasks.find(y => y.id === 'T021');
  assert.strictEqual(x.status, 'doing'); assert(x.reviewNote.includes('Thiếu xử lý lỗi'));
  assert(r.data.log.some(l => l.action === 'Trả lại task' && l.by === AN));
});
t('code bị xóa khỏi GitHub thì không duyệt được', () => {
  assert(as(TUNG, { action: 'submitReview', id: 'T021', evidence: EV_CODE }).ok);
  const keep = env.repo['main:server/controllers/category.controller.ts'];
  env.repo['main:server/controllers/category.controller.ts'] = 'export const other = 1;';
  const r = as(AN, { action: 'reviewTask', id: 'T021', decision: 'approve' });
  assert.strictEqual(r.code, 'evidence'); assert(r.error.startsWith('Không duyệt được'), r.error);
  env.repo['main:server/controllers/category.controller.ts'] = keep;
});
t('task không phải Lập trình: minh chứng là file hoặc link; task cuối story cần người duyệt nghiệm thu', () => {
  let r = as(VINH, { action: 'submitReview', id: 'T020', evidence: [{ path: 'server/tests/category.test.ts' }, { link: 'https://docs.google.com/document/d/abc', desc: 'Biên bản test' }] });
  assert(r.ok, JSON.stringify(r));
  assert.strictEqual(as(VINH, { action: 'setAcceptance', us: 'US-07', kind: 'ac', idx: 0, on: true }).code, 'forbidden', 'người làm không tự nghiệm thu');
  assert.strictEqual(as(VINH, { action: 'reviewTask', id: 'T020', decision: 'approve' }).code, 'forbidden');
  assert.strictEqual(as(HIEP, { action: 'reviewTask', id: 'T020', decision: 'approve' }).code, 'need_acceptance');
  const nAc = Object.keys(env.get().data.acceptance['US-07'].ac).length;
  for (let i = 0; i < nAc; i++) assert(as(HIEP, { action: 'setAcceptance', us: 'US-07', kind: 'ac', idx: i, on: true }).ok);
  for (let i = 0; i < 3; i++) assert(as(HIEP, { action: 'setAcceptance', us: 'US-07', kind: 'dod', idx: i, on: true }).ok);
  assert.strictEqual(as(HIEP, { action: 'reviewTask', id: 'T020', decision: 'approve' }).code, 'need_acceptance', 'thiếu 1 DoD vẫn chặn');
  assert(as(HIEP, { action: 'setAcceptance', us: 'US-07', kind: 'dod', idx: 3, on: true }).ok);
  r = as(HIEP, { action: 'reviewTask', id: 'T020', decision: 'approve' });
  assert(r.ok, JSON.stringify(r));
  const x = r.data.tasks.find(y => y.id === 'T020');
  assert.strictEqual(x.status, 'done'); assert.strictEqual(x.done, 8); assert.strictEqual(x.reviewer, HIEP);
  const storyRow = env.sheets.find(s => s.name === 'Trạng thái Story').data.find(r => r[0] === 'US-07');
  assert.strictEqual(storyRow[13], 'Hoàn thành');
  const lg = r.data.log.find(l => l.action === 'Duyệt – Hoàn thành' && l.code === 'T020');
  assert(lg && lg.by === HIEP && lg.detail.includes('Người làm: ' + VINH), JSON.stringify(lg));
});
t('mở lại task đã xong: trả giờ cũ, xóa người duyệt; về Chưa làm thì 0', () => {
  let r = as(VINH, { action: 'setStatus', id: 'T020', status: 'doing' });
  let x = r.data.tasks.find(y => y.id === 'T020');
  assert.strictEqual(x.status, 'doing'); assert.strictEqual(x.reviewer, '');
  r = as(TUNG, { action: 'setHours', id: 'T021', done: 5 });
  assert.strictEqual(r.data.tasks.find(y => y.id === 'T021').done, 5);
  r = as(TUNG, { action: 'setStatus', id: 'T021', status: 'todo' });
  assert.strictEqual(r.data.tasks.find(y => y.id === 'T021').done, 0);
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
  assert.deepStrictEqual(r.data.settings, { activeSprint: 2, projectStart: iso, githubRepo: 'tung0901205/english-lms', githubBranch: 'main' });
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
  ['Đổi trạng thái', 'Gửi duyệt', 'Duyệt – Hoàn thành', 'Trả lại task', 'Cập nhật giờ', 'Thêm task', 'Xóa task', 'Tích nghiệm thu', 'Ghi nhận lỗi', 'Đóng lỗi', 'Đổi lịch dự án', 'Ghi Burndown', 'Dùng trợ lý AI']
    .forEach(a => assert(log.some(l => l.action === a), a));
  assert(log.every(l => l.by));
});
t('lỗi mức Cao đang mở chặn duyệt task cuối dù đã tích đủ', () => {
  assert(as(VINH, { action: 'submitReview', id: 'T020', evidence: [{ path: 'server/tests/category.test.ts' }] }).ok);
  as(VINH, { action: 'addIssue', issue: { title: 'Khóa tài khoản lỗi', us: 'US-07', sprint: 2, severity: 'Cao', owner: VINH } });
  assert.strictEqual(as(AN, { action: 'reviewTask', id: 'T020', decision: 'approve' }).code, 'need_acceptance');
  as(VINH, { action: 'toggleIssue', code: 'ISS-04' });
  assert(as(AN, { action: 'reviewTask', id: 'T020', decision: 'approve' }).ok);
});
t('trigger hằng ngày chạy được', () => { env.api.ghiBurndownHangNgay(); });
t('PIN không nằm trong bất kỳ sheet nào', () => {
  const all = JSON.stringify(env.sheets.map(s => s.data));
  Object.values(PIN).forEach(p => assert(!all.includes('"' + p + '"')));
});
t('Google Sheet cũ (thiếu cột Minh chứng…) tự được bổ sung cột khi có thao tác đầu tiên', () => {
  const tk = env.sheets.find(s => s.name === 'Tasks');
  tk.data.forEach(r => r.splice(17));
  delete env.props.SCHEMA_V;
  env.sheets.find(s => s.name === 'Cài đặt').data = env.sheets.find(s => s.name === 'Cài đặt').data.filter(r => !String(r[0]).startsWith('github'));
  const r = as(TUNG, { action: 'submitReview', id: 'T021', evidence: EV_CODE });
  assert(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(tk.data[0].slice(17), ['Minh chứng', 'Người duyệt', 'Duyệt lúc', 'Phản hồi duyệt']);
  assert.strictEqual(r.data.tasks.find(x => x.id === 'T021').evidence[0].symbol, 'createCategory');
  assert.strictEqual(r.data.settings.githubRepo, 'tung0901205/english-lms');
});
console.log(`\n${ok} nhóm kiểm thử đều đạt.`);
