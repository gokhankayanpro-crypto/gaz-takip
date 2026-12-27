// Tests for the summary written for the shared screen Ay Sonu (key ozet/gaz-takip): the numbers match the screen,
// every meter is in it, and a page opened unseen in a frame writes nothing else and asks nothing from the internet.
// Usage: node tools/test/ozet.js <app-root>
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { serve, SCEN, NOW, WX, IST, baseS, R1, readings } = require('./harness.js');
const root = path.resolve(process.argv[2] || '.');
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const res = []; const ok = (n, c, i) => res.push([c ? 'OK  ' : 'FAIL', n, c || i == null ? '' : JSON.stringify(i).slice(0, 500)]);
const data = (S, R) => JSON.stringify({ S, R, done: {} });
const common = { 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-yeni': '99', 'gt-kur': '1' };
const past = baseS({ past: [{ st: IST('2025-12-03T14:00:00'), et: IST('2026-01-03T14:00:00'), sv: 10050, ev: 10290, tl: 2500, sm: null }, { st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10420, ev: 10600, tl: 2412.37, sm: null }] });
const yS = Object.assign(baseS(), { il: 'Muğla', past: [] }), yR = readings(2300, IST('2026-12-03T21:00:00'), [1, 2]);
(async () => {
  const srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (seed, frame) => {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
    await ctx.clock.setFixedTime(NOW); const net = [], errs = [];
    await ctx.route(/open-meteo\.com/, r => { net.push(r.request().url()); r.abort(); }); await ctx.route('**/cerceve', r => r.fulfill({ contentType: 'text/html', body: '<p>çerçeve</p>' }));
    ctx.on('request', r => { if (/veri\//.test(r.url())) net.push(r.url()); });
    await ctx.addInitScript(s => { if (window.top === window.self && !sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, seed);
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    if (frame) { await page.goto(url + 'cerceve'); await page.evaluate(u => { const f = document.createElement('iframe'); f.src = u; document.body.append(f); }, url); } else await page.goto(url);
    await page.waitForFunction(() => localStorage.getItem('ozet/gaz-takip'), null, { timeout: 6000 }).catch(() => { }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ o: JSON.parse(localStorage.getItem('ozet/gaz-takip')), k: Object.keys(localStorage).sort(), t: document.body.innerText.replace(/\s+/g, ' ') }));
    await ctx.close(); return Object.assign(r, { errs, net });
  };
  const nf = x => new Intl.NumberFormat('tr-TR').format(x);
  await Promise.all([
    (async () => { const r = await open(Object.assign({ 'gaz-takip-v1': data(past, R1) }, common)), s = r.o.sayaclar[0], f = s.faturalar;
      ok('tek sayaç', r.o.sayaclar.length === 1 && s.il === 'Denizli' && !r.o.bos, r.o); ok('kesin fatura', f[0].kesin && f[0].tutar === 2412.37 && f[0].bas === '2026-11-03' && f[0].bit === '2026-12-03', f); ok('bir yıllık fatura girmez', f.length === 2, f); ok('dönem tahmini', !f[1].kesin && f[1].bit === '2027-01-03' && f[1].tutar > 500, f); ok('tahmin ekrandakiyle aynı', r.t.includes(nf(f[1].tutar) + ' TL') || r.t.includes(nf(f[1].tutar) + ' TL'), f[1].tutar); ok('hatasız', !r.errs.length, r.errs); })(),
    (async () => { const r = await open(Object.assign({ 'gaz-takip-v1': data(past, R1), 'gt-sayac': JSON.stringify({ cur: 'a', list: [{ id: 'y', ad: 'Yazlık' }, { id: 'a', ad: 'Ev' }] }), 'gaz-takip-v1@y': JSON.stringify({ d: data(yS, yR), k: {} }) }, common)), L = r.o.sayaclar;
      ok('iki sayaç, açık olan önce', L.length === 2 && L[0].ad === 'Ev' && L[1].ad === 'Yazlık' && L[1].il === 'Muğla', L); ok('ikinci sayacın kendi tahmini', L[1].faturalar.length === 1 && L[1].faturalar[0].tutar !== L[0].faturalar[1].tutar, L);
      const t = await open(Object.assign({ 'gaz-takip-v1': data(yS, yR) }, common)); ok('ikinci sayaç tek başına da aynı çıkar', Math.abs(t.o.sayaclar[0].faturalar[0].tutar - L[1].faturalar[0].tutar) / t.o.sayaclar[0].faturalar[0].tutar < .2, [t.o.sayaclar[0].faturalar, L[1].faturalar]); })(),
    (async () => { const seed = Object.assign({ 'gaz-takip-v1': data(past, R1) }, common, { 'gt-wx': '', 'gt-tarife': '' }), r = await open(seed, true); ok('görünmeden: özet yazılır', !!r.o && r.o.sayaclar.length === 1, r.o); ok('görünmeden: başka kayıt yok', r.k.filter(k => !(k in seed)).join() === 'ozet/gaz-takip', r.k); ok('görünmeden: internete sormaz', !r.net.length, r.net); ok('görünmeden: hatasız', !r.errs.length, r.errs); })(),
    (async () => { const r = await open(Object.assign({}, common)); ok('sayaç yokken boş', r.o && r.o.bos && !r.o.sayaclar.length, r.o); })(),
    ...Object.entries({ over: SCEN.over.R, lost: readings(10600, IST('2026-12-03T21:00:00'), [3, 60, 62, 61, 63, 65, 64]) }).map(async ([n, R]) => { const r = await open(Object.assign({ 'gaz-takip-v1': data(baseS(), R) }, common)); ok('durum ' + n, r.o.sayaclar[0].durum === n, r.o.sayaclar[0].durum); })
  ]);
  await b.close(); srv.close(); for (const r of res) console.log(r.join('  ')); const f = res.filter(r => r[0] === 'FAIL').length; console.log(f ? f + ' FAIL' : 'ALL OK (' + res.length + ')'); process.exit(f ? 1 : 0);
})();
