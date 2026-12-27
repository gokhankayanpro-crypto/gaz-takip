// node dene.cjs <gaz-takip dizini> <deneme adı> [ağ dosyası] [kaç]
const fs = require('fs'), path = require('path'); const [, , R, ad, agd, kac] = process.argv; const Oku = require(path.join(R, 'oku.js')); globalThis.Oku = Oku; eval(fs.readFileSync(agd || path.join(R, 'oku-ag.js'), 'utf8'));
const J = JSON.parse(fs.readFileSync(ad + '.json')), B = fs.readFileSync(ad + '.rgb'), n = J.w * J.h; let r = 1; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
const s = { say: 0, once: 0, onceSiyah: 0, yok: 0, yokSiyah: 0, emin: 0, eminYanlis: 0 }, yan = []; let ms = 0;
J.t.slice(0, kac ? +kac : undefined).forEach((t, k) => {
  const px = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const o = k * n * 3 + i * 3; px[4 * i] = B[o]; px[4 * i + 1] = B[o + 1]; px[4 * i + 2] = B[o + 2]; px[4 * i + 3] = 255; }
  const t0 = performance.now(), sec = Oku.tara(px, J.w, J.h); ms += performance.now() - t0; const g = rnd() * 9, o = Oku.coz(sec, { v: Math.max(0, t.v - g), en: t.v - g + 1 + 62.4 * (0.4 + rnd() * 1.2) }), y = Oku.coz(sec, null);
  const say = Math.floor(t.v), ok = (a, h) => a && Math.abs(a.deger - t.v) <= h, sy = a => a && (Math.floor(a.deger) === say);
  s.say++; s.once += ok(o, 0.03); s.onceSiyah += sy(o); s.yok += ok(y, 0.03); s.yokSiyah += sy(y);
  if (o && o.uygun && o.enaz > 0.5 && o.ort > -0.35) { s.emin++; if (!ok(o, 0.03)) { s.eminYanlis++; yan.push([k, t.v, o.deger, +o.enaz.toFixed(2)]); } }
});
const y = v => (100 * v / s.say).toFixed(1) + '%'; console.log(path.basename(ad), s.say, 'resim | önceki okumayla: tam', y(s.once), 'siyahlar', y(s.onceSiyah), '| öncekisiz: tam', y(s.yok), 'siyahlar', y(s.yokSiyah), '| kendiliğinden kabul', y(s.emin), 'yanlış', s.eminYanlis, '|', (ms / s.say).toFixed(0), 'ms');
if (yan.length) console.log(' yanlış kabul:', JSON.stringify(yan.slice(0, 12)));
