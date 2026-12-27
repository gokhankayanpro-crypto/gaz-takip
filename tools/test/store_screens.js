const { chromium } = require('playwright');
const { yeniNo, serve, SCEN, NOW, WX } = require('./harness.js');
const fs = require('fs'), path = require('path');
(async () => {
  const root = path.resolve(process.argv[2]), out = process.argv[3], srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
  const b = await chromium.launch();
  for (const [name, seed] of [['takip', { 'gaz-takip-v1': JSON.stringify({ S: SCEN.normal.S, R: SCEN.normal.R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX)), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': yeniNo(root), 'gt-bk': String(NOW) }], ['kurulum', {}]]) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: 'light' });
    await ctx.clock.setFixedTime(NOW); await ctx.route(/open-meteo\.com/, r => r.abort());
    await ctx.addInitScript(s => { for (const k in s) localStorage.setItem(k, s[k]); }, seed);
    const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(900);
    await p.screenshot({ path: path.join(out, name + '.png') });
    await ctx.close();
  }
  await b.close(); srv.close();
})();
