// Tests for: more than one gas meter (Ayarlar › Sayaçlar), the meter chip in the header, switching, adding, renaming,
// deleting with undo, backup and restore of every meter, wiping, the limit usage percent and the reading coverage card.
// Usage: node tools/test/sayaclar.js <app-root> [screenshot-folder]
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { yeniNo, bol, serve, NOW, WX, IST, baseS, R1, readings } = require('./harness.js');

const root = path.resolve(process.argv[2]), shots = process.argv[3], YENI = yeniNo(root);
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const res = []; const ok = (n, c, i) => res.push([c ? 'OK  ' : 'FAIL', n, i == null ? '' : String(i)]);
const data = (S, R) => JSON.stringify({ S, R, done: {} });
const common = { 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-yeni': YENI };
const one = Object.assign({ 'gaz-takip-v1': data(baseS(), R1), 'gt-kur': '1' }, common);
/* two meters: Ev is open, Yazlık (Muğla, two readings) waits in its slot with its own setup-card flag */
const yS = Object.assign(baseS(), { il: 'Muğla', ser: 'Y-55' }), yR = readings(2300, IST('2026-12-03T21:00:00'), [1, 2]);
const two = Object.assign({}, one, { 'gt-sayac': JSON.stringify({ cur: 'a', list: [{ id: 'a', ad: 'Ev' }, { id: 'y', ad: 'Yazlık' }] }), 'gaz-takip-v1@y': JSON.stringify({ d: data(yS, yR), k: {} }) });

let b, url;
const open = async (seed, o) => {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.viewport || { width: 412, height: 915 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: o.dark ? 'dark' : 'light', acceptDownloads: true });
  await ctx.clock.setFixedTime(NOW);
  await ctx.route(/open-meteo\.com/, r => r.abort());
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); } }, seed);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(url); await page.waitForTimeout(700);
  return { page, errs, close: () => ctx.close() };
};
const vis = (page, sel) => page.evaluate(q => { const e = document.querySelector(q); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? (e.innerText || e.textContent).replace(/\s+/g, ' ').trim() : null; }, id);
const ls = (page, k) => page.evaluate(k2 => localStorage.getItem(k2), k);
const tab = async (page, v) => { await page.click('.tab[data-v=' + v + ']'); await page.waitForTimeout(250); };
const rows = page => page.$$eval('#sayL .mrow', a => a.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
const reload = async page => { await page.waitForLoadState('load'); await page.waitForTimeout(900); };
const overflow = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.getClientRects().length) continue;
    const r = e.getBoundingClientRect(); if (r.width < 0.5 || r.height < 0.5) continue;
    if (r.right > W + 1 || r.left < -1) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]) + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
  }
  return { doc: document.documentElement.scrollWidth - W, els: out.slice(0, 6) };
});

(async () => {
  const srv = await serve(root); url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  b = await chromium.launch();

  /* A: one meter — nothing new in the way: no chip, one row, the add button */
  {
    const { page, errs, close } = await open(one);
    ok('A tek sayaç: başlıkta sayaç düğmesi yok', !(await vis(page, '#msw')));
    ok('A Özet: limit kullanım yüzdesi', /^kullanım %\d+$/.test(await txt(page, 'kalP')), await txt(page, 'kalP'));
    ok('A Özet: şu ana kadar Sm³ karşılığı', /Sm³ · yaklaşık/.test(await txt(page, 'f1s')), await txt(page, 'f1s'));
    await tab(page, 'gecmis');
    ok('A Geçmiş: okuma kapsamı kartı, her gün okunmuş', (await vis(page, '#kap')) && (await txt(page, 'kapS')) === 'Tam' && /Okumasız gün yok/.test(await txt(page, 'kapL')), await txt(page, 'kapL'));
    await tab(page, 'ayar'); await bol(page, 'sayC');
    const r = await rows(page);
    ok('A Ayarlar › Sayaçlar: tek satır, açık, il ve son okuma', r.length === 1 && /^Ev Denizli · son okuma 9 Aralık, 10\.648 m³ Açık$/.test(r[0]), JSON.stringify(r));
    ok('A yeni sayaç düğmesi ve açıklama', (await vis(page, '#sayAdd')) && (await vis(page, '#sayH')));
    ok('A hata yok', !errs.length, errs.join(' | ')); await close();
  }

  /* B: coverage with a missing day and a reading lower than the one before */
  {
    const R = readings(10600, IST('2026-12-03T21:00:00'), [1.6, 7.4, 8.1]).concat([{ id: 'x1', v: 10625, t: IST('2026-12-08T21:00:00') }, { id: 'x2', v: 10622, t: IST('2026-12-09T21:00:00') }]);
    const { page, errs, close } = await open(Object.assign({}, one, { 'gaz-takip-v1': data(baseS(), R) }));
    await tab(page, 'gecmis');
    const l = await txt(page, 'kapL');
    ok('B kapsam: eksik günler ve geriye giden okuma sayılıyor', (await txt(page, 'kapS')) === 'Kontrol et' && /Okumasız gün 2 gün: 6 Aralık, 7 Aralık/.test(l) && /Geriye giden okuma 1: 9 Aralık/.test(l), l);
    ok('B kapsam: ne yapılacağı yazıyor', /Sayaç geriye gitmez/.test(await txt(page, 'kapN')));
    ok('B hata yok', !errs.length, errs.join(' | ')); await close();
  }

  /* C: two meters — chip, switching both ways, each keeps its own data and flags */
  {
    const { page, errs, close } = await open(two);
    ok('C iki sayaç: başlıkta “Ev” düğmesi', (await vis(page, '#msw')) && (await txt(page, 'mswT')) === 'Ev');
    await page.click('#msw'); await page.waitForTimeout(200);
    const sw = await page.$$eval('#swL .mrow', a => a.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    ok('C seçim penceresi iki sayacı gösteriyor', sw.length === 2 && /^Yazlık Muğla · son okuma 4 Aralık, 2\.303 m³$/.test(sw[1]), JSON.stringify(sw));
    await page.click('#swL button.mrow'); await reload(page);
    ok('C Yazlık açıldı: il Muğla, okumaları kendi', (await txt(page, 'mswT')) === 'Yazlık' && /^Muğla/.test(await txt(page, 'per')) && JSON.parse(await ls(page, 'gaz-takip-v1')).R.length === 2, await txt(page, 'per'));
    ok('C geçiş bildirildi', /Yazlık sayacı açıldı/.test(await txt(page, 'toast')), await txt(page, 'toast'));
    ok('C Ev bekliyor, kurulum kartı bayrağı Ev’le gitti', JSON.parse(JSON.parse(await ls(page, 'gaz-takip-v1@a')).d).R.length === 7 && JSON.parse(await ls(page, 'gaz-takip-v1@a')).k['gt-kur'] === '1' && (await ls(page, 'gt-kur')) === null);
    await tab(page, 'ayar'); await bol(page, 'sayC');
    await page.click('#sayL button.mrow'); await reload(page);
    ok('C Ev’e geri dönüldü, 7 okuma yerinde', (await txt(page, 'mswT')) === 'Ev' && JSON.parse(await ls(page, 'gaz-takip-v1')).R.length === 7 && (await ls(page, 'gt-kur')) === '1' && (await ls(page, 'gaz-takip-v1@a')) === null);

    /* rename */
    await tab(page, 'ayar'); await bol(page, 'sayC');
    await page.click('#sayL .mact .sm'); await page.waitForTimeout(150);
    await page.fill('#md-i', 'Yazlık'); await page.click('#md-y'); await page.waitForTimeout(150);
    ok('C aynı ad reddedildi', (await vis(page, '#md-e')) && /zaten var/.test(await txt(page, 'md-e')));
    await page.fill('#md-i', 'Bizim ev'); await page.click('#md-y'); await page.waitForTimeout(200);
    ok('C ad değişti', (await txt(page, 'mswT')) === 'Bizim ev' && /^Bizim ev /.test((await rows(page))[0]));

    /* backup carries both meters */
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('bkDl').click())]);
    const bk = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok('C yedek iki sayacı taşıyor', bk.sayac && bk.sayac.list.length === 2 && bk.sayac.data.y && JSON.parse(bk.sayac.data.y.d).S.il === 'Muğla' && bk.R.length === 7, JSON.stringify(bk.sayac && bk.sayac.list));
    fs.writeFileSync(path.join(require('os').tmpdir(), 'gt-iki-sayac.json'), JSON.stringify(bk));

    /* delete the waiting meter, then undo */
    await page.$$eval('#sayL .mact .sm', a => a[1].click()); await page.waitForTimeout(150);
    await page.click('#cd-y'); await page.waitForTimeout(200);
    ok('C Yazlık silindi, başlık düğmesi gizlendi', (await rows(page)).length === 1 && !(await vis(page, '#msw')) && (await ls(page, 'gaz-takip-v1@y')) === null);
    await page.click('#toast button'); await page.waitForTimeout(200);
    ok('C geri alındı', (await rows(page)).length === 2 && (await vis(page, '#msw')) && JSON.parse((await ls(page, 'gaz-takip-v1@y'))).d.includes('Muğla'));

    /* add a third meter: setup screen with a way back */
    await page.click('#sayAdd'); await page.waitForTimeout(150);
    await page.fill('#md-i', 'Annemin evi'); await page.click('#md-y'); await reload(page);
    ok('C yeni sayaç: kurulum ekranı, “Yeni sayaç: Annemin evi”', (await vis(page, '#v-kur')) && (await txt(page, 'kMetT')) === 'Yeni sayaç: Annemin evi' && (await txt(page, 'mswT')) === 'Annemin evi');
    const o = await overflow(page);
    ok('C kurulum ekranı taşmıyor', o.doc <= 0 && !o.els.length, JSON.stringify(o));
    await page.click('#kMetB'); await reload(page);
    ok('C “Diğer sayaca dön” önceki sayacı açtı', (await txt(page, 'mswT')) === 'Bizim ev' && !(await vis(page, '#v-kur')));
    await tab(page, 'ayar'); await bol(page, 'sayC');
    ok('C üçüncü sayaç kurulum bekliyor', /Annemin evi Kurulum bekliyor/.test((await rows(page)).join('|')), JSON.stringify(await rows(page)));
    ok('C hata yok', !errs.length, errs.join(' | ')); await close();
  }

  /* D: a phone with one meter restores the two-meter backup */
  {
    const { page, errs, close } = await open(one);
    await tab(page, 'ayar'); await bol(page, 'sayC');
    await page.setInputFiles('#bkFile', path.join(require('os').tmpdir(), 'gt-iki-sayac.json')); await page.waitForTimeout(200);
    ok('D yükleme sorusu bütün sayaçları söylüyor', /bütün sayaçların yerine yedektekiler gelir \(2 sayaç/.test(await txt(page, 'cd-t')), await txt(page, 'cd-t'));
    await page.click('#cd-y'); await page.waitForTimeout(400);
    ok('D iki sayaç geldi', (await rows(page)).length === 2 && (await txt(page, 'mswT')) === 'Bizim ev' && JSON.parse(await ls(page, 'gaz-takip-v1@y')).d.includes('Muğla'), JSON.stringify(await rows(page)));
    /* wiping removes every meter */
    await page.evaluate(() => document.getElementById('wipe').click()); await page.waitForTimeout(150);
    ok('D silme sorusu bütün sayaçları söylüyor', /^Bütün sayaçların okumaları/.test(await txt(page, 'cd-t')));
    await page.click('#cd-y'); await page.waitForTimeout(300);
    ok('D hepsi silindi', (await ls(page, 'gaz-takip-v1@y')) === null && (await ls(page, 'gt-sayac')) === null && (await vis(page, '#v-kur')) && !(await vis(page, '#msw')));
    ok('D hata yok', !errs.length, errs.join(' | ')); await close();
  }

  /* E: 360 px with a long meter name, light and dark */
  for (const dark of [false, true]) {
    const s = Object.assign({}, two, { 'gt-sayac': JSON.stringify({ cur: 'a', list: [{ id: 'a', ad: 'Annemin Bodrum’daki evi' }, { id: 'y', ad: 'Yazlık' }] }) });
    const { page, errs, close } = await open(s, { viewport: { width: 360, height: 780 }, dark });
    for (const v of ['takip', 'gecmis', 'ayar']) {
      await tab(page, v); await page.evaluate(() => document.querySelectorAll('details').forEach(d => { if (!d.closest('dialog')) { d.removeAttribute('name'); d.open = true; } }));
      const o = await overflow(page); ok('E 360 px ' + (dark ? 'koyu ' : '') + v + ': taşma yok', o.doc <= 0 && !o.els.length, JSON.stringify(o));
      if (shots && !dark) await page.screenshot({ path: path.join(shots, 's-' + v + '.png'), fullPage: v !== 'takip' });
    }
    await page.click('#msw'); await page.waitForTimeout(200);
    const o = await overflow(page); ok('E 360 px ' + (dark ? 'koyu ' : '') + 'seçim penceresi taşmıyor', o.doc <= 0 && !o.els.length, JSON.stringify(o));
    if (shots && !dark) await page.screenshot({ path: path.join(shots, 's-secim.png') });
    ok('E hata yok', !errs.length, errs.join(' | ')); await close();
  }

  await b.close(); srv.close();
  for (const r of res) console.log(r[0], r[1], r[2] ? '— ' + r[2].slice(0, 240) : '');
  console.log(res.filter(r => r[0] !== 'OK  ').length ? 'SOME FAILED' : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
