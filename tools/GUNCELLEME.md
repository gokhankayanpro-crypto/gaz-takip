# Veri güncelleme yöntemi

Uygulama fiyat ve limitleri `veri/tarife.json` dosyasından okur. Bu dosya her gün aşağıdaki adımlarla kontrol edilir. Amaç kullanıcıların yanlış rakam görmemesidir. Bu yüzden **emin olunmayan hiçbir değer yazılmaz**.

## 1. BOTAŞ konut fiyatı (zam kontrolü)

- BOTAŞ'ın güncel **Doğal Gaz Toptan Satış Fiyat Tarifesi**ni bul. Resmi kaynak botas.gov.tr'deki tarife sayfası ya da PDF'idir; haberler yalnızca ipucu sayılır.
- Konut tüketicileri için **Kademe-1** ve **Kademe-2** fiyatını (TL/Sm³, KDV ve ÖTV hariç) ve geçerlilik tarihini oku.
- Aynı tarifede **şehit aileleri ile muharip ve malul gaziler** için konut fiyatı da yazar. Bu abonelere kademe uygulanmaz ve fiyat 1. kademenin yarısıdır (şu an 5,3125 TL/Sm³). Bu değer `ind` alanında durur.
- `fiyat` listesinin son kaydı aynıysa değişiklik yoktur.
- Farklıysa listenin sonuna yeni kayıt ekle:
  `{"bas": "YYYY-AA-GG", "k1": 0.0, "k2": 0.0, "ind": 0.0, "kaynak": "BOTAŞ tarifesi, <tarih>"}`
- Yeni rakamı ancak şu iki yoldan biriyle doğruladıysan yaz: BOTAŞ'ın kendi belgesi, ya da aynı değeri veren en az iki güvenilir kaynak.

## 2. İl limitleri

- BOTAŞ'ın **aylık tüketim limitleri** tablosundan yeni bir sürüm çıkmış mı bak. Bilinen son güncelleme 30 Ekim 2026 tarihli; Kasım ve Aralık 2026'yı kapsıyor.
- Yeni tablo yayımlandıysa 81 ilin değerlerini resmi PDF'ten al ve bağımsız bir kopyayla (tablo veren bir haber) karşılaştır. Tek bir değer bile tutmuyorsa dosyaya yazma; durumu bildir.
- Yayımlanan her ay için `limit.ym["YYYY-AA"]` alanına 81 ilin değerini yaz. Aynı takvim ayını `limit.ay` içinde de güncelle; bu alan ileriki yıllar için en son bilinen değerdir.

## 3. İl fiyatları (dağıtım şirketi farkı)

Uygulama il seçme listesinde 81 ilin 1 m³ fiyatını (KDV dahil) gösterir. Faturası girilmemiş kullanıcının hesabında da bu fiyatı kullanır. Dosyada her il için yalnızca **fark** durur (`fark.iller`, TL/Sm³, KDV hariç):

    fark = dağıtım şirketinin KDV dahil 1. kademe birim fiyatı ÷ (1 + KDV/100) − BOTAŞ 1. kademe fiyatı

Uygulama il fiyatını şöyle bulur: (BOTAŞ fiyatı + fark) × (1 + KDV/100). Bu yüzden **BOTAŞ zam yapınca farka dokunma**; il fiyatları kendiliğinden güncellenir. Fark, dağıtım şirketinin sistem kullanım bedeliyle ve doğalgazın ÖTV'siyle değişir. EPDK sistem kullanım bedellerini her ay enflasyona göre biraz artırır. Bu yüzden il farkları her ay %1–3 kadar büyür; ayrıca EPDK bazen bir şirketin tarifesini baştan değiştirir.

- **Her gün 10 il yenile, kaldığın yerden devam et.** `fark.kaynak` içinde ayı (ikinci alan, ör. "Kasım 2026") bu aydan eski olan illeri alfabetik sırada (kontrol.py'deki `ILLER` sırası) dolaş.
  - Başlangıç noktası `fark.sira` alanıdır: bir önceki çalışmada sırayla açılan son il sayfasının adı. Bugün o ilden sonraki eski ilden başla; listenin sonuna gelince başa dön. Alan yoksa listenin başından başla.
  - Bu ayın fiyatını bulduğun 10 ili yenileyince ya da 20 sayfa açınca dur. Sırayla açtığın son ilin adını `fark.sira` alanına yaz (teyit bekleyen iller için ayrıca açtığın sayfalar sırayı değiştirmez).
  - Böylece sayfası geç güncellenen iller sıradaki illeri bekletmez; her eski il birkaç günde bir denenir. Ay başında 81 ilin hepsi eski sayılır; sayfalar güncellendikçe yaklaşık 9 günde hepsi yenilenir.
  - Kaynak: `https://dogalgaztakip.com.tr/<il>-dogalgaz-kademe-limiti/`. İl adı küçük harfle ve Türkçe harfler olmadan yazılır: istanbul, izmir, sanliurfa.
  - Sayfadaki birim fiyat tablosundan KDV dahil 1. ve 2. kademe fiyatını ve ayını oku. Sayfadaki örnek hesabın rakamlarını alma. Sayfada bu ayın fiyatı yoksa önce aşağıdaki resmi tarife kuralına bak; orada da yoksa o ile dokunma ve sıradaki ile geç; o il yarın yeniden denenir. Böylece sayfası geç güncellenen iller sıradaki illeri bekletmez.
  - Sayfa şirketin resmi tarife bağlantısını da gösterir. Açılabiliyorsa rakamı oradan da doğrula.
  - **İl sayfası eskiyse resmi tarife sayfası.** İl sayfası bu ayın fiyatını göstermiyorsa ama dağıtım şirketinin resmi tarife sayfası (`fark.kaynak` içindeki üçüncü alan ya da il sayfasındaki bağlantı) bu ayın KDV dahil 1. ve 2. kademe fiyatını açıkça gösteriyorsa değeri oradan al.
    - Adresi önce WebSearch sonuçlarında bul, sonra WebFetch ile aç; WebFetch arama sonucunda çıkan adres için izin istemez.
    - Aşağıdaki iki kontrolü aynen uygula. Sayfa ayı açıkça yazmıyorsa, rakamlar konut 1. ve 2. kademe diye ayrılmıyorsa ya da kontrollerden biri tutmuyorsa ile dokunma.
    - `fark.kaynak` içine o ayı ve resmi adresi yaz: `["Şirket", "Ay Yıl", "resmi tarife adresi"]`. Açtığın resmi sayfa da günün 20 sayfasına girer.
    - Örnek: Edirne, Kırklareli ve Tekirdağ (Gazdaş Trakya). Bu illerin sayfası Kasım fiyatında kaldı; 8 Aralık kontrolüne göre şirketin resmi sayfası 4 Aralık tarihinden beri 16,72 / 25,57 TL gösteriyor (25,57 − 16,72 = 8,85; fark 16,72 ÷ 1,2 − 10,625 = 3,3083). Bu üç il bu kuralla düzelir; rakamları yine o günkü resmi sayfadan oku.
- **Her gün EPDK'ya da bak.** Dağıtım şirketleri için yeni bir "sistem kullanım bedeli" ya da "perakende satış tarifesi" kararı (Resmi Gazete, epdk.gov.tr) ya da doğalgaz ÖTV'sinde değişiklik varsa, ilgili illeri sıra beklemeden yenile.
- Bu siteden sayfaları **tek tek** iste. Aynı anda çok istek atınca site geçici olarak engelliyor. Engellenirsen biraz bekleyip yeniden dene.
- **Teyit bekliyor listesi (`fark.teyitsiz`).** Uygulama bu illerin fiyatının yanına "teyit bekliyor" yazar.
  - Listedeki iller için her gün ikinci bir kaynak ara: dağıtım şirketinin kendi sitesi, EPDK kararı ya da fiyatı il il veren bir haber. İki kaynak aynı fiyatı veriyorsa ili listeden çıkar.
  - Bir ilin sayfası resmi bir kaynak göstermiyorsa ve başka bir kaynak da bulamıyorsan, ya da başka bir kaynak farklı bir fiyat veriyorsa, ili listeye ekle.
- Her il için iki kontrol yap. Tutmayan değeri yazma:
  - 2. kademe − 1. kademe = (BOTAŞ k2 − BOTAŞ k1) × (1 + KDV/100) olmalı. Şu an bu 8,85 TL.
  - Fark 0,3 ile 12 TL arasında olmalı.
- Yeni değeri `fark.iller` içine 4 ondalıkla yaz. `fark.kaynak` içine `["Şirket", "Ay Yıl", "resmi kaynak adresi"]` yaz. `fark.varsayilan` 81 farkın ortancasıdır; değerler değişirse onu da güncelle. O gün en az bir il yenilediysen `fark.kontrol` alanını bugünün tarihine çek. `fark.sira` her gün değişir; BOTAŞ kaynağına ulaşılamayıp `kontrol` tarihi değiştirilmese bile il yenilemesini, `fark.kontrol`u ve `fark.sira`yı kaydet (`fark.kontrol` o gün `kontrol` tarihini geçebilir).

## 4. Kaydet

1. Kontroller başarıyla bittiyse `kontrol` alanını bugünün tarihine çek. Değişiklik olmasa bile çek: uygulama bu tarihten verinin taze olduğunu anlar.
2. Değişiklik olduysa `gecmis` listesine kısa bir satır ekle.
3. Önce eski dosyayı al: `git show HEAD:veri/tarife.json > /tmp/onceki.json`. Sonra şunu çalıştır: `python3 tools/kontrol.py veri/tarife.json --onceki=/tmp/onceki.json --yaz`.
   - **TAMAM** yazmıyorsa yayımlama.
   - **UYARI** satırı varsa o değerleri kaynaktan yeniden kontrol et.
   - **DEĞİŞİKLİK** satırları, yapmak istediğin değişikliklerle birebir aynı olmalı.
4. `main` dalına commit edip push et. Commit mesajı "Veri: <kısa özet>" olsun.
5. Kaynaklara ulaşılamazsa `kontrol` tarihini değiştirme. Uygulama 35 gün sonra kullanıcıyı kendisi uyarır.

## Uygulama değişiklikleri nasıl gösterir?

Uygulama telefondaki eski veriyle yeni dosyayı karşılaştırır ve kullanıcıya yalnızca onu ilgilendiren değişiklikleri ana ekranda bir kart olarak gösterir: yeni BOTAŞ fiyatı, kullanıcının dönemine giren ayların yeni limitleri (`limit.ym`), kendi ilinin farkı ve KDV. Bu yüzden:

- Yeni bir ayın limitlerini yalnızca BOTAŞ o ayı açıkladığında `limit.ym` içine ekle. Henüz açıklanmamış bir ay için tahmin yazma; uygulama `limit.ay` içindeki değeri "henüz açıklanmadı" diye gösterir.
- Yeni BOTAŞ fiyatını, geçerlilik tarihi gelecekte olsa bile, doğruladığın gün ekle. Uygulama o tarihten sonrasını yeni fiyatla hesaplar.

## Dosyada olmayanlar

- **Kullanıcının kendi farkı:** Kullanıcı tutarı yazılı bir fatura girince uygulama farkı onun faturasından hesaplar ve il değeri yerine onu kullanır. Bu bilgi yalnızca kullanıcının telefonunda durur.
- **Hava durumu:** Her telefon Open-Meteo'dan kendisi çeker.
