# Veri güncelleme yöntemi

Uygulama fiyat ve limitleri `veri/tarife.json` dosyasından okur. Bu dosya her gün aşağıdaki adımlarla kontrol edilir. Amaç kullanıcıların yanlış rakam görmemesidir. Bu yüzden **emin olunmayan hiçbir değer yazılmaz**.

İş ikiye bölünmüştür:

- **İzleme betiği** (`tools/izleme.py`) her gece 23:23'e (İstanbul) kuruludur ve GitHub Actions'ta çalışır (`.github/workflows/izleme.yml`). GitHub zamanlanmış işleri saatlerce geciktirebilir; rapor çoğu zaman sabaha karşı, bazen öğleden sonra gelir. Yapay zekâ kullanmaz. Sıradan ve sık işleri yapar: il sayfalarını okur, il farklarını yazar, Resmî Gazete'ye ve BOTAŞ'a bakar. Sonucu `tools/izleme.json` raporuna yazar.
- **Claude** her sabah 08:59'da çalışır. Önce raporu okur, yalnızca raporun kendisine bıraktığı işleri ve hafif bir BOTAŞ kontrolünü yapar. Kullanım sınırını korumak için il sayfalarını sırayla taramaz, Resmî Gazete'yi gün gün aramaz.

## 0. Rapor ve bütçe (Claude önce bunu okur)

- `tools/izleme.json` içindeki alanlar: `tarih` (raporun yazıldığı an, İstanbul saati), `claude_isleri` (Claude'un yapacağı işler), `botas`, `resmi_gazete`, `iller` (okunan, yenilenen, hâlâ eski ay gösteren ve okunamayan iller).
- **Rapor 30 saatten eski değilse geçerlidir.** Tarihi dün olsa da `claude_isleri` listesindeki işleri yap: betik gecikince rapor bir önceki günün öğleden sonrasından kalmış olabilir. (17–27 Aralık 2026'da "tarih bugün olmalı" kuralı yüzünden bütün işler atlandı; Kars ve Ardahan'ın yeni fiyatı bu yüzden günlerce yazılmadı.) Bitirdiğin iş bir sonraki raporda kendiliğinden düşer; aynı iş yeniden görünüyorsa dosyadaki değere bak.
- Rapor 30 saatten eskiyse betik çalışmamıştır. O gün il ve Resmî Gazete işlerini yapma, yalnızca 1. bölümdeki hafif BOTAŞ kontrolünü yap. Durumu sonuçta yaz ve Gökhan'a bildir. Betiği ve iş akışını düzeltmeye çalışma.
- **Bütçe:** Bir günlük çalışmada en fazla 6 WebSearch (her zaman "standard" kip) ve 8 WebFetch. Bütçe biterse kalan işi yarına bırak ve sonuçta yaz. BOTAŞ zammı ya da yeni limit tablosu bulunduğunda doğrulama için bu sınır yoktur.

## 1. BOTAŞ konut fiyatı (zam kontrolü)

- BOTAŞ'ın güncel **Doğal Gaz Toptan Satış Fiyat Tarifesi**ni bul. Resmi kaynak botas.gov.tr'deki tarife sayfası ya da PDF'idir; haberler yalnızca ipucu sayılır.
- Konut tüketicileri için **Kademe-1** ve **Kademe-2** fiyatını (TL/Sm³, KDV ve ÖTV hariç) ve geçerlilik tarihini oku.
- Aynı tarifede **şehit aileleri ile muharip ve malul gaziler** için konut fiyatı da yazar. Bu abonelere kademe uygulanmaz ve fiyat 1. kademenin yarısıdır (şu an 5,3125 TL/Sm³). Bu değer `ind` alanında durur.
- `fiyat` listesinin son kaydı aynıysa değişiklik yoktur.
- Farklıysa listenin sonuna yeni kayıt ekle:
  `{"bas": "YYYY-AA-GG", "k1": 0.0, "k2": 0.0, "ind": 0.0, "kaynak": "BOTAŞ tarifesi, <tarih>"}`
- Yeni rakamı ancak şu iki yoldan biriyle doğruladıysan yaz: BOTAŞ'ın kendi belgesi, ya da aynı değeri veren en az iki güvenilir kaynak.

**Hafif kontrol (her gün).** BOTAŞ'ın sitesi GitHub'ın sunucularını reddediyor ("Erişim isteğiniz BOTAŞ politikaları gereği reddedildi" sayfası). Bu yüzden betik oraya istek atmaz; aynı bilgiyi her gün okuduğu 81 il sayfasından alır: BOTAŞ tarife bağlantısının tarihi, limit belgesinin adresi ve ayların limit tablosu.

- Raporda `botas.durum` "ayni" ise il sayfalarında yeni bir tarife, yeni bir limit belgesi ya da dosyadakinden farklı bir limit yoktur. İl sayfaları BOTAŞ'ı birkaç gün geriden izleyebilir; bu yüzden **ayın son üç günü, ilk beş günü ve pazartesileri** ayrıca tek bir standart WebSearch yap (BOTAŞ konut doğal gaz zammı ve yeni aylık limit tablosu haberi). Öteki günler bu bölümde başka bir şey yapma.
- "yeni" ise raporun `botas` alanında ne değiştiği yazar (`tarifeler`, `yeni_limitler`, `degisen_limitler`, `yeni_limit_belgeleri`). Tam doğrulama yap.
- "belirsiz" ya da "erisilemedi" ise en fazla iki standart WebSearch yap: biri zam ya da yeni tarife haberi için, biri yeni aylık tüketim limitleri tablosu için (bu ayın ve gelecek ayın adıyla). Son 7 güne ait bir haber yoksa değişiklik yok say.
- Zam ya da yeni tablo haberi varsa tam doğrulama yap. Bu bölümdeki ve 2. bölümdeki kurallar geçerlidir.
- **Yeni BOTAŞ fiyatı eklediğinde:** Betik il farkını o günkü BOTAŞ fiyatıyla hesaplar. Yeni fiyatın geçerlilik tarihinden sonraki bir ay için betiğin güncellediği iller olabilir; bunlar `gecmis` satırlarında "İzleme betiği" diye, KDV dahil 1. kademe fiyatlarıyla geçer. Bu illerin farkını yeni fiyatla yeniden hesapla: fark = KDV dahil 1. kademe ÷ (1 + KDV/100) − yeni BOTAŞ 1. kademe.

## 2. İl limitleri

- BOTAŞ'ın **aylık tüketim limitleri** tablosundan yeni bir sürüm çıkmış mı bak (1. bölümdeki hafif kontrol). Bilinen son güncelleme 30 Ekim 2026 tarihli; Kasım ve Aralık 2026'yı kapsıyor.
- Yeni tablo yayımlandıysa 81 ilin değerlerini resmi PDF'ten al ve bağımsız bir kopyayla (rapordaki `botas.yeni_limitler` ya da tablo veren bir haber) karşılaştır. Tek bir değer bile tutmuyorsa dosyaya yazma; durumu bildir.
- Yayımlanan her ay için `limit.ym["YYYY-AA"]` alanına 81 ilin değerini yaz. Aynı takvim ayını `limit.ay` içinde de güncelle; bu alan ileriki yıllar için en son bilinen değerdir.

## 3. İl fiyatları (dağıtım şirketi farkı)

Uygulama il seçme listesinde 81 ilin 1 m³ fiyatını (KDV dahil) gösterir. Faturası girilmemiş kullanıcının hesabında da bu fiyatı kullanır. Dosyada her il için yalnızca **fark** durur (`fark.iller`, TL/Sm³, KDV hariç):

    fark = dağıtım şirketinin KDV dahil 1. kademe birim fiyatı ÷ (1 + KDV/100) − BOTAŞ 1. kademe fiyatı

Uygulama il fiyatını şöyle bulur: (BOTAŞ fiyatı + fark) × (1 + KDV/100). Bu yüzden **BOTAŞ zam yapınca farka dokunma**; il fiyatları kendiliğinden güncellenir. Fark, dağıtım şirketinin sistem kullanım bedeliyle ve doğalgazın ÖTV'siyle değişir. EPDK sistem kullanım bedellerini her ay enflasyona göre biraz artırır. Bu yüzden il farkları her ay %1–3 kadar büyür; ayrıca EPDK bazen bir şirketin tarifesini baştan değiştirir.

**Kontroller (betik de Claude da uygular).** Tutmayan değer yazılmaz:

- 2. kademe − 1. kademe = (BOTAŞ k2 − BOTAŞ k1) × (1 + KDV/100) olmalı. Şu an bu 8,85 TL (iki ondalığa yuvarlanmış fiyatlarda ±0,01).
- Fark 0,3 ile 12 TL arasında olmalı.

**İl sayfalarını betik okur.**

- Kaynak: `https://dogalgaztakip.com.tr/<il>-dogalgaz-kademe-limiti/`. Betik her gün 81 sayfayı tek tek, aralarında birkaç saniye bekleyerek okur; site toplu isteği engelliyor.
- `fark.kaynak` içindeki ayı (ikinci alan, ör. "Kasım 2026") bu aydan eski olan bir ilin sayfası bu ayın fiyatını gösteriyorsa betik farkı kendisi yazar. Bunun için şu koşulların hepsi tutmalı:
  - Sayfa resmî tarife bağlantısı gösteriyor ve sayfada "fiyat notu" kutusu yok (telefon, abone faturası, EPDK kararı gibi).
  - Yukarıdaki iki kontrol tutuyor.
  - Fark %20'den ve ay başına 0,30 TL'den fazla değişmiyor.
  - Sayfadaki şirket adı dosyadakiyle aynı.
  - `kontrol.py` TAMAM diyor, UYARI vermiyor ve DEĞİŞİKLİK satırları betiğin yaptığı değişikliklerle birebir aynı.
- Betik farkı 4 ondalıkla yazar. `fark.kaynak` içine `["Şirket", "Ay Yıl", "resmi tarife adresi"]` yazar. Ayrıca `fark.varsayilan` (81 farkın ortancası), `fark.kontrol` ve `gecmis` alanlarını günceller. Kendi commit'ini atar.
- Betik BOTAŞ fiyatına, limitlere, `fark.teyitsiz` listesine ve `kontrol` alanına dokunmaz.
- Emin olamadığı her ili `claude_isleri` listesine `il` işi olarak bırakır. Sayfası hâlâ eski ayı gösteren illere dokunmaz; sayfa güncellenince bir sonraki çalışmada yakalar. Bu iller için her gün resmî tarife sayfası aramak gerekmez.
- `fark.sira` alanı artık kullanılmıyor (eski günlük sıranın kalıntısı).

**Claude'un il işleri** (`claude_isleri` içinde `tur: "il"`; raporda sayfadaki fiyatlar ve neden yazar):

- *Sayfa resmî tarife bağlantısı göstermiyor* (telefonla alınmış, abone faturasından hesaplanmış, EPDK kararındaki rakam): Kontroller tutuyorsa değeri yaz ve ili `fark.teyitsiz` listesine ekle. Iğdır böyle güncellendi. Kontroller tutmuyorsa dokunma.
- *2. ile 1. kademe arası beklenenden farklı* ya da *fark 0,3–12 aralığının dışında*: Yazma. BOTAŞ fiyatı değişmiş olabilir; 1. bölüme bak.
- *Fark beklenenden çok değişiyor*: Rakamı raporda adresi geçen resmî kaynaktan ya da ikinci bir kaynaktan doğrula. Doğugaz (Kars, Ardahan) sayfası rakamları JavaScript ile getirir, WebFetch boş görür; aynı rakamlar `https://portal.dogugaz.com.tr/AybsPlus.PortalServiceKarsV2/api/PortalBase/BirimFiyatlar` adresinde (`KONUT_KADEMELI`, `BirimFiyat`, KDV hariç) yazar. Doğrularsan yaz, doğrulayamazsan dokunma. Aynı gün birçok ilde görülürse BOTAŞ fiyatı değişmiş olabilir.
- *Şirket adı farklı*: Doğru şirketi bul; emin değilsen dokunma.
- *Dosyada bu ayın fiyatı var ama il sayfası farklı gösteriyor*: Ay içinde bir EPDK kararı olabilir. Hangisinin güncel olduğuna şirketin resmî tarife sayfasından bak.

**Resmî Gazete ve ÖTV.** Betik Resmî Gazete'nin bugünkü ve dünkü sayısındaki EPDK kararlarını ve ÖTV kararlarını açar. Taranmış PDF'leri Türkçe OCR ile okur.

- Doğal gaz dağıtım tarifesiyle ilgili görünen kararlar `claude_isleri` içine `resmi_gazete` işi olarak düşer. Raporda kararın ilgili yerinden kısa alıntılar vardır.
- Bir dağıtım şirketinin konut sistem kullanım bedeli değiştiyse o şirketin illerini sıra beklemeden yenile. Değeri şirketin resmî tarife sayfasından ya da il sayfasından al; yukarıdaki kontroller geçerli. Örnek: EPDK'nın 3 Aralık 2026 tarihli 15093 sayılı kararıyla Gazdaş Trakya'nın bedeli 4 Aralık'tan itibaren indi. Edirne, Kırklareli ve Tekirdağ şirketin resmî sayfasından 16,72 / 25,57 TL ile güncellendi.
- Yalnızca yatırım tavanı gibi konut fiyatını değiştirmeyen kararlar için bir şey yapma.
- Doğal gazı kapsayan bir ÖTV değişikliği (GTİP 2711.21) bütün illerin farkını değiştirir. Bu durumda Gökhan'a bildir ve illeri resmî kaynaklardan yenile.
- Resmî tarife sayfası açmak gerekirse adresi önce WebSearch sonuçlarında bul, sonra WebFetch ile aç. WebFetch arama sonucunda çıkan adres için izin istemez. Sayfa ayı açıkça yazmıyorsa ya da rakamlar konut 1. ve 2. kademe diye ayrılmıyorsa ile dokunma.

**Betik işleri** (`tur: "betik"`): Betik bir sorun bildirmiştir: site düzeni değişmiş, sayfalar okunamamış ya da `kontrol.py` yazmayı reddetmiş olabilir. Betiği düzeltmeye çalışma; durumu sonuçta yaz ve Gökhan'a bildir. `kontrol.py` yazmayı reddettiyse raporda illerin rakamları vardır; her birini kontrollerle elle doğrulayıp yazabilirsin.

**Teyit bekliyor listesi (`fark.teyitsiz`).** Uygulama bu illerin fiyatının yanına "teyit bekliyor" yazar.

- Haftada bir kez, Pazartesi günleri, listedeki her il için tek bir standart WebSearch ile ikinci bir kaynak ara: dağıtım şirketinin kendi sitesi, EPDK kararı ya da fiyatı il il veren bir haber. İki kaynak aynı fiyatı veriyorsa ili listeden çıkar.
- Bir ilin sayfası resmi bir kaynak göstermiyorsa ve başka bir kaynak da bulamıyorsan, ya da başka bir kaynak farklı bir fiyat veriyorsa, ili listeye ekle.

## 4. Kaydet

1. Çalışmaya başlarken depoyu güncel çek. Betik gece kendi commit'ini atmış olabilir.
2. BOTAŞ fiyatı ve il limitleri (hafif ya da tam kontrolle) doğrulandıysa `kontrol` alanını bugünün tarihine çek. Değişiklik olmasa bile çek: uygulama bu tarihten verinin taze olduğunu anlar.
3. Bir il farkını sen yazdıysan `fark.kontrol` alanını bugüne çek ve `fark.varsayilan`ı (81 farkın ortancası) güncelle.
4. Değişiklik olduysa `gecmis` listesine kısa bir satır ekle.
5. Önce eski dosyayı al: `git show HEAD:veri/tarife.json > /tmp/onceki.json`. Sonra şunu çalıştır: `python3 tools/kontrol.py veri/tarife.json --onceki=/tmp/onceki.json --yaz`.
   - **TAMAM** yazmıyorsa yayımlama.
   - **UYARI** satırı varsa o değerleri kaynaktan yeniden kontrol et.
   - **DEĞİŞİKLİK** satırları, yapmak istediğin değişikliklerle birebir aynı olmalı.
6. `main` dalına commit edip push et. Commit mesajı "Veri: <kısa özet>" olsun.
7. Kaynaklara ulaşılamazsa `kontrol` tarihini değiştirme. Uygulama 35 gün sonra kullanıcıyı kendisi uyarır.

## Uygulama değişiklikleri nasıl gösterir?

Uygulama telefondaki eski veriyle yeni dosyayı karşılaştırır ve kullanıcıya yalnızca onu ilgilendiren değişiklikleri ana ekranda bir kart olarak gösterir: yeni BOTAŞ fiyatı, kullanıcının dönemine giren ayların yeni limitleri (`limit.ym`), kendi ilinin farkı ve KDV. Bu yüzden:

- Yeni bir ayın limitlerini yalnızca BOTAŞ o ayı açıkladığında `limit.ym` içine ekle. Henüz açıklanmamış bir ay için tahmin yazma; uygulama `limit.ay` içindeki değeri "henüz açıklanmadı" diye gösterir.
- Yeni BOTAŞ fiyatını, geçerlilik tarihi gelecekte olsa bile, doğruladığın gün ekle. Uygulama o tarihten sonrasını yeni fiyatla hesaplar.

## Dosyada olmayanlar

- **Kullanıcının kendi farkı:** Kullanıcı tutarı yazılı bir fatura girince uygulama farkı onun faturasından hesaplar ve il değeri yerine onu kullanır. Bu bilgi yalnızca kullanıcının telefonunda durur.
- **Hava durumu:** Her telefon Open-Meteo'dan kendisi çeker.

## İzleme betiğinde sorun olursa

- GitHub'da Actions sekmesinden "Gaz Takip izleme" iş akışını elle çalıştırabilirsin. `kuru` kipi hiçbir dosyaya yazmaz, raporu günlüğe basar. `ham` kipi sayfaları olduğu gibi indirip günlüğe yazar; site düzeni değiştiğinde ayrıştırıcıyı düzeltmek için kullanılır.
- Yerelde: `python3 tools/izleme.py --kuru --il=Ordu,Rize --rg=20261204` (internet erişimi gerekir).
- BOTAŞ bölümü il sayfasındaki `botas.gov.tr` bağlantılarını ve başlığında "Aylık limit" yazan tabloyu okur. İnternetsiz denemek için: `python3 tools/test/izleme_test.py`.
- Betik il sayfasındaki `birim-fiyat-kutu` bölümünü okur: dönem `<strong>` içinde, fiyatlar `sayi k1` / `sayi k2` hücrelerinde, resmî bağlantı `kaynak-satir` paragrafında, özel durumlar `fiyat-not` kutusunda.
