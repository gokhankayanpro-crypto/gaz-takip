#!/usr/bin/env python3
"""İzleme betiğinin BOTAŞ bölümü: python3 tools/test/izleme_test.py [indirilmiş il sayfası.html ...]

İnternet istemez. Sayfa verilirse (izleme iş akışının "ham" kipi indirir) o sayfa da okunur."""
import copy, datetime, json, os, sys
KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(KOK, 'tools'))
import izleme as Z  # noqa: E402

T = json.load(open(os.path.join(KOK, 'veri', 'tarife.json'), encoding='utf-8'))
# test, dosya güncellenince bozulmasın: 2026 sonundaki duruma sabitlenir
T = copy.deepcopy(T)
T['fiyat'] = [x for x in T['fiyat'] if x['bas'] <= '2026-12-31']
T['limit']['ym'] = {a: v for a, v in T['limit']['ym'].items() if a <= '2026-12'}
SIMDI = datetime.datetime(2026, 12, 27, 6, 23)
BELGE = T['kaynak']['limit_belgeleri'][-1]
kaldi = 0


def ok(ad, k, ek=''):
    global kaldi
    print('OK  ' if k else 'FAIL', ad, '' if k else ek)
    kaldi += 0 if k else 1


def sayfa(il, tarife='4-nisan-2026', belge=BELGE, ekle='', degis=None):
    satir = ''
    for a, v in sorted(T['limit']['ym'].items()):
        y, m = a.split('-')
        d = degis if degis and a == '2026-12' else v[il]
        satir += '<tr><td>%s %s%s</td><td class="sayi">%s m³</td><td class="sayi">31</td></tr>\n' % (
            Z.AYLAR[int(m) - 1], y, ' (şu an)' if a == '2026-12' else '', ('%.2f' % d).replace('.', ','))
    return ('<a href="https://www.botas.gov.tr/Sayfa/%s-tarihinden-itibaren-gecerli-botas-dogal-gaz-toptan-satis-fiyat-tarifesi/818">BOTAŞ Satış Fiyat Tarifesi</a>'
            '<a href="%s">tablo</a><a href="https://www.botas.gov.tr/uploads/dosyaYoneticisi/796925-kfu-esaslari_tarife-eki.pdf">esaslar</a>'
            '<table><tr><th>Kademe</th></tr></table><table><thead><tr><th>Ay</th><th>Aylık limit (yayımlanan)</th></tr></thead><tbody>%s%s</tbody></table>'
            % (tarife, belge, satir, ekle))


def durum(uret):
    izler = {il: Z.botas_izi(uret(il)) for il in Z.ILLER}
    R = Z.botas_kontrol(T, izler, SIMDI)
    return R, Z.botas_isi(R)


R, i = durum(sayfa)
ok('değişiklik yok', R['durum'] == 'ayni' and i is None and R['tarifeler'] == ['2026-04-04'], R)
R, i = durum(lambda il: sayfa(il, tarife='1-ocak-2027'))
ok('yeni tarife', R['tarife'] == 'yeni' and '2027-01-01' in i['aciklama'], (R, i))
R, i = durum(lambda il: sayfa(il, ekle='<tr><td>Ocak 2027</td><td class="sayi">1.265,40 m³</td></tr>'))
ok('yeni ayın limiti', R['limit'] == 'yeni' and len(R['yeni_limitler']['2027-01']) == 81 and R['yeni_limitler']['2027-01']['İzmir'] == 1265.4 and '2027-01: 81 il' in i['aciklama'], i)
R, i = durum(lambda il: sayfa(il, degis=99.5 if il == 'Van' else None))
ok('değişen limit', list(R['degisen_limitler']['2026-12']) == ['Van'], R.get('degisen_limitler'))
R, i = durum(lambda il: sayfa(il, belge='https://botas.gov.tr/uploads/dosyaYoneticisi/9-aylik-tuketim-limitleri2.pdf'))
ok('yeni belge', R['yeni_limit_belgeleri'] == ['https://www.botas.gov.tr/uploads/dosyaYoneticisi/9-aylik-tuketim-limitleri2.pdf'] and i, R)
R, i = durum(lambda il: '<p>boş</p>')
ok('düzen değişmiş', R['durum'] == 'belirsiz' and 'düzeni' in i['aciklama'], (R, i))
R = Z.botas_kontrol(T, {}, SIMDI)
ok('sayfa açılmadı', R['durum'] == 'erisilemedi' and Z.botas_isi(R) is None, R)
for yol in sys.argv[1:]:
    iz = Z.botas_izi(Z.coz(open(yol, 'rb').read()))
    ok('gerçek sayfa %s' % os.path.basename(yol), iz['tarife'] and iz['belge'] and len(iz['limit']) >= 12, iz)
print('%s' % ('%d FAIL' % kaldi if kaldi else 'ALL OK'))
sys.exit(1 if kaldi else 0)
