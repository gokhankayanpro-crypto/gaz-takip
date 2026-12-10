#!/usr/bin/env python3
"""Gaz Takip veri dosyasını doğrular ve düzenli biçimde yazar.
Kullanım: python3 tools/kontrol.py veri/tarife.json [--yaz]
Hata varsa "HATA:" yazar ve 1 ile çıkar; o durumda dosyayı yayımlama."""
import datetime, json, re, sys

ILLER = ["Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya", "Ardahan", "Artvin", "Aydın", "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl", "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum", "Denizli", "Diyarbakır", "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun", "Gümüşhane", "Hakkari", "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş", "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kırıkkale", "Kırklareli", "Kırşehir", "Kilis", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla", "Muş", "Nevşehir", "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop", "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat", "Trabzon", "Tunceli", "Uşak", "Van", "Yalova", "Yozgat", "Zonguldak"]


def hata(m):
    print('HATA:', m)
    sys.exit(1)


def gun(s):
    return isinstance(s, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', s) is not None


def sayi(x, a, b):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and a <= x <= b


def dump(T):
    out, keys = ['{'], list(T)
    for i, k in enumerate(keys):
        v, comma = T[k], (',' if i < len(keys) - 1 else '')
        if k == 'fark':
            out.append(' "fark": {')
            ks = list(v)
            for jj, kk in enumerate(ks):
                c2 = ',' if jj < len(ks) - 1 else ''
                if kk in ('iller', 'kaynak') and isinstance(v[kk], dict):
                    out.append('  %s: {' % json.dumps(kk))
                    it = list(v[kk].items())
                    for j, (n, a) in enumerate(it): out.append('   %s: %s%s' % (json.dumps(n, ensure_ascii=False), json.dumps(a, ensure_ascii=False), ',' if j < len(it) - 1 else ''))
                    out.append('  }' + c2)
                else:
                    out.append('  %s: %s%s' % (json.dumps(kk), json.dumps(v[kk], ensure_ascii=False), c2))
            out.append(' }' + comma)
        elif k == 'limit':
            out.append(' "limit": {'); out.append('  "ay": {')
            it = list(v['ay'].items())
            for j, (n, a) in enumerate(it): out.append('   %s: %s%s' % (json.dumps(n, ensure_ascii=False), json.dumps(a), ',' if j < len(it) - 1 else ''))
            out.append('  },'); out.append('  "ym": {')
            it = list(v['ym'].items())
            for j, (m, o) in enumerate(it): out.append('   %s: %s%s' % (json.dumps(m), json.dumps(o, ensure_ascii=False, separators=(',', ':')), ',' if j < len(it) - 1 else ''))
            out.append('  }'); out.append(' }' + comma)
        else:
            out.append(' %s: %s%s' % (json.dumps(k), json.dumps(v, ensure_ascii=False), comma))
    return '\n'.join(out + ['}']) + '\n'


def main():
    p = next((a for a in sys.argv[1:] if not a.startswith('--')), 'veri/tarife.json')
    T = json.load(open(p, encoding='utf-8'))
    if not gun(T.get('kontrol')):
        hata('kontrol tarihi YYYY-AA-GG olmalı')
    F = T.get('fiyat')
    if not isinstance(F, list) or not F:
        hata('fiyat listesi boş')
    prev = ''
    for x in F:
        if not gun(x.get('bas')) or x['bas'] <= prev:
            hata('fiyat tarihleri sıralı ve benzersiz olmalı: %r' % x)
        if not sayi(x.get('k1'), 1, 500) or not sayi(x.get('k2'), x['k1'], 1000):
            hata('fiyat değerleri hatalı: %r' % x)
        elif 'ind' in x and not sayi(x['ind'], 0.01, x['k1']):
            hata('şehit yakını / gazi fiyatı (ind) 1. kademeden küçük olmalı: %r' % x)
        elif 'ind' in x and abs(x['ind'] - x['k1'] / 2) > 0.01:
            print('UYARI: şehit yakını / gazi fiyatı 1. kademenin yarısı değil (%s); BOTAŞ belgesinden kontrol et' % x['ind'])
        prev = x['bas']
    if not sayi(T.get('kdv'), 0, 50):
        hata('kdv 0 ile 50 arasında olmalı')
    fk = T.get('fark') or {}
    if not sayi(fk.get('varsayilan'), 0, 30):
        hata('fark.varsayilan 0 ile 30 arasında olmalı')
    # il fiyatları BOTAŞ doğrulanamayan bir günde de yenilenebilir; o gün fark.kontrol, kontrol tarihini geçebilir
    bugun = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=3)).strftime('%Y-%m-%d')
    if 'kontrol' in fk and (not gun(fk['kontrol']) or fk['kontrol'] > bugun):
        hata('fark.kontrol YYYY-AA-GG olmalı ve bugünden (İstanbul) ileri olmamalı')
    fi = fk.get('iller') or {}
    if sorted(fi) != sorted(ILLER):
        hata('fark.iller 81 ilin tamamını içermeli (eksik: %s, fazla: %s)' % (sorted(set(ILLER) - set(fi)), sorted(set(fi) - set(ILLER))))
    for n, v in fi.items():
        if not sayi(v, 0.3, 12):
            hata('fark.iller[%s] 0,3 ile 12 arasında olmalı: %r' % (n, v))
    ty = fk.get('teyitsiz', [])
    if not isinstance(ty, list) or any(n not in ILLER for n in ty):
        hata('fark.teyitsiz geçerli il adlarından oluşan bir liste olmalı')
    if 'sira' in fk and fk['sira'] not in ILLER:
        hata('fark.sira bir il adı olmalı (bir önceki çalışmada sırayla açılan son il sayfası): %r' % fk['sira'])
    for n, v in (fk.get('kaynak') or {}).items():
        if n not in ILLER or not (isinstance(v, list) and len(v) == 3 and all(isinstance(x, str) for x in v)):
            hata('fark.kaynak[%s] [şirket, ay, adres] biçiminde olmalı' % n)
    L = T.get('limit') or {}
    ay = L.get('ay') or {}
    if sorted(ay) != sorted(ILLER):
        hata('limit.ay 81 ilin tamamını içermeli (eksik: %s, fazla: %s)' % (sorted(set(ILLER) - set(ay)), sorted(set(ay) - set(ILLER))))
    for n in ILLER:
        a = ay[n]
        if not isinstance(a, list) or len(a) != 12 or not all(sayi(v, 1, 3000) for v in a):
            hata('limit.ay[%s] 12 sayı olmalı' % n)
        yaz = max(a[5], a[6], a[7])
        for m in (0, 1, 11):
            if a[m] < 1.5 * yaz:
                hata('limit.ay[%s]: %d. ay değeri (%s) yaz aylarına göre fazla düşük; virgül ya da rakam kayması olabilir' % (n, m + 1, a[m]))
    for m, o in (L.get('ym') or {}).items():
        if not re.fullmatch(r'\d{4}-\d{2}', m):
            hata('limit.ym anahtarı YYYY-AA olmalı: %s' % m)
        if sorted(o) != sorted(ILLER):
            hata('limit.ym[%s] 81 ilin tamamını içermeli' % m)
        for n, v in o.items():
            if not sayi(v, 1, 3000):
                hata('limit.ym[%s][%s] hatalı' % (m, n))
    onc = next((x.split('=', 1)[1] for x in sys.argv if x.startswith('--onceki=')), None)
    if onc:
        O = json.load(open(onc, encoding='utf-8'))
        of = [(x['bas'], x['k1'], x['k2']) for x in O.get('fiyat', [])]
        oind = {x['bas']: x.get('ind') for x in O.get('fiyat', [])}
        for x in F:
            if x.get('ind') != oind.get(x['bas'], x.get('ind')):
                print('DEĞİŞİKLİK: %s şehit yakını / gazi fiyatı %s -> %s' % (x['bas'], oind.get(x['bas']), x.get('ind')))
        osira = (O.get('fark') or {}).get('sira')
        if osira != fk.get('sira'):
            print('DEĞİŞİKLİK: il sırası %s -> %s (yarın %s ilinden sonraki eski ilden başlanır)' % (osira or '(yok)', fk.get('sira') or '(yok)', fk.get('sira') or 'listenin başı'))
        oty = set((O.get('fark') or {}).get('teyitsiz', []))
        for n in sorted(set(ty) ^ oty):
            print('DEĞİŞİKLİK: %s %s' % (n, 'teyit bekliyor listesine eklendi' if n in ty else 'teyit edildi, listeden çıktı'))
        for x in F:
            if (x['bas'], x['k1'], x['k2']) not in of:
                print('DEĞİŞİKLİK: yeni BOTAŞ fiyatı %s: %s / %s' % (x['bas'], x['k1'], x['k2']))
                if of and (x['k1'] > of[-1][1] * 1.6 or x['k1'] < of[-1][1] * 0.6):
                    print('UYARI: fiyat önceki değerden %%40\'tan fazla farklı; belgeyi yeniden kontrol et')
        oay = (O.get('limit') or {}).get('ay') or {}
        n_ch = 0
        for n in ILLER:
            for m in range(12):
                eski, yeni = (oay.get(n) or [None] * 12)[m], ay[n][m]
                if eski != yeni:
                    n_ch += 1
                    if eski and abs(yeni - eski) / eski > 0.5:
                        print('UYARI: %s %d. ay limiti %s -> %s (%%50\'den fazla değişti)' % (n, m + 1, eski, yeni))
        print('DEĞİŞİKLİK: limit.ay içinde %d değer değişti' % n_ch if n_ch else 'limit.ay değişmedi')
        yeni_ym = sorted(set(L.get('ym') or {}) - set((O.get('limit') or {}).get('ym') or {}))
        if yeni_ym:
            print('DEĞİŞİKLİK: yeni yayımlanmış aylar: ' + ', '.join(yeni_ym))
        ofi = (O.get('fark') or {}).get('iller') or {}
        for n in ILLER:
            eski, yeni = ofi.get(n), fi[n]
            if eski != yeni:
                print('DEĞİŞİKLİK: %s il farkı %s -> %s' % (n, eski, yeni))
                if eski and abs(yeni - eski) / eski > 0.3:
                    print('UYARI: %s il farkı %%30\'dan fazla değişti; dağıtım şirketinin tarifesini yeniden kontrol et' % n)
    son = F[-1]
    print('TAMAM | kontrol %s | BOTAŞ fiyatı %s: %s / %s TL/Sm³ | KDV %%%s | yayımlanmış aylar: %s' % (T['kontrol'], son['bas'], son['k1'], son['k2'], T['kdv'], ', '.join(sorted(L.get('ym') or {}))))
    m = 1 + T['kdv'] / 100
    il1 = sorted((round((son['k1'] + fi[n]) * m, 2), n) for n in ILLER)
    print('Bugünkü 1. kademe (KDV dahil): en ucuz %s %.2f, en pahalı %s %.2f, Denizli %.2f TL' % (il1[0][1], il1[0][0], il1[-1][1], il1[-1][0], (son['k1'] + fi['Denizli']) * m))
    print('Denizli limitleri (Oca–Ara):', ay['Denizli'])
    if '--yaz' in sys.argv:
        open(p, 'w', encoding='utf-8').write(dump(T))
        print('Dosya düzenli biçimde yeniden yazıldı.')


if __name__ == '__main__':
    main()
