const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { makeEnv } = require('./gas-mock');

const env = makeEnv();
env.api.setup();
const PIN = {};
env.logs.find(l => l.includes('PIN MỚI')).split('\n').slice(1).forEach(l => { const m = l.match(/^(.+?) \(.+\): (\d{4})$/); PIN[m[1]] = m[2]; });
let posts = 0;
const WEB = path.join(__dirname, '..');
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api')) {
    if (req.method === 'POST') {
      let b = ''; req.on('data', c => b += c); req.on('end', () => { posts++; const out = env.api.doPost({ postData: { contents: b } }).content; res.setHeader('content-type', 'application/json'); res.end(out); });
    } else { res.setHeader('content-type', 'application/json'); res.end(env.api.doGet({}).content); }
    return;
  }
  const f = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  if (f === '/config.js') { res.setHeader('content-type', 'text/javascript'); res.end("window.SCRUM_CONFIG={API_URL:'/api',SHEET_URL:'https://docs.google.com/spreadsheets/d/x'};"); return; }
  try { const data = fs.readFileSync(path.join(WEB, f)); res.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript'); res.end(data); }
  catch (e) { res.statusCode = 404; res.end(); }
});

(async () => {
  await new Promise(r => server.listen(8765, r));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1360, height: 950 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const step = async (name, fn) => { await fn(); console.log('✓', name); };
  await p.goto('http://localhost:8765/');
  await p.waitForSelector('.kpi');

  await step('trang tải dữ liệu từ Sheets, hiện thông báo chỉ đọc', async () => {
    const note = await p.textContent('#status-note');
    if (!note.includes('chỉ đọc')) throw new Error(note);
    await p.screenshot({ path: __dirname + '/shot_overview.png' });
  });
  await step('chưa đăng nhập: đổi trạng thái thì mở hộp đăng nhập', async () => {
    await p.click('[data-tab="tasks"]');
    await p.selectOption('select[data-status="T024"]', 'done');
    await p.waitForSelector('#lgPin');
  });
  await step('sai PIN báo lỗi trong hộp', async () => {
    await p.selectOption('#lgName', 'Nguyễn Thế Vinh');
    await p.fill('#lgPin', '0000'); await p.click('#lgGo');
    await p.waitForFunction(() => document.querySelector('#lgErr').textContent.includes('Sai PIN'));
  });
  await step('đúng PIN thì đăng nhập, thao tác đang chờ chạy tiếp', async () => {
    await p.fill('#lgPin', PIN['Nguyễn Thế Vinh']); await p.click('#lgGo');
    await p.waitForFunction(() => document.querySelector('#btnLogin').textContent.includes('Nguyễn Thế Vinh'));
    // T024 là task cuối của US-09 (T023 đã xong) => phải mở hộp nghiệm thu
    await p.waitForSelector('#accBox');
    if (!(await p.isDisabled('#accOk'))) throw new Error('nút xác nhận phải khóa khi chưa tích');
  });
  await step('tích đủ tiêu chí rồi xác nhận: Sheets ghi Hoàn thành', async () => {
    const n = await p.locator('#accBox input[type=checkbox]').count();
    for (let i = 0; i < n; i++) { await p.locator('#accBox input[type=checkbox]').nth(i).check(); await p.waitForTimeout(80); }
    await p.waitForFunction(() => !document.querySelector('#accOk').disabled);
    await p.screenshot({ path: __dirname + '/shot_acceptance.png' });
    await p.click('#accOk');
    await p.waitForFunction(() => { const s = document.querySelector('select[data-status="T024"]'); return s && s.value === 'done'; });
    const row = env.sheets.find(s => s.name === 'Tasks').data.find(r => r[0] === 'T024');
    if (row[8] !== 'Hoàn thành' || row[15] !== 'Nguyễn Thế Vinh') throw new Error(JSON.stringify(row));
    const acc = env.sheets.find(s => s.name === 'Nghiệm thu').data.filter(r => r[0] === 'US-09');
    if (!acc.every(r => r[4] === true && r[5] === 'Nguyễn Thế Vinh')) throw new Error('nghiệm thu chưa lưu');
  });
  await step('task của người khác bị khóa (select disabled)', async () => {
    if (!(await p.isDisabled('select[data-status="T021"]'))) throw new Error('T021 của Tùng phải bị khóa với Vinh');
    if (await p.isDisabled('select[data-status="T028"]')) throw new Error('T028 của Vinh phải sửa được');
  });
  await step('nhập giờ cho task của mình', async () => {
    await p.fill('input[data-hours="T028"]', '2'); await p.press('input[data-hours="T028"]', 'Tab');
    await p.waitForFunction(() => document.querySelector('input[data-hours="T028"]').value === '2' && document.querySelector('#syncNote').textContent.includes('Đồng bộ'));
    const row = env.sheets.find(s => s.name === 'Tasks').data.find(r => r[0] === 'T028');
    if (row[7] !== 2) throw new Error(JSON.stringify(row));
  });
  await step('Sprint Board: thẻ người khác mờ, không kéo được', async () => {
    await p.click('[data-tab="board"]');
    await p.click('#bSeg button[data-n="2"]');
    const locked = await p.getAttribute('.tcard[data-id="T021"]', 'draggable');
    const mine = await p.getAttribute('.tcard[data-id="T020"]', 'draggable');
    if (locked !== 'false' || mine !== 'true') throw new Error(locked + ' ' + mine);
    await p.screenshot({ path: __dirname + '/shot_board.png' });
  });
  await step('ghi lỗi mới, hiện trong tab Rủi ro & lỗi', async () => {
    await p.click('[data-tab="issues"]'); await p.click('#iAdd');
    await p.fill('#iT', 'Phân trang lỗi trang cuối'); await p.selectOption('#iUs', 'US-09'); await p.click('#iSave');
    await p.waitForFunction(() => document.querySelector('#p-issues').textContent.includes('ISS-03'));
  });
  await step('Nhật ký hiện thao tác vừa làm, lọc theo người', async () => {
    await p.click('[data-tab="log"]');
    await p.selectOption('#lgWho', 'Nguyễn Thế Vinh');
    const t = await p.textContent('#p-log');
    for (const w of ['Đổi trạng thái', 'Tích nghiệm thu', 'Cập nhật giờ', 'Ghi nhận lỗi', 'T024']) if (!t.includes(w)) throw new Error('thiếu ' + w);
    await p.screenshot({ path: __dirname + '/shot_log.png' });
  });
  await step('thành viên không đổi được lịch dự án', async () => {
    await p.click('#btnProject');
    if (!(await p.isDisabled('#sSave'))) throw new Error('nút lưu lịch phải khóa');
    await p.click('[data-close]');
  });
  await step('nhóm trưởng: đăng xuất, đăng nhập Tùng, đổi lịch', async () => {
    await p.click('#btnLogin');
    await p.click('#btnLogin'); await p.selectOption('#lgName', 'Nguyễn Văn Tùng'); await p.fill('#lgPin', PIN['Nguyễn Văn Tùng']); await p.click('#lgGo');
    await p.waitForFunction(() => document.querySelector('#btnLogin').textContent.includes('Nhóm trưởng'));
    await p.click('#btnProject'); await p.selectOption('#sAct', '2'); await p.click('#sSave');
    await p.waitForFunction(() => !document.querySelector('#mdl'));
    const set = env.sheets.find(s => s.name === 'Cài đặt').data;
    if (String(set[1][1]) !== '2') throw new Error(JSON.stringify(set));
  });
  await step('Burndown, Tổng quan vẽ được với dữ liệu Sheets', async () => {
    await p.click('[data-tab="overview"]');
    await p.waitForSelector('.bd-svg');
    await p.screenshot({ path: __dirname + '/shot_overview2.png', fullPage: false });
  });
  await step('AI tắt khi chưa có khóa Gemini', async () => {
    await p.click('[data-tab="ai"]');
    const t = await p.textContent('#p-ai');
    if (!t.includes('GEMINI_API_KEY')) throw new Error(t.slice(0, 200));
  });
  await step('Xuất CSV tải được file', async () => {
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btnExport')]);
    const f = await dl.path(); const c = fs.readFileSync(f, 'utf8');
    if (!c.includes('T024') || c.charCodeAt(0) !== 0xfeff) throw new Error('csv');
  });
  await step('mở lại trang vẫn nhớ đăng nhập', async () => {
    await p.reload(); await p.waitForFunction(() => document.querySelector('#syncNote').textContent.includes('Đồng bộ'));
    await p.waitForFunction(() => document.querySelector('#btnLogin').textContent.includes('Tùng'));
  });
  if (errs.length) throw new Error('Lỗi JS: ' + errs.join(' | '));
  console.log(`\nTất cả bước đạt. ${posts} lần ghi qua API.`);
  await b.close(); server.close();
})().catch(e => { console.error('✗', e.message); process.exit(1); });
