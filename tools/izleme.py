#!/usr/bin/env python3
"""Gaz Takip izleme betiği.

Her gün GitHub Actions'ta çalışır (.github/workflows/izleme.yml) ve Claude'un her gün web'de
yaptığı sıradan kontrolleri yapay zekâ kullanmadan yapar:

  1. İl fiyatları: dogalgaztakip.com.tr'deki 81 il sayfasını tek tek okur. fark.kaynak'taki ayı bu
     aydan eski olan bir ilin sayfası bu ayın fiyatını resmî tarife bağlantısıyla gösteriyorsa ve
     GUNCELLEME.md'deki kontroller tutuyorsa ilin farkını kendisi günceller. Emin olamadığı her
     durumu (resmî kaynak yok, kontrol tutmuyor, fark çok değişiyor...) Claude'a bırakır.
  2. Resmî Gazete: bugünkü ve dünkü sayıda doğal gaz dağıtım tarifesine ilişkin EPDK kararı ya da
     doğal gazı kapsayan bir ÖTV kararı var mı diye bakar.
  3. BOTAŞ: aynı 81 il sayfasındaki BOTAŞ bağlantılarına ve aylık limit tablosuna bakar: yeni bir
     tarife, yeni bir limit belgesi ya da dosyada olmayan bir ayın limiti var mı? BOTAŞ'ın kendi
     sitesi GitHub'ın sunucularını reddettiği için (HTTP 200 ile "Erişim isteğiniz BOTAŞ
     politikaları gereği reddedildi" sayfası) oraya istek atmaz. BOTAŞ verisini hiçbir zaman
     kendisi yazmaz.

Sonucu tools/izleme.json raporuna yazar. Claude'un günlük görevi önce bu raporu okur ve yalnızca
raporun "claude_isleri" listesindeki işleri yapar.

Kullanım:
  python3 tools/izleme.py                      # kontrol et, il farklarını yaz, raporu kaydet
  python3 tools/izleme.py --kuru               # hiçbir dosyaya yazma, raporu ekrana bas
  python3 tools/izleme.py --kuru --il=Ordu,Rize --rg=20261204,20261212   # deneme
  python3 tools/izleme.py --ham KLASOR [--yazdir]   # hata ayıklama: sayfaları olduğu gibi indir
"""
import datetime, html, json, os, re, statistics, subprocess, sys, tempfile, time
import urllib.error, urllib.request, urllib.robotparser
from urllib.parse import urljoin, urlsplit

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(KOK, 'tools'))
from kontrol import ILLER, dump  # noqa: E402

VERI = os.path.join(KOK, 'veri', 'tarife.json')
RAPOR = os.path.join(KOK, 'tools', 'izleme.json')
MESAJ = os.environ.get('IZLEME_MESAJ') or os.path.join(tempfile.gettempdir(), 'izleme-mesaj.txt')
UA = 'GazTakipIzleme/1.0 (+https://github.com/gokhankayanpro-crypto/gaz-takip)'
AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
IL_ADRES = 'https://dogalgaztakip.com.tr/%s-dogalgaz-kademe-limiti/'
RG_ADRES = 'https://www.resmigazete.gov.tr/eskiler/%Y/%m/%Y%m%d.htm'
GECIKME = 3.0           # il sayfaları arasında beklenen saniye (site toplu isteği engelliyor)
ORAN_SINIRI = 0.20      # il farkı bundan fazla değişirse yazma, Claude'a bırak
AYLIK_SINIR = 0.30      # il farkı ay başına bundan fazla (TL/Sm³) değişirse yazma, Claude'a bırak
TR = str.maketrans({'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'Ç': 'c', 'Ğ': 'g',
                    'İ': 'i', 'I': 'i', 'Ö': 'o', 'Ş': 's', 'Ü': 'u'})


# ---------------------------------------------------------------- yardımcılar

def istanbul_simdi():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3)))


def slug(il):
    return il.translate(TR).lower()


def kucuk(s):
    return s.replace('İ', 'i').replace('I', 'ı').lower()


def metin(s):
    s = re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', s)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'(?s)<[^>]+>', ' ', s))).strip()


def ay_coz(s):
    """'Kasım 2026' -> (2026, 11); çözülemezse None."""
    m = re.fullmatch(r'\s*(\S+)\s+(\d{4})\s*', s or '')
    if not m:
        return None
    ad = kucuk(m.group(1))
    for i, a in enumerate(AYLAR):
        if ad == kucuk(a):
            return int(m.group(2)), i + 1
    return None


def ay_adi(t):
    return '%s %d' % (AYLAR[t[1] - 1], t[0])


def tl(x):
    return ('%.2f' % x).replace('.', ',')


def tl_sayi(s):
    """'16,64 TL/m³' -> 16.64"""
    m = re.search(r'(\d{1,3}(?:\.\d{3})+|\d+),(\d+)', s or '')
    if not m:
        return None
    return float(m.group(1).replace('.', '') + '.' + m.group(2))


_robots = {}


def robots_izin(url):
    """robots.txt kurallarına uyar. robots.txt okunamazsa (zaman aşımı, 5xx) o siteye istek atmaz."""
    p = urlsplit(url)
    kok = '%s://%s' % (p.scheme, p.netloc)
    if kok not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(kok + '/robots.txt', headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=25) as r:
                rp.parse(r.read().decode('utf-8', 'replace').splitlines())
            _robots[kok] = ('ok', rp)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                rp.disallow_all = True
            elif e.code >= 500:
                rp = None
            else:
                rp.allow_all = True
            _robots[kok] = ('robots.txt HTTP %d' % e.code, rp)
        except Exception as e:
            _robots[kok] = ('robots.txt okunamadı: %s' % str(e)[:150], None)
    durum, rp = _robots[kok]
    if rp is None:
        return False, durum
    return rp.can_fetch(UA, url), durum


def getir(url, zaman=30, deneme=2, bekle=20):
    """(gövde, None) ya da (None, hata)."""
    izin, durum = robots_izin(url)
    if not izin:
        return None, ('robots.txt izin vermiyor' if durum == 'ok' else durum)
    son = ''
    for d in range(deneme):
        if d:
            time.sleep(bekle)
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9'})
            with urllib.request.urlopen(req, timeout=zaman) as r:
                return r.read(), None
        except urllib.error.HTTPError as e:
            son = 'HTTP %d' % e.code
            if e.code not in (408, 429, 500, 502, 503, 504):
                break
        except Exception as e:
            son = str(e)[:200]
    return None, son


def coz(govde, varsayilan='utf-8'):
    bas = govde[:3000].decode('ascii', 'replace')
    m = re.search(r'(?i)charset=["\']?([\w-]+)', bas)
    try:
        return govde.decode(m.group(1) if m else varsayilan, 'replace')
    except LookupError:
        return govde.decode(varsayilan, 'replace')


def botas_gecerli(T, gun):
    """Bugün geçerli BOTAŞ fiyat kaydı."""
    F = sorted(T['fiyat'], key=lambda x: x['bas'])
    gecerli = [x for x in F if x['bas'] <= gun]
    return gecerli[-1] if gecerli else F[0]


# ---------------------------------------------------------------- 1. il fiyatları

def il_oku(h):
    """dogalgaztakip il sayfasındaki birim fiyat kutusunu çözer; kutu yoksa None."""
    i = h.find('<div class="card birim-fiyat-kutu">')
    if i < 0:
        return None
    j = h.find('<div class="card', i + 10)
    b = h[i:j if j > 0 else i + 6000]
    sirket = re.search(r'(?s)doğalgazı\s*<strong>(.*?)</strong>', b)
    donem = re.search(r'(?s)(?:birim fiyatlar|birim fiyatların dönemi:)\s*<strong>(.*?)</strong>', b)
    k1 = re.search(r'(?s)class="sayi k1">(.*?)</td>', b)
    k2 = re.search(r'(?s)class="sayi k2">(.*?)</td>', b)
    if not (donem and k1 and k2):
        return None
    s = {'sirket': metin(sirket.group(1)) if sirket else '', 'donem': metin(donem.group(1)),
         'k1': tl_sayi(metin(k1.group(1))), 'k2': tl_sayi(metin(k2.group(1))),
         'kdv_dahil': 'KDV dahil' in metin(b), 'resmi_adres': '', 'not': ''}
    if s['k1'] is None or s['k2'] is None:
        return None
    ks = re.search(r'(?s)<p class="kaynak-satir">(.*?)</p>', b)
    if ks:
        a = re.search(r'(?s)<a\s[^>]*href="([^"]+)"[^>]*>(.*?)</a>', ks.group(1))
        if a and 'resm' in kucuk(metin(a.group(2))):
            s['resmi_adres'] = html.unescape(a.group(1))
        else:
            s['not'] = metin(ks.group(1))
    fn = re.search(r'(?s)<div class="fiyat-not">(.*?)</div>', b)
    if fn:
        s['not'] = metin(fn.group(1))
    s['resmi'] = bool(s['resmi_adres']) and not fn
    return s


def iller_kontrol(T, simdi, secili=None, gecikme=GECIKME):
    gun = simdi.strftime('%Y-%m-%d')
    m = 1 + T['kdv'] / 100
    b = botas_gecerli(T, gun)
    aralik = round((b['k2'] - b['k1']) * m, 2)
    bu_ay = (simdi.year, simdi.month)
    fk = T['fark']
    R = {'yenilenen': [], 'claude': [], 'eski': [], 'okunamayan': [], 'okunan': 0, 'botas': {}}
    ardisik = 0
    for n, il in enumerate(secili or ILLER):
        kay = fk['kaynak'].get(il) or ['', '', '']
        kay_ay = ay_coz(kay[1])
        adres = IL_ADRES % slug(il)
        if n:
            time.sleep(gecikme)
        govde, hata = getir(adres)
        if govde is None:
            R['okunamayan'].append({'il': il, 'neden': hata})
            ardisik += 1
            if ardisik >= 5:
                R['okunamayan'].append({'il': '-', 'neden': 'üst üste 5 sayfa okunamadı, tarama durduruldu'})
                break
            continue
        ardisik = 0
        R['okunan'] += 1
        sayfa = coz(govde)
        R['botas'][il] = botas_izi(sayfa)
        s = il_oku(sayfa)
        if s is None:
            R['okunamayan'].append({'il': il, 'neden': 'fiyat kutusu bulunamadı (sayfa düzeni değişmiş olabilir)', 'duzen': True})
            continue
        sayfa_ay = ay_coz(s['donem'])
        eski_fark = fk['iller'][il]
        eski_k1 = round((b['k1'] + eski_fark) * m, 2)
        kayit = {'il': il, 'donem': s['donem'], 'k1': s['k1'], 'k2': s['k2'], 'eski_k1': eski_k1,
                 'eski_fark': eski_fark, 'adres': adres}
        if kay_ay is not None and kay_ay >= bu_ay:
            # Dosyada zaten bu ayın fiyatı var. Sayfa bu ay için farklı bir fiyat gösteriyorsa
            # (ay ortasında EPDK kararı olabilir) yazma, Claude'a bırak.
            if sayfa_ay == bu_ay and abs(s['k1'] - eski_k1) > 0.011:
                kayit['neden'] = 'dosyada %s fiyatı var (1. kademe %s TL) ama il sayfası %s TL gösteriyor' % (kay[1], tl(eski_k1), tl(s['k1']))
                R['claude'].append(kayit)
            continue
        if sayfa_ay != bu_ay:
            R['eski'].append('%s (%s)' % (il, s['donem']))
            continue
        yeni_fark = round(s['k1'] / m - b['k1'], 4)
        kayit['yeni_fark'] = yeni_fark
        sorun = []
        if not s['resmi']:
            sorun.append('sayfa resmî tarife bağlantısı göstermiyor' + (' (%s)' % s['not'] if s['not'] else ''))
        if abs((s['k2'] - s['k1']) - aralik) > 0.011:
            sorun.append('2. ile 1. kademe arası %s TL, beklenen %s TL' % (tl(s['k2'] - s['k1']), tl(aralik)))
        if not 0.3 <= yeni_fark <= 12:
            sorun.append('fark %.4f, 0,3–12 aralığının dışında' % yeni_fark)
        ay_farki = max(1, (bu_ay[0] - kay_ay[0]) * 12 + bu_ay[1] - kay_ay[1]) if kay_ay else 1
        if eski_fark and (abs(yeni_fark - eski_fark) / eski_fark > ORAN_SINIRI or abs(yeni_fark - eski_fark) > AYLIK_SINIR * ay_farki):
            sorun.append('fark beklenenden çok değişiyor (%.4f -> %.4f)' % (eski_fark, yeni_fark))
        if kay[0] and s['sirket'] and kucuk(re.sub(r'\W', '', s['sirket'])) != kucuk(re.sub(r'\W', '', kay[0])):
            sorun.append('şirket adı farklı (sayfada %s, dosyada %s)' % (s['sirket'], kay[0]))
        if not s['kdv_dahil']:
            sorun.append('sayfa fiyatın KDV dahil olduğunu yazmıyor')
        if sorun:
            kayit['neden'] = '; '.join(sorun)
            if s['not']:
                kayit['sayfa_notu'] = s['not']
            R['claude'].append(kayit)
        else:
            kayit.update(resmi_adres=s['resmi_adres'], sirket=kay[0] or s['sirket'])
            R['yenilenen'].append(kayit)
    return R


def kaydet(T, yenilenen, simdi):
    """Yenilenen illeri dosyaya yazar, kontrol.py ile doğrular. Sorun varsa dosyayı geri alır."""
    gun = simdi.strftime('%Y-%m-%d')
    fk = T['fark']
    beklenen = []
    for k in yenilenen:
        if fk['iller'][k['il']] != k['yeni_fark']:
            beklenen.append('DEĞİŞİKLİK: %s il farkı %s -> %s' % (k['il'], fk['iller'][k['il']], k['yeni_fark']))
        fk['iller'][k['il']] = k['yeni_fark']
        fk['kaynak'][k['il']] = [k['sirket'], k['donem'], k['resmi_adres']]
    fk['varsayilan'] = round(statistics.median(fk['iller'].values()), 4)
    fk['kontrol'] = gun
    degisen = [k for k in yenilenen if k['eski_k1'] != k['k1']]
    if degisen:
        T['gecmis'].append({'tarih': gun, 'not': 'İzleme betiği, il sayfalarındaki %s fiyatlarıyla güncelledi: %s.' % (
            yenilenen[0]['donem'], ', '.join('%s %s → %s TL' % (k['il'], tl(k['eski_k1']), tl(k['k1'])) for k in degisen))})
    simdiki = open(VERI, 'rb').read()
    onceki = subprocess.run(['git', 'show', 'HEAD:veri/tarife.json'], cwd=KOK, capture_output=True)
    onceki_yol = os.path.join(tempfile.gettempdir(), 'izleme-onceki.json')
    open(onceki_yol, 'wb').write(onceki.stdout if onceki.returncode == 0 else simdiki)
    open(VERI, 'w', encoding='utf-8').write(dump(T))
    r = subprocess.run([sys.executable, os.path.join(KOK, 'tools', 'kontrol.py'), VERI, '--onceki=' + onceki_yol, '--yaz'],
                       capture_output=True, text=True)
    cikti = r.stdout + r.stderr
    satirlar = [x for x in cikti.splitlines() if x.startswith('DEĞİŞİKLİK:')]
    sorun = None
    if r.returncode != 0 or 'TAMAM' not in cikti:
        sorun = 'kontrol.py TAMAM demedi'
    elif any(x.startswith('UYARI') for x in cikti.splitlines()):
        sorun = 'kontrol.py UYARI verdi'
    elif sorted(satirlar) != sorted(beklenen):
        sorun = 'kontrol.py değişiklikleri beklenenden farklı'
    if sorun:
        open(VERI, 'wb').write(simdiki)
    return sorun, cikti, degisen


# ---------------------------------------------------------------- 2. Resmî Gazete

# Taranmış (OCR'li) metinde Türkçe harfler bozulabilir; karşılaştırmalar harfleri sadeleştirerek yapılır.
ANAHTAR = ['sistem kullanim bedel', 'perakende satis tarife', 'dagitim bedel']
DOGALGAZ = ['dogal gaz', 'dogalgaz']
KESIT = ANAHTAR + ['yatirim tavan', 'tl sm']


def sade(s):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9.]+', ' ', kucuk(s).translate(TR))).strip()


def pdf_metni(govde):
    """PDF'in metni; metin katmanı yoksa (taranmış belge) ilk 12 sayfayı Türkçe OCR ile okur."""
    try:
        r = subprocess.run(['pdftotext', '-q', '-layout', '-', '-'], input=govde, capture_output=True, timeout=120)
        t = r.stdout.decode('utf-8', 'replace')
    except Exception:
        t = ''
    if len(sade(t)) >= 200:   # bazı PDF'lerin metin katmanı bozuk kodlanmış; okunur harf yoksa OCR'a geç
        return t, False
    import shutil
    if not (shutil.which('pdftoppm') and shutil.which('tesseract')):
        return t, False
    parca = []
    with tempfile.TemporaryDirectory() as d:
        yol = os.path.join(d, 'belge.pdf')
        open(yol, 'wb').write(govde)
        try:
            subprocess.run(['pdftoppm', '-r', '200', '-gray', '-l', '12', yol, os.path.join(d, 's')], capture_output=True, timeout=300)
            for f in sorted(os.listdir(d)):
                if f.startswith('s') and f.endswith('.pgm'):
                    r = subprocess.run(['tesseract', os.path.join(d, f), '-', '-l', 'tur'], capture_output=True, timeout=180)
                    parca.append(r.stdout.decode('utf-8', 'replace'))
        except Exception:
            pass
    return '\n'.join(parca), True


def belge_metni(govde, url):
    if url.lower().endswith('.pdf') or govde[:5] == b'%PDF-':
        return pdf_metni(govde)
    return metin(coz(govde, 'windows-1254')), False


def kesit(t, anahtarlar, n=2):
    """Anahtar sözcüklerin çevresinden kısa alıntılar (Claude'un karar metnini açmadan anlaması için)."""
    duz = re.sub(r'\s+', ' ', t)
    sd = [sade(c) for c in duz]  # her karakterin sade hali; konum eşlemesi için
    tek = ''.join(x if x else ' ' for x in sd)
    out = []
    for a in anahtarlar:
        i = tek.find(a)
        if i >= 0:
            out.append(duz[max(0, i - 250):i + 300].strip())
        if len(out) >= n:
            break
    return out


def rg_kontrol(gunler, gorulen):
    R = {'durum': 'yok', 'claude': [], 'diger': [], 'hatalar': [], 'yeni_gorulen': []}
    for g in gunler:
        adres = g.strftime(RG_ADRES)
        govde, hata = getir(adres, deneme=2, bekle=10)
        if govde is None:
            R['hatalar'].append('%s: %s' % (g.isoformat(), hata))
            continue
        s = coz(govde, 'windows-1254')
        for href, bas in re.findall(r'(?is)<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', s):
            baslik = metin(bas).lstrip('–- ').strip()
            bk = sade(baslik)
            if 'enerji piyasasi duzenleme kurulu' in bk:
                tur = 'EPDK'
            elif 'ozel tuketim vergisi' in bk:
                tur = 'ÖTV'
            elif any(x in bk for x in DOGALGAZ):
                tur = 'doğal gaz'
            else:
                continue
            url = urljoin(adres, href)
            if url in gorulen:
                continue
            time.sleep(1)
            belge, hata = getir(url, zaman=60)
            t, ocr = belge_metni(belge, url) if belge is not None else ('', False)
            ts = sade(t)
            kayit = {'gun': g.isoformat(), 'baslik': baslik, 'adres': url}
            if ocr:
                kayit['ocr'] = True
            gaz = any(x in ts for x in DOGALGAZ)
            if len(ts) < 200:
                kayit['neden'] = 'belge okunamadı' + (' (%s)' % hata if hata else '')
                R['claude'].append(kayit)
            elif tur == 'ÖTV':
                if '2711.21' in t or gaz:
                    kayit['neden'] = 'ÖTV kararı doğal gazı kapsıyor olabilir'
                    kayit['kesit'] = kesit(t, ['2711.21'] + DOGALGAZ)
                    R['claude'].append(kayit)
                else:
                    kayit['not'] = 'ÖTV kararı doğal gazı kapsamıyor'
                    R['diger'].append(kayit)
            elif gaz and any(a in ts for a in ANAHTAR):
                kayit['neden'] = 'doğal gaz dağıtım tarifesine ilişkin olabilir'
                if 'sistem kullanim bedel' not in ts and 'yatirim tavan' in ts:
                    kayit['neden'] += ' (sistem kullanım bedeli geçmiyor; yalnızca yatırım tavanı değişikliği olabilir)'
                kayit['kesit'] = kesit(t, KESIT, 3)
                R['claude'].append(kayit)
            else:
                kayit['not'] = 'doğal gaz dağıtım tarifesiyle ilgili görünmüyor'
                R['diger'].append(kayit)
            if belge is not None:
                R['yeni_gorulen'].append(url)
    if R['claude']:
        R['durum'] = 'var'
    elif R['hatalar'] and len(R['hatalar']) == len(gunler):
        R['durum'] = 'erisilemedi'
    return R


# ---------------------------------------------------------------- 3. BOTAŞ

# "4-nisan-2026-tarihinden-itibaren-gecerli-botas-dogal-gaz-toptan-satis-fiyat-tarifesi"
TARIFE_RE = re.compile(r'(\d{1,2})-([a-z]+)-(\d{4})-tarihinden-itibaren-gecerli-botas-dogal-?gaz-toptan-satis')
SADE_AYLAR = [a.translate(TR).lower() for a in AYLAR]
LIMIT_SATIR = re.compile(r'(?s)<tr[^>]*>\s*<td[^>]*>\s*([^<\s]+\s+\d{4})[^<]*</td>\s*<td[^>]*>\s*([\d.]+,\d+)\s*m³')


def botas_izi(h):
    """Bir il sayfasındaki BOTAŞ bilgisi: tarife tarihleri, limit belgeleri, ayların limitleri."""
    iz = {'tarife': set(), 'belge': set(), 'limit': {}}
    for href in re.findall(r'(?i)href="(https?://(?:www\.)?botas\.gov\.tr/[^"]+)"', h):
        u = html.unescape(href).replace('://botas', '://www.botas')
        for gun, ay, yil in TARIFE_RE.findall(u.lower()):
            if ay in SADE_AYLAR:
                iz['tarife'].add('%s-%02d-%02d' % (yil, SADE_AYLAR.index(ay) + 1, int(gun)))
        if u.lower().endswith('.pdf') and 'limit' in u.lower():
            iz['belge'].add(u)
    for blok in re.findall(r'(?is)<table\b.*?</table>', h):
        if 'Aylık limit' not in blok:
            continue
        for ad, deger in LIMIT_SATIR.findall(blok):
            a = ay_coz(ad)
            if a:
                iz['limit']['%d-%02d' % a] = float(deger.replace('.', '').replace(',', '.'))
        break
    return iz


def botas_kontrol(T, izler, simdi):
    """İl sayfalarındaki BOTAŞ izlerini dosyayla karşılaştırır. Dosyaya yazmaz, yalnız haber verir."""
    son = max(x['bas'] for x in T['fiyat'])
    ym = T['limit']['ym']
    onceki_ay = '%d-%02d' % ((simdi.year, simdi.month - 1) if simdi.month > 1 else (simdi.year - 1, 12))
    tarifeler = sorted(set(x for iz in izler.values() for x in iz['tarife']))
    belgeler = sorted(set(x for iz in izler.values() for x in iz['belge']))
    limitli = [il for il, iz in izler.items() if iz['limit']]
    yeni, degisen = {}, {}
    for il in limitli:
        for ay, d in izler[il]['limit'].items():
            if ay not in ym:
                if ay > max(ym):
                    yeni.setdefault(ay, {})[il] = d
            elif ay >= onceki_ay and abs(ym[ay][il] - d) > 0.011:
                degisen.setdefault(ay, {})[il] = [ym[ay][il], d]
    bilinen = set(T.get('kaynak', {}).get('limit_belgeleri', []))
    yeni_belge = [u for u in belgeler if u not in bilinen]
    tarife = 'belirsiz' if not tarifeler else ('yeni' if tarifeler[-1] > son else 'ayni')
    limit = 'yeni' if yeni or degisen or yeni_belge else ('ayni' if limitli and belgeler else 'belirsiz')
    R = {'durum': 'yeni' if 'yeni' in (tarife, limit) else ('ayni' if tarife == limit == 'ayni' else 'belirsiz'),
         'kaynak': 'dogalgaztakip.com.tr il sayfaları', 'okunan': len(izler), 'tarife': tarife, 'limit': limit,
         'tarifeler': tarifeler, 'limit_belgeleri': belgeler, 'yeni_limit_belgeleri': yeni_belge}
    if yeni:
        R['yeni_limitler'] = yeni
    if degisen:
        R['degisen_limitler'] = degisen
    if not izler:
        R['durum'] = 'erisilemedi'
    return R


def botas_isi(R):
    """Rapordaki BOTAŞ durumundan Claude için iş; iş yoksa None."""
    if R['durum'] == 'yeni':
        ne = []
        if R['tarife'] == 'yeni':
            ne.append('%s tarihli yeni bir tarife' % R['tarifeler'][-1])
        if R.get('yeni_limitler'):
            ne.append('yeni ayların limitleri (%s)' % ', '.join('%s: %d il' % (a, len(v)) for a, v in sorted(R['yeni_limitler'].items())))
        if R.get('degisen_limitler'):
            ne.append('değişen limitler (%s)' % ', '.join('%s: %d il' % (a, len(v)) for a, v in sorted(R['degisen_limitler'].items())))
        if R['yeni_limit_belgeleri']:
            ne.append('yeni limit belgesi')
        return {'tur': 'botas', 'aciklama': 'İl sayfaları şunu gösteriyor: ' + '; '.join(ne) + ". Rakamlar raporun botas alanında; BOTAŞ'ın belgesiyle doğrulamadan yazma",
                'tarifeler': R['tarifeler'], 'yeni_limit_belgeleri': R['yeni_limit_belgeleri']}
    if R['durum'] == 'belirsiz' and R['okunan'] >= 5:
        return {'tur': 'botas', 'aciklama': 'İl sayfaları açıldı ama BOTAŞ bağlantıları ya da limit tablosu bulunamadı; site düzeni değişmiş olabilir',
                'tarifeler': R['tarifeler'], 'limit_belgeleri': R['limit_belgeleri']}
    return None


# ---------------------------------------------------------------- hata ayıklama

HAM = [
    ('dgt-sitemap', 'https://dogalgaztakip.com.tr/sitemap.xml'),
    ('dgt-istanbul', IL_ADRES % 'istanbul'),
    ('dgt-ordu', IL_ADRES % 'ordu'),
]


def ham(klasor, yazdir=False):
    """Sayfaları olduğu gibi indirir. --yazdir ile gövdeyi gzip+base64 olarak günlüğe de yazar
    (GitHub Actions günlüğünden geri çıkarmak için)."""
    import base64, gzip
    os.makedirs(klasor, exist_ok=True)
    for i, (ad, url) in enumerate(HAM + [('rg-bugun', istanbul_simdi().strftime(RG_ADRES))]):
        if i:
            time.sleep(3)
        g, hata = getir(url)
        print(json.dumps({'ad': ad, 'adres': url, 'hata': hata, 'bayt': len(g) if g else 0}, ensure_ascii=False))
        if g is None:
            continue
        open(os.path.join(klasor, ad + ('.pdf' if g[:5] == b'%PDF-' else '.html')), 'wb').write(g)
        if yazdir and g[:5] != b'%PDF-':
            b = base64.b64encode(gzip.compress(g)).decode()
            print('HAM-BASLA %s' % ad)
            for j in range(0, len(b), 100):
                print(b[j:j + 100])
            print('HAM-BITIR %s' % ad)


# ---------------------------------------------------------------- ana akış

def main():
    args = sys.argv[1:]
    if '--ham' in args:
        ham(args[args.index('--ham') + 1], '--yazdir' in args)
        return 0
    kuru = '--kuru' in args
    secenek = {a.split('=', 1)[0]: a.split('=', 1)[1] for a in args if '=' in a}
    simdi = istanbul_simdi()
    gun = simdi.strftime('%Y-%m-%d')
    T = json.load(open(VERI, encoding='utf-8'))
    try:
        eski_rapor = json.load(open(RAPOR, encoding='utf-8'))
    except Exception:
        eski_rapor = {}
    gorulen = eski_rapor.get('resmi_gazete', {}).get('gorulen', [])
    if '--rg' in secenek:
        rg_gunler = [datetime.datetime.strptime(x, '%Y%m%d').date() for x in secenek['--rg'].split(',')]
        gorulen = []
    else:
        rg_gunler = [simdi.date() - datetime.timedelta(days=1), simdi.date()]
    secili = [x.strip() for x in secenek['--il'].split(',')] if '--il' in secenek else None
    if secili and any(x not in ILLER for x in secili):
        print('Bilinmeyen il: %s' % [x for x in secili if x not in ILLER])
        return 2

    rg = rg_kontrol(rg_gunler, set(gorulen))
    print('Resmî Gazete:', rg['durum'], len(rg['claude']), 'iş,', len(rg['diger']), 'ilgisiz karar', rg['hatalar'] or '')
    il = iller_kontrol(T, simdi, secili, float(secenek.get('--gecikme', GECIKME)))
    print('İller: %d sayfa okundu, %d yenilenecek, %d Claude\'a, %d eski, %d okunamadı' % (
        il['okunan'], len(il['yenilenen']), len(il['claude']), len(il['eski']), len(il['okunamayan'])))

    botas = botas_kontrol(T, il['botas'], simdi)
    print('BOTAŞ (il sayfalarından): %s; tarife %s, limit %s' % (botas['durum'], botas['tarife'], botas['limit']))

    kayit_sorunu, kontrol_ciktisi, degisen = None, '', []
    if il['yenilenen'] and not kuru:
        kayit_sorunu, kontrol_ciktisi, degisen = kaydet(T, il['yenilenen'], simdi)
        print(kontrol_ciktisi)
        if kayit_sorunu:
            print('YAZILMADI:', kayit_sorunu)

    isler = []
    is_botas = botas_isi(botas)
    if is_botas:
        isler.append(is_botas)
    for k in rg['claude']:
        isler.append(dict(k, tur='resmi_gazete'))
    for k in il['claude']:
        isler.append(dict(k, tur='il'))
    duzen = [k['il'] for k in il['okunamayan'] if k.get('duzen')]
    if duzen:
        isler.append({'tur': 'betik', 'aciklama': 'Bu il sayfalarında fiyat kutusu bulunamadı; site düzeni değişmiş olabilir: ' + ', '.join(duzen)})
    if len(il['okunamayan']) - len(duzen) >= 5:
        isler.append({'tur': 'betik', 'aciklama': '%d il sayfası okunamadı (site erişilemiyor ya da engelliyor)' % (len(il['okunamayan']) - len(duzen))})
    if kayit_sorunu:
        isler.append({'tur': 'betik', 'aciklama': 'İl farkları yazılmadı: ' + kayit_sorunu, 'kontrol_ciktisi': kontrol_ciktisi[-2000:],
                      'iller': [{'il': k['il'], 'donem': k['donem'], 'k1': k['k1'], 'k2': k['k2'], 'yeni_fark': k['yeni_fark'], 'resmi_adres': k['resmi_adres']} for k in il['yenilenen']]})

    yazilan = [] if (kuru or kayit_sorunu) else il['yenilenen']
    rapor = {
        'tarih': simdi.strftime('%Y-%m-%d %H:%M'),
        'aciklama': 'tools/izleme.py raporu (GitHub Actions, her gün). Claude önce bunu okur; 30 saatten eski değilse geçerlidir; yalnızca claude_isleri listesindekileri yapar. Ayrıntı: tools/GUNCELLEME.md',
        'claude_isleri': isler,
        'botas': botas,
        'resmi_gazete': {'durum': rg['durum'], 'gunler': [g.isoformat() for g in rg_gunler], 'hatalar': rg['hatalar'],
                         'ilgisiz': rg['diger'], 'gorulen': (gorulen + rg['yeni_gorulen'])[-60:]},
        'iller': {'okunan': il['okunan'],
                  'yenilenen': [{'il': k['il'], 'donem': k['donem'], 'k1': k['k1'], 'k2': k['k2'], 'eski_k1': k['eski_k1'],
                                 'eski_fark': k['eski_fark'], 'yeni_fark': k['yeni_fark']} for k in yazilan],
                  'eski': il['eski'], 'okunamayan': il['okunamayan']},
    }
    if kuru:
        print(json.dumps(rapor, ensure_ascii=False, indent=1))
        return 0
    open(RAPOR, 'w', encoding='utf-8').write(json.dumps(rapor, ensure_ascii=False, indent=1) + '\n')
    tarih = '%d %s %d' % (simdi.day, AYLAR[simdi.month - 1], simdi.year)
    if degisen:
        baslik = 'Veri: %d ilin fiyatı güncellendi (izleme betiği, %s)' % (len(degisen), tarih)
    elif yazilan:
        baslik = 'Veri: %d ilin fiyat ayı güncellendi (izleme betiği, %s)' % (len(yazilan), tarih)
    else:
        baslik = 'İzleme: %s raporu' % tarih
    govde = ['%s: %s -> %s TL (%s; fark %s -> %s)' % (k['il'], tl(k['eski_k1']), tl(k['k1']), k['donem'], k['eski_fark'], k['yeni_fark']) for k in yazilan]
    govde += ['Claude için: %d iş' % len(isler)] if isler else []
    open(MESAJ, 'w', encoding='utf-8').write(baslik + ('\n\n' + '\n'.join(govde) if govde else '') + '\n')
    print(baslik)
    return 0


if __name__ == '__main__':
    sys.exit(main())
