// Gaz Takip test harness: seeds the app's storage with fixed data, freezes the clock,
// blocks the weather API and records what the app shows.
// Usage: node harness.js <app-root> <out.json> [shots-dir]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.css': 'text/css' };
const serve = root => new Promise(res => {
  const srv = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); rsp.end('nf'); return; }
    rsp.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(rsp);
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});

const IST = s => new Date(s + '+03:00').getTime();
const NOW = IST('2026-12-10T20:00:00');
const DAY = 864e5;

// realistic daily readings, 21:00 each evening
const readings = (startV, from, incs) => { let v = startV; const out = []; incs.forEach((d, i) => { v = Math.round((v + d) * 1000) / 1000; out.push({ id: 'r' + i, v, t: from + i * DAY, c: from + i * DAY }); }); return out; };
const baseS = over => Object.assign({ il: 'Denizli', st: IST('2026-12-03T15:00:00'), sv: 10600, et: IST('2027-01-03T15:00:00'), lim: {}, f: 1.02, tg: 8, k1: 13.833, k2: 21.208, kdv: 20, fee: null, feeSrc: null, feeAt: null, fSrc: null, fAt: null, ind: false, ser: '', rt: 1260, th: 'normal', pv: 3,
  past: [
    { st: IST('2025-12-03T14:00:00'), et: IST('2026-01-03T14:00:00'), sv: 10050, ev: 10290, tl: 2500, sm: null },
    { st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10420, ev: 10600, tl: null, sm: null }] }, over || {});
const R1 = readings(10600, IST('2026-12-03T21:00:00'), [1.6, 7.4, 8.1, 7.0, 7.9, 8.4, 7.6]);

// weather: fixed Denizli days so the plan is deterministic
const wxDays = {}; for (let i = -40; i < 16; i++) { const d = new Date(NOW + i * DAY + 3 * 36e5); const k = d.toISOString().slice(0, 10); wxDays[k] = [Math.round((2 + 3 * Math.sin(i / 3)) * 10) / 10, Math.round((11 + 3 * Math.cos(i / 4)) * 10) / 10]; }
const WX = { il: 'Denizli', fc: NOW, ar: NOW, days: wxDays, norm: null };

const SCEN = {
  normal: { S: baseS(), R: R1 },
  ind: { S: baseS({ ind: true }), R: R1 },
  over: { S: baseS(), R: readings(10600, IST('2026-12-03T21:00:00'), [3, 11.5, 12.2, 11.8, 12.6, 13.1, 12.4]) },
  lost: { S: baseS(), R: readings(10600, IST('2026-12-03T21:00:00'), [3, 30, 32, 31, 33, 35, 34]) },
  nov: { now: IST('2026-11-20T20:00:00'), S: baseS({ st: IST('2026-11-03T15:00:00'), sv: 10420, et: IST('2026-12-03T15:00:00'), past: [baseS().past[0]] }), R: readings(10420, IST('2026-11-03T21:00:00'), [1, 5.2, 5.5, 6, 5.8, 6.1, 5.9, 6.3, 6, 5.7, 6.2, 6.4, 6.1, 6.6, 6.0, 6.5, 6.8]) },
  // Nov bill under the limit (110 m³ = 112,2 Sm³), amount = 1st tier with Denizli's add-on 3,2083: 112,2 × 13,8333 × 1,2
  billfee: { S: baseS({ past: [baseS().past[0], { st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10490, ev: 10600, tl: 1862.52, sm: 112.2 }] }), R: R1 },
  // same bill but charged at the 2nd tier: 112,2 × 21,2083 × 1,2
  billk2: { S: baseS({ past: [baseS().past[0], { st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10490, ev: 10600, tl: 2855.44, sm: 112.2 }] }), R: R1 },
  setup: { empty: true }
};

const IDS = ['per', 'pillT', 'bigL', 'big', 'verdict', 'bigC', 'kal', 'kalS', 'uplan', 'lt', 'f1', 'f1s', 'f2', 'f2s', 'f3', 'f3s', 'f4', 'f4s', 'cliff', 'wkh', 'w1', 'w2', 'w3', 'w4', 'lyh', 'lyp', 'hsum', 'pl', 'kv', 'howLim', 'howSrc', 'h-rule', 'h-price'];

const run = async (root, out, shots, only) => {
  const srv = await serve(path.resolve(root)), port = srv.address().port;
  const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
  const b = await chromium.launch(), res = {};
  for (const [name, sc] of Object.entries(SCEN)) {
    if (only && !only.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: 'light' });
    const now = sc.now || NOW;
    await ctx.clock.setFixedTime(now);
    await ctx.route(/open-meteo\.com/, r => r.abort());
    const seed = sc.empty ? {} : { 'gaz-takip-v1': JSON.stringify({ S: sc.S, R: sc.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: now, ar: now })), 'gt-tarife': JSON.stringify({ at: now, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '5' };
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, seed);
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
    await page.goto('http://127.0.0.1:' + port + '/index.html', { waitUntil: 'load' });
    await page.waitForTimeout(700);
    const r = { errs };
    for (const id of IDS) r[id] = await page.evaluate(i => { const e = document.getElementById(i); return e ? (e.hidden ? '[hidden] ' : '') + e.innerText.replace(/\s+/g, ' ').trim() : null; }, id);
    r.k1in = await page.evaluate(() => { const e = document.getElementById('s-k1'); return e ? e.value : null; });
    r.fin = await page.evaluate(() => { const e = document.getElementById('s-f'); return e ? e.value : null; });
    if (shots) await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });
    res[name] = r;
    await ctx.close();
  }
  await b.close(); srv.close();
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  console.log('wrote', out, Object.keys(res).join(', '));
  for (const [n, r] of Object.entries(res)) if (r.errs.length) console.log('ERRORS in', n, r.errs);
};
// Ayarlar'da bir bölümü, satırına dokunulmuş gibi açar
const bol = async (page, id) => { await page.evaluate(i => { document.getElementById(i).open = true; }, id); await page.waitForTimeout(450); };
// "yenilikler" kartının şimdiki numarası: testte kart görülmüş sayılsın diye uygulamanın kendisinden okunur
const yeniNo = root => /const YENI = '(\d+)'/.exec(fs.readFileSync(path.join(root, 'index.html'), 'utf8'))[1];
module.exports = { yeniNo, bol, serve, SCEN, IST, NOW, DAY, baseS, R1, WX, readings };
if (require.main === module) run(process.argv[2], process.argv[3], process.argv[4], process.argv[5] ? process.argv[5].split(',') : null).catch(e => { console.error(e); process.exit(1); });
