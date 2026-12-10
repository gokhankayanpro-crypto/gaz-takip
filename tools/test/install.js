// "Ana ekrana ekle": a flag from an earlier install must not hide the button. Usage: node tools/test/install.js <app-root>
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { serve, SCEN, NOW, WX } = require('./harness.js');
(async () => {
  const root = path.resolve(process.argv[2]), srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8')), res = [];
  const ok = (n, c, i) => res.push((c ? 'OK   ' : 'FAIL ') + n + (i ? ' — ' + i : ''));
  const b = await chromium.launch();
  for (const standalone of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
    await ctx.clock.setFixedTime(NOW); await ctx.route(/open-meteo\.com/, r => r.abort());
    const seed = { 'gaz-takip-v1': JSON.stringify({ S: SCEN.normal.S, R: SCEN.normal.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '4', 'gt-inst': '1' };
    await ctx.addInitScript(([s, sa]) => { if (sa) Object.defineProperty(navigator, 'standalone', { get: () => true }); if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, [seed, standalone]);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(700); await p.click('.tab[data-v=ayar]');
    const t = () => p.evaluate(() => document.getElementById('inT').textContent), btn = () => p.evaluate(() => !document.getElementById('inB').hidden);
    if (standalone) ok('simgeden açılınca "yüklü"', /yüklü/.test(await t()), await t());
    else {
      ok('tarayıcıda eski bayrak: "yüklü" demiyor, kurma yolunu söylüyor', !/bu telefonda yüklü/.test(await t()) && /Daha önce yüklediysen.*simge yoksa tarayıcının menüsünden/.test(await t()), await t());
      await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { }; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(e); });
      await p.waitForTimeout(200);
      ok('tarayıcı kurmayı teklif edince düğme görünüyor', await btn(), await t());
      ok('eski bayrak silindi', (await p.evaluate(() => localStorage.getItem('gt-inst'))) === null);
    }
    ok('hata yok (' + (standalone ? 'simge' : 'tarayıcı') + ')', !errs.length, errs.join('|'));
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(res.join('\n')); console.log(res.some(r => r.startsWith('FAIL')) ? 'SOME FAILED' : 'ALL OK');
})();
