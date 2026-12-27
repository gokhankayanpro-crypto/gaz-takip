// Tests for: the 3B and Sade looks, the colour choice, the reading streak, the celebration after a reading on target,
// the link to Ödeme Takibi, and 360 px layouts in every look.
// Usage: node tools/test/gorunum.js <app-root> [screenshot-folder]
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { yeniNo, bol, serve, NOW, WX, DAY, IST, baseS, R1, readings } = require('./harness.js');

const root = path.resolve(process.argv[2]), shots = process.argv[3], YENI = yeniNo(root);
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const res = []; const ok = (n, c, i) => res.push([c ? 'OK  ' : 'FAIL', n, i == null ? '' : String(i)]);
const seedOf = (S, R, extra) => Object.assign({ 'gaz-takip-v1': JSON.stringify({ S, R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': YENI, 'gt-bk': String(NOW) }, extra || {});

let b, url;
const open = async (seed, o) => {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.viewport || { width: 412, height: 915 }, deviceScaleFactor: o.dsf || 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: o.dark ? 'dark' : 'light', reducedMotion: o.rm ? 'reduce' : 'no-preference' });
  await ctx.clock.setFixedTime(o.now || NOW);
  await ctx.route(/open-meteo\.com/, r => r.abort());
  await ctx.addInitScript(s => {
    window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; };
    if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); }
  }, seed);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(url); await page.waitForTimeout(o.wait || 700);
  return { page, errs, close: () => ctx.close() };
};
const vis = (page, sel) => page.evaluate(q => { const e = document.querySelector(q); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, id);
const ls = (page, k) => page.evaluate(k2 => localStorage.getItem(k2), k);
const checked = (page, name) => page.evaluate(n => { const r = document.querySelector('input[name=' + n + ']:checked'); return r ? r.value : null; }, name);
const look = page => page.evaluate(() => ({
  media: document.getElementById('t3b').media, theme: document.documentElement.dataset.theme || '',
  metas: [...document.querySelectorAll('meta[name=theme-color]')].map(m => m.content).join(','),
  bg: getComputedStyle(document.body).backgroundColor, card: getComputedStyle(document.querySelector('#bandMain')).backgroundImage.slice(0, 15),
  ink: getComputedStyle(document.body).color
}));
const overflow = page => page.evaluate(() => {
  const W = document.documentElement.clientWidth, out = [];
  const inScroll = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const ox = getComputedStyle(p).overflowX; if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return true; } return false; };
  for (const e of document.querySelectorAll('body *')) {
    if (!e.getClientRects().length) continue;
    const r = e.getBoundingClientRect(); if (r.width < 0.5 || r.height < 0.5) continue;
    if ((r.right > W + 1 || r.left < -1) && !inScroll(e)) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '')) + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
  }
  return { doc: document.documentElement.scrollWidth - W, els: out.slice(0, 6) };
});
const ovOK = o => o.doc <= 0 && !o.els.length;
const segWords = page => page.evaluate(() => {
  const bad = [];
  for (const sp of document.querySelectorAll('.seg span')) {
    if (!sp.getClientRects().length) continue;
    const R = sp.getBoundingClientRect();
    for (const c of sp.children) { const r = c.getBoundingClientRect(); if (r.right > R.right + 1 || c.scrollWidth > c.clientWidth + 1) bad.push(c.textContent); }
  }
  return bad;
});
const openFolds = page => page.evaluate(() => document.querySelectorAll('details').forEach(d => { if (!d.closest('dialog')) { d.removeAttribute('name'); d.open = true; } }));
const addReading = async (page, v) => {
  await page.click('#addB'); await page.waitForTimeout(150);
  await page.fill('#a-v', v); await page.click('#a-s'); await page.waitForTimeout(150);
  if (await page.evaluate(() => document.getElementById('dlg').open)) { await page.click('#a-s'); await page.waitForTimeout(150); }
  await page.waitForTimeout(250);
};

(async () => {
  const srv = await serve(root); url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  b = await chromium.launch();

  /* ---------- the 3B look is the default ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    const L = await look(page);
    ok('A 3B varsayılan: stil sayfası açık, Ayarlar’da 3B ve Otomatik seçili', L.media === 'all' && (await checked(page, 'gor')) === '3b' && (await checked(page, 'renk')) === 'a', JSON.stringify(L));
    ok('A 3B: alev küresi, 3B logo görünüyor; düz logo gizli', await vis(page, '#bandMain .orb') && await vis(page, '.logo.d3') && !(await vis(page, '.logo.n3')));
    ok('A 3B: özet kartı renkli zeminli (gradient)', /gradient/.test(L.card), L.card);
    ok('A 3B: tarayıcı çubuğu rengi 3B zeminiyle aynı', L.metas === '#f4f7fc,#0a1120', L.metas);
    const fills = await page.evaluate(() => [...document.querySelectorAll('#svg path,#svg rect')].map(e => getComputedStyle(e).fill).filter(f => /url/.test(f)).length);
    ok('A 3B: grafikteki sütunlar gölgeli (gradient dolgu)', fills > 10, fills);
    const lg = await page.evaluate(() => getComputedStyle(document.querySelector('.leg i')).backgroundImage);
    ok('A 3B: grafik açıklaması da gölgeli', /gradient/.test(lg), lg);
    ok('A seri: 7 gün üst üste okuma görünüyor', await vis(page, '#stk') && (await txt(page, 'stkT')) === '7 gün üst üste okudun; bu akşam da oku', await txt(page, 'stkT'));
    if (shots) await page.screenshot({ path: path.join(shots, 'g1-3b.png'), fullPage: true });
    // a new reading on target: a short buzz and a burst of light
    await addReading(page, '10654');
    const s1 = await page.evaluate(() => ({ s: document.getElementById('bandMain').dataset.s, burst: !!document.querySelector('#bandMain .burst'), vib: window.__vib }));
    ok('A hedefteki okuma: kutlama ve kısa titreşim', s1.s === 'ok' && s1.burst && s1.vib.length === 1 && s1.vib[0] === 12, JSON.stringify(s1));
    ok('A seri bugün okununca: 8 gündür her gün okudun', (await txt(page, 'stkT')) === '8 gündür her gün okudun', await txt(page, 'stkT'));
    await page.waitForTimeout(1800);
    ok('A kutlama kendiliğinden kalkıyor', !(await page.evaluate(() => !!document.querySelector('.burst'))));
    // editing a reading: no burst, no buzz
    await page.click('#mfix'); await page.waitForTimeout(150); await page.fill('#a-v', '10653'); await page.click('#a-s'); await page.waitForTimeout(150);
    if (await page.evaluate(() => document.getElementById('dlg').open)) { await page.click('#a-s'); await page.waitForTimeout(150); }
    const s2 = await page.evaluate(() => ({ burst: !!document.querySelector('#bandMain .burst'), vib: window.__vib.length }));
    ok('A düzeltmede kutlama yok', !s2.burst && s2.vib === 1, JSON.stringify(s2));
    ok('A hata yok', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- Sade look ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'gorC'); await page.check('input[name=gor][value=sade]', { force: true }); await page.waitForTimeout(200);
    let L = await look(page);
    ok('B Sade seçilince 3B stil kapanıyor', L.media === 'not all' && (await ls(page, 'gt-gorunum')) === 'sade' && L.metas === '#f3f5f9,#0b1017', JSON.stringify(L));
    await page.click('.tab[data-v=takip]'); await page.waitForTimeout(100);
    ok('B Sade: alev küresi ve 3B logo gizli, düz logo görünüyor', !(await vis(page, '#bandMain .orb')) && !(await vis(page, '.logo.d3')) && await vis(page, '.logo.n3'));
    ok('B Sade: özet kartı düz', (await look(page)).card === 'none', (await look(page)).card);
    const fills = await page.evaluate(() => [...document.querySelectorAll('#svg path,#svg rect')].map(e => getComputedStyle(e).fill).filter(f => /url/.test(f)).length);
    ok('B Sade: grafik sütunları düz renk', fills === 0, fills);
    ok('B Sade: seri yine görünüyor', await vis(page, '#stk'));
    await page.reload(); await page.waitForTimeout(600);
    L = await look(page);
    ok('B yeniden açılınca Sade kalıyor', L.media === 'not all' && (await checked(page, 'gor')) === 'sade', JSON.stringify(L));
    // a new reading on target in Sade: a buzz, but no burst
    await addReading(page, '10654');
    const s1 = await page.evaluate(() => ({ burst: !!document.querySelector('.burst'), vib: window.__vib.length }));
    ok('B Sade: hedefte okuma kutlamasız, titreşim var', !s1.burst && s1.vib === 1, JSON.stringify(s1));
    if (shots) await page.screenshot({ path: path.join(shots, 'g2-sade.png'), fullPage: true });
    await page.click('.tab[data-v=ayar]'); await bol(page, 'gorC'); await page.check('input[name=gor][value="3b"]', { force: true }); await page.waitForTimeout(150);
    ok('B 3B’ye dönünce ayar siliniyor', (await look(page)).media === 'all' && (await ls(page, 'gt-gorunum')) === null);
    ok('B hata yok', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- reduced motion: no burst, no floating ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1), { rm: true });
    const an = await page.evaluate(() => getComputedStyle(document.querySelector('.orb')).animationName);
    await addReading(page, '10654');
    ok('C hareket azaltılmışsa kutlama ve süzülme yok', !(await page.evaluate(() => !!document.querySelector('.burst'))) && an === 'none', an);
    ok('C hata yok', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- colours ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'gorC'); await page.check('input[name=renk][value=d]', { force: true }); await page.waitForTimeout(200);
    let L = await look(page);
    ok('D Koyu seçilince koyu renk (telefon açıkken bile)', L.theme === 'dark' && L.metas === '#0a1120,#0a1120' && (await ls(page, 'gt-renk')) === 'd' && L.ink === 'rgb(233, 238, 246)', JSON.stringify(L));
    await page.reload(); await page.waitForTimeout(600);
    ok('D yeniden açılınca koyu kalıyor', (await look(page)).theme === 'dark' && (await checked(page, 'renk')) === 'd');
    await page.click('.tab[data-v=ayar]'); await bol(page, 'gorC'); await page.check('input[name=renk][value=a]', { force: true }); await page.waitForTimeout(150);
    L = await look(page);
    ok('D Otomatik seçilince telefona uyuyor, ayar siliniyor', L.theme === '' && (await ls(page, 'gt-renk')) === null && L.ink === 'rgb(16, 24, 40)', JSON.stringify(L));
    ok('D hata yok', !errs.length, errs.join(' | ')); await close(); }
  { const { page, errs, close } = await open(seedOf(baseS(), R1, { 'gt-renk': 'l', 'gt-gorunum': 'sade' }), { dark: true });
    const L = await look(page);
    ok('D Açık seçiliyse telefon koyuyken de açık; Sade’de düz renkler', L.theme === 'light' && L.metas === '#f3f5f9,#f3f5f9' && L.ink === 'rgb(16, 24, 40)' && L.media === 'not all', JSON.stringify(L));
    ok('D hata yok (açık)', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- streak edge cases ---------- */
  { const R2 = readings(10600, IST('2026-12-08T21:00:00'), [7, 8]);
    let r = await open(seedOf(baseS(), R2));
    ok('E 2 günlük seri gösterilmiyor', !(await vis(r.page, '#stk'))); await r.close();
    const R3 = readings(10600, IST('2026-12-04T21:00:00'), [7, 8, 7, 8]); // Dec 4–7: the run ended two days ago
    r = await open(seedOf(baseS(), R3));
    ok('E iki gün okunmayınca seri sıfırlanıyor', !(await vis(r.page, '#stk'))); await r.close();
    const R4 = R1.concat([{ id: 'x1', v: 10648.5, t: IST('2026-12-09T08:00:00'), c: IST('2026-12-09T08:00:00') }]); // two readings on one day count once
    r = await open(seedOf(baseS(), R4));
    ok('E aynı gün iki okuma tek gün sayılıyor', (await txt(r.page, 'stkT')) === '7 gün üst üste okudun; bu akşam da oku', await txt(r.page, 'stkT')); await r.close(); }

  /* ---------- settings: link, wipe keeps the look ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1, { 'gt-gorunum': 'sade', 'gt-renk': 'd' }));
    await page.click('.tab[data-v=ayar]');
    const a = await page.evaluate(() => { const e = document.getElementById('otLink'); return e && [e.getAttribute('href'), e.target, e.rel, e.textContent.includes('Ödeme Takibi')]; });
    ok('F Ödeme Takibi bağlantısı Ayarlar’da', a && a[0] === 'https://gokhankayanpro-crypto.github.io/odeme-takibi/' && a[1] === '_blank' && /noopener/.test(a[2]) && a[3], JSON.stringify(a));
    await bol(page, 'yedC');
    await page.click('#wipe'); await page.waitForTimeout(150); await page.click('#cd-y'); await page.waitForTimeout(400);
    ok('F Tüm verileri sil görünüm ayarlarını korur', (await ls(page, 'gt-gorunum')) === 'sade' && (await ls(page, 'gt-renk')) === 'd' && (await ls(page, 'gaz-takip-v1')) === null);
    ok('F hata yok', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- what is new ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1, { 'gt-yeni': '5' }));
    ok('G yenilikler kartı fotoğraftan okumayı, kısa Ayarlar’ı ve Ay Sonu’nu anlatıyor, öncekiler katlı', await vis(page, '#yeni') && /Fotoğraftan oku.*Kısa Ayarlar.*Ay Sonu/.test(await txt(page, 'yeni')) && await page.evaluate(() => !document.querySelector('#yeni details.yold').open));
    ok('G hata yok', !errs.length, errs.join(' | ')); await close(); }

  /* ---------- 360 px in every look ---------- */
  for (const [gor, dark, yz] of [['sade', false, false], ['sade', true, true], ['3b', true, true], ['3b', false, true]]) {
    const ex = Object.assign({ 'gt-kur': '', 'gt-yeni': '' }, gor === 'sade' ? { 'gt-gorunum': 'sade' } : {}, yz ? { 'gt-yazi': 'b' } : {});
    const { page, errs, close } = await open(seedOf(baseS({ away: [{ a: IST('2026-12-20T00:00:00'), b: IST('2026-12-25T00:00:00') }] }), R1, ex), { viewport: { width: 360, height: 780 }, dark });
    const tag = gor + ' ' + (dark ? 'koyu' : 'açık') + ' ' + (yz ? 'büyük' : 'normal');
    for (const v of ['takip', 'gecmis', 'gorev', 'ayar']) {
      if (v !== 'takip') await page.click('.tab[data-v=' + v + ']');
      await openFolds(page); await page.waitForTimeout(120);
      const o = await overflow(page), sw = await segWords(page);
      ok('H 360 px ' + tag + ' ' + v + ': taşma yok, seçenekler düzgün', ovOK(o) && !sw.length, JSON.stringify(o) + ' ' + sw.join(', '));
    }
    if (shots && gor === '3b' && dark) { await page.click('.tab[data-v=ayar]'); await page.evaluate(() => document.getElementById('gorC').scrollIntoView({ block: 'center' })); await page.screenshot({ path: path.join(shots, 'g3-gorunum-koyu-buyuk.png') }); }
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.tab,.add')].map(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }));
    ok('H 360 px ' + tag + ': alt menü sığıyor', tabs.length === 5 && tabs.every(Boolean), JSON.stringify(tabs));
    ok('H 360 px ' + tag + ': hata yok', !errs.length, errs.join(' | ')); await close();
  }
  for (const gor of ['3b', 'sade']) {
    const { page, errs, close } = await open(gor === 'sade' ? { 'gt-gorunum': 'sade' } : {}, { viewport: { width: 360, height: 780 } });
    const o = await overflow(page);
    ok('H 360 px ilk kurulum ' + gor + ': taşma yok, ' + (gor === '3b' ? '3B sayaç çizimi' : 'düz simge'), await vis(page, '#v-kur') && ovOK(o) && await vis(page, gor === '3b' ? '.khead .kart' : '.khead svg.n3') && !(await vis(page, gor === '3b' ? '.khead svg.n3' : '.khead .kart')), JSON.stringify(o));
    if (shots && gor === '3b') await page.screenshot({ path: path.join(shots, 'g4-kurulum.png') });
    ok('H ilk kurulum ' + gor + ' hata yok', !errs.length, errs.join(' | ')); await close();
  }

  await b.close(); srv.close();
  for (const r of res) console.log(r[0], r[1], r[2] ? '— ' + r[2].slice(0, 240) : '');
  console.log(res.filter(r => r[0] !== 'OK  ').length ? 'SOME FAILED' : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
