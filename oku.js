/* Gaz Takip: sayaç rakamlarını görüntüden okur. Hesap telefonda yapılır, görüntü hiçbir yere gitmez.
   Girdi: çerçevenin çevresini gösteren küçük resim (genişlik 9,2 hane, yükseklik 2,4 hane; hane = PX piksel).
   Küçük bir evrişim ağı resmi 5 ayrı ölçekte tarar, sonra eşit aralıklı 8 haneye en çok uyan yer seçilir.
   Ağın eğitimi: tools/rakam. */
'use strict';
const Oku = (() => {
  const PX = 48, KENAR = 0.6, GEN = Math.round(PX * 9.2), YUK = Math.round(PX * 2.4), EH = 32, EW = 24, RH = 20;
  const OLCEK = [0.6, 0.72, 0.865, 1.04, 1.25];   /* rakam yüksekliği / hane genişliği */
  let A = null;
  const ac = m => {
    const b = atob(m.w), q = new Int8Array(b.length); for (let i = 0; i < b.length; i++) q[i] = b.charCodeAt(i) << 24 >> 24;
    const o = {}; let p = 0;
    for (const [ad, n, k] of m.t) { const f = new Float32Array(n), s = m.s[ad]; for (let i = 0; i < n; i++) f[i] = q[p++] * s[i % k]; o[ad] = f; }
    for (const ad in m.b) o[ad] = Float32Array.from(m.b[ad]);
    o.k = m.k; return o;
  };
  const kur = m => { A = ac(m); };

  /* kutu ortalamasıyla küçültme */
  const kucult = (g, w, h, f) => {
    const W = Math.round(w * f), H = Math.round(h * f), t = new Float32Array(W * h), o = new Float32Array(W * H);
    const eks = (n, N) => { const L = []; for (let i = 0; i < N; i++) { const a = i * n / N, b = (i + 1) * n / N, v = []; for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b)); j++) v.push(j, (Math.min(b, j + 1) - Math.max(a, j)) / (b - a)); L.push(v); } return L; };
    const X = eks(w, W), Y = eks(h, H);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const v = X[x]; let s = 0; for (let k = 0; k < v.length; k += 2) s += g[y * w + v[k]] * v[k + 1]; t[y * W + x] = s; }
    for (let y = 0; y < H; y++) { const v = Y[y]; for (let k = 0; k < v.length; k += 2) { const a = v[k] * W, c = v[k + 1]; for (let x = 0; x < W; x++) o[y * W + x] += t[a + x] * c; } }
    return { d: o, w: W, h: H };
  };
  /* yerel karşıtlık: her nokta çevresindeki 25x33 kutunun ortalaması ve sapmasına göre */
  const yerel = r => {
    const { d, w, h } = r, a = 12, b = 16, W = w + 2 * a, H = h + 2 * b, S = new Float64Array((W + 1) * (H + 1)), K = new Float64Array((W + 1) * (H + 1)), o = new Float32Array(w * h);
    for (let y = 0; y < H; y++) { const yy = Math.min(h - 1, Math.max(0, y - b)); let s = 0, k = 0; for (let x = 0; x < W; x++) { const v = d[yy * w + Math.min(w - 1, Math.max(0, x - a))]; s += v; k += v * v; const i = (y + 1) * (W + 1) + x + 1; S[i] = S[i - W - 1] + s; K[i] = K[i - W - 1] + k; } }
    const n = (2 * a + 1) * (2 * b + 1), kutu = (T, x, y) => { const i = y * (W + 1) + x, j = (y + 2 * b + 1) * (W + 1) + x; return (T[j + 2 * a + 1] - T[j] - T[i + 2 * a + 1] + T[i]) / n; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const m = kutu(S, x, y), v = Math.max(0, kutu(K, x, y) - m * m); o[y * w + x] = Math.max(-3, Math.min(3, (d[y * w + x] - m) / Math.sqrt(v + 4e-4))); }
    return { d: o, w, h };
  };
  /* evrişim + ReLU; x: h*w*c, ağırlık: kh*kw*c*n */
  const evr = (x, h, w, c, W, b, kh, kw, n, ad) => {
    const H = Math.floor((h - kh) / ad) + 1, G = Math.floor((w - kw) / ad) + 1, o = new Float32Array(H * G * n), uz = kw * c;
    for (let y = 0; y < H; y++) for (let g = 0; g < G; g++) {
      const p = (y * G + g) * n;
      for (let k = 0; k < n; k++) o[p + k] = b[k];
      for (let i = 0; i < kh; i++) { const a = ((y * ad + i) * w + g * ad) * c, q = i * uz; for (let j = 0; j < uz; j++) { const v = x[a + j]; if (v === 0) continue; const z = (q + j) * n; for (let k = 0; k < n; k++) o[p + k] += v * W[z + k]; } }
      for (let k = 0; k < n; k++) if (o[p + k] < 0) o[p + k] = 0;
    }
    return { d: o, h: H, w: G };
  };
  const havuz = (x, n) => {
    const H = x.h >> 1, W = x.w >> 1, o = new Float32Array(H * W * n), d = x.d, w = x.w;
    for (let y = 0; y < H; y++) for (let g = 0; g < W; g++) { const p = (2 * y * w + 2 * g) * n, r = p + w * n, q = (y * W + g) * n; for (let k = 0; k < n; k++) o[q + k] = Math.max(d[p + k], d[p + n + k], d[r + k], d[r + n + k]); }
    return { d: o, h: H, w: W };
  };
  /* şeridin her yeri için 11 sınıfın log olasılığı; (i, j) merkezi: x = 4j + 11,5; y = 4i + 15,5 */
  const ag = r => {
    const [k1, k2, k3] = A.k;
    let x = havuz(evr(r.d, r.h, r.w, 1, A.a, A.a0, 5, 5, k1, 1), k1);
    x = havuz(evr(x.d, x.h, x.w, k1, A.b, A.b0, 3, 3, k2, 1), k2);
    x = evr(x.d, x.h, x.w, k2, A.c, A.c0, 6, 4, k3, 1);
    const N = x.h * x.w, o = new Float32Array(N * 11);
    for (let i = 0; i < N; i++) {
      let mx = -1e9; for (let c = 0; c < 11; c++) { let s = A.d0[c]; for (let k = 0; k < k3; k++) s += x.d[i * k3 + k] * A.d[k * 11 + c]; o[i * 11 + c] = s; if (s > mx) mx = s; }
      let t = 0; for (let c = 0; c < 11; c++) t += Math.exp(o[i * 11 + c] - mx); t = mx + Math.log(t); for (let c = 0; c < 11; c++) o[i * 11 + c] -= t;
    }
    return { d: o, h: x.h, w: x.w };
  };

  /* resim -> en iyi yerleşimler; her biri 8 hane için 10 rakamın olasılığını taşır */
  const tara = (px, w, h, olcekler) => {
    const n = w * h, g = new Float32Array(n), kir = new Float32Array(n);
    for (let i = 0; i < n; i++) { const R = px[4 * i], G = px[4 * i + 1], B = px[4 * i + 2]; g[i] = (0.15 * R + 0.6 * G + 0.25 * B) / 255; kir[i] = Math.max(0, R - Math.max(G, B)) / (R + G + B + 40); }
    /* kırmızılık: satır bandında sütun toplamı */
    const P0 = w / 9.2, sut = new Float64Array(w + 1), y1 = Math.round(h / 2 - P0 * 0.45), y2 = Math.round(h / 2 + P0 * 0.45);
    for (let x = 0; x < w; x++) { let s = 0; for (let y = y1; y < y2; y++) s += kir[y * w + x]; sut[x + 1] = sut[x] + s / (y2 - y1); }
    const kr = (a, b) => { a = Math.max(0, Math.min(w, Math.round(a))); b = Math.max(0, Math.min(w, Math.round(b))); return b > a ? (sut[b] - sut[a]) / (b - a) : 0; };
    const aday = [];
    for (const oi of olcekler || [0, 1, 2, 3, 4]) {
      const f = RH / (P0 * OLCEK[oi]), k = kucult(g, w, h, f), ust = Math.max(0, Math.floor((k.h - EH - 28) / 2)), H = Math.min(k.h, EH + 28);
      if (H < EH) continue;
      const nrm = yerel(k), par = { d: nrm.d.subarray(ust * k.w, (ust + H) * k.w), w: k.w, h: H }, L = ag(par), P = P0 * f, B = new Float32Array(L.h * L.w);
      for (let i = 0; i < B.length; i++) { let m = -9; for (let c = 0; c < 10; c++) if (L.d[i * 11 + c] > m) m = L.d[i * 11 + c]; B[i] = m; }
      const bak = (x, y) => { const j = Math.round((x - 11.5) / 4), i = Math.round((y - ust - 15.5) / 4); return j < 0 || i < 0 || j >= L.w || i >= L.h ? -1 : i * L.w + j; };
      const X0 = (KENAR + 0.5) * P, YC = k.h / 2;
      for (let pi = -5; pi <= 5; pi++) {
        const p = P * (1 + pi * 0.032);
        for (const gp of [0, 0.15, 0.3, 0.45]) {
          const orta = X0 + 3.5 * P - (3.5 * p + gp * p * 0.5);
          for (let dx = -0.46 * P; dx <= 0.46 * P; dx += 2) for (let dy = -14; dy <= 14; dy += 4) for (let eg = -12; eg <= 12; eg += 4) {
            let s = 0; for (let i = 0; i < 8; i++) { const q = bak(orta + dx + i * p + (i > 4 ? gp * p : 0), YC + dy + eg * (i / 7 - 0.5)); s += q < 0 ? -6 : Math.max(-6, B[q]); if (s < -26) break; }
            if (s < -26) continue;
            const x0 = (orta + dx) / f, pp = p / f, a = kr(x0 - pp * 0.4, x0 + pp * 4.4), b = kr(x0 + pp * (4.6 + gp), x0 + pp * (7.4 + gp));
            s += Math.min(1.5, Math.max(-1.5, (b - a - 0.02) * 22)) - 1.6 * (dx / (0.46 * P)) ** 2 - 0.4 * (pi / 5) ** 2 - 0.3 * Math.abs(eg) / 12;
            aday.push({ s, oi, f, p, gp, x: orta + dx, y: YC + dy, eg, L, bak });
          }
        }
      }
    }
    aday.sort((a, b) => b.s - a.s);
    /* birbirinin aynısı olanları at: hane merkezleri 0,35 haneden yakınsa aynı yerleşimdir */
    const sec = [];
    for (const a of aday) { if (sec.length >= 6 || a.s < aday[0].s - 14) break; if (!sec.some(b => Math.abs(a.x / a.f - b.x / b.f) < P0 * 0.35 && Math.abs(a.y / a.f - b.y / b.f) < P0 * 0.3 && a.oi === b.oi)) sec.push(a); }
    for (const a of sec) {
      a.o = [];
      for (let i = 0; i < 8; i++) {
        /* komşu noktaların olasılıklarının ortalaması: tek noktadaki sapma okumayı bozmasın */
        const t = new Float64Array(11), xi = a.x + i * a.p + (i > 4 ? a.gp * a.p : 0), yi = a.y + a.eg * (i / 7 - 0.5); let n = 0;
        for (const [ax, ay, ag2] of [[0, 0, 2], [-2, 0, 1], [2, 0, 1], [0, -2, 1], [0, 2, 1]]) { const q = a.bak(xi + ax, yi + ay); if (q >= 0) { for (let c = 0; c < 11; c++) t[c] += ag2 * Math.exp(a.L.d[q * 11 + c]); n += ag2; } }
        a.o.push(Array.from(t, v => n ? v / n : 1 / 11));
      }
      a.kutu = a.o.map((_, i) => ({ x: (a.x + i * a.p + (i > 4 ? a.gp * a.p : 0)) / a.f, y: (a.y + a.eg * (i / 7 - 0.5)) / a.f }));
      a.rh = RH / a.f; a.pg = a.p / a.f;
    }
    return sec;
  };

  const lg = v => Math.log(Math.max(1e-4, v));
  /* bir hanenin d olma olasılığı. Tekerlek ancak sağındaki 9'dan 0'a dönerken döner; o sırada iki rakam arasında görünür:
     sağı 9 ise okunan küçük olandır, sağı 0 ise büyük olan */
  const hane = (o, d, sag) => {
    const a = lg(o[d]), b = o[(d + 1) % 10], c = o[(d + 9) % 10];
    return sag === 9 ? Math.max(a, lg(o[d] + b) - 1.2) + Math.log(1 - 0.9 * c) : sag === 0 ? Math.max(a, lg(o[d] + c) - 1.2) + Math.log(1 - 0.9 * b) : a;
  };
  const enb = o => { let k = 0; for (let c = 1; c < 10; c++) if (o[c] > o[k]) k = c; return k; };
  /* yerleşimler + önceki okuma -> değer. onc: {v, en}: sayaç en az v, en çok en olabilir */
  const coz = (sec, onc) => {
    let iyi = null;
    for (const a of sec) {
      const o = a.o, ek = a.s - sec[0].s, son = o[7][10] > 0.5 ? -1 : enb(o[7]), ond = [];
      for (let d5 = 0; d5 < 10; d5++) for (let d6 = 0; d6 < 10; d6++) ond.push([hane(o[5], d5, d6) + hane(o[6], d6, son), d5, d6]);
      ond.sort((x, y) => y[0] - x[0]);
      /* siyah hanelerin toplamı yalnızca sağdaki ilk kırmızı rakamın 9, 0 ya da başka olmasına bağlı */
      const siyah = (K, d5) => { let s = 0; for (let i = 4; i >= 0; i--) s += hane(o[i], K[i], i === 4 ? d5 : K[i + 1]); return s; };
      const dene = (K, ceza, uygun) => {
        const T = [siyah(K, 5), siyah(K, 9), siyah(K, 0)], n = +K.join('');
        for (const x of ond) {
          if (iyi && x[0] + Math.max(...T) + ek - ceza <= iyi.t) break;
          const v = n + (x[1] * 10 + x[2]) / 100; if (uygun && (v < onc.v - 0.0105 || v > onc.en)) continue;
          const s = x[0] + (x[1] === 9 ? T[1] : x[1] === 0 ? T[2] : T[0]), t = s + ek - ceza;
          if (!iyi || t > iyi.t) iyi = { t, s, v, d: K.concat([x[1], x[2]]), a, son, uygun: !!uygun };
        }
      };
      if (onc) for (let k = Math.floor(onc.v), z = Math.min(Math.floor(onc.en), k + 4000); k <= z; k++) dene(String(k).padStart(5, '0').slice(-5).split('').map(Number), 0, true);
      const ser = [0, 1, 2, 3, 4].map(i => o[i].slice(0, 10).map((v, d) => [v, d]).sort((x, y) => y[0] - x[0]).slice(0, 2).map(x => x[1]));
      for (let m = 0; m < 32; m++) dene(ser.map((x, i) => x[m >> i & 1]), onc ? 5 : 0, false);
    }
    if (!iyi) return null;
    const { a, d } = iyi, em = d.map((x, i) => Math.min(1, a.o[i][x] + (i < 6 && d[i + 1] === 9 ? a.o[i][(x + 1) % 10] : i < 6 && d[i + 1] === 0 ? a.o[i][(x + 9) % 10] : 0)));
    let v = iyi.v; if (onc && iyi.uygun && v < onc.v) v = Math.round(onc.v * 100) / 100;
    return { deger: v, rakam: d, emin: em, enaz: Math.min(...em), ort: iyi.s / 7, kutu: a.kutu, rh: a.rh, pg: a.pg, oi: a.oi, uygun: !onc || iyi.uygun };
  };
  const oku = (px, w, h, onc, olcekler) => coz(tara(px, w, h, olcekler), onc);
  return { kur, oku, tara, coz, PX, KENAR, GEN, YUK };
})();
if (typeof module !== 'undefined') module.exports = Oku;
