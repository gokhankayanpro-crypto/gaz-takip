# Veri güncelleme yöntemi

Uygulama fiyat ve limitleri `veri/tarife.json` dosyasından okur. Bu dosya her gün aşağıdaki adımlarla kontrol edilir. Amaç kullanıcıların yanlış rakam görmemesidir. Bu yüzden **emin olunmayan hiçbir değer yazılmaz**.

## 1. BOTAŞ konut fiyatı (zam kontrolü)

- BOTAŞ'ın güncel **Doğal Gaz Toptan Satış Fiyat Tarifesi**ni bul. Resmi kaynak botas.gov.tr'deki tarife sayfası ya da PDF'idir; haberler yalnızca ipucu sayılır.
- Konut tüketicileri için **Kademe-1** ve **Kademe-2** fiyatını (TL/Sm³, KDV ve ÖTV hariç) ve geçerlilik tarihini oku.
- `fiyat` listesinin son kaydı aynıysa değişiklik yoktur.
- Farklıysa listenin sonuna yeni kayıt ekle:
  `{"bas": "YYYY-AA-GG", "k1": 0.0, "k2": 0.0, "kaynak": "BOTAŞ tarifesi, <tarih>"}`
- Yeni rakamı ancak şu iki yoldan biriyle doğruladıysan yaz: BOTAŞ'ın kendi belgesi, ya da aynı değeri veren en az iki güvenilir kaynak.

## 2. İl limitleri

- BOTAŞ'ın **aylık tüketim limitleri** tablosundan yeni bir sürüm çıkmış mı bak. Bilinen son güncelleme 30 Ekim 2026 tarihli; Kasım ve Aralık 2026'yı kapsıyor.
- Yeni tablo yayımlandıysa 81 ilin değerlerini resmi PDF'ten al ve bağımsız bir kopyayla (tablo veren bir haber) karşılaştır. Tek bir değer bile tutmuyorsa dosyaya yazma; durumu bildir.
- Yayımlanan her ay için `limit.ym["YYYY-AA"]` alanına 81 ilin değerini yaz. Aynı takvim ayını `limit.ay` içinde de güncelle; bu alan ileriki yıllar için en son bilinen değerdir.

## 3. Kaydet

1. Kontroller başarıyla bittiyse `kontrol` alanını bugünün tarihine çek. Değişiklik olmasa bile çek: uygulama bu tarihten verinin taze olduğunu anlar.
2. Değişiklik olduysa `gecmis` listesine kısa bir satır ekle.
3. Önce eski dosyayı al: `git show HEAD:veri/tarife.json > /tmp/onceki.json`. Sonra şunu çalıştır: `python3 tools/kontrol.py veri/tarife.json --onceki=/tmp/onceki.json --yaz`.
   - **TAMAM** yazmıyorsa yayımlama.
   - **UYARI** satırı varsa o değerleri kaynaktan yeniden kontrol et.
   - **DEĞİŞİKLİK** satırları, yapmak istediğin değişikliklerle birebir aynı olmalı.
4. `main` dalına commit edip push et. Commit mesajı "Veri: <kısa özet>" olsun.
5. Kaynaklara ulaşılamazsa `kontrol` tarihini değiştirme. Uygulama 35 gün sonra kullanıcıyı kendisi uyarır.

## Dosyada olmayanlar

- **İl farkı:** Dağıtım şirketinin sistem kullanım bedeli ve ÖTV ilden ile değişir. Uygulama bunu her kullanıcının tutarı yazılı faturasından hesaplar. `fark` alanı yalnızca fatura girilmeden önce kullanılan tahmindir.
- **Hava durumu:** Her telefon Open-Meteo'dan kendisi çeker.
