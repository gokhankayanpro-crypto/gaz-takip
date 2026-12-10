// Tests for the review findings. Usage: node review_tests.js <app-root>
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { serve, SCEN, NOW, WX, IST, baseS, R1 } = require('./harness.js');

const root = path.resolve(process.argv[2]);
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const results = []; const ok = (name, cond, info) => results.push([cond ? 'OK  ' : 'FAIL', name, info || '']);
const mkData = fn => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtapp-')); fs.cpSync(root, dir, { recursive: true, filter: s => !s.includes('/.git') }); const t = JSON.parse(JSON.stringify(tar)); fn(t); fs.writeFileSync(path.join(dir, 'veri/tarife.json'), JSON.stringify(t)); return dir; };
const seedOf = (S, R, extra) => Object.assign({ 'gaz-takip-v1': JSON.stringify({ S, R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '4' }, extra || {});
const open = async (b, dir, seed) => {
  const srv = await serve(dir), ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(NOW); await ctx.route(/open-meteo\.com/, r => r.abort());
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, seed);
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await page.waitForTimeout(900);
  return { page, errs, close: async () => { await ctx.close(); srv.close(); } };
};
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, id);
const vis = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.hidden && e.offsetParent !== null; }, id);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('gaz-takip-v1')));
const nov = o => Object.assign({ st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10490, ev: 10600, sm: 112.2 }, o);
const withBill = b => baseS({ past: [baseS().past[0], nov(b)] });
const kvFee = async page => { await page.click('.tab[data-v=ayar]'); await page.evaluate(() => document.querySelectorAll('#v-ayar details.fold')[0].open = true); return (await txt(page, 'kv')).match(/İline özel fark ([^F]+?)(Fiyat|$)/)?.[1] || ''; };

(async () => {
  const b = await chromium.launch();
  // R1: tier lines show 11 Sm³ at tier 2 while the period was under the limit -> must be "fazla", not "uyumlu"
  { const tl = Math.round(((112.2 - 11) * 10.625 + 11 * 18 + 112.2 * 3.2083) * 1.2 * 100) / 100;
    const { page, errs, close } = await open(b, root, seedOf(withBill({ tl, sm2: 11 }), R1));
    ok('R1 ana ekranda uyarı', await vis(page, 'bwarn'), await txt(page, 'bwarnt'));
    ok('R1 fark satırlardan doğru öğrenildi', /3,21 TL, faturandan/.test(await kvFee(page)), await kvFee(page));
    await page.click('.tab[data-v=gecmis]'); ok('R1 geçmiş durumu', /2\. kademe fazla görünüyor/.test(await txt(page, 'pl')));
    ok('R1 hata yok', !errs.length, errs.join('|')); await close(); }
  // R2: an all-tier-2 amount, total typed into the tier-1 box -> "uyumsuz", nothing learned
  { const { page, errs, close } = await open(b, root, seedOf(withBill({ tl: 2855.44, sm2: 0 }), R1));
    ok('R2 ana ekranda alarm yok', !(await vis(page, 'bwarn')));
    ok('R2 fark öğrenilmedi', /3,21 TL, il tarifesinden/.test(await kvFee(page)), await kvFee(page));
    await page.click('.tab[data-v=gecmis]'); ok('R2 geçmiş durumu', /Tutar kademe satırlarıyla tutmuyor/.test(await txt(page, 'pl')), await txt(page, 'pl'));
    ok('R2 hata yok', !errs.length, errs.join('|')); await close(); }
  // R4: amount only, user's real add-on 7,0 (province 3,21) -> no alarm, asks for the lines; 5,5 -> learned
  for (const [fee, kind] of [[7.0, 'belirsiz'], [5.5, 'yakin']]) {
    const tl = Math.round(112.2 * (10.625 + fee) * 1.2 * 100) / 100;
    const { page, errs, close } = await open(b, root, seedOf(withBill({ tl }), R1));
    ok('R4 ' + fee + ' ana ekranda alarm yok', !(await vis(page, 'bwarn')));
    const f = await kvFee(page);
    ok('R4 ' + fee + ' fark', kind === 'yakin' ? /5,50 TL, faturandan/.test(f) : /3,21 TL, il tarifesinden/.test(f), f);
    await page.click('.tab[data-v=gecmis]'); const pl = await txt(page, 'pl');
    ok('R4 ' + fee + ' geçmiş durumu', kind === 'yakin' ? /Kademe büyük ölçüde uyumlu/.test(pl) : /Kademe satırlarını yazarsan kontrol edilir/.test(pl), pl);
    ok('R4 hata yok', !errs.length, errs.join('|')); await close();
  }
  // R3 + R5: an old bill saved as one total; editing keeps it, splitting replaces it; the closing bill moves the period start
  { const { page, errs, close } = await open(b, root, seedOf(withBill({ tl: 1862.52 }), R1));
    await page.click('.tab[data-v=gecmis]'); await page.click('#pl .rowb >> nth=0'); await page.waitForTimeout(150);
    ok('R3 kutular boş, toplam açıklamada', (await page.inputValue('#b-sm1')) === '' && (await page.inputValue('#b-sm2')) === '' && /yalnızca toplam yazılmıştı: 112,20 Sm³/.test(await txt(page, 'b-smh')), await txt(page, 'b-smh'));
    ok('R5 bağlı fatura açıklaması', /şimdiki dönemin başlangıcı/.test(await txt(page, 'b-info')));
    await page.click('#b-s'); await page.waitForTimeout(300);
    let s = await stored(page), p = s.S.past.find(x => x.ev === 10600);
    ok('R3 dokunmadan kaydet: toplam aynı, ayrım bilinmiyor', p && p.sm === 112.2 && p.sm2 === null, JSON.stringify(p));
    await page.click('#pl .rowb >> nth=0'); await page.waitForTimeout(150);
    await page.fill('#b-sm1', '101,2'); await page.fill('#b-sm2', '11'); await page.fill('#b-v', '10590'); await page.click('#b-s'); await page.waitForTimeout(400);
    s = await stored(page); p = s.S.past.find(x => x.st === IST('2026-11-03T15:00:00'));
    ok('R3 ayrı yazınca toplam değişmiyor', p && Math.abs(p.sm - 112.2) < 1e-9 && p.sm2 === 11, JSON.stringify(p));
    ok('R5 dönem başlangıcı da düzeldi', s.S.sv === 10590 && p.ev === 10590, 'S.sv=' + s.S.sv);
    ok('R3/R5 hata yok', !errs.length, errs.join('|')); await close(); }
  // R6: January 2027 published lower than December's daily limit -> an automatic target follows
  { const dir = mkData(t => { t.limit.ym['2027-01'] = Object.fromEntries(Object.entries(t.limit.ay).map(([n, a]) => [n, n === 'Denizli' ? 242.4 : a[0]])); });
    const { page, errs, close } = await open(b, dir, seedOf(baseS(), R1));
    const s = await stored(page), news = await txt(page, 'newsl');
    ok('R6 otomatik hedef yeni limite uydu', Math.abs(s.S.tg - 7.4) < 1e-9, 'tg=' + s.S.tg);
    ok('R6 haber doğru', /Ocak 2027 limitlerini açıkladı: Denizli için 242,40 Sm³ \(uygulama şimdiye kadar 310,77 Sm³ varsayıyordu\)\. Bu dönemin hedefi buna göre güncellendi\./.test(news), news);
    ok('R6 hata yok', !errs.length, errs.join('|')); await close(); fs.rmSync(dir, { recursive: true }); }
  // R7: only tier 2 changes -> a martyr/veteran user gets no price news, a normal user does; a future price "olacak"
  { const dir = mkData(t => t.fiyat.push({ bas: '2027-01-01', k1: 10.625, k2: 20, ind: 5.3125, kaynak: 'test' }));
    for (const ind of [true, false]) { const { page, errs, close } = await open(b, dir, seedOf(baseS({ ind }), R1)); const news = await txt(page, 'newsl');
      ok('R7 ' + (ind ? 'gazi: haber yok' : 'normal: haber var, olacak'), ind ? !/fiyatını değiştirdi/.test(news) : /2\. kademe 18,000 → 20,000 TL.*olacak/.test(news), news);
      ok('R7 hata yok', !errs.length, errs.join('|')); await close(); }
    fs.rmSync(dir, { recursive: true }); }
  // stale file: an older data file must not replace newer stored data
  { const dir = mkData(t => { t.kontrol = '2026-12-08'; t.fiyat[0].k1 = 9.9; });
    const { page, errs, close } = await open(b, dir, seedOf(baseS(), R1));
    ok('eski dosya yeni veriyi ezmiyor', !(await vis(page, 'news')) && (await page.evaluate(() => JSON.parse(localStorage.getItem('gt-tarife')).d.kontrol)) === tar.kontrol);
    ok('eski dosya hata yok', !errs.length, errs.join('|')); await close(); fs.rmSync(dir, { recursive: true }); }
  await b.close();
  for (const r of results) console.log(r[0], r[1], r[2] ? '— ' + String(r[2]).slice(0, 240) : '');
  console.log(results.filter(r => r[0] !== 'OK  ').length ? 'SOME FAILED' : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
