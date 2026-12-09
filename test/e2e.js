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
const WEB = fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..') : path.join(__dirname, '..', 'web');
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
  await step('chưa đăng nhập: gửi duyệt thì mở hộp đăng nhập; không có lựa chọn Hoàn thành', async () => {
    await p.click('[data-tab="tasks"]');
    const opts = await p.$$eval('select[data-status="T024"] option', os => os.map(o => o.value));
    if (opts.includes('done')) throw new Error('không được có lựa chọn Hoàn thành: ' + opts);
    await p.selectOption('select[data-status="T024"]', 'review');
    await p.waitForSelector('#lgPin');
  });
  await step('sai PIN báo lỗi trong hộp', async () => {
    await p.selectOption('#lgName', 'Nguyễn Thế Vinh');
    await p.fill('#lgPin', '0000'); await p.click('#lgGo');
    await p.waitForFunction(() => document.querySelector('#lgErr').textContent.includes('Sai PIN'));
  });
  await step('đúng PIN → mở hộp Gửi duyệt (nộp minh chứng)', async () => {
    await p.fill('#lgPin', PIN['Nguyễn Thế Vinh']); await p.click('#lgGo');
    await p.waitForFunction(() => document.querySelector('#btnLogin').textContent.includes('Nguyễn Thế Vinh'));
    await p.waitForSelector('#evBox');
  });
  await step('minh chứng sai (file không có trên GitHub) bị từ chối, hộp vẫn mở', async () => {
    await p.click('#evAddCode');
    await p.fill('[data-ev="0:link"]', 'https://docs.google.com/document/d/bien-ban-test');
    await p.fill('[data-ev="0:desc"]', 'Biên bản kiểm thử US-09');
    await p.fill('[data-ev="1:path"]', 'server/tests/khong-co.test.ts');
    await p.click('#evSend');
    await p.waitForFunction(() => [...document.querySelectorAll('.toast, [role=status], [role=alert]')].some(x => x.textContent.includes('Không có file')) || document.body.textContent.includes('Không có file'));
    if (!(await p.$('#evBox'))) throw new Error('hộp gửi duyệt phải còn mở');
  });
  await step('minh chứng đúng → Chờ duyệt, Sheets ghi minh chứng', async () => {
    await p.fill('[data-ev="1:path"]', 'server/tests/category.test.ts');
    await p.screenshot({ path: __dirname + '/shot_submit.png' });
    await p.click('#evSend');
    await p.waitForFunction(() => !document.querySelector('#evBox'));
    await p.waitForFunction(() => { const s = document.querySelector('select[data-status="T024"]'); return s && s.value === 'review'; });
    const row = env.sheets.find(s => s.name === 'Tasks').data.find(r => r[0] === 'T024');
    if (row[8] !== 'Chờ duyệt' || !String(row[17]).includes('category.test.ts')) throw new Error(JSON.stringify(row));
  });
  await step('người làm không tự duyệt được (tab Duyệt chỉ có nút Xem)', async () => {
    await p.click('[data-tab="review"]');
    const btn = await p.textContent('[data-rv="T024"]');
    if (btn.trim() !== 'Xem') throw new Error(btn);
    await p.click('[data-rv="T024"]');
    if (await p.$('#rvOk')) throw new Error('không được có nút Duyệt');
    await p.click('[data-close]');
    await p.click('[data-tab="tasks"]');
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
    for (const w of ['Gửi duyệt', 'Cập nhật giờ', 'Ghi nhận lỗi', 'T024']) if (!t.includes(w)) throw new Error('thiếu ' + w);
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
  await step('thành viên khác (Tùng) duyệt T024: task cuối story → tích nghiệm thu → Hoàn thành', async () => {
    await p.click('[data-tab="review"]');
    await p.waitForSelector('[data-rv="T024"]');
    if ((await p.textContent('#rvCnt')).trim() !== '1') throw new Error('badge chờ duyệt');
    await p.click('[data-rv="T024"]');
    await p.waitForSelector('#rvOk');
    await p.screenshot({ path: __dirname + '/shot_review.png' });
    await p.click('#rvOk');
    await p.waitForSelector('#accBox');
    const n = await p.locator('#accBox input[type=checkbox]').count();
    for (let i = 0; i < n; i++) { await p.locator('#accBox input[type=checkbox]').nth(i).check(); await p.waitForTimeout(80); }
    await p.waitForFunction(() => !document.querySelector('#accOk').disabled);
    await p.click('#accOk');
    await p.waitForFunction(() => document.querySelector('#p-review').textContent.includes('Không có task nào đang chờ duyệt'));
    const row = env.sheets.find(s => s.name === 'Tasks').data.find(r => r[0] === 'T024');
    if (row[8] !== 'Hoàn thành' || row[18] !== 'Nguyễn Văn Tùng') throw new Error(JSON.stringify(row));
    const acc = env.sheets.find(s => s.name === 'Nghiệm thu').data.filter(r => r[0] === 'US-09');
    if (!acc.every(r => r[4] === true && r[5] === 'Nguyễn Văn Tùng')) throw new Error('nghiệm thu chưa lưu');
    await p.screenshot({ path: __dirname + '/shot_review_done.png' });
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
