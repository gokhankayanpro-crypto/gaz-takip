// Tests for: the app open in two windows at once (home-screen app and a browser tab), and a phone with no room left.
// Neither window may write over the other's readings, a meter switched in one window must not mix up the records in the
// other, and a save that did not go through must never be reported as saved.
// Usage: node tools/test/pencere.js <app-root>
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { yeniNo, bol, serve, NOW, WX, IST, baseS, R1, readings } = require('./harness.js');

const root = path.resolve(process.argv[2]), YENI = yeniNo(root);
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const res = []; const ok = (n, c, i) => res.push([c ? 'OK  ' : 'FAIL', n, i == null ? '' : String(i)]);
const data = (S, R) => JSON.stringify({ S, R, done: {} });
const common = { 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-yeni': YENI, 'gt-kur': '1' };
const one = Object.assign({ 'gaz-takip-v1': data(baseS(), R1) }, common);
const yS = Object.assign(baseS(), { il: 'Muğla', sv: 2300, past: [] }), yR = readings(2300, IST('2026-12-03T21:00:00'), [1, 2]);
const two = Object.assign({}, one, { 'gt-sayac': JSON.stringify({ cur: 'a', list: [{ id: 'a', ad: 'Ev' }, { id: 'y', ad: 'Yazlık' }] }), 'gaz-takip-v1@y': JSON.stringify({ d: data(yS, yR), k: {} }) });
const last = R1[R1.length - 1].v, yLast = yR[yR.length - 1].v;

let b, url;
/* two pages of the same phone; the records are put in once, before the first page */
const open = async (seed, o) => {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: 'light' });
  ctx.setDefaultTimeout(5000);
  await ctx.clock.setFixedTime(NOW); await ctx.route(/open-meteo\.com/, r => r.abort());
  if (o.tarife) await ctx.route(/veri\/tarife\.json/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.tarife()) }));
  await ctx.addInitScript(s => { if (!localStorage.getItem('denendi')) { localStorage.setItem('denendi', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, seed);
  /* a sleeping page gets no storage events: drop them before the app sees them */
  if (o.uyku) await ctx.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation(), true));
  const errs = [], P = [];
  for (let i = 0; i < (o.n || 2); i++) { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(url); await p.waitForTimeout(500); P.push(p); }
  return { P, errs, close: () => ctx.close() };
};
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? (e.innerText || e.textContent).replace(/\s+/g, ' ').trim() : null; }, id);
const vals = (page, k) => page.evaluate(k2 => { try { let o = JSON.parse(localStorage.getItem(k2)); if (o && typeof o.d === 'string') o = JSON.parse(o.d); return o.R.map(r => r.v).join(); } catch (e) { return ''; } }, k || 'gaz-takip-v1');
const oku = async (page, v) => { await page.bringToFront(); await page.click('#addB'); await page.fill('#a-v', String(v).replace('.', ',')); await page.click('#a-s'); await page.waitForTimeout(250); };
/* the phone is full for the records that match */
const dolu = (page, re) => page.evaluate(s => { const g = Storage.prototype.setItem, r = new RegExp(s); Storage.prototype.setItem = function (k, v) { if (r.test(k + '=' + v)) throw new DOMException('dolu', 'QuotaExceededError'); return g.call(this, k, v); }; }, re);

(async () => {
  const srv = await serve(root); url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  b = await chromium.launch();
  const R0 = R1.map(r => r.v);

  /* A: a reading in each window */
  {
    const { P: [p, q], errs, close } = await open(one);
    await oku(p, last + 0.5);
    ok('A öbür pencere yeni okumayı hemen gösteriyor', (await txt(q, 'hsum')).startsWith(R0.length + 1 + ' okuma'), await txt(q, 'hsum'));
    await oku(q, last + 0.9);
    ok('A iki penceredeki iki okuma da kayıtlı', (await vals(p)) === [...R0, last + 0.5, last + 0.9].map(v => Math.round(v * 1000) / 1000).join(), await vals(p));
    ok('A hata yok', !errs.length, errs.join('; ')); await close();
  }
  /* B: the other window slept through the change and wakes up */
  {
    let T = tar; const { P: [p, q], errs, close } = await open(one, { uyku: true, tarife: () => T });
    await oku(p, last + 0.5); const once = await txt(q, 'hsum');
    await q.evaluate(() => dispatchEvent(new Event('focus'))); await q.waitForTimeout(150);
    ok('B uyanan pencere önce kaydı yeniliyor', once.startsWith(R0.length + ' okuma') && (await txt(q, 'hsum')).startsWith(R0.length + 1 + ' okuma'), once + ' → ' + await txt(q, 'hsum'));
    /* new limits arrive in a window that knows nothing of the last reading: it saves the target by itself */
    await oku(p, last + 0.8); T = JSON.parse(JSON.stringify(tar)); T.kontrol = '2027-01-02'; T.limit.ym['2026-12'].Denizli = 200;
    await q.evaluate(() => { const n = Date.now(); Date.now = () => n + 7 * 36e5; dispatchEvent(new Event('online')); }); await q.waitForTimeout(700);
    ok('B kendiliğinden gelen limit güncellemesi okumayı silmiyor', (await vals(q)).split(',').length === R0.length + 2 && await q.evaluate(() => JSON.parse(localStorage.getItem('gt-tarife')).d.kontrol) === '2027-01-02', await vals(q));
    ok('B hata yok', !errs.length, errs.join('; ')); await close();
  }
  /* C: one window opens the other meter */
  {
    const { P: [p, q], errs, close } = await open(two);
    await q.click('#addB'); await q.fill('#a-v', String(last + 0.5).replace('.', ','));
    await p.bringToFront(); await p.click('#msw'); await p.click('#swL button.mrow'); await p.waitForTimeout(1500);
    ok('C öbür pencere de yeni sayaca geçiyor ve söylüyor', (await txt(q, 'mswT')) === 'Yazlık' && /Öbür pencerede Yazlık sayacı açıldı/.test(await txt(q, 'toast')), await txt(q, 'mswT') + ' / ' + await txt(q, 'toast'));
    ok('C geçen pencere kendi iletisini gösteriyor', /^Yazlık sayacı açıldı/.test(await txt(p, 'toast')), await txt(p, 'toast'));
    await oku(q, yLast + 0.5);
    ok('C okuma doğru sayaca yazılıyor', (await vals(q)) === [...yR.map(r => r.v), yLast + 0.5].join() && (await vals(q, 'gaz-takip-v1@a')) === R0.join(), await vals(q) + ' | ' + await vals(q, 'gaz-takip-v1@a'));
    await q.bringToFront(); await q.click('.tab[data-v=ayar]'); await bol(q, 'sayC');
    await q.click('#sayL .mact button.dz'); await q.click('#cd-y'); await q.waitForTimeout(300);
    ok('C silinen sayaç öbür pencerenin listesinden de kalkıyor', (await p.evaluate(() => document.querySelectorAll('#sayL .mrow').length)) === 1);
    ok('C hata yok', !errs.length, errs.join('; ')); await close();
  }
  /* D: everything deleted in one window */
  {
    const { P: [p, q], errs, close } = await open(one);
    await p.bringToFront(); await p.evaluate(() => document.getElementById('wipe').click()); await p.click('#cd-y'); await p.waitForTimeout(300);
    ok('D öbür pencere silinen kaydı geri getirmiyor', await q.evaluate(() => document.body.classList.contains('setup') && localStorage.getItem('gaz-takip-v1') === null));
    ok('D hata yok', !errs.length, errs.join('; ')); await close();
  }
  /* E: no room left on the phone */
  {
    const { P: [p], errs, close } = await open(two, { n: 1 });
    await dolu(p, '^gaz-takip-v1=.*Muğla'); await p.click('#msw'); await p.click('#swL button.mrow'); await p.waitForTimeout(900);
    ok('E sayaç değişmiyor, iki kayıt da duruyor', (await txt(p, 'mswT')) === 'Ev' && (await vals(p)) === R0.join() && (await vals(p, 'gaz-takip-v1@y')) === yR.map(r => r.v).join() && (await p.evaluate(() => localStorage.getItem('gaz-takip-v1@a'))) === null, await txt(p, 'mswT') + ' | ' + await vals(p, 'gaz-takip-v1@y'));
    ok('E nedenini söylüyor', /^Kaydedilemedi/.test(await txt(p, 'toast')), await txt(p, 'toast'));
    await p.keyboard.press('Escape'); await dolu(p, '^gaz-takip-v1=');
    await oku(p, last + 0.5);
    ok('E okuma yazılamayınca “kaydedildi” demiyor', /^Kaydedilemedi/.test(await txt(p, 'toast')) && /^Kaydedilemedi/.test(await txt(p, 'ban')) && (await txt(p, 'syncT')) === 'Kayıt kapalı', await txt(p, 'toast'));
    await p.click('.tab[data-v=ayar]'); await bol(p, 'thC'); await p.click('#thC label:has(input[value=smart])'); await p.waitForTimeout(200);
    ok('E ayar yazılamayınca “kaydedildi” demiyor', /^Kaydedilemedi/.test(await txt(p, 'toast')), await txt(p, 'toast'));
    ok('E hata yok', !errs.length, errs.join('; ')); await close();
  }

  await b.close(); srv.close();
  for (const r of res) console.log(r.join(' '));
  const bad = res.filter(r => r[0] === 'FAIL').length;
  console.log(bad ? bad + ' FAILED' : 'ALL OK (' + res.length + ')'); process.exit(bad ? 1 : 0);
})().catch(e => { for (const r of res) console.log(r.join(' ')); console.error(e.message.slice(0, 600)); process.exit(1); });
