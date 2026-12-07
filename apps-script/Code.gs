/**
 * English LMS – Scrum Board · Backend Google Apps Script (Nhóm 1)
 *
 * Google Sheet này là nơi lưu dữ liệu duy nhất. Website (GitHub Pages) đọc qua doGet
 * và ghi qua doPost. Mọi thao tác ghi đều kiểm tra tên + PIN, kiểm tra quyền và được ghi vào sheet "Log".
 *
 * Cài đặt lần đầu: chạy hàm setup() một lần (xem README), sau đó Deploy → New deployment → Web app.
 */

const TZ = 'Asia/Ho_Chi_Minh';
const SH = {
  TASKS: 'Tasks', STORIES: 'User Story', ACC: 'Nghiệm thu', ISSUES: 'Lỗi', RISKS: 'Rủi ro',
  BURN: 'Burndown', LOG: 'Log', MEMBERS: 'Thành viên', SETTINGS: 'Cài đặt', SUMMARY: 'Tổng hợp',
};
const COLS = {
  TASKS: ['ID', 'Sprint', 'User Story', 'Tên việc', 'Loại', 'Người phụ trách', 'Giờ ước tính', 'Giờ đã làm',
    'Trạng thái', '% hoàn thành', 'Giờ tính tiến độ', 'Hạn', 'Ghi chú', 'Thứ tự', 'Cập nhật lúc', 'Cập nhật bởi', 'Giờ trước khi hoàn thành'],
  STORIES: ['Mã US', 'Sprint', 'Theme', 'Epic', 'Tên User Story', 'User Story', 'MoSCoW', 'Story Point', 'Giờ ước tính',
    'Tiêu chí chấp nhận', 'Phụ thuộc', 'Đầu mối', 'Tiến độ %', 'Trạng thái', 'Nghiệm thu'],
  ACC: ['Mã US', 'Loại', 'STT', 'Nội dung', 'Đạt', 'Người xác nhận', 'Lúc'],
  ISSUES: ['Mã', 'Vấn đề', 'User Story', 'Sprint', 'Mức độ', 'Trạng thái', 'Người xử lý', 'Người báo', 'Ngày báo', 'Ngày đóng', 'Hướng xử lý'],
  RISKS: ['Mã', 'Rủi ro', 'Mô tả', 'Xác suất', 'Ảnh hưởng', 'Biện pháp', 'Người phụ trách', 'Trạng thái'],
  BURN: ['Sprint', 'Ngày thứ', 'Ngày', 'Giờ còn lại', 'Kế hoạch', 'Ghi lúc', 'Ghi bởi'],
  LOG: ['Thời gian', 'Người thực hiện', 'Hành động', 'Mã', 'Từ', 'Sang', 'Chi tiết'],
  MEMBERS: ['Tên', 'Vai trò', 'Email'],
  SETTINGS: ['Khóa', 'Giá trị', 'Ghi chú'],
};
const ST_LABEL = { todo: 'Chưa làm', doing: 'Đang làm', done: 'Hoàn thành' };
const ST_KEY = { 'Chưa làm': 'todo', 'Đang làm': 'doing', 'Hoàn thành': 'done' };
const TYPES = ['Phân tích', 'Thiết kế', 'Lập trình', 'Kiểm thử'];
const DOD = [
  'Code đã được review và merge vào nhánh chính',
  'Kiểm thử chức năng đạt yêu cầu',
  'Demo được trong buổi Sprint Review',
  'Cập nhật tài liệu / hướng dẫn liên quan',
];
const LEADER_ROLE = 'Trưởng nhóm';
const MAX_PIN_FAILS = 5;

/* =========================================================
 *  HTTP
 * ========================================================= */
function doGet(e) {
  try {
    return json_({ ok: true, data: buildData_() });
  } catch (err) {
    return json_({ ok: false, code: 'server', error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, code: 'bad_request', error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return json_({ ok: false, code: 'busy', error: 'Hệ thống đang bận, thử lại sau vài giây.' });
  }
  try {
    const out = handle_(req) || {};
    if (out.ok === false) return json_(out);
    SpreadsheetApp.flush();
    return json_(Object.assign({ ok: true, data: req.action === 'ai' ? undefined : buildData_() }, out));
  } catch (err) {
    const code = err && err.code || 'server';
    return json_({ ok: false, code: code, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, msg) { const e = new Error(msg); e.code = code; throw e; }

/* =========================================================
 *  Router
 * ========================================================= */
function handle_(req) {
  const action = req.action;
  const me = auth_(req.user, req.pin);
  if (action === 'login') return { me: me };
  switch (action) {
    case 'setStatus': return setStatus_(me, req.id, req.status);
    case 'setHours': return setHours_(me, req.id, req.done);
    case 'saveTask': return saveTask_(me, req.task || {});
    case 'deleteTask': return deleteTask_(me, req.id);
    case 'setAcceptance': return setAcceptance_(me, req.us, req.kind, req.idx, req.on);
    case 'addIssue': return addIssue_(me, req.issue || {});
    case 'toggleIssue': return toggleIssue_(me, req.code);
    case 'setSettings': return setSettings_(me, req.settings || {});
    case 'recordBurndown': return recordBurndown_(me, +req.sprint, +req.day);
    case 'deleteBurndown': return deleteBurndown_(me, +req.sprint, +req.day);
    case 'ai': return ai_(me, req);
    default: fail_('bad_request', 'Thao tác không được hỗ trợ: ' + action);
  }
}

/* =========================================================
 *  Đăng nhập bằng tên + PIN
 * ========================================================= */
function auth_(name, pin) {
  name = String(name || '').trim();
  const member = readMembers_().find(m => m.name === name);
  if (!member) fail_('auth', 'Không tìm thấy thành viên "' + name + '".');
  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + key_(name);
  const fails = +(cache.get(failKey) || 0);
  if (fails >= MAX_PIN_FAILS) fail_('locked', 'Nhập sai PIN quá ' + MAX_PIN_FAILS + ' lần. Thử lại sau 15 phút.');
  const stored = PropertiesService.getScriptProperties().getProperty('PIN_' + key_(name));
  if (!stored) fail_('auth', 'Thành viên này chưa có PIN. Nhóm trưởng chạy lại setup() hoặc menu Scrum Board → Đặt PIN.');
  if (hash_(pin) !== stored) {
    cache.put(failKey, String(fails + 1), 900);
    fail_('auth', 'Sai PIN.');
  }
  cache.remove(failKey);
  return { name: member.name, role: member.role, leader: member.role === LEADER_ROLE };
}

function key_(s) { return Utilities.base64EncodeWebSafe(Utilities.newBlob(String(s)).getBytes()).replace(/=+$/, ''); }
function hash_(pin) {
  const salt = PropertiesService.getScriptProperties().getProperty('PIN_SALT') || '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + String(pin || ''), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

/* =========================================================
 *  Đọc / ghi bảng
 * ========================================================= */
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) fail_('setup', 'Thiếu sheet "' + name + '". Hãy chạy setup().');
  return sh;
}
function readRows_(name) {
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const head = values.shift() || [];
  return values.map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => { o[h] = r[j]; });
    return o;
  }).filter(o => head.some(h => o[h] !== '' && o[h] !== null));
}
function writeRow_(name, cols, rowIndex, obj) {
  const sh = sheet_(name);
  sh.getRange(rowIndex, 1, 1, cols.length).setValues([cols.map(c => obj[c] === undefined || obj[c] === null ? '' : obj[c])]);
}
function appendRow_(name, cols, obj) {
  sheet_(name).appendRow(cols.map(c => obj[c] === undefined || obj[c] === null ? '' : obj[c]));
}
function nowText_() { return Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm:ss'); }
function dateText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').trim();
}
/** Ô thời gian có thể bị Sheets tự đổi sang kiểu Date: luôn trả về chuỗi dd/MM/yyyy HH:mm:ss. */
function timeText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'dd/MM/yyyy HH:mm:ss');
  return String(v || '').trim();
}

/* ---------- settings ---------- */
function readSettings_() {
  const rows = readRows_(SH.SETTINGS);
  const get = k => { const r = rows.find(x => x['Khóa'] === k); return r ? r['Giá trị'] : ''; };
  return {
    activeSprint: Math.max(1, Math.min(5, parseInt(get('activeSprint'), 10) || 1)),
    projectStart: dateText_(get('projectStart')) || '2026-09-28',
  };
}
function writeSetting_(k, v) {
  const rows = readRows_(SH.SETTINGS);
  const r = rows.find(x => x['Khóa'] === k);
  if (r) sheet_(SH.SETTINGS).getRange(r._row, 2).setValue(v);
  else appendRow_(SH.SETTINGS, COLS.SETTINGS, { 'Khóa': k, 'Giá trị': v });
}
function sprintStart_(n, st) {
  const p = (st || readSettings_()).projectStart.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2]) + (n - 1) * 14 * 864e5);
}
function sprintEnd_(n, st) { return new Date(sprintStart_(n, st).getTime() + 13 * 864e5); }
function utcText_(d) { return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'); }
function todayUTC_() {
  const t = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd').split('-').map(Number);
  return Date.UTC(t[0], t[1] - 1, t[2]);
}
function dayOf_(n, st) { return Math.floor((todayUTC_() - sprintStart_(n, st).getTime()) / 864e5) + 1; }

/* ---------- members ---------- */
function readMembers_() {
  return readRows_(SH.MEMBERS).map(r => ({ name: String(r['Tên']).trim(), role: String(r['Vai trò'] || 'Thành viên').trim() }))
    .filter(m => m.name);
}

/* ---------- tasks ---------- */
function toTask_(r) {
  return {
    id: String(r['ID']), sprint: +r['Sprint'] || 1, us: String(r['User Story']), name: String(r['Tên việc']),
    type: String(r['Loại'] || 'Lập trình'), assignee: String(r['Người phụ trách'] || ''),
    est: +r['Giờ ước tính'] || 0, done: +r['Giờ đã làm'] || 0, status: ST_KEY[r['Trạng thái']] || 'todo',
    note: String(r['Ghi chú'] || ''), order: +r['Thứ tự'] || 0, due: dateText_(r['Hạn']),
    updatedAt: timeText_(r['Cập nhật lúc']), updatedBy: String(r['Cập nhật bởi'] || ''),
    doneBefore: r['Giờ trước khi hoàn thành'] === '' ? null : +r['Giờ trước khi hoàn thành'], _row: r._row,
  };
}
function readTasks_() { return readRows_(SH.TASKS).map(toTask_).filter(t => t.id); }
function doneH_(t) { return t.status === 'done' ? t.est : t.status === 'todo' ? 0 : Math.min(t.done, t.est); }
function remain_(t) { return Math.max(0, t.est - doneH_(t)); }
function saveTaskRow_(t, by, st) {
  const h = doneH_(t);
  const row = {
    'ID': t.id, 'Sprint': t.sprint, 'User Story': t.us, 'Tên việc': t.name, 'Loại': t.type, 'Người phụ trách': t.assignee,
    'Giờ ước tính': t.est, 'Giờ đã làm': t.done, 'Trạng thái': ST_LABEL[t.status], '% hoàn thành': t.est ? Math.round(h / t.est * 100) / 100 : 0,
    'Giờ tính tiến độ': h, 'Hạn': utcText_(sprintEnd_(t.sprint, st)), 'Ghi chú': t.note, 'Thứ tự': t.order,
    'Cập nhật lúc': nowText_(), 'Cập nhật bởi': by, 'Giờ trước khi hoàn thành': t.doneBefore === null || t.doneBefore === undefined ? '' : t.doneBefore,
  };
  if (t._row) writeRow_(SH.TASKS, COLS.TASKS, t._row, row); else appendRow_(SH.TASKS, COLS.TASKS, row);
}
function findTask_(id) {
  const t = readTasks_().find(x => x.id === String(id));
  if (!t) fail_('not_found', 'Không tìm thấy task ' + id + '.');
  return t;
}
function canEditTask_(me, t) { return me.leader || t.assignee === me.name; }
function requireEdit_(me, t) {
  if (!canEditTask_(me, t)) fail_('forbidden', t.id + ' được giao cho ' + t.assignee + '. Chỉ người được giao hoặc nhóm trưởng mới thay đổi được.');
}

/* ---------- acceptance ---------- */
function readAcceptance_() {
  const map = {};
  readRows_(SH.ACC).forEach(r => {
    const us = String(r['Mã US']); if (!us) return;
    const a = map[us] || (map[us] = { ac: {}, dod: {}, acText: [], by: '', at: '' });
    const i = (+r['STT'] || 1) - 1;
    const on = r['Đạt'] === true || String(r['Đạt']).toUpperCase() === 'TRUE';
    if (r['Loại'] === 'DoD') a.dod[i] = on; else { a.ac[i] = on; a.acText[i] = String(r['Nội dung']); }
    const at = timeText_(r['Lúc']);
    const key = sortable_(at);
    if (at && key >= (a.atSort || '')) { a.atSort = key; a.at = at; a.by = String(r['Người xác nhận'] || ''); }
  });
  Object.keys(map).forEach(k => delete map[k].atSort);
  return map;
}
function sortable_(t) { const m = String(t).match(/(\d+)\/(\d+)\/(\d+) (\d+):(\d+):?(\d*)/); return m ? m[3] + m[2] + m[1] + m[4] + m[5] + (m[6] || '00') : t; }
function accOk_(us, acc, issues) {
  const a = acc[us]; if (!a) return false;
  const acN = a.acText.length;
  for (let i = 0; i < acN; i++) if (!a.ac[i]) return false;
  for (let i = 0; i < DOD.length; i++) if (!a.dod[i]) return false;
  return !issues.some(x => x.us === us && x.status !== 'closed' && x.severity === 'Cao');
}
function gateDone_(t, tasks) {
  const others = tasks.filter(x => x.us === t.us && x.id !== t.id);
  if (!others.every(x => x.status === 'done')) return;
  if (!accOk_(t.us, readAcceptance_(), readIssues_())) {
    fail_('need_acceptance', t.id + ' là task cuối của ' + t.us + '. Cần tích đủ tiêu chí chấp nhận và Definition of Done (và đóng lỗi mức Cao) trước khi hoàn thành.');
  }
}

/* ---------- issues & risks ---------- */
function readIssues_() {
  return readRows_(SH.ISSUES).map(r => ({
    code: String(r['Mã']), title: String(r['Vấn đề']), us: String(r['User Story']), sprint: +r['Sprint'] || 0,
    severity: String(r['Mức độ']), status: r['Trạng thái'] === 'Đã đóng' ? 'closed' : 'open', owner: String(r['Người xử lý']),
    reporter: String(r['Người báo']), reported: dateText_(r['Ngày báo']), resolved: dateText_(r['Ngày đóng']), fix: String(r['Hướng xử lý'] || ''), _row: r._row,
  })).filter(i => i.code);
}
function readRisks_() {
  return readRows_(SH.RISKS).map(r => [r['Mã'], r['Rủi ro'], r['Mô tả'], r['Xác suất'], r['Ảnh hưởng'], r['Biện pháp'], r['Người phụ trách'], r['Trạng thái']].map(String))
    .filter(r => r[0]);
}

/* ---------- burndown ---------- */
function readBurndown_() {
  const map = {};
  readRows_(SH.BURN).forEach(r => {
    const s = +r['Sprint'], d = +r['Ngày thứ']; if (!s || !d) return;
    (map[s] || (map[s] = {}))[d] = +r['Giờ còn lại'];
  });
  return map;
}
function upsertBurn_(sprint, day, value, by, st) {
  const tasks = readTasks_().filter(t => t.sprint === sprint);
  const total = tasks.reduce((a, t) => a + t.est, 0);
  const plan = Math.round(total * (14 - day) / 13 * 10) / 10;
  const date = utcText_(new Date(sprintStart_(sprint, st).getTime() + (day - 1) * 864e5));
  const rows = readRows_(SH.BURN);
  const r = rows.find(x => +x['Sprint'] === sprint && +x['Ngày thứ'] === day);
  const obj = { 'Sprint': sprint, 'Ngày thứ': day, 'Ngày': date, 'Giờ còn lại': value, 'Kế hoạch': plan, 'Ghi lúc': nowText_(), 'Ghi bởi': by };
  if (r) writeRow_(SH.BURN, COLS.BURN, r._row, obj); else appendRow_(SH.BURN, COLS.BURN, obj);
}
/** Tự ghi số giờ còn lại hôm nay cho Sprint nếu hôm nay nằm trong ngày của Sprint đó. */
function autoBurn_(sprint, by) {
  const st = readSettings_();
  const d = dayOf_(sprint, st);
  if (d < 1 || d > 14) return;
  const live = readTasks_().filter(t => t.sprint === sprint).reduce((a, t) => a + remain_(t), 0);
  const cur = (readBurndown_()[sprint] || {})[d];
  if (cur !== undefined && Math.abs(cur - live) < 0.05) return;
  upsertBurn_(sprint, d, live, by, st);
}

/* ---------- log ---------- */
function log_(by, action, code, from, to, detail) {
  appendRow_(SH.LOG, COLS.LOG, { 'Thời gian': nowText_(), 'Người thực hiện': by, 'Hành động': action, 'Mã': code || '', 'Từ': from === undefined ? '' : from, 'Sang': to === undefined ? '' : to, 'Chi tiết': detail || '' });
}

/* ---------- user story summary columns ---------- */
function recomputeStories_() {
  const sh = sheet_(SH.STORIES);
  const rows = readRows_(SH.STORIES);
  if (!rows.length) return;
  const tasks = readTasks_(), acc = readAcceptance_(), issues = readIssues_(), st = readSettings_();
  const out = rows.map(r => {
    const us = String(r['Mã US']);
    const ts = tasks.filter(t => t.us === us);
    const est = ts.reduce((a, t) => a + t.est, 0), dn = ts.reduce((a, t) => a + doneH_(t), 0);
    const a = acc[us] || { ac: {}, dod: {}, acText: [] };
    const okN = Object.keys(a.ac).filter(k => a.ac[k]).length + Object.keys(a.dod).filter(k => a.dod[k]).length;
    const totalN = a.acText.length + DOD.length;
    let status = 'Chưa bắt đầu';
    if (!ts.length) status = 'Chưa có task';
    else if (ts.every(t => t.status === 'done')) status = accOk_(us, acc, issues) ? 'Hoàn thành' : 'Chờ nghiệm thu';
    else if (ts.some(t => t.status !== 'done' && t.sprint <= st.activeSprint && todayUTC_() > sprintEnd_(t.sprint, st).getTime())) status = 'Quá hạn';
    else if (ts.some(t => t.status !== 'todo' || t.done > 0)) status = 'Đang làm';
    return [est ? Math.round(dn / est * 100) / 100 : 0, status, okN + '/' + totalN];
  });
  const c0 = COLS.STORIES.indexOf('Tiến độ %') + 1;
  sh.getRange(2, c0, out.length, 3).setValues(out);
}

/* =========================================================
 *  Dữ liệu trả về cho website
 * ========================================================= */
function buildData_() {
  const st = readSettings_();
  const acc = readAcceptance_();
  Object.keys(acc).forEach(k => delete acc[k].acText);
  const logRows = readRows_(SH.LOG).slice(-300).reverse().map(r => ({
    at: timeText_(r['Thời gian']), by: String(r['Người thực hiện']), action: String(r['Hành động']), code: String(r['Mã']),
    from: String(r['Từ']), to: String(r['Sang']), detail: String(r['Chi tiết']),
  }));
  return {
    settings: st,
    members: readMembers_(),
    tasks: readTasks_().map(t => { const o = Object.assign({}, t); delete o._row; return o; }),
    issues: readIssues_().map(i => { const o = Object.assign({}, i); o.id = o.code; delete o._row; return o; }),
    risks: readRisks_(),
    acceptance: acc,
    burndown: readBurndown_(),
    log: logRows,
    ai: !!PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY'),
    serverTime: nowText_(),
  };
}

/* =========================================================
 *  Thao tác ghi
 * ========================================================= */
function setStatus_(me, id, status) {
  if (!ST_LABEL[status]) fail_('bad_request', 'Trạng thái không hợp lệ.');
  const tasks = readTasks_();
  const t = tasks.find(x => x.id === String(id));
  if (!t) fail_('not_found', 'Không tìm thấy task ' + id + '.');
  requireEdit_(me, t);
  if (t.status === status) return { msg: 'Không có thay đổi.' };
  const from = t.status;
  if (status === 'done') {
    gateDone_(t, tasks);
    t.doneBefore = from === 'done' ? (t.doneBefore || 0) : Math.min(t.done, t.est);
    t.done = t.est;
  } else if (status === 'todo') { t.done = 0; t.doneBefore = null; }
  else if (from === 'done') { const back = +t.doneBefore || 0; t.done = back < t.est ? back : 0; t.doneBefore = null; }
  t.status = status;
  const st = readSettings_();
  saveTaskRow_(t, me.name, st);
  log_(me.name, 'Đổi trạng thái', t.id, ST_LABEL[from], ST_LABEL[status], t.name);
  recomputeStories_();
  autoBurn_(t.sprint, me.name);
  return { msg: t.id + ': ' + ST_LABEL[status] };
}

function setHours_(me, id, done) {
  const v = Math.max(0, Math.round((+done || 0) * 2) / 2);
  const tasks = readTasks_();
  const t = tasks.find(x => x.id === String(id));
  if (!t) fail_('not_found', 'Không tìm thấy task ' + id + '.');
  requireEdit_(me, t);
  if (v === t.done) return { msg: 'Không có thay đổi.' };
  const fromH = t.done, fromS = t.status;
  t.done = v;
  if (t.status === 'todo' && v > 0) t.status = 'doing';
  if (t.status === 'done' && v < t.est) { t.status = 'doing'; t.doneBefore = null; }
  saveTaskRow_(t, me.name, readSettings_());
  log_(me.name, 'Cập nhật giờ', t.id, fromH + ' giờ', v + ' giờ', t.name + (fromS !== t.status ? ' · trạng thái ' + ST_LABEL[fromS] + ' → ' + ST_LABEL[t.status] : ''));
  recomputeStories_();
  autoBurn_(t.sprint, me.name);
  return { msg: t.id + ': đã làm ' + v + ' giờ' };
}

function saveTask_(me, d) {
  const members = readMembers_().map(m => m.name);
  const name = String(d.name || '').trim();
  if (!name) fail_('bad_request', 'Thiếu tên công việc.');
  const tasks = readTasks_();
  const base = {
    name: name.slice(0, 200), sprint: Math.max(1, Math.min(5, +d.sprint || 1)), us: String(d.us || ''),
    type: TYPES.indexOf(d.type) >= 0 ? d.type : 'Lập trình', assignee: members.indexOf(d.assignee) >= 0 ? d.assignee : me.name,
    est: Math.max(0, Math.round((+d.est || 0) * 2) / 2), done: Math.max(0, Math.round((+d.done || 0) * 2) / 2),
    status: ST_LABEL[d.status] ? d.status : 'todo', note: String(d.note || '').slice(0, 500),
  };
  if (!/^US-\d{2}$/.test(base.us)) fail_('bad_request', 'User Story không hợp lệ.');
  const st = readSettings_();
  if (d.id) {
    const t = tasks.find(x => x.id === String(d.id));
    if (!t) fail_('not_found', 'Không tìm thấy task ' + d.id + '.');
    requireEdit_(me, t);
    if (base.assignee !== t.assignee && !me.leader) fail_('forbidden', 'Chỉ nhóm trưởng mới đổi được người phụ trách.');
    const before = JSON.stringify([t.name, t.sprint, t.us, t.type, t.assignee, t.est, t.done, t.status, t.note]);
    if (base.status === 'done' && t.status !== 'done') gateDone_(Object.assign({}, t, { us: base.us }), tasks);
    const n = Object.assign(t, base);
    normalize_(n, t.status === 'done' && base.status === 'done' ? t.doneBefore : undefined);
    saveTaskRow_(n, me.name, st);
    const after = JSON.stringify([n.name, n.sprint, n.us, n.type, n.assignee, n.est, n.done, n.status, n.note]);
    log_(me.name, 'Sửa task', n.id, before, after, n.name);
    recomputeStories_();
    autoBurn_(n.sprint, me.name);
    return { msg: 'Đã lưu ' + n.id };
  }
  const max = tasks.reduce((a, t) => Math.max(a, +String(t.id).replace(/\D/g, '') || 0), 0);
  const id = 'T' + ('00' + (max + 1)).slice(-3);
  const t = Object.assign({ id: id, order: tasks.reduce((a, x) => Math.max(a, x.order), 0) + 1, doneBefore: null }, base);
  if (t.status === 'done') gateDone_(t, tasks.concat([t]));
  normalize_(t);
  saveTaskRow_(t, me.name, st);
  log_(me.name, 'Thêm task', id, '', ST_LABEL[t.status], t.name + ' · ' + t.us + ' · ' + t.assignee + ' · ' + t.est + ' giờ');
  recomputeStories_();
  autoBurn_(t.sprint, me.name);
  return { msg: 'Đã thêm ' + id, id: id };
}
function normalize_(t, keepBefore) {
  if (t.status === 'todo') { t.done = 0; t.doneBefore = null; }
  else if (t.status === 'done') { t.doneBefore = keepBefore !== undefined ? keepBefore : Math.min(t.done, t.est); t.done = t.est; }
  else t.doneBefore = null;
}

function deleteTask_(me, id) {
  if (!me.leader) fail_('forbidden', 'Chỉ nhóm trưởng mới xóa được task.');
  const t = findTask_(id);
  sheet_(SH.TASKS).deleteRow(t._row);
  log_(me.name, 'Xóa task', t.id, ST_LABEL[t.status], '', t.name + ' · ' + t.us + ' · ' + t.assignee);
  recomputeStories_();
  autoBurn_(t.sprint, me.name);
  return { msg: 'Đã xóa ' + t.id };
}

function setAcceptance_(me, us, kind, idx, on) {
  us = String(us || ''); idx = +idx;
  const tasks = readTasks_().filter(t => t.us === us);
  if (!me.leader && !tasks.some(t => t.assignee === me.name)) fail_('forbidden', 'Chỉ nhóm trưởng hoặc người có task trong ' + us + ' mới nghiệm thu được.');
  const label = kind === 'dod' ? 'DoD' : 'Tiêu chí';
  const r = readRows_(SH.ACC).find(x => String(x['Mã US']) === us && x['Loại'] === label && +x['STT'] === idx + 1);
  if (!r) fail_('not_found', 'Không tìm thấy tiêu chí.');
  const val = !!on;
  sheet_(SH.ACC).getRange(r._row, 5, 1, 3).setValues([[val, me.name, nowText_()]]);
  log_(me.name, val ? 'Tích nghiệm thu' : 'Bỏ tích nghiệm thu', us, '', label + ' ' + (idx + 1), String(r['Nội dung']));
  recomputeStories_();
  return { msg: us + ': ' + (val ? 'đã tích' : 'bỏ tích') + ' ' + label.toLowerCase() + ' ' + (idx + 1) };
}

function addIssue_(me, d) {
  const title = String(d.title || '').trim();
  if (!title) fail_('bad_request', 'Hãy mô tả lỗi.');
  const issues = readIssues_();
  const max = issues.reduce((a, i) => Math.max(a, +String(i.code).replace(/\D/g, '') || 0), 0);
  const code = 'ISS-' + ('0' + (max + 1)).slice(-2);
  const members = readMembers_().map(m => m.name);
  const sev = ['Cao', 'Trung bình', 'Thấp'].indexOf(d.severity) >= 0 ? d.severity : 'Trung bình';
  appendRow_(SH.ISSUES, COLS.ISSUES, {
    'Mã': code, 'Vấn đề': title.slice(0, 200), 'User Story': String(d.us || ''), 'Sprint': +d.sprint || '', 'Mức độ': sev,
    'Trạng thái': 'Đang mở', 'Người xử lý': members.indexOf(d.owner) >= 0 ? d.owner : me.name, 'Người báo': me.name,
    'Ngày báo': Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), 'Ngày đóng': '', 'Hướng xử lý': String(d.fix || '').slice(0, 300),
  });
  log_(me.name, 'Ghi nhận lỗi', code, '', 'Đang mở', title + ' · ' + d.us + ' · ' + sev);
  recomputeStories_();
  return { msg: 'Đã ghi nhận ' + code };
}

function toggleIssue_(me, code) {
  const i = readIssues_().find(x => x.code === String(code));
  if (!i) fail_('not_found', 'Không tìm thấy lỗi ' + code + '.');
  if (!me.leader && me.name !== i.owner && me.name !== i.reporter) fail_('forbidden', 'Chỉ người xử lý, người báo hoặc nhóm trưởng mới đóng/mở lỗi.');
  const closing = i.status !== 'closed';
  const c = COLS.ISSUES.indexOf('Trạng thái') + 1;
  sheet_(SH.ISSUES).getRange(i._row, c).setValue(closing ? 'Đã đóng' : 'Đang mở');
  sheet_(SH.ISSUES).getRange(i._row, COLS.ISSUES.indexOf('Ngày đóng') + 1).setValue(closing ? Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd') : '');
  log_(me.name, closing ? 'Đóng lỗi' : 'Mở lại lỗi', i.code, closing ? 'Đang mở' : 'Đã đóng', closing ? 'Đã đóng' : 'Đang mở', i.title);
  recomputeStories_();
  return { msg: (closing ? 'Đã đóng ' : 'Đã mở lại ') + i.code };
}

function setSettings_(me, d) {
  if (!me.leader) fail_('forbidden', 'Chỉ nhóm trưởng mới đổi được lịch dự án.');
  const old = readSettings_();
  const act = Math.max(1, Math.min(5, parseInt(d.activeSprint, 10) || old.activeSprint));
  const start = /^\d{4}-\d{2}-\d{2}$/.test(d.projectStart || '') ? d.projectStart : old.projectStart;
  writeSetting_('activeSprint', act);
  writeSetting_('projectStart', start);
  // cập nhật cột Hạn của mọi task theo lịch mới
  const st = { activeSprint: act, projectStart: start };
  const sh = sheet_(SH.TASKS), tasks = readTasks_();
  const c = COLS.TASKS.indexOf('Hạn') + 1;
  tasks.forEach(t => sh.getRange(t._row, c).setValue(utcText_(sprintEnd_(t.sprint, st))));
  log_(me.name, 'Đổi lịch dự án', '', 'Sprint ' + old.activeSprint + ', bắt đầu ' + old.projectStart, 'Sprint ' + act + ', bắt đầu ' + start, '');
  recomputeStories_();
  return { msg: 'Đã lưu lịch dự án' };
}

function recordBurndown_(me, sprint, day) {
  if (!me.leader) fail_('forbidden', 'Chỉ nhóm trưởng mới ghi bù số liệu Burndown.');
  if (!(sprint >= 1 && sprint <= 5 && day >= 1 && day <= 14)) fail_('bad_request', 'Sprint 1–5, ngày 1–14.');
  const live = readTasks_().filter(t => t.sprint === sprint).reduce((a, t) => a + remain_(t), 0);
  upsertBurn_(sprint, day, live, me.name, readSettings_());
  log_(me.name, 'Ghi Burndown', 'Sprint ' + sprint, '', live + ' giờ', 'Ngày ' + day);
  return { msg: 'Đã ghi ngày ' + day + ': ' + live + ' giờ' };
}
function deleteBurndown_(me, sprint, day) {
  if (!me.leader) fail_('forbidden', 'Chỉ nhóm trưởng mới xóa số liệu Burndown.');
  const r = readRows_(SH.BURN).find(x => +x['Sprint'] === sprint && +x['Ngày thứ'] === day);
  if (!r) return { msg: 'Không có số liệu ngày ' + day };
  sheet_(SH.BURN).deleteRow(r._row);
  log_(me.name, 'Xóa Burndown', 'Sprint ' + sprint, r['Giờ còn lại'] + ' giờ', '', 'Ngày ' + day);
  return { msg: 'Đã xóa số liệu ngày ' + day };
}

/** Trigger chạy mỗi tối: ghi số giờ còn lại của Sprint đang chạy. */
function ghiBurndownHangNgay() {
  const st = readSettings_();
  autoBurn_(st.activeSprint, 'Tự động (hằng ngày)');
}

/* =========================================================
 *  Trợ lý AI (Gemini, tùy chọn) – khóa API lưu trong Script Properties, không lộ ra trang web
 * ========================================================= */
function ai_(me, req) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) fail_('ai_off', 'Trợ lý AI chưa được bật. Nhóm trưởng thêm GEMINI_API_KEY trong Script Properties.');
  const cache = CacheService.getScriptCache();
  const rk = 'ai_' + key_(me.name);
  const n = +(cache.get(rk) || 0);
  if (n >= 20) fail_('rate_limited', 'Bạn đã dùng AI 20 lần trong 10 phút. Đợi một lúc rồi thử lại.');
  cache.put(rk, String(n + 1), 600);
  const ctx = String(req.context || '').slice(0, 40000);
  const mode = req.mode;
  let system, contents, wantJson = false;
  if (mode === 'summary') {
    system = 'Bạn là Scrum Master của Nhóm 1. Viết bằng tiếng Việt, văn bản thuần, không markdown, gạch đầu dòng bằng "- ". Chỉ dùng số liệu có trong dữ liệu.';
    contents = [{ role: 'user', parts: [{ text: String(req.prompt || '').slice(0, 2000) + '\n\nDỮ LIỆU DỰ ÁN:\n' + ctx }] }];
  } else if (mode === 'chat') {
    system = 'Bạn là trợ lý quản lý dự án Scrum của Nhóm 1 (đề tài: Hệ thống quản lý và học tiếng Anh trực tuyến). Trả lời bằng tiếng Việt, ngắn gọn, cụ thể, CHỈ dựa trên dữ liệu dự án dưới đây; không có thì nói không có. Văn bản thuần, không markdown.\n\nDỮ LIỆU DỰ ÁN:\n' + ctx;
    contents = (req.messages || []).slice(-12).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content || '').slice(0, 4000) }] }));
    if (!contents.length) fail_('bad_request', 'Chưa có câu hỏi.');
  } else if (mode === 'suggest') {
    system = 'Bạn là Scrum Master giúp nhóm sinh viên chia User Story thành task. Chỉ trả về JSON.';
    contents = [{ role: 'user', parts: [{ text: String(req.prompt || '').slice(0, 12000) }] }];
    wantJson = true;
  } else fail_('bad_request', 'Chế độ AI không hợp lệ.');
  const model = props.getProperty('GEMINI_MODEL') || 'gemini-2.5-flash';
  const body = { systemInstruction: { parts: [{ text: system }] }, contents: contents, generationConfig: { temperature: 0.4 } };
  if (wantJson) body.generationConfig.responseMimeType = 'application/json';
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true,
    headers: { 'x-goog-api-key': key },
  });
  const code = res.getResponseCode();
  if (code === 429) fail_('rate_limited', 'Gemini đang giới hạn lượt dùng. Thử lại sau ít phút.');
  if (code >= 400) fail_('ai_error', 'Gemini báo lỗi ' + code + '. Kiểm tra GEMINI_API_KEY / GEMINI_MODEL.');
  const out = JSON.parse(res.getContentText());
  const text = (((out.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
  if (!text) fail_('empty', 'AI chưa trả lời được, thử hỏi ngắn gọn hơn.');
  log_(me.name, 'Dùng trợ lý AI', '', '', '', mode);
  if (wantJson) {
    try { return { result: JSON.parse(text) }; } catch (e) { fail_('invalid_json', 'Gợi ý trả về chưa đúng định dạng, bấm thử lại.'); }
  }
  return { text: text };
}

/* =========================================================
 *  Menu trong Google Sheets (cho nhóm trưởng)
 * ========================================================= */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Scrum Board')
    .addItem('Đặt / đổi PIN cho một thành viên', 'menuSetPin')
    .addItem('Ghi Burndown hôm nay', 'ghiBurndownHangNgay')
    .addItem('Cập nhật cột trạng thái User Story', 'capNhatTrangThaiStory')
    .addItem('Dựng lại sheet Tổng hợp', 'dungLaiTongHop')
    .addToUi();
}
function capNhatTrangThaiStory() { recomputeStories_(); }
function menuSetPin() {
  const ui = SpreadsheetApp.getUi();
  const names = readMembers_().map(m => m.name);
  const r1 = ui.prompt('Đặt PIN', 'Nhập đúng tên thành viên:\n' + names.join('\n'), ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const name = r1.getResponseText().trim();
  if (names.indexOf(name) < 0) { ui.alert('Không có thành viên "' + name + '".'); return; }
  const r2 = ui.prompt('Đặt PIN cho ' + name, 'Nhập PIN mới (4–8 chữ số):', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const pin = r2.getResponseText().trim();
  if (!/^\d{4,8}$/.test(pin)) { ui.alert('PIN phải gồm 4–8 chữ số.'); return; }
  PropertiesService.getScriptProperties().setProperty('PIN_' + key_(name), hash_(pin));
  CacheService.getScriptCache().remove('fail_' + key_(name));
  ui.alert('Đã đặt PIN cho ' + name + '.');
}

/* =========================================================
 *  setup(): dựng các sheet, nạp dữ liệu ban đầu, tạo PIN, cài trigger.
 *  An toàn khi chạy lại: chỉ tạo sheet còn thiếu, không xóa dữ liệu đã có.
 * ========================================================= */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', ss.getId());
  if (!props.getProperty('PIN_SALT')) props.setProperty('PIN_SALT', Utilities.getUuid());
  const S = SEED;
  const make = (name, cols, rows, widths, textCols) => {
    let sh = ss.getSheetByName(name);
    const fresh = !sh;
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      // Cột ngày/giờ để dạng văn bản, tránh Sheets tự đổi định dạng theo ngôn ngữ máy
      (textCols || []).forEach(c => { const i = cols.indexOf(c); if (i >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#14213D').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
      if (rows.length) sh.getRange(2, 1, rows.length, cols.length).setValues(rows);
      (widths || []).forEach((w, i) => { if (w) sh.setColumnWidth(i + 1, w); });
    }
    return { sh: sh, fresh: fresh };
  };
  const st = S.settings;
  make(SH.SETTINGS, COLS.SETTINGS, [
    ['activeSprint', st.activeSprint, 'Sprint đang chạy (1–5). Đổi trên web bằng nút Lịch dự án.'],
    ['projectStart', st.projectStart, 'Ngày bắt đầu dự án (yyyy-mm-dd). Mỗi Sprint 14 ngày.'],
    ['projectName', S.projectName, 'Tên đề tài'],
  ], [140, 160, 420], ['Giá trị']);
  make(SH.MEMBERS, COLS.MEMBERS, S.members.map(m => [m.name, m.role, m.email || '']), [200, 140, 240]);
  const stObj = { activeSprint: st.activeSprint, projectStart: st.projectStart };
  make(SH.TASKS, COLS.TASKS, S.tasks.map(t => {
    const h = t.status === 'done' ? t.est : t.status === 'todo' ? 0 : Math.min(t.done, t.est);
    return [t.id, t.sprint, t.us, t.name, t.type, t.assignee, t.est, t.done, ST_LABEL[t.status], t.est ? Math.round(h / t.est * 100) / 100 : 0, h,
      utcText_(sprintEnd_(t.sprint, stObj)), t.note, t.order, nowText_(), 'Nhập từ trang cũ', ''];
  }), [60, 60, 80, 280, 90, 160, 90, 90, 100, 100, 110, 100, 220, 70, 150, 140, 110], ['Hạn', 'Cập nhật lúc']);
  make(SH.STORIES, COLS.STORIES, S.stories.map(s => [s.id, s.sprint, s.theme, s.epic, s.title, s.story, s.prio, s.sp, s.eff, s.ac, s.dep, s.lead, 0, '', '']),
    [70, 60, 160, 160, 220, 320, 80, 80, 80, 360, 120, 140, 90, 120, 90]);
  const accRows = [];
  S.stories.forEach(s => {
    String(s.ac || '').split('\n').map(l => l.replace(/^\d+\.\s*/, '').trim()).filter(Boolean)
      .forEach((txt, i) => accRows.push([s.id, 'Tiêu chí', i + 1, txt, false, '', '']));
    DOD.forEach((txt, i) => accRows.push([s.id, 'DoD', i + 1, txt, false, '', '']));
  });
  const acc = make(SH.ACC, COLS.ACC, accRows, [70, 80, 50, 420, 60, 160, 150], ['Lúc']);
  if (acc.fresh) {
    acc.sh.getRange(2, 5, accRows.length, 1).insertCheckboxes();
    Object.keys(S.acceptance || {}).forEach(us => {
      const a = S.acceptance[us];
      accRows.forEach((r, i) => {
        const on = r[1] === 'DoD' ? a.dod && a.dod[r[2] - 1] : a.ac && a.ac[r[2] - 1];
        if (on) acc.sh.getRange(i + 2, 5, 1, 3).setValues([[true, a.by || '', a.at || '']]);
      });
    });
  }
  make(SH.ISSUES, COLS.ISSUES, S.issues.map(i => [i.code, i.title, i.us, i.sprint, i.severity, i.status === 'closed' ? 'Đã đóng' : 'Đang mở', i.owner, i.reporter, i.reported, i.resolved, i.fix]),
    [70, 260, 80, 60, 90, 90, 150, 150, 100, 100, 280], ['Ngày báo', 'Ngày đóng']);
  make(SH.RISKS, COLS.RISKS, S.risks, [60, 220, 280, 90, 90, 260, 150, 100]);
  const burnRows = [];
  Object.keys(S.burndown || {}).forEach(sp => {
    const total = S.tasks.filter(t => t.sprint === +sp).reduce((a, t) => a + t.est, 0);
    Object.keys(S.burndown[sp]).map(Number).sort((a, b) => a - b).forEach(d => burnRows.push([+sp, d,
      utcText_(new Date(sprintStart_(+sp, stObj).getTime() + (d - 1) * 864e5)), S.burndown[sp][d], Math.round(total * (14 - d) / 13 * 10) / 10, 'Nhập từ trang cũ', '']));
  });
  make(SH.BURN, COLS.BURN, burnRows, [60, 70, 100, 100, 90, 150, 140], ['Ngày', 'Ghi lúc']);
  make(SH.LOG, COLS.LOG, [[nowText_(), Session.getActiveUser().getEmail() || 'Chủ sheet', 'Khởi tạo', '', '', '', 'Chuyển dữ liệu từ trang Scrum Board trên claude.ai sang Google Sheets']],
    [150, 160, 140, 70, 160, 160, 360], ['Thời gian']);
  buildSummary_(ss);
  // Xóa "Sheet1"/"Trang tính1" trống mặc định
  ss.getSheets().forEach(sh => {
    if (Object.keys(SH).map(k => SH[k]).indexOf(sh.getName()) < 0 && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });
  // PIN ngẫu nhiên cho thành viên chưa có PIN
  const lines = [];
  readMembers_().forEach(m => {
    const k = 'PIN_' + key_(m.name);
    if (!props.getProperty(k)) {
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      props.setProperty(k, hash_(pin));
      lines.push(m.name + ' (' + m.role + '): ' + pin);
    }
  });
  // Trigger ghi Burndown lúc 23h mỗi ngày
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'ghiBurndownHangNgay')) {
    ScriptApp.newTrigger('ghiBurndownHangNgay').timeBased().atHour(23).everyDays(1).inTimezone(TZ).create();
  }
  recomputeStories_();
  console.log('Đã dựng xong Google Sheet.');
  console.log(lines.length ? 'PIN MỚI (gửi riêng từng người, PIN không lưu trong sheet):\n' + lines.join('\n') : 'Mọi thành viên đã có PIN.');
}

/* Menu: dựng lại sheet Tổng hợp (dùng khi sheet bị lỗi công thức hoặc lỡ tay sửa) */
function dungLaiTongHop() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SH.SUMMARY);
  if (sh) sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clear();
  buildSummary_(ss, true);
  console.log('Đã dựng lại sheet Tổng hợp.');
}

function formulaSep_(sh) {
  const c = sh.getRange(1, 10);
  c.setFormula('=SUM(1,2)');
  SpreadsheetApp.flush();
  const ok = c.getValue() === 3;
  c.clearContent();
  return ok ? ',' : ';';
}

function buildSummary_(ss, force) {
  let sh = ss.getSheetByName(SH.SUMMARY);
  if (sh && sh.getLastRow() > 0 && !force) return;
  if (!sh) sh = ss.insertSheet(SH.SUMMARY, 0);
  const L = c => String.fromCharCode(65 + COLS.TASKS.indexOf(c));
  const sp = L('Sprint'), stt = L('Trạng thái'), est = L('Giờ ước tính'), dh = L('Giờ tính tiến độ'), who = L('Người phụ trách');
  const T = "'" + SH.TASKS + "'!";
  const rows = [['TỔNG HỢP THEO SPRINT (tự tính từ sheet Tasks)', '', '', '', '', '', '', ''],
    ['Sprint', 'Bắt đầu', 'Kết thúc', 'Số task', 'Task xong', 'Giờ ước tính', 'Giờ đã tính', '% hoàn thành']];
  for (let n = 1; n <= 5; n++) {
    const r = rows.length + 1;
    rows.push([n, "=IF(ISNUMBER('" + SH.SETTINGS + "'!$B$3),'" + SH.SETTINGS + "'!$B$3,DATEVALUE('" + SH.SETTINGS + "'!$B$3))+(A" + r + '-1)*14', '=B' + r + '+13',
      '=COUNTIF(' + T + sp + ':' + sp + ',A' + r + ')', '=COUNTIFS(' + T + sp + ':' + sp + ',A' + r + ',' + T + stt + ':' + stt + ',"Hoàn thành")',
      '=SUMIF(' + T + sp + ':' + sp + ',A' + r + ',' + T + est + ':' + est + ')', '=SUMIF(' + T + sp + ':' + sp + ',A' + r + ',' + T + dh + ':' + dh + ')',
      '=IFERROR(G' + r + '/F' + r + ',0)']);
  }
  const tr = rows.length + 1;
  rows.push(['Tổng', '', '', '=SUM(D3:D7)', '=SUM(E3:E7)', '=SUM(F3:F7)', '=SUM(G3:G7)', '=IFERROR(G' + tr + '/F' + tr + ',0)']);
  rows.push(['', '', '', '', '', '', '', '']);
  rows.push(['THEO THÀNH VIÊN', '', '', '', '', '', '', '']);
  rows.push(['Thành viên', 'Vai trò', '', 'Số task', 'Task xong', 'Giờ ước tính', 'Giờ đã tính', '% hoàn thành']);
  readMembers_().forEach(m => {
    const r = rows.length + 1;
    rows.push([m.name, m.role, '', '=COUNTIF(' + T + who + ':' + who + ',A' + r + ')',
      '=COUNTIFS(' + T + who + ':' + who + ',A' + r + ',' + T + stt + ':' + stt + ',"Hoàn thành")',
      '=SUMIF(' + T + who + ':' + who + ',A' + r + ',' + T + est + ':' + est + ')', '=SUMIF(' + T + who + ':' + who + ',A' + r + ',' + T + dh + ':' + dh + ')',
      '=IFERROR(G' + r + '/F' + r + ',0)']);
  });
  // Sheets tiếng Việt ngăn cách đối số bằng dấu ; còn tiếng Anh dùng dấu , nên thử trước để biết dùng dấu nào
  const sep = formulaSep_(sh);
  sh.getRange(1, 1, rows.length, 8).setValues(rows.map(row => row.map(x => typeof x === 'string' && x[0] === '=' ? '' : x)));
  rows.forEach((row, i) => row.forEach((x, j) => { if (typeof x === 'string' && x[0] === '=') sh.getRange(i + 1, j + 1).setFormula(sep === ',' ? x : x.replace(/,/g, ';')); }));
  sh.getRange('A1').setFontWeight('bold').setFontSize(13);
  sh.getRange('A10').setFontWeight('bold').setFontSize(13);
  [2, 11].forEach(r => sh.getRange(r, 1, 1, 8).setFontWeight('bold').setBackground('#14213D').setFontColor('#FFFFFF'));
  sh.getRange('B3:C7').setNumberFormat('dd/mm/yyyy');
  sh.getRange('H3:H8').setNumberFormat('0%');
  sh.getRange(12, 8, Math.max(1, rows.length - 11), 1).setNumberFormat('0%');
  sh.getRange('A8:H8').setFontWeight('bold');
  sh.setColumnWidth(1, 200);
}
