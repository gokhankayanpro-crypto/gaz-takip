// "Telefona ekle": a flag from an earlier install must not say "installed" or hide the steps; without an install offer the steps are shown. Usage: node tools/test/install.js <app-root>
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { bol, serve, SCEN, NOW, WX } = require('./harness.js');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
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
  const card = p => p.evaluate(() => { const g = id => document.getElementById(id), v = id => !g(id).hidden && g(id).getClientRects().length > 0; return { card: v('inC'), steps: [...g('inL').children].filter(() => v('inL')).map(l => l.textContent), chrome: v('inCh') ? g('inCh').getAttribute('href') : null, away: v('inA') ? g('inA').textContent : '', note: v('inN') ? g('inN').textContent : '' }; });
  const kc = p => p.evaluate(() => ({ card: !document.getElementById('kurC').hidden, step: !document.getElementById('kc-in').hidden, btn: !document.getElementById('kc-inB').hidden, lbl: document.getElementById('kc-inB').textContent, txt: document.getElementById('kc-inT').textContent }));
  const fire = (p, outcome) => p.evaluate(o => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: o }); dispatchEvent(e); }, outcome);

  // 1. browser tab, stale flag from an earlier install
  { const { ctx, p, errs } = await open(seedOf({ 'gt-inst': '1' }), false);
    const k0 = await kc(p);
    ok('bayrak kartı gizlemiyor, kurulum adımı ve "Nasıl eklenir?" açık', k0.card && k0.step && k0.btn && k0.lbl === 'Nasıl eklenir?', JSON.stringify(k0));
    ok('kartta "yüklü" yok, yeniden ekleme yolu var', !/yüklü/.test(k0.txt) && /^Daha önce eklediysen ana ekrandaki Gaz Takip simgesinden aç; simge yoksa yeniden ekle\. Ana ekrana simge olarak ekle/.test(k0.txt), k0.txt);
    await p.click('#kc-inB'); await p.waitForTimeout(400);
    ok('"Nasıl eklenir?" Ayarlar’daki Telefona ekle bölümünü açıyor', await p.evaluate(() => !document.getElementById('v-ayar').hidden) && (await card(p)).card);
    const c0 = await card(p);
    ok('ayarlarda "yüklü" demiyor, adım adım kurma yolu', !/yüklü/.test(await inT(p)) && /simge yoksa şöyle ekle:$/.test(await inT(p)) && c0.steps.length === 3 && /⋮/.test(c0.steps[0]) && /“Ana ekrana ekle” ya da “Uygulamayı yükle”/.test(c0.steps[1]), await inT(p) + ' | ' + c0.steps.join(' / '));
    ok('ayarlarda düğme yok (teklif gelmeden); Android değil: Chrome düğmesi yok', !(await inB(p)) && c0.chrome === null && !c0.away && /zaten yüklü/.test(c0.note), JSON.stringify(c0));
    await fire(p, 'dismissed'); await p.waitForTimeout(200);
    ok('tarayıcı kurmayı teklif edince ayarlarda düğme görünüyor', await inB(p), await inT(p));
    ok('teklif gelince metin "yüklü" demiyor, adımlar gizli', !/yüklü/.test(await inT(p)) && /^Tek dokunuşla ana ekrana ekle/.test(await inT(p)) && !(await card(p)).steps.length && !(await card(p)).note, await inT(p));
    ok('eski bayrak silindi', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === null);
    await p.click('.tab[data-v=takip]'); await p.waitForTimeout(100);
    const k1 = await kc(p);
    ok('Kurulumu tamamla kartında düğme "Telefona ekle"', k1.card && k1.step && k1.btn && k1.lbl === 'Telefona ekle' && !/yüklü/.test(k1.txt), JSON.stringify(k1));
    await p.click('#kc-inB'); await p.waitForTimeout(200);
    ok('düğme tarayıcının kurma penceresini açıyor', (await p.evaluate(() => window.__prompted)) === 1);
    ok('vazgeçilince bayrak yazılmıyor, düğme yeniden "Nasıl eklenir?"', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === null && (await kc(p)).lbl === 'Nasıl eklenir?');
    await fire(p, 'accepted'); await p.waitForTimeout(150); await p.click('#kc-inB'); await p.waitForTimeout(200);
    ok('kabul edilince bayrak yazılıyor', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === '1');
    ok('hata yok (tarayıcı)', !errs.length, errs.join('|')); await ctx.close(); }

  // 2. opened from the home-screen icon
  { const { ctx, p, errs } = await open(seedOf({ 'gt-inst': '1' }), true);
    ok('simgeden açılınca kartta kurulum adımı yok', !(await kc(p)).step);
    await p.click('.tab[data-v=ayar]');
    ok('simgeden açılınca Ayarlar’da Telefona ekle bölümü yok', !(await card(p)).card);
    ok('hata yok (simge)', !errs.length, errs.join('|')); await ctx.close(); }

  // 3. iPhone Safari, no install offer: manual steps with the Share button
  { const { ctx, p, errs } = await open(seedOf(), false, { userAgent: IPHONE });
    await p.click('.tab[data-v=ayar]'); await bol(p, 'inC');
    const t = await inT(p), c = await card(p);
    ok('iPhone Safari: Paylaş › Ana Ekrana Ekle › Ekle adımları', !/yüklü/.test(t) && c.steps.length === 3 && /^Paylaş düğmesine dokun \(kare ve yukarı ok/.test(c.steps[0]) && /“Ana Ekrana Ekle”/.test(c.steps[1]) && /“Ekle”/.test(c.steps[2]), c.steps.join(' / '));
    ok('iPhone Safari: kayıtlar ayrı uyarısı var, düğme yok', /Safari’deki kayıtları görmez/.test(c.note) && !(await inB(p)) && c.chrome === null, c.note);
    ok('hata yok (iPhone)', !errs.length, errs.join('|')); await ctx.close(); }

  // 4. Android, no install offer (opened inside another app, or Chrome has not offered yet): steps and "Chrome’da aç"
  { const { ctx, p, errs } = await open(seedOf(), false, { userAgent: ANDROID, isMobile: true, hasTouch: true });
    const k = await kc(p);
    ok('Android: kurulum kartında "Nasıl eklenir?"', k.card && k.step && k.lbl === 'Nasıl eklenir?', JSON.stringify(k));
    await p.click('#kc-inB'); await p.waitForTimeout(400);
    const c = await card(p);
    ok('Android: adımlar ⋮ › Ana ekrana ekle', c.card && c.steps.length === 3 && /⋮/.test(c.steps[0]), c.steps.join(' / '));
    ok('Android: başka uygulamanın içinde açıldıysa "Chrome’da aç"', /başka bir uygulamanın \(Claude, WhatsApp, Gmail\) içinde/.test(c.away) && /^intent:\/\/127\.0\.0\.1:\d+\/index\.html#Intent;scheme=https;package=com\.android\.chrome;S\.browser_fallback_url=/.test(c.chrome || ''), c.chrome);
    ok('Android: Samsung İnternet yolu', /Samsung İnternet’te: alttaki ≡ menüsü › “Sayfayı ekle” › “Ana ekran”/.test(c.note), c.note);
    await fire(p, 'dismissed'); await p.waitForTimeout(200);
    const c2 = await card(p);
    ok('Android: teklif gelince tek düğme, adımlar ve Chrome düğmesi gizli', (await inB(p)) && !c2.steps.length && c2.chrome === null && !c2.away, JSON.stringify(c2));
    ok('hata yok (Android)', !errs.length, errs.join('|')); await ctx.close(); }

  await b.close(); srv.close();
  console.log(res.join('\n')); console.log(res.some(r => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL OK');
})();
