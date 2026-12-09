// Giả lập tối thiểu môi trường Google Apps Script để chạy Code.gs + Seed.gs trong Node.
const crypto = require('crypto');
const vm = require('vm');
const fs = require('fs');

function makeEnv(opts = {}) {
  const logs = [];
  const props = {};
  const cache = {};
  const sheets = [];
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const VNDT = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/;
  function makeSheet(name) {
    const sh = {
      name, data: [], fmt: {}, frozen: 0, merges: [],
      getName: () => sh.name,
      setName: n => { sh.name = n; },
      setTabColor: () => {},
      cell(r, c) { const row = sh.data[r - 1] || []; const v = row[c - 1]; return v === undefined ? '' : v; },
      insertRowsAfter(r, k) {
        sh.data.splice(r, 0, ...Array.from({ length: k }, () => []));
        sh.merges.forEach(m => { if (m[0] > r) m[0] += k; else if (m[0] + m[2] - 1 > r) m[2] += k; });
      },
      deleteRows(r, k) {
        sh.data.splice(r - 1, k);
        sh.merges = sh.merges.filter(m => !(m[0] >= r && m[0] + m[2] - 1 <= r + k - 1));
        sh.merges.forEach(m => {
          const a = m[0], b = m[0] + m[2] - 1, d0 = r, d1 = r + k - 1;
          if (a > d1) m[0] -= k; else if (b >= d0) m[2] -= Math.min(b, d1) - Math.max(a, d0) + 1;
        });
      },
      getLastRow: () => sh.data.length,
      getLastColumn: () => sh.data.reduce((a, r) => Math.max(a, r.length), 0),
      getMaxRows: () => 1000,
      getMaxColumns: () => 26,
      setFrozenRows: n => { sh.frozen = n; },
      setColumnWidth: () => {},
      width: () => sh.data.reduce((a, r) => Math.max(a, r.length), 0),
      conv(c, v) {
        // Sheets tự đổi chuỗi ngày/giờ thành Date nếu cột không để dạng văn bản
        if (typeof v === 'string' && sh.fmt[c] !== '@' && (ISO.test(v) || VNDT.test(v))) {
          if (ISO.test(v)) { const [y, m, d] = v.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d) - 7 * 3600e3); }
          const [dd, mm, yy, hh, mi, ss] = v.match(/\d+/g).map(Number); return new Date(Date.UTC(yy, mm - 1, dd, hh - 7, mi, ss));
        }
        return v;
      },
      set(r, c, v) { while (sh.data.length < r) sh.data.push([]); const row = sh.data[r - 1]; while (row.length < c) row.push(''); row[c - 1] = sh.conv(c, v); },
      getDataRange: () => ({ getValues: () => { const w = sh.width(); return sh.data.map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; }); } }),
      getRange(a, b, c, d) {
        let r0 = a, c0 = b, nr = c || 1, nc = d || 1;
        if (typeof a === 'string') {
          const m = a.match(/^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/);
          const col = s => s.split('').reduce((x, ch) => x * 26 + ch.charCodeAt(0) - 64, 0);
          c0 = col(m[1]); r0 = m[2] ? +m[2] : 1; const c1 = m[3] ? col(m[3]) : c0; const r1 = m[4] ? +m[4] : (m[2] ? r0 : 1000);
          nr = r1 - r0 + 1; nc = c1 - c0 + 1;
        }
        const rg = {
          // Như Sheets bản tiếng Việt: công thức ghi bằng setValues bị đọc theo ngôn ngữ trang tính (dấu ;) nên dấu , gây #ERROR!
          setValues(v) { v.forEach((row, i) => row.forEach((x, j) => sh.set(r0 + i, c0 + j, typeof x === 'string' && x[0] === '=' && x.includes(',') ? '#ERROR!' : x))); return rg; },
          // Sheets tiếng Việt: công thức dùng dấu , là lỗi cú pháp, phải dùng ;
          getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = sh.cell(r0 + i, c0 + j); return v && v.formula ? '' : v; })); },
          getFormula() { const v = sh.cell(r0, c0); return v && v.formula ? v.formula : typeof v === 'string' && v[0] === '=' ? v : ''; },
          breakApart() { sh.merges = sh.merges.filter(m => m[0] + m[2] - 1 < r0 || m[0] > r0 + nr - 1 || m[1] + m[3] - 1 < c0 || m[1] > c0 + nc - 1); return rg; },
          merge() { sh.merges.push([r0, c0, nr, nc]); return rg; },
          copyFormatToRange() { return rg; },
          setFormula(f) { sh.set(r0, c0, f.includes(',') ? '#ERROR!' : { formula: f }); return rg; },
          getValue() { const row = sh.data[r0 - 1] || []; const v = row[c0 - 1]; return v && v.formula === '=SUM(1;2)' ? 3 : v === undefined ? '' : v; },
          clearContent() { sh.set(r0, c0, ''); return rg; },
          clear() { sh.data = []; sh.fmt = {}; return rg; },
          setValue(x) { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) sh.set(r0 + i, c0 + j, x); return rg; },
          setNumberFormat(f) { if (nr >= 500 || r0 === 1) for (let j = 0; j < nc; j++) sh.fmt[c0 + j] = f; return rg; },
          insertCheckboxes() { for (let i = 0; i < nr; i++) sh.set(r0 + i, c0, false); return rg; },
          setFontWeight: () => rg, setBackground: () => rg, setFontColor: () => rg, setFontSize: () => rg,
        };
        return rg;
      },
      appendRow(row) { const r = sh.data.length + 1; row.forEach((x, j) => sh.set(r, j + 1, x)); },
      deleteRow(r) { sh.data.splice(r - 1, 1); },
    };
    return sh;
  }
  const ss = {
    getId: () => 'SHEET123', setSpreadsheetTimeZone: () => {},
    getSheetByName: n => sheets.find(s => s.getName() === n) || null,
    insertSheet: (n, i) => { const s = makeSheet(n); if (i === 0) sheets.unshift(s); else sheets.push(s); return s; },
    getSheets: () => sheets.slice(),
    deleteSheet: s => sheets.splice(sheets.indexOf(s), 1),
    _active: null,
    setActiveSheet(s) { ss._active = s; return s; },
    moveActiveSheet(pos) { const i = sheets.indexOf(ss._active); sheets.splice(i, 1); sheets.splice(pos - 1, 0, ss._active); },
    // Như File → Nhập → "Chèn (các) trang tính mới" với file Excel đã duyệt
    importApproved() {
      JSON.parse(fs.readFileSync(__dirname + '/approved.json', 'utf8')).forEach(x => {
        const s = makeSheet(x.name);
        x.data.forEach((row, i) => row.forEach((v, j) => { if (v !== '') s.set(i + 1, j + 1, v); }));
        s.merges = x.merges.map(m => m.slice());
        sheets.push(s);
      });
    },
  };
  sheets.push(makeSheet('Trang tính1'));
  const fmtDate = (d, tz, f) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz === 'UTC' ? 'UTC' : tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      .formatToParts(d).map(x => [x.type, x.value]));
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour === '24' ? '00' : p.hour).replace('mm', p.minute).replace('ss', p.second);
  };
  const fetched = [];
  const repo = Object.assign({
    'main:server/controllers/category.controller.ts': "import { Request, Response } from 'express';\nexport const createCategory = CatchAsyncError(async (req: Request, res: Response) => {\n  res.json({ ok: true });\n});\nexport class CategoryService {\n  list() { return []; }\n}\n",
    'main:client/app/components/Course/CourseCard.tsx': "import React, { FC } from 'react';\ntype Props = { item: any };\nconst CourseCard: FC<Props> = ({ item }) => {\n  return <div>{item.name}</div>;\n};\nexport default CourseCard;\n",
    'main:server/tests/category.test.ts': "describe('category', () => { it('creates', () => {}); });\n",
  }, opts.repo || {});
  const ctx = {
    console: { log: (...a) => logs.push(a.join(' ')) },
    JSON, Math, Date, String, Number, Object, Array, Error, RegExp, encodeURIComponent, parseInt, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush: () => {}, getUi: () => { throw new Error('no ui'); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ content: s, setMimeType() { return this; } }) },
    Session: { getActiveUser: () => ({ getEmail: () => 'owner@test' }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ atHour: () => ({ everyDays: () => ({ inTimezone: () => ({ create: () => {} }) }) }) }) }) },
    UrlFetchApp: { fetch: opts.fetch || ((url) => {
      // Giả lập GitHub raw: https://raw.githubusercontent.com/<owner>/<repo>/<branch>/<path>
      const m = String(url).match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(.+)$/);
      if (m) {
        fetched.push(url);
        const key = decodeURIComponent(m[2]) + ':' + m[3].split('/').map(decodeURIComponent).join('/');
        const body = m[1] === 'tung0901205/english-lms' ? repo[key] : undefined;
        return { getResponseCode: () => body === undefined ? 404 : 200, getContentText: () => body === undefined ? '404: Not Found' : body };
      }
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK từ Gemini' }] } }] }) };
    }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      newBlob: s => ({ getBytes: () => Array.from(Buffer.from(s, 'utf8')) }),
      base64EncodeWebSafe: bytes => Buffer.from(bytes.map(b => b & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      formatDate: fmtDate, getUuid: () => crypto.randomUUID(),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Seed.gs', 'utf8') + '\n' + fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8') +
    '\n;this.__api={setup,doGet,doPost,ghiBurndownHangNgay,dongBoBaoCao,nhapBuTienDo,hash_,key_};', ctx);
  const api = ctx.__api;
  const post = body => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).content);
  const get = () => JSON.parse(api.doGet({}).content);
  return { api, post, get, logs, props, cache, sheets, ss, repo, fetched };
}
module.exports = { makeEnv };
