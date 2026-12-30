// Tests for: the bill step in "Kurulumu tamamla", the backup reminder, days away from home, the target choice and large text.
// Usage: node tools/test/kullanislilik.js <app-root>
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { bol, serve, NOW, WX, IST, DAY, baseS, R1, readings } = require('./harness.js');

const root = path.resolve(process.argv[2]);
const tar = JSON.parse(fs.readFileSync(path.join(root, 'veri/tarife.json'), 'utf8'));
const res = []; const ok = (n, c, i) => res.push([c ? 'OK  ' : 'FAIL', n, i == null ? '' : String(i)]);
const seedOf = (S, R, extra) => Object.assign({ 'gaz-takip-v1': JSON.stringify({ S, R, done: {} }), 'gt-wx': JSON.stringify(Object.assign({}, WX, { fc: NOW, ar: NOW })), 'gt-tarife': JSON.stringify({ at: NOW, d: tar }), 'gt-help': '1', 'gt-kur': '1', 'gt-yeni': '5' }, extra || {});
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const num = s => parseFloat(String(s).replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-test-'));

let b, url;
const open = async (seed, o) => {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.viewport || { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block', colorScheme: o.dark ? 'dark' : 'light', userAgent: o.ua });
  await ctx.clock.setFixedTime(o.now || NOW);
  await ctx.route(/open-meteo\.com/, r => r.abort());
  if (o.route) await ctx.route(/veri\/tarife\.json/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o.route) }));
  await ctx.addInitScript(([s, f]) => {
    if (f.standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (f.share) { Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true }); Object.defineProperty(navigator, 'share', { value: async d => { window.__shared = d.files.map(x => x.name + ' ' + x.size); }, configurable: true }); }
    if (!sessionStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded', '1'); }
  }, [seed, { standalone: !!o.standalone, share: !!o.share }]);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/open-meteo|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(url); await page.waitForTimeout(o.wait || 700);
  return { page, errs, close: () => ctx.close() };
};
const txt = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, id);
const vis = (page, id) => page.evaluate(i => { const e = document.getElementById(i); return !!e && !e.hidden && e.offsetParent !== null; }, id);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('gaz-takip-v1')));
const ls = (page, k) => page.evaluate(k2 => localStorage.getItem(k2), k);
const table = page => page.evaluate(() => [...document.querySelectorAll('#tb tr')].map(tr => [...tr.children].map(td => td.textContent)));
const toastT = page => page.evaluate(() => document.getElementById('toast').textContent);
const checked = (page, name) => page.evaluate(n => { const r = document.querySelector('input[name=' + n + ']:checked'); return r ? r.value : null; }, name);
/* horizontal overflow: the page itself, and any visible element sticking out of the viewport (outside scroll boxes) */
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
    for (const c of sp.children) {
      const tn = c.firstChild; if (!tn || tn.nodeType !== 3) continue;
      let i = 0;
      for (const w of tn.textContent.split(' ')) {
        const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + w.length);
        const rs = [...r.getClientRects()].filter(x => x.width > 0.5);
        if (rs.length > 1) bad.push('bölündü: ' + w);
        if (rs.some(x => x.right > R.right + 0.5)) bad.push('kutudan taştı: ' + w);
        i += w.length + 1;
      }
    }
  }
  return bad;
});
const openFolds = page => page.evaluate(() => { document.querySelectorAll('details').forEach(d => { if (!d.closest('dialog')) { d.removeAttribute('name'); d.open = true; } }); });

(async () => {
  const srv = await serve(root); url = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  b = await chromium.launch();
  const S0 = baseS(), linked = S0.past[1];                       // Nov 3 – Dec 3 bill, its last reading = this period's start, no amount
  const noLinked = baseS({ past: [S0.past[0]] });
  const R12 = readings(10560, IST('2026-11-26T21:00:00'), [0, 6, 7, 6, 7]).map((r, i) => Object.assign(r, { id: 'p' + i })).concat(R1);   // 12 readings
  const aw = (a, b2) => ({ a: IST(a + 'T00:00:00'), b: IST(b2 + 'T00:00:00') + DAY });
  const pd = 8.42 / 1.02, at = r => Math.floor(pd * r * 10) / 10;   // December's daily limit for Denizli, meter m³
  const big = { 'gt-yazi': 'b' };
  /* ONLY=A,B runs only those parts, so the parts can run side by side */
  const only = (process.env.ONLY || '').split(',').filter(Boolean), sec = k => !only.length || only.includes(k);

  /* ---------- A. "Son faturanı tam gir" ---------- */
  if (sec('A')) {
  { const { page, errs, close } = await open(seedOf(noLinked, R1, { 'gt-kur': '', 'gt-rem': '1' }));
    ok('A kart açık, üçüncü adım görünüyor', await vis(page, 'kurC') && await vis(page, 'kc-bill') && !(await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done'))));
    ok('A başlık: iki adım kaldı', (await txt(page, 'kch')) === 'İki adım kaldı', await txt(page, 'kch'));
    const t = await txt(page, 'kc-billT');
    ok('A neden önemli yazıyor', /Tutarı yazılı bir fatura girene kadar TL tahminleri il merkezindeki dağıtım şirketinin \(Enerya Denizli\) fiyatına dayanır\. İlçende başka bir şirket varsa tahminler şaşabilir\./.test(t), t);
    ok('A düğme: Faturayı gir', (await txt(page, 'kc-billB')) === 'Faturayı gir');
    await page.click('#kc-billB'); await page.waitForTimeout(200);
    const f = await page.evaluate(() => ({ open: document.getElementById('bdlg').open, h: document.getElementById('bh').textContent, v: document.getElementById('b-v').value, t: document.getElementById('b-t').value, sv: document.getElementById('b-sv').value, st: document.getElementById('b-st').value, svf: !document.getElementById('b-svf').hidden, focus: document.activeElement.id }));
    ok('A eski fatura formu açılıyor, son endeks ve zaman dönemin başlangıcıyla dolu', f.open && f.h === 'Son faturan' && f.v === '10600' && f.t === '2026-12-03T15:00' && f.sv === '' && f.st === '' && f.svf && f.focus === 'b-sv', JSON.stringify(f));
    await page.fill('#b-sv', '10490'); await page.fill('#b-st', '2026-11-03T15:00'); await page.fill('#b-tl', '1862,52'); await page.fill('#b-sm1', '112,2'); await page.waitForTimeout(100);
    ok('A canlı kontrol: uyumlu', /uyumlu/.test(await txt(page, 'b-chk')), await txt(page, 'b-chk'));
    await page.click('#b-s'); await page.waitForTimeout(400);
    const s = await stored(page), p = s.S.past.find(x => x.et === S0.st);
    ok('A fatura dönemin başlangıcına bağlı kaydedildi', p && p.ev === 10600 && p.sv === 10490 && p.tl === 1862.52 && s.S.st === S0.st && s.S.sv === 10600, JSON.stringify(p));
    ok('A fiyat faturadan öğrenildi', s.S.feeSrc === 'fatura' && Math.abs(s.S.fee - 3.208) < 0.002, s.S.fee + ' ' + s.S.feeSrc);
    ok('A adım tamamlandı', await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done')) && /faturandaki fiyata göre/.test(await txt(page, 'kc-billT')) && (await txt(page, 'kch')) === 'Bir adım kaldı', await txt(page, 'kc-billT'));
    ok('A kart yalnızca bu yüzden gizlenmedi (tarayıcıda, kurulum adımı açık)', await vis(page, 'kurC') && await vis(page, 'kc-in'));
    ok('A hata yok', !errs.length, errs.join(' | ')); await close(); }

  // the linked bill exists without an amount: the step opens it for editing
  { const { page, errs, close } = await open(seedOf(S0, R1, { 'gt-kur': '', 'gt-rem': '1' }));
    ok('A2 düğme: Faturayı tamamla', (await txt(page, 'kc-billB')) === 'Faturayı tamamla');
    await page.click('#kc-billB'); await page.waitForTimeout(200);
    const f = await page.evaluate(() => ({ h: document.getElementById('bh').textContent, v: document.getElementById('b-v').value, sv: document.getElementById('b-sv').value, info: document.getElementById('b-info').textContent }));
    ok('A2 bağlı fatura düzeltme için açılıyor', f.h === 'Faturayı düzelt' && f.v === '10600' && f.sv === '10420' && /Tutarı ve kademe satırlarını da yazarsan/.test(f.info), JSON.stringify(f));
    await page.fill('#b-tl', '4564'); await page.click('#b-s'); await page.waitForTimeout(400);
    const s = await stored(page);
    ok('A2 tutar eklendi, adım tamamlandı', s.S.past.find(x => x.et === S0.st).tl === 4564 && await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done')));
    ok('A2 hata yok', !errs.length, errs.join(' | ')); await close(); }

  // correcting the prefilled time moves the period start (so the bill stays this period's start); a much older bill is refused
  { const { page, errs, close } = await open(seedOf(noLinked, R1, { 'gt-kur': '' }));
    await page.click('#kc-billB'); await page.waitForTimeout(200);
    await page.fill('#b-sv', '10200'); await page.fill('#b-st', '2026-09-03T15:00'); await page.fill('#b-v', '10300'); await page.fill('#b-t', '2026-10-03T15:00'); await page.fill('#b-tl', '900');
    await page.click('#b-s'); await page.waitForTimeout(200);
    ok('A3 çok eski fatura dönemi bitirmiyor', /bugünden önce biterdi/.test(await txt(page, 'b-err')) && await page.evaluate(() => document.getElementById('bdlg').open), await txt(page, 'b-err'));
    await page.fill('#b-sv', '10490'); await page.fill('#b-st', '2026-11-03T14:35'); await page.fill('#b-v', '10600'); await page.fill('#b-t', '2026-12-03T14:35'); await page.fill('#b-tl', '1862,52');
    await page.click('#b-s'); await page.waitForTimeout(400);
    const s = await stored(page);
    ok('A3 saat düzeltilince dönemin başlangıcı da düzeldi', s.S.st === IST('2026-12-03T14:35:00') && s.S.past.some(x => x.et === s.S.st && x.ev === s.S.sv && x.tl === 1862.52), 'st=' + new Date(s.S.st).toISOString());
    ok('A3 toast söylüyor', /dönemin başlangıcı da düzeltildi/.test(await toastT(page)), await toastT(page));
    ok('A3 adım tamamlandı', await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done')));
    ok('A3 hata yok', !errs.length, errs.join(' | ')); await close(); }

  // hiding: only when all three steps are done (or closed)
  { const withTl = baseS({ past: [S0.past[0], Object.assign({}, linked, { tl: 4564 })] });
    let r = await open(seedOf(withTl, R1, { 'gt-kur': '', 'gt-rem': '1' }), { standalone: true });
    ok('A4 üç adım bitince kart gizli', !(await vis(r.page, 'kurC'))); await r.close();
    r = await open(seedOf(S0, R1, { 'gt-kur': '', 'gt-rem': '1' }), { standalone: true });
    ok('A4 kurulu ve hatırlatıcı var ama fatura yok: kart açık, tek adım', await vis(r.page, 'kurC') && !(await vis(r.page, 'kc-in')) && (await txt(r.page, 'kch')) === 'Bir adım kaldı', await txt(r.page, 'kch'));
    await r.page.click('#kcX'); await r.page.waitForTimeout(150);
    ok('A4 kapatılınca gizli', !(await vis(r.page, 'kurC')) && (await ls(r.page, 'gt-kur')) === '1');
    ok('A4 hata yok', !r.errs.length, r.errs.join(' | ')); await r.close(); }

  // the setup gave only the date (noon); the same bill entered in Geçmiş with its real time counts as this period's start
  { const Sa = baseS({ st: IST('2026-12-03T12:00:00'), et: IST('2027-01-03T12:00:00'), past: [S0.past[0], { st: IST('2026-11-03T14:35:00'), et: IST('2026-12-03T14:35:00'), sv: 10490, ev: 10600, tl: 1862.52, sm: 112.2 }] });
    const { page, errs, close } = await open(seedOf(Sa, R1, { 'gt-kur': '', 'gt-rem': '1' }));
    ok('A5 aynı endeks, aynı gün başka saat: adım tamamlandı', await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done')) && /faturandaki fiyata göre/.test(await txt(page, 'kc-billT')), await txt(page, 'kc-billT'));
    await page.click('#kc-billB'); await page.waitForTimeout(150);
    ok('A5 fatura dönemin başlangıcı olarak açılıyor', /Bu fatura şimdiki dönemin başlangıcı/.test(await txt(page, 'b-info')), await txt(page, 'b-info'));
    await page.click('#b-s'); await page.waitForTimeout(300);
    ok('A5 kaydedince başlangıç faturanın saatine geliyor', (await stored(page)).S.st === IST('2026-12-03T14:35:00'));
    ok('A5 hata yok', !errs.length, errs.join(' | ')); await close(); }
  // the period was started from the meter (no bill at hand) on 8 December; the last bill, already in Geçmiş, ended on 3 December
  { const Sb = baseS({ st: IST('2026-12-08T19:30:00'), sv: 10640, et: IST('2027-01-08T19:30:00'), past: [S0.past[0], { st: IST('2026-11-03T15:00:00'), et: IST('2026-12-03T15:00:00'), sv: 10490, ev: 10600, tl: 1862.52, sm: 112.2 }] });
    const { page, errs, close } = await open(seedOf(Sb, R1.slice(5), { 'gt-kur': '' }));
    ok('A6 adım faturayı tamamlamayı öneriyor', (await txt(page, 'kc-billB')) === 'Faturayı tamamla' && /Son faturan \(3 Kasım – 3 Aralık\) girili ama son okuması dönemin başlangıcıyla \(8 Aralık 19:30, 10\.640 m³\) aynı değil/.test(await txt(page, 'kc-billT')), await txt(page, 'kc-billT'));
    await page.click('#kc-billB'); await page.waitForTimeout(150);
    const f = await page.evaluate(() => ({ h: document.getElementById('bh').textContent, info: document.getElementById('b-info').textContent, v: document.getElementById('b-v').value, sv: document.getElementById('b-sv').value }));
    ok('A6 son fatura açılıyor, başlangıcın taşınacağı yazıyor', f.h === 'Son faturan' && f.v === '10600' && f.sv === '10490' && /dönemin başlangıcı bu faturanın son okumasına \(3 Aralık 15:00, 10\.600 m³\) alınır/.test(f.info), JSON.stringify(f));
    await page.click('#b-s'); await page.waitForTimeout(400);
    const s = await stored(page);
    ok('A6 dönem faturanın son okumasından başlıyor', s.S.st === IST('2026-12-03T15:00:00') && s.S.sv === 10600 && s.S.et === IST('2027-01-03T15:00:00') && /3 Aralık – 3 Ocak/.test(await txt(page, 'per')), JSON.stringify({ st: s.S.st, sv: s.S.sv, et: s.S.et }));
    ok('A6 eski başlangıç okuması okuma olarak kaldı', s.R.some(r => r.t === IST('2026-12-08T19:30:00') && r.v === 10640) && s.R.length === 3, JSON.stringify(s.R.map(r => [r.t, r.v])));
    ok('A6 adım tamamlandı', await page.evaluate(() => document.getElementById('kc-bill').classList.contains('done')) && /eski başlangıç okuması Geçmiş’te okuma olarak duruyor/.test(await toastT(page)), await toastT(page));
    ok('A6 hata yok', !errs.length, errs.join(' | ')); await close(); }
  // only an older bill (October–November) in Geçmiş: it is not this period's start, so a new bill form opens
  { const Sc = baseS({ past: [S0.past[0], { st: IST('2026-10-03T15:00:00'), et: IST('2026-11-03T15:00:00'), sv: 10300, ev: 10420, tl: 900, sm: null }] });
    const { page, errs, close } = await open(seedOf(Sc, R1, { 'gt-kur': '' }));
    ok('A7 eski fatura önerilmiyor', (await txt(page, 'kc-billB')) === 'Faturayı gir');
    await page.click('#kc-billB'); await page.waitForTimeout(150);
    ok('A7 yeni fatura formu açılıyor', (await txt(page, 'bh')) === 'Son faturan' && (await page.inputValue('#b-sv')) === '' && (await page.inputValue('#b-v')) === '10600');
    ok('A7 hata yok', !errs.length, errs.join(' | ')); await close(); }

  }
  /* ---------- B. backup reminder ---------- */
  if (sec('B')) {
  { const { page, errs, close } = await open(seedOf(baseS(), R12));
    ok('B hiç yedek yok, 12 okuma: kart görünüyor', await vis(page, 'bkC') && /Henüz yedek almadın ve 12 okuman var\./.test(await txt(page, 'bkCt')), await txt(page, 'bkCt'));
    ok('B paylaşım yoksa "Yedeği gönder" gizli, "Yedeği indir" ana düğme', !(await vis(page, 'bkCsh')) && await page.evaluate(() => document.getElementById('bkCdl').classList.contains('pri')));
    ok('B Android/Chrome: Safari satırı yok', !(await vis(page, 'bkCi')));
    await page.click('#bkClater'); await page.waitForTimeout(150);
    const later = +(await ls(page, 'gt-bkl'));
    ok('B "Sonra" 7 gün erteliyor', !(await vis(page, 'bkC')) && Math.abs(later - (NOW + 7 * DAY)) < 1000, later);
    await page.reload(); await page.waitForTimeout(700);
    ok('B ertelenmişken yeniden açılışta gizli', !(await vis(page, 'bkC')));
    ok('B hata yok', !errs.length, errs.join(' | ')); await close(); }
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    ok('B 7 okuma, yedek yok: kart yok', !(await vis(page, 'bkC'))); await close(); }
  { const { page, errs, close } = await open(seedOf(baseS(), R1, { 'gt-bk': String(NOW - 31 * DAY) }));
    ok('B son yedek 31 gün önce, sonra okuma var: kart görünüyor', await vis(page, 'bkC') && /Son yedeğin 9 Kasım 2026 tarihli; o günden beri 7 okuma ekledin\./.test(await txt(page, 'bkCt')), await txt(page, 'bkCt'));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bkCdl')]); await page.waitForTimeout(200);
    const f = path.join(tmp, 'yedek.json'); await dl.saveAs(f); const bk = JSON.parse(fs.readFileSync(f, 'utf8'));
    ok('B "Yedeği indir" dosyayı indiriyor', dl.suggestedFilename() === 'gaz-takip-yedek-2026-12-10.json' && bk.app === 'gaz-takip' && bk.R.length === 7, dl.suggestedFilename());
    ok('B yedekten sonra kart kapanıyor', !(await vis(page, 'bkC')) && +(await ls(page, 'gt-bk')) === NOW);
    ok('B hata yok (indir)', !errs.length, errs.join(' | ')); await close(); }
  { const old = readings(10300, IST('2026-10-20T21:00:00'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);   // all made before the last backup
    const { page, close } = await open(seedOf(baseS(), old, { 'gt-bk': String(NOW - 31 * DAY) }));
    ok('B 31 gün geçti ama sonra okuma yok: kart yok', !(await vis(page, 'bkC'))); await close(); }
  { const { page, close } = await open(seedOf(baseS(), R12, { 'gt-bk': String(NOW - 10 * DAY) }));
    ok('B son yedek 10 gün önce: kart yok', !(await vis(page, 'bkC'))); await close(); }
  { const { page, errs, close } = await open(seedOf(baseS(), R12), { share: true });
    ok('B paylaşım varsa "Yedeği gönder" görünüyor', await vis(page, 'bkCsh') && /WhatsApp, Drive ya da e-postayla/.test(await txt(page, 'bkCn')));
    await page.click('#bkCsh'); await page.waitForTimeout(300);
    const sh = await page.evaluate(() => window.__shared);
    ok('B "Yedeği gönder" dosyayı paylaşıyor ve yedeği işaretliyor', sh && /^gaz-takip-yedek-2026-12-10\.txt \d+$/.test(sh[0]) && !(await vis(page, 'bkC')) && +(await ls(page, 'gt-bk')) === NOW, JSON.stringify(sh));
    ok('B hata yok (gönder)', !errs.length, errs.join(' | ')); await close(); }
  { const { page, close } = await open(seedOf(baseS(), R12), { ua: IPHONE });
    ok('B iPhone Safari: Safari satırı görünüyor', await vis(page, 'bkCi') && /^Safari, bir hafta açılmayan sitelerin kayıtlarını silebilir; ana ekrana ekle/.test(await txt(page, 'bkCi')), await txt(page, 'bkCi')); await close(); }
  { const { page, close } = await open(seedOf(baseS(), R12), { ua: IPHONE.replace('Version/17.5', 'CriOS/126.0.6478.54') });
    ok('B iPhone Chrome: Safari satırı yok', await vis(page, 'bkC') && !(await vis(page, 'bkCi'))); await close(); }
  // restoring a backup on a new phone: the restored readings are in that file, so no reminder
  { const f = path.join(tmp, 'yedek12.json'), at = NOW - 2 * DAY; fs.writeFileSync(f, JSON.stringify({ app: 'gaz-takip', v: 1, at, S: baseS(), R: R12, done: {} }));
    const { page, errs, close } = await open({});
    await page.setInputFiles('#bkFile', f); await page.waitForTimeout(400);
    ok('B yedekten yükleyince hatırlatma çıkmıyor', !(await vis(page, 'bkC')) && +(await ls(page, 'gt-bk')) === at && (await stored(page)).R.length === 12, await ls(page, 'gt-bk'));
    ok('B yükleme hata yok', !errs.length, errs.join(' | ')); await close(); }
  { const { page, close } = await open(seedOf(baseS(), R12), { ua: IPHONE, standalone: true });
    ok('B iPhone ana ekrandan: Safari satırı yok', !(await vis(page, 'bkCi'))); await close(); }

  }
  /* ---------- C. days away from home ---------- */
  if (sec('C')) {
  { const base = await open(seedOf(baseS(), R1)), tb0 = await table(base.page), f30 = await txt(base.page, 'f3'), up0 = await txt(base.page, 'uplan'); await base.close();
    const { page, errs, close } = await open(seedOf(baseS({ away: [aw('2026-12-20', '2026-12-24')] }), R1));
    const tb1 = await table(page);
    ok('C ana ekranda not', (await txt(page, 'awN')) === '20 Aralık – 24 Aralık evde olmayacaksın: o günlere az pay ayrıldı.', await txt(page, 'awN'));
    const day = s => tb1.findIndex(r => r[0].startsWith(s)), r = i => num(tb1[i][2]) / num(tb0[i][2]);
    const kHome = (r(day('18 Ara')) + r(day('27 Ara'))) / 2, kAway = (r(day('21 Ara')) + r(day('23 Ara'))) / 2;
    ok('C evde olmadığın günlerin planı yaklaşık 0,35 katına iniyor', Math.abs(kAway / kHome - 0.35) < 0.02, 'oran ' + (kAway / kHome).toFixed(3));
    ok('C kalan pay diğer günlere dağılıyor', kHome > 1.02, 'evdeki günler ×' + kHome.toFixed(3));
    const sum = t => t.reduce((a, x) => a + num(x[2]), 0);
    const tt = async pg => (await txt(pg, 'kv')).match(/Hedefle dönem toplamı([\d.,]+) m³/)?.[1];
    ok('C dönem planı toplamı aynı', Math.abs(sum(tb1) - sum(tb0)) < 1 && (await tt(page)) === '248,0', sum(tb0).toFixed(1) + ' / ' + sum(tb1).toFixed(1) + ' / ' + await tt(page));
    ok('C dönem sonu tahmini düşüyor', num(await txt(page, 'f3')) < num(f30), f30 + ' → ' + await txt(page, 'f3'));
    ok('C okumadaki hedef değişiyor', (await txt(page, 'uplan')) !== up0, up0 + ' → ' + await txt(page, 'uplan'));
    ok('C hata yok', !errs.length, errs.join(' | ')); await close(); }
  // a gap in the readings over the days away: those days get less of it
  { const Rg = R1.filter((x, i) => i < 3 || i === 6), Sg = baseS();
    const a0 = await open(seedOf(Sg, Rg)), t0 = await table(a0.page); await a0.close();
    const { page, errs, close } = await open(seedOf(baseS({ away: [aw('2026-12-06', '2026-12-08')] }), Rg)), t1 = await table(page);
    const i = s => t1.findIndex(r => r[0].startsWith(s)), q = s => num(t1[i(s)][1]) / num(t0[i(s)][1]);
    ok('C okumalar arası boşlukta evde olmadığın günlere az pay', Math.abs(q('7 Ara') / q('9 Ara') - 0.35) < 0.03, 'oran ' + (q('7 Ara') / q('9 Ara')).toFixed(3));
    const tot = t => ['5 Ara', '6 Ara', '7 Ara', '8 Ara', '9 Ara'].reduce((a, s) => a + num(t[i(s)][1]), 0);
    ok('C boşluğun toplamı değişmiyor', Math.abs(tot(t1) - tot(t0)) < 0.3, tot(t0).toFixed(1) + ' / ' + tot(t1).toFixed(1));
    ok('C haftalık özet ve okuma notu evde olmadığın günleri anıyor', /evde olmadığın günler/.test(await txt(page, 'w3s')), await txt(page, 'w3s'));
    ok('C hata yok (boşluk)', !errs.length, errs.join(' | ')); await close(); }
  // settings: add, check, delete, undo
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'awC');
    await page.fill('#aw-a', '2026-12-20'); await page.fill('#aw-b', '2026-12-24'); await page.click('#aw-add'); await page.waitForTimeout(200);
    let s = await stored(page);
    ok('C ayarlardan eklendi', JSON.stringify(s.S.away) === JSON.stringify([aw('2026-12-20', '2026-12-24')]) && /20 Aralık – 24 Aralık 2026/.test(await txt(page, 'awL')) && /5 gün/.test(await txt(page, 'awL')), JSON.stringify(s.S.away));
    await page.fill('#aw-a', '2026-12-22'); await page.fill('#aw-b', '2026-12-30'); await page.click('#aw-add'); await page.waitForTimeout(100);
    ok('C çakışan aralık reddediliyor', /çakışıyor/.test(await txt(page, 'aw-err')));
    await page.fill('#aw-a', '2027-01-01'); await page.fill('#aw-b', '2027-02-20'); await page.click('#aw-add'); await page.waitForTimeout(100);
    ok('C 45 günden uzun reddediliyor', /45 gün/.test(await txt(page, 'aw-err')));
    for (const [x, y] of [['2027-01-05', '2027-01-06'], ['2027-01-10', '2027-01-11'], ['2027-01-15', '2027-01-16'], ['2027-01-20', '2027-01-21'], ['2027-01-25', '2027-01-26']]) { await page.fill('#aw-a', x); await page.fill('#aw-b', y); await page.click('#aw-add'); await page.waitForTimeout(80); }
    await page.fill('#aw-a', '2027-02-01'); await page.fill('#aw-b', '2027-02-02'); await page.click('#aw-add'); await page.waitForTimeout(100);
    ok('C en fazla 6 aralık', (await stored(page)).S.away.length === 6 && /En fazla 6 aralık/.test(await txt(page, 'aw-err')));
    await page.click('#awL li >> nth=0 >> button'); await page.waitForTimeout(150);
    ok('C silindi', (await stored(page)).S.away.length === 5 && !(await vis(page, 'awN')));
    await page.click('#toast .tact'); await page.waitForTimeout(150);
    ok('C geri alındı', (await stored(page)).S.away.length === 6);
    ok('C hata yok (ayarlar)', !errs.length, errs.join(' | ')); await close(); }
  // stored data is checked: at most 6, 1–45 days each, whole days, nothing that ended 400+ days ago
  { const junk = [{ a: IST('2025-06-01T00:00:00'), b: IST('2025-06-10T00:00:00') }, aw('2026-01-01', '2026-02-19'), { a: 'x', b: 5 }, { a: IST('2026-12-15T00:00:00'), b: IST('2026-12-15T00:00:00') }, null,
      aw('2026-11-01', '2026-11-02'), aw('2026-11-10', '2026-11-11'), aw('2026-12-15', '2026-12-16'), aw('2026-12-20', '2026-12-21'), { a: IST('2026-12-25T10:00:00'), b: IST('2026-12-26T18:00:00') }, aw('2027-01-05', '2027-01-06'), aw('2027-01-15', '2027-01-16'), aw('2027-02-01', '2027-02-02')];
    const { page, errs, close } = await open(seedOf(baseS({ away: junk }), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'awC');
    const items = await page.evaluate(() => [...document.querySelectorAll('#awL .d')].map(e => e.textContent));
    ok('C doğrulama: 6 aralık kaldı, eskiler ve bozuklar atıldı', items.length === 6 && items[0] === '15 Aralık – 16 Aralık 2026' && items[2] === '25 Aralık – 26 Aralık 2026' && items[5] === '1 Şubat – 2 Şubat 2027', items.join(' | '));
    await page.click('#awL li >> nth=0 >> button'); await page.waitForTimeout(150);
    const s = await stored(page);
    ok('C kayıtta yarım gün tam güne çevrildi', s.S.away.length === 5 && s.S.away.some(x => x.a === IST('2026-12-25T00:00:00') && x.b === IST('2026-12-27T00:00:00')), JSON.stringify(s.S.away));
    ok('C hata yok (doğrulama)', !errs.length, errs.join(' | ')); await close(); }

  }
  /* ---------- D. target choice ---------- */
  if (sec('D')) {
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'tgC');
    ok('D varsayılan: Limiti aşmayayım', (await checked(page, 'tgp')) === '0.97' && !(await vis(page, 'tgp-cw')));
    ok('D seçeneklerde günlük hedef', (await txt(page, 'tgp-97')) === 'Limitin %97 kadarı: günde 8,0 m³' && (await txt(page, 'tgp-90')) === 'Limitin %90 kadarı: günde 7,4 m³' && (await txt(page, 'tgp-80')) === 'Limitin %80 kadarı: günde 6,6 m³', (await txt(page, 'tgp-90')) + ' / ' + (await txt(page, 'tgp-80')));
    const up0 = await txt(page, 'uplan');
    await page.check('input[name=tgp][value="0.9"]', { force: true }); await page.waitForTimeout(200);
    let s = await stored(page);
    ok('D Biraz tasarruf: oran ve hedef kaydedildi', s.S.tgp === 0.9 && s.S.tg === at(0.9) && (await page.inputValue('#s-tg')) === '7,4', s.S.tgp + ' ' + s.S.tg);
    ok('D ana ekran hedefi değişti', (await txt(page, 'uplan')) !== up0, up0 + ' → ' + await txt(page, 'uplan'));
    // a new bill keeps the choice
    await page.click('#newB'); await page.fill('#b-v', '10650'); await page.fill('#b-t', '2026-12-10T19:00'); await page.click('#b-s'); await page.waitForTimeout(400);
    s = await stored(page);
    ok('D yeni dönemde oran korunuyor', s.S.st === IST('2026-12-10T19:00:00') && s.S.tgp === 0.9 && s.S.tg === at(0.9), s.S.tgp + ' ' + s.S.tg);
    // a different province: the ratio is applied to its limit (the new period Dec 10 – Jan 10: Ankara's January limit is the lower one)
    const ank = Math.floor(Math.min(Math.round(420 / 31 * 100) / 100, Math.round(344.73 / 31 * 100) / 100) / 1.02 * 0.8 * 10) / 10;
    await bol(page, 'tgC'); await page.check('input[name=tgp][value="0.8"]', { force: true }); await page.waitForTimeout(150);
    await bol(page, 'ilC'); await page.click('#s-il'); await page.fill('#il-q', 'ankara'); await page.waitForTimeout(100); await page.click('.ilr[data-il=Ankara]'); await page.waitForTimeout(300);
    s = await stored(page);
    ok('D il değişince oran yeni limite uygulanıyor', s.S.il === 'Ankara' && s.S.tgp === 0.8 && s.S.tg === ank, s.S.tg);
    // "Varsayılanlara dön" keeps the choice
    await bol(page, 'dnC'); await page.click('#sreset'); await page.click('#cd-y'); await page.waitForTimeout(200);
    s = await stored(page);
    ok('D varsayılanlara dönünce oran korunuyor', s.S.tgp === 0.8 && s.S.tg === ank, s.S.tgp + ' ' + s.S.tg);
    ok('D hata yok', !errs.length, errs.join(' | ')); await close(); }
  // a target typed in "Gelişmiş" becomes "Kendi hedefim"; a new period goes back to 97%
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    await page.click('.tab[data-v=ayar]'); await bol(page, 'dnC'); await page.evaluate(() => { document.getElementById('adv').open = true; });
    await page.fill('#s-tg', '6,5'); await page.click('#sf button[type=submit]'); await page.waitForTimeout(250);
    let s = await stored(page); await bol(page, 'tgC');
    ok('D elle yazılan hedef: Kendi hedefim', s.S.tgp === 0 && s.S.tg === 6.5 && (await checked(page, 'tgp')) === '0' && await vis(page, 'tgp-cw') && /günde 6,5 m³/.test(await txt(page, 'tgp-c')), s.S.tgp + ' ' + s.S.tg);
    await bol(page, 'dnC'); await page.fill('#s-sv', '10600'); await page.click('#sf button[type=submit]'); await page.waitForTimeout(200);
    ok('D başka ayar kaydedilince kendi hedef kalıyor', (await stored(page)).S.tg === 6.5);
    await bol(page, 'dnC'); await page.click('#sreset'); await page.click('#cd-y'); await page.waitForTimeout(200);
    s = await stored(page);
    ok('D kendi hedefle varsayılana dönünce %97', s.S.tgp === 0.97 && s.S.tg === at(0.97), s.S.tgp + ' ' + s.S.tg);
    await bol(page, 'dnC'); await page.fill('#s-tg', '6,5'); await page.click('#sf button[type=submit]'); await page.waitForTimeout(200);
    await page.click('#newB'); await page.fill('#b-v', '10650'); await page.fill('#b-t', '2026-12-10T19:00'); await page.click('#b-s'); await page.waitForTimeout(400);
    s = await stored(page);
    ok('D kendi hedefle yeni dönemde Limiti aşmayayım', s.S.tgp === 0.97 && s.S.tg === at(0.97) && /Limiti aşmayayım/.test(await toastT(page)), s.S.tgp + ' ' + s.S.tg + ' ' + await toastT(page));
    ok('D hata yok (kendi)', !errs.length, errs.join(' | ')); await close(); }
  // saved before this version (no tgp): a target that is not the app's own value was typed
  { let r = await open(seedOf(baseS({ tg: 6 }), R1)); await r.page.click('.tab[data-v=ayar]'); await bol(r.page, 'tgC');
    ok('D eski kayıt, elle hedef: Kendi hedefim seçili', (await checked(r.page, 'tgp')) === '0' && await vis(r.page, 'tgp-cw')); await r.close();
    r = await open(seedOf(baseS(), R1)); await r.page.click('.tab[data-v=ayar]'); await bol(r.page, 'tgC');
    ok('D eski kayıt, otomatik hedef: Limiti aşmayayım', (await checked(r.page, 'tgp')) === '0.97'); await r.close();
    r = await open(seedOf(baseS({ f: 1.04, fSrc: 'elle', tg: 8 }), R1)); await r.page.click('.tab[data-v=ayar]'); await bol(r.page, 'tgC');
    ok('D eski kayıt, katsayı sonradan değişmiş: yine Limiti aşmayayım', (await checked(r.page, 'tgp')) === '0.97' && (await stored(r.page)).S.tg === 8); await r.close(); }
  // new limits from the data file: a chosen ratio follows, a typed target stays
  { const t = JSON.parse(JSON.stringify(tar)); t.limit.ym['2027-01'] = Object.fromEntries(Object.entries(t.limit.ay).map(([n, a]) => [n, n === 'Denizli' ? 242.4 : a[0]]));
    let r = await open(seedOf(baseS({ tgp: 0.9, tg: at(0.9) }), R1), { route: t, wait: 1000 });
    let s = await stored(r.page);
    ok('D yeni limitte seçili oran uygulanıyor', s.S.tg === Math.floor(Math.round(242.4 / 31 * 100) / 100 / 1.02 * 0.9 * 10) / 10 && /Bu dönemin hedefi buna göre güncellendi/.test(await txt(r.page, 'newsl')), s.S.tg);
    ok('D hata yok (limit)', !r.errs.length, r.errs.join(' | ')); await r.close();
    r = await open(seedOf(baseS({ tgp: 0, tg: 6.5 }), R1), { route: t, wait: 1000 });
    s = await stored(r.page);
    ok('D yeni limitte kendi hedef kalıyor', s.S.tg === 6.5 && /kendin yazdığın için onu kontrol et/.test(await txt(r.page, 'newsl')), s.S.tg); await r.close(); }

  /* ---------- backup and wipe with the new fields ---------- */
  { const { page, errs, close } = await open(seedOf(baseS(), R1));
    const bk = { app: 'gaz-takip', v: 1, at: NOW - DAY, S: baseS({ away: [aw('2026-12-20', '2026-12-24')], tgp: 0.8, tg: at(0.8) }), R: R1, done: {} };
    const f = path.join(tmp, 'yedek-yeni.json'); fs.writeFileSync(f, JSON.stringify(bk));
    await page.click('.tab[data-v=ayar]'); await page.setInputFiles('#bkFile', f); await page.waitForTimeout(200); await page.click('#cd-y'); await page.waitForTimeout(300);
    ok('Yedekten yükleme: evde olmadığın günler ve hedef geldi', /20 Aralık – 24 Aralık 2026/.test(await txt(page, 'awL')) && (await checked(page, 'tgp')) === '0.8' && (await stored(page)).S.tg === at(0.8));
    await page.evaluate(() => { localStorage.setItem('gt-bkl', '1'); localStorage.setItem('gt-yazi', 'b'); }); await bol(page, 'yedC');
    await page.click('#wipe'); await page.click('#cd-y'); await page.waitForTimeout(300);
    const left = await page.evaluate(() => ({ d: localStorage.getItem('gaz-takip-v1'), l: localStorage.getItem('gt-bkl'), y: localStorage.getItem('gt-yazi') }));
    ok('Tüm verileri sil: veri ve erteleme silindi, yazı boyutu kaldı', left.d === null && left.l === null && left.y === 'b' && await vis(page, 'v-kur'), JSON.stringify(left));
    await page.click('#k-il'); await page.fill('#il-q', 'deniz'); await page.waitForTimeout(100); await page.click('.ilr[data-il=Denizli]');
    await page.check('input[name=th3][value=normal]', { force: true }); await page.fill('#k-st', '2026-12-03'); await page.fill('#k-sv', '10600'); await page.click('.kgo'); await page.waitForTimeout(500);
    const s = await stored(page);
    ok('Silip yeniden kurunca alanlar varsayılan', JSON.stringify(s.S.away) === '[]' && s.S.tgp === 0.97 && s.S.tg === at(0.97), JSON.stringify({ away: s.S.away, tgp: s.S.tgp, tg: s.S.tg }));
    ok('yedek/silme hata yok', !errs.length, errs.join(' | ')); await close(); }

  }
  /* ---------- E. large text ---------- */
  if (sec('E')) {
  { const n = await open(seedOf(baseS(), R1), { viewport: { width: 360, height: 780 } });
    const dn = await n.page.evaluate(() => { const r = document.querySelector('.drum').getBoundingClientRect(); return [r.width, r.height]; });
    await n.page.click('.tab[data-v=ayar]'); await bol(n.page, 'gorC'); await n.page.check('input[name=yazi][value=b]', { force: true }); await n.page.waitForTimeout(200);
    const fz = await n.page.evaluate(() => [document.documentElement.dataset.yazi, getComputedStyle(document.body).fontSize, getComputedStyle(document.querySelector('.hint')).fontSize, localStorage.getItem('gt-yazi')]);
    ok('E Büyük seçilince yazılar yaklaşık %15 büyüyor ve telefonda saklanıyor', fz[0] === 'b' && fz[1] === '18.4px' && fz[2] === '16px' && fz[3] === 'b', fz.join(' '));
    await n.page.reload(); await n.page.waitForTimeout(600);
    ok('E yeniden açılınca büyük kalıyor', (await n.page.evaluate(() => document.documentElement.dataset.yazi)) === 'b' && (await checked(n.page, 'yazi')) === 'b');
    const db = await n.page.evaluate(() => { const r = document.querySelector('.drum').getBoundingClientRect(); return [r.width, r.height]; });
    ok('E sayaç çarkları aynı boyutta', db[0] === dn[0] && db[1] === dn[1], dn + ' / ' + db);
    const ch = await n.page.evaluate(() => { const s = document.getElementById('svg'), f = document.getElementById('fig'); return { n: s.querySelectorAll('rect,path').length, w: Math.round(s.getBoundingClientRect().width), fw: Math.round(f.getBoundingClientRect().width), t: getComputedStyle(s.querySelector('text')).fontSize }; });
    ok('E grafik çiziliyor, taşmıyor', ch.n > 20 && ch.w === ch.fw && ch.t === '14px', JSON.stringify(ch));
    await n.page.click('.tab[data-v=ayar]'); await bol(n.page, 'gorC'); await n.page.check('input[name=yazi][value=n]', { force: true }); await n.page.waitForTimeout(150);
    ok('E Normal seçilince geri dönüyor', (await n.page.evaluate(() => document.documentElement.dataset.yazi)) === undefined && (await ls(n.page, 'gt-yazi')) === null);
    ok('E hata yok', !n.errs.length, n.errs.join(' | ')); await n.close(); }
  // 360 px, light and dark, big and normal text: no horizontal overflow anywhere; the tab bar fits
  for (const [dark, yz, sc] of [[false, true, 'normal'], [true, true, 'normal'], [false, true, 'ind'], [false, false, 'normal'], [true, false, 'normal']]) {
    const S = sc === 'ind' ? baseS({ ind: true, away: [aw('2026-12-20', '2026-12-24')] }) : baseS({ away: [aw('2026-12-20', '2026-12-24')], tgp: 0 });
    const { page, errs, close } = await open(seedOf(S, R12, Object.assign({ 'gt-kur': '', 'gt-yeni': '' }, yz ? big : {})), { viewport: { width: 360, height: 780 }, dark });
    const tag = (yz ? 'büyük' : 'normal') + ' ' + (dark ? 'koyu' : 'açık') + (sc === 'ind' ? ' gazi' : '');
    for (const v of ['takip', 'gecmis', 'gorev', 'ayar']) {
      if (v !== 'takip') await page.click('.tab[data-v=' + v + ']');
      await openFolds(page); await page.waitForTimeout(120);
      const o = await overflow(page);
      ok('E 360 px ' + tag + ' ' + v + ': yatay taşma yok', ovOK(o), JSON.stringify(o));
      const sw = await segWords(page);
      ok('E 360 px ' + tag + ' ' + v + ': seçenek kutularında kelime bölünmüyor, taşmıyor', !sw.length, sw.join(', '));
    }
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.tab,.add')].map(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && e.scrollWidth <= e.clientWidth + 1; }));
    ok('E 360 px ' + tag + ': alt menü sığıyor', tabs.length === 5 && tabs.every(Boolean), JSON.stringify(tabs));
    for (const [btn, dlg] of [['#helpB', 'hdlg'], ['#addB', 'dlg'], ['#newB', 'bdlg']]) {
      if (btn === '#newB') await page.click('.tab[data-v=ayar]');
      await page.click(btn); await page.waitForTimeout(150);
      if (dlg === 'bdlg') await page.evaluate(() => { document.getElementById('b-help').open = true; });
      const o = await page.evaluate(d => { const e = document.getElementById(d); return e.scrollWidth - e.clientWidth; }, dlg), o2 = await overflow(page);
      ok('E 360 px ' + tag + ' ' + dlg + ': pencere taşmıyor', o <= 0 && ovOK(o2), o + ' ' + JSON.stringify(o2));
      const sw = await segWords(page);
      ok('E 360 px ' + tag + ' ' + dlg + ': seçenek kutuları düzgün', !sw.length, sw.join(', '));
      await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    }
    ok('E 360 px ' + tag + ': hata yok', !errs.length, errs.join(' | ')); await close();
  }
  for (const yz of [true, false]) {
    const { page, errs, close } = await open(yz ? big : {}, { viewport: { width: 360, height: 780 } });
    const o = await overflow(page), sw = await segWords(page);
    ok('E 360 px ' + (yz ? 'büyük' : 'normal') + ' yazı ilk kurulum: taşma yok, seçenekler düzgün', await vis(page, 'v-kur') && ovOK(o) && !sw.length, JSON.stringify(o) + ' ' + sw.join(', '));
    ok('E ilk kurulum hata yok', !errs.length, errs.join(' | ')); await close(); }

  }
  await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true });
  for (const r of res) console.log(r[0], r[1], r[2] ? '— ' + r[2].slice(0, 240) : '');
  console.log(res.filter(r => r[0] !== 'OK  ').length ? 'SOME FAILED' : 'ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
