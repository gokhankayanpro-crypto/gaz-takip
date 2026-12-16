#!/usr/bin/env python3
"""Gaz Takip izleme betiği (deneme sürümü: yalnızca --ham kipi)."""
import json, os, sys, time, urllib.error, urllib.request, urllib.robotparser
from urllib.parse import urlsplit

UA = 'GazTakipIzleme/1.0 (+https://github.com/gokhankayanpro-crypto/gaz-takip)'

HAM = [
    ('botas-site-haritasi', 'https://www.botas.gov.tr/Site-Haritasi'),
    ('botas-anasayfa', 'https://www.botas.gov.tr/'),
    ('botas-tarife-818', 'https://www.botas.gov.tr/Sayfa/4-nisan-2026-tarihinden-itibaren-gecerli-botas-dogal-gaz-toptan-satis-fiyat-tarifesi/818'),
    ('botas-tarife-pdf', 'https://www.botas.gov.tr/uploads/dosyaYoneticisi/139364-4-nisan_2026_tarife.pdf'),
    ('botas-limit-pdf-1', 'https://www.botas.gov.tr/uploads/dosyaYoneticisi/325499-kfu_limitler.pdf'),
    ('botas-limit-pdf-2', 'https://www.botas.gov.tr/uploads/dosyaYoneticisi/188939-aylik-tuketim-limitleri1.pdf'),
    ('dgt-robots', 'https://dogalgaztakip.com.tr/robots.txt'),
    ('dgt-sitemap', 'https://dogalgaztakip.com.tr/sitemap.xml'),
    ('dgt-ordu', 'https://dogalgaztakip.com.tr/ordu-dogalgaz-kademe-limiti/'),
    ('dgt-istanbul', 'https://dogalgaztakip.com.tr/istanbul-dogalgaz-kademe-limiti/'),
    ('dgt-kirikkale', 'https://dogalgaztakip.com.tr/kirikkale-dogalgaz-kademe-limiti/'),
    ('dgt-ardahan', 'https://dogalgaztakip.com.tr/ardahan-dogalgaz-kademe-limiti/'),
    ('dgt-igdir', 'https://dogalgaztakip.com.tr/igdir-dogalgaz-kademe-limiti/'),
    ('dgt-adiyaman', 'https://dogalgaztakip.com.tr/adiyaman-dogalgaz-kademe-limiti/'),
    ('dgt-afyonkarahisar', 'https://dogalgaztakip.com.tr/afyonkarahisar-dogalgaz-kademe-limiti/'),
    ('dgt-kahramanmaras', 'https://dogalgaztakip.com.tr/kahramanmaras-dogalgaz-kademe-limiti/'),
    ('rg-20261216', 'https://www.resmigazete.gov.tr/eskiler/2026/12/20261216.htm'),
    ('rg-20261212', 'https://www.resmigazete.gov.tr/eskiler/2026/12/20261212.htm'),
    ('rg-20261204', 'https://www.resmigazete.gov.tr/eskiler/2026/12/20261204.htm'),
]

_robots = {}


def robots_izin(url):
    """robots.txt kurallarına uy. Okunamazsa (zaman aşımı, 5xx) o siteye istek atma."""
    p = urlsplit(url)
    kok = '%s://%s' % (p.scheme, p.netloc)
    if kok not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(kok + '/robots.txt', headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                rp.parse(r.read().decode('utf-8', 'replace').splitlines())
            _robots[kok] = ('ok', rp)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                rp.disallow_all = True
            else:
                rp.allow_all = True
            _robots[kok] = ('http %d' % e.code, rp)
        except Exception as e:
            _robots[kok] = ('okunamadı: %s' % e, None)
    durum, rp = _robots[kok]
    return (rp is not None and rp.can_fetch(UA, url)), durum


def getir(url, zaman=40):
    izin, durum = robots_izin(url)
    if not izin:
        return {'hata': 'robots.txt izin vermiyor ya da okunamadı (%s)' % durum}
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9'})
    try:
        with urllib.request.urlopen(req, timeout=zaman) as r:
            return {'durum': r.status, 'adres': r.geturl(), 'tur': r.headers.get('Content-Type', ''), 'govde': r.read()}
    except urllib.error.HTTPError as e:
        return {'hata': 'HTTP %d' % e.code}
    except Exception as e:
        return {'hata': str(e)}


def ham(klasor, yazdir=False):
    """Sayfaları olduğu gibi indirir (hata ayıklama). --yazdir ile gövdeyi gzip+base64 olarak günlüğe de yazar."""
    import base64, gzip
    os.makedirs(klasor, exist_ok=True)
    ozet = []
    for i, (ad, url) in enumerate(HAM):
        if i:
            time.sleep(3)
        s = getir(url)
        g = s.pop('govde', None)
        if g is not None:
            uz = '.pdf' if 'pdf' in s.get('tur', '') else ('.xml' if 'xml' in s.get('tur', '') else '.html')
            open(os.path.join(klasor, '%02d-%s%s' % (i, ad, uz)), 'wb').write(g)
            s['bayt'] = len(g)
            if yazdir and uz != '.pdf':
                b = base64.b64encode(gzip.compress(g)).decode()
                print('HAM-BASLA %s' % ad)
                for j in range(0, len(b), 100):
                    print(b[j:j + 100])
                print('HAM-BITIR %s' % ad)
        s.update(ad=ad, istek=url)
        ozet.append(s)
        print(json.dumps(s, ensure_ascii=False))
    ozet.append({'robots': {k: v[0] for k, v in _robots.items()}})
    json.dump(ozet, open(os.path.join(klasor, 'ozet.json'), 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--ham':
        ham(sys.argv[2], '--yazdir' in sys.argv)
    else:
        print('Kullanım: izleme.py --ham KLASOR')
        sys.exit(2)
