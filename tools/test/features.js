// Feature tests for the new Gaz Takip version. Usage: node features.js <app-root> <shots-dir>
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { yeniNo, serve, SCEN, NOW, WX } = require('./harness.js');

const root = path.resolve(process.argv[2]), shots = process.argv[3] || require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'gt-ekran-'));
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const YENI = yeniNo(root), results = []; const ok = (name, cond, info) => { results.push([cond ? 'OK  ' : 'FAIL', name, info || '']); };

// a copy of the app whose data file has: a new BOTAŞ price from 1 Jan 2027, January 2027 limits, a new Denizli add-on
const mkNewData = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtapp-'));
  fs.cpSync(root, dir, { recursive: true, filter: s => !s.includes('/.git') });
  const t = JSON.parse(JSON.stringify(tar));
  t.fiyat.push({ bas: '2027-01-01', k1: 12.0, k2: 20.0, ind: 6.0, kaynak: 'test' });
  t.limit.ym['2027-01'] = Object.fromEntries(Object.entries(t.limit.ay).map(([n, a]) => [n, Math.round(a[0] * 1.06 * 100) / 100]));
  t.fark.iller['Denizli'] = 3.3;
  fs.writeFileSync(path.join(dir, 'veri/tarife.json'), JSON.stringify(t));
  return dir;
};

const ctxFor = async (b, port, seed, opts) => {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: 'light' }, opts || {}));
  await ctx.clock.setFixedTime(NOW);
  await ctx.route(/open-meteo\.com/, r => r.abort());
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, seed);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  page.errs = errs;
  return { ctx, page };
};
const seedOf = (sc, extra) => Object.assign({ 'gaz-takip-v1': JSON.stringify({ S: sc.S, R: sc.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '5' }, extra || {});
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, id);
const vis = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.hidden && e.offsetParent !== null; }, id);

(async () => {
  const srv = await serve(root), port = srv.address().port, url = 'http://127.0.0.1:' + port + '/index.html';
  const b = await chromium.launch();

  // 1. what's new card for an existing user
  { const { ctx, page } = await ctxFor(b, port, seedOf(SCEN.normal, { 'gt-yeni': '' }));
    await page.goto(url); await page.waitForTimeout(600);
    ok('yenilikler kartı görünüyor', await vis(page, 'yeni'));
    await page.screenshot({ path: shots + '/f1-yeni.png' });
    await page.click('#yeniOk'); await page.waitForTimeout(200);
    ok('yenilikler kapanıyor', !(await vis(page, 'yeni')) && (await page.evaluate(() => localStorage.getItem('gt-yeni'))) === YENI);
    ok('hata yok (1)', !page.errs.length, page.errs.join(' | ')); await ctx.close(); }

  // 2. news after a data change
  { const dir = mkNewData(), s2 = await serve(dir), u2 = 'http://127.0.0.1:' + s2.address().port + '/index.html';
    const { ctx, page } = await ctxFor(b, s2.address().port, seedOf(SCEN.normal));
    await page.goto(u2); await page.waitForTimeout(1200);
    const n = await txt(page, 'newsl');
    ok('değişiklik kartı görünüyor', await vis(page, 'news'), n);
    ok('BOTAŞ fiyat haberi', /1 Ocak 2027 itibarıyla konut fiyatını değiştirdi: 1\. kademe 10,625 → 12,000 TL, 2\. kademe 18,000 → 20,000 TL/.test(n || ''));
    ok('Ocak limiti haberi', /BOTAŞ Ocak 2027 limitlerini açıkladı: Denizli için 329,42 Sm³ \(uygulama şimdiye kadar 310,77 Sm³ varsayıyordu\)/.test(n || ''));
    ok('il tarifesi haberi', /Denizli dağıtım şirketinin yeni tarifesi geldi: birim fiyat 16,60 → 16,71 TL/.test(n || ''));
    ok('Ocak notu artık yok', !(await vis(page, 'lnote')));
    await page.screenshot({ path: shots + '/f2-news.png' });
    await page.click('#newsOk'); await page.waitForTimeout(200);
    ok('değişiklik kartı kapanıyor', !(await vis(page, 'news')) && (await page.evaluate(() => localStorage.getItem('gt-news'))) === null);
    await page.reload(); await page.waitForTimeout(900);
    ok('aynı veride haber tekrar gelmiyor', !(await vis(page, 'news')));
    ok('hata yok (2)', !page.errs.length, page.errs.join(' | ')); await ctx.close(); s2.close(); fs.rmSync(dir, { recursive: true }); }

  // 3. the bill dialog and its live check
  { const { ctx, page } = await ctxFor(b, port, seedOf(SCEN.normal));
    await page.goto(url); await page.waitForTimeout(600);
    ok('Ocak notu görünüyor', await vis(page, 'lnote'), await txt(page, 'lnote'));
    await page.click('.tab[data-v=ayar]'); await page.click('#newB'); await page.waitForTimeout(200);
    await page.fill('#b-v', '10650'); await page.fill('#b-t', '2026-12-10T19:00');
    await page.dispatchEvent('#b-t', 'input'); await page.waitForTimeout(100);
    ok('tutarsız kontrol: yönlendirme', /Fatura tutarını ya da kademe satırlarını yazarsan/.test(await txt(page, 'b-chk') || ''), await txt(page, 'b-chk'));
    // 50 m³ in 7 days = 51 Sm³: 7,29 Sm³/day, under December's 8,42 -> tier 1 expected
    await page.fill('#b-sm1', '51'); await page.fill('#b-tl', String(Math.round(51 * 13.8333 * 1.2 * 100) / 100).replace('.', ',')); await page.waitForTimeout(100);
    ok('1. kademe faturası uyumlu', /uyumlu/.test(await txt(page, 'b-chk') || ''), await txt(page, 'b-chk'));
    await page.fill('#b-sm1', '31'); await page.fill('#b-sm2', '20'); await page.waitForTimeout(100);
    ok('kademe 2 satırı: fazla', /2\. kademe fazla görünüyor/.test(await txt(page, 'b-chk') || '') && /Faturada 20,0 Sm³ 2\. kademeden kesilmiş/.test(await txt(page, 'b-chk') || ''), await txt(page, 'b-chk'));
    await page.click('#b-help summary'); await page.waitForTimeout(150);
    await page.locator('#bdlg').screenshot({ path: shots + '/f3-bill-dialog.png' });
    await page.click('#b-s'); await page.waitForTimeout(500);
    ok('yeni dönem başladı', /10 Aralık/.test(await txt(page, 'per') || ''), await txt(page, 'per'));
    await page.click('.tab[data-v=takip]'); await page.waitForTimeout(200);
    ok('ana ekranda fatura uyarısı', await vis(page, 'bwarn'), await txt(page, 'bwarnt'));
    await page.screenshot({ path: shots + '/f3-bwarn.png' });
    await page.click('#bwarnGo'); await page.waitForTimeout(200);
    ok('uyarıdan fatura açılıyor', await page.evaluate(() => document.getElementById('bdlg').open) && (await page.inputValue('#b-sm2')) === '20', await page.inputValue('#b-sm2'));
    await page.click('#b-c'); await page.click('#bwarnOk'); await page.waitForTimeout(150);
    ok('uyarı kapanıyor', !(await vis(page, 'bwarn')));
    await page.click('.tab[data-v=gecmis]'); await page.waitForTimeout(150);
    ok('geçmişte durum satırı', /2\. kademe fazla görünüyor/.test(await txt(page, 'pl') || ''), await txt(page, 'pl'));
    ok('hata yok (3)', !page.errs.length, page.errs.join(' | ')); await ctx.close(); }

  // 4. shortcuts
  for (const [q, dlg] of [['oku', 'dlg'], ['fatura', 'bdlg']]) {
    const { ctx, page } = await ctxFor(b, port, seedOf(SCEN.normal));
    await page.goto(url + '?' + q + '=1'); await page.waitForTimeout(700);
    ok('kısayol ?' + q + '=1 pencereyi açıyor', await page.evaluate(d => document.getElementById(d).open, dlg));
    ok('kısayol adresi temizleniyor', (await page.evaluate(() => location.search)) === '');
    if (q === 'oku') { ok('okuma penceresinde zaman açıklaması', /Sayacı şimdi okuduysan/.test(await txt(page, 'a-wh') || '')); await page.locator('#dlg').screenshot({ path: shots + '/f4-oku.png' }); }
    ok('hata yok (4 ' + q + ')', !page.errs.length, page.errs.join(' | ')); await ctx.close();
  }

  // 5. first run
  { const { ctx, page } = await ctxFor(b, port, {});
    await page.goto(url); await page.waitForTimeout(500);
    await page.screenshot({ path: shots + '/f5-kurulum.png', fullPage: true });
    await page.click('#k-il'); await page.fill('#il-q', 'deniz'); await page.waitForTimeout(100); await page.click('.ilr[data-il=Denizli]');
    await page.check('input[name=th3][value=normal]', { force: true });
    await page.fill('#k-st', '2026-12-03'); await page.fill('#k-sv', '10600'); await page.click('.kgo'); await page.waitForTimeout(600);
    ok('kurulum bitiyor', /Denizli · 3 Aralık/.test(await txt(page, 'per') || ''), await txt(page, 'per'));
    ok('yeni kullanıcıya yenilikler kartı yok', !(await vis(page, 'yeni')));
    ok('hata yok (5)', !page.errs.length, page.errs.join(' | ')); await ctx.close(); }

  // 6. dark theme, narrow phone
  for (const [w, cs] of [[360, 'dark'], [360, 'light'], [412, 'dark']]) {
    const { ctx, page } = await ctxFor(b, port, seedOf(SCEN.billk2), { viewport: { width: w, height: 780 }, colorScheme: cs });
    await page.goto(url); await page.waitForTimeout(600);
    await page.evaluate(() => { document.getElementById('bigWhy').open = true; document.querySelectorAll('#v-takip details.why').forEach(d => d.open = true); });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok('yatay taşma yok ' + w + ' ' + cs, ov <= 0, 'fark ' + ov);
    await page.screenshot({ path: shots + '/f6-' + w + '-' + cs + '.png', fullPage: true });
    for (const v of ['gecmis', 'ayar']) { await page.click('.tab[data-v=' + v + ']'); await page.waitForTimeout(150); const o2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok('yatay taşma yok ' + v + ' ' + w + ' ' + cs, o2 <= 0, 'fark ' + o2); if (w === 360 && cs === 'light') await page.screenshot({ path: shots + '/f6-' + v + '.png', fullPage: true }); }
    ok('hata yok (6 ' + w + cs + ')', !page.errs.length, page.errs.join(' | ')); await ctx.close();
  }

  // 7. a period whose months are all published: no note
  { const { ctx, page } = await ctxFor(b, port, seedOf(SCEN.nov));
    await page.goto(url); await page.waitForTimeout(600);
    ok('yayımlanmış aylarda not yok (Kasım dönemi, saat 10 Aralık)', !(await vis(page, 'lnote')));
    await ctx.close(); }

  await b.close(); srv.close();
  for (const r of results) console.log(r[0], r[1], r[2] ? '— ' + String(r[2]).slice(0, 220) : '');
  console.log(results.filter(r => r[0] !== 'OK  ').length ? 'SOME FAILED' : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
