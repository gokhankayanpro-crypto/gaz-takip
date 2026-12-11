// "Ana ekrana ekle": a flag from an earlier install must not say "installed" or hide the button. Usage: node tools/test/install.js <app-root>
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { serve, SCEN, NOW, WX } = require('./harness.js');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
(async () => {
  const root = path.resolve(process.argv[2]), srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8')), res = [];
  const ok = (n, c, i) => res.push((c ? 'OK   ' : 'FAIL ') + n + (i ? ' — ' + i : ''));
  const b = await chromium.launch();
  // no 'gt-kur': the "Kurulumu tamamla" card is on, and a stale install flag must not hide it
  const seedOf = extra => Object.assign({ 'gaz-takip-v1': JSON.stringify({ S: SCEN.normal.S, R: SCEN.normal.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-yeni': '5', 'gt-rem': '1' }, extra || {});
  const open = async (seed, standalone, opts) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' }, opts || {}));
    await ctx.clock.setFixedTime(NOW); await ctx.route(/open-meteo\.com/, r => r.abort());
    await ctx.addInitScript(([s, sa]) => { if (sa) Object.defineProperty(navigator, 'standalone', { get: () => true }); if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, [seed, standalone]);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto(url); await p.waitForTimeout(700);
    return { ctx, p, errs };
  };
  const inT = p => p.evaluate(() => document.getElementById('inT').textContent), inB = p => p.evaluate(() => !document.getElementById('inB').hidden);
  const kc = p => p.evaluate(() => ({ card: !document.getElementById('kurC').hidden, step: !document.getElementById('kc-in').hidden, btn: !document.getElementById('kc-inB').hidden, txt: document.getElementById('kc-inT').textContent }));
  const fire = (p, outcome) => p.evaluate(o => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: o }); dispatchEvent(e); }, outcome);

  // 1. browser tab, stale flag from an earlier install
  { const { ctx, p, errs } = await open(seedOf({ 'gt-inst': '1' }), false);
    const k0 = await kc(p);
    ok('bayrak kartı gizlemiyor, kurulum adımı açık', k0.card && k0.step && !k0.btn, JSON.stringify(k0));
    ok('kartta "yüklü" yok, elle kurma yolu var', !/yüklü/.test(k0.txt) && /^Daha önce yüklediysen ana ekrandaki Gaz Takip simgesinden aç; simge yoksa: Tarayıcının menüsünden \(⋮\) “Ana ekrana ekle” ya da “Uygulamayı yükle”yi seç\.$/.test(k0.txt), k0.txt);
    await p.click('.tab[data-v=ayar]');
    ok('ayarlarda "yüklü" demiyor, kurma yolunu söylüyor', !/yüklü/.test(await inT(p)) && /simge yoksa: Tarayıcının menüsünden/.test(await inT(p)), await inT(p));
    ok('ayarlarda düğme yok (teklif gelmeden)', !(await inB(p)));
    await fire(p, 'dismissed'); await p.waitForTimeout(200);
    ok('tarayıcı kurmayı teklif edince ayarlarda düğme görünüyor', await inB(p), await inT(p));
    ok('teklif gelince metin "yüklü" demiyor', !/yüklü/.test(await inT(p)) && /^Ana ekrana ekle/.test(await inT(p)), await inT(p));
    ok('eski bayrak silindi', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === null);
    await p.click('.tab[data-v=takip]'); await p.waitForTimeout(100);
    const k1 = await kc(p);
    ok('Kurulumu tamamla kartında da düğme görünüyor', k1.card && k1.step && k1.btn && !/yüklü/.test(k1.txt), JSON.stringify(k1));
    await p.click('#kc-inB'); await p.waitForTimeout(200);
    ok('düğme tarayıcının kurma penceresini açıyor', (await p.evaluate(() => window.__prompted)) === 1);
    ok('vazgeçilince bayrak yazılmıyor, düğme kayboluyor', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === null && !(await kc(p)).btn);
    await fire(p, 'accepted'); await p.waitForTimeout(150); await p.click('#kc-inB'); await p.waitForTimeout(200);
    ok('kabul edilince bayrak yazılıyor', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === '1');
    ok('hata yok (tarayıcı)', !errs.length, errs.join('|')); await ctx.close(); }

  // 2. opened from the home-screen icon
  { const { ctx, p, errs } = await open(seedOf({ 'gt-inst': '1' }), true);
    ok('simgeden açılınca kartta kurulum adımı yok', !(await kc(p)).step);
    await p.click('.tab[data-v=ayar]');
    ok('simgeden açılınca "yüklü"', /Uygulama bu telefonda yüklü/.test(await inT(p)), await inT(p));
    ok('simgeden açılınca düğme yok', !(await inB(p)));
    ok('hata yok (simge)', !errs.length, errs.join('|')); await ctx.close(); }

  // 3. iPhone Safari, no install offer: manual steps with the Share button
  { const { ctx, p, errs } = await open(seedOf(), false, { userAgent: IPHONE });
    await p.click('.tab[data-v=ayar]');
    const t = await inT(p);
    ok('iPhone Safari: Paylaş › Ana Ekrana Ekle adımı', /^Safari’de alttaki Paylaş düğmesine \(kare ve yukarı ok\) bas, sonra “Ana Ekrana Ekle”yi seç\./.test(t) && !/yüklü/.test(t), t);
    ok('iPhone Safari: düğme yok', !(await inB(p)));
    ok('hata yok (iPhone)', !errs.length, errs.join('|')); await ctx.close(); }

  await b.close(); srv.close();
  console.log(res.join('\n')); console.log(res.some(r => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL OK');
})();
