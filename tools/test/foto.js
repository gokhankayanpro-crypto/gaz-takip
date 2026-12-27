// Fotoğraftan okuma, bölümlü Ayarlar ve ortak yedek: NODE_PATH=$(npm root -g) node tools/test/foto.js . [ekran-klasoru]
// Kamera taklittir: sayac.jpg (çizilmiş sayaç, 10655,642 m³) kameradan geliyormuş gibi verilir.
const { chromium } = require('playwright');
const { bol, serve, SCEN, NOW, WX, DAY } = require('./harness.js');
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.resolve(process.argv[2] || '.'), shots = process.argv[3], res = [];
const ok = (n, c, x) => { res.push((c ? 'ok   ' : 'FAIL ') + n + (c || x === undefined ? '' : '  → ' + x)); };
(async () => {
  const srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html', tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
  const jpg = path.join(__dirname, 'sayac.jpg'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-foto-')), kam = path.join(tmp, 'kamera.mjpeg'); fs.writeFileSync(kam, Buffer.concat(Array(12).fill(fs.readFileSync(jpg))));
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + kam] });
  const ac = async (o = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', isMobile: true, hasTouch: true, colorScheme: o.dark ? 'dark' : 'light', permissions: o.izinsiz ? [] : ['camera'] });
    await ctx.clock.install({ time: NOW }); await ctx.clock.resume(); const dis = [];
    await ctx.route(/open-meteo\.com/, r => r.abort()); ctx.on('request', r => { if (!r.url().startsWith('http://127.0.0.1') && !/open-meteo|^blob:|^data:/.test(r.url())) dis.push(r.url()); if (r.method() !== 'GET') dis.push(r.method() + ' ' + r.url()); });
    const seed = Object.assign({ 'gaz-takip-v1': JSON.stringify({ S: SCEN.normal.S, R: SCEN.normal.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '99' }, o.seed || {});
    await ctx.addInitScript(([s, yok]) => { if (!sessionStorage.getItem('k')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('k', '1'); } if (yok) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotAllowedError'); }; }, [seed, o.izinsiz]);
    const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); await page.goto(url); await page.waitForTimeout(500); return { ctx, page, errs, dis };
  };
  const txt = (p, id) => p.evaluate(i => document.getElementById(i).textContent.trim(), id), vis = (p, id) => p.evaluate(i => { const e = document.getElementById(i); return !!e && !e.hidden && e.getClientRects().length > 0; }, id);
  const isler = [];

  // kamera kendiliğinden okur, onaylanan değer okuma kutusuna gelir ve kaydedilir
  isler.push(async () => { const { ctx, page, errs, dis } = await ac();
    ok('Özet’te ikinci "Sayacı oku" düğmesi yok', !(await vis(page, 'cta')) && await vis(page, 'addB'));
    await page.click('#addB'); await page.click('#a-f'); await page.waitForFunction(() => !document.getElementById('f-v').hidden, null, { timeout: 8000 });
    if (shots) await page.screenshot({ path: path.join(shots, 'foto-kamera.png') });
    await page.click('#f-zo'); await page.click('#f-zo'); await page.waitForSelector('#f-r:not([hidden])', { timeout: 15000 }).catch(() => { });
    ok('kamera sayacı kendiliğinden okudu', /^10\.655,64/.test(await txt(page, 'f-n')), await txt(page, 'f-n') + ' | ' + await txt(page, 'f-t'));
    ok('okuyunca kamera kapandı', await page.evaluate(() => !document.getElementById('f-v').srcObject));
    if (shots) await page.screenshot({ path: path.join(shots, 'foto-sonuc.png') });
    await page.click('#f-u'); await page.waitForTimeout(200);
    ok('değer okuma kutusunda, fotoğraf yanında', (await page.inputValue('#a-v')) === '10655,64' && await vis(page, 'a-ff') && !(await vis(page, 'fdlg')) && /İyi gidiyorsun/.test(await txt(page, 'a-p')), await page.inputValue('#a-v'));
    ok('okuma kullanıcı kaydetmeden yazılmıyor', await page.evaluate(() => JSON.parse(localStorage.getItem('gaz-takip-v1')).R.length) === 7);
    await page.click('#a-s'); await page.waitForTimeout(250);
    ok('kaydedildi', await page.evaluate(() => JSON.parse(localStorage.getItem('gaz-takip-v1')).R.some(r => r.v === 10655.64)));
    await page.click('#addB'); ok('yeni okumada eski fotoğraf görünmüyor', !(await vis(page, 'a-ff')));
    ok('görüntü hiçbir yere gönderilmedi', !dis.length, dis.join(' ')); ok('hata yok (kamera)', !errs.length, errs.join(' | ')); await ctx.close(); });

  // kapatınca kamera bırakılır; izin yoksa ne yapılacağı yazar ve fotoğraf seçilebilir
  isler.push(async () => { const { ctx, page, errs } = await ac();
    await page.click('#addB'); await page.click('#a-f'); await page.waitForFunction(() => !document.getElementById('f-v').hidden, null, { timeout: 8000 });
    await page.evaluate(() => { window.__iz = document.getElementById('f-v').srcObject.getVideoTracks()[0]; }); await page.click('#f-x'); await page.waitForTimeout(150);
    ok('kapatınca kamera duruyor, okuma penceresi açık kalıyor', await page.evaluate(() => window.__iz.readyState === 'ended') && await vis(page, 'dlg'));
    ok('hata yok (kapatma)', !errs.length, errs.join(' | ')); await ctx.close();
    const r = await ac({ izinsiz: true, dark: true }); await r.page.click('#addB'); await r.page.click('#a-f'); await r.page.waitForTimeout(400);
    ok('izin yoksa yol gösteriyor', /Kamera izni verilmedi/.test(await txt(r.page, 'f-t')), await txt(r.page, 'f-t'));
    await r.page.setInputFiles('#f-f', jpg); await r.page.waitForTimeout(500); for (let i = 0; i < 7; i++) await r.page.click('#f-zi');
    await r.page.waitForTimeout(100); const kay = await r.page.evaluate(() => { const k = document.getElementById('f-c').getBoundingClientRect(), i = document.getElementById('f-i').getBoundingClientRect(); return (0.5 - 453 / 1080) * i.height; });
    const y = await r.page.evaluate(() => { const k = document.getElementById('f-c').getBoundingClientRect(), i = document.getElementById('f-i').getBoundingClientRect(); return [k.left + k.width / 2 - (i.left + i.width / 2), k.top + k.height / 2 - (i.top + i.height / 2), k.width / i.width]; });
    ok('seçilen fotoğraf çerçevenin ortasında büyüyor', Math.abs(y[0]) < 3 && Math.abs(y[1]) < 3, y.join(' '));
    await r.page.mouse.move(200, 540); await r.page.mouse.down(); await r.page.mouse.move(200, 540 + kay / 2, { steps: 3 }); await r.page.mouse.move(200, 540 + kay, { steps: 3 }); await r.page.mouse.up();   // parmakla sürükle
    await r.page.click('#f-o'); await r.page.waitForTimeout(400);
    ok('fotoğraftan okundu', /^10\.655,64/.test(await txt(r.page, 'f-n')), await txt(r.page, 'f-n') + ' | ' + await txt(r.page, 'f-t'));
    if (shots) await r.page.screenshot({ path: path.join(shots, 'foto-koyu.png') });
    await r.page.click('#f-b'); ok('"Geri dön" fotoğrafa dönüyor', await vis(r.page, 'f-d') && !(await vis(r.page, 'f-r')));
    // sayaç olmayan yer: sayı uydurmuyor
    await r.page.evaluate(() => { const c = document.getElementById('f-i'), x = c.getContext('2d'); x.fillStyle = '#8a8f98'; x.fillRect(0, 0, c.width, c.height); }); await r.page.click('#f-o'); await r.page.waitForTimeout(300);
    ok('sayaç yoksa "okunamadı" diyor', !(await vis(r.page, 'f-r')) && /okunamadı/.test(await txt(r.page, 'f-t')), await txt(r.page, 'f-n'));
    ok('hata yok (fotoğraf)', !r.errs.length, r.errs.join(' | ')); await r.ctx.close(); });

  // Ayarlar: satırlar değerini yazar, biri açılınca öteki kapanır, başka yerden doğru bölüm açılır
  isler.push(async () => { const { ctx, page, errs } = await ac();
    await page.click('.tab[data-v=ayar]');
    const d = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ays')].map(e => [e.id, e.querySelector('.fk').textContent])));
    ok('her satır şimdiki değerini yazıyor', d.sayC === 'Ev' && d.ilC === 'Denizli, normal konut' && /termostat/.test(d.thC) && d.awC === 'Yok' && /^Limiti aşmayayım, günde 8,0 m³$/.test(d.tgC) && d.dnC === '3 Aralık – 3 Ocak, her gün 21:00' && d.gorC === '3B, otomatik renk' && d.remC === 'Eklenmedi' && d.yedC === 'Henüz alınmadı', JSON.stringify(d));
    ok('Ayarlar kısa: iki ekranın altında', await page.evaluate(() => document.documentElement.scrollHeight) < 2 * 844 + 200, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.click('#gorC summary'); await page.click('#ilC summary'); await page.waitForTimeout(100);
    ok('biri açılınca öteki kapanıyor', await page.evaluate(() => [...document.querySelectorAll('.ays[open]')].map(e => e.id).join()) === 'ilC');
    await page.click('#thC summary'); await page.click('#thC label:has(input[value=smart])'); await page.waitForTimeout(150);
    ok('seçim satıra yansıyor', /^Akıllı/.test(await page.textContent('#av-th')));
    await page.click('#dnC summary'); await page.fill('#s-sv', '10601'); ok('kaydedilmemiş değişiklik satırda yazıyor', /Kaydedilmemiş/.test(await page.textContent('#av-dn')));
    await page.click('.tab[data-v=gorev]'); await page.click('#thNote button'); await page.waitForTimeout(200);
    ok('Görevler’deki “Değiştir” ısıtma bölümünü açıyor', await page.evaluate(() => document.getElementById('thC').open && !document.getElementById('v-ayar').hidden));
    ok('Ay Sonu ve Ödeme Takibi bağlantıları', await page.evaluate(() => ['ayLink', 'otLink'].map(i => document.getElementById(i).pathname).join()) === '/maas-hesaplama/,/odeme-takibi/');
    ok('hata yok (ayarlar)', !errs.length, errs.join(' | ')); await ctx.close(); });

  // Ay Sonu'nun ortak yedeği
  isler.push(async () => { const { ctx, page, errs } = await ac();
    const y = { app: 'ay-sonu', v: 1, at: NOW - DAY, veri: { 'gaz-takip-v1': JSON.stringify({ S: SCEN.normal.S, R: SCEN.normal.R.slice(0, 3), done: {} }), 'gt-sayac': JSON.stringify({ cur: 'a', list: [{ id: 'a', ad: 'Bizim ev' }, { id: 'y', ad: 'Yazlık' }] }), 'gaz-takip-v1@y': JSON.stringify({ d: JSON.stringify({ S: Object.assign({}, SCEN.normal.S, { il: 'Muğla' }), R: [], done: {} }), k: {} }), 'mesai-takip/v1': '{}' } }, f = path.join(tmp, 'ay-sonu.json');
    fs.writeFileSync(f, JSON.stringify(y)); await page.click('.tab[data-v=ayar]'); await page.setInputFiles('#bkFile', f); await page.waitForTimeout(200); await page.click('#cd-y'); await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ n: JSON.parse(localStorage.getItem('gaz-takip-v1')).R.length, y: localStorage.getItem('gaz-takip-v1@y'), m: localStorage.getItem('mesai-takip/v1') }));
    ok('ortak yedekten yalnızca gaz kayıtları geldi, iki sayaçla', s.n === 3 && /Muğla/.test(s.y || '') && s.m === null && await page.textContent('#av-say') === '2 sayaç: Bizim ev, Yazlık', JSON.stringify(s).slice(0, 200));
    fs.writeFileSync(f, JSON.stringify({ app: 'ay-sonu', v: 1, at: NOW, veri: { 'mesai-takip/v1': '{}' } })); await page.setInputFiles('#bkFile', f); await page.waitForTimeout(200);
    ok('içinde gaz kaydı olmayan ortak yedek söyleniyor', /Gaz Takip kaydı yok/.test(await txt(page, 'toast')));
    ok('hata yok (ortak yedek)', !errs.length, errs.join(' | ')); await ctx.close(); });

  await Promise.all(isler.map((f, i) => f().catch(e => ok('iş ' + i + ' yarıda kaldı', false, e.message.split('\n')[0]))));
  await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true });
  console.log(res.join('\n')); const k = res.some(r => r.startsWith('FAIL')); console.log(k ? 'SOME FAILED' : 'ALL OK'); process.exit(k ? 1 : 0);
})();
